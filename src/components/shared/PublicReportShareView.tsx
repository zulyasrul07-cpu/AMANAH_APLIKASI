import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Copy,
  FileText,
  Globe,
  HeartHandshake,
  Printer,
  Share2,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { PublicReportKind } from '../../lib/types';
import {
  currentPeriode,
  formatRupiah,
  formatTanggalIndo,
  getPeriodeLabel,
  shiftPeriode,
  todayISO,
} from '../../lib/utils';
import { GoldWaveFooter, MosqueSilhouette } from './IslamicDecor';
import { BrandLogo } from './UiPrimitives';

export const PublicReportShareView: React.FC = () => {
  const { db, publicReport, openPublicReport, closePublicReport, notify } = useApp();

  if (!db || !publicReport) return null;

  const s = db.settings;
  const curPer = publicReport.periode || currentPeriode();
  const kelasId = publicReport.kelasId || 'all';
  const startDate = publicReport.startDate || `${shiftPeriode(currentPeriode(), -1)}-01`;
  const endDate = publicReport.endDate || todayISO();

  const buildShareUrl = (jenis: PublicReportKind) => {
    const sp = new URLSearchParams();
    sp.set('laporan', jenis);
    if (jenis === 'laporan_absensi' || jenis === 'laporan_hafalan') {
      sp.set('periode', curPer);
      if (kelasId !== 'all') sp.set('kelas', kelasId);
    }
    if (jenis === 'laporan_keuangan' || jenis === 'laporan_donatur') {
      sp.set('dari', startDate);
      sp.set('sampai', endDate);
    }
    return `${window.location.origin}${window.location.pathname}?${sp.toString()}`;
  };

  const copyCurrentLink = () => {
    const url = buildShareUrl(publicReport.jenis);
    navigator.clipboard?.writeText(url).catch(() => {});
    notify('Tautan laporan publik berhasil disalin!');
  };

  const waShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `Assalamu'alaikum warahmatullahi wabarakatuh.\n\nBerikut tautan resmi laporan ${s.namaTpq}:\n${buildShareUrl(publicReport.jenis)}\n\nJazakumullah khairan katsiran.`
  )}`;

  // Verified kas data
  const kasFiltered = db.kas
    .filter((k) => (k.status || 'terverifikasi') === 'terverifikasi')
    .filter((k) => k.tanggal >= startDate && k.tanggal <= endDate)
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  let saldo = 0;
  const kasRows = kasFiltered.map((k) => {
    saldo += k.jenis === 'pemasukan' ? k.nominal : -k.nominal;
    return { ...k, saldo };
  });
  const totalMasuk = kasFiltered
    .filter((k) => k.jenis === 'pemasukan')
    .reduce((acc, k) => acc + k.nominal, 0);
  const totalKeluar = kasFiltered
    .filter((k) => k.jenis === 'pengeluaran')
    .reduce((acc, k) => acc + k.nominal, 0);

  const donaturRows = kasFiltered.filter(
    (k) => k.jenis === 'pemasukan' && (k.kategori === 'Donasi' || k.kategori === 'Infaq' || Boolean(k.donatur))
  );
  const totalDonatur = donaturRows.reduce((acc, k) => acc + k.nominal, 0);

  const absRows = db.santri
    .filter((st) => (kelasId === 'all' ? true : st.kelasId === kelasId))
    .map((st) => {
      const logs = db.absensiSantri.filter(
        (a) => a.santriId === st.id && a.tanggal.startsWith(curPer)
      );
      const h = logs.filter((l) => l.status === 'H').length;
      const i = logs.filter((l) => l.status === 'I').length;
      const sk = logs.filter((l) => l.status === 'S').length;
      const a = logs.filter((l) => l.status === 'A').length;
      const pct = logs.length > 0 ? Math.round((h / logs.length) * 100) : 0;
      return {
        santri: st,
        kelas: db.kelas.find((k) => k.id === st.kelasId)?.nama || '-',
        h,
        i,
        sk,
        a,
        pct,
      };
    });

  const hafalanRows = db.setoran
    .filter((l) => l.tanggal.startsWith(curPer))
    .filter((l) =>
      kelasId === 'all' ? true : db.santri.find((st) => st.id === l.santriId)?.kelasId === kelasId
    )
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const kalenderRows = [...(db.kalenderPendidikan || [])].sort((a, b) =>
    a.tanggal.localeCompare(b.tanggal)
  );

  const navItems: { id: PublicReportKind; label: string; icon: React.ElementType; desc: string }[] = [
    { id: 'hub', label: 'Portal Utama', icon: Globe, desc: 'Ringkasan seluruh laporan publik' },
    { id: 'laporan_keuangan', label: 'Keuangan', icon: Wallet, desc: 'Arus kas masuk, keluar & saldo' },
    { id: 'laporan_donatur', label: 'Donatur & Infaq', icon: HeartHandshake, desc: 'Transparansi dana donatur' },
    { id: 'laporan_absensi', label: 'Absensi', icon: Users, desc: 'Rekap kehadiran santri bulanan' },
    { id: 'laporan_hafalan', label: 'Hafalan', icon: BookOpen, desc: 'Perkembangan setoran & tilawah' },
    { id: 'kalender', label: 'Kalender', icon: CalendarDays, desc: 'Jadwal KBM, ujian & libur' },
  ];

  return (
    <div className="min-h-screen bg-[#F8F5EB] text-[#14251B] pb-12">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-15 bg-brand text-white px-4 lg:px-8 flex items-center justify-between gap-3 shadow-sm no-print">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="bg-white rounded-xl p-1 shrink-0">
            <BrandLogo src={s.logoDataUrl} alt={s.namaTpq} size="sm" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold truncate leading-tight">Laporan Publik · {s.namaTpq}</p>
            <p className="text-[11px] text-[#D7ECDF] truncate leading-tight">
              Tautan Resmi untuk Medsos &amp; Website TPQ
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={copyCurrentLink}
            className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Salin Link</span>
          </button>
          <a
            href={waShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-full bg-[#D4A72C] hover:bg-[#B5891B] text-[#14251B] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Bagikan</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="hidden sm:inline-flex px-3 py-1.5 rounded-full bg-white text-brand text-xs font-semibold items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak PDF
          </button>
          <button
            type="button"
            onClick={closePublicReport}
            className="px-3 py-1.5 rounded-full border border-white/30 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Masuk Aplikasi
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 lg:px-6 pt-6 space-y-5">
        {/* Institutional Letterhead Card */}
        <div className="relative overflow-hidden bg-white border border-[#E6DFCD] rounded-3xl pt-6 pb-0 islamic-card-shadow">
          <MosqueSilhouette
            color="#0A5828"
            className="absolute right-0 bottom-8 w-56 h-20 opacity-[0.08] pointer-events-none"
          />
          <div className="relative z-10 px-6 pb-5 flex flex-col sm:flex-row sm:items-center gap-4 border-b-2 border-[#0A5828]">
            <img
              src={s.logoDataUrl}
              alt={s.namaTpq}
              className="w-16 h-16 rounded-2xl border border-[#D4A72C]/60 bg-[#FAF7EE] p-1 object-contain shrink-0"
            />
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-2xl font-bold text-[#0A5828] tracking-tight">
                {s.namaTpq}
              </h1>
              <p className="text-xs text-[#485C50] mt-0.5">
                {s.alamat}, {s.kota} · Telp: {s.telepon} · Email: {s.email}
              </p>
              <p className="text-[11px] font-mono text-[#687B70] mt-0.5">
                {s.nomorStatistik} · Tahun Ajaran {s.tahunAjaran} ({s.semesterAktif})
              </p>
            </div>
          </div>

          {/* Public Navigation Pills */}
          <div className="px-4 sm:px-6 py-3 flex items-center gap-1.5 overflow-x-auto no-print">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = publicReport.jenis === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    openPublicReport({
                      jenis: item.id,
                      periode: curPer,
                      kelasId,
                      startDate,
                      endDate,
                    })
                  }
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-brand text-white' : 'bg-[#FAF7EE] text-[#485C50] hover:bg-[#EFEAD8]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
          <GoldWaveFooter className="w-full h-8 block" />
        </div>

        {/* HUB VIEW */}
        {publicReport.jenis === 'hub' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 islamic-card-shadow">
                <p className="text-xs text-[#687B70]">Total Santri Aktif</p>
                <p className="text-2xl font-bold font-mono text-[#0A5828] mt-1">
                  {db.santri.filter((st) => st.status === 'aktif').length}
                </p>
              </div>
              <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 islamic-card-shadow">
                <p className="text-xs text-[#687B70]">Saldo Resmi Kas ({formatTanggalIndo(endDate)})</p>
                <p className="text-2xl font-bold font-mono text-[#0A5828] mt-1">
                  {formatRupiah(totalMasuk - totalKeluar)}
                </p>
              </div>
              <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 islamic-card-shadow">
                <p className="text-xs text-[#687B70]">Total Infaq &amp; Donasi</p>
                <p className="text-2xl font-bold font-mono text-[#B5891B] mt-1">
                  {formatRupiah(totalDonatur)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {navItems
                .filter((i) => i.id !== 'hub')
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        openPublicReport({
                          jenis: item.id,
                          periode: curPer,
                          kelasId,
                          startDate,
                          endDate,
                        })
                      }
                      className="bg-white border border-[#E6DFCD] hover:border-brand rounded-3xl p-5 text-left islamic-card-shadow transition-colors cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-[#E7F4EC] text-[#0A5828] flex items-center justify-center mb-3">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h2 className="text-sm font-bold text-[#14251B]">{item.label}</h2>
                      <p className="text-xs text-[#687B70] mt-1">{item.desc}</p>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {/* LAPORAN KEUANGAN */}
        {publicReport.jenis === 'laporan_keuangan' && (
          <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
            <div className="p-5 border-b border-[#F0EAD8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#14251B]">Laporan Keuangan (Buku Kas Umum)</h2>
                <p className="text-xs text-[#687B70]">
                  Periode {formatTanggalIndo(startDate)} s/d {formatTanggalIndo(endDate)}
                </p>
              </div>
              <div className="flex flex-wrap gap-3 text-xs font-mono">
                <span className="text-[#15803D] font-bold">Masuk: {formatRupiah(totalMasuk)}</span>
                <span className="text-[#DC2626] font-bold">Keluar: {formatRupiah(totalKeluar)}</span>
                <span className="text-[#0A5828] font-bold">Saldo: {formatRupiah(totalMasuk - totalKeluar)}</span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#FAF7EE] text-[#485C50] border-b border-[#E6DFCD]">
                  <tr>
                    <th className="py-3 px-4 text-left font-semibold">Tanggal</th>
                    <th className="py-3 px-4 text-left font-semibold">Kategori</th>
                    <th className="py-3 px-4 text-left font-semibold">Keterangan</th>
                    <th className="py-3 px-4 text-right font-semibold">Masuk</th>
                    <th className="py-3 px-4 text-right font-semibold">Keluar</th>
                    <th className="py-3 px-4 text-right font-semibold">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EAD8]">
                  {kasRows.map((k) => (
                    <tr key={k.id}>
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap">{formatTanggalIndo(k.tanggal)}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap">{k.kategori}</td>
                      <td className="py-2.5 px-4">{k.keterangan}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#15803D] whitespace-nowrap">
                        {k.jenis === 'pemasukan' ? formatRupiah(k.nominal) : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#DC2626] whitespace-nowrap">
                        {k.jenis === 'pengeluaran' ? formatRupiah(k.nominal) : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold whitespace-nowrap">
                        {formatRupiah(k.saldo)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* LAPORAN DONATUR */}
        {publicReport.jenis === 'laporan_donatur' && (
          <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
            <div className="p-5 border-b border-[#F0EAD8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#14251B]">Laporan Khusus Donatur &amp; Infaq</h2>
                <p className="text-xs text-[#687B70]">
                  Periode {formatTanggalIndo(startDate)} s/d {formatTanggalIndo(endDate)}
                </p>
              </div>
              <p className="text-sm font-mono font-bold text-[#0A5828]">
                Total Terhimpun: {formatRupiah(totalDonatur)}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#FAF7EE] text-[#485C50] border-b border-[#E6DFCD]">
                  <tr>
                    <th className="py-3 px-4 text-left font-semibold">Tanggal</th>
                    <th className="py-3 px-4 text-left font-semibold">Nama Donatur</th>
                    <th className="py-3 px-4 text-left font-semibold">Kategori</th>
                    <th className="py-3 px-4 text-left font-semibold">Peruntukan / Uraian</th>
                    <th className="py-3 px-4 text-right font-semibold">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EAD8]">
                  {donaturRows.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap">{formatTanggalIndo(d.tanggal)}</td>
                      <td className="py-2.5 px-4 font-semibold">{d.donatur || 'Hamba Allah'}</td>
                      <td className="py-2.5 px-4">{d.kategori}</td>
                      <td className="py-2.5 px-4">{d.keterangan}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-[#15803D] whitespace-nowrap">
                        {formatRupiah(d.nominal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* LAPORAN ABSENSI */}
        {publicReport.jenis === 'laporan_absensi' && (
          <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
            <div className="p-5 border-b border-[#F0EAD8]">
              <h2 className="text-base font-bold text-[#14251B]">Rekap Absensi Santri Bulanan</h2>
              <p className="text-xs text-[#687B70]">Periode {getPeriodeLabel(curPer)}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#FAF7EE] text-[#485C50] border-b border-[#E6DFCD]">
                  <tr>
                    <th className="py-3 px-4 text-left font-semibold">NIS</th>
                    <th className="py-3 px-4 text-left font-semibold">Nama Santri</th>
                    <th className="py-3 px-4 text-left font-semibold">Kelas</th>
                    <th className="py-3 px-4 text-center font-semibold">H</th>
                    <th className="py-3 px-4 text-center font-semibold">I</th>
                    <th className="py-3 px-4 text-center font-semibold">S</th>
                    <th className="py-3 px-4 text-center font-semibold">A</th>
                    <th className="py-3 px-4 text-right font-semibold">Kehadiran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EAD8]">
                  {absRows.map((r) => (
                    <tr key={r.santri.id}>
                      <td className="py-2.5 px-4 font-mono text-[#687B70] whitespace-nowrap">{r.santri.nis}</td>
                      <td className="py-2.5 px-4 font-semibold whitespace-nowrap">{r.santri.nama}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap">{r.kelas}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-[#15803D] font-bold">{r.h}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-[#B45309]">{r.i}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-[#1D4ED8]">{r.sk}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-[#DC2626]">{r.a}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-[#0A5828]">{r.pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* LAPORAN HAFALAN */}
        {publicReport.jenis === 'laporan_hafalan' && (
          <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
            <div className="p-5 border-b border-[#F0EAD8]">
              <h2 className="text-base font-bold text-[#14251B]">Laporan Perkembangan Hafalan &amp; Tilawah</h2>
              <p className="text-xs text-[#687B70]">Periode {getPeriodeLabel(curPer)}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#FAF7EE] text-[#485C50] border-b border-[#E6DFCD]">
                  <tr>
                    <th className="py-3 px-4 text-left font-semibold">Tanggal</th>
                    <th className="py-3 px-4 text-left font-semibold">Santri</th>
                    <th className="py-3 px-4 text-left font-semibold">Kategori</th>
                    <th className="py-3 px-4 text-left font-semibold">Surat / Jilid &amp; Ayat</th>
                    <th className="py-3 px-4 text-right font-semibold">Rata-rata</th>
                    <th className="py-3 px-4 text-left font-semibold">Predikat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EAD8]">
                  {hafalanRows.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap">{formatTanggalIndo(l.tanggal)}</td>
                      <td className="py-2.5 px-4 font-semibold whitespace-nowrap">
                        {db.santri.find((st) => st.id === l.santriId)?.nama || '-'}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">{l.kategori}</td>
                      <td className="py-2.5 px-4">
                        {l.suratAtauJilid} ({l.ayatAtauHalaman})
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-[#0A5828]">
                        {l.rataRata}
                      </td>
                      <td className="py-2.5 px-4 font-medium">{l.predikat}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* KALENDER PENDIDIKAN */}
        {publicReport.jenis === 'kalender' && (
          <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
            <div className="p-5 border-b border-[#F0EAD8]">
              <h2 className="text-base font-bold text-[#14251B]">Kalender Pendidikan {s.tahunAjaran}</h2>
              <p className="text-xs text-[#687B70]">Agenda resmi KBM, ujian, libur, dan kegiatan santri</p>
            </div>
            <div className="divide-y divide-[#F0EAD8]">
              {kalenderRows.map((k) => (
                <div key={k.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#14251B]">{k.judul}</h3>
                    {k.keterangan && <p className="text-xs text-[#687B70] mt-0.5">{k.keterangan}</p>}
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#E7F4EC] text-[#0A5828]">
                      {k.jenis}
                    </span>
                    <p className="text-xs font-mono text-[#485C50] mt-1">
                      {formatTanggalIndo(k.tanggal)}
                      {k.tanggalSelesai && k.tanggalSelesai !== k.tanggal
                        ? ` s/d ${formatTanggalIndo(k.tanggalSelesai)}`
                        : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer Attribution */}
        <p className="text-center text-[11px] text-[#687B70] pt-2">
          <FileText className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
          Dipublikasikan secara resmi oleh {s.namaTpq} · Rekening Donasi: {s.bankNama} {s.bankRekening} a.n. {s.bankAtasNama}
        </p>
      </main>
    </div>
  );
};
