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
