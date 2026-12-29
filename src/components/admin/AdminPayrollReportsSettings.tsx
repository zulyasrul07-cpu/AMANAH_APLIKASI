import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Link2,
  MessageCircle,
  Pencil,
  Printer,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { isAttendanceApproved } from '../../lib/attendancePrivacy';
import type { PayrollRecord, PublicReportKind, TransaksiKas } from '../../lib/types';
import {
  buildPayrollWaUrl,
  currentPeriode,
  exportToCSV,
  formatRupiah,
  formatTanggalIndo,
  getPeriodeLabel,
  shiftPeriode,
  todayISO,
  uid,
} from '../../lib/utils';
import { AiNarrativeButton } from '../shared/AiNarrativeButton';
import { GoldWaveFooter, MosqueSilhouette } from '../shared/IslamicDecor';
import { Modal } from '../shared/UiPrimitives';
/* ───────────────────────── PAYROLL USTADZ ───────────────────────── */

export const AdminPayroll: React.FC = () => {
  const { db, currentUser, updateDb, openPrint, notify } = useApp();
  const [periode, setPeriode] = useState(currentPeriode());
  const [expandedUst, setExpandedUst] = useState<string | null>(null);
  const [edits, setEdits] = useState<
    Record<
      string,
      { gajiPokok: number; tunjangan: number; bonus: number; potongan: number; catatan: string }
    >
  >({});

  // Edit / Revert / Delete modals for Payroll records
  const [editingPayroll, setEditingPayroll] = useState<PayrollRecord | null>(null);
  const [revertingPayroll, setRevertingPayroll] = useState<PayrollRecord | null>(null);
  const [deletingPayroll, setDeletingPayroll] = useState<PayrollRecord | null>(null);
  const [syncPayrollKas, setSyncPayrollKas] = useState(true);
  const [payrollForm, setPayrollForm] = useState({
    honorPerSesi: 0,
    honorBadal: 0,
    gajiPokok: 0,
    tunjangan: 0,
    bonus: 0,
    potongan: 0,
    tanggalBayar: todayISO(),
    catatan: '',
  });

  if (!db) return null;

  const getAttendanceLogs = (ustId: string) =>
    db.absensiUstadz
      .filter((a) => a.ustadzId === ustId && a.tanggal.startsWith(periode))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const getDraft = (ustId: string): PayrollRecord => {
    const saved = db.payroll.find((p) => p.ustadzId === ustId && p.periode === periode);
    const logs = getAttendanceLogs(ustId);
    const approvedLogs = logs.filter((a) => isAttendanceApproved(a));
    const sesiMengajar = approvedLogs
      .filter((a) => !a.isBadal)
      .reduce((acc, a) => acc + a.jumlahSesi, 0);
    const sesiBadal = approvedLogs
      .filter((a) => a.isBadal)
      .reduce((acc, a) => acc + a.jumlahSesi, 0);

    const honorPerSesi = saved?.honorPerSesi ?? db.settings.honorPerSesi;
    const honorBadal = saved?.honorBadal ?? db.settings.honorBadal;
    const gajiPokok = edits[ustId]?.gajiPokok ?? saved?.gajiPokok ?? 0;
    const tunjangan = edits[ustId]?.tunjangan ?? saved?.tunjangan ?? 0;
    const bonus = edits[ustId]?.bonus ?? saved?.bonus ?? 0;
    const potongan = edits[ustId]?.potongan ?? saved?.potongan ?? 0;
    const catatan = edits[ustId]?.catatan ?? saved?.catatan ?? '';

    const totalDiterima =
      sesiMengajar * honorPerSesi +
      sesiBadal * honorBadal +
      gajiPokok +
      tunjangan +
      bonus -
      potongan;

    return {
      id: saved?.id || `pyr_${ustId}_${periode}`,
      ustadzId: ustId,
      periode,
      bulanLabel: getPeriodeLabel(periode),
      sesiMengajar,
      honorPerSesi,
      sesiBadal,
      honorBadal,
      gajiPokok,
      tunjangan,
      bonus,
      potongan,
      totalDiterima,
      status: saved?.status || 'draf',
      tanggalBayar: saved?.tanggalBayar,
      catatan,
      kasTransaksiId: saved?.kasTransaksiId,
    };
  };

  const findLinkedKasForPayroll = (rec: PayrollRecord, kasList: TransaksiKas[]) => {
    if (rec.kasTransaksiId) {
      return kasList.find((k) => k.id === rec.kasTransaksiId);
    }
    const ust = db.ustadz.find((u) => u.id === rec.ustadzId);
    return kasList.find(
      (k) =>
        k.kategori === 'Honor Ustadz' &&
        k.referensi === `PYR-${rec.periode}` &&
        (ust?.nama ? k.keterangan.includes(ust.nama) : false)
    );
  };

  const patchEdit = (
    ustId: string,
    rec: PayrollRecord,
    patch: Partial<{ gajiPokok: number; tunjangan: number; bonus: number; potongan: number; catatan: string }>
  ) => {
    setEdits((prev) => ({
      ...prev,
      [ustId]: {
        gajiPokok: patch.gajiPokok ?? prev[ustId]?.gajiPokok ?? rec.gajiPokok,
        tunjangan: patch.tunjangan ?? prev[ustId]?.tunjangan ?? rec.tunjangan,
        bonus: patch.bonus ?? prev[ustId]?.bonus ?? rec.bonus,
        potongan: patch.potongan ?? prev[ustId]?.potongan ?? rec.potongan,
        catatan: patch.catatan ?? prev[ustId]?.catatan ?? rec.catatan ?? '',
      },
    }));
  };

  const saveDraft = (record: PayrollRecord) => {
    const ust = db.ustadz.find((u) => u.id === record.ustadzId);
    const draftRec: PayrollRecord = { ...record, status: 'draf' };

    updateDb(
      (prev) => {
        const exists = prev.payroll.some((p) => p.id === draftRec.id);
        const nextPayroll = exists
          ? prev.payroll.map((p) => (p.id === draftRec.id ? draftRec : p))
          : [...prev.payroll, draftRec];
        return { ...prev, payroll: nextPayroll };
      },
      {
        action: 'update',
        entity: 'Payroll',
        summary: `Menyimpan draf gaji ${draftRec.bulanLabel} untuk ${ust?.nama}`,
      }
    );

    setEdits((prev) => {
      const next = { ...prev };
      delete next[record.ustadzId];
      return next;
    });
    notify(`Draf gaji ${ust?.nama} tersimpan.`);
  };

  const paySlip = (record: PayrollRecord) => {
    const ust = db.ustadz.find((u) => u.id === record.ustadzId);
    const kasId = uid('kas');
    const finalRec: PayrollRecord = {
      ...record,
      status: 'dibayarkan',
      tanggalBayar: todayISO(),
      kasTransaksiId: kasId,
    };

    updateDb(
      (prev) => {
        const exists = prev.payroll.some((p) => p.id === finalRec.id);
        const nextPayroll = exists
          ? prev.payroll.map((p) => (p.id === finalRec.id ? finalRec : p))
          : [...prev.payroll, finalRec];

        const nextKas = [
          ...prev.kas,
          {
            id: kasId,
            tanggal: todayISO(),
            jenis: 'pengeluaran' as const,
            kategori: 'Honor Ustadz' as const,
            keterangan: `Gaji & Honor ${finalRec.bulanLabel} — ${ust?.nama || 'Ustadz'}`,
            nominal: finalRec.totalDiterima,
            referensi: `PYR-${finalRec.periode}`,
            dicatatOleh: currentUser?.nama || 'Admin',
            status: 'terverifikasi' as const,
            diverifikasiOleh: currentUser?.nama || 'Admin',
            tanggalVerifikasi: todayISO(),
          },
        ];

        return { ...prev, payroll: nextPayroll, kas: nextKas };
      },
      {
        action: 'update',
        entity: 'Payroll',
        summary: `Membayarkan gaji ${finalRec.bulanLabel} untuk ${ust?.nama}`,
      }
    );

    notify(`Slip gaji ${ust?.nama} ditandai dibayarkan & masuk Buku Kas Umum.`);
    openPrint({ type: 'slip_gaji', payroll: finalRec });
  };

  const openEditPayroll = (rec: PayrollRecord) => {
    setEditingPayroll(rec);
    setSyncPayrollKas(true);
    setPayrollForm({
      honorPerSesi: rec.honorPerSesi,
      honorBadal: rec.honorBadal,
      gajiPokok: rec.gajiPokok,
      tunjangan: rec.tunjangan,
      bonus: rec.bonus,
      potongan: rec.potongan,
      tanggalBayar: rec.tanggalBayar || todayISO(),
      catatan: rec.catatan || '',
    });
  };

  const handleSaveEditPayroll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayroll) return;
    const ust = db.ustadz.find((u) => u.id === editingPayroll.ustadzId);
    const honorPerSesi = Math.max(0, Number(payrollForm.honorPerSesi) || 0);
    const honorBadal = Math.max(0, Number(payrollForm.honorBadal) || 0);
    const gajiPokok = Math.max(0, Number(payrollForm.gajiPokok) || 0);
    const tunjangan = Math.max(0, Number(payrollForm.tunjangan) || 0);
    const bonus = Math.max(0, Number(payrollForm.bonus) || 0);
    const potongan = Math.max(0, Number(payrollForm.potongan) || 0);
    const totalDiterima =
      editingPayroll.sesiMengajar * honorPerSesi +
      editingPayroll.sesiBadal * honorBadal +
      gajiPokok +
      tunjangan +
      bonus -
      potongan;

    const updatedRec: PayrollRecord = {
      ...editingPayroll,
      honorPerSesi,
      honorBadal,
      gajiPokok,
      tunjangan,
      bonus,
      potongan,
      totalDiterima,
      tanggalBayar:
        editingPayroll.status === 'dibayarkan'
          ? payrollForm.tanggalBayar || editingPayroll.tanggalBayar || todayISO()
          : undefined,
      catatan: payrollForm.catatan.trim(),
    };

    updateDb(
      (prev) => {
        const exists = prev.payroll.some((p) => p.id === updatedRec.id);
        const nextPayroll = exists
          ? prev.payroll.map((p) => (p.id === updatedRec.id ? updatedRec : p))
          : [...prev.payroll, updatedRec];

        let nextKas = prev.kas;
        if (updatedRec.status === 'dibayarkan' && syncPayrollKas) {
          const linkedKas = findLinkedKasForPayroll(editingPayroll, prev.kas);
          if (linkedKas) {
            nextKas = prev.kas.map((k) =>
              k.id === linkedKas.id
                ? {
                    ...k,
                    tanggal: updatedRec.tanggalBayar || k.tanggal,
                    nominal: updatedRec.totalDiterima,
                    keterangan: `Gaji & Honor ${updatedRec.bulanLabel} — ${ust?.nama || 'Ustadz'}`,
                  }
                : k
            );
          }
        }

        return { ...prev, payroll: nextPayroll, kas: nextKas };
      },
      {
        action: 'update',
        entity: 'Payroll',
        summary: `Mengedit slip gaji ${updatedRec.bulanLabel} untuk ${ust?.nama} (${formatRupiah(updatedRec.totalDiterima)})`,
      }
    );

    setEdits((prev) => {
      const next = { ...prev };
      delete next[updatedRec.ustadzId];
      return next;
    });
    setEditingPayroll(null);
    notify(`Slip gaji ${ust?.nama} berhasil diperbarui.`);
  };

  const confirmRevertPayroll = () => {
    if (!revertingPayroll) return;
    const ust = db.ustadz.find((u) => u.id === revertingPayroll.ustadzId);
    updateDb(
      (prev) => {
        const linkedKas = findLinkedKasForPayroll(revertingPayroll, prev.kas);
        return {
          ...prev,
          payroll: prev.payroll.map((p) =>
            p.id === revertingPayroll.id
              ? {
                  ...p,
                  status: 'draf',
                  tanggalBayar: undefined,
                  kasTransaksiId: undefined,
                }
              : p
          ),
          kas:
            syncPayrollKas && linkedKas
              ? prev.kas.filter((k) => k.id !== linkedKas.id)
              : prev.kas,
        };
      },
      {
        action: 'update',
        entity: 'Payroll',
        summary: `Membatalkan pembayaran gaji ${revertingPayroll.bulanLabel} untuk ${ust?.nama}`,
      }
    );
    setRevertingPayroll(null);
    notify(
      syncPayrollKas
        ? `Pembayaran gaji ${ust?.nama} dibatalkan & catatan kas terkait dihapus.`
        : `Status gaji ${ust?.nama} dikembalikan ke Draf.`,
      'info'
    );
  };

  const confirmDeletePayroll = () => {
    if (!deletingPayroll) return;
    const ust = db.ustadz.find((u) => u.id === deletingPayroll.ustadzId);
    updateDb(
      (prev) => {
        const linkedKas = findLinkedKasForPayroll(deletingPayroll, prev.kas);
        return {
          ...prev,
          payroll: prev.payroll.filter((p) => p.id !== deletingPayroll.id),
          kas:
            syncPayrollKas && deletingPayroll.status === 'dibayarkan' && linkedKas
              ? prev.kas.filter((k) => k.id !== linkedKas.id)
              : prev.kas,
        };
      },
      {
        action: 'delete',
        entity: 'Payroll',
        summary: `Menghapus slip gaji ${deletingPayroll.bulanLabel} untuk ${ust?.nama}`,
      }
    );
    setEdits((prev) => {
      const next = { ...prev };
      delete next[deletingPayroll.ustadzId];
      return next;
    });
    setDeletingPayroll(null);
    notify(`Slip gaji ${ust?.nama} berhasil dihapus.`, 'info');
  };

  const rows = db.ustadz
    .filter((u) => u.status === 'aktif')
    .map((u) => ({ ust: u, rec: getDraft(u.id), logs: getAttendanceLogs(u.id) }));
  const totalPayroll = rows.reduce((acc, r) => acc + r.rec.totalDiterima, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#6C7D76]">
            Honor mengajar &amp; badal otomatis dari absensi akun guru · Gaji pokok &amp; tunjangan diisi manual
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-[#14201C] tracking-tight mt-0.5">
            Penggajian Ustadz (Payroll)
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="month"
            value={periode}
            onChange={(e) => {
              setPeriode(e.target.value);
              setEdits({});
              setExpandedUst(null);
            }}
            className="h-9 px-3 rounded-xl bg-white border border-[#D4DDD8] text-xs font-mono"
          />
        </div>
      </div>

      <div className="bg-white border border-[#E6DFCD] rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs islamic-card-shadow">
        <p className="text-[#485C50]">
          Rumus:{' '}
          <span className="font-mono text-[#14251B]">
            (Sesi Mengajar × {formatRupiah(db.settings.honorPerSesi)}) + (Sesi Badal × {formatRupiah(db.settings.honorBadal)}) + Gaji Pokok (manual) + Tunjangan (manual) + Bonus − Potongan
          </span>
        </p>
        <p className="font-semibold text-[#14251B] whitespace-nowrap">
          Total Bulan Ini:{' '}
          <span className="font-mono text-brand text-sm">{formatRupiah(totalPayroll)}</span>
        </p>
      </div>

      <div className="space-y-4">
        {rows.map(({ ust, rec, logs }) => {
          const isOpen = expandedUst === ust.id;
          return (
            <div key={ust.id} className="bg-white border border-[#E6DFCD] rounded-3xl p-5 space-y-4 islamic-card-shadow">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EEF2F0]">
                <div>
                  <h3 className="text-sm font-semibold text-[#14201C]">{ust.nama}</h3>
                  <p className="text-xs text-[#6C7D76]">
                    <span className="font-mono">{ust.nip}</span> · {ust.jabatan} ·{' '}
                    <span
                      className={
                        rec.status === 'dibayarkan'
                          ? 'text-[#15803D] font-medium'
                          : 'text-[#B45309] font-medium'
                      }
                    >
                      {rec.status === 'dibayarkan' ? 'Sudah Dibayarkan' : 'Draf'}
                    </span>
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-[11px] text-[#6C7D76]">Total Diterima (Take Home Pay)</p>
                  <p className="text-xl font-bold font-mono text-brand tabular-nums">
                    {formatRupiah(rec.totalDiterima)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                <div className="p-2.5 rounded-xl bg-[#F6F8F7] border border-[#EEF2F0]">
                  <p className="text-[#6C7D76]">Sesi Mengajar (Otomatis)</p>
                  <p className="font-mono font-semibold text-[#14201C] mt-1">
                    {rec.sesiMengajar} sesi
                  </p>
                  <p className="text-[11px] font-mono text-[#6C7D76]">
                    {formatRupiah(rec.sesiMengajar * rec.honorPerSesi)}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F6F8F7] border border-[#EEF2F0]">
                  <p className="text-[#6C7D76]">Sesi Badal (Otomatis)</p>
                  <p className="font-mono font-semibold text-[#14201C] mt-1">
                    {rec.sesiBadal} sesi
                  </p>
                  <p className="text-[11px] font-mono text-[#6C7D76]">
                    {formatRupiah(rec.sesiBadal * rec.honorBadal)}
                  </p>
                </div>
                <div>
                  <label className="text-[#4B5B55] font-medium block mb-1">
                    Gaji Pokok (Manual)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    disabled={rec.status === 'dibayarkan'}
                    value={rec.gajiPokok}
                    onChange={(e) =>
                      patchEdit(ust.id, rec, { gajiPokok: Math.max(0, Number(e.target.value) || 0) })
                    }
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-[#D4DDD8] font-mono disabled:bg-[#F6F8F7] focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="text-[#4B5B55] font-medium block mb-1">
                    Tunjangan (Manual)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    disabled={rec.status === 'dibayarkan'}
                    value={rec.tunjangan}
                    onChange={(e) =>
                      patchEdit(ust.id, rec, { tunjangan: Math.max(0, Number(e.target.value) || 0) })
                    }
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-[#D4DDD8] font-mono disabled:bg-[#F6F8F7] focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="text-[#4B5B55] font-medium block mb-1">Bonus (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    disabled={rec.status === 'dibayarkan'}
                    value={rec.bonus}
                    onChange={(e) =>
                      patchEdit(ust.id, rec, { bonus: Math.max(0, Number(e.target.value) || 0) })
                    }
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-[#D4DDD8] font-mono disabled:bg-[#F6F8F7] focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="text-[#4B5B55] font-medium block mb-1">Potongan (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    disabled={rec.status === 'dibayarkan'}
                    value={rec.potongan}
                    onChange={(e) =>
                      patchEdit(ust.id, rec, { potongan: Math.max(0, Number(e.target.value) || 0) })
                    }
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-[#D4DDD8] font-mono disabled:bg-[#F6F8F7] focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div className="text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4B5B55] font-medium">Catatan Slip Gaji</span>
                  {rec.status !== 'dibayarkan' && (
                    <AiNarrativeButton
                      kind="payroll_catatan"
                      context={{
                        namaTpq: db.settings.namaTpq,
                        namaUstadz: ust.nama,
                        periode: rec.bulanLabel,
                        sesiMengajar: rec.sesiMengajar,
                        sesiBadal: rec.sesiBadal,
                        gajiPokok: formatRupiah(rec.gajiPokok),
                        tunjangan: formatRupiah(rec.tunjangan),
                        bonus: rec.bonus > 0 ? formatRupiah(rec.bonus) : '0',
                        potongan: rec.potongan > 0 ? formatRupiah(rec.potongan) : '0',
                        totalDiterima: formatRupiah(rec.totalDiterima),
                      }}
                      hint={rec.catatan}
                      label="Catatan AI"
                      onGenerated={(text) => patchEdit(ust.id, rec, { catatan: text })}
                      onSuccess={() => notify(`Catatan slip gaji ${ust.nama} disusun dengan AI.`)}
                      onError={(msg) => notify(msg, 'error')}
                    />
                  )}
                </div>
                <input
                  type="text"
                  disabled={rec.status === 'dibayarkan'}
                  value={rec.catatan || ''}
                  onChange={(e) => patchEdit(ust.id, rec, { catatan: e.target.value })}
                  placeholder="Catatan slip gaji (opsional, mis: tunjangan transport & kehadiran)"
                  className="w-full h-9 px-3 rounded-lg border border-[#E1E7E4] disabled:bg-[#F6F8F7] focus:outline-none focus:border-brand"
                />
              </div>

              {/* Rincian absensi masuk dari akun guru */}
              {isOpen && (
                <div className="border border-[#E1E7E4] rounded-xl overflow-hidden text-xs">
                  <div className="px-3.5 py-2 bg-[#F6F8F7] border-b border-[#E1E7E4] font-medium text-[#4B5B55]">
                    Rincian Absensi Mengajar Masuk ({logs.length} entri pada {getPeriodeLabel(periode)})
                  </div>
                  {logs.length === 0 ? (
                    <p className="p-3.5 text-[#6C7D76]">
                      Belum ada absensi mengajar atau badal dari akun guru ini pada bulan {getPeriodeLabel(periode)}.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#EEF2F0] max-h-48 overflow-y-auto">
                      {logs.map((l) => {
                        const kls = db.kelas.find((k) => k.id === l.kelasId);
                        const diganti = l.ustadzDigantikanId
                          ? db.ustadz.find((u) => u.id === l.ustadzDigantikanId)?.nama
                          : null;
                        return (
                          <div key={l.id} className="px-3.5 py-2 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-medium text-[#14201C]">
                                {formatTanggalIndo(l.tanggal)} · {kls?.nama || '-'} · {l.jumlahSesi} sesi
                              </p>
                              <p className="text-[11px] text-[#6C7D76] truncate">
                                {l.materi}
                                {diganti ? ` · Menggantikan ${diganti}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-[10.5px] font-semibold ${
                                  (l.statusVerifikasi ?? 'disetujui') === 'menunggu'
                                    ? 'text-[#B45309]'
                                    : (l.statusVerifikasi ?? 'disetujui') === 'ditolak'
                                    ? 'text-[#DC2626]'
                                    : 'text-[#15803D]'
                                }`}
                              >
                                {(l.statusVerifikasi ?? 'disetujui') === 'menunggu'
                                  ? 'Menunggu'
                                  : (l.statusVerifikasi ?? 'disetujui') === 'ditolak'
                                  ? 'Ditolak'
                                  : 'Disetujui'}
                              </span>
                              <span
                                className={`text-[11px] font-medium whitespace-nowrap ${
                                  l.isBadal ? 'text-[#B45309]' : 'text-[#15803D]'
                                }`}
                              >
                                {l.isBadal ? 'Badal' : 'Reguler'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EEF2F0]">
                <button
                  type="button"
                  onClick={() => setExpandedUst(isOpen ? null : ust.id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#4B5B55] hover:text-[#14201C] hover:bg-[#F1F5F3] inline-flex items-center gap-1"
                >
                  {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  {isOpen ? 'Tutup Rincian Absensi' : `Rincian Absensi (${logs.length})`}
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {rec.status !== 'dibayarkan' && (
                    <button
                      type="button"
                      onClick={() => saveDraft(rec)}
                      className="px-3.5 py-2 rounded-lg border border-[#D4DDD8] hover:border-brand text-xs font-medium text-[#14201C] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Simpan Draf
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openPrint({ type: 'slip_gaji', payroll: rec })}
                    className="px-3.5 py-2 rounded-lg border border-[#D4DDD8] hover:border-brand text-xs font-medium text-[#14201C] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Cetak Slip Gaji
                  </button>

                  {ust.telepon && (
                    <a
                      href={buildPayrollWaUrl({
                        telepon: ust.telepon,
                        namaUstadz: ust.nama,
                        bulanLabel: rec.bulanLabel,
                        sesiMengajar: rec.sesiMengajar,
                        honorMengajarTotal: rec.sesiMengajar * rec.honorPerSesi,
                        sesiBadal: rec.sesiBadal,
                        honorBadalTotal: rec.sesiBadal * rec.honorBadal,
                        gajiPokok: rec.gajiPokok,
                        tunjangan: rec.tunjangan,
                        bonus: rec.bonus,
                        potongan: rec.potongan,
                        totalDiterima: rec.totalDiterima,
                        status: rec.status,
                        tanggalBayar: rec.tanggalBayar,
                        catatan: rec.catatan,
                        namaTpq: db.settings.namaTpq,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Kirim rincian slip gaji via WhatsApp"
                      className="px-3 py-2 rounded-lg border border-[#CBE6D4] bg-[#E7F4EC]/70 hover:bg-[#E7F4EC] text-[#15803D] text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WA
                    </a>
                  )}

                  {rec.status !== 'dibayarkan' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => paySlip(rec)}
                        className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Bayarkan &amp; Catat ke Kas
                      </button>
                      {(db.payroll.some((p) => p.id === rec.id) || edits[ust.id]) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (db.payroll.some((p) => p.id === rec.id)) {
                              setSyncPayrollKas(true);
                              setDeletingPayroll(rec);
                            } else {
                              setEdits((prev) => {
                                const next = { ...prev };
                                delete next[ust.id];
                                return next;
                              });
                              notify(`Perubahan draf ${ust.nama} direset.`, 'info');
                            }
                          }}
                          title="Hapus draf gaji"
                          className="p-2 rounded-lg border border-[#E1E7E4] text-[#6C7D76] hover:text-[#DC2626] hover:border-[#FECACA] hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-[#15803D] font-medium px-2">
                        Dibayarkan {formatTanggalIndo(rec.tanggalBayar)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditPayroll(rec)}
                        title="Edit slip gaji"
                        className="px-2.5 py-2 rounded-lg border border-[#D4DDD8] hover:border-brand text-xs font-medium text-[#14201C] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSyncPayrollKas(true);
                          setRevertingPayroll(rec);
                        }}
                        title="Batalkan pembayaran & kembalikan ke Draf"
                        className="px-2.5 py-2 rounded-lg border border-[#F59E0B]/40 text-[#B45309] hover:bg-[#FEF3C7] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Batal Bayar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSyncPayrollKas(true);
                          setDeletingPayroll(rec);
                        }}
                        title="Hapus slip gaji"
                        className="p-2 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Edit Slip Gaji */}
      <Modal
        open={Boolean(editingPayroll)}
        onClose={() => setEditingPayroll(null)}
        title="Edit Slip Gaji Ustadz"
        subtitle={
          editingPayroll
            ? `${db.ustadz.find((u) => u.id === editingPayroll.ustadzId)?.nama || 'Ustadz'} · ${editingPayroll.bulanLabel}`
            : ''
        }
      >
        {editingPayroll && (() => {
          const previewTotal =
            editingPayroll.sesiMengajar * (Number(payrollForm.honorPerSesi) || 0) +
            editingPayroll.sesiBadal * (Number(payrollForm.honorBadal) || 0) +
            (Number(payrollForm.gajiPokok) || 0) +
            (Number(payrollForm.tunjangan) || 0) +
            (Number(payrollForm.bonus) || 0) -
            (Number(payrollForm.potongan) || 0);
          return (
            <form onSubmit={handleSaveEditPayroll} className="space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-[#FAF7EE] border border-[#E6DFCD] flex items-center justify-between">
                <span className="text-[#485C50]">Total Diterima (Take Home Pay)</span>
                <span className="font-mono font-bold text-base text-brand">
                  {formatRupiah(previewTotal)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#4B5B55] font-medium mb-1">
                    Honor / Sesi ({editingPayroll.sesiMengajar} sesi)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={payrollForm.honorPerSesi}
                    onChange={(e) =>
                      setPayrollForm({ ...payrollForm, honorPerSesi: Number(e.target.value) })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#4B5B55] font-medium mb-1">
                    Honor Badal ({editingPayroll.sesiBadal} sesi)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={payrollForm.honorBadal}
                    onChange={(e) =>
                      setPayrollForm({ ...payrollForm, honorBadal: Number(e.target.value) })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#4B5B55] font-medium mb-1">Gaji Pokok (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={payrollForm.gajiPokok}
                    onChange={(e) =>
                      setPayrollForm({ ...payrollForm, gajiPokok: Number(e.target.value) })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#4B5B55] font-medium mb-1">Tunjangan (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={payrollForm.tunjangan}
                    onChange={(e) =>
                      setPayrollForm({ ...payrollForm, tunjangan: Number(e.target.value) })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#4B5B55] font-medium mb-1">Bonus (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={payrollForm.bonus}
                    onChange={(e) =>
                      setPayrollForm({ ...payrollForm, bonus: Number(e.target.value) })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#4B5B55] font-medium mb-1">Potongan (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={payrollForm.potongan}
                    onChange={(e) =>
                      setPayrollForm({ ...payrollForm, potongan: Number(e.target.value) })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                  />
                </div>
              </div>

              {editingPayroll.status === 'dibayarkan' && (
                <div>
                  <label className="block text-[#4B5B55] font-medium mb-1">Tanggal Bayar</label>
                  <input
                    type="date"
                    value={payrollForm.tanggalBayar}
                    onChange={(e) =>
                      setPayrollForm({ ...payrollForm, tanggalBayar: e.target.value })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-[#4B5B55] font-medium">Catatan Slip Gaji</label>
                  <AiNarrativeButton
                    kind="payroll_catatan"
                    context={{
                      namaTpq: db.settings.namaTpq,
                      namaUstadz:
                        db.ustadz.find((u) => u.id === editingPayroll.ustadzId)?.nama || 'Ustadz',
                      periode: editingPayroll.bulanLabel,
                      sesiMengajar: editingPayroll.sesiMengajar,
                      sesiBadal: editingPayroll.sesiBadal,
                      gajiPokok: formatRupiah(Number(payrollForm.gajiPokok) || 0),
                      tunjangan: formatRupiah(Number(payrollForm.tunjangan) || 0),
                      bonus:
                        (Number(payrollForm.bonus) || 0) > 0
                          ? formatRupiah(Number(payrollForm.bonus) || 0)
                          : '0',
                      potongan:
                        (Number(payrollForm.potongan) || 0) > 0
                          ? formatRupiah(Number(payrollForm.potongan) || 0)
                          : '0',
                      totalDiterima: formatRupiah(previewTotal),
                    }}
                    hint={payrollForm.catatan}
                    label="Catatan AI"
                    onGenerated={(text) => setPayrollForm({ ...payrollForm, catatan: text })}
                    onSuccess={() => notify('Catatan slip gaji disusun dengan AI.')}
                    onError={(msg) => notify(msg, 'error')}
                  />
                </div>
                <input
                  type="text"
                  value={payrollForm.catatan}
                  onChange={(e) => setPayrollForm({ ...payrollForm, catatan: e.target.value })}
                  placeholder="Catatan tambahan (opsional)"
                  className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8]"
                />
              </div>

              {editingPayroll.status === 'dibayarkan' &&
                Boolean(findLinkedKasForPayroll(editingPayroll, db.kas)) && (
                  <label className="flex items-start gap-2 p-2.5 rounded-lg bg-[#E7F4EC]/60 border border-[#CBE6D4] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncPayrollKas}
                      onChange={(e) => setSyncPayrollKas(e.target.checked)}
                      className="mt-0.5 rounded border-[#D4DDD8]"
                    />
                    <span className="text-[11px] text-[#2F5B3D]">
                      Perbarui nominal &amp; tanggal pengeluaran terkait di Buku Kas Umum secara otomatis.
                    </span>
                  </label>
                )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E1E7E4]">
                <button
                  type="button"
                  onClick={() => setEditingPayroll(null)}
                  className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Modal Konfirmasi Batalkan Pembayaran Gaji */}
      <Modal
        open={Boolean(revertingPayroll)}
        onClose={() => setRevertingPayroll(null)}
        title="Batalkan Pembayaran Gaji?"
        maxWidth="max-w-sm"
      >
        {revertingPayroll && (
          <div className="space-y-4 text-xs">
            <p className="text-[#4B5B55] leading-relaxed">
              Status slip gaji{' '}
              <strong className="text-[#14201C]">{revertingPayroll.bulanLabel}</strong> milik{' '}
              <strong className="text-[#14201C]">
                {db.ustadz.find((u) => u.id === revertingPayroll.ustadzId)?.nama || 'Ustadz'}
              </strong>{' '}
              ({formatRupiah(revertingPayroll.totalDiterima)}) akan dikembalikan ke{' '}
              <strong className="text-[#B45309]">Draf</strong> agar bisa diedit ulang.
            </p>
            {Boolean(findLinkedKasForPayroll(revertingPayroll, db.kas)) && (
              <label className="flex items-start gap-2 p-2.5 rounded-lg bg-[#FEF3C7]/60 border border-[#F59E0B]/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncPayrollKas}
                  onChange={(e) => setSyncPayrollKas(e.target.checked)}
                  className="mt-0.5 rounded border-[#D4DDD8]"
                />
                <span className="text-[11px] text-[#92400E]">
                  Hapus juga catatan pengeluaran Honor Ustadz terkait di Buku Kas Umum.
                </span>
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevertingPayroll(null)}
                className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmRevertPayroll}
                className="px-4 py-2 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white font-medium cursor-pointer"
              >
                Ya, Batalkan Bayar
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Hapus Slip Gaji */}
      <Modal
        open={Boolean(deletingPayroll)}
        onClose={() => setDeletingPayroll(null)}
        title="Hapus Slip Gaji?"
        maxWidth="max-w-sm"
      >
        {deletingPayroll && (
          <div className="space-y-4 text-xs">
            <p className="text-[#4B5B55] leading-relaxed">
              Anda akan menghapus data slip gaji{' '}
              <strong className="text-[#14201C]">{deletingPayroll.bulanLabel}</strong> untuk{' '}
              <strong className="text-[#14201C]">
                {db.ustadz.find((u) => u.id === deletingPayroll.ustadzId)?.nama || 'Ustadz'}
              </strong>{' '}
              senilai{' '}
              <strong className="font-mono text-[#DC2626]">
                {formatRupiah(deletingPayroll.totalDiterima)}
              </strong>
              .
            </p>
            {deletingPayroll.status === 'dibayarkan' &&
              Boolean(findLinkedKasForPayroll(deletingPayroll, db.kas)) && (
                <label className="flex items-start gap-2 p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncPayrollKas}
                    onChange={(e) => setSyncPayrollKas(e.target.checked)}
                    className="mt-0.5 rounded border-[#D4DDD8]"
                  />
                  <span className="text-[11px] text-[#991B1B]">
                    Hapus juga catatan pengeluaran Honor Ustadz terkait di Buku Kas Umum agar saldo akurat.
                  </span>
                </label>
              )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingPayroll(null)}
                className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDeletePayroll}
                className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-medium cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

/* ───────────────────────── LAPORAN & EKSPOR ───────────────────────── */

export const AdminReports: React.FC = () => {
  const { db, openPrint, openPublicReport, notify } = useApp();
  const [periode, setPeriode] = useState(currentPeriode());
  const [kelasId, setKelasId] = useState('all');
  const [startDate, setStartDate] = useState(`${shiftPeriode(currentPeriode(), -1)}-01`);
  const [endDate, setEndDate] = useState(todayISO());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [aiReportSummary, setAiReportSummary] = useState('');

  if (!db) return null;

  const buildPublicUrl = (
    jenis: PublicReportKind,
    opts?: { withPeriode?: boolean; withRange?: boolean }
  ) => {
    const sp = new URLSearchParams();
    sp.set('laporan', jenis);
    if (opts?.withPeriode) {
      sp.set('periode', periode);
      if (kelasId && kelasId !== 'all') sp.set('kelas', kelasId);
    }
    if (opts?.withRange) {
      sp.set('dari', startDate);
      sp.set('sampai', endDate);
    }
    if (typeof window === 'undefined') return `?${sp.toString()}`;
    return `${window.location.origin}${window.location.pathname}?${sp.toString()}`;
  };

  const copyText = (text: string, id: string, label: string) => {
    try {
      navigator.clipboard?.writeText(text).catch(() => {});
    } catch {
      // Clipboard may be restricted in sandbox
    }
    setCopiedId(id);
    notify(`${label} berhasil disalin.`, 'success');
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
  };

  const publicLinkItems: Array<{
    id: string;
    jenis: PublicReportKind;
    judul: string;
    deskripsi: string;
    withPeriode?: boolean;
    withRange?: boolean;
  }> = [
    {
      id: 'hub',
      jenis: 'hub',
      judul: 'Portal Utama Semua Laporan TPQ',
      deskripsi: 'Satu link pusat berisi seluruh laporan transparansi, absensi, hafalan & kalender.',
      withPeriode: true,
      withRange: true,
    },
    {
      id: 'laporan_keuangan',
      jenis: 'laporan_keuangan',
      judul: 'Laporan Keuangan (Buku Kas Umum)',
      deskripsi: `Periode ${formatTanggalIndo(startDate)} s/d ${formatTanggalIndo(endDate)}.`,
      withRange: true,
    },
    {
      id: 'laporan_donatur',
      jenis: 'laporan_donatur',
      judul: 'Laporan Khusus Donatur & Infaq',
      deskripsi: 'Transparansi penyaluran donasi & infaq untuk publikasi medsos dan website.',
      withRange: true,
    },
    {
      id: 'laporan_absensi',
      jenis: 'laporan_absensi',
      judul: 'Laporan Absensi Santri Bulanan',
      deskripsi: `Rekap kehadiran santri periode ${getPeriodeLabel(periode)}.`,
      withPeriode: true,
    },
    {
      id: 'laporan_hafalan',
      jenis: 'laporan_hafalan',
      judul: 'Laporan Perkembangan Hafalan & Tilawah',
      deskripsi: `Rekap setoran santri periode ${getPeriodeLabel(periode)}.`,
      withPeriode: true,
    },
    {
      id: 'kalender',
      jenis: 'kalender',
      judul: 'Kalender Pendidikan TPQ',
      deskripsi: 'Jadwal kegiatan akademik, ujian, dan libur TPQ yang dikelola Guru.',
    },
  ];

  const handleExportAbsensiCSV = () => {
    const rows = db.santri
      .filter((s) => (kelasId === 'all' ? true : s.kelasId === kelasId))
      .map((s) => {
        const logs = db.absensiSantri.filter(
          (a) => a.santriId === s.id && a.tanggal.startsWith(periode)
        );
        const h = logs.filter((l) => l.status === 'H').length;
        const i = logs.filter((l) => l.status === 'I').length;
        const sk = logs.filter((l) => l.status === 'S').length;
        const a = logs.filter((l) => l.status === 'A').length;
        const pct = logs.length > 0 ? Math.round((h / logs.length) * 100) : 0;
        return [
          s.nis,
          s.nama,
          db.kelas.find((k) => k.id === s.kelasId)?.nama || '-',
          h,
          i,
          sk,
          a,
          `${pct}%`,
        ];
      });
    exportToCSV(
      `Laporan_Absensi_${periode}.csv`,
      ['NIS', 'Nama Santri', 'Kelas', 'Hadir', 'Izin', 'Sakit', 'Alfa', 'Persentase Hadir'],
      rows
    );
  };

  const handleExportKeuanganCSV = () => {
    let saldo = 0;
    const rows = db.kas
      .filter((k) => k.tanggal >= startDate && k.tanggal <= endDate)
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal))
      .map((k) => {
        const isVerified = (k.status || 'terverifikasi') === 'terverifikasi';
        if (isVerified) {
          saldo += k.jenis === 'pemasukan' ? k.nominal : -k.nominal;
        }
        return [
          k.tanggal,
          k.jenis,
          k.kategori,
          k.keterangan,
          k.donatur || '-',
          isVerified ? 'Terverifikasi' : 'Sementara',
          k.jenis === 'pemasukan' ? k.nominal : 0,
          k.jenis === 'pengeluaran' ? k.nominal : 0,
          saldo,
        ];
      });
    exportToCSV(
      `Laporan_Keuangan_${startDate}_sd_${endDate}.csv`,
      ['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Donatur', 'Status', 'Masuk', 'Keluar', 'Saldo'],
      rows
    );
  };

  const handleExportHafalanCSV = () => {
    const rows = db.setoran
      .filter((l) => l.tanggal.startsWith(periode))
      .filter((l) => {
        if (kelasId === 'all') return true;
        return db.santri.find((s) => s.id === l.santriId)?.kelasId === kelasId;
      })
      .map((l) => [
        l.tanggal,
        db.santri.find((s) => s.id === l.santriId)?.nama || '-',
        l.kategori,
        l.juz,
        l.suratAtauJilid,
        l.ayatAtauHalaman,
        l.kelancaran,
        l.tajwid,
        l.makhraj,
        l.rataRata,
        l.predikat,
      ]);
    exportToCSV(
      `Laporan_Hafalan_${periode}.csv`,
      ['Tanggal', 'Santri', 'Kategori', 'Juz', 'Surat/Jilid', 'Ayat/Hal', 'Kelancaran', 'Tajwid', 'Makhraj', 'Rata-rata', 'Predikat'],
      rows
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs text-[#6C7D76]">Cetak PDF Berkop Lembaga &amp; Ekspor CSV</p>
        <h2 className="text-xl sm:text-2xl font-bold text-[#14201C] tracking-tight mt-0.5">
          Pusat Laporan
        </h2>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs islamic-card-shadow">
        <div>
          <label className="block text-[#687B70] mb-1">Bulan (Absensi &amp; Hafalan)</label>
          <input
            type="month"
            value={periode}
            onChange={(e) => setPeriode(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
          />
        </div>
        <div>
          <label className="block text-[#687B70] mb-1">Filter Kelas</label>
          <select
            value={kelasId}
            onChange={(e) => setKelasId(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white"
          >
            <option value="all">Semua Kelas</option>
            {db.kelas.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[#687B70] mb-1">Dari Tanggal (Keuangan)</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
          />
        </div>
        <div>
          <label className="block text-[#687B70] mb-1">Sampai Tanggal</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
          />
        </div>
      </div>

      {/* Report Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 flex flex-col justify-between gap-4 islamic-card-shadow">
          <div>
            <h3 className="text-sm font-bold text-[#14251B]">Laporan Absensi Santri Bulanan</h3>
            <p className="text-xs text-[#687B70] mt-1">
              Rekap jumlah Hadir, Izin, Sakit, Alfa, dan persentase kehadiran per santri periode {getPeriodeLabel(periode)}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openPrint({ type: 'laporan_absensi', periode, kelasId })}
              className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
            <button
              type="button"
              onClick={handleExportAbsensiCSV}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] hover:border-brand text-xs font-semibold text-[#14251B] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 flex flex-col justify-between gap-4 islamic-card-shadow">
          <div>
            <h3 className="text-sm font-bold text-[#14251B]">Laporan Keuangan (Buku Kas Umum)</h3>
            <p className="text-xs text-[#687B70] mt-1">
              Seluruh pemasukan (SPP, Infaq, Donasi) dan pengeluaran dengan saldo berjalan otomatis.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openPrint({ type: 'laporan_keuangan', startDate, endDate })}
              className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
            <button
              type="button"
              onClick={() => openPrint({ type: 'laporan_donatur', startDate, endDate })}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] hover:border-brand text-xs font-semibold text-[#14251B] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Laporan Donatur
            </button>
            <button
              type="button"
              onClick={handleExportKeuanganCSV}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] hover:border-brand text-xs font-semibold text-[#14251B] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 flex flex-col justify-between gap-4 islamic-card-shadow">
          <div>
            <h3 className="text-sm font-bold text-[#14251B]">Laporan Perkembangan Hafalan &amp; Tilawah</h3>
            <p className="text-xs text-[#687B70] mt-1">
              Detail setoran Ziyadah, Murajaah, Tilawah, dan Iqra&apos; beserta skor Kelancaran, Tajwid, Makhraj, dan Predikat.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openPrint({ type: 'laporan_hafalan', periode, kelasId })}
              className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
            <button
              type="button"
              onClick={handleExportHafalanCSV}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] hover:border-brand text-xs font-semibold text-[#14251B] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 flex flex-col justify-between gap-4 islamic-card-shadow">
          <div>
            <h3 className="text-sm font-semibold text-[#14201C]">Cetak Kartu Absensi QR Santri</h3>
            <p className="text-xs text-[#6C7D76] mt-1">
              Cetak massal kartu identitas santri lengkap dengan kode QR unik untuk pemindaian kehadiran oleh Ustadz.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                openPrint({
                  type: 'kartu_santri',
                  santriIds: db.santri
                    .filter((s) => (kelasId === 'all' ? true : s.kelasId === kelasId))
                    .map((s) => s.id),
                })
              }
              className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Kartu QR
            </button>
          </div>
        </div>
      </div>

      {/* Ringkasan Eksekutif Laporan (AI) */}
      {(() => {
        const filteredSantriIds = new Set(
          db.santri
            .filter((s) => (kelasId === 'all' ? true : s.kelasId === kelasId))
            .map((s) => s.id)
        );
        const absPeriode = db.absensiSantri.filter(
          (a) => a.tanggal.startsWith(periode) && filteredSantriIds.has(a.santriId)
        );
        const hadirCount = absPeriode.filter((a) => a.status === 'H').length;
        const setPeriode = db.setoran.filter(
          (s) => s.tanggal.startsWith(periode) && filteredSantriIds.has(s.santriId)
        );
        const avgSetoran =
          setPeriode.length > 0
            ? Math.round(setPeriode.reduce((acc, s) => acc + s.rataRata, 0) / setPeriode.length)
            : 0;
        const kasRange = db.kas.filter(
          (k) =>
            (k.status || 'terverifikasi') === 'terverifikasi' &&
            k.tanggal >= startDate &&
            k.tanggal <= endDate
        );
        const masukRange = kasRange
          .filter((k) => k.jenis === 'pemasukan')
          .reduce((acc, k) => acc + k.nominal, 0);
        const keluarRange = kasRange
          .filter((k) => k.jenis === 'pengeluaran')
          .reduce((acc, k) => acc + k.nominal, 0);
        const donaturCount = kasRange.filter((k) => k.donatur || k.kategori === 'Donasi' || k.kategori === 'Infaq').length;

        return (
          <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 space-y-3 islamic-card-shadow">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#14251B]">Ringkasan Narasi Laporan (AI)</h3>
                <p className="text-xs text-[#687B70] mt-0.5">
                  Susun narasi laporan bulanan siap kirim ke grup Wali Santri atau Donatur berdasarkan data periode terpilih.
                </p>
              </div>
              <AiNarrativeButton
                kind="laporan_ringkasan"
                context={{
                  namaTpq: db.settings.namaTpq,
                  periodeAkademik: getPeriodeLabel(periode),
                  filterKelas:
                    kelasId === 'all'
                      ? 'Semua Kelas'
                      : db.kelas.find((k) => k.id === kelasId)?.nama || '-',
                  jumlahSantriAktif: filteredSantriIds.size,
                  totalCatatanAbsensi: absPeriode.length,
                  jumlahHadir: hadirCount,
                  jumlahSetoranHafalan: setPeriode.length,
                  rataRataNilaiSetoran: avgSetoran > 0 ? avgSetoran : 'Belum ada data',
                  rentangKeuangan: `${formatTanggalIndo(startDate)} s/d ${formatTanggalIndo(endDate)}`,
                  totalPemasukan: formatRupiah(masukRange),
                  totalPengeluaran: formatRupiah(keluarRange),
                  selisihKas: formatRupiah(masukRange - keluarRange),
                  jumlahTransaksiDonaturInfaq: donaturCount,
                }}
                hint={aiReportSummary}
                label="Susun Ringkasan AI"
                onGenerated={(text) => setAiReportSummary(text)}
                onSuccess={() => notify('Ringkasan laporan berhasil disusun dengan AI.')}
                onError={(msg) => notify(msg, 'error')}
                className="px-3.5 py-2 text-xs rounded-full self-start sm:self-auto"
              />
            </div>

            <textarea
              rows={4}
              value={aiReportSummary}
              onChange={(e) => setAiReportSummary(e.target.value)}
              placeholder="Klik 'Susun Ringkasan AI' untuk membuat narasi laporan transparan bagi Wali Santri dan Donatur..."
              className="w-full p-3 rounded-2xl border border-[#DDD5BF] text-xs leading-relaxed text-[#14251B] focus:outline-none focus:border-brand"
            />

            {aiReportSummary.trim() && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => copyText(aiReportSummary.trim(), 'ai_summary', 'Ringkasan laporan')}
                  className="px-3.5 py-1.5 rounded-full border border-[#DDD5BF] hover:border-brand text-xs font-semibold text-[#14251B] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedId === 'ai_summary' ? (
                    <Check className="w-3.5 h-3.5 text-[#15803D]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedId === 'ai_summary' ? 'Tersalin' : 'Salin Narasi'}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(aiReportSummary.trim())}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-1.5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Bagikan via WA
                </a>
              </div>
            )}
          </div>
        );
      })()}

      {/* Link Publik Laporan untuk Medsos & Website TPQ */}
      <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
        <div className="relative overflow-hidden islamic-hero-gradient p-5 sm:p-6 text-white">
          <MosqueSilhouette
            color="#D4A72C"
            className="absolute right-0 bottom-0 w-56 h-20 opacity-[0.18] pointer-events-none"
          />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FDE68A] inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                Publikasi Transparan (Tanpa Perlu Login)
              </p>
              <h3 className="text-lg font-bold mt-1">
                Link Khusus Laporan untuk Medsos &amp; Website TPQ
              </h3>
              <p className="text-xs text-[#E7F4EC] mt-1 max-w-2xl">
                Bagikan tautan langsung ini ke Instagram bio, Facebook, grup WhatsApp Wali Santri,
                atau sematkan (embed) pada halaman website resmi {db.settings.namaTpq}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const hubUrl = buildPublicUrl('hub', { withPeriode: true, withRange: true });
                const caption = `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nBerikut tautan resmi Laporan Transparansi & Akademik ${db.settings.namaTpq} (periode ${getPeriodeLabel(periode)}):\n${hubUrl}\n\nLaporan dapat diakses langsung tanpa perlu login. Barakallahu fiikum.`;
                copyText(caption, 'caption_medsos', 'Caption Medsos & link laporan');
              }}
              className="px-4 py-2.5 rounded-full bg-[#D4A72C] hover:bg-[#B5891B] text-[#14251B] text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedId === 'caption_medsos' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
              Salin Caption Medsos
            </button>
          </div>
        </div>

        <div className="divide-y divide-[#F0EAD8]">
          {publicLinkItems.map((item) => {
            const url = buildPublicUrl(item.jenis, {
              withPeriode: item.withPeriode,
              withRange: item.withRange,
            });
            const embedSnippet = `<iframe src="${url}" width="100%" height="680" style="border:0;border-radius:16px;" title="${item.judul} - ${db.settings.namaTpq}"></iframe>`;
            const waText = encodeURIComponent(
              `Assalamu'alaikum, berikut *${item.judul}* dari *${db.settings.namaTpq}*:\n${url}`
            );

            return (
              <div key={item.id} className="p-4 sm:p-5 space-y-2.5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#14251B] flex items-center gap-1.5">
                      <Link2 className="w-4 h-4 text-brand shrink-0" />
                      <span className="truncate">{item.judul}</span>
                    </p>
                    <p className="text-xs text-[#687B70] mt-0.5">{item.deskripsi}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyText(url, `url_${item.id}`, `Link ${item.judul}`)}
                      className="px-3.5 py-2 rounded-full bg-[#E7F4EC] hover:bg-[#D5ECDD] text-[#0A5828] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedId === `url_${item.id}` ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      Salin Link
                    </button>
                    <a
                      href={`https://wa.me/?text=${waText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Bagikan WA
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(embedSnippet, `embed_${item.id}`, `Kode embed ${item.judul}`)
                      }
                      className="px-3.5 py-2 rounded-full border border-[#DDD5BF] hover:border-brand text-[#14251B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedId === `embed_${item.id}` ? (
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                      ) : (
                        <Code2 className="w-3.5 h-3.5" />
                      )}
                      Embed Web
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openPublicReport({
                          jenis: item.jenis,
                          periode: item.withPeriode ? periode : undefined,
                          kelasId: item.withPeriode ? kelasId : undefined,
                          startDate: item.withRange ? startDate : undefined,
                          endDate: item.withRange ? endDate : undefined,
                        })
                      }
                      className="px-3.5 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Pratinjau
                    </button>
                  </div>
                </div>
                <input
                  readOnly
                  value={url}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label={`URL publik ${item.judul}`}
                  className="w-full h-9 px-3 rounded-xl bg-[#FAF7EE] border border-[#E6DFCD] text-[11px] font-mono text-[#485C50] focus:outline-none focus:border-brand"
                />
              </div>
            );
          })}
        </div>
        <GoldWaveFooter className="w-full h-9 block" />
      </div>
    </div>
  );
};

/* ───────────────────────── PENGATURAN LEMBAGA ───────────────────────── */

const THEME_PRESETS = [
  { name: 'Zamrud', hex: '#0A5828' },
  { name: 'Safir', hex: '#1D4E89' },
  { name: 'Toska', hex: '#0F766E' },
  { name: 'Nila', hex: '#3730A3' },
  { name: 'Batu', hex: '#334155' },
  { name: 'Perunggu', hex: '#7C2D12' },
];

export const AdminSettings: React.FC = () => {
  const { db, updateDb, notify } = useApp();
  const [form, setForm] = useState(db?.settings || null);

  React.useEffect(() => {
    if (db?.settings) {
      setForm(db.settings);
    }
  }, [db?.settings]);

  if (!db || !form) return null;

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoDataUrl' | 'ttdKepalaDataUrl' | 'stempelDataUrl' | 'sertifikatFrameUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024 * 3) {
      notify('Ukuran file gambar maksimal 3 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        setForm({ ...form, [field]: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const isSafeFrameInputUrl = (url: string): boolean => {
    const trimmed = url.trim();
    if (!trimmed) return true;
    if (trimmed.startsWith('data:image/') || trimmed.startsWith('/')) return true;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.sertifikatFrameUrl && !isSafeFrameInputUrl(form.sertifikatFrameUrl)) {
      notify('URL bingkai sertifikat harus diawali https:// atau http://.', 'error');
      return;
    }
    updateDb(
      (prev) => ({
        ...prev,
        settings: form,
      }),
      {
        action: 'update',
        entity: 'Pengaturan Lembaga',
        summary: `Memperbarui identitas & tema ${form.namaTpq}`,
      }
    );
    notify('Pengaturan lembaga & warna tema berhasil disimpan.');
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#6C7D76]">Identitas Kop Surat, Tema Warna &amp; Standar Nominal</p>
          <h2 className="text-xl sm:text-2xl font-bold text-[#14201C] tracking-tight mt-0.5">
            Pengaturan Lembaga
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="px-5 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Simpan Pengaturan
          </button>
        </div>
      </div>

      {/* Institutional Emblem Header matching reference Pengaturan Lembaga screen */}
      <div className="relative overflow-hidden bg-white border border-[#E6DFCD] rounded-3xl pt-7 pb-0 text-center islamic-card-shadow">
        <MosqueSilhouette
          color="#0A5828"
          className="absolute right-0 bottom-8 w-52 h-20 opacity-[0.07] pointer-events-none"
        />
        <div className="relative z-10 px-6 pb-5 flex flex-col items-center">
          <div className="w-20 h-20 rounded-2xl bg-[#FAF7EE] border-2 border-[#D4A72C]/60 p-2 flex items-center justify-center shadow-xs">
            <img
              src={form.logoDataUrl}
              alt={form.namaTpq}
              className="w-full h-full object-contain"
            />
          </div>
          <h3 className="text-lg font-bold text-[#14251B] mt-3">{form.namaTpq}</h3>
          <p className="text-xs text-[#687B70] mt-0.5">
            {form.tagline} · {form.kota}
          </p>
          <p className="text-[11px] font-mono text-brand mt-1">
            NSTP: {form.nomorStatistik} · Semester {form.semesterAktif}
          </p>
        </div>
        <GoldWaveFooter className="w-full h-9 block" />
      </div>

      {/* Identitas Lembaga & Kop Surat */}
      <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 space-y-4 text-xs islamic-card-shadow">
        <h3 className="text-sm font-semibold text-[#14251B] pb-2 border-b border-[#F0EAD8]">
          Identitas TPQ &amp; Kop Surat Otomatis
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Nama TPQ</label>
            <input
              value={form.namaTpq}
              onChange={(e) => setForm({ ...form, namaTpq: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8]"
              required
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Nomor Statistik (NSTP)</label>
            <input
              value={form.nomorStatistik}
              onChange={(e) => setForm({ ...form, nomorStatistik: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8] font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[#4B5B55] font-medium">Slogan / Subjudul Kop</label>
              <AiNarrativeButton
                kind="settings_tagline"
                context={{
                  namaTpq: form.namaTpq,
                  kota: form.kota,
                  tahunAjaran: form.tahunAjaran,
                }}
                hint={form.tagline}
                label="Saran AI"
                disabled={!form.namaTpq.trim()}
                onGenerated={(text) => setForm({ ...form, tagline: text })}
                onSuccess={() => notify('Slogan kop lembaga berhasil disusun dengan AI.')}
                onError={(msg) => notify(msg, 'error')}
              />
            </div>
            <input
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[#4B5B55] font-medium mb-1">Alamat Lengkap</label>
            <input
              value={form.alamat}
              onChange={(e) => setForm({ ...form, alamat: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8]"
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Kota (Untuk Tanggal Cetak)</label>
            <input
              value={form.kota}
              onChange={(e) => setForm({ ...form, kota: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8]"
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Telepon / WhatsApp Lembaga</label>
            <input
              value={form.telepon}
              onChange={(e) => setForm({ ...form, telepon: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8] font-mono"
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8]"
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Semester Aktif</label>
            <input
              value={form.semesterAktif}
              onChange={(e) => setForm({ ...form, semesterAktif: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8]"
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Nama Kepala TPQ</label>
            <input
              value={form.namaKepala}
              onChange={(e) => setForm({ ...form, namaKepala: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8]"
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">NIP / No. SK Kepala</label>
            <input
              value={form.nipKepala}
              onChange={(e) => setForm({ ...form, nipKepala: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8] font-mono"
            />
          </div>
        </div>
      </div>

      {/* Logo, TTD & Warna Tema */}
      <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 space-y-5 text-xs islamic-card-shadow">
        <h3 className="text-sm font-semibold text-[#14251B] pb-2 border-b border-[#F0EAD8]">
          Logo, Tanda Tangan Kepala &amp; Warna Tema Utama
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-2">
            <p className="font-medium text-[#4B5B55]">Logo Lembaga</p>
            <div className="flex items-center gap-4">
              <img
                src={form.logoDataUrl}
                alt="Preview Logo"
                className="w-16 h-16 rounded-xl object-contain border border-[#E1E7E4] bg-white p-1"
              />
              <label className="px-3.5 py-2 rounded-lg border border-[#D4DDD8] hover:border-brand cursor-pointer inline-flex items-center gap-1.5 font-medium text-[#14201C]">
                <Upload className="w-3.5 h-3.5" />
                Upload Logo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageUpload(e, 'logoDataUrl')}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-medium text-[#4B5B55]">Tanda Tangan Kepala TPQ</p>
            <div className="flex items-center gap-4">
              <div className="w-32 h-16 rounded-xl border border-[#E1E7E4] bg-white flex items-center justify-center p-1">
                {form.ttdKepalaDataUrl ? (
                  <img
                    src={form.ttdKepalaDataUrl}
                    alt="Preview Tanda Tangan"
                    className="max-h-14 object-contain"
                  />
                ) : (
                  <span className="text-[#94A39D]">Kosong</span>
                )}
              </div>
              <label className="px-3.5 py-2 rounded-lg border border-[#D4DDD8] hover:border-brand cursor-pointer inline-flex items-center gap-1.5 font-medium text-[#14201C]">
                <Upload className="w-3.5 h-3.5" />
                Upload TTD
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageUpload(e, 'ttdKepalaDataUrl')}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-medium text-[#4B5B55]">Stempel Resmi TPQ (Sertifikat)</p>
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-xl border border-[#E1E7E4] bg-white flex items-center justify-center p-1">
                {form.stempelDataUrl ? (
                  <img
                    src={form.stempelDataUrl}
                    alt="Preview Stempel"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-[10px] text-[#94A39D] text-center">Belum ada</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3.5 py-2 rounded-lg border border-[#D4DDD8] hover:border-brand cursor-pointer inline-flex items-center gap-1.5 font-medium text-[#14201C]">
                  <Upload className="w-3.5 h-3.5" />
                  Upload Stempel
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleImageUpload(e, 'stempelDataUrl')}
                    className="hidden"
                  />
                </label>
                {form.stempelDataUrl && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, stempelDataUrl: '' })}
                    className="px-2.5 py-2 rounded-lg border border-[#FECACA] text-[#DC2626] font-medium cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-medium text-[#4B5B55]">Frame Sertifikat Kustom (Opsional)</p>
            <p className="text-[11px] text-[#687B70]">
              Impor PNG bingkai transparan dari PC atau tempel URL internet (https://...).
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="px-3.5 py-2 rounded-lg border border-[#D4DDD8] hover:border-brand cursor-pointer inline-flex items-center gap-1.5 font-medium text-[#14201C]">
                <Upload className="w-3.5 h-3.5" />
                Import dari PC
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={(e) => handleImageUpload(e, 'sertifikatFrameUrl')}
                  className="hidden"
                />
              </label>
              {form.sertifikatFrameUrl && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, sertifikatFrameUrl: '' })}
                  className="px-2.5 py-2 rounded-lg border border-[#FECACA] text-[#DC2626] font-medium cursor-pointer"
                >
                  Hapus Frame
                </button>
              )}
            </div>
            <input
              type="url"
              value={form.sertifikatFrameUrl?.startsWith('data:') ? '' : form.sertifikatFrameUrl || ''}
              onChange={(e) => setForm({ ...form, sertifikatFrameUrl: e.target.value })}
              placeholder={
                form.sertifikatFrameUrl?.startsWith('data:')
                  ? 'Frame dari file PC sedang aktif'
                  : 'Atau masukkan URL gambar frame (https://...)'
              }
              className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] text-xs focus:outline-none focus:border-brand"
            />
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-[#EEF2F0]">
          <p className="font-medium text-[#4B5B55]">Warna Tema Utama Aplikasi &amp; Kop Surat</p>
          <div className="flex flex-wrap items-center gap-2.5">
            {THEME_PRESETS.map((p) => (
              <button
                key={p.hex}
                type="button"
                onClick={() => setForm({ ...form, warnaTema: p.hex })}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                  form.warnaTema.toLowerCase() === p.hex.toLowerCase()
                    ? 'border-[#14201C] bg-[#F1F5F3]'
                    : 'border-[#E1E7E4] bg-white hover:bg-[#F6F8F7]'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full inline-block border border-black/10"
                  style={{ backgroundColor: p.hex }}
                />
                {p.name}
              </button>
            ))}
            <label className="flex items-center gap-2 px-2.5 py-1 rounded-lg border border-[#E1E7E4] cursor-pointer">
              <input
                type="color"
                value={form.warnaTema}
                onChange={(e) => setForm({ ...form, warnaTema: e.target.value })}
                className="w-6 h-6 cursor-pointer border-0 bg-transparent p-0"
              />
              <span className="font-mono text-[#4B5B55]">{form.warnaTema}</span>
            </label>
          </div>
        </div>
      </div>

      {/* Standar SPP, Honor & Rekening Bank */}
      <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 space-y-4 text-xs islamic-card-shadow">
        <h3 className="text-sm font-semibold text-[#14251B] pb-2 border-b border-[#F0EAD8]">
          Standar Nominal SPP, Honor &amp; Rekening Pembayaran
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">SPP Default / Bulan</label>
            <input
              type="number"
              value={form.nominalSppDefault}
              onChange={(e) => setForm({ ...form, nominalSppDefault: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8] font-mono"
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Honor / Sesi Mengajar</label>
            <input
              type="number"
              value={form.honorPerSesi}
              onChange={(e) => setForm({ ...form, honorPerSesi: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8] font-mono"
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Honor / Sesi Badal</label>
            <input
              type="number"
              value={form.honorBadal}
              onChange={(e) => setForm({ ...form, honorBadal: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8] font-mono"
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Gaji Pokok Default</label>
            <input
              type="number"
              value={form.gajiPokokDefault}
              onChange={(e) => setForm({ ...form, gajiPokokDefault: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8] font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#EEF2F0]">
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Nama Bank Transfer</label>
            <input
              value={form.bankNama}
              onChange={(e) => setForm({ ...form, bankNama: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8]"
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Nomor Rekening</label>
            <input
              value={form.bankRekening}
              onChange={(e) => setForm({ ...form, bankRekening: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8] font-mono"
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Atas Nama</label>
            <input
              value={form.bankAtasNama}
              onChange={(e) => setForm({ ...form, bankAtasNama: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[#D4DDD8]"
            />
          </div>
        </div>
      </div>
    </form>
  );
};
