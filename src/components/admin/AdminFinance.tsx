import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  FileText,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { BillStatus, KasJenis, KasKategori, KasStatus, TagihanSPP, TransaksiKas } from '../../lib/types';
import {
  buildWaReminderUrl,
  currentPeriode,
  formatRupiah,
  formatTanggalIndo,
  generateKuitansiNumber,
  getPeriodeLabel,
  shiftPeriode,
  statusBillLabel,
  todayISO,
  uid,
} from '../../lib/utils';
import { AiNarrativeButton } from '../shared/AiNarrativeButton';
import { MosqueSilhouette } from '../shared/IslamicDecor';
import { EmptyState, Modal } from '../shared/UiPrimitives';

type FinanceTab = 'tagihan' | 'verifikasi' | 'tunggakan' | 'kas';

export const AdminFinance: React.FC = () => {
  const { db, currentUser, updateDb, openPrint, notify } = useApp();
  const [tab, setTab] = useState<FinanceTab>('tagihan');
  const [genPeriode, setGenPeriode] = useState(currentPeriode());
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Preview transfer modal
  const [proofBill, setProofBill] = useState<TagihanSPP | null>(null);

  // Add / Edit / Revert / Delete Tagihan SPP modals
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<TagihanSPP | null>(null);
  const [revertingBill, setRevertingBill] = useState<TagihanSPP | null>(null);
  const [deletingBill, setDeletingBill] = useState<TagihanSPP | null>(null);
  const [syncKasChecked, setSyncKasChecked] = useState(true);
  const [billForm, setBillForm] = useState({
    santriId: '',
    periode: currentPeriode(),
    bulanLabel: getPeriodeLabel(currentPeriode()),
    nominal: 75000,
    status: 'belum_bayar' as BillStatus,
    tanggalBayar: todayISO(),
    metodeBayar: 'Tunai' as 'Tunai' | 'Transfer',
    noKuitansi: '',
    catatanPembayaran: '',
  });

  // Add / Edit Kas modal
  const [kasOpen, setKasOpen] = useState(false);
  const [editingKas, setEditingKas] = useState<TransaksiKas | null>(null);
  const [deletingKas, setDeletingKas] = useState<TransaksiKas | null>(null);
  const [kasStatusFilter, setKasStatusFilter] = useState<'all' | KasStatus>('all');
  const [kasForm, setKasForm] = useState({
    tanggal: todayISO(),
    jenis: 'pemasukan' as KasJenis,
    kategori: 'Infaq' as KasKategori,
    keterangan: '',
    donatur: '',
    nominal: 100000,
    status: 'terverifikasi' as KasStatus,
  });

  // Donatur report date range
  const [donStart, setDonStart] = useState(`${shiftPeriode(currentPeriode(), -2)}-01`);
  const [donEnd, setDonEnd] = useState(todayISO());

  if (!db) return null;

  // Bulk Generate Tagihan SPP (strict anti-duplicate validation!)
  const handleGenerateBulk = () => {
    const activeSantri = db.santri.filter((s) => s.status === 'aktif');
    const missing = activeSantri.filter(
      (s) => !db.tagihan.some((t) => t.santriId === s.id && t.periode === genPeriode)
    );

    if (missing.length === 0) {
      notify(
        `Tagihan bulan ${getPeriodeLabel(genPeriode)} sudah pernah di-generate untuk seluruh santri aktif (anti-dobel aktif).`,
        'warning'
      );
      return;
    }

    updateDb(
      (prev) => {
        const created: TagihanSPP[] = missing.map((s) => ({
          id: uid('tgh'),
          santriId: s.id,
          periode: genPeriode,
          bulanLabel: getPeriodeLabel(genPeriode),
          nominal: s.nominalSpp || prev.settings.nominalSppDefault,
          status: 'belum_bayar',
          tanggalGenerate: todayISO(),
        }));
        return { ...prev, tagihan: [...created, ...prev.tagihan] };
      },
      {
        action: 'batch',
        entity: 'Tagihan SPP',
        summary: `Generate ${missing.length} tagihan SPP periode ${getPeriodeLabel(genPeriode)}`,
      }
    );

    notify(
      `Berhasil membuat ${missing.length} tagihan SPP untuk ${getPeriodeLabel(genPeriode)}.`,
      'success'
    );
  };

  // Mark paid (Tunai or Verify Transfer)
  const markPaid = (bill: TagihanSPP, metode: 'Tunai' | 'Transfer') => {
    const st = db.santri.find((s) => s.id === bill.santriId);
    const kwtCount = db.tagihan.filter((t) => t.status === 'lunas').length;
    const noKuitansi = generateKuitansiNumber(kwtCount);
    const kasId = uid('kas');

    updateDb(
      (prev) => ({
        ...prev,
        tagihan: prev.tagihan.map((t) =>
          t.id === bill.id
            ? {
                ...t,
                status: 'lunas',
                tanggalBayar: todayISO(),
                metodeBayar: metode,
                noKuitansi,
                kasTransaksiId: kasId,
              }
            : t
        ),
        kas: [
          ...prev.kas,
          {
            id: kasId,
            tanggal: todayISO(),
            jenis: 'pemasukan',
            kategori: 'SPP',
            keterangan: `SPP ${bill.bulanLabel} — ${st?.nama || 'Santri'}`,
            nominal: bill.nominal,
            referensi: noKuitansi,
            dicatatOleh: currentUser?.nama || 'Admin',
            status: 'terverifikasi',
            diverifikasiOleh: currentUser?.nama || 'Admin',
            tanggalVerifikasi: todayISO(),
          },
        ],
      }),
      {
        action: 'update',
        entity: 'Pembayaran SPP',
        summary: `Pelunasan (${metode}) SPP ${bill.bulanLabel} a.n. ${st?.nama}`,
      }
    );

    setProofBill(null);
    notify(`Pembayaran lunas (${noKuitansi}) dan tercatat di Buku Kas Umum.`, 'success');
    if (metode === 'Tunai') {
      openPrint({ type: 'kuitansi', tagihanId: bill.id });
    }
  };

  const rejectTransfer = (bill: TagihanSPP) => {
    const st = db.santri.find((s) => s.id === bill.santriId);
    updateDb(
      (prev) => ({
        ...prev,
        tagihan: prev.tagihan.map((t) =>
          t.id === bill.id ? { ...t, status: 'ditolak' } : t
        ),
      }),
      {
        action: 'update',
        entity: 'Verifikasi Transfer',
        summary: `Menolak bukti transfer SPP ${bill.bulanLabel} a.n. ${st?.nama}`,
      }
    );
    setProofBill(null);
    notify('Bukti transfer ditandai ditolak agar Wali dapat mengunggah ulang.', 'warning');
  };

  const findLinkedKasForBill = (bill: TagihanSPP, kasList: TransaksiKas[]) => {
    if (bill.kasTransaksiId) {
      return kasList.find((k) => k.id === bill.kasTransaksiId);
    }
    if (bill.noKuitansi) {
      return kasList.find((k) => k.kategori === 'SPP' && k.referensi === bill.noKuitansi);
    }
    return undefined;
  };

  const openAddBill = () => {
    const firstSantri = db.santri.find((s) => s.status === 'aktif') || db.santri[0];
    setEditingBill(null);
    setSyncKasChecked(true);
    setBillForm({
      santriId: firstSantri?.id || '',
      periode: genPeriode,
      bulanLabel: getPeriodeLabel(genPeriode),
      nominal: firstSantri?.nominalSpp || db.settings.nominalSppDefault,
      status: 'belum_bayar',
      tanggalBayar: todayISO(),
      metodeBayar: 'Tunai',
      noKuitansi: '',
      catatanPembayaran: '',
    });
    setBillModalOpen(true);
  };

  const openEditBill = (bill: TagihanSPP) => {
    setEditingBill(bill);
    setSyncKasChecked(true);
    setBillForm({
      santriId: bill.santriId,
      periode: bill.periode,
      bulanLabel: bill.bulanLabel,
      nominal: bill.nominal,
      status: bill.status,
      tanggalBayar: bill.tanggalBayar || todayISO(),
      metodeBayar: bill.metodeBayar || 'Tunai',
      noKuitansi: bill.noKuitansi || '',
      catatanPembayaran: bill.catatanPembayaran || '',
    });
    setBillModalOpen(true);
  };

  const handleSaveBill = (e: React.FormEvent) => {
    e.preventDefault();
    const nominalVal = Math.max(0, Number(billForm.nominal) || 0);
    if (!billForm.santriId || nominalVal <= 0 || !billForm.bulanLabel.trim()) return;

    const st = db.santri.find((s) => s.id === billForm.santriId);

    if (editingBill) {
      updateDb(
        (prev) => {
          const linkedKas = findLinkedKasForBill(editingBill, prev.kas);
          let nextKas = [...prev.kas];
          let nextKasId = editingBill.kasTransaksiId;
          let nextKuitansi = billForm.noKuitansi.trim() || editingBill.noKuitansi;
          let nextTanggalBayar = billForm.tanggalBayar || editingBill.tanggalBayar || todayISO();

          if (billForm.status === 'lunas') {
            if (!nextKuitansi) {
              const kwtCount = prev.tagihan.filter((t) => t.status === 'lunas').length;
              nextKuitansi = generateKuitansiNumber(kwtCount);
            }
            if (linkedKas) {
              nextKasId = linkedKas.id;
              if (syncKasChecked) {
                nextKas = nextKas.map((k) =>
                  k.id === linkedKas.id
                    ? {
                        ...k,
                        tanggal: nextTanggalBayar,
                        nominal: nominalVal,
                        keterangan: `SPP ${billForm.bulanLabel.trim()} — ${st?.nama || 'Santri'}`,
                        referensi: nextKuitansi,
                      }
                    : k
                );
              }
            } else if (syncKasChecked) {
              const newKasId = uid('kas');
              nextKasId = newKasId;
              nextKas.push({
                id: newKasId,
                tanggal: nextTanggalBayar,
                jenis: 'pemasukan',
                kategori: 'SPP',
                keterangan: `SPP ${billForm.bulanLabel.trim()} — ${st?.nama || 'Santri'}`,
                nominal: nominalVal,
                referensi: nextKuitansi,
                dicatatOleh: currentUser?.nama || 'Admin',
                status: 'terverifikasi',
                diverifikasiOleh: currentUser?.nama || 'Admin',
                tanggalVerifikasi: todayISO(),
              });
            }
          } else {
            // Reverted away from lunas
            if (linkedKas && syncKasChecked) {
              nextKas = nextKas.filter((k) => k.id !== linkedKas.id);
            }
            nextKasId = undefined;
            nextKuitansi = undefined;
            nextTanggalBayar = '';
          }

          return {
            ...prev,
            kas: nextKas,
            tagihan: prev.tagihan.map((t) =>
              t.id === editingBill.id
                ? {
                    ...t,
                    santriId: billForm.santriId,
                    periode: billForm.periode.trim() || t.periode,
                    bulanLabel: billForm.bulanLabel.trim(),
                    nominal: nominalVal,
                    status: billForm.status,
                    tanggalBayar: billForm.status === 'lunas' ? nextTanggalBayar : undefined,
                    metodeBayar: billForm.status === 'lunas' ? billForm.metodeBayar : undefined,
                    noKuitansi: billForm.status === 'lunas' ? nextKuitansi : undefined,
                    kasTransaksiId: billForm.status === 'lunas' ? nextKasId : undefined,
                    catatanPembayaran: billForm.catatanPembayaran.trim() || undefined,
                  }
                : t
            ),
          };
        },
        {
          action: 'update',
          entity: 'Tagihan SPP',
          summary: `Mengedit tagihan ${billForm.bulanLabel.trim()} a.n. ${st?.nama || 'Santri'} (${formatRupiah(nominalVal)})`,
        }
      );
      notify('Tagihan SPP berhasil diperbarui.');
    } else {
      const duplicate = db.tagihan.some(
        (t) => t.santriId === billForm.santriId && t.periode === billForm.periode.trim()
      );
      if (duplicate) {
        notify(
          `Tagihan ${billForm.bulanLabel.trim()} untuk ${st?.nama || 'santri ini'} sudah ada. Gunakan tombol Edit pada baris tersebut.`,
          'warning'
        );
        return;
      }

      const isLunas = billForm.status === 'lunas';
      const kwtCount = db.tagihan.filter((t) => t.status === 'lunas').length;
      const noKuitansi = isLunas ? billForm.noKuitansi.trim() || generateKuitansiNumber(kwtCount) : undefined;
      const kasId = isLunas && syncKasChecked ? uid('kas') : undefined;
      const tglBayar = isLunas ? billForm.tanggalBayar || todayISO() : undefined;

      updateDb(
        (prev) => ({
          ...prev,
          tagihan: [
            {
              id: uid('tgh'),
              santriId: billForm.santriId,
              periode: billForm.periode.trim() || currentPeriode(),
              bulanLabel: billForm.bulanLabel.trim(),
              nominal: nominalVal,
              status: billForm.status,
              tanggalGenerate: todayISO(),
              tanggalBayar: tglBayar,
              metodeBayar: isLunas ? billForm.metodeBayar : undefined,
              noKuitansi,
              kasTransaksiId: kasId,
              catatanPembayaran: billForm.catatanPembayaran.trim() || undefined,
            },
            ...prev.tagihan,
          ],
          kas: kasId
            ? [
                ...prev.kas,
                {
                  id: kasId,
                  tanggal: tglBayar!,
                  jenis: 'pemasukan',
                  kategori: 'SPP',
                  keterangan: `SPP ${billForm.bulanLabel.trim()} — ${st?.nama || 'Santri'}`,
                  nominal: nominalVal,
                  referensi: noKuitansi,
                  dicatatOleh: currentUser?.nama || 'Admin',
                  status: 'terverifikasi',
                  diverifikasiOleh: currentUser?.nama || 'Admin',
                  tanggalVerifikasi: todayISO(),
                },
              ]
            : prev.kas,
        }),
        {
          action: 'create',
          entity: 'Tagihan SPP',
          summary: `Menambah tagihan ${billForm.bulanLabel.trim()} a.n. ${st?.nama || 'Santri'} (${formatRupiah(nominalVal)})`,
        }
      );
      notify('Tagihan SPP baru berhasil ditambahkan.');
    }

    setBillModalOpen(false);
    setEditingBill(null);
  };

  const confirmRevertBill = () => {
    if (!revertingBill) return;
    const st = db.santri.find((s) => s.id === revertingBill.santriId);
    updateDb(
      (prev) => {
        const linkedKas = findLinkedKasForBill(revertingBill, prev.kas);
        return {
          ...prev,
          tagihan: prev.tagihan.map((t) =>
            t.id === revertingBill.id
              ? {
                  ...t,
                  status: 'belum_bayar',
                  tanggalBayar: undefined,
                  metodeBayar: undefined,
                  noKuitansi: undefined,
                  kasTransaksiId: undefined,
                }
              : t
          ),
          kas:
            syncKasChecked && linkedKas
              ? prev.kas.filter((k) => k.id !== linkedKas.id)
              : prev.kas,
        };
      },
      {
        action: 'update',
        entity: 'Tagihan SPP',
        summary: `Membatalkan pelunasan SPP ${revertingBill.bulanLabel} a.n. ${st?.nama || 'Santri'}`,
      }
    );
    setRevertingBill(null);
    notify(
      syncKasChecked
        ? 'Pelunasan dibatalkan & catatan kas terkait dihapus.'
        : 'Status tagihan dikembalikan ke Belum Bayar.',
      'info'
    );
  };

  const confirmDeleteBill = () => {
    if (!deletingBill) return;
    const st = db.santri.find((s) => s.id === deletingBill.santriId);
    updateDb(
      (prev) => {
        const linkedKas = findLinkedKasForBill(deletingBill, prev.kas);
        return {
          ...prev,
          tagihan: prev.tagihan.filter((t) => t.id !== deletingBill.id),
          kas:
            syncKasChecked && linkedKas
              ? prev.kas.filter((k) => k.id !== linkedKas.id)
              : prev.kas,
        };
      },
      {
        action: 'delete',
        entity: 'Tagihan SPP',
        summary: `Menghapus tagihan ${deletingBill.bulanLabel} a.n. ${st?.nama || 'Santri'} (${formatRupiah(deletingBill.nominal)})`,
      }
    );
    setDeletingBill(null);
    notify(
      syncKasChecked && deletingBill.status === 'lunas'
        ? 'Tagihan & catatan kas terkait berhasil dihapus.'
        : 'Tagihan SPP berhasil dihapus.',
      'info'
    );
  };

  const openAddKas = () => {
    setEditingKas(null);
    setKasForm({
      tanggal: todayISO(),
      jenis: 'pemasukan',
      kategori: 'Infaq',
      keterangan: '',
      donatur: '',
      nominal: 100000,
      status: 'sementara',
    });
    setKasOpen(true);
  };

  const openEditKas = (k: TransaksiKas) => {
    setEditingKas(k);
    setKasForm({
      tanggal: k.tanggal,
      jenis: k.jenis,
      kategori: k.kategori,
      keterangan: k.keterangan,
      donatur: k.donatur || '',
      nominal: k.nominal,
      status: k.status || 'terverifikasi',
    });
    setKasOpen(true);
  };

  const handleSaveKas = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kasForm.keterangan.trim() || kasForm.nominal <= 0) return;

    const isVerified = kasForm.status === 'terverifikasi';

    if (editingKas) {
      updateDb(
        (prev) => ({
          ...prev,
          kas: prev.kas.map((k) =>
            k.id === editingKas.id
              ? {
                  ...k,
                  tanggal: kasForm.tanggal,
                  jenis: kasForm.jenis,
                  kategori: kasForm.kategori,
                  keterangan: kasForm.keterangan.trim(),
                  donatur: kasForm.donatur.trim() || undefined,
                  nominal: Number(kasForm.nominal),
                  status: kasForm.status,
                  diverifikasiOleh: isVerified ? currentUser?.nama || 'Admin' : undefined,
                  tanggalVerifikasi: isVerified ? k.tanggalVerifikasi || todayISO() : undefined,
                }
              : k
          ),
        }),
        {
          action: 'update',
          entity: 'Buku Kas Umum',
          summary: `Memperbarui transaksi ${kasForm.kategori} (${kasForm.status}): ${formatRupiah(Number(kasForm.nominal))}`,
        }
      );
      notify('Transaksi kas berhasil diperbarui.');
    } else {
      updateDb(
        (prev) => ({
          ...prev,
          kas: [
            ...prev.kas,
            {
              id: uid('kas'),
              tanggal: kasForm.tanggal,
              jenis: kasForm.jenis,
              kategori: kasForm.kategori,
              keterangan: kasForm.keterangan.trim(),
              donatur: kasForm.donatur.trim() || undefined,
              nominal: Number(kasForm.nominal),
              referensi: `${kasForm.jenis === 'pemasukan' ? 'KM' : 'KK'}-${Date.now().toString().slice(-4)}`,
              dicatatOleh: currentUser?.nama || 'Admin',
              status: kasForm.status,
              diverifikasiOleh: isVerified ? currentUser?.nama || 'Admin' : undefined,
              tanggalVerifikasi: isVerified ? todayISO() : undefined,
            },
          ],
        }),
        {
          action: 'create',
          entity: 'Buku Kas Umum',
          summary: `${kasForm.jenis === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran'} ${kasForm.kategori} (${isVerified ? 'Terverifikasi' : 'Sementara'}): ${formatRupiah(Number(kasForm.nominal))}`,
        }
      );
      notify(
        isVerified
          ? 'Transaksi berhasil dicatat & terverifikasi di Buku Kas Umum.'
          : 'Disimpan sebagai Transaksi Sementara (menunggu verifikasi Admin).',
        isVerified ? 'success' : 'info'
      );
    }

    setKasOpen(false);
    setEditingKas(null);
  };

  const verifyKas = (k: TransaksiKas) => {
    updateDb(
      (prev) => ({
        ...prev,
        kas: prev.kas.map((x) =>
          x.id === k.id
            ? {
                ...x,
                status: 'terverifikasi',
                diverifikasiOleh: currentUser?.nama || 'Admin',
                tanggalVerifikasi: todayISO(),
              }
            : x
        ),
      }),
      {
        action: 'update',
        entity: 'Buku Kas Umum',
        summary: `Memverifikasi transaksi ${k.kategori}: ${formatRupiah(k.nominal)}`,
      }
    );
    notify('Transaksi berhasil diverifikasi dan masuk ke saldo resmi.');
  };

  const confirmDeleteKas = () => {
    if (!deletingKas) return;
    updateDb(
      (prev) => ({
        ...prev,
        kas: prev.kas.filter((x) => x.id !== deletingKas.id),
      }),
      {
        action: 'delete',
        entity: 'Buku Kas Umum',
        summary: `Menghapus transaksi ${deletingKas.kategori}: ${formatRupiah(deletingKas.nominal)}`,
      }
    );
    setDeletingKas(null);
    notify('Transaksi berhasil dihapus dari Buku Kas Umum.', 'info');
  };

  // Grouping arrears by santri for WhatsApp Reminder list
  const arrearsBySantri = db.santri
    .map((s) => {
      const bills = db.tagihan.filter(
        (t) => t.santriId === s.id && (t.status === 'belum_bayar' || t.status === 'ditolak')
      );
      const total = bills.reduce((acc, b) => acc + b.nominal, 0);
      const wali = db.wali.find((w) => w.id === s.waliId);
      return { santri: s, wali, bills, total };
    })
    .filter((row) => row.bills.length > 0)
    .sort((a, b) => b.total - a.total);

  const pendingTransfers = db.tagihan.filter((t) => t.status === 'menunggu_verifikasi');

  const tagihanFiltered = db.tagihan
    .filter((t) => (filterStatus === 'all' ? true : t.status === filterStatus))
    .sort((a, b) => b.periode.localeCompare(a.periode));

  // Buku Kas sorted chronologically with running balance (only verified affect saldo)
  const kasSorted = [...db.kas].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  let runningBalance = 0;
  const kasWithBalance = kasSorted.map((k) => {
    const isVerified = (k.status || 'terverifikasi') === 'terverifikasi';
    if (isVerified) {
      runningBalance += k.jenis === 'pemasukan' ? k.nominal : -k.nominal;
    }
    return { ...k, isVerified, saldoBerjalan: runningBalance };
  });

  const kasDisplayed = kasWithBalance.filter((k) => {
    if (kasStatusFilter === 'all') return true;
    return kasStatusFilter === 'terverifikasi' ? k.isVerified : !k.isVerified;
  });

  const totalMasuk = db.kas
    .filter((k) => (k.status || 'terverifikasi') === 'terverifikasi' && k.jenis === 'pemasukan')
    .reduce((acc, k) => acc + k.nominal, 0);
  const totalKeluar = db.kas
    .filter((k) => (k.status || 'terverifikasi') === 'terverifikasi' && k.jenis === 'pengeluaran')
    .reduce((acc, k) => acc + k.nominal, 0);
  const totalSementaraMasuk = db.kas
    .filter((k) => k.status === 'sementara' && k.jenis === 'pemasukan')
    .reduce((acc, k) => acc + k.nominal, 0);
  const jumlahSementara = db.kas.filter((k) => k.status === 'sementara').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#687B70]">SPP, Verifikasi Transfer, Tunggakan &amp; Kas Umum</p>
          <h2 className="text-xl sm:text-2xl font-bold text-[#14251B] tracking-tight mt-0.5">
            Keuangan Lembaga
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white border border-[#E6DFCD] rounded-full pl-3.5 pr-1 py-1 islamic-card-shadow">
            <input
              type="month"
              value={genPeriode}
              onChange={(e) => setGenPeriode(e.target.value)}
              className="text-xs font-mono text-[#14251B] bg-transparent focus:outline-none"
            />
            <button
              type="button"
              onClick={handleGenerateBulk}
              className="px-3.5 py-1.5 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Generate Tagihan
            </button>
          </div>
          <button
            type="button"
            onClick={openAddKas}
            className="px-4 py-2 rounded-full bg-white border border-[#E6DFCD] hover:border-brand text-xs font-semibold text-[#14251B] inline-flex items-center gap-1.5 whitespace-nowrap islamic-card-shadow cursor-pointer"
          >
            <Plus className="w-4 h-4 text-brand" />
            Catat Kas
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EFEAD8] rounded-full overflow-x-auto max-w-full">
        {(
          [
            { id: 'tagihan', label: `Semua Tagihan (${db.tagihan.length})` },
            { id: 'verifikasi', label: `Verifikasi (${pendingTransfers.length})` },
            { id: 'tunggakan', label: `Tunggakan & WA (${arrearsBySantri.length})` },
            { id: 'kas', label: 'Buku Kas Umum' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id
                ? 'bg-brand text-white shadow-xs'
                : 'text-[#485C50] hover:text-[#14251B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: SEMUA TAGIHAN */}
      {tab === 'tagihan' && (
        <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
          <div className="px-5 py-3.5 border-b border-[#F0EAD8] flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#6C7D76]">
              Klik <strong className="text-[#14201C]">Bayar Tunai</strong> untuk pelunasan langsung &amp; cetak kuitansi otomatis.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openAddBill}
                className="h-8 px-3 rounded-lg bg-[#FAF7EE] border border-[#DDD5BF] hover:border-brand text-xs font-medium text-[#14251B] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-brand" />
                Tambah Tagihan
              </button>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-[#D4DDD8] bg-white text-xs"
              >
                <option value="all">Semua Status</option>
                <option value="belum_bayar">Belum Bayar</option>
                <option value="menunggu_verifikasi">Menunggu Verifikasi</option>
                <option value="lunas">Lunas</option>
                <option value="ditolak">Ditolak</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F6F8F7] text-[#4B5B55] border-b border-[#E1E7E4]">
                <tr>
                  <th className="py-2.5 px-4 text-left font-medium">Santri</th>
                  <th className="py-2.5 px-4 text-left font-medium">Periode</th>
                  <th className="py-2.5 px-4 text-right font-medium">Nominal</th>
                  <th className="py-2.5 px-4 text-left font-medium">Status</th>
                  <th className="py-2.5 px-4 text-left font-medium">Metode / Kuitansi</th>
                  <th className="py-2.5 px-4 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {tagihanFiltered.map((t) => {
                  const st = db.santri.find((s) => s.id === t.santriId);
                  const statusColor =
                    t.status === 'lunas'
                      ? 'text-[#15803D]'
                      : t.status === 'menunggu_verifikasi'
                      ? 'text-[#B45309]'
                      : 'text-[#DC2626]';
                  return (
                    <tr key={t.id} className="hover:bg-[#F9FBFA]">
                      <td className="py-3 px-4 font-medium text-[#14201C] whitespace-nowrap">
                        {st?.nama || '-'}
                      </td>
                      <td className="py-3 px-4 text-[#4B5B55] whitespace-nowrap">{t.bulanLabel}</td>
                      <td className="py-3 px-4 text-right font-mono font-medium">
                        {formatRupiah(t.nominal)}
                      </td>
                      <td className={`py-3 px-4 font-medium whitespace-nowrap ${statusColor}`}>
                        {statusBillLabel(t.status)}
                      </td>
                      <td className="py-3 px-4 text-[#6C7D76] font-mono text-[11px] whitespace-nowrap">
                        {t.status === 'lunas'
                          ? `${t.metodeBayar || 'Tunai'} · ${t.noKuitansi || '-'}`
                          : '-'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {t.status === 'lunas' ? (
                            <button
                              type="button"
                              onClick={() => openPrint({ type: 'kuitansi', tagihanId: t.id })}
                              className="px-2.5 py-1.5 rounded-lg border border-[#D4DDD8] hover:border-brand text-xs font-medium text-[#14201C] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              Kuitansi
                            </button>
                          ) : t.status === 'menunggu_verifikasi' ? (
                            <button
                              type="button"
                              onClick={() => setProofBill(t)}
                              className="px-2.5 py-1.5 rounded-lg bg-brand-soft text-brand text-xs font-medium cursor-pointer"
                            >
                              Cek Bukti
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => markPaid(t, 'Tunai')}
                              className="px-2.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-medium cursor-pointer"
                            >
                              Bayar Tunai
                            </button>
                          )}

                          {t.status !== 'lunas' &&
                            (() => {
                              const wali = db.wali.find((w) => w.id === st?.waliId);
                              if (!wali?.telepon) return null;
                              const waUrl = buildWaReminderUrl({
                                telepon: wali.telepon,
                                namaWali: wali.nama || 'Wali Santri',
                                namaSantri: st?.nama || 'Santri',
                                rincianBulan: [`${t.bulanLabel} (${formatRupiah(t.nominal)})`],
                                totalTunggakan: t.nominal,
                                namaTpq: db.settings.namaTpq,
                                bankInfo: `${db.settings.bankNama} No. Rek ${db.settings.bankRekening} a.n. ${db.settings.bankAtasNama}`,
                              });
                              return (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Kirim pengingat WA"
                                  className="p-1.5 rounded-lg text-[#15803D] hover:bg-[#E7F4EC] transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                              );
                            })()}

                          {t.status === 'lunas' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSyncKasChecked(true);
                                setRevertingBill(t);
                              }}
                              title="Batalkan pelunasan"
                              className="p-1.5 rounded-lg text-[#6C7D76] hover:text-[#B45309] hover:bg-[#FEF3C7] cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => openEditBill(t)}
                            title="Edit tagihan"
                            className="p-1.5 rounded-lg text-[#6C7D76] hover:text-[#14201C] hover:bg-[#F1F5F3] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSyncKasChecked(true);
                              setDeletingBill(t);
                            }}
                            title="Hapus tagihan"
                            className="p-1.5 rounded-lg text-[#6C7D76] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: VERIFIKASI TRANSFER */}
      {tab === 'verifikasi' && (
        <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 islamic-card-shadow">
          {pendingTransfers.length === 0 ? (
            <EmptyState
              icon={<Check className="w-5 h-5" />}
              title="Semua transfer telah diverifikasi"
              description="Bukti transfer baru yang diunggah Wali Santri akan muncul di antrean ini."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pendingTransfers.map((t) => {
                const st = db.santri.find((s) => s.id === t.santriId);
                const wali = db.wali.find((w) => w.id === st?.waliId);
                return (
                  <div
                    key={t.id}
                    className="border border-[#E1E7E4] rounded-xl p-4 flex flex-col sm:flex-row gap-4"
                  >
                    <button
                      type="button"
                      onClick={() => setProofBill(t)}
                      className="w-full sm:w-28 h-36 rounded-lg overflow-hidden border border-[#E1E7E4] bg-[#F6F8F7] shrink-0"
                    >
                      {t.buktiTransferUrl ? (
                        <img
                          src={t.buktiTransferUrl}
                          alt="Bukti Transfer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[#6C7D76]">
                          Tanpa foto
                        </div>
                      )}
                    </button>
                    <div className="flex-1 flex flex-col justify-between min-w-0">
                      <div>
                        <p className="text-sm font-semibold text-[#14201C] truncate">
                          {st?.nama || 'Santri'}
                        </p>
                        <p className="text-xs text-[#6C7D76] mt-0.5">
                          Wali: {wali?.nama || '-'} · {t.bulanLabel}
                        </p>
                        <p className="text-lg font-bold font-mono text-brand mt-2">
                          {formatRupiah(t.nominal)}
                        </p>
                        {t.catatanPembayaran && (
                          <p className="text-xs text-[#4B5B55] mt-1">{t.catatanPembayaran}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => markPaid(t, 'Transfer')}
                          className="flex-1 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-medium inline-flex items-center justify-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Setujui Lunas
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectTransfer(t)}
                          className="px-3 py-2 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] text-xs font-medium inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          Tolak
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: TUNGGAKAN & WA */}
      {tab === 'tunggakan' && (
        <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
          {arrearsBySantri.length === 0 ? (
            <EmptyState
              icon={<Check className="w-5 h-5" />}
              title="Tidak ada tunggakan aktif"
              description="Seluruh tagihan SPP santri saat ini dalam kondisi lunas."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F6F8F7] text-[#4B5B55] border-b border-[#E1E7E4]">
                  <tr>
                    <th className="py-2.5 px-4 text-left font-medium">Santri</th>
                    <th className="py-2.5 px-4 text-left font-medium">Wali / No. WA</th>
                    <th className="py-2.5 px-4 text-left font-medium">Rincian Bulan Menunggak</th>
                    <th className="py-2.5 px-4 text-right font-medium">Total Tunggakan</th>
                    <th className="py-2.5 px-4 text-right font-medium">Pengingat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0]">
                  {arrearsBySantri.map(({ santri, wali, bills, total }) => {
                    const waUrl = buildWaReminderUrl({
                      telepon: wali?.telepon || '',
                      namaWali: wali?.nama || 'Wali Santri',
                      namaSantri: santri.nama,
                      rincianBulan: bills.map((b) => `${b.bulanLabel} (${formatRupiah(b.nominal)})`),
                      totalTunggakan: total,
                      namaTpq: db.settings.namaTpq,
                      bankInfo: `${db.settings.bankNama} No. Rek ${db.settings.bankRekening} a.n. ${db.settings.bankAtasNama}`,
                    });
                    return (
                      <tr key={santri.id} className="hover:bg-[#F9FBFA]">
                        <td className="py-3 px-4 font-medium text-[#14201C] whitespace-nowrap">
                          {santri.nama}
                        </td>
                        <td className="py-3 px-4 text-[#4B5B55] whitespace-nowrap">
                          {wali?.nama || '-'} ·{' '}
                          <span className="font-mono text-[#6C7D76]">{wali?.telepon || '-'}</span>
                        </td>
                        <td className="py-3 px-4 text-[#4B5B55]">
                          {bills.map((b) => b.bulanLabel).join(', ')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#DC2626] whitespace-nowrap">
                          {formatRupiah(total)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Kirim Pengingat WA
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: BUKU KAS UMUM */}
      {tab === 'kas' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Signature Emerald Saldo Saat Ini Card */}
            <div className="sm:col-span-2 lg:col-span-1 relative overflow-hidden islamic-hero-gradient border border-[#D4A72C]/50 rounded-3xl p-5 text-white islamic-card-shadow">
              <MosqueSilhouette
                color="#D4A72C"
                className="absolute right-0 bottom-0 w-40 h-16 opacity-[0.2] pointer-events-none"
              />
              <div className="relative z-10 flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#D4A72C]/25 border border-[#D4A72C]/50 text-[#FDE68A] flex items-center justify-center shrink-0">
                  <Wallet className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#E7F4EC]">Saldo Saat Ini</p>
                  <p className="text-xl font-bold font-mono text-white mt-0.5 tabular-nums truncate">
                    {formatRupiah(totalMasuk - totalKeluar)}
                  </p>
                </div>
              </div>
              <p className="relative z-10 text-[10.5px] text-[#FDE68A] mt-3">
                Akumulasi kas resmi terverifikasi
              </p>
            </div>

            <div className="bg-[#E7F4EC] border border-[#CBE6D4] rounded-3xl p-5 islamic-card-shadow flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-white text-[#15803D] flex items-center justify-center shrink-0 shadow-xs">
                <ArrowUp className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#2F5B3D]">Pemasukan Resmi</p>
                <p className="text-lg font-bold font-mono text-[#15803D] mt-0.5 tabular-nums truncate">
                  {formatRupiah(totalMasuk)}
                </p>
              </div>
            </div>

            <div className="bg-[#FDECEC] border border-[#F8D0D0] rounded-3xl p-5 islamic-card-shadow flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-white text-[#DC2626] flex items-center justify-center shrink-0 shadow-xs">
                <ArrowDown className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#8A2C2C]">Pengeluaran Resmi</p>
                <p className="text-lg font-bold font-mono text-[#DC2626] mt-0.5 tabular-nums truncate">
                  {formatRupiah(totalKeluar)}
                </p>
              </div>
            </div>

            <div className="bg-[#FDF4DC] border border-[#EFE0B4] rounded-3xl p-5 islamic-card-shadow">
              <p className="text-[11px] font-medium text-[#8A6712]">Uang Masuk Sementara</p>
              <p className="text-lg font-bold font-mono text-[#B45309] mt-0.5 tabular-nums">
                {formatRupiah(totalSementaraMasuk)}
              </p>
              <p className="text-[10.5px] text-[#8A6712]/80 mt-1">
                {jumlahSementara} transaksi menunggu verifikasi
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
            <div className="px-5 py-3.5 border-b border-[#F0EAD8] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={kasStatusFilter}
                  onChange={(e) => setKasStatusFilter(e.target.value as 'all' | KasStatus)}
                  className="h-9 px-3 rounded-full border border-[#DDD5BF] bg-[#FAF7EE] font-semibold text-[#14251B]"
                >
                  <option value="all">Semua Status ({kasWithBalance.length})</option>
                  <option value="terverifikasi">Terverifikasi</option>
                  <option value="sementara">Sementara ({jumlahSementara})</option>
                </select>
                <span className="text-[#94A39D]" aria-hidden="true">·</span>
                <input
                  type="date"
                  value={donStart}
                  onChange={(e) => setDonStart(e.target.value)}
                  className="h-9 px-3 rounded-full border border-[#DDD5BF] font-mono bg-white"
                />
                <span className="text-[#687B70]">s/d</span>
                <input
                  type="date"
                  value={donEnd}
                  onChange={(e) => setDonEnd(e.target.value)}
                  className="h-9 px-3 rounded-full border border-[#DDD5BF] font-mono bg-white"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openPrint({ type: 'laporan_donatur', startDate: donStart, endDate: donEnd })
                  }
                  className="px-3.5 py-2 rounded-full border border-[#DDD5BF] hover:border-brand text-xs font-semibold text-[#14251B] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-brand" />
                  Laporan Khusus Donatur
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openPrint({ type: 'laporan_keuangan', startDate: donStart, endDate: donEnd })
                  }
                  className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Buku Kas
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#FAF7EE] text-[#485C50] border-b border-[#E6DFCD]">
                  <tr>
                    <th className="py-3 px-4 text-left font-semibold">Tanggal</th>
                    <th className="py-3 px-4 text-left font-semibold">Kategori</th>
                    <th className="py-3 px-4 text-left font-semibold">Keterangan / Donatur</th>
                    <th className="py-3 px-4 text-left font-semibold">Status</th>
                    <th className="py-3 px-4 text-right font-semibold">Masuk</th>
                    <th className="py-3 px-4 text-right font-semibold">Keluar</th>
                    <th className="py-3 px-4 text-right font-semibold">Saldo Berjalan</th>
                    <th className="py-3 px-4 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EAD8]">
                  {kasDisplayed.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-[#687B70]">
                        Tidak ada transaksi pada filter status ini.
                      </td>
                    </tr>
                  ) : (
                    kasDisplayed.map((k) => (
                      <tr
                        key={k.id}
                        className={`hover:bg-[#FCF9F0] ${!k.isVerified ? 'bg-[#FDF4DC]/50' : ''}`}
                      >
                        <td className="py-3 px-4 font-mono text-[#687B70] whitespace-nowrap">
                          {formatTanggalIndo(k.tanggal)}
                        </td>
                        <td className="py-3 px-4 text-[#485C50] whitespace-nowrap">{k.kategori}</td>
                        <td className="py-3 px-4 text-[#14251B]">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                                k.jenis === 'pemasukan'
                                  ? 'bg-[#E7F4EC] text-[#15803D]'
                                  : 'bg-[#FDECEC] text-[#DC2626]'
                              }`}
                            >
                              {k.jenis === 'pemasukan' ? (
                                <ArrowUp className="w-3.5 h-3.5" />
                              ) : (
                                <ArrowDown className="w-3.5 h-3.5" />
                              )}
                            </span>
                            <div>
                              <span className="font-medium">{k.keterangan}</span>
                              {k.donatur && (
                                <span className="text-[#687B70]"> · Donatur: {k.donatur}</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              k.isVerified ? 'text-[#15803D]' : 'text-[#B45309]'
                            }`}
                          >
                            {k.isVerified ? 'Terverifikasi' : 'Sementara'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[#15803D] whitespace-nowrap">
                          {k.jenis === 'pemasukan' ? formatRupiah(k.nominal) : '-'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-[#DC2626] whitespace-nowrap">
                          {k.jenis === 'pengeluaran' ? formatRupiah(k.nominal) : '-'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#14201C] whitespace-nowrap">
                          {k.isVerified ? formatRupiah(k.saldoBerjalan) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {!k.isVerified && (
                              <button
                                type="button"
                                onClick={() => verifyKas(k)}
                                title="Verifikasi transaksi"
                                className="px-2 py-1 rounded-lg bg-brand-soft text-brand hover:opacity-90 text-[11px] font-medium inline-flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Verifikasi
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditKas(k)}
                              title="Edit transaksi"
                              className="p-1.5 rounded-lg text-[#6C7D76] hover:text-[#14201C] hover:bg-[#F1F5F3]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingKas(k)}
                              title="Hapus transaksi"
                              className="p-1.5 rounded-lg text-[#6C7D76] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Preview Bukti Transfer */}
      <Modal
        open={Boolean(proofBill)}
        onClose={() => setProofBill(null)}
        title="Verifikasi Bukti Transfer"
        subtitle={
          proofBill
            ? `${db.santri.find((s) => s.id === proofBill.santriId)?.nama || ''} · ${proofBill.bulanLabel}`
            : ''
        }
      >
        {proofBill && (
          <div className="space-y-4 text-xs">
            {proofBill.buktiTransferUrl && (
              <div className="rounded-xl overflow-hidden border border-[#E1E7E4] bg-[#F6F8F7] max-h-80 flex items-center justify-center">
                <img
                  src={proofBill.buktiTransferUrl}
                  alt="Bukti transfer wali santri"
                  className="max-h-80 object-contain"
                />
              </div>
            )}
            <div className="flex items-center justify-between py-2 border-y border-[#E1E7E4]">
              <span className="text-[#6C7D76]">Nominal Tagihan</span>
              <span className="font-mono font-bold text-base text-brand">
                {formatRupiah(proofBill.nominal)}
              </span>
            </div>
            {proofBill.catatanPembayaran && (
              <p className="text-[#4B5B55]">Catatan: {proofBill.catatanPembayaran}</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => rejectTransfer(proofBill)}
                className="px-4 py-2 rounded-lg border border-[#FECACA] text-[#DC2626] font-medium"
              >
                Tolak Bukti
              </button>
              <button
                type="button"
                onClick={() => markPaid(proofBill, 'Transfer')}
                className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium"
              >
                Setujui &amp; Tandai Lunas
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Tambah / Edit Transaksi Kas */}
      <Modal
        open={kasOpen}
        onClose={() => {
          setKasOpen(false);
          setEditingKas(null);
        }}
        title={editingKas ? 'Edit Transaksi Buku Kas' : 'Catat Transaksi Buku Kas Umum'}
        subtitle="Pilih status Sementara bila transaksi perlu diverifikasi Admin sebelum masuk saldo resmi"
      >
        <form onSubmit={handleSaveKas} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Tanggal</label>
              <input
                type="date"
                value={kasForm.tanggal}
                onChange={(e) => setKasForm({ ...kasForm, tanggal: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Jenis Transaksi</label>
              <select
                value={kasForm.jenis}
                onChange={(e) => {
                  const j = e.target.value as KasJenis;
                  setKasForm({
                    ...kasForm,
                    jenis: j,
                    kategori: j === 'pemasukan' ? 'Infaq' : 'Operasional',
                  });
                }}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white"
              >
                <option value="pemasukan">Pemasukan</option>
                <option value="pengeluaran">Pengeluaran</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Kategori</label>
              <select
                value={kasForm.kategori}
                onChange={(e) => setKasForm({ ...kasForm, kategori: e.target.value as KasKategori })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white"
              >
                {kasForm.jenis === 'pemasukan' ? (
                  <>
                    <option value="SPP">SPP</option>
                    <option value="Infaq">Infaq</option>
                    <option value="Donasi">Donasi</option>
                    <option value="Pendaftaran">Pendaftaran</option>
                    <option value="Lainnya">Lainnya</option>
                  </>
                ) : (
                  <>
                    <option value="Operasional">Operasional</option>
                    <option value="Honor Ustadz">Honor Ustadz</option>
                    <option value="Sarana Prasarana">Sarana Prasarana</option>
                    <option value="Lainnya">Lainnya</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Nominal (Rp)</label>
              <input
                type="number"
                min={1}
                value={kasForm.nominal}
                onChange={(e) => setKasForm({ ...kasForm, nominal: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                required
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[#4B5B55] font-medium">Keterangan / Uraian</label>
              <AiNarrativeButton
                kind="kas_keterangan"
                context={{
                  namaTpq: db.settings.namaTpq,
                  jenis: kasForm.jenis === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
                  kategori: kasForm.kategori,
                  nominal: formatRupiah(kasForm.nominal),
                  tanggal: formatTanggalIndo(kasForm.tanggal),
                  donatur: kasForm.donatur || undefined,
                }}
                hint={kasForm.keterangan}
                label="Uraian AI"
                onGenerated={(text) => setKasForm({ ...kasForm, keterangan: text })}
                onSuccess={() => notify('Uraian transaksi kas disusun dengan AI.')}
                onError={(msg) => notify(msg, 'error')}
              />
            </div>
            <input
              value={kasForm.keterangan}
              onChange={(e) => setKasForm({ ...kasForm, keterangan: e.target.value })}
              placeholder="Contoh: Donasi pengadaan kipas angin ruang belajar"
              className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8]"
              required
            />
          </div>

          {kasForm.jenis === 'pemasukan' && (
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Nama Donatur (Opsional)</label>
              <input
                value={kasForm.donatur}
                onChange={(e) => setKasForm({ ...kasForm, donatur: e.target.value })}
                placeholder="Contoh: Hamba Allah / H. Rahmat"
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8]"
              />
            </div>
          )}

          {/* Status Verifikasi Admin */}
          <div className="p-3 rounded-xl bg-[#F6F8F7] border border-[#E1E7E4] space-y-2">
            <p className="font-medium text-[#14201C]">Status Transaksi</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setKasForm({ ...kasForm, status: 'sementara' })}
                className={`p-2.5 rounded-lg border text-left ${
                  kasForm.status === 'sementara'
                    ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E] font-semibold'
                    : 'bg-white border-[#D4DDD8] text-[#4B5B55]'
                }`}
              >
                Transaksi Sementara
                <span className="block text-[10.5px] font-normal opacity-80 mt-0.5">
                  Menunggu verifikasi Admin
                </span>
              </button>
              <button
                type="button"
                onClick={() => setKasForm({ ...kasForm, status: 'terverifikasi' })}
                className={`p-2.5 rounded-lg border text-left ${
                  kasForm.status === 'terverifikasi'
                    ? 'bg-brand-soft border-brand text-brand font-semibold'
                    : 'bg-white border-[#D4DDD8] text-[#4B5B55]'
                }`}
              >
                Langsung Terverifikasi
                <span className="block text-[10.5px] font-normal opacity-80 mt-0.5">
                  Langsung masuk saldo resmi
                </span>
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E1E7E4]">
            <button
              type="button"
              onClick={() => {
                setKasOpen(false);
                setEditingKas(null);
              }}
              className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium"
            >
              {editingKas ? 'Simpan Perubahan' : 'Simpan Transaksi'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Konfirmasi Hapus Transaksi Kas */}
      <Modal
        open={Boolean(deletingKas)}
        onClose={() => setDeletingKas(null)}
        title="Hapus Transaksi Kas?"
        maxWidth="max-w-sm"
      >
        {deletingKas && (
          <div className="space-y-4 text-xs">
            <p className="text-[#4B5B55] leading-relaxed">
              Anda akan menghapus transaksi{' '}
              <strong className="text-[#14201C]">{deletingKas.keterangan}</strong> senilai{' '}
              <strong className="font-mono text-[#DC2626]">
                {formatRupiah(deletingKas.nominal)}
              </strong>
              . Tindakan ini akan menghitung ulang saldo berjalan otomatis.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingKas(null)}
                className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDeleteKas}
                className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-medium"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Tambah / Edit Tagihan SPP */}
      <Modal
        open={billModalOpen}
        onClose={() => {
          setBillModalOpen(false);
          setEditingBill(null);
        }}
        title={editingBill ? 'Edit Tagihan SPP' : 'Tambah Tagihan SPP'}
        subtitle="Perubahan nominal atau status Lunas dapat disinkronkan otomatis dengan Buku Kas Umum"
      >
        <form onSubmit={handleSaveBill} className="space-y-3.5 text-xs">
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Santri</label>
            <select
              value={billForm.santriId}
              disabled={Boolean(editingBill)}
              onChange={(e) => {
                const s = db.santri.find((x) => x.id === e.target.value);
                setBillForm({
                  ...billForm,
                  santriId: e.target.value,
                  nominal: s?.nominalSpp || billForm.nominal,
                });
              }}
              className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white disabled:bg-[#F6F8F7]"
              required
            >
              <option value="">-- Pilih Santri --</option>
              {db.santri.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama} ({s.nis})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Kode Periode</label>
              <input
                type="month"
                value={/^\d{4}-\d{2}$/.test(billForm.periode) ? billForm.periode : ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setBillForm({
                    ...billForm,
                    periode: val,
                    bulanLabel: val ? getPeriodeLabel(val) : billForm.bulanLabel,
                  });
                }}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
              />
            </div>
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Label Tagihan</label>
              <input
                type="text"
                value={billForm.bulanLabel}
                onChange={(e) => setBillForm({ ...billForm, bulanLabel: e.target.value })}
                placeholder="Mis: Desember 2026"
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8]"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Nominal (Rp)</label>
              <input
                type="number"
                min={1000}
                step={500}
                value={billForm.nominal}
                onChange={(e) => setBillForm({ ...billForm, nominal: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Status Tagihan</label>
              <select
                value={billForm.status}
                onChange={(e) => setBillForm({ ...billForm, status: e.target.value as BillStatus })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white"
              >
                <option value="belum_bayar">Belum Bayar</option>
                <option value="menunggu_verifikasi">Menunggu Verifikasi</option>
                <option value="lunas">Lunas</option>
                <option value="ditolak">Ditolak</option>
              </select>
            </div>
          </div>

          {billForm.status === 'lunas' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-[#F6F8F7] border border-[#E1E7E4]">
              <div>
                <label className="block text-[#4B5B55] font-medium mb-1">Tanggal Bayar</label>
                <input
                  type="date"
                  value={billForm.tanggalBayar}
                  onChange={(e) => setBillForm({ ...billForm, tanggalBayar: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#D4DDD8] font-mono bg-white"
                />
              </div>
              <div>
                <label className="block text-[#4B5B55] font-medium mb-1">Metode</label>
                <select
                  value={billForm.metodeBayar}
                  onChange={(e) =>
                    setBillForm({ ...billForm, metodeBayar: e.target.value as 'Tunai' | 'Transfer' })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-[#D4DDD8] bg-white"
                >
                  <option value="Tunai">Tunai</option>
                  <option value="Transfer">Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-[#4B5B55] font-medium mb-1">No. Kuitansi</label>
                <input
                  type="text"
                  value={billForm.noKuitansi}
                  onChange={(e) => setBillForm({ ...billForm, noKuitansi: e.target.value })}
                  placeholder="Otomatis jika kosong"
                  className="w-full h-9 px-2.5 rounded-lg border border-[#D4DDD8] font-mono bg-white"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Catatan (Opsional)</label>
            <input
              type="text"
              value={billForm.catatanPembayaran}
              onChange={(e) => setBillForm({ ...billForm, catatanPembayaran: e.target.value })}
              placeholder="Contoh: Keringanan infaq atau catatan pembayaran"
              className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8]"
            />
          </div>

          <label className="flex items-start gap-2 p-2.5 rounded-lg bg-[#FAF7EE] border border-[#E6DFCD] cursor-pointer">
            <input
              type="checkbox"
              checked={syncKasChecked}
              onChange={(e) => setSyncKasChecked(e.target.checked)}
              className="mt-0.5 rounded border-[#D4DDD8]"
            />
            <span className="text-[11px] text-[#485C50] leading-relaxed">
              Sinkronkan otomatis dengan <strong>Buku Kas Umum</strong> (tambah, perbarui, atau hapus transaksi SPP terkait agar saldo selalu akurat).
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E1E7E4]">
            <button
              type="button"
              onClick={() => {
                setBillModalOpen(false);
                setEditingBill(null);
              }}
              className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium cursor-pointer"
            >
              {editingBill ? 'Simpan Perubahan' : 'Tambah Tagihan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Konfirmasi Batalkan Pelunasan */}
      <Modal
        open={Boolean(revertingBill)}
        onClose={() => setRevertingBill(null)}
        title="Batalkan Pelunasan SPP?"
        maxWidth="max-w-sm"
      >
        {revertingBill && (
          <div className="space-y-4 text-xs">
            <p className="text-[#4B5B55] leading-relaxed">
              Status tagihan{' '}
              <strong className="text-[#14201C]">{revertingBill.bulanLabel}</strong> a.n.{' '}
              <strong className="text-[#14201C]">
                {db.santri.find((s) => s.id === revertingBill.santriId)?.nama || 'Santri'}
              </strong>{' '}
              ({formatRupiah(revertingBill.nominal)}) akan dikembalikan menjadi{' '}
              <strong className="text-[#B45309]">Belum Bayar</strong>.
            </p>
            {Boolean(findLinkedKasForBill(revertingBill, db.kas)) && (
              <label className="flex items-start gap-2 p-2.5 rounded-lg bg-[#FEF3C7]/60 border border-[#F59E0B]/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncKasChecked}
                  onChange={(e) => setSyncKasChecked(e.target.checked)}
                  className="mt-0.5 rounded border-[#D4DDD8]"
                />
                <span className="text-[11px] text-[#92400E]">
                  Hapus juga transaksi pemasukan SPP terkait di Buku Kas Umum.
                </span>
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevertingBill(null)}
                className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmRevertBill}
                className="px-4 py-2 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white font-medium cursor-pointer"
              >
                Ya, Batalkan Lunas
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Hapus Tagihan SPP */}
      <Modal
        open={Boolean(deletingBill)}
        onClose={() => setDeletingBill(null)}
        title="Hapus Tagihan SPP?"
        maxWidth="max-w-sm"
      >
        {deletingBill && (
          <div className="space-y-4 text-xs">
            <p className="text-[#4B5B55] leading-relaxed">
              Anda akan menghapus tagihan{' '}
              <strong className="text-[#14201C]">{deletingBill.bulanLabel}</strong> a.n.{' '}
              <strong className="text-[#14201C]">
                {db.santri.find((s) => s.id === deletingBill.santriId)?.nama || 'Santri'}
              </strong>{' '}
              senilai{' '}
              <strong className="font-mono text-[#DC2626]">
                {formatRupiah(deletingBill.nominal)}
              </strong>
              .
            </p>
            {deletingBill.status === 'lunas' && Boolean(findLinkedKasForBill(deletingBill, db.kas)) && (
              <label className="flex items-start gap-2 p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncKasChecked}
                  onChange={(e) => setSyncKasChecked(e.target.checked)}
                  className="mt-0.5 rounded border-[#D4DDD8]"
                />
                <span className="text-[11px] text-[#991B1B]">
                  Hapus juga catatan pemasukan SPP terkait di Buku Kas Umum agar saldo akurat.
                </span>
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingBill(null)}
                className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDeleteBill}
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
