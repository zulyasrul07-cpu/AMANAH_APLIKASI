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

export function mergeServerPayload(
  payload: unknown,
  fallback: AppDatabase
): AppDatabase | null {
  if (!payload || typeof payload !== 'object') return null;
  const rawObj = payload as Record<string, unknown>;
  const source =
    rawObj.data && typeof rawObj.data === 'object'
      ? (rawObj.data as Record<string, unknown>)
      : rawObj;

  const hasAnyTable =
    Boolean(source.settings) ||
    ARRAY_SYNC_TABLES.some((t) => Array.isArray(source[t]));
  if (!hasAnyTable) return null;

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

  if (source.settings && typeof source.settings === 'object') {
    merged.settings = source.settings as AppDatabase['settings'];
  }

  const mutable = merged as unknown as Record<string, unknown>;
  for (const table of ARRAY_SYNC_TABLES) {
    if (Array.isArray(source[table])) {
      mutable[table] = source[table];
    }
  }

  return merged;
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
