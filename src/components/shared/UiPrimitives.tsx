import React from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  RefreshCw,
  Trash2,
  WifiOff,
  X,
  AlertCircle,
  Info,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DEFAULT_LOGO_PATH } from '../../lib/utils';

export const BrandLogo: React.FC<{
  src?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}> = ({ src, alt, size = 'md', className = '' }) => {
  const [failed, setFailed] = React.useState(false);
  const dims =
    size === 'sm'
      ? 'w-8 h-8'
      : size === 'lg'
      ? 'w-14 h-14'
      : size === 'xl'
      ? 'w-16 h-16'
      : 'w-10 h-10';

  const imgSrc = failed || !src ? DEFAULT_LOGO_PATH : src;

  if (failed && imgSrc === DEFAULT_LOGO_PATH) {
    return (
      <div
        className={`${dims} rounded-xl bg-brand text-white flex items-center justify-center font-bold text-sm shrink-0 ${className}`}
      >
        TPQ
      </div>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dims} rounded-xl object-contain bg-white border border-[#E1E7E4] p-0.5 shrink-0 ${className}`}
    />
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'max-w-lg', children }) => {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D1A15]/45 backdrop-blur-[2px] no-print"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} bg-white border border-[#E1E7E4] rounded-2xl shadow-xl max-h-[90vh] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E1E7E4] shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#14201C] truncate">{title}</h3>
            {subtitle && <p className="text-xs text-[#6C7D76] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 -mr-2 rounded-lg text-[#6C7D76] hover:text-[#14201C] hover:bg-[#F1F5F3] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="py-12 px-6 text-center flex flex-col items-center justify-center">
    <div className="w-12 h-12 rounded-2xl bg-[#F1F5F3] text-[#4B5B55] flex items-center justify-center mb-3">
      {icon}
    </div>
    <p className="text-sm font-semibold text-[#14201C]">{title}</p>
    <p className="text-xs text-[#6C7D76] mt-1 max-w-sm leading-relaxed">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-5 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] no-print pointer-events-none">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
          ) : t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-brand shrink-0" />
          );
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-2.5 bg-white border border-[#DCE3DF] rounded-xl px-4 py-3 shadow-lg text-xs text-[#14201C]"
          >
            {icon}
            <span className="flex-1 leading-relaxed">{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-[#6C7D76] hover:text-[#14201C]"
              aria-label="Tutup notifikasi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export const SyncStatusButton: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const { isOnline, cloudSyncStatus, pendingSyncCount, isSyncing } = useApp();

  const statusMeta =
    isSyncing || cloudSyncStatus === 'saving'
      ? {
          icon: <RefreshCw className="w-3.5 h-3.5 text-brand animate-spin shrink-0" />,
          label: 'Menyimpan...',
          tone: 'text-[#14201C]',
          border: 'border-[#E1E7E4]',
        }
      : !isOnline || cloudSyncStatus === 'offline'
      ? {
          icon: <WifiOff className="w-3.5 h-3.5 text-[#B45309] shrink-0" />,
          label: 'Offline',
          tone: 'text-[#92400E]',
          border: 'border-[#F59E0B]/50',
        }
      : cloudSyncStatus === 'saved'
      ? {
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />,
          label: 'Tersimpan di Cloud',
          tone: 'text-[#166534]',
          border: 'border-[#BBF7D0]',
        }
      : cloudSyncStatus === 'local'
      ? {
          icon: <CloudOff className="w-3.5 h-3.5 text-[#B45309] shrink-0" />,
          label: 'Tersimpan Lokal',
          tone: 'text-[#92400E]',
          border: 'border-[#FDE68A]',
        }
      : {
          icon: <Cloud className="w-3.5 h-3.5 text-[#15803D] shrink-0" />,
          label: 'Online',
          tone: 'text-[#14201C]',
          border: 'border-[#E1E7E4]',
        };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border ${statusMeta.border} bg-white hover:bg-[#F6F8F7] text-xs font-medium ${statusMeta.tone} whitespace-nowrap shrink-0 min-h-[38px]`}
      title="Status sinkronisasi Cloud & antrean offline"
    >
      {statusMeta.icon}
      <span className="text-[11px] sm:text-xs">{statusMeta.label}</span>
      {pendingSyncCount > 0 && cloudSyncStatus !== 'saved' && (
        <span className="hidden md:inline font-mono text-[11px] font-semibold text-[#B45309]">
          · {pendingSyncCount}
        </span>
      )}
    </button>
  );
};

export const SyncDrawer: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const {
    db,
    isOnline,
    simulatedOffline,
    serverReachable,
    cloudSyncStatus,
    lastCloudSyncAt,
    pendingSyncCount,
    offlineQueueItems,
    isSyncing,
    toggleSimulatedOffline,
    syncNow,
    clearSyncedHistory,
  } = useApp();

  if (!open || !db) return null;

  const lastSavedText = lastCloudSyncAt
    ? new Date(lastCloudSyncAt).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Status Cloud & Sinkronisasi"
      subtitle="Auto-save otomatis ke LocalStorage dan POST /api/sync (debounce 500ms)"
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#F6F8F7] border border-[#E1E7E4]">
          <div className="flex items-start gap-3">
            {cloudSyncStatus === 'saving' || isSyncing ? (
              <RefreshCw className="w-5 h-5 text-brand animate-spin mt-0.5 shrink-0" />
            ) : isOnline && cloudSyncStatus === 'saved' && serverReachable !== false ? (
              <CheckCircle2 className="w-5 h-5 text-[#15803D] mt-0.5 shrink-0" />
            ) : isOnline && serverReachable !== false ? (
              <Cloud className="w-5 h-5 text-[#15803D] mt-0.5 shrink-0" />
            ) : (
              <CloudOff className="w-5 h-5 text-[#B45309] mt-0.5 shrink-0" />
            )}
            <div>
              <p className="text-sm font-semibold text-[#14201C]">
                Status:{' '}
                {!isOnline || cloudSyncStatus === 'offline'
                  ? 'Mode Offline (Tersimpan Lokal)'
                  : cloudSyncStatus === 'saving' || isSyncing
                  ? 'Menyimpan ke Cloud...'
                  : cloudSyncStatus === 'saved'
                  ? 'Tersimpan di Cloud'
                  : serverReachable === false || cloudSyncStatus === 'local'
                  ? 'Tersimpan Lokal (Server belum merespons)'
                  : 'Terhubung ke Server (/api/sync)'}
              </p>
              <p className="text-xs text-[#6C7D76] mt-0.5">
                {pendingSyncCount > 0 && cloudSyncStatus !== 'saved'
                  ? `${pendingSyncCount} perubahan menunggu dikirim ke Cloud.`
                  : lastSavedText
                  ? `Terakhir tersimpan di Cloud: ${lastSavedText}`
                  : 'Setiap perubahan otomatis disimpan ke LocalStorage & dikirim ke Cloud.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={!isOnline || isSyncing}
            className="px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            Simpan ke Cloud
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 py-3 border-b border-[#E1E7E4]">
          <div>
            <p className="text-sm font-medium text-[#14201C]">Simulasi Mode Offline</p>
            <p className="text-xs text-[#6C7D76]">
              Aktifkan untuk menguji pencatatan lokal ke antrean, lalu matikan untuk auto-sync.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleSimulatedOffline}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 ${
              simulatedOffline
                ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
                : 'bg-white border-[#D4DDD8] text-[#14201C] hover:bg-[#F6F8F7]'
            }`}
          >
            {simulatedOffline ? 'Matikan Simulasi Offline' : 'Uji Offline'}
          </button>
        </div>

        {offlineQueueItems.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#92400E]">
              Antrean Pending di LocalStorage (offline_queue: {offlineQueueItems.length})
            </p>
            <div className="divide-y divide-[#FDE68A] border border-[#F59E0B]/40 bg-[#FFFBEB] rounded-xl max-h-40 overflow-y-auto">
              {offlineQueueItems.map((q, idx) => (
                <div key={`${q.table}-${idx}`} className="px-3.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-[#14201C] truncate">
                    {q.table} · {q.action}
                  </span>
                  <span className="font-mono text-[#92400E] shrink-0">
                    {typeof q.record.id === 'string' ? q.record.id : 'singleton'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[#4B5B55]">
            Log Antrean Perubahan ({db.syncQueue.length})
          </p>
          {db.syncQueue.some((q) => q.synced) && (
            <button
              type="button"
              onClick={clearSyncedHistory}
              className="text-xs text-[#6C7D76] hover:text-[#DC2626] flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Bersihkan yang selesai
            </button>
          )}
        </div>

        {db.syncQueue.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#6C7D76] bg-[#F6F8F7] rounded-xl">
            Belum ada riwayat perubahan pada sesi ini.
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F0] border border-[#E1E7E4] rounded-xl max-h-64 overflow-y-auto">
            {db.syncQueue.map((item) => (
              <div key={item.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#14201C]">{item.summary}</p>
                  <p className="text-[11px] text-[#6C7D76] mt-0.5 font-mono">
                    {item.entity} · {new Date(item.timestamp).toLocaleTimeString('id-ID')}
                  </p>
                </div>
                <span
                  className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                    item.synced ? 'text-[#15803D]' : 'text-[#B45309]'
                  }`}
                >
                  {item.synced ? 'Tersinkron' : 'Antrean'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
