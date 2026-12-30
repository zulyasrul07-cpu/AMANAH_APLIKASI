import { GoogleGenAI } from '@google/genai';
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

const AI_RATE_WINDOW_MS = 60 * 1000;
const AI_MAX_REQUESTS_PER_WINDOW = 30;
const aiRateBuckets = new Map<string, { count: number; resetAt: number }>();

let sharedGeminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!sharedGeminiClient) {
    sharedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedGeminiClient;
}

function checkAiRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = aiRateBuckets.get(ip);
  if (!entry || now >= entry.resetAt) {
    aiRateBuckets.set(ip, { count: 1, resetAt: now + AI_RATE_WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= AI_MAX_REQUESTS_PER_WINDOW) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count += 1;
  return { allowed: true };
}

const AI_NARRATIVE_PROMPTS: Record<string, { system: string; task: string }> = {
  pengumuman: {
    system:
      'Anda adalah staf tata usaha Taman Pendidikan Al-Qur\'an (TPQ) yang menulis pengumuman resmi berbahasa Indonesia yang santun, hangat, ringkas, dan Islami. Balas HANYA dengan isi pengumuman siap pakai tanpa judul ulang, tanpa tanda markdown (* atau #), dan tanpa kalimat pembuka dari asisten.',
    task:
      'Susun isi pengumuman resmi 1–2 paragraf singkat (sekitar 45–95 kata) yang jelas dan sopan untuk Ustadz/Ustadzah serta Wali Santri. Awali dengan salam singkat bila sesuai konteks dan akhiri dengan ucapan terima kasih/doa.',
  },
  raport_catatan: {
    system:
      'Anda adalah Ustadz/Ustadzah pembimbing TPQ yang menulis catatan perkembangan raport santri secara hangat, objektif, memotivasi, dan Islami dalam bahasa Indonesia baku yang bersahabat. Balas HANYA dengan teks catatan siap cetak tanpa tanda markdown dan tanpa kalimat pembuka.',
    task:
      'Susun catatan evaluasi dan motivasi raport santri (2–3 kalimat padat, 35–70 kata) berdasarkan capaian nilai, kehadiran, sikap, dan status kelulusan santri. Beri apresiasi atas kekuatan santri serta saran belajar murajaah yang membangun bersama orang tua di rumah.',
  },
  setoran_catatan: {
    system:
      'Anda adalah pengajar tahfidz/tilawah TPQ yang menulis catatan singkat evaluasi setoran santri dalam bahasa Indonesia yang ramah dan spesifik. Balas HANYA dengan 1 kalimat catatan evaluasi (12–28 kata) tanpa tanda markdown atau kutip.',
    task:
      'Susun catatan pembimbing singkat untuk setoran ini berdasarkan nilai kelancaran, tajwid, makhraj, predikat, dan materi bacaan/hafalan.',
  },
  absensi_materi: {
    system:
      'Anda adalah Ustadz/Ustadzah TPQ yang mencatat ringkasan materi pertemuan mengajar secara profesional dan ringkas dalam bahasa Indonesia. Balas HANYA dengan 1 kalimat deskripsi materi (8–22 kata) tanpa tanda markdown atau kutip.',
    task:
      'Susun deskripsi singkat materi/catatan pertemuan mengajar yang rapi untuk arsip absensi guru berdasarkan data kelas, sesi, jenis pertemuan (reguler/badal), dan kata kunci bila ada.',
  },
  mapel_keterangan: {
    system:
      'Anda adalah penyusun kurikulum TPQ yang menulis deskripsi singkat mata pelajaran dalam bahasa Indonesia resmi dan jelas. Balas HANYA dengan 1–2 kalimat deskripsi (18–38 kata) tanpa tanda markdown.',
    task:
      'Susun deskripsi tujuan dan ruang lingkup kompetensi untuk mata pelajaran TPQ ini berdasarkan nama dan kategorinya.',
  },
  kalender_keterangan: {
    system:
      'Anda adalah koordinator akademik TPQ yang menulis keterangan singkat agenda kalender pendidikan berbahasa Indonesia yang informatif dan rapi. Balas HANYA dengan 1–2 kalimat (15–35 kata) tanpa tanda markdown.',
    task:
      'Susun deskripsi keterangan kegiatan/agenda kalender pendidikan ini berdasarkan judul, jenis agenda, dan rentang tanggalnya.',
  },
  komponen_keterangan: {
    system:
      'Anda adalah koordinator evaluasi akademik TPQ yang menulis deskripsi rubrik komponen penilaian dalam bahasa Indonesia yang jelas. Balas HANYA dengan 1–2 kalimat (15–35 kata) tanpa tanda markdown.',
    task:
      'Susun keterangan kriteria dan fokus penilaian untuk komponen nilai ini berdasarkan nama, kategori, bobot, dan mata pelajaran terkait.',
  },
  payroll_catatan: {
    system:
      'Anda adalah bendahara administrasi TPQ yang menulis catatan ringkas dan sopan pada slip gaji Ustadz/Ustadzah dalam bahasa Indonesia. Balas HANYA dengan 1 kalimat singkat (10–26 kata) tanpa tanda markdown.',
    task:
      'Susun catatan slip gaji profesional yang merangkum komponen honor mengajar/badal, tunjangan, bonus, atau potongan (jika ada) disertai ucapan terima kasih singkat.',
  },
  kas_keterangan: {
    system:
      'Anda adalah bendahara TPQ yang menulis uraian transaksi Buku Kas Umum secara rapi, akuntabel, dan ringkas dalam bahasa Indonesia. Balas HANYA dengan 1 frasa atau kalimat pendek (5–16 kata) tanpa tanda markdown atau titik berlebihan.',
    task:
      'Susun uraian/keterangan transaksi kas yang jelas untuk pembukuan berdasarkan jenis, kategori, donatur (jika ada), nominal, dan kata kunci awal.',
  },
  settings_tagline: {
    system:
      'Anda adalah penulis profil lembaga pendidikan Islam yang menyusun slogan/subjudul kop surat TPQ yang singkat, bermakna, dan elegan dalam bahasa Indonesia. Balas HANYA dengan 1 baris slogan (5–11 kata) tanpa tanda kutip atau markdown.',
    task:
      'Susun slogan atau subjudul resmi untuk kop surat lembaga TPQ ini.',
  },
  laporan_ringkasan: {
    system:
      'Anda adalah pimpinan/sekretaris TPQ yang menulis ringkasan eksekutif laporan bulanan untuk dikirim kepada donatur atau wali santri secara transparan, hangat, santun, dan Islami dalam bahasa Indonesia. Balas HANYA dengan teks ringkasan siap kirim (2–3 paragraf singkat, 70–130 kata) tanpa tanda markdown (# atau **).',
    task:
      'Susun ringkasan laporan lembaga berdasarkan data absensi, hafalan, serta pemasukan/pengeluaran keuangan yang diberikan agar mudah dibaca dan membangun kepercayaan wali santri serta donatur.',
  },
};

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

  // POST /api/ai-narrative — Server-side Gemini Interactions API endpoint for Admin & Ustadz descriptions
  app.post('/api/ai-narrative', async (req, res) => {
    try {
      const clientIp = getClientIp(req);
      const rate = checkAiRateLimit(clientIp);
      if (!rate.allowed) {
        res.status(429).json({
          status: 'error',
          message: `Batas permintaan AI tercapai. Coba lagi dalam ${rate.retryAfterSec || 30} detik.`,
        });
        return;
      }

      const body = req.body as
        | { prompt?: unknown; kind?: unknown; context?: unknown; hint?: unknown }
        | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ status: 'error', message: 'Format permintaan tidak valid.' });
        return;
      }

      const kind = typeof body.kind === 'string' ? body.kind.trim() : '';
      const spec = kind ? AI_NARRATIVE_PROMPTS[kind] : undefined;
      const directPrompt =
        typeof body.prompt === 'string'
          ? body.prompt.replace(/\r\n/g, '\n').trim().slice(0, 2000)
          : '';

      if (kind && !spec && !directPrompt) {
        res.status(400).json({ status: 'error', message: 'Jenis narasi AI tidak dikenali.' });
        return;
      }
      if (!spec && !directPrompt) {
        res.status(400).json({
          status: 'error',
          message: 'Permintaan harus berisi prompt atau jenis narasi yang valid.',
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          status: 'error',
          message:
            'Kunci layanan AI (GEMINI_API_KEY) belum tersedia. Silakan atur pada panel Settings > Secrets.',
        });
        return;
      }

      const systemInstruction =
        spec?.system ||
        "Anda adalah asisten penulisan administrasi Taman Pendidikan Al-Qur'an (TPQ) berbahasa Indonesia yang santun, ringkas, jelas, dan Islami. Balas HANYA dengan teks narasi siap pakai tanpa tanda markdown (* atau #) dan tanpa kalimat pembuka dari asisten.";

      let finalInput = '';
      if (spec && body.context && typeof body.context === 'object' && !Array.isArray(body.context)) {
        const contextLines: string[] = [];
        for (const [k, v] of Object.entries(body.context as Record<string, unknown>)) {
          if (DANGEROUS_KEYS.has(k) || v === null || v === undefined) continue;
          const cleanVal = String(v).replace(/\s+/g, ' ').trim().slice(0, 400);
          if (!cleanVal) continue;
          contextLines.push(`- ${k}: ${cleanVal}`);
          if (contextLines.length >= 20) break;
        }

        const hint =
          typeof body.hint === 'string' ? body.hint.replace(/\s+/g, ' ').trim().slice(0, 350) : '';

        const promptParts = [spec.task];
        if (contextLines.length > 0) {
          promptParts.push('', 'Data konteks:', ...contextLines);
        }
        if (hint) {
          promptParts.push('', `Arahan / draf singkat pengguna: ${hint}`);
        }
        finalInput = promptParts.join('\n');
      } else {
        finalInput = directPrompt;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        input: finalInput,
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });

      const rawText = (interaction.output_text ?? '')
        .replace(/^["'`]+|["'`]+$/g, '')
        .trim();

      if (!rawText) {
        res.status(502).json({
          status: 'error',
          message: 'Model AI belum mengembalikan teks deskripsi. Silakan coba kembali.',
        });
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({ status: 'ok', text: rawText });
    } catch (err: unknown) {
      const e = err as { status?: number; code?: string | number; message?: string };
      console.error('[POST /api/ai-narrative] error:', e?.message || err);
      const msg = String(e?.message || '');
      const status = Number(e?.status || e?.code) || 500;
      if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
        res.status(403).json({
          status: 'error',
          message: 'API key Gemini tidak valid atau belum memiliki akses. Periksa panel Settings > Secrets.',
        });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
        res.status(429).json({
          status: 'error',
          message: 'Kuota API Gemini sedang penuh. Coba beberapa saat lagi atau periksa paket di Settings > Secrets.',
        });
        return;
      }
      res.status(500).json({
        status: 'error',
        message: 'Terjadi kendala saat membuat narasi otomatis. Silakan coba lagi.',
      });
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
