import type { AppDatabase } from './types';

export const OFFLINE_QUEUE_KEY = 'offline_queue';

export const SINGLETON_SYNC_TABLES = ['settings'] as const;

export const ARRAY_SYNC_TABLES = [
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
] as const;

export type SyncTableName =
  | (typeof SINGLETON_SYNC_TABLES)[number]
  | (typeof ARRAY_SYNC_TABLES)[number];

export interface OfflineQueueItem {
  table: SyncTableName;
  action: 'upsert' | 'delete';
  record: Record<string, unknown>;
}

function serializeQueueItem(item: OfflineQueueItem): string {
  return JSON.stringify([item.table, item.action, item.record]);
}

export function loadOfflineQueue(): OfflineQueueItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineQueueItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.table === 'string' &&
        (item.action === 'upsert' || item.action === 'delete') &&
        Boolean(item.record) &&
        typeof item.record === 'object'
    );
  } catch {
    return [];
  }
}

export function saveOfflineQueue(queue: OfflineQueueItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueueOfflineItems(items: OfflineQueueItem[]): OfflineQueueItem[] {
  if (items.length === 0) return loadOfflineQueue();
  const existing = loadOfflineQueue();
  const merged = [...existing, ...items];
  saveOfflineQueue(merged);
  return merged;
}

/**
 * Remove only the exact entries that were sent and confirmed synced,
 * preserving any new mutations queued while the POST request was in flight.
 */
export function removeSyncedOfflineItems(sentItems: OfflineQueueItem[]): OfflineQueueItem[] {
  if (sentItems.length === 0) return loadOfflineQueue();
  const remainingToRemove = new Map<string, number>();
  for (const item of sentItems) {
    const key = serializeQueueItem(item);
    remainingToRemove.set(key, (remainingToRemove.get(key) || 0) + 1);
  }
  const current = loadOfflineQueue();
  const next = current.filter((item) => {
    const key = serializeQueueItem(item);
    const count = remainingToRemove.get(key) || 0;
    if (count > 0) {
      remainingToRemove.set(key, count - 1);
      return false;
    }
    return true;
  });
  saveOfflineQueue(next);
  return next;
}

/**
 * Automatically computes `{ table, action: 'upsert' | 'delete', record }`
 * diffs across all synced tables between `prev` and `next` AppDatabase states.
 */
export function diffDatabaseChanges(prev: AppDatabase, next: AppDatabase): OfflineQueueItem[] {
  const changes: OfflineQueueItem[] = [];

  // Singleton table: settings
  for (const table of SINGLETON_SYNC_TABLES) {
    const prevObj = prev[table];
    const nextObj = next[table];
    if (JSON.stringify(prevObj) !== JSON.stringify(nextObj) && nextObj) {
      changes.push({
        table,
        action: 'upsert',
        record: nextObj as unknown as Record<string, unknown>,
      });
    }
  }

  // Array tables keyed by `id`
  for (const table of ARRAY_SYNC_TABLES) {
    const prevRows = (Array.isArray(prev[table]) ? prev[table] : []) as Array<{ id: string }>;
    const nextRows = (Array.isArray(next[table]) ? next[table] : []) as Array<{ id: string }>;
    if (prevRows === nextRows) continue;

    const prevMap = new Map<string, string>();
    for (const row of prevRows) {
      if (row && typeof row.id === 'string') {
        prevMap.set(row.id, JSON.stringify(row));
      }
    }

    const nextIds = new Set<string>();
    for (const row of nextRows) {
      if (!row || typeof row.id !== 'string') continue;
      nextIds.add(row.id);
      const serialized = JSON.stringify(row);
      if (prevMap.get(row.id) !== serialized) {
        changes.push({
          table,
          action: 'upsert',
          record: row as unknown as Record<string, unknown>,
        });
      }
    }

    for (const row of prevRows) {
      if (row && typeof row.id === 'string' && !nextIds.has(row.id)) {
        changes.push({
          table,
          action: 'delete',
          record: { id: row.id },
        });
      }
    }
  }

  return changes;
}

function normalizeActiveFlag(val: unknown): boolean {
  if (val === false || val === 0 || val === '0' || val === 'false') return false;
  return true;
}

function normalizeUserRow(raw: Record<string, unknown>, idx: number) {
  const username = String(raw.username ?? raw.user_name ?? raw.email ?? `user_${idx + 1}`);
  const nama = String(raw.nama ?? raw.name ?? raw.full_name ?? raw.nama_lengkap ?? username);
  const rawRole = String(raw.role ?? raw.peran ?? 'wali').toLowerCase();
  const role = rawRole === 'admin' || rawRole === 'ustadz' || rawRole === 'wali' ? rawRole : 'wali';
  return {
    ...raw,
    id: String(raw.id ?? `usr_srv_${idx}`),
    username,
    password: String(raw.password ?? ''),
    nama,
    role,
    telepon: String(raw.telepon ?? raw.phone ?? raw.no_hp ?? ''),
    refId: raw.refId ?? raw.ref_id ?? undefined,
    fotoDataUrl: raw.fotoDataUrl ?? raw.foto_url ?? raw.photoUrl ?? undefined,
    aktif: normalizeActiveFlag(raw.aktif ?? raw.is_active ?? raw.active),
  };
}

function normalizeNamedRow(raw: Record<string, unknown>, fallbackPrefix: string, idx: number) {
  const out: Record<string, unknown> = { ...raw };
  out.id = String(raw.id ?? `${fallbackPrefix}_${idx}`);
  if (raw.nama == null) {
    out.nama = String(raw.name ?? raw.nama_lengkap ?? raw.title ?? '-');
  } else {
    out.nama = String(raw.nama);
  }
  return out;
}

const SNAKE_TABLE_ALIASES: Array<[string, SyncTableName]> = [
  ['absensi_santri', 'absensiSantri'],
  ['absensi_ustadz', 'absensiUstadz'],
  ['tagihan_spp', 'tagihan'],
  ['kas_umum', 'kas'],
  ['raport', 'nilaiUjian'],
];

export function enqueueOfflineItemsOnce(items: OfflineQueueItem[]): OfflineQueueItem[] {
  if (items.length === 0) return loadOfflineQueue();
  const existing = loadOfflineQueue();
  const seen = new Set(
    existing.map((it) => {
      const id = typeof it.record.id === 'string' ? it.record.id : '__singleton__';
      return `${it.table}::${it.action}::${id}`;
    })
  );
  const toAdd: OfflineQueueItem[] = [];
  for (const item of items) {
    const id = typeof item.record.id === 'string' ? item.record.id : '__singleton__';
    const key = `${item.table}::${item.action}::${id}`;
    if (!seen.has(key)) {
      seen.add(key);
      toAdd.push(item);
    }
  }
  if (toAdd.length === 0) return existing;
  const merged = [...existing, ...toAdd];
  saveOfflineQueue(merged);
  return merged;
}

function isNonEmptyObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val) && Object.keys(val as Record<string, unknown>).length > 0;
}

function isNonEmptyArray(val: unknown): val is Array<unknown> {
  return Array.isArray(val) && val.length > 0;
}

export interface MergeSyncResult {
  db: AppDatabase;
  backfillItems: OfflineQueueItem[];
}

export function mergeServerPayloadWithBackfill(
  payload: unknown,
  fallback: AppDatabase
): MergeSyncResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const rawObj = payload as Record<string, unknown>;
  const source =
    rawObj.data && typeof rawObj.data === 'object' && !Array.isArray(rawObj.data)
      ? (rawObj.data as Record<string, unknown>)
      : rawObj;

  const hasAnyKnownKey =
    'settings' in source ||
    'lembaga' in source ||
    ARRAY_SYNC_TABLES.some((t) => t in source) ||
    SNAKE_TABLE_ALIASES.some(([alias]) => alias in source);
  if (!hasAnyKnownKey) return null;

  const merged: AppDatabase = {
    ...fallback,
    version:
      typeof source.version === 'number'
        ? source.version
        : typeof rawObj.version === 'number'
        ? rawObj.version
        : fallback.version,
    lastSyncedAt:
      typeof source.lastSyncedAt === 'string'
        ? source.lastSyncedAt
        : typeof rawObj.lastSyncedAt === 'string'
        ? rawObj.lastSyncedAt
        : new Date().toISOString(),
    syncQueue: fallback.syncQueue || [],
  };

  const backfillItems: OfflineQueueItem[] = [];

  // Singleton: settings (or lembaga[0] alias) — only overwrite if server sends a non-empty object
  if (isNonEmptyObject(source.settings)) {
    merged.settings = { ...fallback.settings, ...source.settings };
  } else if (isNonEmptyArray(source.lembaga) && isNonEmptyObject(source.lembaga[0])) {
    merged.settings = { ...fallback.settings, ...source.lembaga[0] };
  } else if (isNonEmptyObject(fallback.settings)) {
    merged.settings = fallback.settings;
    backfillItems.push({
      table: 'settings',
      action: 'upsert',
      record: fallback.settings as unknown as Record<string, unknown>,
    });
  }

  // Reverse alias lookup so every table checks both camelCase and snake_case keys
  const aliasByTarget = new Map<SyncTableName, string>();
  for (const [alias, target] of SNAKE_TABLE_ALIASES) {
    aliasByTarget.set(target, alias);
  }

  const mutable = merged as unknown as Record<string, unknown>;
  const fallbackMutable = fallback as unknown as Record<string, unknown>;

  for (const table of ARRAY_SYNC_TABLES) {
    const alias = aliasByTarget.get(table);
    const rawPrimary = source[table];
    const rawAlias = alias ? source[alias] : undefined;
    const serverRows = isNonEmptyArray(rawPrimary)
      ? rawPrimary
      : isNonEmptyArray(rawAlias)
      ? rawAlias
      : null;

    if (serverRows) {
      if (table === 'users') {
        mutable[table] = (serverRows as Array<Record<string, unknown>>)
          .filter((r) => r && typeof r === 'object')
          .map((r, i) => normalizeUserRow(r, i));
      } else if (table === 'santri' || table === 'ustadz' || table === 'kelas' || table === 'wali') {
        mutable[table] = (serverRows as Array<Record<string, unknown>>)
          .filter((r) => r && typeof r === 'object')
          .map((r, i) => normalizeNamedRow(r, table, i));
      } else {
        mutable[table] = serverRows;
      }
    } else {
      // Server collection is empty or undefined -> keep local/default data & queue it for next sync
      const localRows = fallbackMutable[table];
      if (isNonEmptyArray(localRows)) {
        mutable[table] = localRows;
        for (const row of localRows) {
          if (row && typeof row === 'object' && !Array.isArray(row)) {
            const rec = row as Record<string, unknown>;
            if (typeof rec.id === 'string' && rec.id.trim()) {
              backfillItems.push({
                table,
                action: 'upsert',
                record: rec,
              });
            }
          }
        }
      }
    }
  }

  return { db: merged, backfillItems };
}

export function mergeServerPayload(
  payload: unknown,
  fallback: AppDatabase
): AppDatabase | null {
  return mergeServerPayloadWithBackfill(payload, fallback)?.db ?? null;
}

export async function fetchServerSync(): Promise<unknown | null> {
  const res = await fetch('/api/sync', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return null;
  return res.json();
}

export async function pushOfflineQueue(
  queue: OfflineQueueItem[]
): Promise<{ status: string; processed?: number; lastSyncedAt?: string }> {
  const res = await fetch('/api/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ queue }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Respons server bukan JSON');
  }
  return res.json() as Promise<{ status: string; processed?: number; lastSyncedAt?: string }>;
}

/**
 * Builds a clean serializable full-state object containing all domain collections
 * (omitting client-only syncQueue logs) for POST /api/sync { state }.
 */
export function buildSyncStatePayload(db: AppDatabase): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    version: db.version,
    lastSyncedAt: db.lastSyncedAt,
    settings: db.settings,
  };
  const source = db as unknown as Record<string, unknown>;
  for (const table of ARRAY_SYNC_TABLES) {
    payload[table] = Array.isArray(source[table]) ? source[table] : [];
  }
  return payload;
}

/**
 * Computes a deterministic snapshot string of all synced domain collections
 * (excluding client-only syncQueue and lastSyncedAt metadata) so useEffect
 * auto-save only triggers on actual data mutations and avoids feedback loops.
 */
export function computeSyncSnapshotHash(db: AppDatabase): string {
  const snapshot: Record<string, unknown> = {
    settings: db.settings,
  };
  const source = db as unknown as Record<string, unknown>;
  for (const table of ARRAY_SYNC_TABLES) {
    snapshot[table] = Array.isArray(source[table]) ? source[table] : [];
  }
  return JSON.stringify(snapshot);
}

export async function pushFullState(
  state: Record<string, unknown>
): Promise<{ status: string; processed?: number; savedCollections?: number; lastSyncedAt?: string }> {
  const res = await fetch('/api/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ state }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Respons server bukan JSON');
  }
  return res.json() as Promise<{
    status: string;
    processed?: number;
    savedCollections?: number;
    lastSyncedAt?: string;
  }>;
}
