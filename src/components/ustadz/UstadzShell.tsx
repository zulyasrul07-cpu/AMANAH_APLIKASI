import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  BookOpenCheck,
  CheckCheck,
  ChevronRight,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Home,
  LogOut,
  MapPin,
  Megaphone,
  Printer,
  QrCode,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { AbsensiLokasi, AttendanceStatus, PayrollRecord, SetoranKategori } from '../../lib/types';
import {
  buildFotoExpiryIso,
  buildGoogleMapsUrl,
  getRemainingPhotoDays,
  isAttendanceApproved,
  isValidSelfieDataUrl,
} from '../../lib/attendancePrivacy';
import {
  currentPeriode,
  formatRupiah,
  formatTanggalIndo,
  generateCertificateNumber,
  getAutoFillSetoran,
  getPeriodeLabel,
  hitungPredikat,
  hitungPredikatSikap,
  todayISO,
  uid,
} from '../../lib/utils';
import { AiNarrativeButton } from '../shared/AiNarrativeButton';
import { AiNarrativeStudio } from '../shared/AiNarrativeStudio';
import { AnnouncementsView } from '../shared/AnnouncementsView';
import { ProfileView } from '../shared/ProfileView';
import {
  GoldWaveFooter,
  HangingLanterns,
  MosqueSilhouette,
  PersonAvatar,
} from '../shared/IslamicDecor';
import { BrandLogo, SyncDrawer, SyncStatusButton } from '../shared/UiPrimitives';
import { QrScannerModal } from './QrScannerModal';
import { SelfieCapturePanel } from './SelfieCapturePanel';
import { TeacherSettingsView } from './TeacherSettingsView';
import { LoginScreen } from '../auth/LoginScreen';

type UstadzTab =
  | 'beranda'
  | 'absensi'
  | 'mengajar'
  | 'setoran'
  | 'raport'
  | 'gaji'
  | 'narasi_ai'
  | 'pengaturan'
  | 'profil'
  | 'pengumuman';

const VALID_USTADZ_TABS = new Set<string>([
  'beranda',
  'absensi',
  'mengajar',
  'setoran',
  'raport',
  'gaji',
  'narasi_ai',
  'pengaturan',
  'profil',
  'pengumuman',
]);

const DESKTOP_NAV = [
  { id: 'beranda', label: 'Beranda', icon: Home },
  { id: 'absensi', label: 'Absensi', icon: ClipboardCheck },
  { id: 'mengajar', label: 'Mengajar', icon: UserCheck },
  { id: 'setoran', label: 'Setoran', icon: BookOpenCheck },
  { id: 'raport', label: 'Raport', icon: Award },
  { id: 'narasi_ai', label: 'Narasi AI', icon: Sparkles },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  { id: 'profil', label: 'Profil', icon: User },
] as const;

const MOBILE_NAV = [
  { id: 'beranda', label: 'Beranda', icon: Home },
  { id: 'absensi', label: 'Absensi', icon: ClipboardCheck },
  { id: 'setoran', label: 'Setoran', icon: BookOpenCheck },
  { id: 'pengaturan', label: 'Atur', icon: Settings },
  { id: 'profil', label: 'Profil', icon: User },
] as const;

export const UstadzShell: React.FC = () => {
  const { db, currentUser, updateDb, openPrint, notify, logout } = useApp();
  const [tab, setTab] = useState<UstadzTab>('beranda');
  const [syncOpen, setSyncOpen] = useState(false);

  const myUstadzId = currentUser?.refId || db?.ustadz[0]?.id || '';
  const myUstadz = db?.ustadz.find((u) => u.id === myUstadzId);
  const myClasses = db?.kelas.filter((k) => k.ustadzId === myUstadzId) || [];

  const [selectedKelas, setSelectedKelas] = useState<string>(
    myClasses[0]?.id || db?.kelas[0]?.id || ''
  );
  const [absDate, setAbsDate] = useState(todayISO());
  const [qrOpen, setQrOpen] = useState(false);

  // Mengajar & Badal state
  const [teachDate, setTeachDate] = useState(todayISO());
  const [teachKelas, setTeachKelas] = useState(myClasses[0]?.id || db?.kelas[0]?.id || '');
  const [teachSesi, setTeachSesi] = useState(1);
  const [isBadal, setIsBadal] = useState(false);
  const [digantikanId, setDigantikanId] = useState(
    db?.ustadz.find((u) => u.id !== myUstadzId)?.id || ''
  );
  const [materi, setMateri] = useState('');
  const [teachMode, setTeachMode] = useState<'swafoto' | 'manual'>('swafoto');
  const [teachPhoto, setTeachPhoto] = useState('');
  const [teachLocation, setTeachLocation] = useState<AbsensiLokasi | null>(null);

  // Setoran Hafalan state
  const [setSantriId, setSetSantriId] = useState(db?.santri[0]?.id || '');
  const [setKategori, setSetKategori] = useState<SetoranKategori>('Ziyadah');
  const [setJuz, setSetJuz] = useState(30);
  const [setSurat, setSetSurat] = useState('');
  const [setAyat, setSetAyat] = useState('');
  const [setRefLast, setSetRefLast] = useState<string | undefined>(undefined);
  const [kelancaran, setKelancaran] = useState(88);
  const [tajwid, setTajwid] = useState(86);
  const [makhraj, setMakhraj] = useState(87);
  const [setCatatan, setSetCatatan] = useState('');

  // Raport & Ujian state
  const [rapSantriId, setRapSantriId] = useState(db?.santri[0]?.id || '');
  const [rapBulanan, setRapBulanan] = useState(85);
  const [rapSemester, setRapSemester] = useState(88);
  const [rapSikap, setRapSikap] = useState(90);
  const [rapCatatan, setRapCatatan] = useState('');
  const [rapStatus, setRapStatus] = useState<'proses' | 'lulus' | 'mengulang'>('proses');
  const [rapKomponenScores, setRapKomponenScores] = useState<Record<string, number>>({});

  // Auto-fill lanjutan whenever santri or kategori changes
  useEffect(() => {
    if (!db || !setSantriId) return;
    const suggestion = getAutoFillSetoran(db.setoran, setSantriId, setKategori);
    setSetJuz(suggestion.juz);
    setSetSurat(suggestion.suratAtauJilid);
    setSetAyat(suggestion.ayatAtauHalaman);
    setSetRefLast(suggestion.referensiTerakhir);
  }, [db, setSantriId, setKategori]);

  // Load existing exam draft when selected santri changes
  useEffect(() => {
    if (!db || !rapSantriId) return;
    const existing = db.nilaiUjian.find(
      (n) => n.santriId === rapSantriId && n.semester === db.settings.semesterAktif
    );
    if (existing) {
      setRapBulanan(existing.ujianBulanan);
      setRapSemester(existing.ujianSemester);
      setRapSikap(existing.nilaiSikap);
      setRapCatatan(existing.catatanUstadz);
      setRapStatus(existing.statusLulus);
    } else {
      setRapBulanan(85);
      setRapSemester(86);
      setRapSikap(90);
      setRapCatatan('');
      setRapStatus('proses');
    }

    const customRows = (db.nilaiKomponen || []).filter(
      (n) => n.santriId === rapSantriId && n.semester === db.settings.semesterAktif
    );
    const nextMap: Record<string, number> = {};
    customRows.forEach((r) => {
      nextMap[r.komponenId] = r.nilai;
    });
    setRapKomponenScores(nextMap);
  }, [db, rapSantriId]);

  const activeTab: UstadzTab = VALID_USTADZ_TABS.has(tab) ? tab : 'beranda';

  useEffect(() => {
    if (!VALID_USTADZ_TABS.has(tab)) {
      setTab('beranda');
    }
  }, [tab]);

  if (!db || !currentUser) return <LoginScreen />;

  const classSantri = db.santri.filter((s) => s.kelasId === selectedKelas);
  const today = todayISO();
  const managedClassIds = new Set(myClasses.map((k) => k.id));
  const mySantriList =
    myClasses.length > 0
      ? db.santri.filter((s) => managedClassIds.has(s.kelasId))
      : db.santri;
  const hadirTodayCount = db.absensiSantri.filter(
    (a) =>
      a.tanggal === today &&
      a.status === 'H' &&
      mySantriList.some((s) => s.id === a.santriId)
  ).length;
  const hadirPct =
    mySantriList.length > 0 ? Math.round((hadirTodayCount / mySantriList.length) * 100) : 0;

  const getAttendance = (santriId: string) =>
    db.absensiSantri.find((a) => a.santriId === santriId && a.tanggal === absDate);

  const setAttendance = (
    santriId: string,
    status: AttendanceStatus,
    metode: 'manual' | 'qr' = 'manual',
    keterangan?: string
  ) => {
    const st = db.santri.find((s) => s.id === santriId);
    updateDb(
      (prev) => {
        const exists = prev.absensiSantri.find(
          (a) => a.santriId === santriId && a.tanggal === absDate
        );
        const record = {
          id: exists?.id || uid('abs'),
          tanggal: absDate,
          kelasId: st?.kelasId || selectedKelas,
          santriId,
          status,
          keterangan: keterangan ?? exists?.keterangan ?? '',
          metode,
          dicatatOleh: myUstadzId,
        };
        const nextAbs = exists
          ? prev.absensiSantri.map((a) => (a.id === exists.id ? record : a))
          : [record, ...prev.absensiSantri];
        return { ...prev, absensiSantri: nextAbs };
      },
      {
        action: 'update',
        entity: 'Absensi Santri',
        summary: `Absen ${st?.nama}: ${status} (${metode === 'qr' ? 'QR' : 'manual'})`,
      }
    );
  };

  const markAllPresent = () => {
    updateDb(
      (prev) => {
        const nextAbs = [...prev.absensiSantri];
        classSantri.forEach((s) => {
          const idx = nextAbs.findIndex((a) => a.santriId === s.id && a.tanggal === absDate);
          const rec = {
            id: idx >= 0 ? nextAbs[idx].id : uid('abs'),
            tanggal: absDate,
            kelasId: selectedKelas,
            santriId: s.id,
            status: 'H' as const,
            keterangan: idx >= 0 ? nextAbs[idx].keterangan : '',
            metode: 'manual' as const,
            dicatatOleh: myUstadzId,
          };
          if (idx >= 0) nextAbs[idx] = rec;
          else nextAbs.unshift(rec);
        });
        return { ...prev, absensiSantri: nextAbs };
      },
      {
        action: 'batch',
        entity: 'Absensi Santri',
        summary: `Semua Hadir (${classSantri.length} santri) tgl ${absDate}`,
      }
    );
    notify(`${classSantri.length} santri ditandai Hadir.`);
  };

  const handleQrScan = (code: string) => {
    const clean = code.trim().toLowerCase();
    const found = db.santri.find(
      (s) =>
        s.nis.trim().toLowerCase() === clean ||
        s.id.trim().toLowerCase() === clean
    );
    if (!found) {
      notify(`Kode kartu "${code.trim()}" tidak ditemukan.`, 'error');
      return null;
    }
    setAttendance(found.id, 'H', 'qr', 'Scan kartu QR');
    notify(`✅ ${found.nama} - Tercatat Hadir`, 'success');
    return found;
  };

  const handleCheckInMengajar = (e: React.FormEvent) => {
    e.preventDefault();
    if (teachMode === 'swafoto' && !teachPhoto) {
      notify('Ambil swafoto terlebih dahulu untuk mengajukan absen swafoto & lokasi.', 'warning');
      return;
    }
    const nowIso = new Date().toISOString();
    const waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const useSelfie = teachMode === 'swafoto' && isValidSelfieDataUrl(teachPhoto);

    updateDb(
      (prev) => ({
        ...prev,
        absensiUstadz: [
          {
            id: uid('au'),
            tanggal: teachDate,
            ustadzId: myUstadzId,
            kelasId: teachKelas,
            jumlahSesi: Number(teachSesi) || 1,
            isBadal,
            ustadzDigantikanId: isBadal ? digantikanId : undefined,
            materi: materi.trim() || 'Pembelajaran Al-Qur’an Harian',
            waktuCheckIn: waktu,
            metode: useSelfie ? 'swafoto' : 'manual',
            statusVerifikasi: 'menunggu',
            swafotoDataUrl: useSelfie ? teachPhoto : undefined,
            lokasi: teachLocation || undefined,
            diajukanPada: nowIso,
            fotoExpiredAt: useSelfie ? buildFotoExpiryIso() : undefined,
          },
          ...prev.absensiUstadz,
        ],
      }),
      {
        action: 'create',
        entity: isBadal ? 'Pengajuan Absen Badal' : 'Pengajuan Absen Mengajar',
        summary: `${myUstadz?.nama || 'Ustadz'} mengajukan absen ${useSelfie ? 'swafoto & lokasi' : 'manual'} (${teachSesi} sesi)`,
      }
    );
    setMateri('');
    setTeachPhoto('');
    setTeachLocation(null);
    notify(
      useSelfie
        ? 'Pengajuan absen swafoto & lokasi terkirim! Menunggu persetujuan Admin.'
        : 'Pengajuan absen mengajar terkirim! Menunggu persetujuan Admin.',
      'success'
    );
  };

  const avgScore = Math.round((kelancaran + tajwid + makhraj) / 3);
  const autoPredikat = hitungPredikat(avgScore);

  const handleSaveSetoran = (e: React.FormEvent) => {
    e.preventDefault();
    const st = db.santri.find((s) => s.id === setSantriId);
    if (!st) return;

    updateDb(
      (prev) => ({
        ...prev,
        setoran: [
          {
            id: uid('set'),
            tanggal: todayISO(),
            santriId: setSantriId,
            ustadzId: myUstadzId,
            kategori: setKategori,
            juz: setKategori === "Iqra'" ? 0 : Number(setJuz) || 30,
            suratAtauJilid: setSurat.trim(),
            ayatAtauHalaman: setAyat.trim(),
            kelancaran,
            tajwid,
            makhraj,
            rataRata: avgScore,
            predikat: autoPredikat,
            catatan: setCatatan.trim(),
          },
          ...prev.setoran,
        ],
      }),
      {
        action: 'create',
        entity: 'Setoran Hafalan',
        summary: `${st.nama} — ${setKategori} ${setSurat} (${autoPredikat})`,
      }
    );
    setSetCatatan('');
    notify(`Setoran ${st.nama} tersimpan (${avgScore} · ${autoPredikat}).`);
  };

  const handleSaveRaport = (e: React.FormEvent) => {
    e.preventDefault();
    const st = db.santri.find((s) => s.id === rapSantriId);
    if (!st) return;

    const semester = db.settings.semesterAktif;
    updateDb(
      (prev) => {
        const existing = prev.nilaiUjian.find(
          (n) => n.santriId === rapSantriId && n.semester === semester
        );
        const certCount = prev.nilaiUjian.filter((n) => Boolean(n.nomorSertifikat)).length;
        const nomorSertifikat =
          rapStatus === 'lulus'
            ? existing?.nomorSertifikat || generateCertificateNumber(certCount)
            : existing?.nomorSertifikat;

        const record = {
          id: existing?.id || uid('nil'),
          santriId: rapSantriId,
          semester,
          ujianBulanan: Number(rapBulanan),
          ujianSemester: Number(rapSemester),
          nilaiSikap: Number(rapSikap),
          predikatSikap: hitungPredikatSikap(Number(rapSikap)),
          catatanUstadz: rapCatatan.trim(),
          statusLulus: rapStatus,
          nomorSertifikat,
          tanggalLulus: rapStatus === 'lulus' ? existing?.tanggalLulus || todayISO() : undefined,
          updatedAt: todayISO(),
        };

        const nextNilai = existing
          ? prev.nilaiUjian.map((n) => (n.id === existing.id ? record : n))
          : [record, ...prev.nilaiUjian];

        // Save custom komponen nilai scores configured in Pengaturan Guru
        const nextKomponen = (prev.nilaiKomponen || []).filter(
          (rk) => !(rk.santriId === rapSantriId && rk.semester === semester)
        );
        (prev.komponenNilai || []).forEach((k) => {
          const val = rapKomponenScores[k.id];
          if (typeof val === 'number' && !Number.isNaN(val)) {
            nextKomponen.push({
              id: uid('nkp'),
              santriId: rapSantriId,
              semester,
              komponenId: k.id,
              nilai: Math.max(0, Math.min(100, val)),
              updatedAt: todayISO(),
            });
          }
        });

        return { ...prev, nilaiUjian: nextNilai, nilaiKomponen: nextKomponen };
      },
      {
        action: 'update',
        entity: 'Raport & Ujian',
        summary: `Nilai ujian ${st.nama} (${rapStatus === 'lulus' ? 'Lulus & Sertifikat Terbit' : 'Diperbarui'})`,
      }
    );
    notify(
      rapStatus === 'lulus'
        ? `Nilai disimpan & Nomor Sertifikat otomatis diterbitkan untuk ${st.nama}.`
        : `Draf Raport ${st.nama} berhasil disimpan.`
    );
  };

  // Personal Payroll Calculation (manual gaji pokok & tunjangan default 0)
  const curPer = currentPeriode();
  const myTeachLogs = db.absensiUstadz
    .filter((a) => a.ustadzId === myUstadzId)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  const myMonthLogs = myTeachLogs.filter((a) => a.tanggal.startsWith(curPer));
  const myApprovedMonthLogs = myMonthLogs.filter((a) => isAttendanceApproved(a));
  const mySesiMengajar = myApprovedMonthLogs
    .filter((a) => !a.isBadal)
    .reduce((acc, a) => acc + a.jumlahSesi, 0);
  const mySesiBadal = myApprovedMonthLogs
    .filter((a) => a.isBadal)
    .reduce((acc, a) => acc + a.jumlahSesi, 0);

  const savedPayroll = db.payroll.find(
    (p) => p.ustadzId === myUstadzId && p.periode === curPer
  );
  const myPayroll: PayrollRecord = savedPayroll || {
    id: `pyr_${myUstadzId}_${curPer}`,
    ustadzId: myUstadzId,
    periode: curPer,
    bulanLabel: getPeriodeLabel(curPer),
    sesiMengajar: mySesiMengajar,
    honorPerSesi: db.settings.honorPerSesi,
    sesiBadal: mySesiBadal,
    honorBadal: db.settings.honorBadal,
    gajiPokok: 0,
    tunjangan: 0,
    bonus: 0,
    potongan: 0,
    totalDiterima:
      mySesiMengajar * db.settings.honorPerSesi +
      mySesiBadal * db.settings.honorBadal,
    status: 'draf',
  };

  const rapLogs = db.setoran.filter((l) => l.santriId === rapSantriId);
  const rapAvgHarian =
    rapLogs.length > 0
      ? Math.round(rapLogs.reduce((acc, l) => acc + l.rataRata, 0) / rapLogs.length)
      : 0;
  const rapAbs = db.absensiSantri.filter((a) => a.santriId === rapSantriId);
  const rapNilaiRec = db.nilaiUjian.find(
    (n) => n.santriId === rapSantriId && n.semester === db.settings.semesterAktif
  );

  const pageTitle: Record<UstadzTab, string> = {
    beranda: 'Ustadz/Ustadzah',
    absensi: 'Absensi Santri',
    mengajar: 'Absen Mengajar',
    setoran: 'Hafalan & Tilawah',
    raport: 'Raport & Ujian',
    gaji: 'Slip Gaji Saya',
    narasi_ai: 'Studio Narasi AI',
    pengaturan: 'Pengaturan Guru',
    profil: 'Profil Saya',
    pengumuman: 'Pengumuman',
  };

  const quickActions = [
    {
      id: 'absensi' as const,
      label: 'Absensi',
      desc: 'Cepat & Scan QR',
      bg: 'bg-[#E6F0FC]',
      color: 'text-[#2563EB]',
      icon: ClipboardCheck,
    },
    {
      id: 'setoran' as const,
      label: 'Hafalan & Tilawah',
      desc: 'Auto-fill lanjutan',
      bg: 'bg-[#E7F4EC]',
      color: 'text-[#0A5828]',
      icon: BookOpenCheck,
    },
    {
      id: 'raport' as const,
      label: 'Raport & Ujian',
      desc: 'Nilai & sertifikat',
      bg: 'bg-[#EFEAFB]',
      color: 'text-[#7C3AED]',
      icon: Award,
    },
    {
      id: 'mengajar' as const,
      label: 'Absen Mengajar',
      desc: 'Reguler & Badal',
      bg: 'bg-[#FDF4DC]',
      color: 'text-[#B5891B]',
      icon: UserCheck,
    },
  ];

  const announcementCount = (db.pengumuman || []).length;

  return (
    <div className="min-h-screen bg-[#F8F5EB] pb-24 lg:pb-10 no-print">
      {/* Deep Emerald Sticky Header */}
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
            <p className="text-sm font-bold truncate leading-tight">
              {pageTitle[activeTab]}
            </p>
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
        {/* TAB 0: BERANDA USTADZ (Matching Reference Ustadz/Ustadzah Screen) */}
        {activeTab === 'beranda' && (
          <div className="space-y-5">
            {/* Profile Card */}
            <div className="bg-white border border-[#E6DFCD] rounded-3xl p-4 sm:p-5 flex items-center gap-4 islamic-card-shadow">
              <PersonAvatar
                name={myUstadz?.nama || currentUser.nama}
                gender={myUstadz?.jenisKelamin || 'L'}
                role="ustadz"
                size="lg"
                photoUrl={currentUser.fotoDataUrl}
              />
              <div className="min-w-0 flex-1">
                <h1 className="text-lg font-bold text-[#14251B] truncate">
                  {myUstadz?.nama || currentUser.nama}
                </h1>
                <p className="text-xs text-[#687B70] mt-0.5">
                  {myUstadz?.jabatan || 'Pengajar TPQ'} ·{' '}
                  <span className="font-mono">{myUstadz?.nip || '-'}</span>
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

            {/* Deep Emerald Kegiatan Mengajar Hero Card */}
            <div className="relative overflow-hidden islamic-hero-gradient rounded-3xl p-5 sm:p-6 text-white islamic-card-shadow">
              <HangingLanterns className="absolute right-4 -top-1 w-24 h-20 opacity-85 pointer-events-none" />
              <MosqueSilhouette
                color="#D4A72C"
                className="absolute right-0 bottom-0 w-56 h-20 opacity-[0.18] pointer-events-none"
              />
              <div className="relative z-10 max-w-md space-y-2">
                <h2 className="text-base sm:text-lg font-bold text-[#FDE68A]">
                  Kegiatan Mengajar
                </h2>
                <div className="text-xs sm:text-sm space-y-1 text-[#F4FBF6]">
                  <p className="flex">
                    <span className="w-32 text-[#CBE6D4]">Kelas</span>
                    <span className="font-semibold">
                      : {myClasses.length > 0 ? myClasses.map((k) => k.nama).join(', ') : 'Semua Kelas'}
                    </span>
                  </p>
                  <p className="flex">
                    <span className="w-32 text-[#CBE6D4]">Jumlah Santri</span>
                    <span className="font-semibold font-mono">: {mySantriList.length} Santri</span>
                  </p>
                  <p className="flex">
                    <span className="w-32 text-[#CBE6D4]">Hadir Hari Ini</span>
                    <span className="font-semibold font-mono">
                      : {hadirTodayCount} ({hadirPct}%)
                    </span>
                  </p>
                </div>
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('absensi')}
                    className="px-4 py-2 rounded-full bg-[#D4A72C] hover:bg-[#B5891B] text-[#14251B] text-xs font-bold cursor-pointer"
                  >
                    Mulai Absensi
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrOpen(true)}
                    className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Scan QR
                  </button>
                </div>
              </div>
            </div>

            {/* 2x2 Big Soft-Tinted Action Grid */}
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

            {/* Clean Chevron List Card */}
            <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow divide-y divide-[#F0EAD8]">
              <button
                type="button"
                onClick={() => setTab('narasi_ai')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 bg-[#FCF8EB]/80 hover:bg-[#F9F0D3]/70 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FDF4DC] border border-[#D4A72C]/45 text-[#B47A12] flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#14251B]">Studio Narasi AI</p>
                    <p className="text-[11px] text-[#687B70]">
                      Susun catatan raport, evaluasi setoran, materi mengajar &amp; pengumuman otomatis
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#B47A12]" />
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
                      {announcementCount} informasi terbaru dari lembaga
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#687B70]" />
              </button>
              <button
                type="button"
                onClick={() => setTab('gaji')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#FCF9F0] text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#E7F4EC] text-[#0A5828] flex items-center justify-center">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#14251B]">Slip Gaji Saya</p>
                    <p className="text-[11px] text-[#687B70]">
                      {myPayroll.bulanLabel} · {mySesiMengajar} sesi reguler, {mySesiBadal} badal
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#687B70]" />
              </button>
              <button
                type="button"
                onClick={() => setTab('pengaturan')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#FCF9F0] text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#EFEAFB] text-[#7C3AED] flex items-center justify-center">
                    <Settings className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#14251B]">Pengaturan Guru</p>
                    <p className="text-[11px] text-[#687B70]">
                      Kelola mapel ({(db.mapel || []).length}), kalender ({(db.kalenderPendidikan || []).length}) &amp; komponen nilai ({(db.komponenNilai || []).length})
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

        {/* TAB 1: ABSENSI SANTRI CEPAT */}
        {tab === 'absensi' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-[#14251B]">Absensi Santri Cepat</h1>
                <p className="text-xs text-[#687B70]">
                  Tersimpan otomatis secara offline &amp; siap scan kartu QR
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="h-11 px-5 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  Scan Kartu QR
                </button>
                <button
                  type="button"
                  onClick={markAllPresent}
                  className="h-11 px-5 rounded-full bg-white border border-[#DDD5BF] hover:border-brand text-[#14251B] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <CheckCheck className="w-4 h-4 text-[#15803D]" />
                  Semua Hadir
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={selectedKelas}
                onChange={(e) => setSelectedKelas(e.target.value)}
                className="h-11 px-4 rounded-2xl bg-white border border-[#E6DFCD] text-sm font-medium text-[#14251B]"
              >
                {db.kelas.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={absDate}
                onChange={(e) => setAbsDate(e.target.value)}
                className="h-11 px-4 rounded-2xl bg-white border border-[#E6DFCD] text-sm font-mono"
              />
            </div>

            <div className="bg-white border border-[#E6DFCD] rounded-3xl divide-y divide-[#F0EAD8] overflow-hidden islamic-card-shadow">
              {classSantri.map((st) => {
                const rec = getAttendance(st.id);
                const status = rec?.status;
                return (
                  <div
                    key={st.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PersonAvatar name={st.nama} gender={st.jenisKelamin} role="santri" size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#14251B] truncate">{st.nama}</p>
                        <p className="text-xs text-[#687B70] font-mono">
                          {st.nis}
                          {rec?.metode === 'qr' ? ' · Hadir via QR' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-2 sm:w-64 shrink-0">
                      {(
                        [
                          { code: 'H', label: 'Hadir', active: 'bg-[#15803D] text-white border-[#15803D]' },
                          { code: 'I', label: 'Izin', active: 'bg-[#B45309] text-white border-[#B45309]' },
                          { code: 'S', label: 'Sakit', active: 'bg-[#1D4ED8] text-white border-[#1D4ED8]' },
                          { code: 'A', label: 'Alfa', active: 'bg-[#DC2626] text-white border-[#DC2626]' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => setAttendance(st.id, opt.code, 'manual')}
                          className={`min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer ${
                            status === opt.code
                              ? opt.active
                              : 'bg-[#FAF7EE] border-[#E6DFCD] text-[#485C50] hover:bg-white'
                          }`}
                          title={opt.label}
                        >
                          {opt.code}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: ABSENSI MENGAJAR & BADAL */}
        {tab === 'mengajar' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleCheckInMengajar}
              className="lg:col-span-6 bg-white border border-[#E6DFCD] rounded-3xl p-5 space-y-4 islamic-card-shadow"
            >
              <div>
                <h2 className="text-lg font-bold text-[#14251B]">Check-in Mengajar &amp; Badal</h2>
                <p className="text-xs text-[#687B70] mt-0.5">
                  Honor sesi otomatis terhitung pada slip gaji bulanan Anda
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[#485C50] font-medium mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={teachDate}
                    onChange={(e) => setTeachDate(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#485C50] font-medium mb-1">Jumlah Sesi</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={teachSesi}
                    onChange={(e) => setTeachSesi(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block text-[#485C50] font-medium mb-1">Kelas yang Diajar</label>
                <select
                  value={teachKelas}
                  onChange={(e) => setTeachKelas(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF] bg-white"
                >
                  {db.kelas.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama}
                    </option>
                  ))}
                </select>
              </div>

              {/* Badal Toggle */}
              <div className="p-3.5 rounded-2xl bg-[#FDF4DC]/60 border border-[#EFE0B4] space-y-3">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isBadal}
                    onChange={(e) => setIsBadal(e.target.checked)}
                    className="w-5 h-5 accent-[var(--brand)] rounded"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-[#14251B]">
                      Absen sebagai Badal (Guru Pengganti)
                    </p>
                    <p className="text-[#687B70]">
                      Honor sesi badal ({formatRupiah(db.settings.honorBadal)}/sesi) masuk ke Anda
                    </p>
                  </div>
                </label>

                {isBadal && (
                  <div className="text-xs">
                    <label className="block text-[#485C50] font-medium mb-1">
                      Menggantikan Ustadz/ah
                    </label>
                    <select
                      value={digantikanId}
                      onChange={(e) => setDigantikanId(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF] bg-white"
                    >
                      {db.ustadz
                        .filter((u) => u.id !== myUstadzId)
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.nama}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="text-xs">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-[#485C50] font-medium">Materi / Catatan Pertemuan</label>
                  <AiNarrativeButton
                    kind="absensi_materi"
                    context={{
                      namaTpq: db.settings.namaTpq,
                      kelas: db.kelas.find((k) => k.id === teachKelas)?.nama || '-',
                      tingkat: db.kelas.find((k) => k.id === teachKelas)?.tingkat || '-',
                      tanggal: formatTanggalIndo(teachDate),
                      jumlahSesi: teachSesi,
                      jenisPertemuan: isBadal ? 'Badal (Pengganti)' : 'Reguler',
                      menggantikan: isBadal
                        ? db.ustadz.find((u) => u.id === digantikanId)?.nama
                        : undefined,
                    }}
                    hint={materi}
                    label="Susun AI"
                    onGenerated={(text) => setMateri(text)}
                    onSuccess={() => notify('Deskripsi materi pertemuan disusun dengan AI.')}
                    onError={(msg) => notify(msg, 'error')}
                  />
                </div>
                <input
                  value={materi}
                  onChange={(e) => setMateri(e.target.value)}
                  placeholder="Contoh: Murajaah Juz 30 & Tajwid Idgham"
                  className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF]"
                />
              </div>

              {/* Mode Selection: Swafoto + GPS (Recommended) vs Manual */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#EFEAD8] rounded-full text-xs">
                <button
                  type="button"
                  onClick={() => setTeachMode('swafoto')}
                  className={`h-9 rounded-full font-semibold cursor-pointer ${
                    teachMode === 'swafoto' ? 'bg-brand text-white shadow-xs' : 'text-[#485C50]'
                  }`}
                >
                  Swafoto &amp; Lokasi HP
                </button>
                <button
                  type="button"
                  onClick={() => setTeachMode('manual')}
                  className={`h-9 rounded-full font-semibold cursor-pointer ${
                    teachMode === 'manual' ? 'bg-brand text-white shadow-xs' : 'text-[#485C50]'
                  }`}
                >
                  Pengajuan Manual
                </button>
              </div>

              {teachMode === 'swafoto' && (
                <SelfieCapturePanel
                  photo={teachPhoto}
                  location={teachLocation}
                  onPhotoChange={setTeachPhoto}
                  onLocationChange={setTeachLocation}
                  teacherName={myUstadz?.nama || currentUser.nama}
                />
              )}

              <button
                type="submit"
                className="w-full h-12 rounded-full bg-brand hover:bg-brand-hover text-white text-sm font-semibold shadow-xs cursor-pointer"
              >
                {teachMode === 'swafoto'
                  ? isBadal
                    ? 'Ajukan Absen Badal (Swafoto & Lokasi)'
                    : 'Ajukan Absen Mengajar (Swafoto & Lokasi)'
                  : isBadal
                  ? 'Ajukan Absen Badal Manual'
                  : 'Ajukan Absen Mengajar Manual'}
              </button>
            </form>

            <div className="lg:col-span-6 bg-white border border-[#E6DFCD] rounded-3xl p-5 islamic-card-shadow">
              <h3 className="text-sm font-bold text-[#14251B] mb-3">
                Riwayat Kehadiran Mengajar ({myTeachLogs.length})
              </h3>
              <div className="divide-y divide-[#F0EAD8] max-h-[620px] overflow-y-auto">
                {myTeachLogs.map((log) => {
                  const kls = db.kelas.find((k) => k.id === log.kelasId);
                  const rep = log.ustadzDigantikanId
                    ? db.ustadz.find((u) => u.id === log.ustadzDigantikanId)?.nama
                    : null;
                  const verStatus = log.statusVerifikasi ?? 'disetujui';
                  const hasPhoto = Boolean(log.swafotoDataUrl && isValidSelfieDataUrl(log.swafotoDataUrl));
                  const remDays = getRemainingPhotoDays(log);

                  return (
                    <div key={log.id} className="py-3 text-xs flex gap-3">
                      {hasPhoto && (
                        <img
                          src={log.swafotoDataUrl}
                          alt="Swafoto kehadiran"
                          className="w-14 h-14 rounded-xl object-cover border border-[#DCEADF] shrink-0"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-[#14251B] truncate">
                            {kls?.nama || '-'} · {log.jumlahSesi} sesi
                          </p>
                          <div className="flex items-center gap-1.5">
                            {verStatus === 'menunggu' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10px] font-semibold">
                                <Clock className="w-3 h-3" />
                                Menunggu
                              </span>
                            ) : verStatus === 'ditolak' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] text-[10px] font-semibold">
                                <XCircle className="w-3 h-3" />
                                Ditolak
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] text-[10px] font-semibold">
                                <CheckCheck className="w-3 h-3" />
                                Disetujui
                              </span>
                            )}
                            <span
                              className={
                                log.isBadal
                                  ? 'text-[#B45309] font-semibold'
                                  : 'text-[#15803D] font-semibold'
                              }
                            >
                              {log.isBadal ? 'Badal' : 'Reguler'}
                            </span>
                          </div>
                        </div>
                        <p className="text-[#485C50] mt-0.5">{log.materi}</p>
                        <p className="text-[#687B70] font-mono mt-0.5">
                          {formatTanggalIndo(log.tanggal)} · {log.waktuCheckIn}
                          {rep ? ` · Menggantikan ${rep}` : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-2.5 mt-1 text-[10.5px]">
                          {log.lokasi && (
                            <a
                              href={buildGoogleMapsUrl(log.lokasi.lat, log.lokasi.lng)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-brand font-semibold hover:underline"
                            >
                              <MapPin className="w-3 h-3" />
                              Lokasi GPS
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {hasPhoto && remDays !== null && (
                            <span className="inline-flex items-center gap-1 text-[#065F46]">
                              <ShieldCheck className="w-3 h-3" />
                              Foto auto-hapus {remDays} hari lagi
                            </span>
                          )}
                          {log.fotoDihapusOtomatis && (
                            <span className="text-[#687B70]">Foto telah dihapus (&gt;90 hari)</span>
                          )}
                        </div>
                        {verStatus === 'ditolak' && log.catatanAdmin && (
                          <p className="mt-1 text-[11px] text-[#991B1B] bg-[#FEF2F2] rounded-lg px-2 py-1">
                            Alasan: {log.catatanAdmin}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SETORAN HAFALAN (1-KLIK + AUTO-FILL LANJUTAN) */}
        {tab === 'setoran' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleSaveSetoran}
              className="lg:col-span-6 bg-white border border-[#E6DFCD] rounded-3xl p-5 space-y-4 islamic-card-shadow"
            >
              <div>
                <h2 className="text-lg font-bold text-[#14251B]">Setoran Hafalan &amp; Tilawah</h2>
                <p className="text-xs text-[#687B70] mt-0.5">
                  Auto-fill lanjutan Juz, Surat/Jilid, dan Ayat/Halaman dari setoran terakhir
                </p>
              </div>

              <div className="text-xs">
                <label className="block text-[#485C50] font-medium mb-1">Pilih Santri</label>
                <select
                  value={setSantriId}
                  onChange={(e) => setSetSantriId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF] bg-white font-semibold"
                >
                  {db.santri.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama} ({db.kelas.find((k) => k.id === s.kelasId)?.nama || ''})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 bg-[#EFEAD8] rounded-full">
                {(['Ziyadah', 'Murajaah', 'Tilawah', "Iqra'"] as const).map((kat) => (
                  <button
                    key={kat}
                    type="button"
                    onClick={() => setSetKategori(kat)}
                    className={`min-h-[38px] rounded-full text-xs font-semibold cursor-pointer ${
                      setKategori === kat
                        ? 'bg-brand text-white shadow-xs'
                        : 'text-[#485C50] hover:text-[#14251B]'
                    }`}
                  >
                    {kat}
                  </button>
                ))}
              </div>

              {setRefLast && (
                <p className="text-xs text-[#485C50] bg-[#E7F4EC] border border-[#CBE6D4] px-3.5 py-2.5 rounded-2xl">
                  Setoran terakhir: <strong className="text-[#0A5828]">{setRefLast}</strong> — kolom di bawah otomatis terisi lanjutannya.
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {setKategori !== "Iqra'" && (
                  <div>
                    <label className="block text-[#485C50] font-medium mb-1">Juz</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={setJuz}
                      onChange={(e) => setSetJuz(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                    />
                  </div>
                )}
                <div className={setKategori === "Iqra'" ? 'sm:col-span-2' : ''}>
                  <label className="block text-[#485C50] font-medium mb-1">
                    {setKategori === "Iqra'" ? 'Jilid Iqra’' : 'Surat'}
                  </label>
                  <input
                    value={setSurat}
                    onChange={(e) => setSetSurat(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#485C50] font-medium mb-1">
                    {setKategori === "Iqra'" ? 'Halaman' : 'Ayat'}
                  </label>
                  <input
                    value={setAyat}
                    onChange={(e) => setSetAyat(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF]"
                    required
                  />
                </div>
              </div>

              {/* Skor Kelancaran, Tajwid, Makhraj */}
              <div className="space-y-3 pt-2 border-t border-[#F0EAD8] text-xs">
                {[
                  { label: 'Kelancaran', value: kelancaran, set: setKelancaran },
                  { label: 'Tajwid', value: tajwid, set: setTajwid },
                  { label: 'Makhraj', value: makhraj, set: setMakhraj },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-3">
                    <span className="w-24 font-medium text-[#485C50]">{item.label}</span>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      value={item.value}
                      onChange={(e) => item.set(Number(e.target.value))}
                      className="flex-1 accent-[var(--brand)]"
                    />
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={item.value}
                      onChange={(e) => item.set(Math.max(1, Math.min(100, Number(e.target.value))))}
                      className="w-16 h-9 px-2 rounded-lg border border-[#DDD5BF] text-center font-mono font-bold"
                    />
                  </div>
                ))}
              </div>

              {/* Emerald Progress & Auto Predikat Card matching reference Hafalan screen */}
              <div className="p-4 rounded-2xl bg-[#FAF7EE] border border-[#E6DFCD] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#485C50] font-medium">Rata-Rata &amp; Predikat Otomatis</span>
                  <span className="text-sm font-bold text-brand font-mono">
                    {avgScore}% · {autoPredikat}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#E6DFCD] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0A5828] to-[#1F7A3E] transition-all duration-300"
                    style={{ width: `${avgScore}%` }}
                  />
                </div>
              </div>

              <div className="text-xs">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-[#485C50] font-medium">Catatan Pembimbing</label>
                  <AiNarrativeButton
                    kind="setoran_catatan"
                    context={{
                      santri: db.santri.find((s) => s.id === setSantriId)?.nama || 'Santri',
                      kategori: setKategori,
                      juz: setKategori === "Iqra'" ? "Iqra'" : setJuz,
                      suratAtauJilid: setSurat,
                      ayatAtauHalaman: setAyat,
                      nilaiKelancaran: kelancaran,
                      nilaiTajwid: tajwid,
                      nilaiMakhraj: makhraj,
                      rataRata: avgScore,
                      predikat: autoPredikat,
                    }}
                    hint={setCatatan}
                    label="Evaluasi AI"
                    onGenerated={(text) => setSetCatatan(text)}
                    onSuccess={() => notify('Catatan evaluasi setoran disusun dengan AI.')}
                    onError={(msg) => notify(msg, 'error')}
                  />
                </div>
                <input
                  value={setCatatan}
                  onChange={(e) => setSetCatatan(e.target.value)}
                  placeholder="Contoh: Bacaan tartil, pertahankan."
                  className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF]"
                />
              </div>

              <button
                type="submit"
                className="w-full h-12 rounded-full bg-brand hover:bg-brand-hover text-white text-sm font-semibold shadow-xs cursor-pointer"
              >
                Simpan Setoran (1-Klik)
              </button>
            </form>

            <div className="lg:col-span-6 bg-white border border-[#E6DFCD] rounded-3xl p-5 islamic-card-shadow">
              <h3 className="text-sm font-bold text-[#14251B] mb-3">
                Riwayat Setoran Santri Terpilih
              </h3>
              <div className="divide-y divide-[#F0EAD8] max-h-[480px] overflow-y-auto">
                {db.setoran
                  .filter((l) => l.santriId === setSantriId)
                  .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
                  .map((l) => (
                    <div key={l.id} className="py-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#14251B]">
                          {l.kategori} · {l.suratAtauJilid} ({l.ayatAtauHalaman})
                        </span>
                        <span className="font-mono font-bold text-brand">
                          {l.rataRata}
                        </span>
                      </div>
                      <p className="text-[#485C50] mt-0.5">
                        {l.predikat} · K:{l.kelancaran} T:{l.tajwid} M:{l.makhraj}
                      </p>
                      <p className="text-[#687B70] mt-0.5">{formatTanggalIndo(l.tanggal)}</p>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: PENILAIAN UJIAN & RAPORT */}
        {tab === 'raport' && (
          <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 sm:p-6 space-y-5 max-w-3xl islamic-card-shadow">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#14251B]">Penilaian Ujian &amp; Raport</h2>
                <p className="text-xs text-[#687B70]">
                  Semester {db.settings.semesterAktif} · Akumulasi otomatis nilai harian &amp; absensi
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openPrint({
                      type: 'raport',
                      santriId: rapSantriId,
                      semester: db.settings.semesterAktif,
                    })
                  }
                  className="px-4 py-2 rounded-full border border-[#DDD5BF] hover:border-brand text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Raport
                </button>
                {rapNilaiRec?.statusLulus === 'lulus' && (
                  <button
                    type="button"
                    onClick={() =>
                      openPrint({
                        type: 'sertifikat',
                        santriId: rapSantriId,
                        semester: db.settings.semesterAktif,
                      })
                    }
                    className="px-4 py-2 rounded-full bg-brand text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5" />
                    Sertifikat
                  </button>
                )}
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-[#485C50] font-medium mb-1">Pilih Santri</label>
              <select
                value={rapSantriId}
                onChange={(e) => setRapSantriId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF] bg-white font-semibold"
              >
                {db.santri.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama} ({s.nis})
                  </option>
                ))}
              </select>
            </div>

            {/* Auto-accumulated preview */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-4 rounded-2xl bg-[#FAF7EE] border border-[#E6DFCD] text-center text-xs">
              <div>
                <p className="text-[#687B70]">Rata Harian</p>
                <p className="font-mono font-bold text-base text-brand mt-0.5">{rapAvgHarian || '-'}</p>
              </div>
              <div>
                <p className="text-[#687B70]">Hadir</p>
                <p className="font-mono font-bold text-base text-[#15803D] mt-0.5">
                  {rapAbs.filter((a) => a.status === 'H').length}
                </p>
              </div>
              <div>
                <p className="text-[#687B70]">Izin</p>
                <p className="font-mono font-bold text-base text-[#B45309] mt-0.5">
                  {rapAbs.filter((a) => a.status === 'I').length}
                </p>
              </div>
              <div>
                <p className="text-[#687B70]">Sakit</p>
                <p className="font-mono font-bold text-base text-[#1D4ED8] mt-0.5">
                  {rapAbs.filter((a) => a.status === 'S').length}
                </p>
              </div>
              <div>
                <p className="text-[#687B70]">Alfa</p>
                <p className="font-mono font-bold text-base text-[#DC2626] mt-0.5">
                  {rapAbs.filter((a) => a.status === 'A').length}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveRaport} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#485C50] font-medium mb-1">Ujian Bulanan</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={rapBulanan}
                    onChange={(e) => setRapBulanan(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#485C50] font-medium mb-1">Ujian Semester</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={rapSemester}
                    onChange={(e) => setRapSemester(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#485C50] font-medium mb-1">Nilai Sikap / Akhlak</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={rapSikap}
                    onChange={(e) => setRapSikap(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                  />
                </div>
              </div>

              {(db.komponenNilai || []).length > 0 && (
                <div className="p-4 rounded-2xl bg-[#FAF7EE] border border-[#E6DFCD] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#14251B]">
                      Komponen Nilai Kustom ({(db.komponenNilai || []).length})
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab('pengaturan')}
                      className="text-[11px] font-semibold text-brand hover:underline cursor-pointer"
                    >
                      Kelola di Pengaturan Guru
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(db.komponenNilai || []).map((k) => {
                      const mapelName = k.mapelId
                        ? (db.mapel || []).find((m) => m.id === k.mapelId)?.nama
                        : null;
                      return (
                        <div key={k.id}>
                          <label className="block text-[#485C50] font-medium mb-1">
                            {k.nama}{' '}
                            <span className="font-mono text-[10px] text-[#687B70]">
                              (Bobot {k.bobot}%{mapelName ? ` · ${mapelName}` : ''})
                            </span>
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={rapKomponenScores[k.id] ?? ''}
                            placeholder="0–100"
                            onChange={(e) => {
                              const raw = e.target.value;
                              setRapKomponenScores((prev) => {
                                const next = { ...prev };
                                if (raw === '') delete next[k.id];
                                else next[k.id] = Number(raw);
                                return next;
                              });
                            }}
                            className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white font-mono"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[#485C50] font-medium mb-1">Status Kelulusan Ujian</label>
                <select
                  value={rapStatus}
                  onChange={(e) => setRapStatus(e.target.value as 'proses' | 'lulus' | 'mengulang')}
                  className="w-full h-11 px-3 rounded-xl border border-[#DDD5BF] bg-white font-semibold"
                >
                  <option value="proses">Dalam Proses Pembelajaran</option>
                  <option value="lulus">Lulus Ujian (Otomatis Terbitkan Nomor Sertifikat)</option>
                  <option value="mengulang">Perlu Bimbingan Lanjutan</option>
                </select>
                {rapNilaiRec?.nomorSertifikat && (
                  <p className="text-[11px] text-[#15803D] font-mono mt-1">
                    Nomor Sertifikat Aktif: {rapNilaiRec.nomorSertifikat}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-[#485C50] font-medium">Catatan Raport Ustadz/ah</label>
                  <AiNarrativeButton
                    kind="raport_catatan"
                    context={{
                      namaTpq: db.settings.namaTpq,
                      namaSantri: db.santri.find((s) => s.id === rapSantriId)?.nama || 'Santri',
                      semester: db.settings.semesterAktif,
                      rataSetoranHarian: rapAvgHarian || 'Belum ada',
                      hadir: rapAbs.filter((a) => a.status === 'H').length,
                      izin: rapAbs.filter((a) => a.status === 'I').length,
                      sakit: rapAbs.filter((a) => a.status === 'S').length,
                      alfa: rapAbs.filter((a) => a.status === 'A').length,
                      ujianBulanan: rapBulanan,
                      ujianSemester: rapSemester,
                      nilaiSikap: rapSikap,
                      predikatSikap: hitungPredikatSikap(rapSikap),
                      statusKelulusan:
                        rapStatus === 'lulus'
                          ? 'Lulus Ujian'
                          : rapStatus === 'mengulang'
                          ? 'Perlu Bimbingan Lanjutan'
                          : 'Dalam Proses Pembelajaran',
                    }}
                    hint={rapCatatan}
                    label="Buat Deskripsi AI"
                    onGenerated={(text) => setRapCatatan(text)}
                    onSuccess={() => notify('Catatan raport santri berhasil disusun dengan AI.')}
                    onError={(msg) => notify(msg, 'error')}
                  />
                </div>
                <textarea
                  rows={3}
                  value={rapCatatan}
                  onChange={(e) => setRapCatatan(e.target.value)}
                  className="w-full p-3 rounded-xl border border-[#DDD5BF]"
                  placeholder="Tulis apresiasi atau klik Buat Deskripsi AI..."
                />
              </div>

              <button
                type="submit"
                className="w-full h-12 rounded-full bg-brand hover:bg-brand-hover text-white text-sm font-semibold shadow-xs cursor-pointer"
              >
                Simpan Nilai &amp; Perbarui Draf Raport
              </button>
            </form>
          </div>
        )}

        {/* TAB 5: SLIP GAJI SAYA */}
        {tab === 'gaji' && (
          <div className="max-w-2xl bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
            <div className="islamic-hero-gradient p-5 text-white flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] text-[#CBE6D4]">
                  Periode {myPayroll.bulanLabel} ·{' '}
                  {myPayroll.status === 'dibayarkan' ? 'Sudah Dibayarkan' : 'Estimasi Berjalan'}
                </p>
                <h2 className="text-lg font-bold mt-0.5">Slip Gaji Saya</h2>
                <p className="text-2xl font-bold font-mono text-[#FDE68A] mt-2 tabular-nums">
                  {formatRupiah(myPayroll.totalDiterima)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openPrint({ type: 'slip_gaji', payroll: myPayroll })}
                className="px-4 py-2 rounded-full bg-[#D4A72C] hover:bg-[#B5891B] text-[#14251B] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak Slip
              </button>
            </div>

            <div className="divide-y divide-[#F0EAD8] text-xs">
              <div className="px-5 py-3.5 flex justify-between">
                <span className="text-[#485C50]">Gaji Pokok (Manual Admin)</span>
                <span className="font-mono font-semibold">{formatRupiah(myPayroll.gajiPokok)}</span>
              </div>
              <div className="px-5 py-3.5 flex justify-between">
                <span className="text-[#485C50]">
                  Sesi Mengajar ({myPayroll.sesiMengajar} × {formatRupiah(myPayroll.honorPerSesi)})
                </span>
                <span className="font-mono font-semibold">
                  {formatRupiah(myPayroll.sesiMengajar * myPayroll.honorPerSesi)}
                </span>
              </div>
              <div className="px-5 py-3.5 flex justify-between">
                <span className="text-[#485C50]">
                  Sesi Badal ({myPayroll.sesiBadal} × {formatRupiah(myPayroll.honorBadal)})
                </span>
                <span className="font-mono font-semibold">
                  {formatRupiah(myPayroll.sesiBadal * myPayroll.honorBadal)}
                </span>
              </div>
              <div className="px-5 py-3.5 flex justify-between">
                <span className="text-[#485C50]">Tunjangan (Manual Admin)</span>
                <span className="font-mono font-semibold">{formatRupiah(myPayroll.tunjangan)}</span>
              </div>
              <div className="px-5 py-3.5 flex justify-between">
                <span className="text-[#485C50]">Bonus</span>
                <span className="font-mono font-semibold">{formatRupiah(myPayroll.bonus)}</span>
              </div>
              <div className="px-5 py-3.5 flex justify-between">
                <span className="text-[#DC2626]">Potongan</span>
                <span className="font-mono font-semibold text-[#DC2626]">
                  -{formatRupiah(myPayroll.potongan)}
                </span>
              </div>
            </div>
            <GoldWaveFooter className="w-full h-9 block" />
          </div>
        )}

        {/* TAB: STUDIO NARASI AI */}
        {tab === 'narasi_ai' && <AiNarrativeStudio mode="ustadz" />}

        {/* TAB 6: PENGATURAN GURU (MAPEL, KALENDER & KOMPONEN NILAI) */}
        {tab === 'pengaturan' && <TeacherSettingsView />}

        {/* TAB 7: PROFIL SAYA */}
        {tab === 'profil' && <ProfileView />}

        {/* TAB 8: PENGUMUMAN (Read-only) */}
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

      <QrScannerModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onScanCode={handleQrScan}
        kelasId={selectedKelas}
      />

      <SyncDrawer open={syncOpen} onClose={() => setSyncOpen(false)} />
    </div>
  );
};
