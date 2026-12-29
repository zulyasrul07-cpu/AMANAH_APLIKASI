import * as XLSX from 'xlsx';
import type { Predikat, SetoranHafalan, SetoranKategori } from './types';

export const DEFAULT_LOGO_PATH = '/src/assets/images/tpq_default_logo_1798343591450.jpg';
export const LOGIN_HERO_PATH = '/src/assets/images/tpq_login_hero_1798343591206.jpg';

const BULAN_INDO = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatTanggalIndo(isoDate: string | undefined): string {
  if (!isoDate) return '-';
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!BULAN_INDO[month]) return isoDate;
  return `${day} ${BULAN_INDO[month]} ${year}`;
}

export function getPeriodeLabel(periode: string): string {
  if (!/^\d{4}-\d{2}$/.test(periode)) return periode;
  const [y, m] = periode.split('-').map(Number);
  if (!BULAN_INDO[m - 1]) return periode;
  return `${BULAN_INDO[m - 1]} ${y}`;
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function currentPeriode(): string {
  return todayISO().slice(0, 7);
}

export function shiftPeriode(periode: string, deltaMonths: number): string {
  const [y, m] = periode.split('-').map(Number);
  const dt = new Date(y, m - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function hitungPredikat(avg: number): Predikat {
  if (avg >= 90) return 'Mumtaz';
  if (avg >= 80) return 'Jayyid Jiddan';
  if (avg >= 70) return 'Jayyid';
  return 'Maqbul';
}

export function hitungPredikatSikap(score: number): string {
  if (score >= 90) return 'Sangat Baik (A)';
  if (score >= 80) return 'Baik (B)';
  if (score >= 70) return 'Cukup (C)';
  return 'Perlu Bimbingan (D)';
}

export function statusKehadiranLabel(status: 'H' | 'I' | 'S' | 'A'): string {
  switch (status) {
    case 'H':
      return 'Hadir';
    case 'I':
      return 'Izin';
    case 'S':
      return 'Sakit';
    case 'A':
      return 'Alfa';
  }
}

export function statusBillLabel(status: string): string {
  switch (status) {
    case 'lunas':
      return 'Lunas';
    case 'menunggu_verifikasi':
      return 'Menunggu Verifikasi';
    case 'ditolak':
      return 'Ditolak';
    default:
      return 'Belum Bayar';
  }
}

export function buildWaReminderUrl(params: {
  telepon: string;
  namaWali: string;
  namaSantri: string;
  rincianBulan: string[];
  totalTunggakan: number;
  namaTpq: string;
  bankInfo: string;
}): string {
  let cleanPhone = params.telepon.replace(/\D/g, '');
  if (cleanPhone.startsWith('0')) {
    cleanPhone = `62${cleanPhone.slice(1)}`;
  } else if (!cleanPhone.startsWith('62') && cleanPhone.length > 0) {
    cleanPhone = `62${cleanPhone}`;
  }

  const listBulan = params.rincianBulan.map((b, i) => `${i + 1}. ${b}`).join('\n');
  const message = [
    `Assalamu'alaikum Warahmatullahi Wabarakatuh,`,
    `Yth. Bapak/Ibu ${params.namaWali},`,
    ``,
    `Kami dari bagian administrasi *${params.namaTpq}* bermaksud menyampaikan informasi pengingat tagihan infaq/SPP atas nama ananda:`,
    `*Nama Santri:* ${params.namaSantri}`,
    ``,
    `*Rincian Bulan Menunggak:*`,
    listBulan,
    ``,
    `*Total Tagihan:* ${formatRupiah(params.totalTunggakan)}`,
    ``,
    `Pembayaran dapat dilakukan secara tunai di kantor TPQ atau melalui transfer ke:`,
    `${params.bankInfo}`,
    ``,
    `Apabila sudah melakukan transfer, mohon unggah bukti transfer melalui portal Wali Santri. Atas perhatian dan kerja samanya kami ucapkan Jazakumullahu Khairan Katsiran.`,
    `Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
  ].join('\n');

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function normalizeWaNumber(rawPhone: string | undefined): string {
  let clean = String(rawPhone ?? '').replace(/\D/g, '');
  if (clean.startsWith('0')) {
    clean = `62${clean.slice(1)}`;
  } else if (clean.length > 0 && !clean.startsWith('62')) {
    clean = `62${clean}`;
  }
  return clean;
}

export function buildForgotPasswordWaUrl(params: {
  adminPhone?: string;
  identifier: string;
  namaTpq: string;
}): string {
  const cleanPhone = normalizeWaNumber(params.adminPhone);
  const message = [
    `Assalamu'alaikum Admin *${params.namaTpq}*,`,
    ``,
    `Saya ingin mengajukan permintaan *reset password* untuk akun portal TPQ saya:`,
    `*Username / No. HP:* ${params.identifier.trim()}`,
    ``,
    `Mohon bantuannya untuk mengatur ulang password akun tersebut. Terima kasih.`,
  ].join('\n');

  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildResetPasswordWaUrl(params: {
  targetPhone?: string;
  nama: string;
  username: string;
  newPassword: string;
  namaTpq: string;
}): string {
  const cleanPhone = normalizeWaNumber(params.targetPhone);
  const message = [
    `Assalamu'alaikum Bapak/Ibu *${params.nama}*,`,
    ``,
    `Password akun portal *${params.namaTpq}* Anda telah direset oleh Admin:`,
    `*Username:* ${params.username}`,
    `*Password Baru:* ${params.newPassword}`,
    ``,
    `Silakan masuk kembali menggunakan kredensial di atas, lalu segera ganti password Anda melalui menu *Profil Saya*. Terima kasih.`,
  ].join('\n');

  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildPayrollWaUrl(params: {
  telepon?: string;
  namaUstadz: string;
  bulanLabel: string;
  sesiMengajar: number;
  honorMengajarTotal: number;
  sesiBadal: number;
  honorBadalTotal: number;
  gajiPokok: number;
  tunjangan: number;
  bonus: number;
  potongan: number;
  totalDiterima: number;
  status: 'draf' | 'dibayarkan';
  tanggalBayar?: string;
  catatan?: string;
  namaTpq: string;
}): string {
  const cleanPhone = normalizeWaNumber(params.telepon);
  const lines = [
    `Assalamu'alaikum Ustadz/ah *${params.namaUstadz}*,`,
    ``,
    `Berikut rincian slip gaji *${params.namaTpq}* periode *${params.bulanLabel}*:`,
    `• Honor Mengajar (${params.sesiMengajar} sesi): ${formatRupiah(params.honorMengajarTotal)}`,
    `• Honor Badal (${params.sesiBadal} sesi): ${formatRupiah(params.honorBadalTotal)}`,
    `• Gaji Pokok: ${formatRupiah(params.gajiPokok)}`,
    `• Tunjangan: ${formatRupiah(params.tunjangan)}`,
    ...(params.bonus > 0 ? [`• Bonus: ${formatRupiah(params.bonus)}`] : []),
    ...(params.potongan > 0 ? [`• Potongan: -${formatRupiah(params.potongan)}`] : []),
    ``,
    `*Total Diterima:* ${formatRupiah(params.totalDiterima)}`,
    `*Status:* ${
      params.status === 'dibayarkan'
        ? `Sudah Dibayarkan${params.tanggalBayar ? ` (${formatTanggalIndo(params.tanggalBayar)})` : ''}`
        : 'Draf Perhitungan'
    }`,
    ...(params.catatan?.trim() ? [`*Catatan:* ${params.catatan.trim()}`] : []),
    ``,
    `Jazakumullahu Khairan Katsiran atas dedikasi mengajarnya.`,
  ];

  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(lines.join('\n'))}`
    : `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Menghasilkan auto-fill Juz, Surat/Jilid, dan Ayat/Halaman lanjutan
 * berdasarkan catatan setoran terakhir santri pada kategori terkait.
 */
export function getAutoFillSetoran(
  logs: SetoranHafalan[],
  santriId: string,
  kategori: SetoranKategori
): { juz: number; suratAtauJilid: string; ayatAtauHalaman: string; referensiTerakhir?: string } {
  const filtered = logs
    .filter((l) => l.santriId === santriId && l.kategori === kategori)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  if (filtered.length === 0) {
    if (kategori === "Iqra'") {
      return { juz: 0, suratAtauJilid: "Iqra' Jilid 1", ayatAtauHalaman: 'Halaman 1–2' };
    }
    if (kategori === 'Tilawah') {
      return { juz: 1, suratAtauJilid: 'Al-Baqarah', ayatAtauHalaman: 'Ayat 1–10' };
    }
    return { juz: 30, suratAtauJilid: 'An-Naba', ayatAtauHalaman: 'Ayat 1–10' };
  }

  const last = filtered[0];
  const ref = `${last.suratAtauJilid} (${last.ayatAtauHalaman})`;

  // Parse trailing range e.g. "Ayat 1-10" or "Ayat 11–20" or "Halaman 12"
  const rangeMatch = last.ayatAtauHalaman.match(/(\d+)\s*[–-]\s*(\d+)/);
  const singleMatch = last.ayatAtauHalaman.match(/(\d+)/);

  if (kategori === "Iqra'") {
    const nextPage = rangeMatch
      ? Number(rangeMatch[2]) + 1
      : singleMatch
      ? Number(singleMatch[1]) + 1
      : 1;
    const endPage = nextPage + 1;
    return {
      juz: 0,
      suratAtauJilid: last.suratAtauJilid,
      ayatAtauHalaman: `Halaman ${nextPage}–${endPage}`,
      referensiTerakhir: ref,
    };
  }

  const span = rangeMatch ? Math.max(5, Number(rangeMatch[2]) - Number(rangeMatch[1]) + 1) : 10;
  const startNext = rangeMatch
    ? Number(rangeMatch[2]) + 1
    : singleMatch
    ? Number(singleMatch[1]) + 1
    : 1;
  const endNext = startNext + span - 1;

  return {
    juz: last.juz || 30,
    suratAtauJilid: last.suratAtauJilid,
    ayatAtauHalaman: `Ayat ${startNext}–${endNext}`,
    referensiTerakhir: ref,
  };
}

export function slugUsername(prefix: string, fullName: string): string {
  const first = fullName
    .toLowerCase()
    .replace(/[^a-z\s]/g, '')
    .trim()
    .split(/\s+/)[0] || 'user';
  const suffix = Math.floor(100 + Math.random() * 899);
  return `${prefix}.${first}${suffix}`;
}

export function generateCertificateNumber(existingCount: number, year?: number): string {
  const y = year ?? new Date().getFullYear();
  return `SERT/TPQ/${y}/${String(existingCount + 1).padStart(3, '0')}`;
}

export function generateKuitansiNumber(existingCount: number): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `KWT/${y}${m}/${String(existingCount + 1).padStart(4, '0')}`;
}

export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (v: string | number) => {
    const s = String(v ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadImportTemplate(): void {
  const wb = XLSX.utils.book_new();

  const santriData = [
    {
      NIS: 'TPQ-2026-011',
      NamaSantri: 'Ahmad Fathan',
      JenisKelamin: 'L',
      TempatLahir: 'Bandung',
      TanggalLahir: '2016-04-12',
      Kelas: 'Kelas A - Iqra & Dasar',
      NamaWali: 'Bapak Ridwan Kamil',
      TeleponWali: '081299887766',
      Alamat: 'Jl. Melati No. 14',
      NominalSPP: 75000,
      TunggakanLama: 150000,
    },
    {
      NIS: 'TPQ-2026-012',
      NamaSantri: 'Salma Khairunnisa',
      JenisKelamin: 'P',
      TempatLahir: 'Bandung',
      TanggalLahir: '2015-08-21',
      Kelas: 'Kelas B - Tahfidz',
      NamaWali: 'Ibu Aminah',
      TeleponWali: '081344556677',
      Alamat: 'Jl. Kenanga No. 8',
      NominalSPP: 75000,
      TunggakanLama: 0,
    },
  ];
  const ustadzData = [
    {
      NIP: 'UST-003',
      NamaUstadz: 'Ustadz Hasan Al-Banna',
      JenisKelamin: 'L',
      Telepon: '081233445566',
      Jabatan: 'Pengajar Tahfidz',
      GajiPokok: 600000,
      Tunjangan: 150000,
    },
  ];
  const kelasData = [
    {
      Kode: 'KLS-C',
      NamaKelas: 'Kelas C - Tahsin Dewasa',
      Tingkat: 'Pra-Tahfidz',
      Jadwal: 'Senin, Rabu, Jumat (16.00 - 17.30)',
      Kapasitas: 20,
    },
  ];

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(santriData), 'Santri');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ustadzData), 'Ustadz');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kelasData), 'Kelas');

  XLSX.writeFile(wb, 'Template_Import_TPQ.xlsx');
}

export async function parseExcelOrCSV(file: File): Promise<{
  santri: Record<string, string | number>[];
  ustadz: Record<string, string | number>[];
  kelas: Record<string, string | number>[];
}> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });

  const sheetToRows = (sheetName?: string) => {
    if (!sheetName || !wb.Sheets[sheetName]) return [];
    return XLSX.utils.sheet_to_json<Record<string, string | number>>(wb.Sheets[sheetName], { defval: '' });
  };

  const names = wb.SheetNames;
  const santriSheet = names.find((n) => n.toLowerCase().includes('santri'));
  const ustadzSheet = names.find((n) => n.toLowerCase().includes('ustadz'));
  const kelasSheet = names.find((n) => n.toLowerCase().includes('kelas'));

  if (!santriSheet && !ustadzSheet && !kelasSheet && names.length > 0) {
    // Single-sheet CSV/Excel: assume Santri
    return {
      santri: sheetToRows(names[0]),
      ustadz: [],
      kelas: [],
    };
  }

  return {
    santri: sheetToRows(santriSheet),
    ustadz: sheetToRows(ustadzSheet),
    kelas: sheetToRows(kelasSheet),
  };
}

export function darkenHex(hex: string, amount = 0.18): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#0B523F';
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function lightenHex(hex: string, factor = 0.91): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#EBF4F0';
  const r = Math.round(parseInt(clean.slice(0, 2), 16) + (255 - parseInt(clean.slice(0, 2), 16)) * factor);
  const g = Math.round(parseInt(clean.slice(2, 4), 16) + (255 - parseInt(clean.slice(2, 4), 16)) * factor);
  const b = Math.round(parseInt(clean.slice(4, 6), 16) + (255 - parseInt(clean.slice(4, 6), 16)) * factor);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
