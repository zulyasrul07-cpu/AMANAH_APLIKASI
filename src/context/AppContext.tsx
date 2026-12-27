import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { loadDatabase, resetDatabase, saveDatabase } from '../lib/db';
import {
  diffDatabaseChanges,
  enqueueOfflineItems,
  enqueueOfflineItemsOnce,
  fetchServerSync,
  loadOfflineQueue,
  mergeServerPayloadWithBackfill,
  pushOfflineQueue,
  removeSyncedOfflineItems,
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
  pendingSyncCount: number;
  offlineQueueItems: OfflineQueueItem[];
  isSyncing: boolean;
  printDoc: PrintDocumentType | null;
  toasts: ToastMessage[];
  login: (username: string, password: string) => { ok: boolean; error?: string };
  switchDemoUser: (userId: string) => void;
  logout: () => void;
  updateDb: (
    updater: (prev: AppDatabase) => AppDatabase,
    queueMeta?: { action: SyncQueueItem['action']; entity: string; summary: string }
  ) => void;
  toggleSimulatedOffline: () => void;
  syncNow: (options?: { silent?: boolean }) => Promise<void>;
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
  const syncInFlightRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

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

  const pullLatestFromServer = useCallback(async (baseDb?: AppDatabase | null): Promise<boolean> => {
    const fallback = baseDb || dbRef.current;
    if (!fallback) return false;
    try {
      const payload = await fetchServerSync();
      if (!payload) {
        setServerReachable(false);
        return false;
      }
      const result = mergeServerPayloadWithBackfill(payload, fallback);
      if (!result) {
        setServerReachable(false);
        return false;
      }
      setServerReachable(true);
      dbRef.current = result.db;
      setDb(result.db);
      await saveDatabase(result.db);

      // Automatically queue any local/default collections that were empty or missing on the server
      // so they will be uploaded on the next sync (deduplicated to avoid repeated queue growth).
      if (result.backfillItems.length > 0) {
        const nextQueue = enqueueOfflineItemsOnce(result.backfillItems);
        setOfflineQueueItems(nextQueue);
      }
      return true;
    } catch {
      setServerReachable(false);
      return false;
    }
  }, []);

  const syncNow = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      if (!dbRef.current) return;
      if (!isOnlineRef.current) {
        if (!silent) {
          notify('Tidak dapat sinkronisasi saat offline. Aktifkan koneksi terlebih dahulu.', 'warning');
        }
        return;
      }
      if (syncInFlightRef.current) return;

      syncInFlightRef.current = true;
      setIsSyncing(true);

      try {
        const pendingQueue = loadOfflineQueue();
        if (pendingQueue.length > 0) {
          const result = await pushOfflineQueue(pendingQueue);
          if (result.status === 'synced') {
            const remaining = removeSyncedOfflineItems(pendingQueue);
            setOfflineQueueItems(remaining);
            const nowIso = result.lastSyncedAt || new Date().toISOString();
            setServerReachable(true);

            // Mark UI log entries synced before pulling fresh data
            const currentDb = dbRef.current;
            const withMarkedLog: AppDatabase = currentDb
              ? {
                  ...currentDb,
                  lastSyncedAt: nowIso,
                  syncQueue: currentDb.syncQueue.map((item) =>
                    item.synced ? item : { ...item, synced: true, syncedAt: nowIso }
                  ),
                }
              : currentDb!;

            if (withMarkedLog) {
              dbRef.current = withMarkedLog;
              setDb(withMarkedLog);
              await saveDatabase(withMarkedLog);
            }

            // Reload latest authoritative state from GET /api/sync
            if (remaining.length === 0) {
              await pullLatestFromServer(withMarkedLog);
            }

            if (!silent) {
              notify(
                `${pendingQueue.length} perubahan di antrean berhasil dikirim ke server.`,
                'success'
              );
            }
          } else {
            setServerReachable(false);
            if (!silent) {
              notify('Server belum mengonfirmasi sinkronisasi. Data tetap aman di lokal.', 'warning');
            }
          }
        } else {
          // No local queue -> pull latest state from GET /api/sync
          const pulled = await pullLatestFromServer(dbRef.current);
          if (!silent) {
            if (pulled) {
              notify('Data terbaru berhasil dimuat dari server.', 'success');
            } else {
              notify('Server /api/sync belum merespons. Menggunakan data lokal.', 'warning');
            }
          }
        }
      } catch {
        setServerReachable(false);
        if (!silent) {
          notify('Gagal terhubung ke server. Perubahan tetap disimpan di antrean lokal.', 'warning');
        }
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
        refreshQueueState();
      }
    },
    [notify, pullLatestFromServer, refreshQueueState]
  );

  // Schedule debounced auto-sync when online
  const scheduleAutoSync = useCallback(() => {
    if (!isOnlineRef.current) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void syncNow({ silent: true });
    }, 250);
  }, [syncNow]);

  // Initial load: hydrate local DB immediately, then GET /api/sync (flushing pending offline_queue first)
  useEffect(() => {
    let active = true;
    loadDatabase().then(async (loaded) => {
      if (!active) return;
      dbRef.current = loaded;
      setDb(loaded);
      setReady(true);
      refreshQueueState();

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        const pending = loadOfflineQueue();
        if (pending.length > 0) {
          await syncNow({ silent: false });
        } else {
          await pullLatestFromServer(loaded);
        }
      } else {
        setServerReachable(false);
      }
    });
    return () => {
      active = false;
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [pullLatestFromServer, refreshQueueState, syncNow]);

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
        notify('Koneksi internet kembali aktif. Menjalankan sinkronisasi otomatis...', 'info');
        void syncNow({ silent: false });
      }
    };
    const handleOffline = () => {
      setBrowserOnline(false);
      isOnlineRef.current = false;
      notify('Mode offline aktif. Perubahan disimpan ke antrean lokal.', 'warning');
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

      // Diff every table change and append { table, action: 'upsert' | 'delete', record } into offline_queue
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

      // Save locally first before attempting any server sync
      dbRef.current = next;
      setDb(next);
      void saveDatabase(next);

      if (diffs.length > 0 && isOnlineRef.current) {
        scheduleAutoSync();
      }
    },
    [scheduleAutoSync]
  );

  // Auto-sync when switching from simulated offline back to online
  const prevOnlineRef = useRef(isOnline);
  useEffect(() => {
    if (!prevOnlineRef.current && isOnline && dbRef.current) {
      void syncNow({ silent: false });
    }
    prevOnlineRef.current = isOnline;
  }, [isOnline, syncNow]);

  const toggleSimulatedOffline = useCallback(() => {
    setSimulatedOffline((prev) => {
      const next = !prev;
      if (next) {
        notify('Simulasi Mode Offline diaktifkan. Perubahan akan masuk antrean offline_queue.', 'warning');
      } else {
        notify('Kembali ke Mode Online. Mengirim antrean offline_queue ke server...', 'info');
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

  const switchDemoUser = useCallback(
    (userId: string) => {
      if (!db) return;
      const found = db.users.find((u) => u.id === userId);
      if (!found) return;
      if (found.aktif === false) {
        notify('Akun ini sedang dinonaktifkan oleh Admin TPQ.', 'error');
        return;
      }
      setCurrentUserId(found.id);
      try {
        window.localStorage.setItem(SESSION_KEY, found.id);
      } catch {
        // ignore
      }
      notify(`Masuk sebagai ${found.nama}`, 'info');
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
      scheduleAutoSync();
    }
    notify('Data demo berhasil dikembalikan ke kondisi awal.', 'info');
  }, [persistState, notify, scheduleAutoSync]);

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
        pendingSyncCount,
        offlineQueueItems,
        isSyncing,
        printDoc,
        toasts,
        login,
        switchDemoUser,
        logout,
        updateDb,
        toggleSimulatedOffline,
        syncNow,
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
