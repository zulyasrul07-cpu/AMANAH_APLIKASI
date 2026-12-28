import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createSeedDatabase } from './src/lib/seed.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'tpq-db.json');

const ARRAY_TABLES = new Set([
  'users',
  'ustadz',
  'kelas',
  'wali',
  'santri',
  'tagihan',
  'kas',
  'absensiSantri',
  'absensiUstadz',
  'setoran',
  'nilaiUjian',
  'mutabaah',
  'payroll',
  'pengumuman',
  'mapel',
  'kalenderPendidikan',
  'komponenNilai',
  'nilaiKomponen',
  'sharedReports',
]);

const SINGLETON_TABLES = new Set(['settings']);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const RECOVERY_KEY_FIELD = 'adminRecovery';
const RECOVERY_RATE_WINDOW_MS = 10 * 60 * 1000;
const RECOVERY_MAX_FAILED_ATTEMPTS = 5;
const PHOTO_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_SELFIE_DATA_URL_LENGTH = 260_000;
const failedRecoveryAttempts = new Map<string, { count: number; resetAt: number }>();

function purgeExpiredTeacherPhotos(db: Record<string, unknown>, nowMs = Date.now()): number {
  if (!Array.isArray(db.absensiUstadz)) return 0;
  let purged = 0;
  const nowIso = new Date(nowMs).toISOString();
  db.absensiUstadz = (db.absensiUstadz as Array<Record<string, unknown>>).map((row) => {
    if (!row || typeof row !== 'object') return row;
    const photo = typeof row.swafotoDataUrl === 'string' ? row.swafotoDataUrl : '';
    if (!photo) return row;

    const validFormat =
      photo.length <= MAX_SELFIE_DATA_URL_LENGTH &&
      (photo.startsWith('data:image/jpeg;base64,') || photo.startsWith('data:image/webp;base64,'));

    let expiryMs: number | null = null;
    if (typeof row.fotoExpiredAt === 'string') {
      const p = Date.parse(row.fotoExpiredAt);
      if (Number.isFinite(p)) expiryMs = p;
    }
    if (expiryMs === null) {
      const ref =
        typeof row.diajukanPada === 'string'
          ? row.diajukanPada
          : typeof row.tanggal === 'string'
          ? `${row.tanggal}T00:00:00Z`
          : '';
      const p = Date.parse(ref);
      if (Number.isFinite(p)) expiryMs = p + PHOTO_RETENTION_MS;
    }

    if (!validFormat || (expiryMs !== null && nowMs >= expiryMs)) {
      purged += 1;
      const copy: Record<string, unknown> = { ...row };
      delete copy.swafotoDataUrl;
      copy.fotoDihapusOtomatis = true;
      copy.fotoDihapusPada = nowIso;
      return copy;
    }
    return row;
  });
  return purged;
}

function normalizeRecoveryKey(raw: unknown): string {
  return String(raw ?? '').trim().replace(/\s+/g, '');
}

function timingSafeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a ?? ''), 'utf8');
  const bufB = Buffer.from(String(b ?? ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashRecoveryKeyScrypt(secret: string, saltHex: string): string {
  const salt = Buffer.from(saltHex, 'hex');
  return crypto.scryptSync(normalizeRecoveryKey(secret), salt, 32).toString('hex');
}

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRecoveryRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = failedRecoveryAttempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    failedRecoveryAttempts.delete(ip);
    return { allowed: true };
  }
  if (entry.count >= RECOVERY_MAX_FAILED_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

function recordRecoveryFailure(ip: string): void {
  const now = Date.now();
  const entry = failedRecoveryAttempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    failedRecoveryAttempts.set(ip, { count: 1, resetAt: now + RECOVERY_RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearRecoveryFailures(ip: string): void {
  failedRecoveryAttempts.delete(ip);
}

function sanitizeValue(val: unknown, depth = 0): unknown {
  if (depth > 12) return null;
  if (val === null || val === undefined) return val;
  if (typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeValue(item, depth + 1));
  }
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(k)) continue;
    clean[k] = sanitizeValue(v, depth + 1);
  }
  return clean;
}

function assertSafeDbPath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid database path');
  }
  return resolved;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function buildInitialServerDb(): Record<string, unknown> {
  const seed = createSeedDatabase() as unknown as Record<string, unknown>;
  const adminPassword = process.env.ADMIN_DEFAULT_PASSWORD || 'admin123';
  const users = Array.isArray(seed.users) ? (seed.users as Array<Record<string, unknown>>) : [];
  seed.users = users.map((u) =>
    u.username === 'admin' ? { ...u, password: adminPassword, aktif: true } : u
  );
  // Server does not store client-only sync queue logs
  seed.syncQueue = [];
  seed.lastSyncedAt = new Date().toISOString();
  return seed;
}

function loadServerDb(): Record<string, unknown> {
  ensureDataDir();
  const safePath = assertSafeDbPath(DB_FILE);
  if (fs.existsSync(safePath)) {
    try {
      const raw = fs.readFileSync(safePath, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && parsed.settings && Array.isArray(parsed.users)) {
        return parsed;
      }
    } catch {
      // Corrupt JSON falls back to fresh seed below
    }
  }
  const initial = buildInitialServerDb();
  saveServerDb(initial);
  return initial;
}

function saveServerDb(data: Record<string, unknown>): void {
  ensureDataDir();
  const safePath = assertSafeDbPath(DB_FILE);
  const tmpPath = assertSafeDbPath(`${DB_FILE}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, safePath);
}

function toPublicSnapshot(db: Record<string, unknown>) {
  const snapshot: Record<string, unknown> = {
    status: 'ok',
    version: db.version ?? 1,
    lastSyncedAt: db.lastSyncedAt ?? new Date().toISOString(),
  };
  for (const table of SINGLETON_TABLES) {
    if (db[table] !== undefined) snapshot[table] = db[table];
  }
  for (const table of ARRAY_TABLES) {
    snapshot[table] = Array.isArray(db[table]) ? db[table] : [];
  }
  return snapshot;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  // Load or initialize persistent JSON store on boot
  let serverDb = loadServerDb();

  // GET /api/sync — Return latest server state for offline-first hydration
  app.get('/api/sync', (_req, res) => {
    try {
      serverDb = loadServerDb();
      if (purgeExpiredTeacherPhotos(serverDb) > 0) {
        saveServerDb(serverDb);
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json(toPublicSnapshot(serverDb));
    } catch (err) {
      console.error('[GET /api/sync] error:', err);
      res.status(500).json({ status: 'error', message: 'Gagal memuat data dari server.' });
    }
  });

  // POST /api/sync — Accept full snapshot ({ state } / { data }) and/or offline_queue ({ queue })
  app.post('/api/sync', (req, res) => {
    try {
      const body = req.body as { state?: unknown; data?: unknown; queue?: unknown };
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ status: 'error', message: 'Format payload harus berupa objek JSON.' });
        return;
      }

      const rawFullState = body.state ?? body.data;
      const hasFullState =
        Boolean(rawFullState) && typeof rawFullState === 'object' && !Array.isArray(rawFullState);
      const hasQueue = Array.isArray(body.queue);

      if (!hasFullState && !hasQueue) {
        res.status(400).json({
          status: 'error',
          message: 'Format payload harus berisi objek state atau array queue.',
        });
        return;
      }

      serverDb = loadServerDb();
      let processed = 0;
      let skipped = 0;
      let savedCollections = 0;

      // 1. Save full state snapshot when provided (validated against allowlisted tables)
      if (hasFullState) {
        const fullState = rawFullState as Record<string, unknown>;
        for (const [key, val] of Object.entries(fullState)) {
          if (val === null || val === undefined || DANGEROUS_KEYS.has(key)) continue;

          if (SINGLETON_TABLES.has(key)) {
            if (typeof val === 'object' && !Array.isArray(val)) {
              const cleanObj = sanitizeValue(val) as Record<string, unknown>;
              const current =
                serverDb[key] && typeof serverDb[key] === 'object' && !Array.isArray(serverDb[key])
                  ? (serverDb[key] as Record<string, unknown>)
                  : {};
              serverDb[key] = { ...current, ...cleanObj };
              savedCollections += 1;
            } else {
              skipped += 1;
            }
            continue;
          }

          if (ARRAY_TABLES.has(key)) {
            if (Array.isArray(val)) {
              serverDb[key] = sanitizeValue(val);
              savedCollections += 1;
            } else {
              skipped += 1;
            }
            continue;
          }

          if (key === 'version' && typeof val === 'number' && Number.isFinite(val)) {
            serverDb.version = val;
            continue;
          }

          skipped += 1;
        }
      }

      // 2. Also apply incremental offline_queue mutations if included
      if (hasQueue) {
        for (const rawItem of body.queue as unknown[]) {
          if (!rawItem || typeof rawItem !== 'object') {
            skipped += 1;
            continue;
          }
          const item = rawItem as { table?: unknown; action?: unknown; record?: unknown };
          const table = typeof item.table === 'string' ? item.table : '';
          const action = item.action === 'upsert' || item.action === 'delete' ? item.action : null;

          if (!action || !item.record || typeof item.record !== 'object' || Array.isArray(item.record)) {
            skipped += 1;
            continue;
          }

          const cleanRecord = sanitizeValue(item.record) as Record<string, unknown>;

          if (SINGLETON_TABLES.has(table)) {
            if (action === 'upsert') {
              const current =
                serverDb[table] && typeof serverDb[table] === 'object'
                  ? (serverDb[table] as Record<string, unknown>)
                  : {};
              serverDb[table] = { ...current, ...cleanRecord };
              processed += 1;
            } else {
              skipped += 1;
            }
            continue;
          }

          if (!ARRAY_TABLES.has(table)) {
            skipped += 1;
            continue;
          }

          const recordId = typeof cleanRecord.id === 'string' ? cleanRecord.id.trim() : '';
          if (!recordId) {
            skipped += 1;
            continue;
          }

          const rows = Array.isArray(serverDb[table])
            ? [...(serverDb[table] as Array<Record<string, unknown>>)]
            : [];

          if (action === 'delete') {
            serverDb[table] = rows.filter((r) => r.id !== recordId);
            processed += 1;
          } else {
            const idx = rows.findIndex((r) => r.id === recordId);
            if (idx >= 0) {
              rows[idx] = { ...rows[idx], ...cleanRecord, id: recordId };
            } else {
              rows.unshift({ ...cleanRecord, id: recordId });
            }
            serverDb[table] = rows;
            processed += 1;
          }
        }
      }

      const nowIso = new Date().toISOString();
      purgeExpiredTeacherPhotos(serverDb);
      serverDb.lastSyncedAt = nowIso;
      saveServerDb(serverDb);

      res.json({
        status: 'synced',
        processed,
        savedCollections,
        skipped,
        lastSyncedAt: nowIso,
      });
    } catch (err) {
      console.error('[POST /api/sync] error:', err);
      res.status(500).json({ status: 'error', message: 'Gagal menyinkronkan data ke server.' });
    }
  });

  // GET /api/admin-recovery — Check whether an admin recovery key is configured (never leaks secrets)
  app.get('/api/admin-recovery', (_req, res) => {
    try {
      serverDb = loadServerDb();
      const envKey = normalizeRecoveryKey(process.env.ADMIN_RECOVERY_KEY);
      const saved = serverDb[RECOVERY_KEY_FIELD] as
        | { algo?: string; salt?: string; hash?: string; updatedAt?: string }
        | undefined;
      const hasEnv = envKey.length >= 6;
      const hasSaved = Boolean(saved && saved.salt && saved.hash && saved.algo === 'scrypt');
      const source = hasEnv && hasSaved ? 'env+saved' : hasEnv ? 'env' : hasSaved ? 'saved' : 'none';
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        status: 'ok',
        configured: hasEnv || hasSaved,
        source,
        updatedAt: saved?.updatedAt ?? null,
      });
    } catch (err) {
      console.error('[GET /api/admin-recovery] error:', err);
      res.status(500).json({ status: 'error', message: 'Gagal memeriksa status pemulihan admin.' });
    }
  });

  // POST /api/admin-recovery — Setup recovery key (requires current admin password) or recover admin account
  app.post('/api/admin-recovery', (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ status: 'error', message: 'Format permintaan tidak valid.' });
        return;
      }

      const clientIp = getClientIp(req);
      const action = body.action === 'setup' ? 'setup' : 'recover';
      serverDb = loadServerDb();
      const users = Array.isArray(serverDb.users)
        ? (serverDb.users as Array<Record<string, unknown>>)
        : [];

      if (action === 'setup') {
        const currentPassword = String(body.currentPassword ?? '');
        const recoveryKey = normalizeRecoveryKey(body.recoveryKey);
        const adminUserId = typeof body.adminUserId === 'string' ? body.adminUserId : '';

        const adminUser =
          users.find((u) => u && u.role === 'admin' && (!adminUserId || u.id === adminUserId)) ||
          users.find((u) => u && u.role === 'admin');

        if (!adminUser) {
          res.status(404).json({ status: 'error', message: 'Akun admin tidak ditemukan di server.' });
          return;
        }
        if (!currentPassword || !timingSafeEqualText(String(adminUser.password ?? ''), currentPassword)) {
          res.status(401).json({ status: 'error', message: 'Password admin saat ini tidak sesuai.' });
          return;
        }
        if (recoveryKey.length < 8) {
          res.status(400).json({ status: 'error', message: 'Kode pemulihan minimal 8 karakter.' });
          return;
        }

        const salt = crypto.randomBytes(16).toString('hex');
        const hash = hashRecoveryKeyScrypt(recoveryKey, salt);
        const updatedAt = new Date().toISOString();

        serverDb[RECOVERY_KEY_FIELD] = {
          algo: 'scrypt',
          salt,
          hash,
          updatedAt,
        };
        saveServerDb(serverDb);

        res.setHeader('Cache-Control', 'no-store');
        res.json({
          status: 'saved',
          configured: true,
          updatedAt,
          message: 'Kode pemulihan admin berhasil disimpan dengan aman di server.',
        });
        return;
      }

      // Action: recover (rate-limited)
      const rate = checkRecoveryRateLimit(clientIp);
      if (!rate.allowed) {
        res.status(429).json({
          status: 'error',
          message: `Terlalu banyak percobaan gagal. Silakan coba lagi dalam ${Math.ceil((rate.retryAfterSec || 60) / 60)} menit.`,
        });
        return;
      }

      const recoveryKey = normalizeRecoveryKey(body.recoveryKey);
      const newPassword = String(body.newPassword ?? '');
      const rawNewUsername =
        typeof body.newUsername === 'string'
          ? body.newUsername.trim().toLowerCase().replace(/\s+/g, '.')
          : '';

      if (!recoveryKey) {
        res.status(400).json({ status: 'error', message: 'Masukkan Kode Pemulihan Admin.' });
        return;
      }
      if (newPassword.length < 6) {
        res.status(400).json({ status: 'error', message: 'Password admin baru minimal 6 karakter.' });
        return;
      }

      const envKey = normalizeRecoveryKey(process.env.ADMIN_RECOVERY_KEY);
      const saved = serverDb[RECOVERY_KEY_FIELD] as
        | { algo?: string; salt?: string; hash?: string }
        | undefined;
      const hasEnv = envKey.length >= 6;
      const hasSaved = Boolean(saved && saved.salt && saved.hash && saved.algo === 'scrypt');

      if (!hasEnv && !hasSaved) {
        res.status(400).json({
          status: 'not_configured',
          message:
            'Kode Pemulihan Admin belum diatur. Atur terlebih dahulu di menu Profil Saya Admin atau tambahkan secret ADMIN_RECOVERY_KEY pada Environment Variables hosting Anda.',
        });
        return;
      }

      let valid = false;
      if (hasEnv && timingSafeEqualText(envKey, recoveryKey)) {
        valid = true;
      }
      if (!valid && hasSaved && saved?.salt && saved?.hash) {
        const candidateHash = hashRecoveryKeyScrypt(recoveryKey, saved.salt);
        if (timingSafeEqualText(candidateHash, saved.hash)) {
          valid = true;
        }
      }

      if (!valid) {
        recordRecoveryFailure(clientIp);
        res.status(401).json({ status: 'error', message: 'Kode Pemulihan Admin tidak valid.' });
        return;
      }

      const adminIdx = users.findIndex(
        (u) => u && u.role === 'admin' && String(u.username ?? '').toLowerCase() === 'admin'
      );
      const targetIdx = adminIdx >= 0 ? adminIdx : users.findIndex((u) => u && u.role === 'admin');

      if (targetIdx < 0) {
        res.status(404).json({
          status: 'error',
          message: 'Tidak ada akun administrator yang terdaftar di database server.',
        });
        return;
      }

      const targetAdmin = { ...users[targetIdx] };
      const finalUsername = rawNewUsername || String(targetAdmin.username ?? 'admin');

      if (finalUsername.length < 3) {
        res.status(400).json({ status: 'error', message: 'Username baru minimal 3 karakter.' });
        return;
      }

      const duplicate = users.some(
        (u, idx) =>
          idx !== targetIdx && u && String(u.username ?? '').toLowerCase() === finalUsername
      );
      if (duplicate) {
        res.status(409).json({
          status: 'error',
          message: `Username "${finalUsername}" sudah digunakan oleh akun lain.`,
        });
        return;
      }

      targetAdmin.username = finalUsername;
      targetAdmin.password = newPassword;
      targetAdmin.aktif = true;

      const updatedUsers = [...users];
      updatedUsers[targetIdx] = targetAdmin;
      serverDb.users = updatedUsers;
      serverDb.lastSyncedAt = new Date().toISOString();
      saveServerDb(serverDb);
      clearRecoveryFailures(clientIp);

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        status: 'recovered',
        username: String(targetAdmin.username),
        nama: String(targetAdmin.nama ?? 'Administrator'),
        message: 'Akun admin berhasil dipulihkan. Silakan masuk dengan username dan password baru Anda.',
      });
    } catch (err) {
      console.error('[POST /api/admin-recovery] error:', err);
      res.status(500).json({ status: 'error', message: 'Gagal memproses pemulihan akun admin.' });
    }
  });

  // Mount Vite middlewares in development, serve built dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server TPQ berjalan di http://localhost:${PORT} (endpoint /api/sync aktif)`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
