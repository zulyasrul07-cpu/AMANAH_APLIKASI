import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createEmptyDatabase,
  hasRealRecords,
  isDatabaseInitialized,
  loadDatabase,
  markDatabaseInitialized,
  resetDatabase,
  saveDatabase,
} from '../lib/db';
import { purgeExpiredAttendancePhotos } from '../lib/attendancePrivacy';
import { createSeedDatabase } from '../lib/seed';
import {
  ARRAY_SYNC_TABLES,
  buildSyncStatePayload,
  computeSyncSnapshotHash,
  diffDatabaseChanges,
  enqueueOfflineItems,
  enqueueOfflineItemsOnce,
  fetchServerSync,
  loadOfflineQueue,
  mergeServerPayloadWithBackfill,
  pushFullState,
  saveOfflineQueue,
} from '../lib/sync';
import type { OfflineQueueItem } from '../lib/sync';
import type {
  AppDatabase,
  PrintDocumentType,
  PublicReportKind,
  SyncQueueItem,
  UserAccount,
} from '../lib/types';
import { darkenHex, lightenHex, uid } from '../lib/utils';

const SESSION_KEY = 'si_tpq_session_user_id';
const AUTO_SAVE_DEBOUNCE_MS = 500;

export type CloudSyncStatus = 'idle' | 'saving' | 'saved' | 'local' | 'offline';

export interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

interface AppContextValue {
  db: AppDatabase | null;
  ready: boolean;
  currentUser: UserAccount | null;
  isOnline: boolean;
  simulatedOffline: boolean;
  serverReachable: boolean | null;
  cloudSyncStatus: CloudSyncStatus;
  lastCloudSyncAt: string | null;
  pendingSyncCount: number;
  offlineQueueItems: OfflineQueueItem[];
  isSyncing: boolean;
  printDoc: PrintDocumentType | null;
  toasts: ToastMessage[];
  login: (username: string, password: string) => { ok: boolean; error?: string };
  logout: () => void;
  updateDb: (
    updater: (prev: AppDatabase) => AppDatabase,
    queueMeta?: { action: SyncQueueItem['action']; entity: string; summary: string }
  ) => void;
  toggleSimulatedOffline: () => void;
  syncNow: (options?: { silent?: boolean }) => Promise<void>;
  refreshFromServer: () => Promise<boolean>;
  clearSyncedHistory: () => void;
  openPrint: (doc: PrintDocumentType) => void;
  closePrint: () => void;
  triggerPrint: () => void;
  publicReport: {
    active: boolean;
    jenis: PublicReportKind;
    periode?: string;
    kelasId?: string;
    startDate?: string;
    endDate?: string;
    slug?: string;
  } | null;
  openPublicReport: (params: {
    jenis: PublicReportKind;
    periode?: string;
    kelasId?: string;
    startDate?: string;
    endDate?: string;
    slug?: string;
  }) => void;
  closePublicReport: () => void;
  resetAllData: () => Promise<void>;
  notify: (text: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function fillEmptyWithSeed(current: AppDatabase): { db: AppDatabase; seeded: boolean } {
  // Never inject dummy/seed data if the database has already been initialized or contains real records
  if (isDatabaseInitialized() || hasRealRecords(current)) {
    markDatabaseInitialized();
    return { db: current, seeded: false };
  }

  const needsSeed =
    !Array.isArray(current.santri) ||
    current.santri.length === 0 ||
    !Array.isArray(current.kelas) ||
    current.kelas.length === 0;
  if (!needsSeed) {
    markDatabaseInitialized();
    return { db: current, seeded: false };
  }

  const seed = createSeedDatabase();
  const next: AppDatabase = {
    ...current,
    settings:
      current.settings && Object.keys(current.settings).length > 0
        ? current.settings
        : seed.settings,
  };
  const nextMutable = next as unknown as Record<string, unknown>;
  const seedMutable = seed as unknown as Record<string, unknown>;

  for (const table of ARRAY_SYNC_TABLES) {
    const existingRows = nextMutable[table];
    if (!Array.isArray(existingRows) || existingRows.length === 0) {
      nextMutable[table] = seedMutable[table];
    }
  }

  markDatabaseInitialized();
  return { db: next, seeded: true };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<AppDatabase | null>(null);
  const [ready, setReady] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [serverReachable, setServerReachable] = useState<boolean | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle'
  );
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [offlineQueueItems, setOfflineQueueItems] = useState<OfflineQueueItem[]>(() =>
    loadOfflineQueue()
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [printDoc, setPrintDoc] = useState<PrintDocumentType | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [publicReport, setPublicReport] = useState<AppContextValue['publicReport']>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const lap = sp.get('laporan');
      if (!lap) return null;
      const valid: PublicReportKind[] = [
        'hub',
        'laporan_absensi',
        'laporan_keuangan',
        'laporan_donatur',
        'laporan_hafalan',
        'kalender',
      ];
      const jenis: PublicReportKind = valid.includes(lap as PublicReportKind)
        ? (lap as PublicReportKind)
        : 'hub';
      return {
        active: true,
        jenis,
        periode: sp.get('periode') || undefined,
        kelasId: sp.get('kelas') || undefined,
        startDate: sp.get('dari') || undefined,
        endDate: sp.get('sampai') || undefined,
        slug: sp.get('slug') || undefined,
      };
    } catch {
      return null;
    }
  });

  const isOnline = browserOnline && !simulatedOffline;
  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;
  const dbRef = useRef<AppDatabase | null>(null);
  dbRef.current = db;
  const hydratedRef = useRef(false);
  const lastPushedHashRef = useRef<string>('');
  const syncInFlightRef = useRef(false);
  const autoSaveTimerRef = useRef<number | null>(null);

  const notify = useCallback((text: string, type: ToastMessage['type'] = 'success') => {
    const id = uid('tst');
    setToasts((prev) => [...prev.slice(-3), { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshQueueState = useCallback(() => {
    setOfflineQueueItems(loadOfflineQueue());
  }, []);

  const markSyncCompleted = useCallback(async (pushedHash: string, nowIso: string) => {
    lastPushedHashRef.current = pushedHash;
    setServerReachable(true);
    setCloudSyncStatus('saved');
    setLastCloudSyncAt(nowIso);

    const currentDb = dbRef.current;
    const latestHash = currentDb ? computeSyncSnapshotHash(currentDb) : '';
    if (latestHash === pushedHash) {
      saveOfflineQueue([]);
      setOfflineQueueItems([]);
    }

    if (currentDb) {
      const hasUnsyncedLog = currentDb.syncQueue.some((item) => !item.synced);
      const updatedDb: AppDatabase = {
        ...currentDb,
        lastSyncedAt: nowIso,
        syncQueue: hasUnsyncedLog
          ? currentDb.syncQueue.map((item) =>
              item.synced ? item : { ...item, synced: true, syncedAt: nowIso }
            )
          : currentDb.syncQueue,
      };
      dbRef.current = updatedDb;
      setDb(updatedDb);
      await saveDatabase(updatedDb);
    }
  }, []);

  const pushStateSnapshot = useCallback(
    async (
      targetDb: AppDatabase,
      options?: { silent?: boolean; successMessage?: string }
    ): Promise<boolean> => {
      const silent = Boolean(options?.silent);
      if (!isOnlineRef.current) {
        setCloudSyncStatus('offline');
        if (!silent) {
          notify('Tidak dapat sinkronisasi saat offline. Aktifkan koneksi terlebih dahulu.', 'warning');
        }
        return false;
      }
      if (syncInFlightRef.current) return false;

      const snapshotHash = computeSyncSnapshotHash(targetDb);
      const payload = buildSyncStatePayload(targetDb);

      syncInFlightRef.current = true;
      setIsSyncing(true);
      setCloudSyncStatus('saving');

      try {
        const result = await pushFullState(payload);
        if (result.status === 'synced') {
          const nowIso = result.lastSyncedAt || new Date().toISOString();
          await markSyncCompleted(snapshotHash, nowIso);
          if (!silent) {
            notify(
              options?.successMessage || 'Seluruh data berhasil tersimpan di Cloud.',
              'success'
            );
          }
          return true;
        }
        setServerReachable(false);
        setCloudSyncStatus('local');
        if (!silent) {
          notify('Server belum mengonfirmasi penyimpanan. Data tetap aman di lokal.', 'warning');
        }
        return false;
      } catch {
        setServerReachable(false);
        setCloudSyncStatus('local');
        if (!silent) {
          notify('Gagal terhubung ke Cloud. Data tetap tersimpan di LocalStorage.', 'warning');
        }
        return false;
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
        refreshQueueState();
      }
    },
    [markSyncCompleted, notify, refreshQueueState]
  );

  const syncNow = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      const currentDb = dbRef.current;
      if (!currentDb) return;
      if (!isOnlineRef.current) {
        setCloudSyncStatus('offline');
        if (!silent) {
          notify('Tidak dapat sinkronisasi saat offline. Aktifkan koneksi terlebih dahulu.', 'warning');
        }
        return;
      }

      const currentHash = computeSyncSnapshotHash(currentDb);
      const pendingQueue = loadOfflineQueue();

      // Always send full state when there are unsaved changes, pending offline queue, or manual click
      if (pendingQueue.length > 0 || currentHash !== lastPushedHashRef.current || !silent) {
        await pushStateSnapshot(currentDb, {
          silent,
          successMessage:
            pendingQueue.length > 0
              ? `${pendingQueue.length} perubahan berhasil disimpan ke Cloud.`
              : 'Seluruh data berhasil tersimpan di Cloud.',
        });
        return;
      }

      // Silent idle sync check: pull fresh state from GET /api/sync
      try {
        const payload = await fetchServerSync();
        if (!payload) {
          setServerReachable(false);
          setCloudSyncStatus('local');
          return;
        }
        const merged = mergeServerPayloadWithBackfill(payload, currentDb);
        if (!merged) {
          setServerReachable(false);
          setCloudSyncStatus('local');
          return;
        }
        const { db: ensuredDb, seeded } = fillEmptyWithSeed(merged.db);
        await saveDatabase(ensuredDb);
        dbRef.current = ensuredDb;
        setDb(ensuredDb);
        if (seeded || merged.backfillItems.length > 0) {
          await pushStateSnapshot(ensuredDb, { silent: true });
        } else {
          lastPushedHashRef.current = computeSyncSnapshotHash(ensuredDb);
          setServerReachable(true);
          setCloudSyncStatus('saved');
          setLastCloudSyncAt(ensuredDb.lastSyncedAt || new Date().toISOString());
        }
      } catch {
        setServerReachable(false);
        setCloudSyncStatus('local');
      }
    },
    [notify, pushStateSnapshot]
  );

  const refreshFromServer = useCallback(async (): Promise<boolean> => {
    const currentDb = dbRef.current;
    if (!currentDb) return false;
    try {
      const payload = await fetchServerSync();
      if (!payload) return false;
      const merged = mergeServerPayloadWithBackfill(payload, currentDb);
      if (!merged) return false;
      const cleanedPhotos = purgeExpiredAttendancePhotos(merged.db.absensiUstadz || []);
      const nextDb =
        cleanedPhotos.purgedCount > 0
          ? { ...merged.db, absensiUstadz: cleanedPhotos.records }
          : merged.db;
      lastPushedHashRef.current = computeSyncSnapshotHash(nextDb);
      dbRef.current = nextDb;
      setDb(nextDb);
      await saveDatabase(nextDb);
      setServerReachable(true);
      setCloudSyncStatus('saved');
      setLastCloudSyncAt(nextDb.lastSyncedAt || new Date().toISOString());
      return true;
    } catch {
      return false;
    }
  }, []);

  // Initial load: check local & GET /api/sync; auto-seed dummy santri/kelas/ustadz/wali if still empty and POST immediately
  useEffect(() => {
    let active = true;
    let bootCompleted = false;

    const bootFallbackTimer = window.setTimeout(() => {
      if (!active || bootCompleted) return;
      bootCompleted = true;
      // Do NOT mark or push dummy data from the fallback timer — only provide a safe in-memory state
      // so a slow storage read can never overwrite real server/local data.
      if (!dbRef.current) {
        const safeState = createEmptyDatabase();
        dbRef.current = safeState;
        setDb(safeState);
      }
      setReady(true);
      setCloudSyncStatus('local');
    }, 2000);

    loadDatabase()
      .catch(() => createEmptyDatabase())
      .then(async (loaded) => {
        if (!active) return;
        bootCompleted = true;
        window.clearTimeout(bootFallbackTimer);

        const localHash = computeSyncSnapshotHash(loaded);
        dbRef.current = loaded;
        setDb(loaded);
        setReady(true);
        refreshQueueState();

        if (typeof navigator === 'undefined' || !navigator.onLine) {
          const { db: ensuredOffline, seeded } = fillEmptyWithSeed(loaded);
          if (seeded) {
            await saveDatabase(ensuredOffline);
            if (!active) return;
            dbRef.current = ensuredOffline;
            setDb(ensuredOffline);
          }
          lastPushedHashRef.current = localHash;
          setServerReachable(false);
          setCloudSyncStatus('offline');
          hydratedRef.current = true;
          return;
        }

        const pendingAtBoot = loadOfflineQueue();
        let candidateDb: AppDatabase = loaded;
        let shouldPushInitialState = false;

        if (pendingAtBoot.length > 0) {
          // Local has unsent offline mutations — preserve them and push full state to server
          shouldPushInitialState = true;
        } else {
          try {
            const serverPayload = await fetchServerSync();
            if (!active) return;
            if (serverPayload) {
              const merged = mergeServerPayloadWithBackfill(serverPayload, loaded);
              if (merged) {
                candidateDb = merged.db;
                if (hasRealRecords(merged.db)) {
                  markDatabaseInitialized();
                }
                setServerReachable(true);
                if (merged.backfillItems.length > 0 && hasRealRecords(loaded)) {
                  shouldPushInitialState = true;
                  setOfflineQueueItems(enqueueOfflineItemsOnce(merged.backfillItems));
                }
              }
            } else {
              setServerReachable(false);
              setCloudSyncStatus('local');
            }
          } catch {
            if (!active) return;
            setServerReachable(false);
            setCloudSyncStatus('local');
          }
        }

        // If santri (or kelas) is still empty in both LocalStorage and GET /api/sync,
        // automatically seed initial dummy data and immediately POST { state } to /api/sync.
        const { db: seededDb, seeded } = fillEmptyWithSeed(candidateDb);
        const cleanedBootPhotos = purgeExpiredAttendancePhotos(seededDb.absensiUstadz || []);
        const finalDb =
          cleanedBootPhotos.purgedCount > 0
            ? { ...seededDb, absensiUstadz: cleanedBootPhotos.records }
            : seededDb;
        if (seeded || cleanedBootPhotos.purgedCount > 0) {
          shouldPushInitialState = true;
        }

        await saveDatabase(finalDb);
        if (!active) return;
        dbRef.current = finalDb;
        setDb(finalDb);

        if (shouldPushInitialState) {
          hydratedRef.current = true;
          await pushStateSnapshot(finalDb, {
            silent: !seeded && pendingAtBoot.length === 0,
            successMessage: seeded
              ? 'Data contoh awal berhasil dimuat & tersimpan di Cloud.'
              : 'Data berhasil disinkronkan ke Cloud.',
          });
        } else {
          lastPushedHashRef.current = computeSyncSnapshotHash(finalDb);
          setCloudSyncStatus((prev) => (prev === 'local' ? 'local' : 'saved'));
          setLastCloudSyncAt(finalDb.lastSyncedAt || new Date().toISOString());
          hydratedRef.current = true;
        }
      });

    return () => {
      active = false;
      window.clearTimeout(bootFallbackTimer);
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [pushStateSnapshot, refreshQueueState]);

  // Memoized snapshot hash of all main domain collections for change detection
  const dbSnapshotHash = useMemo(() => (db ? computeSyncSnapshotHash(db) : ''), [db]);

  // Debounced (500ms) auto-save to LocalStorage AND POST /api/sync { state } on every data change
  useEffect(() => {
    if (!ready || !hydratedRef.current || !db || !dbSnapshotHash) return;
    if (dbSnapshotHash === lastPushedHashRef.current) return;

    // Always persist to LocalStorage / IndexedDB immediately
    void saveDatabase(db);

    if (!isOnline) {
      setCloudSyncStatus('offline');
      return;
    }

    setCloudSyncStatus('saving');
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }

    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      const latest = dbRef.current;
      if (!latest) return;
      void pushStateSnapshot(latest, { silent: true });
    }, AUTO_SAVE_DEBOUNCE_MS);

    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [db, dbSnapshotHash, isOnline, ready, pushStateSnapshot]);

  // Dynamic institution theme color CSS vars
  useEffect(() => {
    if (!db?.settings.warnaTema) return;
    const hex = db.settings.warnaTema;
    const root = document.documentElement;
    root.style.setProperty('--brand', hex);
    root.style.setProperty('--brand-hover', darkenHex(hex, 0.2));
    root.style.setProperty('--brand-soft', lightenHex(hex, 0.91));
    root.style.setProperty('--brand-border', lightenHex(hex, 0.72));
  }, [db?.settings.warnaTema]);

  // Real online/offline browser event listeners
  useEffect(() => {
    const handleOnline = () => {
      setBrowserOnline(true);
      isOnlineRef.current = !simulatedOffline;
      if (!simulatedOffline) {
        notify('Koneksi internet kembali aktif. Menyimpan perubahan ke Cloud...', 'info');
        void syncNow({ silent: false });
      }
    };
    const handleOffline = () => {
      setBrowserOnline(false);
      isOnlineRef.current = false;
      setCloudSyncStatus('offline');
      notify('Mode offline aktif. Perubahan disimpan sementara di LocalStorage.', 'warning');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [notify, simulatedOffline, syncNow]);

  // Persist helper
  const persistState = useCallback((next: AppDatabase) => {
    dbRef.current = next;
    setDb(next);
    void saveDatabase(next);
  }, []);

  const updateDb = useCallback(
    (
      updater: (prev: AppDatabase) => AppDatabase,
      queueMeta?: { action: SyncQueueItem['action']; entity: string; summary: string }
    ) => {
      const prev = dbRef.current;
      if (!prev) return;
      let next = updater(prev);

      // Diff table changes and record in offline_queue for offline resilience
      const diffs = diffDatabaseChanges(prev, next);
      if (diffs.length > 0) {
        const updatedQueue = enqueueOfflineItems(diffs);
        setOfflineQueueItems(updatedQueue);
      }

      if (queueMeta) {
        const item: SyncQueueItem = {
          id: uid('sync'),
          timestamp: new Date().toISOString(),
          action: queueMeta.action,
          entity: queueMeta.entity,
          summary: queueMeta.summary,
          synced: false,
        };
        next = {
          ...next,
          syncQueue: [item, ...next.syncQueue].slice(0, 80),
        };
      }

      // Save locally immediately; debounced useEffect (500ms) pushes full { state } to POST /api/sync
      dbRef.current = next;
      setDb(next);
      void saveDatabase(next);
    },
    []
  );

  // Auto-sync when switching from simulated offline back to online
  const prevOnlineRef = useRef(isOnline);
  useEffect(() => {
    if (!prevOnlineRef.current && isOnline && dbRef.current && hydratedRef.current) {
      void syncNow({ silent: false });
    }
    if (!isOnline) {
      setCloudSyncStatus('offline');
    }
    prevOnlineRef.current = isOnline;
  }, [isOnline, syncNow]);

  const toggleSimulatedOffline = useCallback(() => {
    setSimulatedOffline((prev) => {
      const next = !prev;
      if (next) {
        setCloudSyncStatus('offline');
        notify('Simulasi Mode Offline diaktifkan. Perubahan akan disimpan di LocalStorage.', 'warning');
      } else {
        notify('Kembali ke Mode Online. Menyimpan seluruh data ke Cloud...', 'info');
      }
      return next;
    });
  }, [notify]);

  const clearSyncedHistory = useCallback(() => {
    setDb((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        syncQueue: prev.syncQueue.filter((q) => !q.synced),
      };
      dbRef.current = next;
      void saveDatabase(next);
      return next;
    });
    notify('Riwayat sinkronisasi selesai dibersihkan.', 'info');
  }, [notify]);

  const login = useCallback(
    (username: string, password: string) => {
      if (!db) return { ok: false, error: 'Database lokal belum siap.' };
      const cleanUser = username.trim().toLowerCase();
      const found = (db.users || []).find(
        (u) => String(u?.username ?? '').toLowerCase() === cleanUser && String(u?.password ?? '') === password
      );
      if (!found) {
        return { ok: false, error: 'Username atau password tidak sesuai.' };
      }
      if (found.aktif === false) {
        return { ok: false, error: 'Akun ini sedang dinonaktifkan oleh Admin TPQ.' };
      }
      setCurrentUserId(found.id);
      try {
        window.localStorage.setItem(SESSION_KEY, found.id);
      } catch {
        // ignore
      }
      notify(`Selamat datang, ${found.nama}`, 'success');
      return { ok: true };
    },
    [db, notify]
  );

  const logout = useCallback(() => {
    setCurrentUserId(null);
    setPrintDoc(null);
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  }, []);

  const openPrint = useCallback((doc: PrintDocumentType) => {
    setPrintDoc(doc);
  }, []);

  const closePrint = useCallback(() => {
    setPrintDoc(null);
  }, []);

  const triggerPrint = useCallback(() => {
    window.print();
  }, []);

  const openPublicReport = useCallback(
    (params: {
      jenis: PublicReportKind;
      periode?: string;
      kelasId?: string;
      startDate?: string;
      endDate?: string;
      slug?: string;
    }) => {
      setPublicReport({ active: true, ...params });
      try {
        const sp = new URLSearchParams();
        sp.set('laporan', params.jenis);
        if (params.periode) sp.set('periode', params.periode);
        if (params.kelasId && params.kelasId !== 'all') sp.set('kelas', params.kelasId);
        if (params.startDate) sp.set('dari', params.startDate);
        if (params.endDate) sp.set('sampai', params.endDate);
        if (params.slug) sp.set('slug', params.slug);
        window.history.replaceState({}, '', `${window.location.pathname}?${sp.toString()}`);
      } catch {
        // ignore
      }
    },
    []
  );

  const closePublicReport = useCallback(() => {
    setPublicReport(null);
    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {
      // ignore
    }
  }, []);

  const resetAllData = useCallback(async () => {
    const prev = dbRef.current;
    const fresh = await resetDatabase();
    if (prev) {
      const diffs = diffDatabaseChanges(prev, fresh);
      if (diffs.length > 0) {
        setOfflineQueueItems(enqueueOfflineItems(diffs));
      }
    }
    persistState(fresh);
    if (isOnlineRef.current) {
      void pushStateSnapshot(fresh, {
        silent: true,
        successMessage: 'Data demo berhasil dikembalikan & tersimpan di Cloud.',
      });
    }
    notify('Data demo berhasil dikembalikan ke kondisi awal.', 'info');
  }, [persistState, notify, pushStateSnapshot]);

  const rawCurrentUser =
    db && currentUserId ? db.users.find((u) => u.id === currentUserId) ?? null : null;
  const currentUser = rawCurrentUser && rawCurrentUser.aktif !== false ? rawCurrentUser : null;

  const pendingSyncCount = offlineQueueItems.length;

  return (
    <AppContext.Provider
      value={{
        db,
        ready,
        currentUser,
        isOnline,
        simulatedOffline,
        serverReachable,
        cloudSyncStatus,
        lastCloudSyncAt,
        pendingSyncCount,
        offlineQueueItems,
        isSyncing,
        printDoc,
        toasts,
        login,
        logout,
        updateDb,
        toggleSimulatedOffline,
        syncNow,
        refreshFromServer,
        clearSyncedHistory,
        openPrint,
        closePrint,
        triggerPrint,
        publicReport,
        openPublicReport,
        closePublicReport,
        resetAllData,
        notify,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp harus digunakan di dalam AppProvider');
  }
  return ctx;
}
