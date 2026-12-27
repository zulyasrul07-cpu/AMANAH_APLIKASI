import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { loadDatabase, resetDatabase, saveDatabase } from '../lib/db';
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
  pendingSyncCount: number;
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
  syncNow: () => void;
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
  const dbRef = useRef<AppDatabase | null>(null);
  dbRef.current = db;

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

  // Load offline database on mount
  useEffect(() => {
    let active = true;
    loadDatabase().then((loaded) => {
      if (!active) return;
      setDb(loaded);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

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
      notify('Koneksi internet kembali aktif. Menjalankan sinkronisasi otomatis...', 'info');
    };
    const handleOffline = () => {
      setBrowserOnline(false);
      notify('Mode offline aktif. Perubahan disimpan ke antrean lokal.', 'warning');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [notify]);

  // Persist helper
  const persistState = useCallback((next: AppDatabase) => {
    setDb(next);
    void saveDatabase(next);
  }, []);

  const updateDb = useCallback(
    (
      updater: (prev: AppDatabase) => AppDatabase,
      queueMeta?: { action: SyncQueueItem['action']; entity: string; summary: string }
    ) => {
      setDb((prev) => {
        if (!prev) return prev;
        let next = updater(prev);
        if (queueMeta) {
          const onlineNow =
            (typeof navigator !== 'undefined' ? navigator.onLine : true) && !simulatedOffline;
          const item: SyncQueueItem = {
            id: uid('sync'),
            timestamp: new Date().toISOString(),
            action: queueMeta.action,
            entity: queueMeta.entity,
            summary: queueMeta.summary,
            synced: onlineNow,
            syncedAt: onlineNow ? new Date().toISOString() : undefined,
          };
          next = {
            ...next,
            lastSyncedAt: onlineNow ? new Date().toISOString() : next.lastSyncedAt,
            syncQueue: [item, ...next.syncQueue].slice(0, 80),
          };
        }
        void saveDatabase(next);
        return next;
      });
    },
    [simulatedOffline]
  );

  const syncNow = useCallback(() => {
    if (!dbRef.current) return;
    if (!isOnline) {
      notify('Tidak dapat sinkronisasi saat offline. Aktifkan koneksi terlebih dahulu.', 'warning');
      return;
    }
    const unsyncedCount = dbRef.current.syncQueue.filter((q) => !q.synced).length;
    if (unsyncedCount === 0) {
      notify('Semua data lokal sudah tersinkronisasi.', 'info');
      return;
    }
    setIsSyncing(true);
    window.setTimeout(() => {
      const nowIso = new Date().toISOString();
      setDb((prev) => {
        if (!prev) return prev;
        const next: AppDatabase = {
          ...prev,
          lastSyncedAt: nowIso,
          syncQueue: prev.syncQueue.map((item) =>
            item.synced ? item : { ...item, synced: true, syncedAt: nowIso }
          ),
        };
        void saveDatabase(next);
        return next;
      });
      setIsSyncing(false);
      notify(`${unsyncedCount} perubahan dari antrean offline berhasil disinkronisasi.`, 'success');
    }, 650);
  }, [isOnline, notify]);

  // Auto-sync when transitioning back online
  const prevOnlineRef = useRef(isOnline);
  useEffect(() => {
    if (!prevOnlineRef.current && isOnline && dbRef.current) {
      const unsynced = dbRef.current.syncQueue.filter((q) => !q.synced).length;
      if (unsynced > 0) {
        syncNow();
      }
    }
    prevOnlineRef.current = isOnline;
  }, [isOnline, syncNow]);

  const toggleSimulatedOffline = useCallback(() => {
    setSimulatedOffline((prev) => {
      const next = !prev;
      if (next) {
        notify('Simulasi Mode Offline diaktifkan. Perubahan akan masuk antrean lokal.', 'warning');
      } else {
        notify('Kembali ke Mode Online. Memeriksa antrean sinkronisasi...', 'info');
      }
      return next;
    });
  }, [notify]);

  const clearSyncedHistory = useCallback(() => {
    updateDb((prev) => ({
      ...prev,
      syncQueue: prev.syncQueue.filter((q) => !q.synced),
    }));
    notify('Riwayat sinkronisasi selesai dibersihkan.', 'info');
  }, [updateDb, notify]);

  const login = useCallback(
    (username: string, password: string) => {
      if (!db) return { ok: false, error: 'Database lokal belum siap.' };
      const cleanUser = username.trim().toLowerCase();
      const found = db.users.find(
        (u) => u.username.toLowerCase() === cleanUser && u.password === password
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
    const fresh = await resetDatabase();
    persistState(fresh);
    notify('Data demo berhasil dikembalikan ke kondisi awal.', 'info');
  }, [persistState, notify]);

  const rawCurrentUser =
    db && currentUserId ? db.users.find((u) => u.id === currentUserId) ?? null : null;
  const currentUser = rawCurrentUser && rawCurrentUser.aktif !== false ? rawCurrentUser : null;

  const pendingSyncCount = db ? db.syncQueue.filter((q) => !q.synced).length : 0;

  return (
    <AppContext.Provider
      value={{
        db,
        ready,
        currentUser,
        isOnline,
        simulatedOffline,
        pendingSyncCount,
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
