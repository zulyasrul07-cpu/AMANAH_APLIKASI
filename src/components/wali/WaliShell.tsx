import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  FileText,
  Home,
  LogOut,
  Megaphone,
  Printer,
  Receipt,
  Upload,
  User,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { TagihanSPP } from '../../lib/types';
import {
  currentPeriode,
  formatRupiah,
  formatTanggalIndo,
  statusBillLabel,
  statusKehadiranLabel,
  todayISO,
} from '../../lib/utils';
import { AnnouncementsView } from '../shared/AnnouncementsView';
import { ProfileView } from '../shared/ProfileView';
import {
  GoldWaveFooter,
  HangingLanterns,
  MosqueSilhouette,
  PersonAvatar,
} from '../shared/IslamicDecor';
import { BrandLogo, Modal, SyncDrawer, SyncStatusButton } from '../shared/UiPrimitives';
import { LoginScreen } from '../auth/LoginScreen';

type WaliTab =
  | 'beranda'
  | 'tagihan'
  | 'absensi'
  | 'hafalan'
  | 'mutabaah'
  | 'dokumen'
  | 'profil'
  | 'pengumuman';

const VALID_WALI_TABS = new Set<string>([
  'beranda',
  'tagihan',
  'absensi',
  'hafalan',
  'mutabaah',
  'dokumen',
  'profil',
  'pengumuman',
]);

const DESKTOP_NAV = [
  { id: 'beranda', label: 'Beranda', icon: Home },
  { id: 'tagihan', label: 'SPP', icon: Wallet },
  { id: 'absensi', label: 'Absensi', icon: Calendar },
  { id: 'hafalan', label: 'Hafalan', icon: BookOpen },
  { id: 'mutabaah', label: "Mutaba'ah", icon: CheckSquare },
  { id: 'dokumen', label: 'Dokumen', icon: FileText },
  { id: 'profil', label: 'Profil', icon: User },
] as const;

const MOBILE_NAV = [
  { id: 'beranda', label: 'Beranda', icon: Home },
  { id: 'tagihan', label: 'SPP', icon: Wallet },
  { id: 'absensi', label: 'Absensi', icon: Calendar },
  { id: 'hafalan', label: 'Hafalan', icon: BookOpen },
  { id: 'profil', label: 'Profil', icon: User },
] as const;

export const WaliShell: React.FC = () => {
  const { db, currentUser, updateDb, openPrint, notify, logout } = useApp();
  const [tab, setTab] = useState<WaliTab>('beranda');
  const [syncOpen, setSyncOpen] = useState(false);

  const myWaliId = currentUser?.refId || db?.wali[0]?.id || '';
  const myChildren = useMemo(
    () => (db ? db.santri.filter((s) => s.waliId === myWaliId) : []),
    [db, myWaliId]
  );

  const [selectedChildId, setSelectedChildId] = useState<string>(myChildren[0]?.id || '');
  const activeChild =
    myChildren.find((c) => c.id === selectedChildId) || myChildren[0] || null;

  // Transfer upload modal
  const [uploadBill, setUploadBill] = useState<TagihanSPP | null>(null);
  const [proofDataUrl, setProofDataUrl] = useState<string>('');
  const [proofNote, setProofNote] = useState('');

  // Calendar state
  const [calPeriode, setCalPeriode] = useState(currentPeriode());
  const [pickedDate, setPickedDate] = useState<string | null>(null);

  // Mutaba'ah date state
  const [mtbDate, setMtbDate] = useState(todayISO());

  const activeTab: WaliTab = VALID_WALI_TABS.has(tab) ? tab : 'beranda';

  React.useEffect(() => {
    if (!VALID_WALI_TABS.has(tab)) {
      setTab('beranda');
    }
  }, [tab]);

  if (!db || !currentUser) return <LoginScreen />;

  if (!activeChild) {
    return (
      <div className="min-h-screen bg-[#F8F5EB] pb-20 no-print">
        <header className="sticky top-0 z-30 h-15 bg-brand text-white px-4 lg:px-8 flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-white rounded-xl p-1 shrink-0">
              <BrandLogo src={db.settings.logoDataUrl} alt={db.settings.namaTpq} size="sm" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate leading-tight">Wali Murid</p>
              <p className="text-[11px] text-[#D7ECDF] truncate leading-tight">{db.settings.namaTpq}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <SyncStatusButton onClick={() => setSyncOpen(true)} />
            <button
              type="button"
              onClick={logout}
              aria-label="Keluar"
              className="p-2 rounded-full bg-white/12 hover:bg-[#DC2626] text-white cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>
        <main className="max-w-xl mx-auto px-4 pt-10 space-y-4">
          {activeTab === 'profil' ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setTab('beranda')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Kembali
              </button>
              <ProfileView />
            </div>
          ) : (
            <div className="bg-white border border-[#E6DFCD] rounded-3xl p-6 text-center space-y-3 islamic-card-shadow">
              <h1 className="text-lg font-bold text-[#14251B]">Data Santri Belum Terhubung</h1>
              <p className="text-xs text-[#687B70] leading-relaxed">
                Akun wali <strong>{currentUser.nama}</strong> belum terhubung dengan data santri.
                Silakan hubungi Admin TPQ untuk menautkan akun ke data ananda.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTab('profil')}
                  className="px-4 py-2 rounded-full border border-[#DDD5BF] text-xs font-semibold text-[#14251B] cursor-pointer"
                >
                  Profil Saya
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
                >
                  Kembali ke Login
                </button>
              </div>
            </div>
          )}
        </main>
        <SyncDrawer open={syncOpen} onClose={() => setSyncOpen(false)} />
      </div>
    );
  }

  const activeKelas = db.kelas.find((k) => k.id === activeChild.kelasId);
  const childBills = db.tagihan
    .filter((t) => t.santriId === activeChild.id)
    .sort((a, b) => b.periode.localeCompare(a.periode));
  const unpaidTotal = childBills
    .filter((t) => t.status === 'belum_bayar' || t.status === 'ditolak')
    .reduce((acc, t) => acc + t.nominal, 0);

  const childHafalan = db.setoran
    .filter((l) => l.santriId === activeChild.id)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  const chartHafalan = [...childHafalan].reverse().slice(-8);

  const childNilai = db.nilaiUjian.find(
    (n) => n.santriId === activeChild.id && n.semester === db.settings.semesterAktif
  );

  // Attendance calendar cells
  const [calYear, calMonth] = calPeriode.split('-').map(Number);
  const daysInMonth = new Date(calYear, calMonth, 0).getDate();
  const firstDayOfWeek = new Date(calYear, calMonth - 1, 1).getDay(); // 0 = Sun
  const monthAttendance = db.absensiSantri.filter(
    (a) => a.santriId === activeChild.id && a.tanggal.startsWith(calPeriode)
  );
  const pickedRec = pickedDate
    ? monthAttendance.find((a) => a.tanggal === pickedDate)
    : undefined;

  // Mutaba'ah record for selected date
  const mtbKey = `mtb_${activeChild.id}_${mtbDate}`;
  const mtbRec = db.mutabaah.find(
    (m) => m.santriId === activeChild.id && m.tanggal === mtbDate
  ) || {
    id: mtbKey,
    santriId: activeChild.id,
    tanggal: mtbDate,
    subuh: false,
    dzuhur: false,
    ashar: false,
    maghrib: false,
    isya: false,
    murajaah: false,
    catatanOrtu: '',
    updatedAt: '',
  };

  const toggleMtbField = (
    field: 'subuh' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya' | 'murajaah'
  ) => {
    updateDb(
      (prev) => {
        const exists = prev.mutabaah.find(
          (m) => m.santriId === activeChild.id && m.tanggal === mtbDate
        );
        const updated = {
          ...mtbRec,
          [field]: !mtbRec[field],
          updatedAt: new Date().toISOString(),
        };
        const nextMtb = exists
          ? prev.mutabaah.map((m) => (m.id === exists.id ? updated : m))
          : [updated, ...prev.mutabaah];
        return { ...prev, mutabaah: nextMtb };
      },
      {
        action: 'update',
        entity: "Mutaba'ah",
        summary: `Mutaba'ah ${activeChild.nama} (${mtbDate}) diperbarui`,
      }
    );
  };

  const updateMtbNote = (text: string) => {
    updateDb((prev) => {
      const exists = prev.mutabaah.find(
        (m) => m.santriId === activeChild.id && m.tanggal === mtbDate
      );
      const updated = {
        ...mtbRec,
        catatanOrtu: text,
        updatedAt: new Date().toISOString(),
      };
      const nextMtb = exists
        ? prev.mutabaah.map((m) => (m.id === exists.id ? updated : m))
        : [updated, ...prev.mutabaah];
      return { ...prev, mutabaah: nextMtb };
    });
  };

  const handleFileProof = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setProofDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const submitTransferProof = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadBill || !proofDataUrl) {
      notify('Mohon pilih foto bukti transfer terlebih dahulu.', 'warning');
      return;
    }

    updateDb(
      (prev) => ({
        ...prev,
        tagihan: prev.tagihan.map((t) =>
          t.id === uploadBill.id
            ? {
                ...t,
                status: 'menunggu_verifikasi',
                metodeBayar: 'Transfer',
                buktiTransferUrl: proofDataUrl,
                tanggalUploadBukti: todayISO(),
                catatanPembayaran: proofNote.trim() || `Transfer a.n. ${currentUser.nama}`,
              }
            : t
        ),
      }),
      {
        action: 'update',
        entity: 'Konfirmasi Bayar',
        summary: `Upload bukti transfer SPP ${uploadBill.bulanLabel} a.n. ${activeChild.nama}`,
      }
    );

    setUploadBill(null);
    setProofDataUrl('');
    setProofNote('');
    notify('Bukti transfer terkirim! Menunggu verifikasi Admin TPQ.', 'success');
  };

  const mtbCountDone = [
    mtbRec.subuh,
    mtbRec.dzuhur,
    mtbRec.ashar,
    mtbRec.maghrib,
    mtbRec.isya,
    mtbRec.murajaah,
  ].filter(Boolean).length;

  const announcementCount = (db.pengumuman || []).length;

  const pageTitle: Record<WaliTab, string> = {
    beranda: 'Wali Murid',
    tagihan: 'Keuangan & SPP Anak',
    absensi: 'Absensi Anak',
    hafalan: 'Hafalan Anak',
    mutabaah: "Mutaba'ah Harian",
    dokumen: 'Raport & Dokumen',
    profil: 'Profil Saya',
    pengumuman: 'Pengumuman',
  };

  const quickActions = [
    {
      id: 'absensi' as const,
      label: 'Absensi Anak',
      desc: `${monthAttendance.filter((a) => a.status === 'H').length} hadir bulan ini`,
      bg: 'bg-[#E7F4EC]',
      color: 'text-[#0A5828]',
      icon: Calendar,
    },
    {
      id: 'hafalan' as const,
      label: 'Hafalan Anak',
      desc: `${childHafalan.length} riwayat setoran`,
      bg: 'bg-[#E6F0FC]',
      color: 'text-[#2563EB]',
      icon: BookOpen,
    },
    {
      id: 'dokumen' as const,
      label: 'Raport Anak',
      desc: childNilai?.statusLulus === 'lulus' ? 'Sertifikat siap cetak' : 'Cetak mandiri',
      bg: 'bg-[#EFEAFB]',
      color: 'text-[#7C3AED]',
      icon: FileText,
    },
    {
      id: 'tagihan' as const,
      label: 'Keuangan Anak',
      desc: unpaidTotal > 0 ? formatRupiah(unpaidTotal) : 'Semua lunas',
      bg: 'bg-[#FDF4DC]',
      color: 'text-[#B5891B]',
      icon: Wallet,
    },
  ];

  const ChildSwitcher = () =>
    myChildren.length > 1 ? (
      <div className="flex items-center gap-1.5 p-1 bg-[#EFEAD8] rounded-full overflow-x-auto max-w-full shrink-0">
        {myChildren.map((child) => {
          const active = child.id === activeChild.id;
          return (
            <button
              key={child.id}
              type="button"
              onClick={() => {
                setSelectedChildId(child.id);
                setPickedDate(null);
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap min-h-[36px] cursor-pointer ${
                active ? 'bg-brand text-white shadow-xs' : 'text-[#485C50] hover:text-[#14251B]'
              }`}
            >
              {child.nama.split(' ').slice(0, 2).join(' ')}
            </button>
          );
        })}
      </div>
    ) : null;

  return (
    <div className="min-h-screen bg-[#F8F5EB] pb-24 lg:pb-10 no-print">
      {/* Deep Emerald Header */}
      <header className="sticky top-0 z-30 h-15 bg-brand text-white px-4 lg:px-8 flex items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          {activeTab !== 'beranda' ? (
            <button
              type="button"
              onClick={() => setTab('beranda')}
              aria-label="Kembali ke Beranda"
              className="p-1.5 rounded-full hover:bg-white/15 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : (
            <div className="bg-white rounded-xl p-1 shrink-0">
              <BrandLogo src={db.settings.logoDataUrl} alt={db.settings.namaTpq} size="sm" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold truncate leading-tight">{pageTitle[activeTab]}</p>
            <p className="text-[11px] text-[#D7ECDF] truncate leading-tight">
              {db.settings.namaTpq}
            </p>
          </div>
        </div>

        <nav className="hidden lg:flex items-center gap-1">
          {DESKTOP_NAV.map((n) => {
            const Icon = n.icon;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => setTab(n.id)}
                className={`px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  tab === n.id
                    ? 'bg-white text-brand shadow-xs'
                    : 'text-[#E7F4EC] hover:bg-white/12'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {n.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <SyncStatusButton onClick={() => setSyncOpen(true)} />
          <button
            type="button"
            onClick={() => setTab('pengumuman')}
            aria-label="Pengumuman"
            className="relative p-2 rounded-full bg-white/12 hover:bg-white/20 text-white cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {announcementCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#D4A72C] text-[9px] font-bold text-[#14251B] flex items-center justify-center">
                {announcementCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={logout}
            aria-label="Keluar"
            className="p-2 rounded-full bg-white/12 hover:bg-[#DC2626] text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 lg:px-6 pt-5 space-y-5">
        {/* TAB 0: BERANDA WALI MURID (Matching Reference Wali Murid Screen) */}
        {activeTab === 'beranda' && (
          <div className="space-y-5">
            {/* Parent Profile Card */}
            <div className="bg-white border border-[#E6DFCD] rounded-3xl p-4 sm:p-5 flex items-center gap-4 islamic-card-shadow">
              <PersonAvatar
                name={currentUser.nama}
                role="wali"
                size="lg"
                photoUrl={currentUser.fotoDataUrl}
              />
              <div className="min-w-0 flex-1">
                <h1 className="text-lg font-bold text-[#14251B] truncate">{currentUser.nama}</h1>
                <p className="text-xs text-[#687B70] mt-0.5 truncate">
                  Wali dari: <strong className="text-[#14251B]">{activeChild.nama}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('profil')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#DDD5BF] hover:border-brand text-xs font-semibold text-[#14251B] cursor-pointer shrink-0"
              >
                <User className="w-3.5 h-3.5 text-brand" />
                Profil
              </button>
            </div>

            {/* Deep Emerald Welcome Banner */}
            <div className="relative overflow-hidden islamic-hero-gradient rounded-3xl p-5 sm:p-6 text-white islamic-card-shadow">
              <HangingLanterns className="absolute right-4 -top-1 w-24 h-20 opacity-85 pointer-events-none" />
              <MosqueSilhouette
                color="#D4A72C"
                className="absolute right-0 bottom-0 w-56 h-20 opacity-[0.2] pointer-events-none"
              />
              <div className="relative z-10 max-w-md">
                <h2 className="text-lg sm:text-xl font-bold leading-snug">
                  Selamat datang,
                  <br />
                  <span className="text-[#FDE68A]">Ayah / Bunda</span>
                </h2>
                <p className="text-xs text-[#E7F4EC] mt-1.5">
                  Pantau kehadiran, hafalan, mutaba&apos;ah harian, dan administrasi ananda secara praktis.
                </p>
              </div>
            </div>

            {/* Informasi Anak + Multi-Child Switcher */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <h3 className="text-sm font-bold text-[#14251B]">Informasi Anak</h3>
                <ChildSwitcher />
              </div>

              <div className="bg-white border border-[#E6DFCD] rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4 islamic-card-shadow">
                <div className="flex items-center gap-4 min-w-0">
                  <PersonAvatar
                    name={activeChild.nama}
                    gender={activeChild.jenisKelamin}
                    role="santri"
                    size="lg"
                  />
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[#14251B] truncate">
                      {activeChild.nama}
                    </p>
                    <p className="text-xs text-[#485C50] mt-0.5">
                      Kelas : <strong>{activeKelas?.nama || '-'}</strong>
                    </p>
                    <p className="text-[11px] font-mono text-[#687B70] mt-0.5">
                      {activeChild.nis} · Target Juz {activeChild.targetJuz}
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-flex text-xs font-semibold text-[#15803D] bg-[#E7F4EC] px-3 py-1 rounded-full shrink-0 capitalize">
                  {activeChild.status}
                </span>
              </div>
            </div>

            {/* 2x2 Soft-Tinted Action Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {quickActions.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className="bg-white border border-[#E6DFCD] hover:border-brand rounded-3xl p-4 sm:p-5 flex flex-col items-center text-center gap-2.5 islamic-card-shadow transition-colors cursor-pointer"
                  >
                    <div
                      className={`w-13 h-13 rounded-2xl ${item.bg} ${item.color} flex items-center justify-center`}
                    >
                      <Icon className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#14251B] leading-tight">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-[#687B70] mt-0.5">{item.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Chevron Rows: Mutaba'ah & Pengumuman */}
            <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow divide-y divide-[#F0EAD8]">
              <button
                type="button"
                onClick={() => setTab('mutabaah')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#FCF9F0] text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#E7F4EC] text-[#0A5828] flex items-center justify-center">
                    <CheckSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#14251B]">
                      Mutaba&apos;ah Harian di Rumah
                    </p>
                    <p className="text-[11px] text-[#687B70]">
                      Progres hari ini: {mtbCountDone}/6 ibadah terlaksana
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#687B70]" />
              </button>
              <button
                type="button"
                onClick={() => setTab('pengumuman')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#FCF9F0] text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FDF4DC] text-[#D97706] flex items-center justify-center">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#14251B]">Pengumuman</p>
                    <p className="text-[11px] text-[#687B70]">
                      {announcementCount} informasi resmi dari lembaga
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#687B70]" />
              </button>
              <button
                type="button"
                onClick={() => setTab('profil')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#FCF9F0] text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#E6F0FC] text-[#2563EB] flex items-center justify-center">
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#14251B]">Profil Saya</p>
                    <p className="text-[11px] text-[#687B70]">
                      Perbarui foto, biodata, username &amp; password akun
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#687B70]" />
              </button>
              <GoldWaveFooter className="w-full h-9 block" />
            </div>
          </div>
        )}

        {/* Compact Child Switcher Banner on Inner Tabs */}
        {tab !== 'beranda' && tab !== 'pengumuman' && tab !== 'profil' && (
          <div className="bg-white border border-[#E6DFCD] rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 islamic-card-shadow">
            <div className="flex items-center gap-3 min-w-0">
              <PersonAvatar
                name={activeChild.nama}
                gender={activeChild.jenisKelamin}
                role="santri"
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#14251B] truncate">{activeChild.nama}</p>
                <p className="text-[11px] text-[#687B70]">
                  <span className="font-mono">{activeChild.nis}</span> · {activeKelas?.nama || '-'}
                </p>
              </div>
            </div>
            <ChildSwitcher />
          </div>
        )}

        {/* TAB 1: TAGIHAN SPP & KONFIRMASI BAYAR */}
        {tab === 'tagihan' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="relative overflow-hidden islamic-hero-gradient border border-[#D4A72C]/50 rounded-3xl p-5 text-white islamic-card-shadow">
                <MosqueSilhouette
                  color="#D4A72C"
                  className="absolute right-0 bottom-0 w-44 h-16 opacity-[0.2] pointer-events-none"
                />
                <div className="relative z-10">
                  <p className="text-xs text-[#E7F4EC]">Total Tunggakan Ananda</p>
                  <p className="text-2xl font-bold font-mono mt-1 tabular-nums text-[#FDE68A]">
                    {formatRupiah(unpaidTotal)}
                  </p>
                  <p className="text-xs text-[#CBE6D4] mt-1">
                    {unpaidTotal > 0
                      ? 'Silakan transfer & unggah bukti pembayaran.'
                      : 'Alhamdulillah, seluruh tagihan lunas.'}
                  </p>
                </div>
              </div>
              <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 text-xs islamic-card-shadow">
                <p className="text-[#687B70] font-medium">Rekening Transfer Resmi</p>
                <p className="text-sm font-bold text-[#14251B] mt-1">{db.settings.bankNama}</p>
                <p className="text-lg font-mono font-bold text-brand mt-0.5">
                  {db.settings.bankRekening}
                </p>
                <p className="text-[#485C50] mt-0.5">a.n. {db.settings.bankAtasNama}</p>
              </div>
            </div>

            <div className="bg-white border border-[#E6DFCD] rounded-3xl divide-y divide-[#F0EAD8] overflow-hidden islamic-card-shadow">
              {childBills.map((t) => {
                const statusColor =
                  t.status === 'lunas'
                    ? 'text-[#15803D]'
                    : t.status === 'menunggu_verifikasi'
                    ? 'text-[#B45309]'
                    : 'text-[#DC2626]';
                return (
                  <div
                    key={t.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#14251B]">{t.bulanLabel}</p>
                      <p className="text-xs mt-0.5">
                        <span className="font-mono font-semibold text-[#14251B]">
                          {formatRupiah(t.nominal)}
                        </span>
                        <span className="text-[#94A39D] mx-1.5" aria-hidden="true">·</span>
                        <span className={`font-semibold ${statusColor}`}>
                          {statusBillLabel(t.status)}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {t.status === 'lunas' ? (
                        <button
                          type="button"
                          onClick={() => openPrint({ type: 'kuitansi', tagihanId: t.id })}
                          className="h-10 px-4 rounded-full border border-[#DDD5BF] hover:border-brand text-xs font-semibold text-[#14251B] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          Kuitansi
                        </button>
                      ) : t.status === 'menunggu_verifikasi' ? (
                        <span className="text-xs font-semibold text-[#B45309]">
                          Bukti sedang dicek Admin
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setUploadBill(t);
                            setProofDataUrl('');
                            setProofNote('');
                          }}
                          className="h-10 px-5 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Upload Bukti Bayar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: KALENDER KEHADIRAN */}
        {tab === 'absensi' && (
          <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 space-y-4 islamic-card-shadow">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#14251B]">Kalender Kehadiran</h2>
                <p className="text-xs text-[#687B70]">
                  Ketuk tanggal bertanda untuk melihat keterangan kehadiran
                </p>
              </div>
              <input
                type="month"
                value={calPeriode}
                onChange={(e) => {
                  setCalPeriode(e.target.value);
                  setPickedDate(null);
                }}
                className="h-10 px-3 rounded-full border border-[#DDD5BF] text-xs font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#485C50]">
              <span className="font-semibold text-[#15803D]">
                H = Hadir ({monthAttendance.filter((a) => a.status === 'H').length})
              </span>
              <span className="font-semibold text-[#B45309]">
                I = Izin ({monthAttendance.filter((a) => a.status === 'I').length})
              </span>
              <span className="font-semibold text-[#1D4ED8]">
                S = Sakit ({monthAttendance.filter((a) => a.status === 'S').length})
              </span>
              <span className="font-semibold text-[#DC2626]">
                A = Alfa ({monthAttendance.filter((a) => a.status === 'A').length})
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[#687B70]">
              {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
                <div key={`empty-${idx}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const iso = `${calPeriode}-${String(day).padStart(2, '0')}`;
                const rec = monthAttendance.find((a) => a.tanggal === iso);
                const bg =
                  rec?.status === 'H'
                    ? 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]'
                    : rec?.status === 'I'
                    ? 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
                    : rec?.status === 'S'
                    ? 'bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]'
                    : rec?.status === 'A'
                    ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                    : 'bg-[#FAF7EE] text-[#687B70] border-[#EFEAD8]';
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setPickedDate(iso)}
                    className={`min-h-[48px] rounded-xl border flex flex-col items-center justify-center cursor-pointer ${bg} ${
                      pickedDate === iso ? 'ring-2 ring-brand' : ''
                    }`}
                  >
                    <span className="text-xs font-mono font-semibold">{day}</span>
                    {rec && <span className="text-[10px] font-bold leading-none mt-0.5">{rec.status}</span>}
                  </button>
                );
              })}
            </div>

            {pickedDate && (
              <div className="p-3.5 rounded-2xl bg-[#FAF7EE] border border-[#E6DFCD] text-xs">
                <p className="font-bold text-[#14251B]">{formatTanggalIndo(pickedDate)}</p>
                {pickedRec ? (
                  <p className="text-[#485C50] mt-1">
                    Status: <strong>{statusKehadiranLabel(pickedRec.status)}</strong>
                    {pickedRec.keterangan ? ` · Keterangan: ${pickedRec.keterangan}` : ''}
                    {pickedRec.metode === 'qr' ? ' · Tercatat via Scan QR' : ''}
                  </p>
                ) : (
                  <p className="text-[#687B70] mt-1">Tidak ada catatan absensi pada tanggal ini.</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PERKEMBANGAN HAFALAN */}
        {tab === 'hafalan' && (
          <div className="space-y-4">
            {chartHafalan.length > 0 && (
              <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 islamic-card-shadow">
                <h2 className="text-base font-bold text-[#14251B]">Grafik Nilai Setoran</h2>
                <p className="text-xs text-[#687B70] mb-4">
                  Rata-rata skor Kelancaran, Tajwid &amp; Makhraj terakhir
                </p>
                <div className="h-44 flex items-end justify-around gap-3 border-b border-[#E6DFCD] pb-2">
                  {chartHafalan.map((l) => (
                    <div key={l.id} className="flex-1 max-w-[52px] flex flex-col items-center gap-1">
                      <span className="text-[10px] font-mono font-bold text-[#14251B]">
                        {l.rataRata}
                      </span>
                      <div
                        className="w-full rounded-t-xl bg-gradient-to-t from-[#0A5828] to-[#1F7A3E]"
                        style={{ height: `${Math.max(14, Math.round((l.rataRata / 100) * 124))}px` }}
                      />
                      <span className="text-[10px] text-[#687B70] truncate w-full text-center">
                        {l.tanggal.slice(5)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 islamic-card-shadow">
              <h3 className="text-sm font-bold text-[#14251B] mb-3">
                Timeline Setoran Hafalan &amp; Tilawah
              </h3>
              <div className="divide-y divide-[#F0EAD8]">
                {childHafalan.map((l) => (
                  <div key={l.id} className="py-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#14251B]">
                          {l.kategori} · {l.suratAtauJilid} ({l.ayatAtauHalaman})
                        </p>
                        <p className="text-[#485C50] mt-0.5">
                          Predikat: <strong>{l.predikat}</strong> · Kelancaran {l.kelancaran} · Tajwid {l.tajwid} · Makhraj {l.makhraj}
                        </p>
                        {l.catatan && (
                          <p className="text-[#687B70] italic mt-1">&ldquo;{l.catatan}&rdquo;</p>
                        )}
                      </div>
                      <span className="text-base font-bold font-mono text-brand shrink-0">
                        {l.rataRata}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-[#687B70] mt-1">
                      {formatTanggalIndo(l.tanggal)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: MUTABA'AH HARIAN DI RUMAH */}
        {tab === 'mutabaah' && (
          <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 space-y-4 max-w-2xl islamic-card-shadow">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#14251B]">Mutaba&apos;ah Harian di Rumah</h2>
                <p className="text-xs text-[#687B70]">
                  Progres hari ini: <strong className="font-mono text-brand">{mtbCountDone}/6</strong> ibadah terlaksana
                </p>
              </div>
              <input
                type="date"
                value={mtbDate}
                onChange={(e) => setMtbDate(e.target.value)}
                className="h-10 px-3 rounded-full border border-[#DDD5BF] text-xs font-mono"
              />
            </div>

            <div className="w-full h-2.5 rounded-full bg-[#EFEAD8] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#0A5828] to-[#1F7A3E] transition-all duration-300"
                style={{ width: `${Math.round((mtbCountDone / 6) * 100)}%` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  { key: 'subuh', label: 'Shalat Subuh' },
                  { key: 'dzuhur', label: 'Shalat Dzuhur' },
                  { key: 'ashar', label: 'Shalat Ashar' },
                  { key: 'maghrib', label: 'Shalat Maghrib' },
                  { key: 'isya', label: 'Shalat Isya' },
                  { key: 'murajaah', label: 'Murajaah / Mengaji di Rumah' },
                ] as const
              ).map((item) => {
                const checked = mtbRec[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleMtbField(item.key)}
                    className={`min-h-[52px] px-4 rounded-2xl border flex items-center justify-between gap-3 text-left text-sm font-semibold cursor-pointer ${
                      checked
                        ? 'bg-[#E7F4EC] border-brand text-[#0A5828]'
                        : 'bg-[#FAF7EE] border-[#E6DFCD] text-[#14251B] hover:bg-white'
                    }`}
                  >
                    <span>{item.label}</span>
                    <CheckCircle2
                      className={`w-5 h-5 shrink-0 ${checked ? 'text-brand' : 'text-[#C5BDA6]'}`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="text-xs">
              <label className="block text-[#485C50] font-medium mb-1">
                Catatan Orang Tua (Otomatis Tersimpan)
              </label>
              <textarea
                rows={3}
                value={mtbRec.catatanOrtu}
                onChange={(e) => updateMtbNote(e.target.value)}
                placeholder="Contoh: Ananda sudah murajaah sebelum tidur dengan lancar."
                className="w-full p-3 rounded-2xl border border-[#DDD5BF]"
              />
            </div>
          </div>
        )}

        {/* TAB 5: CETAK DOKUMEN MANDIRI */}
        {tab === 'dokumen' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 flex flex-col justify-between gap-4 islamic-card-shadow">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#E7F4EC] text-[#0A5828] flex items-center justify-center shrink-0">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#14251B]">Raport Semester</h3>
                  <p className="text-xs text-[#687B70] mt-1">
                    Semester {db.settings.semesterAktif} · Lengkap dengan Kop Surat Lembaga, rekap absensi, nilai harian, dan tanda tangan Kepala TPQ.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  openPrint({
                    type: 'raport',
                    santriId: activeChild.id,
                    semester: db.settings.semesterAktif,
                  })
                }
                className="h-11 px-5 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Lihat &amp; Cetak Raport
              </button>
            </div>

            <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 flex flex-col justify-between gap-4 islamic-card-shadow">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#FDF4DC] text-[#B5891B] flex items-center justify-center shrink-0">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#14251B]">Sertifikat Kelulusan Ujian</h3>
                  <p className="text-xs text-[#687B70] mt-1">
                    {childNilai?.statusLulus === 'lulus'
                      ? `Ananda dinyatakan LULUS. Nomor Sertifikat: ${childNilai.nomorSertifikat}`
                      : 'Sertifikat otomatis aktif setelah Ustadz/Admin menyatakan ananda Lulus Ujian.'}
                  </p>
                </div>
              </div>
              {childNilai?.statusLulus === 'lulus' ? (
                <button
                  type="button"
                  onClick={() =>
                    openPrint({
                      type: 'sertifikat',
                      santriId: activeChild.id,
                      semester: db.settings.semesterAktif,
                    })
                  }
                  className="h-11 px-5 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Award className="w-4 h-4" />
                  Cetak Sertifikat
                </button>
              ) : (
                <div className="h-11 px-4 rounded-full bg-[#FAF7EE] border border-[#E6DFCD] text-xs font-semibold text-[#687B70] flex items-center justify-center">
                  Menunggu Status Kelulusan
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: PROFIL SAYA */}
        {tab === 'profil' && <ProfileView />}

        {/* TAB 7: PENGUMUMAN (Read-only) */}
        {tab === 'pengumuman' && <AnnouncementsView />}
      </main>

      {/* Mobile Bottom Tab Bar (Cream + Deep Emerald Active) */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-[#FFFDF8]/95 backdrop-blur-md border-t border-[#E6DFCD] grid grid-cols-5 h-16">
        {MOBILE_NAV.map((n) => {
          const Icon = n.icon;
          const active = tab === n.id;
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => setTab(n.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer ${
                active ? 'text-brand font-bold' : 'text-[#687B70]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] tracking-tight">{n.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Upload Bukti Transfer Modal */}
      <Modal
        open={Boolean(uploadBill)}
        onClose={() => setUploadBill(null)}
        title="Konfirmasi & Upload Bukti Transfer"
        subtitle={
          uploadBill
            ? `${activeChild.nama} · ${uploadBill.bulanLabel} (${formatRupiah(uploadBill.nominal)})`
            : ''
        }
      >
        <form onSubmit={submitTransferProof} className="space-y-4 text-xs">
          <div className="p-3 rounded-2xl bg-[#FAF7EE] border border-[#E6DFCD]">
            <p className="text-[#687B70]">Tujuan Transfer</p>
            <p className="font-bold text-[#14251B] mt-0.5">
              {db.settings.bankNama} · <span className="font-mono">{db.settings.bankRekening}</span>
            </p>
            <p className="text-[#485C50]">a.n. {db.settings.bankAtasNama}</p>
          </div>

          <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed border-[#DDD5BF] hover:border-brand cursor-pointer text-center bg-white">
            {proofDataUrl ? (
              <img
                src={proofDataUrl}
                alt="Pratinjau bukti transfer"
                className="max-h-52 rounded-lg object-contain"
              />
            ) : (
              <>
                <Upload className="w-6 h-6 text-brand" />
                <span className="font-bold text-[#14251B]">Pilih Foto Bukti Transfer</span>
                <span className="text-[#687B70]">Format JPG, PNG, atau screenshot m-banking</span>
              </>
            )}
            <input type="file" accept="image/*" onChange={handleFileProof} className="hidden" />
          </label>

          <div>
            <label className="block text-[#485C50] font-medium mb-1">Catatan (Opsional)</label>
            <input
              value={proofNote}
              onChange={(e) => setProofNote(e.target.value)}
              placeholder="Contoh: Transfer a.n. Hendra Wijaya"
              className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setUploadBill(null)}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] text-[#485C50] font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold"
            >
              Kirim untuk Verifikasi
            </button>
          </div>
        </form>
      </Modal>

      <SyncDrawer open={syncOpen} onClose={() => setSyncOpen(false)} />
    </div>
  );
};
