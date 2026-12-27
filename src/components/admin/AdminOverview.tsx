import React from 'react';
import {
  ArrowRight,
  Award,
  Banknote,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Cloud,
  CloudOff,
  FileBarChart2,
  FileCheck2,
  FileSpreadsheet,
  GraduationCap,
  Megaphone,
  Settings,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  currentPeriode,
  formatRupiah,
  formatTanggalIndo,
  getPeriodeLabel,
  shiftPeriode,
  todayISO,
} from '../../lib/utils';
import { HangingLanterns, MosqueSilhouette, PersonAvatar } from '../shared/IslamicDecor';

interface Props {
  onNavigate: (tab: string) => void;
  onOpenSync: () => void;
}

export const AdminOverview: React.FC<Props> = ({ onNavigate, onOpenSync }) => {
  const { db, currentUser, isOnline, pendingSyncCount } = useApp();
  if (!db) return null;

  const cur = currentPeriode();
  const today = todayISO();
  const activeSantri = db.santri.filter((s) => s.status === 'aktif').length;
  const activeUstadz = db.ustadz.filter((u) => u.status === 'aktif').length;

  const verifiedKas = db.kas.filter((k) => (k.status || 'terverifikasi') === 'terverifikasi');
  const saldoTotal = verifiedKas.reduce(
    (acc, k) => acc + (k.jenis === 'pemasukan' ? k.nominal : -k.nominal),
    0
  );

  const pendingTransfers = db.tagihan.filter((t) => t.status === 'menunggu_verifikasi');
  const pendingKasCount = db.kas.filter((k) => k.status === 'sementara').length;

  // Attendance today (fallback to current month if today has no records yet)
  const absToday = db.absensiSantri.filter((a) => a.tanggal === today);
  const absPool = absToday.length > 0 ? absToday : db.absensiSantri.filter((a) => a.tanggal.startsWith(cur));
  const hadirPool = absPool.filter((a) => a.status === 'H').length;
  const pctHadir = absPool.length > 0 ? Math.round((hadirPool / absPool.length) * 100) : 0;

  // 3-month cashflow data
  const months = [shiftPeriode(cur, -2), shiftPeriode(cur, -1), cur];
  const chartData = months.map((p) => {
    const masuk = verifiedKas
      .filter((k) => k.tanggal.startsWith(p) && k.jenis === 'pemasukan')
      .reduce((acc, k) => acc + k.nominal, 0);
    const keluar = verifiedKas
      .filter((k) => k.tanggal.startsWith(p) && k.jenis === 'pengeluaran')
      .reduce((acc, k) => acc + k.nominal, 0);
    return { periode: p, label: getPeriodeLabel(p).split(' ')[0], masuk, keluar };
  });
  const maxChart = Math.max(500000, ...chartData.flatMap((d) => [d.masuk, d.keluar]));

  const menuTiles = [
    { id: 'data', label: 'Data Santri', bg: 'bg-[#E7F4EC]', color: 'text-[#15803D]', Icon: Users },
    { id: 'laporan', label: 'Absensi', bg: 'bg-[#E6F0FC]', color: 'text-[#2563EB]', Icon: CalendarCheck },
    { id: 'keuangan', label: 'Keuangan', bg: 'bg-[#FDF4DC]', color: 'text-[#D97706]', Icon: Wallet },
    { id: 'laporan', label: 'Hafalan & Tilawah', bg: 'bg-[#E7F4EC]', color: 'text-[#0A5828]', Icon: BookOpen },
    { id: 'laporan', label: 'Raport & Ujian', bg: 'bg-[#EFEAFB]', color: 'text-[#7C3AED]', Icon: Award },
    { id: 'data', label: 'Data Ustadz', bg: 'bg-[#E6F0FC]', color: 'text-[#1D4ED8]', Icon: UserCheck },
    { id: 'payroll', label: 'Gaji Pengajar', bg: 'bg-[#FDF4DC]', color: 'text-[#B5891B]', Icon: Banknote },
    { id: 'laporan', label: 'Laporan', bg: 'bg-[#E6F0FC]', color: 'text-[#2563EB]', Icon: FileBarChart2 },
    { id: 'pengaturan', label: 'Pengaturan', bg: 'bg-[#EEF1F4]', color: 'text-[#334155]', Icon: Settings },
    { id: 'pengumuman', label: 'Pengumuman', bg: 'bg-[#FDECEC]', color: 'text-[#DC2626]', Icon: Megaphone },
    { id: 'data', label: 'Import Data', bg: 'bg-[#E7F4EC]', color: 'text-[#15803D]', Icon: FileSpreadsheet },
    { id: 'pengaturan', label: 'Profil Lembaga', bg: 'bg-[#FDF4DC]', color: 'text-[#B5891B]', Icon: GraduationCap },
  ];

  const latestAnnouncements = [...(db.pengumuman || [])]
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    .slice(0, 2);

  return (
    <div className="space-y-5">
      {/* Curved Deep Emerald Greeting Hero Banner (mirroring Admin screen) */}
      <div className="relative overflow-hidden rounded-[28px] islamic-hero-gradient text-white p-5 sm:p-6 shadow-md">
        <HangingLanterns className="absolute -top-1 right-4 sm:right-8 w-24 h-20 opacity-90 pointer-events-none" />
        <MosqueSilhouette
          color="#FFFFFF"
          className="absolute right-0 bottom-0 w-72 sm:w-96 h-24 opacity-[0.14] pointer-events-none"
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <PersonAvatar
              name={currentUser?.nama || 'Admin'}
              role="admin"
              size="lg"
            />
            <div>
              <p className="text-xs text-[#FDE68A] font-medium">
                {getPeriodeLabel(cur)} · Tahun Ajaran {db.settings.tahunAjaran}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold leading-tight mt-0.5">
                Assalamu&apos;alaikum, Admin
              </h2>
              <p className="text-xs text-white/80 mt-0.5">
                Selamat datang di {db.settings.namaTpq}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSync}
            className="self-start sm:self-center inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-sm border border-white/25 text-xs font-medium text-white whitespace-nowrap"
          >
            {isOnline ? (
              <Cloud className="w-4 h-4 text-[#86EFAC]" />
            ) : (
              <CloudOff className="w-4 h-4 text-[#FDE68A]" />
            )}
            <span>{isOnline ? 'Online' : 'Offline'}</span>
            <span className="opacity-60">·</span>
            <span className="font-mono">{pendingSyncCount} antrean</span>
          </button>
        </div>
      </div>

      {/* 2x2 / 4-col Soft-Tinted KPI Cards (exact color coding from reference) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-3xl bg-[#EBF7EE] border border-[#CBE8D3] p-4 sm:p-5 islamic-card-shadow">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/80 text-[#15803D] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#2F5A3D] truncate">Santri Aktif</p>
              <p className="text-2xl font-bold font-mono text-[#14251B] leading-tight tabular-nums">
                {activeSantri}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-3xl bg-[#EDF3FC] border border-[#CFDEF7] p-4 sm:p-5 islamic-card-shadow">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/80 text-[#2563EB] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#2A497A] truncate">Ustadz/Ustadzah</p>
              <p className="text-2xl font-bold font-mono text-[#14251B] leading-tight tabular-nums">
                {activeUstadz}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-3xl bg-[#FDF4DC] border border-[#F0DCA0] p-4 sm:p-5 islamic-card-shadow">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/80 text-[#C88A04] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#7B5A12] truncate">Saldo Kas Resmi</p>
              <p className="text-lg sm:text-xl font-bold font-mono text-[#14251B] leading-tight tabular-nums truncate">
                {formatRupiah(saldoTotal)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-3xl bg-[#F2ECFD] border border-[#DBD0F6] p-4 sm:p-5 islamic-card-shadow">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/80 text-[#7C3AED] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#4D3087] truncate">Kehadiran</p>
              <p className="text-2xl font-bold font-mono text-[#14251B] leading-tight tabular-nums">
                {pctHadir}%
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Menu Utama Grid (3x4 on mobile, 4x3 on tablet, 6x2 on desktop!) */}
      <div className="bg-white border border-[#E6DFCD] rounded-3xl p-4 sm:p-5 islamic-card-shadow">
        <div className="flex items-center justify-between mb-3.5 px-1">
          <h3 className="text-sm font-bold text-[#14251B]">Menu Utama</h3>
          <span className="text-[11px] text-[#687B70]">Akses cepat semua fitur TPQ</span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3">
          {menuTiles.map((tile) => {
            const Icon = tile.Icon;
            return (
              <button
                key={tile.label}
                type="button"
                onClick={() => onNavigate(tile.id)}
                className="flex flex-col items-center justify-center gap-2 p-3 sm:p-3.5 rounded-2xl bg-[#FCF9F0] border border-[#EFE9D6] hover:border-brand hover:bg-[#F5F9F5] active:scale-[0.98] cursor-pointer min-h-[92px]"
              >
                <div className={`w-11 h-11 rounded-2xl ${tile.bg} ${tile.color} flex items-center justify-center shadow-xs`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[11.5px] font-semibold text-[#14251B] text-center leading-tight">
                  {tile.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Secondary Row: Cashflow + Pending Verification / Pengumuman */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E6DFCD] rounded-3xl p-5 islamic-card-shadow">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#14251B]">Arus Kas 3 Bulan Terakhir</h3>
              <p className="text-xs text-[#687B70] mt-0.5">Hanya menghitung transaksi terverifikasi</p>
            </div>
            <div className="flex items-center gap-3 text-xs text-[#485C50]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-brand inline-block" />
                Masuk
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#D4A72C] inline-block" />
                Keluar
              </span>
            </div>
          </div>

          <div className="h-48 flex items-end justify-around gap-6 px-2 pt-3 pb-2 border-b border-[#EFE9D6]">
            {chartData.map((d) => {
              const hIn = Math.max(6, Math.round((d.masuk / maxChart) * 144));
              const hOut = Math.max(6, Math.round((d.keluar / maxChart) * 144));
              return (
                <div key={d.periode} className="flex flex-col items-center flex-1 max-w-[130px]">
                  <div className="w-full flex items-end justify-center gap-2.5 h-[156px]">
                    <div className="flex flex-col items-center gap-1 flex-1 max-w-[36px]">
                      <span className="text-[10px] font-mono text-[#14251B] tabular-nums">
                        {d.masuk >= 1000000
                          ? `${(d.masuk / 1000000).toFixed(1)}jt`
                          : `${Math.round(d.masuk / 1000)}rb`}
                      </span>
                      <div className="w-full rounded-t-lg bg-brand" style={{ height: `${hIn}px` }} />
                    </div>
                    <div className="flex flex-col items-center gap-1 flex-1 max-w-[36px]">
                      <span className="text-[10px] font-mono text-[#687B70] tabular-nums">
                        {d.keluar >= 1000000
                          ? `${(d.keluar / 1000000).toFixed(1)}jt`
                          : `${Math.round(d.keluar / 1000)}rb`}
                      </span>
                      <div className="w-full rounded-t-lg bg-[#D4A72C]" style={{ height: `${hOut}px` }} />
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#485C50] mt-2">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E6DFCD] rounded-3xl p-5 flex flex-col gap-4 islamic-card-shadow">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-[#14251B]">Perlu Verifikasi</h3>
              <FileCheck2 className="w-4 h-4 text-[#D4A72C]" />
            </div>

            {pendingTransfers.length === 0 && pendingKasCount === 0 ? (
              <div className="py-4 text-center text-xs text-[#687B70] flex flex-col items-center gap-1.5 bg-[#FCF9F0] rounded-2xl border border-[#EFE9D6]">
                <CheckCircle2 className="w-5 h-5 text-[#15803D]" />
                Semua transfer &amp; transaksi kas sudah diverifikasi.
              </div>
            ) : (
              <div className="space-y-2">
                {pendingTransfers.slice(0, 2).map((t) => {
                  const st = db.santri.find((s) => s.id === t.santriId);
                  return (
                    <div
                      key={t.id}
                      className="px-3.5 py-2.5 rounded-2xl bg-[#FCF9F0] border border-[#EFE9D6] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#14251B] truncate">
                          Transfer SPP · {st?.nama || 'Santri'}
                        </p>
                        <p className="text-[11px] font-mono text-[#687B70]">
                          {t.bulanLabel} · {formatRupiah(t.nominal)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('keuangan')}
                        className="px-3 py-1.5 rounded-full bg-brand text-white text-[11px] font-semibold whitespace-nowrap shrink-0"
                      >
                        Cek
                      </button>
                    </div>
                  );
                })}
                {pendingKasCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('keuangan')}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FDF4DC] border border-[#F0DCA0] flex items-center justify-between text-xs font-semibold text-[#92680B]"
                  >
                    <span>{pendingKasCount} transaksi kas sementara menunggu verifikasi</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#EFE9D6]">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-[#14251B]">Pengumuman</h3>
              <button
                type="button"
                onClick={() => onNavigate('pengumuman')}
                className="text-xs font-semibold text-brand hover:underline"
              >
                Lihat Semua
              </button>
            </div>
            <div className="space-y-2">
              {latestAnnouncements.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onNavigate('pengumuman')}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#FCF9F0] flex items-center gap-3"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#FDF4DC] text-[#B5891B] flex items-center justify-center shrink-0">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#14251B] truncate">{p.judul}</p>
                    <p className="text-[11px] text-[#687B70] font-mono">{formatTanggalIndo(p.tanggal)}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
