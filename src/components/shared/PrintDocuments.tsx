import React, { useState } from 'react';
import { ImagePlus, Link2, Printer, Trash2, Upload, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '../../context/AppContext';
import {
  DEFAULT_LOGO_PATH,
  formatRupiah,
  formatTanggalIndo,
  getPeriodeLabel,
  hitungPredikat,
  todayISO,
} from '../../lib/utils';

function isSafeImageSrc(url: string | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/')) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const CertificateCornerOrnament: React.FC<{
  className?: string;
  primaryColor: string;
  goldColor?: string;
}> = ({ className = '', primaryColor, goldColor = '#d97706' }) => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Outer ornate L-frame lines */}
    <path
      d="M4 114V18C4 10.268 10.268 4 18 4H114"
      stroke={primaryColor}
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    <path
      d="M12 102V22C12 16.477 16.477 12 22 12H102"
      stroke={goldColor}
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    {/* Islamic geometric diamond & rosette flourish */}
    <path
      d="M22 22L38 22L38 38L22 38Z"
      fill={primaryColor}
      fillOpacity="0.12"
      stroke={goldColor}
      strokeWidth="1.6"
    />
    <path
      d="M30 16L44 30L30 44L16 30Z"
      fill={goldColor}
      fillOpacity="0.18"
      stroke={primaryColor}
      strokeWidth="1.5"
    />
    <circle cx="30" cy="30" r="4.5" fill={goldColor} />
    <circle cx="30" cy="30" r="2" fill={primaryColor} />
    {/* Graceful arabesque curls along top & left */}
    <path
      d="M44 20C54 20 58 12 68 12C76 12 80 18 88 18"
      stroke={goldColor}
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M20 44C20 54 12 58 12 68C12 76 18 80 18 88"
      stroke={goldColor}
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    {/* Small accent dots */}
    <circle cx="52" cy="24" r="2" fill={primaryColor} />
    <circle cx="24" cy="52" r="2" fill={primaryColor} />
    <circle cx="96" cy="12" r="2.2" fill={goldColor} />
    <circle cx="12" cy="96" r="2.2" fill={goldColor} />
    <path d="M12 12L21 21" stroke={primaryColor} strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const KopSurat: React.FC = () => {
  const { db } = useApp();
  if (!db) return null;
  const s = db.settings;

  return (
    <div className="pb-3 mb-5 border-b-[3px] border-double" style={{ borderColor: s.warnaTema }}>
      <div className="flex items-center gap-4">
        <img
          src={s.logoDataUrl || DEFAULT_LOGO_PATH}
          alt={s.namaTpq}
          referrerPolicy="no-referrer"
          className="w-16 h-16 object-contain shrink-0"
        />
        <div className="flex-1 text-center pr-12">
          <p className="text-[11px] tracking-wide font-semibold text-[#4B5B55]">
            YAYASAN PENDIDIKAN AL-QUR&apos;AN · {s.nomorStatistik}
          </p>
          <h1
            className="text-xl font-bold leading-tight mt-0.5"
            style={{ color: s.warnaTema }}
          >
            {s.namaTpq}
          </h1>
          <p className="text-[11px] italic text-[#4B5B55] mt-0.5">{s.tagline}</p>
          <p className="text-[10.5px] text-[#33413C] mt-1">
            {s.alamat}, {s.kota} · Telp: {s.telepon} · Email: {s.email}
          </p>
        </div>
      </div>
    </div>
  );
};

const SignatureBlock: React.FC<{
  rightTitle?: string;
  rightName?: string;
  rightNip?: string;
  leftTitle?: string;
  leftName?: string;
  showStamp?: boolean;
}> = ({
  rightTitle = 'Kepala TPQ',
  rightName,
  rightNip,
  leftTitle,
  leftName,
  showStamp = true,
}) => {
  const { db } = useApp();
  if (!db) return null;
  const s = db.settings;

  return (
    <div className="mt-8 pt-2 grid grid-cols-2 gap-8 text-xs print-avoid-break">
      <div className="text-center">
        {leftTitle && (
          <>
            <p className="text-[#4B5B55]">{leftTitle}</p>
            <div className="h-16" />
            <p className="font-semibold text-[#14201C] underline">{leftName || '________________'}</p>
          </>
        )}
      </div>
      <div className="text-center">
        <p className="text-[#4B5B55]">
          {s.kota}, {formatTanggalIndo(todayISO())}
        </p>
        <p className="font-medium text-[#14201C] mt-0.5">{rightTitle}</p>
        <div className="h-16 flex items-center justify-center relative my-1">
          {showStamp && s.ttdKepalaDataUrl && (
            <img
              src={s.ttdKepalaDataUrl}
              alt="Tanda tangan Kepala TPQ"
              className="h-14 object-contain"
            />
          )}
        </div>
        <p className="font-semibold text-[#14201C] underline">{rightName || s.namaKepala}</p>
        <p className="text-[11px] text-[#4B5B55] font-mono">{rightNip ?? s.nipKepala}</p>
      </div>
    </div>
  );
};

const DocumentBody: React.FC = () => {
  const { db, printDoc } = useApp();
  if (!db || !printDoc) return null;

  const s = db.settings;

  if (printDoc.type === 'kuitansi') {
    const t = db.tagihan.find((x) => x.id === printDoc.tagihanId);
    const santri = db.santri.find((x) => x.id === t?.santriId);
    const kelas = db.kelas.find((x) => x.id === santri?.kelasId);
    const wali = db.wali.find((x) => x.id === santri?.waliId);
    if (!t || !santri) return <p className="text-xs">Data kuitansi tidak ditemukan.</p>;

    return (
      <div className="print-sheet text-[#14201C]">
        <KopSurat />
        <div className="flex items-start justify-between mb-5">
          <div>
            <h2 className="text-base font-bold uppercase tracking-wide" style={{ color: s.warnaTema }}>
              Kuitansi Pembayaran SPP
            </h2>
            <p className="text-xs text-[#4B5B55] font-mono mt-0.5">
              Nomor: {t.noKuitansi || `DRAFT/${t.id}`}
            </p>
          </div>
          <div className="text-right text-xs">
            <p className="text-[#6C7D76]">Status Pembayaran</p>
            <p className="font-bold text-[#15803D] mt-0.5">LUNAS</p>
          </div>
        </div>

        <table className="w-full text-xs border border-[#CBD5D0]">
          <tbody>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2.5 px-3 w-44 bg-[#F6F8F7] font-medium">Telah Diterima Dari</td>
              <td className="py-2.5 px-3">{wali?.nama || '-'} (Wali Santri)</td>
            </tr>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2.5 px-3 bg-[#F6F8F7] font-medium">Nama Santri / NIS</td>
              <td className="py-2.5 px-3 font-semibold">
                {santri.nama} <span className="font-mono font-normal">({santri.nis})</span>
              </td>
            </tr>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2.5 px-3 bg-[#F6F8F7] font-medium">Kelas</td>
              <td className="py-2.5 px-3">{kelas?.nama || '-'}</td>
            </tr>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2.5 px-3 bg-[#F6F8F7] font-medium">Untuk Pembayaran</td>
              <td className="py-2.5 px-3">Infaq / SPP Bulan {t.bulanLabel}</td>
            </tr>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2.5 px-3 bg-[#F6F8F7] font-medium">Metode / Tanggal Bayar</td>
              <td className="py-2.5 px-3">
                {t.metodeBayar || 'Tunai'} · {formatTanggalIndo(t.tanggalBayar || todayISO())}
              </td>
            </tr>
            <tr>
              <td className="py-3 px-3 bg-[#F6F8F7] font-semibold">Jumlah Dibayar</td>
              <td className="py-3 px-3 text-base font-bold font-mono" style={{ color: s.warnaTema }}>
                {formatRupiah(t.nominal)}
              </td>
            </tr>
          </tbody>
        </table>

        <SignatureBlock
          leftTitle="Penyetor / Wali Santri"
          leftName={wali?.nama}
          rightTitle="Bendahara / Kepala TPQ"
        />
      </div>
    );
  }

  if (printDoc.type === 'slip_gaji') {
    const p = printDoc.payroll;
    const ust = db.ustadz.find((u) => u.id === p.ustadzId);
    if (!ust) return <p className="text-xs">Data ustadz tidak ditemukan.</p>;
    const honorMengajar = p.sesiMengajar * p.honorPerSesi;
    const honorBadalTotal = p.sesiBadal * p.honorBadal;
    const totalBruto = honorMengajar + honorBadalTotal + p.gajiPokok + p.tunjangan + p.bonus;

    return (
      <div className="print-sheet text-[#14201C]">
        <KopSurat />
        <div className="text-center mb-5">
          <h2 className="text-base font-bold uppercase tracking-wide" style={{ color: s.warnaTema }}>
            Slip Gaji &amp; Honor Mengajar
          </h2>
          <p className="text-xs text-[#4B5B55] mt-0.5">Periode: {p.bulanLabel}</p>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs mb-4 p-3 bg-[#F6F8F7] border border-[#E1E7E4]">
          <div>
            <p className="text-[#6C7D76]">Nama Ustadz / Ustadzah</p>
            <p className="font-semibold mt-0.5">{ust.nama}</p>
            <p className="text-[#6C7D76] mt-2">Jabatan</p>
            <p className="font-medium mt-0.5">{ust.jabatan}</p>
          </div>
          <div>
            <p className="text-[#6C7D76]">NIP / Kode Pengajar</p>
            <p className="font-mono font-semibold mt-0.5">{ust.nip}</p>
            <p className="text-[#6C7D76] mt-2">Status Pembayaran</p>
            <p className="font-semibold mt-0.5">
              {p.status === 'dibayarkan' ? 'Sudah Dibayarkan' : 'Draf Perhitungan'}
            </p>
          </div>
        </div>

        <table className="w-full text-xs border border-[#CBD5D0]">
          <thead className="bg-[#F6F8F7]">
            <tr className="border-b border-[#CBD5D0]">
              <th className="py-2 px-3 text-left font-semibold">Komponen Penghasilan / Potongan</th>
              <th className="py-2 px-3 text-right font-semibold">Rincian</th>
              <th className="py-2 px-3 text-right font-semibold">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2 px-3">Gaji Pokok</td>
              <td className="py-2 px-3 text-right text-[#6C7D76]">Tetap</td>
              <td className="py-2 px-3 text-right font-mono">{formatRupiah(p.gajiPokok)}</td>
            </tr>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2 px-3">Honor Sesi Mengajar</td>
              <td className="py-2 px-3 text-right font-mono">
                {p.sesiMengajar} sesi × {formatRupiah(p.honorPerSesi)}
              </td>
              <td className="py-2 px-3 text-right font-mono">{formatRupiah(honorMengajar)}</td>
            </tr>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2 px-3">Honor Sesi Badal (Pengganti)</td>
              <td className="py-2 px-3 text-right font-mono">
                {p.sesiBadal} sesi × {formatRupiah(p.honorBadal)}
              </td>
              <td className="py-2 px-3 text-right font-mono">{formatRupiah(honorBadalTotal)}</td>
            </tr>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2 px-3">Tunjangan</td>
              <td className="py-2 px-3 text-right text-[#6C7D76]">Jabatan / Transport</td>
              <td className="py-2 px-3 text-right font-mono">{formatRupiah(p.tunjangan)}</td>
            </tr>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2 px-3">Bonus / Apresiasi</td>
              <td className="py-2 px-3 text-right text-[#6C7D76]">Tambahan</td>
              <td className="py-2 px-3 text-right font-mono">{formatRupiah(p.bonus)}</td>
            </tr>
            <tr className="border-b border-[#CBD5D0] bg-[#FBFDFC]">
              <td className="py-2 px-3 font-semibold" colSpan={2}>
                Total Penerimaan Kotor
              </td>
              <td className="py-2 px-3 text-right font-mono font-semibold">
                {formatRupiah(totalBruto)}
              </td>
            </tr>
            <tr className="border-b border-[#CBD5D0]">
              <td className="py-2 px-3 text-[#B91C1C]">Potongan</td>
              <td className="py-2 px-3 text-right text-[#6C7D76]">Kasbon / Lainnya</td>
              <td className="py-2 px-3 text-right font-mono text-[#B91C1C]">
                -{formatRupiah(p.potongan)}
              </td>
            </tr>
            <tr style={{ backgroundColor: s.warnaTema + '14' }}>
              <td className="py-3 px-3 font-bold text-sm" colSpan={2} >
                Total Bersih Diterima (Take Home Pay)
              </td>
              <td
                className="py-3 px-3 text-right font-mono font-bold text-sm"
                style={{ color: s.warnaTema }}
              >
                {formatRupiah(p.totalDiterima)}
              </td>
            </tr>
          </tbody>
        </table>

        {p.catatan && (
          <p className="text-xs text-[#4B5B55] mt-3">Catatan: {p.catatan}</p>
        )}

        <SignatureBlock
          leftTitle="Penerima"
          leftName={ust.nama}
          rightTitle="Mengetahui, Kepala TPQ"
        />
      </div>
    );
  }

  if (printDoc.type === 'raport') {
    const santri = db.santri.find((x) => x.id === printDoc.santriId);
    const kelas = db.kelas.find((x) => x.id === santri?.kelasId);
    const wali = db.wali.find((x) => x.id === santri?.waliId);
    const ustadz = db.ustadz.find((x) => x.id === kelas?.ustadzId);
    const nilai = db.nilaiUjian.find(
      (n) => n.santriId === printDoc.santriId && n.semester === printDoc.semester
    );
    const logs = db.setoran
      .filter((l) => l.santriId === printDoc.santriId)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    const avgHarian =
      logs.length > 0 ? Math.round(logs.reduce((acc, l) => acc + l.rataRata, 0) / logs.length) : 0;
    const abs = db.absensiSantri.filter((a) => a.santriId === printDoc.santriId);
    const hadir = abs.filter((a) => a.status === 'H').length;
    const izin = abs.filter((a) => a.status === 'I').length;
    const sakit = abs.filter((a) => a.status === 'S').length;
    const alfa = abs.filter((a) => a.status === 'A').length;

    if (!santri) return <p className="text-xs">Data santri tidak ditemukan.</p>;

    const nilaiAkhir = Math.round(
      ((avgHarian || nilai?.ujianBulanan || 0) * 0.35 +
        (nilai?.ujianBulanan ?? 0) * 0.25 +
        (nilai?.ujianSemester ?? 0) * 0.4)
    );

    return (
      <div className="print-sheet text-[#14201C]">
        <KopSurat />
        <div className="text-center mb-4">
          <h2 className="text-base font-bold uppercase tracking-wide" style={{ color: s.warnaTema }}>
            Laporan Hasil Belajar Santri (Raport)
          </h2>
          <p className="text-xs text-[#4B5B55] mt-0.5">Semester {printDoc.semester}</p>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs mb-4 p-3 border border-[#CBD5D0]">
          <div className="space-y-1">
            <p>
              <span className="inline-block w-28 text-[#6C7D76]">Nama Santri</span>: <strong>{santri.nama}</strong>
            </p>
            <p>
              <span className="inline-block w-28 text-[#6C7D76]">NIS</span>: <span className="font-mono">{santri.nis}</span>
            </p>
            <p>
              <span className="inline-block w-28 text-[#6C7D76]">Wali Santri</span>: {wali?.nama || '-'}
            </p>
          </div>
          <div className="space-y-1">
            <p>
              <span className="inline-block w-28 text-[#6C7D76]">Kelas</span>: {kelas?.nama || '-'}
            </p>
            <p>
              <span className="inline-block w-28 text-[#6C7D76]">Tahun Ajaran</span>: {s.tahunAjaran}
            </p>
            <p>
              <span className="inline-block w-28 text-[#6C7D76]">Ustadz/ah</span>: {ustadz?.nama || '-'}
            </p>
          </div>
        </div>

        <table className="w-full text-xs border border-[#CBD5D0] mb-4">
          <thead className="bg-[#F6F8F7]">
            <tr className="border-b border-[#CBD5D0]">
              <th className="py-2 px-3 text-left font-semibold">Komponen Penilaian</th>
              <th className="py-2 px-3 text-right font-semibold">Nilai</th>
              <th className="py-2 px-3 text-left font-semibold">Predikat</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2 px-3">Rata-Rata Setoran Harian ({logs.length} setoran)</td>
              <td className="py-2 px-3 text-right font-mono">{avgHarian || '-'}</td>
              <td className="py-2 px-3">{avgHarian ? hitungPredikat(avgHarian) : '-'}</td>
            </tr>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2 px-3">Ujian Bulanan</td>
              <td className="py-2 px-3 text-right font-mono">{nilai?.ujianBulanan ?? '-'}</td>
              <td className="py-2 px-3">
                {nilai ? hitungPredikat(nilai.ujianBulanan) : '-'}
              </td>
            </tr>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2 px-3">Ujian Semester</td>
              <td className="py-2 px-3 text-right font-mono">{nilai?.ujianSemester ?? '-'}</td>
              <td className="py-2 px-3">
                {nilai ? hitungPredikat(nilai.ujianSemester) : '-'}
              </td>
            </tr>
            <tr className="border-b border-[#E1E7E4]">
              <td className="py-2 px-3">Sikap &amp; Akhlak</td>
              <td className="py-2 px-3 text-right font-mono">{nilai?.nilaiSikap ?? '-'}</td>
              <td className="py-2 px-3">{nilai?.predikatSikap || '-'}</td>
            </tr>
            <tr style={{ backgroundColor: s.warnaTema + '14' }}>
              <td className="py-2.5 px-3 font-bold">Nilai Akhir Gabungan</td>
              <td className="py-2.5 px-3 text-right font-mono font-bold">
                {nilai ? nilaiAkhir : avgHarian || '-'}
              </td>
              <td className="py-2.5 px-3 font-bold" style={{ color: s.warnaTema }}>
                {nilai ? hitungPredikat(nilaiAkhir) : avgHarian ? hitungPredikat(avgHarian) : '-'}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-4 mb-4">
          <div className="border border-[#CBD5D0] p-3 text-xs">
            <p className="font-semibold mb-2">Rekapitulasi Kehadiran</p>
            <div className="grid grid-cols-4 gap-2 text-center">
              <div>
                <p className="font-mono font-bold text-sm">{hadir}</p>
                <p className="text-[11px] text-[#6C7D76]">Hadir</p>
              </div>
              <div>
                <p className="font-mono font-bold text-sm">{izin}</p>
                <p className="text-[11px] text-[#6C7D76]">Izin</p>
              </div>
              <div>
                <p className="font-mono font-bold text-sm">{sakit}</p>
                <p className="text-[11px] text-[#6C7D76]">Sakit</p>
              </div>
              <div>
                <p className="font-mono font-bold text-sm">{alfa}</p>
                <p className="text-[11px] text-[#6C7D76]">Alfa</p>
              </div>
            </div>
          </div>
          <div className="border border-[#CBD5D0] p-3 text-xs">
            <p className="font-semibold mb-1">Status Kenaikan / Kelulusan</p>
            <p className="font-bold" style={{ color: s.warnaTema }}>
              {nilai?.statusLulus === 'lulus'
                ? 'LULUS UJIAN'
                : nilai?.statusLulus === 'mengulang'
                ? 'PERLU BIMBINGAN LANJUTAN'
                : 'DALAM PROSES PEMBELAJARAN'}
            </p>
            {nilai?.nomorSertifikat && (
              <p className="text-[11px] font-mono text-[#4B5B55] mt-1">
                No. Sertifikat: {nilai.nomorSertifikat}
              </p>
            )}
          </div>
        </div>

        <div className="border border-[#CBD5D0] p-3 text-xs mb-4">
          <p className="font-semibold mb-1">Catatan Ustadz / Pembimbing</p>
          <p className="text-[#33413C] leading-relaxed">
            {nilai?.catatanUstadz || 'Teruskan semangat belajar Al-Qur’an dan jaga konsistensi murajaah di rumah.'}
          </p>
        </div>

        <SignatureBlock
          leftTitle="Wali Kelas / Pembimbing"
          leftName={ustadz?.nama}
          rightTitle="Mengetahui, Kepala TPQ"
        />
      </div>
    );
  }

  if (printDoc.type === 'sertifikat') {
    const santri = db.santri.find((x) => x.id === printDoc.santriId);
    const kelas = db.kelas.find((x) => x.id === santri?.kelasId);
    const nilai = db.nilaiUjian.find(
      (n) => n.santriId === printDoc.santriId && n.semester === printDoc.semester
    );
    const setoranLogs = db.setoran.filter((l) => l.santriId === printDoc.santriId);
    const avgSetoran =
      setoranLogs.length > 0
        ? Math.round(setoranLogs.reduce((acc, l) => acc + l.rataRata, 0) / setoranLogs.length)
        : 0;
    const nilaiRata = nilai
      ? Math.round(
          ((avgSetoran || nilai.ujianBulanan || 0) * 0.35 +
            (nilai.ujianBulanan ?? 0) * 0.25 +
            (nilai.ujianSemester ?? 0) * 0.4)
        )
      : avgSetoran;
    const predikatLabel = nilaiRata > 0 ? hitungPredikat(nilaiRata) : nilai ? hitungPredikat(nilai.ujianSemester) : 'Jayyid';

    if (!santri) return <p className="text-xs">Data santri tidak ditemukan.</p>;

    const primaryColor = s.warnaTema || '#065f46';
    const goldColor = '#d97706';
    const customFrame = isSafeImageSrc(s.sertifikatFrameUrl) ? s.sertifikatFrameUrl?.trim() : '';
    const customStamp = isSafeImageSrc(s.stempelDataUrl) ? s.stempelDataUrl?.trim() : '';
    const ttlParts = [
      santri.tempatLahir?.trim(),
      santri.tanggalLahir ? formatTanggalIndo(santri.tanggalLahir) : '',
    ].filter(Boolean);
    const ttlText = ttlParts.join(', ');
    const tanggalTerbit = formatTanggalIndo(nilai?.tanggalLulus || todayISO());

    return (
      <div className="cert-print-page">
        <div
          className="cert-sheet mx-auto text-[#14251B] shadow-lg"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, #FFFFFF 0%, #FFFCF3 62%, #F6EED9 100%)',
          }}
        >
          {/* Optional Custom Imported Frame Overlay (PC / Internet URL) */}
          {customFrame && (
            <img
              src={customFrame}
              alt="Bingkai Sertifikat"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-fill pointer-events-none z-20"
            />
          )}

          {/* Outer Thick Emerald Frame */}
          <div
            className="w-full h-full relative box-border"
            style={{
              border: `6px solid ${primaryColor}`,
              padding: '4px',
            }}
          >
            {/* Inner Double Gold Frame */}
            <div
              className="w-full h-full relative box-border flex flex-col justify-between overflow-hidden"
              style={{
                border: `4px double ${goldColor}`,
                padding: '9mm 14mm 8mm',
              }}
            >
              {/* Delicate Inner Hairline Accent */}
              <div
                className="absolute inset-[2.5mm] pointer-events-none"
                style={{ border: `1px solid ${primaryColor}35` }}
              />

              {/* 4 Ornate SVG Corner Ornaments */}
              <CertificateCornerOrnament
                primaryColor={primaryColor}
                goldColor={goldColor}
                className="absolute top-[2mm] left-[2mm] w-[24mm] h-[24mm] pointer-events-none z-10"
              />
              <CertificateCornerOrnament
                primaryColor={primaryColor}
                goldColor={goldColor}
                className="absolute top-[2mm] right-[2mm] w-[24mm] h-[24mm] pointer-events-none z-10 -scale-x-100"
              />
              <CertificateCornerOrnament
                primaryColor={primaryColor}
                goldColor={goldColor}
                className="absolute bottom-[2mm] left-[2mm] w-[24mm] h-[24mm] pointer-events-none z-10 -scale-y-100"
              />
              <CertificateCornerOrnament
                primaryColor={primaryColor}
                goldColor={goldColor}
                className="absolute bottom-[2mm] right-[2mm] w-[24mm] h-[24mm] pointer-events-none z-10 -scale-x-100 -scale-y-100"
              />

              {/* Subtle Large Centered Logo Watermark (opacity 0.06) */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
                <img
                  src={s.logoDataUrl || DEFAULT_LOGO_PATH}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="w-[104mm] h-[104mm] object-contain"
                  style={{ opacity: 0.06 }}
                />
              </div>

              {/* 1. TOP HEADER: Logo, Institution Name, Address & Divider */}
              <div className="relative z-10 text-center">
                <div className="inline-flex items-center justify-center w-[19mm] h-[19mm] rounded-full bg-white p-[1.5mm] shadow-xs"
                  style={{ border: `2px solid ${goldColor}99` }}
                >
                  <img
                    src={s.logoDataUrl || DEFAULT_LOGO_PATH}
                    alt={s.namaTpq}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <h2
                  className="text-[13.5pt] font-extrabold uppercase tracking-[0.14em] leading-tight mt-[2mm]"
                  style={{ color: primaryColor }}
                >
                  {s.namaTpq}
                </h2>
                <p className="text-[8pt] text-[#485C50] mt-[0.8mm]">
                  {s.alamat}
                  {s.kota ? `, ${s.kota}` : ''}
                  {s.nomorStatistik ? ` · NSPQ: ${s.nomorStatistik}` : ''}
                </p>

                {/* Elegant Gold & Emerald Divider */}
                <div className="flex items-center justify-center gap-3 mt-[2.5mm] max-w-[165mm] mx-auto">
                  <div className="h-[1px] flex-1" style={{ background: `linear-gradient(90deg, transparent 0%, ${goldColor} 100%)` }} />
                  <div className="w-[2.6mm] h-[2.6mm] rotate-45 shrink-0" style={{ backgroundColor: primaryColor, border: `1px solid ${goldColor}` }} />
                  <div className="h-[1px] flex-1" style={{ background: `linear-gradient(90deg, ${goldColor} 0%, transparent 100%)` }} />
                </div>
              </div>

              {/* 2. MAIN TITLE: Serif Headline & Automatic Certificate Number */}
              <div className="relative z-10 text-center mt-[1mm]">
                <h1
                  className="font-serif-cert text-[38pt] font-bold tracking-[0.06em] leading-none"
                  style={{ color: primaryColor }}
                >
                  SERTIFIKAT KELULUSAN
                </h1>
                <p className="text-[9pt] font-mono font-medium text-[#485C50] mt-[1.5mm] tracking-wider">
                  Nomor: {nilai?.nomorSertifikat || 'BELUM DITERBITKAN'}
                </p>
              </div>

              {/* 3. MIDDLE BODY: Recipient Name, Identity & Munaqasyah Statement */}
              <div className="relative z-10 text-center max-w-[205mm] mx-auto">
                <p className="font-serif-cert italic text-[14pt] text-[#485C50]">
                  Diberikan kepada:
                </p>

                <div className="inline-block mt-[1.5mm] px-6 pb-[1.5mm] border-b-[2.5px]" style={{ borderColor: goldColor }}>
                  <h3 className="font-serif-cert text-[31pt] font-bold text-[#14251B] leading-tight tracking-wide">
                    {santri.nama}
                  </h3>
                </div>

                <p className="text-[9pt] text-[#485C50] mt-[2.2mm] font-medium">
                  {ttlText ? (
                    <>
                      Tempat / Tanggal Lahir: <strong className="text-[#14251B]">{ttlText}</strong>
                      {' · '}
                    </>
                  ) : null}
                  NIS: <span className="font-mono font-semibold text-[#14251B]">{santri.nis}</span>
                  {kelas?.nama ? (
                    <>
                      {' · '}Kelas: <strong className="text-[#14251B]">{kelas.nama}</strong>
                    </>
                  ) : null}
                </p>

                <p className="text-[10.5pt] text-[#2A3B33] mt-[4mm] leading-[1.65]">
                  Telah menyelesaikan pembelajaran serta dinyatakan{' '}
                  <strong style={{ color: primaryColor }}>LULUS UJIAN / MUNAQASYAH</strong>{' '}
                  Taman Pendidikan Al-Qur&apos;an (TPQ) pada Semester{' '}
                  <strong>{printDoc.semester}</strong> di <strong>{s.namaTpq}</strong> dengan nilai
                  rata-rata{' '}
                  <strong className="font-mono" style={{ color: primaryColor }}>
                    {nilaiRata > 0 ? nilaiRata : nilai?.ujianSemester ?? '-'}
                  </strong>{' '}
                  berpredikat{' '}
                  <span
                    className="inline-block px-2.5 py-0.5 rounded-full font-bold text-[9.5pt] border"
                    style={{
                      color: primaryColor,
                      borderColor: `${goldColor}99`,
                      backgroundColor: '#FEF9EC',
                    }}
                  >
                    {predikatLabel}
                  </span>
                  .
                </p>

                <p className="font-serif-cert italic text-[11.5pt] text-[#5B6B62] mt-[2.5mm]">
                  Semoga ilmu yang diperoleh senantiasa menjadi keberkahan, penyejuk hati, dan
                  cahaya dalam kehidupan.
                </p>
              </div>

              {/* 4. BOTTOM SECTION: Official Seal Emblem Left, Date + Signature + Stamp Right */}
              <div className="relative z-10 flex items-end justify-between px-[6mm] pt-[2mm]">
                {/* Official Emblem Seal Left */}
                <div className="flex flex-col items-center justify-center pb-[1mm]">
                  <div
                    className="w-[24mm] h-[24mm] rounded-full flex flex-col items-center justify-center text-center p-1"
                    style={{
                      border: `2px solid ${goldColor}`,
                      boxShadow: `inset 0 0 0 2px #FFFEFA, inset 0 0 0 3px ${primaryColor}55`,
                      background: 'radial-gradient(circle, #FFFDF5 0%, #FBF0D1 100%)',
                    }}
                  >
                    <p
                      className="text-[5.2pt] font-bold uppercase tracking-wider leading-tight"
                      style={{ color: primaryColor }}
                    >
                      RESMI
                    </p>
                    <p
                      className="font-serif-cert text-[10pt] font-bold leading-none my-[0.5mm]"
                      style={{ color: goldColor }}
                    >
                      LULUS
                    </p>
                    <p
                      className="text-[4.6pt] font-mono uppercase tracking-wide text-[#485C50]"
                    >
                      {s.tahunAjaran}
                    </p>
                  </div>
                </div>

                {/* Right Signature Area */}
                <div className="text-center min-w-[72mm]">
                  <p className="text-[9pt] text-[#485C50]">
                    {s.kota}, {tanggalTerbit}
                  </p>
                  <p className="text-[9.5pt] font-semibold text-[#14251B] mt-[0.5mm]">
                    Kepala {s.namaTpq}
                  </p>

                  {/* Stamp + Signature Stack */}
                  <div className="relative h-[20mm] flex items-center justify-center my-[0.5mm]">
                    {customStamp && (
                      <img
                        src={customStamp}
                        alt="Stempel TPQ"
                        referrerPolicy="no-referrer"
                        className="absolute left-[10mm] top-1/2 -translate-y-1/2 w-[22mm] h-[22mm] object-contain opacity-80 mix-blend-multiply pointer-events-none"
                      />
                    )}
                    {s.ttdKepalaDataUrl && (
                      <img
                        src={s.ttdKepalaDataUrl}
                        alt="Tanda tangan Kepala TPQ"
                        referrerPolicy="no-referrer"
                        className="relative z-10 h-[17mm] max-w-[48mm] object-contain"
                      />
                    )}
                  </div>

                  <p
                    className="text-[10pt] font-bold underline decoration-[1.5px] underline-offset-4 text-[#14251B]"
                  >
                    {s.namaKepala || '_______________________'}
                  </p>
                  {s.nipKepala && (
                    <p className="text-[7.8pt] font-mono text-[#5B6B62] mt-[1mm]">
                      NIP / SK: {s.nipKepala}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (printDoc.type === 'laporan_donatur' || printDoc.type === 'laporan_keuangan') {
    const isDonatur = printDoc.type === 'laporan_donatur';
    const filtered = db.kas
      .filter((k) => (k.status || 'terverifikasi') === 'terverifikasi')
      .filter((k) => k.tanggal >= printDoc.startDate && k.tanggal <= printDoc.endDate)
      .filter((k) => (isDonatur ? k.kategori === 'Donasi' || k.kategori === 'Infaq' || k.jenis === 'pengeluaran' : true))
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));

    let running = 0;
    const totalMasuk = filtered
      .filter((k) => k.jenis === 'pemasukan')
      .reduce((acc, k) => acc + k.nominal, 0);
    const totalKeluar = filtered
      .filter((k) => k.jenis === 'pengeluaran')
      .reduce((acc, k) => acc + k.nominal, 0);

    return (
      <div className="print-sheet text-[#14201C]">
        <KopSurat />
        <div className="text-center mb-4">
          <h2 className="text-base font-bold uppercase tracking-wide" style={{ color: s.warnaTema }}>
            {isDonatur ? 'Laporan Khusus Donatur & Infaq' : 'Laporan Buku Kas Umum'}
          </h2>
          <p className="text-xs text-[#4B5B55] mt-0.5">
            Periode: {formatTanggalIndo(printDoc.startDate)} s/d {formatTanggalIndo(printDoc.endDate)}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-4 text-xs">
          <div className="border border-[#CBD5D0] p-3">
            <p className="text-[#6C7D76]">Total Pemasukan</p>
            <p className="font-mono font-bold text-sm text-[#15803D] mt-0.5">
              {formatRupiah(totalMasuk)}
            </p>
          </div>
          <div className="border border-[#CBD5D0] p-3">
            <p className="text-[#6C7D76]">Total Pengeluaran</p>
            <p className="font-mono font-bold text-sm text-[#DC2626] mt-0.5">
              {formatRupiah(totalKeluar)}
            </p>
          </div>
          <div className="border border-[#CBD5D0] p-3">
            <p className="text-[#6C7D76]">Saldo Periode</p>
            <p className="font-mono font-bold text-sm mt-0.5" style={{ color: s.warnaTema }}>
              {formatRupiah(totalMasuk - totalKeluar)}
            </p>
          </div>
        </div>

        <table className="w-full text-[11px] border border-[#CBD5D0]">
          <thead className="bg-[#F6F8F7]">
            <tr className="border-b border-[#CBD5D0]">
              <th className="py-2 px-2 text-left">Tanggal</th>
              <th className="py-2 px-2 text-left">Kategori</th>
              <th className="py-2 px-2 text-left">Uraian {isDonatur ? '/ Donatur' : ''}</th>
              <th className="py-2 px-2 text-right">Masuk</th>
              <th className="py-2 px-2 text-right">Keluar</th>
              <th className="py-2 px-2 text-right">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((k) => {
              running += k.jenis === 'pemasukan' ? k.nominal : -k.nominal;
              return (
                <tr key={k.id} className="border-b border-[#E1E7E4]">
                  <td className="py-1.5 px-2 font-mono whitespace-nowrap">
                    {formatTanggalIndo(k.tanggal)}
                  </td>
                  <td className="py-1.5 px-2 whitespace-nowrap">{k.kategori}</td>
                  <td className="py-1.5 px-2">
                    {k.keterangan}
                    {k.donatur ? ` (${k.donatur})` : ''}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono">
                    {k.jenis === 'pemasukan' ? formatRupiah(k.nominal) : '-'}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono">
                    {k.jenis === 'pengeluaran' ? formatRupiah(k.nominal) : '-'}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono font-medium">
                    {formatRupiah(running)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <SignatureBlock
          leftTitle="Bendahara TPQ"
          leftName="Pengelola Keuangan"
          rightTitle="Mengetahui, Kepala TPQ"
        />
      </div>
    );
  }

  if (printDoc.type === 'laporan_absensi') {
    const santriFiltered = db.santri.filter((st) =>
      printDoc.kelasId === 'all' ? true : st.kelasId === printDoc.kelasId
    );
    const kelasName =
      printDoc.kelasId === 'all'
        ? 'Semua Kelas'
        : db.kelas.find((k) => k.id === printDoc.kelasId)?.nama || '-';

    return (
      <div className="print-sheet text-[#14201C]">
        <KopSurat />
        <div className="text-center mb-4">
          <h2 className="text-base font-bold uppercase tracking-wide" style={{ color: s.warnaTema }}>
            Laporan Rekapitulasi Absensi Santri
          </h2>
          <p className="text-xs text-[#4B5B55] mt-0.5">
            Periode: {getPeriodeLabel(printDoc.periode)} · {kelasName}
          </p>
        </div>

        <table className="w-full text-xs border border-[#CBD5D0]">
          <thead className="bg-[#F6F8F7]">
            <tr className="border-b border-[#CBD5D0]">
              <th className="py-2 px-2 text-left">NIS</th>
              <th className="py-2 px-2 text-left">Nama Santri</th>
              <th className="py-2 px-2 text-left">Kelas</th>
              <th className="py-2 px-2 text-center">Hadir</th>
              <th className="py-2 px-2 text-center">Izin</th>
              <th className="py-2 px-2 text-center">Sakit</th>
              <th className="py-2 px-2 text-center">Alfa</th>
              <th className="py-2 px-2 text-right">% Hadir</th>
            </tr>
          </thead>
          <tbody>
            {santriFiltered.map((st) => {
              const logs = db.absensiSantri.filter(
                (a) => a.santriId === st.id && a.tanggal.startsWith(printDoc.periode)
              );
              const h = logs.filter((l) => l.status === 'H').length;
              const i = logs.filter((l) => l.status === 'I').length;
              const sk = logs.filter((l) => l.status === 'S').length;
              const a = logs.filter((l) => l.status === 'A').length;
              const pct = logs.length > 0 ? Math.round((h / logs.length) * 100) : 0;
              return (
                <tr key={st.id} className="border-b border-[#E1E7E4]">
                  <td className="py-2 px-2 font-mono">{st.nis}</td>
                  <td className="py-2 px-2 font-medium">{st.nama}</td>
                  <td className="py-2 px-2">
                    {db.kelas.find((k) => k.id === st.kelasId)?.nama || '-'}
                  </td>
                  <td className="py-2 px-2 text-center font-mono">{h}</td>
                  <td className="py-2 px-2 text-center font-mono">{i}</td>
                  <td className="py-2 px-2 text-center font-mono">{sk}</td>
                  <td className="py-2 px-2 text-center font-mono">{a}</td>
                  <td className="py-2 px-2 text-right font-mono font-semibold">{pct}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <SignatureBlock rightTitle="Mengetahui, Kepala TPQ" />
      </div>
    );
  }

  if (printDoc.type === 'laporan_hafalan') {
    const filtered = db.setoran
      .filter((l) => l.tanggal.startsWith(printDoc.periode))
      .filter((l) => {
        if (printDoc.kelasId === 'all') return true;
        const st = db.santri.find((x) => x.id === l.santriId);
        return st?.kelasId === printDoc.kelasId;
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

    return (
      <div className="print-sheet text-[#14201C]">
        <KopSurat />
        <div className="text-center mb-4">
          <h2 className="text-base font-bold uppercase tracking-wide" style={{ color: s.warnaTema }}>
            Laporan Perkembangan Hafalan &amp; Tilawah
          </h2>
          <p className="text-xs text-[#4B5B55] mt-0.5">
            Periode: {getPeriodeLabel(printDoc.periode)}
          </p>
        </div>

        <table className="w-full text-[11px] border border-[#CBD5D0]">
          <thead className="bg-[#F6F8F7]">
            <tr className="border-b border-[#CBD5D0]">
              <th className="py-2 px-2 text-left">Tanggal</th>
              <th className="py-2 px-2 text-left">Santri</th>
              <th className="py-2 px-2 text-left">Kategori</th>
              <th className="py-2 px-2 text-left">Materi / Ayat</th>
              <th className="py-2 px-2 text-right">Rata-rata</th>
              <th className="py-2 px-2 text-left">Predikat</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((l) => (
              <tr key={l.id} className="border-b border-[#E1E7E4]">
                <td className="py-1.5 px-2 font-mono">{formatTanggalIndo(l.tanggal)}</td>
                <td className="py-1.5 px-2 font-medium">
                  {db.santri.find((st) => st.id === l.santriId)?.nama || '-'}
                </td>
                <td className="py-1.5 px-2">{l.kategori}</td>
                <td className="py-1.5 px-2">
                  {l.juz > 0 ? `Juz ${l.juz} · ` : ''}
                  {l.suratAtauJilid} ({l.ayatAtauHalaman})
                </td>
                <td className="py-1.5 px-2 text-right font-mono font-semibold">{l.rataRata}</td>
                <td className="py-1.5 px-2">{l.predikat}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <SignatureBlock rightTitle="Mengetahui, Kepala TPQ" />
      </div>
    );
  }

  if (printDoc.type === 'kartu_santri') {
    const selected = db.santri.filter((st) => printDoc.santriIds.includes(st.id));
    const pageSize = 8;
    const pages: Array<typeof selected> = [];
    for (let i = 0; i < selected.length; i += pageSize) {
      pages.push(selected.slice(i, i + pageSize));
    }

    return (
      <div className="print-sheet text-[#14251B] space-y-6 print:space-y-0">
        {pages.map((pageCards, pageIdx) => (
          <div
            key={`page-${pageIdx}`}
            className={`id-card-a4-page ${pageIdx > 0 ? 'print-page-break pt-6 print:pt-0' : ''}`}
          >
            <div className="mb-3 flex items-center justify-between text-[11px] text-[#687B70] print:hidden">
              <span>
                Halaman {pageIdx + 1} dari {pages.length} ({pageCards.length} kartu · ukuran standar 85.6mm × 54mm)
              </span>
              <span>8 kartu / lembar A4</span>
            </div>

            <div className="id-card-grid">
              {pageCards.map((st) => {
                const kls = db.kelas.find((k) => k.id === st.kelasId);
                const qrValue = st.nis?.trim() || st.id;
                return (
                  <div
                    key={st.id}
                    className="id-card-cr80 print-avoid-break relative flex flex-col justify-between overflow-hidden rounded-[3mm] bg-white border border-dashed border-[#B7C2BC] print:border-[#94A39D]"
                  >
                    {/* Header with brand color, logo & institution name */}
                    <div
                      className="flex items-center gap-[2.2mm] px-[3.5mm] py-[2.4mm] text-white"
                      style={{ backgroundColor: s.warnaTema }}
                    >
                      <div className="w-[7.2mm] h-[7.2mm] rounded-[1.5mm] bg-white p-[0.6mm] flex items-center justify-center shrink-0">
                        <img
                          src={s.logoDataUrl || DEFAULT_LOGO_PATH}
                          alt={s.namaTpq}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 leading-tight">
                        <p className="text-[7.5pt] font-bold uppercase tracking-wide truncate">
                          {s.namaTpq}
                        </p>
                        <p className="text-[5.5pt] text-white/85 uppercase tracking-[0.08em]">
                          Kartu Absensi Santri
                        </p>
                      </div>
                    </div>

                    {/* Body: Identity left, crisp QR right */}
                    <div className="flex-1 flex items-center justify-between gap-[2.5mm] px-[3.5mm] py-[2.5mm] min-h-0">
                      <div className="min-w-0 flex-1 space-y-[1.2mm]">
                        <div>
                          <p className="text-[5.2pt] uppercase tracking-wider text-[#687B70] font-semibold">
                            Nama Santri
                          </p>
                          <p className="text-[9.5pt] font-extrabold text-[#14251B] leading-[1.15] line-clamp-2">
                            {st.nama}
                          </p>
                        </div>
                        <div className="pt-[0.5mm]">
                          <p className="text-[5.2pt] uppercase tracking-wider text-[#687B70] font-semibold">
                            Kelas
                          </p>
                          <p className="text-[7pt] font-semibold text-[#334139] truncate">
                            {kls?.nama || '-'}
                          </p>
                        </div>
                        <div className="pt-[0.5mm]">
                          <p className="text-[5.2pt] uppercase tracking-wider text-[#687B70] font-semibold">
                            NIS
                          </p>
                          <span
                            className="inline-block font-mono text-[7pt] font-bold px-[1.8mm] py-[0.4mm] rounded-[1mm] border"
                            style={{
                              color: s.warnaTema,
                              borderColor: `${s.warnaTema}40`,
                              backgroundColor: `${s.warnaTema}10`,
                            }}
                          >
                            {st.nis || st.id}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 flex flex-col items-center">
                        <div
                          className="p-[1.5mm] rounded-[2mm] bg-white border-[1.2px] flex items-center justify-center"
                          style={{ borderColor: `${s.warnaTema}55` }}
                        >
                          <QRCodeSVG
                            value={qrValue}
                            size={96}
                            level="M"
                            className="w-[22.5mm] h-[22.5mm] block"
                          />
                        </div>
                        <p className="text-[4.8pt] font-mono text-[#687B70] mt-[0.8mm] tracking-wider uppercase">
                          Scan Absensi
                        </p>
                      </div>
                    </div>

                    {/* Bottom accent stripe */}
                    <div
                      className="h-[1.8mm] w-full"
                      style={{
                        background: `linear-gradient(90deg, ${s.warnaTema} 0%, #D4A72C 100%)`,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return null;
};

export const PrintPortal: React.FC = () => {
  const { db, printDoc, closePrint, triggerPrint, updateDb, notify } = useApp();
  const [framePanelOpen, setFramePanelOpen] = useState(false);
  const [frameUrlInput, setFrameUrlInput] = useState('');

  if (!printDoc) return null;

  const isCards = printDoc.type === 'kartu_santri';
  const isCert = printDoc.type === 'sertifikat';
  const activeFrameUrl = db?.settings.sertifikatFrameUrl || '';

  const handleUploadFramePc = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024 * 3) {
      notify('Ukuran file bingkai maksimal 3 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        updateDb(
          (prev) => ({
            ...prev,
            settings: { ...prev.settings, sertifikatFrameUrl: reader.result as string },
          }),
          {
            action: 'update',
            entity: 'Pengaturan Lembaga',
            summary: 'Mengimpor bingkai sertifikat dari perangkat',
          }
        );
        notify('Bingkai sertifikat dari perangkat berhasil diterapkan!', 'success');
        setFramePanelOpen(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleApplyFrameUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = frameUrlInput.trim();
    if (!isSafeImageSrc(trimmed)) {
      notify('Masukkan URL gambar yang valid (diawali https:// atau http://).', 'error');
      return;
    }
    updateDb(
      (prev) => ({
        ...prev,
        settings: { ...prev.settings, sertifikatFrameUrl: trimmed },
      }),
      {
        action: 'update',
        entity: 'Pengaturan Lembaga',
        summary: 'Mengimpor bingkai sertifikat dari URL internet',
      }
    );
    notify('Bingkai sertifikat dari URL berhasil diterapkan!', 'success');
    setFrameUrlInput('');
    setFramePanelOpen(false);
  };

  const handleClearFrame = () => {
    updateDb(
      (prev) => ({
        ...prev,
        settings: { ...prev.settings, sertifikatFrameUrl: '' },
      }),
      {
        action: 'update',
        entity: 'Pengaturan Lembaga',
        summary: 'Mengembalikan bingkai sertifikat ke desain klasik bawaan',
      }
    );
    notify('Kembali ke bingkai klasik hijau emas bawaan.', 'info');
  };

  return (
    <>
      {/* Interactive Preview Modal (hidden when printing) */}
      <div
        className="fixed inset-0 z-[70] bg-[#0D1A15]/65 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 no-print print:hidden"
        onClick={closePrint}
      >
        <div
          className={`bg-white rounded-2xl border border-[#E1E7E4] shadow-2xl w-full max-h-[94vh] flex flex-col overflow-hidden ${
            isCert ? 'max-w-[1220px]' : 'max-w-5xl'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#E1E7E4] shrink-0 print:hidden">
            <div>
              <h3 className="text-sm font-semibold text-[#14201C]">
                {isCert
                  ? 'Pratinjau Sertifikat Kelulusan (A4 Landscape)'
                  : isCards
                  ? `Pratinjau Cetak Kartu QR Santri (${printDoc.santriIds.length} kartu)`
                  : 'Pratinjau Dokumen Cetak'}
              </h3>
              <p className="text-xs text-[#6C7D76]">
                {isCert
                  ? 'Presisi 1 halaman penuh (297mm × 210mm) · Aktifkan "Background graphics" saat Print / Save PDF'
                  : isCards
                  ? 'Ukuran standar ID Card (85.6mm × 54mm) · Otomatis tersusun 8 kartu per halaman A4'
                  : 'Dilengkapi Kop Surat & format siap cetak A4 / Simpan PDF'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isCert && (
                <button
                  type="button"
                  onClick={() => {
                    setFrameUrlInput(activeFrameUrl.startsWith('http') ? activeFrameUrl : '');
                    setFramePanelOpen((v) => !v);
                  }}
                  className="px-3.5 py-2 rounded-full border border-[#D4DDD8] hover:border-brand text-xs font-semibold text-[#14251B] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 text-brand" />
                  Import Frame
                </button>
              )}
              <button
                type="button"
                onClick={triggerPrint}
                className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print / Simpan PDF
              </button>
              <button
                type="button"
                onClick={closePrint}
                aria-label="Tutup pratinjau"
                className="p-2 rounded-full text-[#6C7D76] hover:bg-[#F1F5F3] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Optional Inline Frame Importer Bar for Certificates */}
          {isCert && framePanelOpen && (
            <div className="px-4 sm:px-5 py-3.5 bg-[#FAF7EE] border-b border-[#E6DFCD] flex flex-col lg:flex-row lg:items-center gap-3 text-xs shrink-0 print:hidden">
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3.5 py-2 rounded-full bg-white border border-[#DDD5BF] hover:border-brand font-semibold text-[#14251B] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-brand" />
                  Upload dari PC / HP
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleUploadFramePc}
                    className="hidden"
                  />
                </label>
                {activeFrameUrl && (
                  <button
                    type="button"
                    onClick={handleClearFrame}
                    className="px-3 py-2 rounded-full bg-white border border-[#FECACA] text-[#DC2626] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus Frame Kustom
                  </button>
                )}
              </div>

              <form onSubmit={handleApplyFrameUrl} className="flex-1 flex flex-wrap sm:flex-nowrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Link2 className="w-3.5 h-3.5 text-[#687B70] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={frameUrlInput}
                    onChange={(e) => setFrameUrlInput(e.target.value)}
                    placeholder="Atau tempel URL gambar frame PNG transparan (https://...)"
                    className="w-full h-9 pl-8 pr-3 rounded-full bg-white border border-[#DDD5BF] text-xs focus:outline-none focus:border-brand"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 h-9 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold whitespace-nowrap cursor-pointer"
                >
                  Terapkan URL
                </button>
              </form>
            </div>
          )}

          {/* Scrollable centered preview canvas */}
          <div className="flex-1 overflow-auto bg-[#E5EAE7] p-3 sm:p-6">
            {isCert ? (
              <div className="min-w-fit flex justify-center mx-auto py-1">
                <DocumentBody />
              </div>
            ) : (
              <div className="bg-white shadow-sm border border-[#E1E7E4] mx-auto max-w-[210mm] p-6 sm:p-8 rounded-md">
                <DocumentBody />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated Print-Only Output (rendered cleanly on A4) */}
      <div className="print-only-container">
        <DocumentBody />
      </div>
    </>
  );
};
