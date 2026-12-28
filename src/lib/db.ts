import type { AppDatabase } from './types';
import { createSeedDatabase } from './seed';

const DB_NAME = 'si_tpq_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const RECORD_KEY = 'main';
const LS_FALLBACK_KEY = 'si_tpq_offline_state_v1';
const DB_INITIALIZED_KEY = 'si_tpq_db_initialized_v1';

export function isDatabaseInitialized(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DB_INITIALIZED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markDatabaseInitialized(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DB_INITIALIZED_KEY, 'true');
  } catch {
    // ignore storage errors
  }
}

export function hasRealRecords(db: AppDatabase | null | undefined): boolean {
  if (!db) return false;
  return (
    (Array.isArray(db.santri) && db.santri.length > 0) ||
    (Array.isArray(db.ustadz) && db.ustadz.length > 0) ||
    (Array.isArray(db.kelas) && db.kelas.length > 0) ||
    (Array.isArray(db.wali) && db.wali.length > 0) ||
    (Array.isArray(db.kas) && db.kas.length > 0) ||
    (Array.isArray(db.tagihan) && db.tagihan.length > 0) ||
    (Array.isArray(db.absensiSantri) && db.absensiSantri.length > 0) ||
    (Array.isArray(db.setoran) && db.setoran.length > 0) ||
    (Array.isArray(db.users) && db.users.length > 1) ||
    Boolean(db.lastSyncedAt)
  );
}

function openIndexedDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB tidak tersedia'));
      return;
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('IndexedDB timeout'));
      }
    }, 1200);

    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => {
        if (settled) {
          req.result.close();
          return;
        }
        settled = true;
        window.clearTimeout(timer);
        resolve(req.result);
      };
      req.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(req.error);
      };
      req.onblocked = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(new Error('IndexedDB diblokir'));
      };
    } catch (err) {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        reject(err);
      }
    }
  });
}

export function createEmptyDatabase(): AppDatabase {
  const blank = createSeedDatabase();
  return {
    ...blank,
    santri: [],
    ustadz: [],
    kelas: [],
    wali: [],
    tagihan: [],
    kas: [],
    absensiSantri: [],
    absensiUstadz: [],
    setoran: [],
    nilaiUjian: [],
    mutabaah: [],
    payroll: [],
    pengumuman: [],
    mapel: [],
    kalenderPendidikan: [],
    komponenNilai: [],
    nilaiKomponen: [],
    sharedReports: [],
    users: blank.users.filter((u) => u.role === 'admin'),
    syncQueue: [],
  };
}

export async function loadDatabase(): Promise<AppDatabase> {
  // Try IndexedDB first
  try {
    const idb = await openIndexedDB();
    const record = await new Promise<AppDatabase | undefined>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(RECORD_KEY);
      getReq.onsuccess = () => resolve(getReq.result as AppDatabase | undefined);
      getReq.onerror = () => reject(getReq.error);
    });
    idb.close();
    if (record && record.settings && Array.isArray(record.santri)) {
      if (hasRealRecords(record)) {
        markDatabaseInitialized();
      }
      return record;
    }
  } catch {
    // Fall through to localStorage
  }

  // Fallback to localStorage
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppDatabase;
      if (parsed && parsed.settings && Array.isArray(parsed.santri)) {
        if (hasRealRecords(parsed)) {
          markDatabaseInitialized();
        }
        return parsed;
      }
    }
  } catch {
    // Ignore corrupt localStorage
  }

  // Return an empty shell so GET /api/sync can hydrate real server data first without ever injecting dummy rows
  return createEmptyDatabase();
}

export async function saveDatabase(db: AppDatabase): Promise<void> {
  if (hasRealRecords(db)) {
    markDatabaseInitialized();
  }
  // Mirror to LocalStorage for instant recovery (strip error silently if quota exceeded)
  try {
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(db));
  } catch {
    // IndexedDB handles larger payloads like uploaded base64 images
  }

  try {
    const idb = await openIndexedDB();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const putReq = store.put(db, RECORD_KEY);
      putReq.onsuccess = () => resolve();
      putReq.onerror = () => reject(putReq.error);
    });
    idb.close();
  } catch {
    // Already persisted to localStorage fallback
  }
}

export async function resetDatabase(): Promise<AppDatabase> {
  const seed = createSeedDatabase();
  markDatabaseInitialized();
  await saveDatabase(seed);
  return seed;
}
