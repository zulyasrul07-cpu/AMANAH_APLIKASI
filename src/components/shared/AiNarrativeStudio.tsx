import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Loader2,
  Megaphone,
  Save,
  Share2,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { generateAiNarrative, type AiNarrativeKind } from '../../lib/aiNarrative';
import { isAttendanceApproved } from '../../lib/attendancePrivacy';
import {
  currentPeriode,
  formatRupiah,
  formatTanggalIndo,
  getPeriodeLabel,
  hitungPredikatSikap,
  shiftPeriode,
  todayISO,
  uid,
} from '../../lib/utils';
import { GoldWaveFooter, MosqueSilhouette } from './IslamicDecor';

interface AiNarrativeStudioProps {
  mode: 'admin' | 'ustadz';
}

interface TemplateOption {
  id: AiNarrativeKind;
  label: string;
  desc: string;
  roles: Array<'admin' | 'ustadz'>;
}

const TEMPLATE_OPTIONS: TemplateOption[] = [
  {
    id: 'pengumuman',
    label: 'Pengumuman Resmi',
    desc: 'Untuk grup wali santri & papan pengumuman TPQ',
    roles: ['admin', 'ustadz'],
  },
  {
    id: 'laporan_ringkasan',
    label: 'Ringkasan Laporan',
    desc: 'Rekap bulanan absensi, hafalan & kas lembaga',
    roles: ['admin'],
  },
  {
    id: 'raport_catatan',
    label: 'Catatan Raport Santri',
    desc: 'Narasi perkembangan, sikap & motivasi santri',
    roles: ['admin', 'ustadz'],
  },
  {
    id: 'setoran_catatan',
    label: 'Evaluasi Setoran Hafalan',
    desc: 'Catatan kelancaran, tajwid & makhraj santri',
    roles: ['ustadz'],
  },
  {
    id: 'absensi_materi',
    label: 'Materi Pertemuan Mengajar',
    desc: 'Ringkasan jurnal mengajar harian guru',
    roles: ['ustadz'],
  },
  {
    id: 'payroll_catatan',
    label: 'Catatan Slip Gaji',
    desc: 'Uraian honor mengajar, tunjangan & bonus',
    roles: ['admin'],
  },
  {
    id: 'kas_keterangan',
    label: 'Uraian Transaksi Kas',
    desc: 'Deskripsi rapi untuk Buku Kas Umum',
    roles: ['admin'],
  },
  {
    id: 'settings_tagline',
    label: 'Slogan Kop Lembaga',
    desc: 'Subjudul resmi untuk kop surat & sertifikat',
    roles: ['admin'],
  },
  {
    id: 'mapel_keterangan',
    label: 'Deskripsi Mata Pelajaran',
    desc: 'Tujuan & ruang lingkup materi kurikulum TPQ',
    roles: ['ustadz'],
  },
  {
    id: 'kalender_keterangan',
    label: 'Deskripsi Agenda Kalender',
    desc: 'Keterangan kegiatan ujian, libur atau rapat',
    roles: ['ustadz'],
  },
  {
    id: 'komponen_keterangan',
    label: 'Deskripsi Komponen Nilai',
    desc: 'Rubrik fokus penilaian akademik & praktik',
    roles: ['ustadz'],
  },
];

export const AiNarrativeStudio: React.FC<AiNarrativeStudioProps> = ({ mode }) => {
  const { db, currentUser, updateDb, notify } = useApp();

  const templates = useMemo(
    () => TEMPLATE_OPTIONS.filter((t) => t.roles.includes(mode)),
    [mode]
  );

  const [kind, setKind] = useState<AiNarrativeKind>(
    mode === 'admin' ? 'pengumuman' : 'raport_catatan'
  );
  const [judul, setJudul] = useState('');
  const [kategoriPengumuman, setKategoriPengumuman] = useState<'Info' | 'Ujian' | 'Kegiatan' | 'Keuangan' | 'Libur'>('Info');
  const [periode, setPeriode] = useState(currentPeriode());
  const [startDate, setStartDate] = useState(`${shiftPeriode(currentPeriode(), -1)}-01`);
  const [endDate, setEndDate] = useState(todayISO());
  const [santriId, setSantriId] = useState(db?.santri[0]?.id || '');
  const [kelasId, setKelasId] = useState(db?.kelas[0]?.id || '');
  const [ustadzId, setUstadzId] = useState(db?.ustadz[0]?.id || '');
  const [kasJenis, setKasJenis] = useState<'pemasukan' | 'pengeluaran'>('pemasukan');
  const [kasKategori, setKasKategori] = useState('Infaq');
  const [kasNominal, setKasNominal] = useState(250000);
  const [kasDonatur, setKasDonatur] = useState('');
  const [hint, setHint] = useState('');

  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  if (!db) return null;

  const selectedTemplate = templates.find((t) => t.id === kind) || templates[0];
  const activeSantri = db.santri.find((s) => s.id === santriId) || db.santri[0];
  const activeKelas = db.kelas.find((k) => k.id === kelasId) || db.kelas[0];
  const activeUstadz = db.ustadz.find((u) => u.id === ustadzId) || db.ustadz[0];

  const buildContext = (): Record<string, string | number | undefined> => {
    switch (kind) {
      case 'pengumuman':
        return {
          namaTpq: db.settings.namaTpq,
          judul: judul.trim() || 'Informasi Kegiatan TPQ',
          kategori: kategoriPengumuman,
          penulis: currentUser?.nama || (mode === 'admin' ? 'Admin' : 'Ustadz/Ustadzah'),
          tanggal: formatTanggalIndo(todayISO()),
        };

      case 'laporan_ringkasan': {
        const absPeriode = db.absensiSantri.filter((a) => a.tanggal.startsWith(periode));
        const hadir = absPeriode.filter((a) => a.status === 'H').length;
        const setPeriode = db.setoran.filter((s) => s.tanggal.startsWith(periode));
        const avgSet =
          setPeriode.length > 0
            ? Math.round(setPeriode.reduce((acc, s) => acc + s.rataRata, 0) / setPeriode.length)
            : 0;
        const kasRange = db.kas.filter(
          (k) =>
            (k.status || 'terverifikasi') === 'terverifikasi' &&
            k.tanggal >= startDate &&
            k.tanggal <= endDate
        );
        const masuk = kasRange
          .filter((k) => k.jenis === 'pemasukan')
          .reduce((acc, k) => acc + k.nominal, 0);
        const keluar = kasRange
          .filter((k) => k.jenis === 'pengeluaran')
          .reduce((acc, k) => acc + k.nominal, 0);
        return {
          namaTpq: db.settings.namaTpq,
          periodeAkademik: getPeriodeLabel(periode),
          jumlahSantriAktif: db.santri.filter((s) => s.status === 'aktif').length,
          totalCatatanAbsensi: absPeriode.length,
          jumlahHadir: hadir,
          jumlahSetoranHafalan: setPeriode.length,
          rataRataNilaiSetoran: avgSet > 0 ? avgSet : 'Belum ada data',
          rentangKeuangan: `${formatTanggalIndo(startDate)} s/d ${formatTanggalIndo(endDate)}`,
          totalPemasukan: formatRupiah(masuk),
          totalPengeluaran: formatRupiah(keluar),
          selisihKas: formatRupiah(masuk - keluar),
        };
      }

      case 'raport_catatan': {
        const stId = activeSantri?.id || '';
        const abs = db.absensiSantri.filter((a) => a.santriId === stId);
        const setLogs = db.setoran.filter((s) => s.santriId === stId);
        const avgHarian =
          setLogs.length > 0
            ? Math.round(setLogs.reduce((acc, s) => acc + s.rataRata, 0) / setLogs.length)
            : 0;
        const nilai = db.nilaiUjian.find(
          (n) => n.santriId === stId && n.semester === db.settings.semesterAktif
        );
        return {
          namaTpq: db.settings.namaTpq,
          namaSantri: activeSantri?.nama || 'Santri',
          semester: db.settings.semesterAktif,
          rataSetoranHarian: avgHarian || 'Belum ada',
          hadir: abs.filter((a) => a.status === 'H').length,
          izin: abs.filter((a) => a.status === 'I').length,
          sakit: abs.filter((a) => a.status === 'S').length,
          alfa: abs.filter((a) => a.status === 'A').length,
          ujianBulanan: nilai?.ujianBulanan ?? '-',
          ujianSemester: nilai?.ujianSemester ?? '-',
          nilaiSikap: nilai?.nilaiSikap ?? '-',
          predikatSikap: nilai ? hitungPredikatSikap(nilai.nilaiSikap) : '-',
          statusKelulusan:
            nilai?.statusLulus === 'lulus'
              ? 'Lulus Ujian'
              : nilai?.statusLulus === 'mengulang'
              ? 'Perlu Bimbingan Lanjutan'
              : 'Dalam Proses Pembelajaran',
        };
      }

      case 'setoran_catatan': {
        const stId = activeSantri?.id || '';
        const latest = [...db.setoran]
          .filter((s) => s.santriId === stId)
          .sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0];
        return {
          santri: activeSantri?.nama || 'Santri',
          kategori: latest?.kategori || 'Ziyadah',
          suratAtauJilid: latest?.suratAtauJilid || 'Juz 30',
          ayatAtauHalaman: latest?.ayatAtauHalaman || 'Ayat 1–10',
          nilaiKelancaran: latest?.kelancaran ?? 85,
          nilaiTajwid: latest?.tajwid ?? 85,
          nilaiMakhraj: latest?.makhraj ?? 85,
          rataRata: latest?.rataRata ?? 85,
          predikat: latest?.predikat || 'Jayyid Jiddan',
        };
      }

      case 'absensi_materi':
        return {
          namaTpq: db.settings.namaTpq,
          kelas: activeKelas?.nama || '-',
          tingkat: activeKelas?.tingkat || '-',
          tanggal: formatTanggalIndo(todayISO()),
          jumlahSesi: 1,
          jenisPertemuan: 'Reguler',
        };

      case 'payroll_catatan': {
        const uId = activeUstadz?.id || '';
        const saved = db.payroll.find((p) => p.ustadzId === uId && p.periode === periode);
        const approvedLogs = db.absensiUstadz.filter(
          (a) => a.ustadzId === uId && a.tanggal.startsWith(periode) && isAttendanceApproved(a)
        );
        const sesiReg = approvedLogs.filter((a) => !a.isBadal).reduce((s, a) => s + a.jumlahSesi, 0);
        const sesiBdl = approvedLogs.filter((a) => a.isBadal).reduce((s, a) => s + a.jumlahSesi, 0);
        return {
          namaTpq: db.settings.namaTpq,
          namaUstadz: activeUstadz?.nama || 'Ustadz',
          periode: getPeriodeLabel(periode),
          sesiMengajar: sesiReg,
          sesiBadal: sesiBdl,
          gajiPokok: formatRupiah(saved?.gajiPokok ?? 0),
          tunjangan: formatRupiah(saved?.tunjangan ?? 0),
          bonus: saved?.bonus ? formatRupiah(saved.bonus) : '0',
          potongan: saved?.potongan ? formatRupiah(saved.potongan) : '0',
          totalDiterima: formatRupiah(
            saved?.totalDiterima ??
              sesiReg * db.settings.honorPerSesi + sesiBdl * db.settings.honorBadal
          ),
        };
      }

      case 'kas_keterangan':
        return {
          namaTpq: db.settings.namaTpq,
          jenis: kasJenis === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
          kategori: kasKategori,
          nominal: formatRupiah(kasNominal),
          tanggal: formatTanggalIndo(todayISO()),
          donatur: kasDonatur.trim() || undefined,
        };

      case 'settings_tagline':
        return {
          namaTpq: db.settings.namaTpq,
          kota: db.settings.kota,
          tahunAjaran: db.settings.tahunAjaran,
        };

      case 'mapel_keterangan':
        return {
          namaTpq: db.settings.namaTpq,
          namaMapel: judul.trim() || 'Tahfidz & Tilawah Al-Qur’an',
          kategori: "Al-Qur'an",
        };

      case 'kalender_keterangan':
        return {
          namaTpq: db.settings.namaTpq,
          judulAgenda: judul.trim() || 'Evaluasi Belajar Bulanan',
          jenis: 'Kegiatan',
          tanggalMulai: formatTanggalIndo(todayISO()),
        };

      case 'komponen_keterangan':
        return {
          namaTpq: db.settings.namaTpq,
          namaKomponen: judul.trim() || 'Praktik Bacaan & Tajwid',
          kategori: 'Praktik',
          bobotPersen: 30,
        };

      default:
        return { namaTpq: db.settings.namaTpq };
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const { text } = await generateAiNarrative({
        kind,
        context: buildContext(),
        hint,
      });
      setResult(text);
      notify('Narasi otomatis berhasil disusun oleh AI.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat narasi otomatis.';
      setErrorMsg(msg);
      notify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!result.trim()) return;
    try {
      navigator.clipboard?.writeText(result.trim()).catch(() => {});
    } catch {
      // Clipboard may be blocked in iframe
    }
    setCopied(true);
    notify('Narasi berhasil disalin.', 'success');
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handlePublishAnnouncement = () => {
    if (!result.trim()) return;
    const itemJudul = judul.trim() || `Pengumuman ${db.settings.namaTpq}`;
    updateDb(
      (prev) => ({
        ...prev,
        pengumuman: [
          {
            id: uid('pgm'),
            judul: itemJudul,
            isi: result.trim(),
            tanggal: todayISO(),
            kategori: kategoriPengumuman,
            penulis: currentUser?.nama || 'Admin',
          },
          ...(prev.pengumuman || []),
        ],
      }),
      {
        action: 'create',
        entity: 'Pengumuman',
        summary: `Publikasi pengumuman AI: ${itemJudul}`,
      }
    );
    notify('Pengumuman AI berhasil dipublikasikan ke papan informasi.', 'success');
  };

  const handleApplyToRaport = () => {
    if (!result.trim() || !activeSantri) return;
    updateDb(
      (prev) => {
        const exists = prev.nilaiUjian.find(
          (n) => n.santriId === activeSantri.id && n.semester === prev.settings.semesterAktif
        );
        if (exists) {
          return {
            ...prev,
            nilaiUjian: prev.nilaiUjian.map((n) =>
              n.id === exists.id
                ? { ...n, catatanUstadz: result.trim(), updatedAt: new Date().toISOString() }
                : n
            ),
          };
        }
        return {
          ...prev,
          nilaiUjian: [
            ...prev.nilaiUjian,
            {
              id: uid('nuj'),
              santriId: activeSantri.id,
              semester: prev.settings.semesterAktif,
              ujianBulanan: 0,
              ujianSemester: 0,
              nilaiSikap: 85,
              predikatSikap: hitungPredikatSikap(85),
              catatanUstadz: result.trim(),
              statusLulus: 'proses',
              updatedAt: new Date().toISOString(),
            },
          ],
        };
      },
      {
        action: 'update',
        entity: 'Raport Santri',
        summary: `Menerapkan catatan raport AI untuk ${activeSantri.nama}`,
      }
    );
    notify(`Catatan raport ${activeSantri.nama} berhasil diperbarui.`, 'success');
  };

  const handleApplyTagline = () => {
    if (!result.trim()) return;
    updateDb(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          tagline: result.trim(),
        },
      }),
      {
        action: 'update',
        entity: 'Pengaturan Lembaga',
        summary: 'Memperbarui slogan kop surat dengan AI',
      }
    );
    notify('Slogan kop lembaga berhasil diperbarui.', 'success');
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl islamic-hero-gradient text-white p-5 sm:p-6 shadow-md">
        <MosqueSilhouette
          color="#FFFFFF"
          className="absolute right-0 bottom-0 w-64 h-20 opacity-[0.14] pointer-events-none"
        />
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-13 h-13 rounded-2xl bg-[#D4A72C]/25 border border-[#D4A72C]/55 text-[#FDE68A] flex items-center justify-center shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#FDE68A]">
              Asisten Penulisan Otomatis · {mode === 'admin' ? 'Panel Admin' : 'Panel Guru'}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold leading-tight mt-0.5">
              Studio Narasi AI
            </h2>
            <p className="text-xs text-white/85 mt-0.5">
              Susun pengumuman, ringkasan laporan, catatan raport, dan deskripsi administrasi dalam hitungan detik dari data asli {db.settings.namaTpq}.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Template Selector */}
        <div className="lg:col-span-4 bg-white border border-[#E6DFCD] rounded-3xl p-4 space-y-2 islamic-card-shadow">
          <p className="text-xs font-bold text-[#14251B] px-1 pb-1">Pilih Jenis Narasi</p>
          <div className="space-y-1.5">
            {templates.map((t) => {
              const active = t.id === kind;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setKind(t.id);
                    setErrorMsg('');
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#E7F4EC] border-brand text-[#0A5828]'
                      : 'bg-[#FCF9F0] border-[#EFE9D6] hover:border-[#D4A72C] text-[#14251B]'
                  }`}
                >
                  <p className="text-xs font-bold leading-tight">{t.label}</p>
                  <p className="text-[11px] text-[#687B70] mt-0.5">{t.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Context Form & Generated Result */}
        <div className="lg:col-span-8 bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
          <form onSubmit={handleGenerate} className="p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F0EAD8]">
              <div>
                <h3 className="text-sm font-bold text-[#14251B]">{selectedTemplate.label}</h3>
                <p className="text-[11px] text-[#687B70] mt-0.5">{selectedTemplate.desc}</p>
              </div>
              <FileText className="w-4 h-4 text-[#B47A12] shrink-0 mt-0.5" />
            </div>

            {(kind === 'pengumuman' ||
              kind === 'mapel_keterangan' ||
              kind === 'kalender_keterangan' ||
              kind === 'komponen_keterangan') && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className={kind === 'pengumuman' ? 'sm:col-span-2' : 'sm:col-span-3'}>
                  <label className="block font-medium text-[#485C50] mb-1">
                    {kind === 'pengumuman' ? 'Judul Pengumuman' : 'Nama / Judul Item'}
                  </label>
                  <input
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                    placeholder={
                      kind === 'pengumuman'
                        ? 'Contoh: Libur Awal Ramadhan & Pesantren Kilat'
                        : 'Masukkan nama atau judul item...'
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
                  />
                </div>
                {kind === 'pengumuman' && (
                  <div>
                    <label className="block font-medium text-[#485C50] mb-1">Kategori</label>
                    <select
                      value={kategoriPengumuman}
                      onChange={(e) =>
                        setKategoriPengumuman(
                          e.target.value as 'Info' | 'Ujian' | 'Kegiatan' | 'Keuangan' | 'Libur'
                        )
                      }
                      className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white"
                    >
                      <option value="Info">Informasi Umum</option>
                      <option value="Ujian">Jadwal Ujian</option>
                      <option value="Kegiatan">Kegiatan Santri</option>
                      <option value="Keuangan">Keuangan / SPP</option>
                      <option value="Libur">Libur Belajar</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            {(kind === 'raport_catatan' || kind === 'setoran_catatan') && (
              <div>
                <label className="block font-medium text-[#485C50] mb-1">Pilih Santri</label>
                <select
                  value={santriId}
                  onChange={(e) => setSantriId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white font-semibold"
                >
                  {db.santri.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama} ({s.nis})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {kind === 'absensi_materi' && (
              <div>
                <label className="block font-medium text-[#485C50] mb-1">Pilih Kelas</label>
                <select
                  value={kelasId}
                  onChange={(e) => setKelasId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white font-semibold"
                >
                  {db.kelas.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama} ({k.tingkat})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {kind === 'payroll_catatan' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#485C50] mb-1">Ustadz / Ustadzah</label>
                  <select
                    value={ustadzId}
                    onChange={(e) => setUstadzId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white font-semibold"
                  >
                    {db.ustadz.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nama}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#485C50] mb-1">Periode Bulan</label>
                  <input
                    type="month"
                    value={periode}
                    onChange={(e) => setPeriode(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                  />
                </div>
              </div>
            )}

            {kind === 'laporan_ringkasan' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-[#485C50] mb-1">Bulan Akademik</label>
                  <input
                    type="month"
                    value={periode}
                    onChange={(e) => setPeriode(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#485C50] mb-1">Kas Dari</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#485C50] mb-1">Kas Sampai</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                  />
                </div>
              </div>
            )}

            {kind === 'kas_keterangan' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-[#485C50] mb-1">Jenis</label>
                  <select
                    value={kasJenis}
                    onChange={(e) => setKasJenis(e.target.value as 'pemasukan' | 'pengeluaran')}
                    className="w-full h-10 px-2.5 rounded-xl border border-[#DDD5BF] bg-white"
                  >
                    <option value="pemasukan">Pemasukan</option>
                    <option value="pengeluaran">Pengeluaran</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#485C50] mb-1">Kategori</label>
                  <input
                    value={kasKategori}
                    onChange={(e) => setKasKategori(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#485C50] mb-1">Nominal (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={kasNominal}
                    onChange={(e) => setKasNominal(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#485C50] mb-1">Donatur (Opsional)</label>
                  <input
                    value={kasDonatur}
                    onChange={(e) => setKasDonatur(e.target.value)}
                    placeholder="Hamba Allah"
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-medium text-[#485C50] mb-1">
                Arahan / Poin Tambahan (Opsional)
              </label>
              <input
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder="Contoh: tekankan agar santri hadir 15 menit lebih awal..."
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-5 h-11 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#FDE68A]" />
              )}
              {loading ? 'Sedang menyusun narasi...' : 'Buat Narasi Otomatis (AI)'}
            </button>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs">
                {errorMsg}
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-[#F0EAD8]">
              <label className="block font-semibold text-[#14251B]">
                Hasil Narasi (bisa diedit langsung)
              </label>
              <textarea
                rows={5}
                value={result}
                onChange={(e) => setResult(e.target.value)}
                placeholder="Hasil narasi otomatis dari AI akan muncul di sini..."
                className="w-full p-3.5 rounded-2xl border border-[#DDD5BF] text-xs leading-relaxed text-[#14251B] bg-[#FCFBF7] focus:bg-white focus:outline-none focus:border-brand"
              />

              {result.trim() && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="px-3.5 py-2 rounded-full border border-[#DDD5BF] hover:border-brand text-xs font-semibold text-[#14251B] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[#15803D]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copied ? 'Tersalin' : 'Salin Teks'}
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(result.trim())}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Kirim WA
                  </a>

                  {kind === 'pengumuman' && mode === 'admin' && (
                    <button
                      type="button"
                      onClick={handlePublishAnnouncement}
                      className="px-4 py-2 rounded-full bg-[#B47A12] hover:bg-[#93620D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Megaphone className="w-3.5 h-3.5" />
                      Publikasikan ke Pengumuman
                    </button>
                  )}

                  {kind === 'raport_catatan' && activeSantri && (
                    <button
                      type="button"
                      onClick={handleApplyToRaport}
                      className="px-4 py-2 rounded-full bg-[#B47A12] hover:bg-[#93620D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Simpan ke Raport {activeSantri.nama.split(' ')[0]}
                    </button>
                  )}

                  {kind === 'settings_tagline' && mode === 'admin' && (
                    <button
                      type="button"
                      onClick={handleApplyTagline}
                      className="px-4 py-2 rounded-full bg-[#B47A12] hover:bg-[#93620D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Terapkan ke Kop Lembaga
                    </button>
                  )}
                </div>
              )}
            </div>
          </form>
          <GoldWaveFooter className="w-full h-9 block" />
        </div>
      </div>
    </div>
  );
};
