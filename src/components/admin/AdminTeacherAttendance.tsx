import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { AbsensiUstadz, AbsensiUstadzStatus } from '../../lib/types';
import {
  buildGoogleMapsUrl,
  getRemainingPhotoDays,
  isValidSelfieDataUrl,
  PHOTO_RETENTION_DAYS,
} from '../../lib/attendancePrivacy';
import { formatTanggalIndo, todayISO } from '../../lib/utils';
import { EmptyState, Modal } from '../shared/UiPrimitives';

type FilterTab = 'menunggu' | 'disetujui' | 'ditolak' | 'semua';

export const AdminTeacherAttendance: React.FC = () => {
  const { db, currentUser, updateDb, notify } = useApp();
  const [filter, setFilter] = useState<FilterTab>('menunggu');
  const [periode, setPeriode] = useState('');
  const [previewLog, setPreviewLog] = useState<AbsensiUstadz | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AbsensiUstadz | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  if (!db) return null;

  const getStatus = (log: AbsensiUstadz): AbsensiUstadzStatus => log.statusVerifikasi ?? 'disetujui';

  const allLogs = [...db.absensiUstadz]
    .filter((l) => (!periode ? true : l.tanggal.startsWith(periode)))
    .sort((a, b) => {
      const aTime = a.diajukanPada || `${a.tanggal}T00:00:00`;
      const bTime = b.diajukanPada || `${b.tanggal}T00:00:00`;
      return bTime.localeCompare(aTime);
    });

  const pendingCount = allLogs.filter((l) => getStatus(l) === 'menunggu').length;
  const approvedCount = allLogs.filter((l) => getStatus(l) === 'disetujui').length;
  const rejectedCount = allLogs.filter((l) => getStatus(l) === 'ditolak').length;

  const filtered = allLogs.filter((l) => (filter === 'semua' ? true : getStatus(l) === filter));

  const approveLog = (log: AbsensiUstadz) => {
    const ust = db.ustadz.find((u) => u.id === log.ustadzId);
    updateDb(
      (prev) => ({
        ...prev,
        absensiUstadz: prev.absensiUstadz.map((item) =>
          item.id === log.id
            ? {
                ...item,
                statusVerifikasi: 'disetujui' as const,
                disetujuiOleh: currentUser?.nama || 'Admin',
                tanggalVerifikasi: todayISO(),
                catatanAdmin: undefined,
              }
            : item
        ),
      }),
      {
        action: 'update',
        entity: 'Persetujuan Absensi Guru',
        summary: `Menyetujui absensi mengajar ${ust?.nama || 'Ustadz'} (${log.jumlahSesi} sesi, ${log.tanggal})`,
      }
    );
    notify(`Absensi ${ust?.nama || 'Guru'} disetujui & otomatis masuk hitungan Payroll.`, 'success');
    if (previewLog?.id === log.id) {
      setPreviewLog(null);
    }
  };

  const confirmReject = () => {
    if (!rejectTarget) return;
    const ust = db.ustadz.find((u) => u.id === rejectTarget.ustadzId);
    updateDb(
      (prev) => ({
        ...prev,
        absensiUstadz: prev.absensiUstadz.map((item) =>
          item.id === rejectTarget.id
            ? {
                ...item,
                statusVerifikasi: 'ditolak' as const,
                disetujuiOleh: currentUser?.nama || 'Admin',
                tanggalVerifikasi: todayISO(),
                catatanAdmin: rejectReason.trim() || 'Ditolak oleh Admin',
              }
            : item
        ),
      }),
      {
        action: 'update',
        entity: 'Persetujuan Absensi Guru',
        summary: `Menolak absensi mengajar ${ust?.nama || 'Ustadz'} (${rejectTarget.tanggal})`,
      }
    );
    notify(`Pengajuan absensi ${ust?.nama || 'Guru'} ditolak.`, 'info');
    setRejectTarget(null);
    setRejectReason('');
    if (previewLog?.id === rejectTarget.id) {
      setPreviewLog(null);
    }
  };

  const deletePhotoEarly = (log: AbsensiUstadz) => {
    updateDb(
      (prev) => ({
        ...prev,
        absensiUstadz: prev.absensiUstadz.map((item) => {
          if (item.id !== log.id) return item;
          const { swafotoDataUrl: _removed, ...rest } = item;
          void _removed;
          return {
            ...rest,
            fotoDihapusOtomatis: true,
            fotoDihapusPada: new Date().toISOString(),
          };
        }),
      }),
      {
        action: 'update',
        entity: 'Privasi Foto Absensi',
        summary: `Menghapus swafoto absensi tanggal ${log.tanggal} lebih awal`,
      }
    );
    notify('Swafoto berhasil dihapus demi privasi guru. Data kehadiran tetap tersimpan.', 'info');
    if (previewLog?.id === log.id) {
      setPreviewLog(null);
    }
  };

  const statusBadge = (st: AbsensiUstadzStatus) => {
    if (st === 'menunggu') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E]">
          <Clock className="w-3 h-3" />
          Menunggu
        </span>
      );
    }
    if (st === 'ditolak') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEE2E2] text-[#991B1B]">
          <XCircle className="w-3 h-3" />
          Ditolak
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#DCFCE7] text-[#166534]">
        <CheckCircle2 className="w-3 h-3" />
        Disetujui
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#687B70]">
            Verifikasi kehadiran swafoto &amp; lokasi GPS guru · Hanya absensi disetujui yang masuk Payroll
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-[#14251B] tracking-tight mt-0.5">
            Absensi &amp; Persetujuan Guru
          </h2>
        </div>

        <input
          type="month"
          aria-label="Filter bulan absensi"
          value={periode}
          onChange={(e) => setPeriode(e.target.value)}
          className="h-9 px-3 rounded-xl bg-white border border-[#D4DDD8] text-xs font-mono"
        />
      </div>

      {/* Privacy Retention Banner */}
      <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl px-4 py-3 text-xs text-[#065F46] flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>
          Seluruh swafoto guru dilindungi dan <strong>otomatis dihapus permanen setelah {PHOTO_RETENTION_DAYS} hari</strong>{' '}
          (riwayat sesi &amp; status persetujuan tetap aman untuk arsip gaji).
        </span>
      </div>

      {/* Filter Pills */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EFEAD8] rounded-full">
        {(
          [
            { id: 'menunggu', label: `Menunggu (${pendingCount})` },
            { id: 'disetujui', label: `Disetujui (${approvedCount})` },
            { id: 'ditolak', label: `Ditolak (${rejectedCount})` },
            { id: 'semua', label: `Semua (${allLogs.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
              filter === t.id ? 'bg-brand text-white shadow-xs' : 'text-[#485C50] hover:text-[#14251B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Attendance Review Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E6DFCD] rounded-3xl p-6 islamic-card-shadow">
          <EmptyState
            icon={<Camera className="w-5 h-5" />}
            title="Belum ada pengajuan pada kategori ini"
            description="Pengajuan absensi mengajar dari akun Ustadz/Ustadzah akan tampil di sini."
          />
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((log) => {
            const st = getStatus(log);
            const ust = db.ustadz.find((u) => u.id === log.ustadzId);
            const kls = db.kelas.find((k) => k.id === log.kelasId);
            const rep = log.ustadzDigantikanId
              ? db.ustadz.find((u) => u.id === log.ustadzDigantikanId)?.nama
              : null;
            const hasPhoto = Boolean(log.swafotoDataUrl && isValidSelfieDataUrl(log.swafotoDataUrl));
            const remainingDays = getRemainingPhotoDays(log);

            return (
              <div
                key={log.id}
                className="bg-white border border-[#E6DFCD] rounded-3xl p-4 sm:p-5 flex flex-col md:flex-row gap-4 islamic-card-shadow"
              >
                {/* Selfie Thumbnail */}
                <div className="shrink-0">
                  {hasPhoto ? (
                    <button
                      type="button"
                      onClick={() => setPreviewLog(log)}
                      className="w-28 h-28 rounded-2xl overflow-hidden border border-[#DCEADF] bg-[#0F1F1A] block cursor-pointer group relative"
                      title="Klik untuk perbesar foto"
                    >
                      <img
                        src={log.swafotoDataUrl}
                        alt={`Swafoto ${ust?.nama || 'Guru'}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </button>
                  ) : (
                    <div className="w-28 h-28 rounded-2xl border border-dashed border-[#DDD5BF] bg-[#FAF7EE] flex flex-col items-center justify-center text-center p-2 text-[10px] text-[#687B70]">
                      <Camera className="w-5 h-5 mb-1 opacity-50" />
                      {log.fotoDihapusOtomatis
                        ? 'Foto telah terhapus otomatis (>90 hari)'
                        : 'Check-in manual (tanpa foto)'}
                    </div>
                  )}
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <h3 className="text-sm font-bold text-[#14251B] truncate">
                        {ust?.nama || 'Ustadz/ah'}
                      </h3>
                      {statusBadge(st)}
                      <span
                        className={`text-[11px] font-semibold ${
                          log.isBadal ? 'text-[#B45309]' : 'text-[#0A5828]'
                        }`}
                      >
                        {log.isBadal ? 'Badal' : 'Reguler'}
                      </span>
                    </div>
                    <span className="font-mono text-[#687B70] whitespace-nowrap">
                      {formatTanggalIndo(log.tanggal)} · {log.waktuCheckIn}
                    </span>
                  </div>

                  <p className="text-[#485C50]">
                    Kelas: <strong className="text-[#14251B]">{kls?.nama || '-'}</strong> ·{' '}
                    <strong className="font-mono text-[#14251B]">{log.jumlahSesi} sesi</strong>
                    {rep ? ` · Menggantikan ${rep}` : ''}
                  </p>
                  <p className="text-[#485C50]">Materi: {log.materi}</p>

                  {/* Location + Retention Info */}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] pt-1">
                    {log.lokasi ? (
                      <a
                        href={buildGoogleMapsUrl(log.lokasi.lat, log.lokasi.lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-brand font-semibold hover:underline"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        {log.lokasi.lat.toFixed(5)}, {log.lokasi.lng.toFixed(5)}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-[#86938A] inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        Tanpa koordinat GPS
                      </span>
                    )}

                    {hasPhoto && remainingDays !== null && (
                      <span className="text-[#065F46] inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Foto dihapus dalam {remainingDays} hari
                      </span>
                    )}
                  </div>

                  {log.catatanAdmin && st === 'ditolak' && (
                    <p className="text-[11px] text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-1.5">
                      Alasan penolakan: {log.catatanAdmin}
                    </p>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F0EAD8]">
                    {st !== 'disetujui' && (
                      <button
                        type="button"
                        onClick={() => approveLog(log)}
                        className="px-4 py-1.5 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Setujui
                      </button>
                    )}
                    {st !== 'ditolak' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRejectTarget(log);
                          setRejectReason('');
                        }}
                        className="px-4 py-1.5 rounded-full border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Tolak
                      </button>
                    )}
                    {hasPhoto && (
                      <button
                        type="button"
                        onClick={() => deletePhotoEarly(log)}
                        className="px-3.5 py-1.5 rounded-full border border-[#DDD5BF] text-[#485C50] hover:text-[#DC2626] hover:border-[#FECACA] font-medium inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Selfie Preview Modal */}
      <Modal
        open={Boolean(previewLog)}
        onClose={() => setPreviewLog(null)}
        title="Pratinjau Swafoto Absensi"
        subtitle={
          previewLog
            ? `${db.ustadz.find((u) => u.id === previewLog.ustadzId)?.nama || 'Guru'} · ${formatTanggalIndo(previewLog.tanggal)} (${previewLog.waktuCheckIn})`
            : ''
        }
        maxWidth="max-w-md"
      >
        {previewLog && (
          <div className="space-y-4 text-xs">
            {previewLog.swafotoDataUrl && isValidSelfieDataUrl(previewLog.swafotoDataUrl) && (
              <img
                src={previewLog.swafotoDataUrl}
                alt="Swafoto Absensi Guru"
                className="w-full rounded-2xl border border-[#E6DFCD]"
              />
            )}
            {previewLog.lokasi && (
              <a
                href={buildGoogleMapsUrl(previewLog.lokasi.lat, previewLog.lokasi.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-10 rounded-full border border-[#CBE6D4] bg-[#F4FAF6] text-[#0A5828] font-semibold flex items-center justify-center gap-1.5"
              >
                <MapPin className="w-4 h-4" />
                Buka Lokasi di Google Maps
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-[#F0EAD8]">
              {getStatus(previewLog) !== 'disetujui' && (
                <button
                  type="button"
                  onClick={() => approveLog(previewLog)}
                  className="px-5 py-2 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer"
                >
                  Setujui Absensi
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewLog(null)}
                className="px-4 py-2 rounded-full border border-[#DDD5BF] text-[#485C50] font-medium cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Tolak Pengajuan Absensi"
        subtitle="Tambahkan alasan agar Ustadz/Ustadzah dapat memperbaiki pengajuan"
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label htmlFor="reject-reason" className="block font-medium text-[#485C50] mb-1">
              Alasan Penolakan (Opsional)
            </label>
            <input
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: Lokasi di luar area TPQ / foto kurang jelas"
              className="w-full h-11 px-3.5 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F0EAD8]">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] text-[#485C50] font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={confirmReject}
              className="px-5 py-2 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold cursor-pointer"
            >
              Tolak Pengajuan
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
