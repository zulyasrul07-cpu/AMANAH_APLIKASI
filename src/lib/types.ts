export type UserRole = 'admin' | 'ustadz' | 'wali';

export type AttendanceStatus = 'H' | 'I' | 'S' | 'A';

export type SetoranKategori = 'Ziyadah' | 'Murajaah' | 'Tilawah' | "Iqra'";

export type Predikat = 'Mumtaz' | 'Jayyid Jiddan' | 'Jayyid' | 'Maqbul';

export type BillStatus = 'belum_bayar' | 'menunggu_verifikasi' | 'lunas' | 'ditolak';

export type KasJenis = 'pemasukan' | 'pengeluaran';

export type KasKategori =
  | 'SPP'
  | 'Infaq'
  | 'Donasi'
  | 'Pendaftaran'
  | 'Operasional'
  | 'Honor Ustadz'
  | 'Sarana Prasarana'
  | 'Lainnya';

export interface InstitutionSettings {
  namaTpq: string;
  tagline: string;
  nomorStatistik: string;
  alamat: string;
  kota: string;
  telepon: string;
  email: string;
  tahunAjaran: string;
  semesterAktif: string;
  namaKepala: string;
  nipKepala: string;
  logoDataUrl: string;
  ttdKepalaDataUrl: string;
  stempelDataUrl?: string;
  sertifikatFrameUrl?: string;
  warnaTema: string;
  nominalSppDefault: number;
  honorPerSesi: number;
  honorBadal: number;
  gajiPokokDefault: number;
  bankNama: string;
  bankRekening: string;
  bankAtasNama: string;
}

export interface UserAccount {
  id: string;
  username: string;
  password: string;
  nama: string;
  role: UserRole;
  refId?: string; // ustadzId or waliId
  telepon?: string;
  aktif?: boolean; // default true
  fotoDataUrl?: string;
}

export interface Ustadz {
  id: string;
  nip: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  telepon: string;
  alamat: string;
  jabatan: string;
  pendidikan: string;
  tanggalGabung: string;
  gajiPokok: number;
  tunjangan: number;
  status: 'aktif' | 'nonaktif';
}

export interface Kelas {
  id: string;
  kode: string;
  nama: string;
  tingkat: string;
  ustadzId: string;
  jadwal: string;
  kapasitas: number;
}

export interface Wali {
  id: string;
  nama: string;
  telepon: string;
  alamat: string;
  pekerjaan: string;
}

export interface Santri {
  id: string;
  nis: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  tempatLahir: string;
  tanggalLahir: string;
  kelasId: string;
  waliId: string;
  tanggalMasuk: string;
  nominalSpp: number;
  status: 'aktif' | 'lulus' | 'cuti';
  targetJuz: number;
}

export interface TagihanSPP {
  id: string;
  santriId: string;
  periode: string; // YYYY-MM or label like "Tunggakan Awal 2026"
  bulanLabel: string;
  nominal: number;
  status: BillStatus;
  tanggalGenerate: string;
  tanggalBayar?: string;
  metodeBayar?: 'Tunai' | 'Transfer';
  noKuitansi?: string;
  buktiTransferUrl?: string;
  tanggalUploadBukti?: string;
  catatanPembayaran?: string;
  kasTransaksiId?: string;
}

export type KasStatus = 'terverifikasi' | 'sementara';

export interface TransaksiKas {
  id: string;
  tanggal: string; // YYYY-MM-DD
  jenis: KasJenis;
  kategori: KasKategori;
  keterangan: string;
  donatur?: string;
  nominal: number;
  referensi?: string;
  dicatatOleh: string;
  status?: KasStatus;
  diverifikasiOleh?: string;
  tanggalVerifikasi?: string;
}

export interface AbsensiSantri {
  id: string;
  tanggal: string; // YYYY-MM-DD
  kelasId: string;
  santriId: string;
  status: AttendanceStatus;
  keterangan: string;
  metode: 'manual' | 'qr';
  dicatatOleh: string;
}

export type AbsensiUstadzStatus = 'menunggu' | 'disetujui' | 'ditolak';

export interface AbsensiLokasi {
  lat: number;
  lng: number;
  accuracy?: number;
  capturedAt: string;
}

export interface AbsensiUstadz {
  id: string;
  tanggal: string; // YYYY-MM-DD
  ustadzId: string; // yang hadir & mendapat honor
  kelasId: string;
  jumlahSesi: number;
  isBadal: boolean;
  ustadzDigantikanId?: string; // jika badal
  materi: string;
  waktuCheckIn: string;
  metode?: 'manual' | 'swafoto';
  statusVerifikasi?: AbsensiUstadzStatus;
  swafotoDataUrl?: string;
  lokasi?: AbsensiLokasi;
  diajukanPada?: string;
  disetujuiOleh?: string;
  tanggalVerifikasi?: string;
  catatanAdmin?: string;
  fotoExpiredAt?: string;
  fotoDihapusOtomatis?: boolean;
  fotoDihapusPada?: string;
}

export interface SetoranHafalan {
  id: string;
  tanggal: string; // YYYY-MM-DD
  santriId: string;
  ustadzId: string;
  kategori: SetoranKategori;
  juz: number; // 0 for Iqra'
  suratAtauJilid: string;
  ayatAtauHalaman: string;
  kelancaran: number; // 1-100
  tajwid: number; // 1-100
  makhraj: number; // 1-100
  rataRata: number;
  predikat: Predikat;
  catatan: string;
}

export interface NilaiUjian {
  id: string;
  santriId: string;
  semester: string; // e.g., "Ganjil 2026/2027"
  ujianBulanan: number;
  ujianSemester: number;
  nilaiSikap: number; // 1-100
  predikatSikap: string;
  catatanUstadz: string;
  statusLulus: 'proses' | 'lulus' | 'mengulang';
  nomorSertifikat?: string;
  tanggalLulus?: string;
  updatedAt: string;
}

export interface MutabaahHarian {
  id: string;
  santriId: string;
  tanggal: string; // YYYY-MM-DD
  subuh: boolean;
  dzuhur: boolean;
  ashar: boolean;
  maghrib: boolean;
  isya: boolean;
  murajaah: boolean;
  catatanOrtu: string;
  updatedAt: string;
}

export interface PayrollRecord {
  id: string;
  ustadzId: string;
  periode: string; // YYYY-MM
  bulanLabel: string;
  sesiMengajar: number;
  honorPerSesi: number;
  sesiBadal: number;
  honorBadal: number;
  gajiPokok: number;
  tunjangan: number;
  bonus: number;
  potongan: number;
  totalDiterima: number;
  status: 'draf' | 'dibayarkan';
  tanggalBayar?: string;
  catatan?: string;
  kasTransaksiId?: string;
}

export interface Pengumuman {
  id: string;
  judul: string;
  isi: string;
  tanggal: string; // YYYY-MM-DD
  kategori: 'Ujian' | 'Kegiatan' | 'Keuangan' | 'Libur' | 'Info';
  penulis: string;
}

export interface Mapel {
  id: string;
  kode: string;
  nama: string;
  kategori: "Al-Qur'an" | 'Hafalan' | 'Tajwid' | 'Ibadah' | 'Akhlak' | 'Umum';
  kkm: number;
  keterangan?: string;
  aktif: boolean;
}

export interface KalenderPendidikan {
  id: string;
  tanggal: string; // YYYY-MM-DD
  tanggalSelesai?: string; // YYYY-MM-DD
  judul: string;
  jenis: 'KBM' | 'Ujian' | 'Libur' | 'Kegiatan' | 'Rapat';
  keterangan?: string;
}

export interface KomponenNilai {
  id: string;
  nama: string;
  mapelId?: string;
  bobot: number; // %
  nilaiMaksimal: number;
  kategori: 'Harian' | 'Ujian Bulanan' | 'Ujian Semester' | 'Sikap' | 'Praktik';
  keterangan?: string;
}

export interface NilaiKomponenSantri {
  id: string;
  santriId: string;
  komponenId: string;
  semester: string;
  nilai: number;
  catatan?: string;
  updatedAt: string;
}

export type PublicReportKind =
  | 'hub'
  | 'laporan_absensi'
  | 'laporan_keuangan'
  | 'laporan_donatur'
  | 'laporan_hafalan'
  | 'kalender';

export interface SharedReportLink {
  id: string;
  slug: string;
  judul: string;
  jenis: PublicReportKind;
  periode?: string;
  kelasId?: string;
  startDate?: string;
  endDate?: string;
  aktif: boolean;
  dibuatOleh: string;
  tanggalBuat: string;
}

export interface SyncQueueItem {
  id: string;
  timestamp: string;
  action: 'create' | 'update' | 'delete' | 'batch';
  entity: string;
  summary: string;
  synced: boolean;
  syncedAt?: string;
}

export interface AppDatabase {
  version: number;
  lastSyncedAt: string;
  settings: InstitutionSettings;
  users: UserAccount[];
  ustadz: Ustadz[];
  kelas: Kelas[];
  wali: Wali[];
  santri: Santri[];
  tagihan: TagihanSPP[];
  kas: TransaksiKas[];
  absensiSantri: AbsensiSantri[];
  absensiUstadz: AbsensiUstadz[];
  setoran: SetoranHafalan[];
  nilaiUjian: NilaiUjian[];
  mutabaah: MutabaahHarian[];
  payroll: PayrollRecord[];
  pengumuman?: Pengumuman[];
  mapel?: Mapel[];
  kalenderPendidikan?: KalenderPendidikan[];
  komponenNilai?: KomponenNilai[];
  nilaiKomponen?: NilaiKomponenSantri[];
  sharedReports?: SharedReportLink[];
  syncQueue: SyncQueueItem[];
}

export type PrintDocumentType =
  | { type: 'kuitansi'; tagihanId: string }
  | { type: 'slip_gaji'; payroll: PayrollRecord }
  | { type: 'raport'; santriId: string; semester: string }
  | { type: 'sertifikat'; santriId: string; semester: string }
  | { type: 'laporan_donatur'; startDate: string; endDate: string }
  | { type: 'laporan_keuangan'; startDate: string; endDate: string }
  | { type: 'laporan_absensi'; periode: string; kelasId: string }
  | { type: 'laporan_hafalan'; periode: string; kelasId: string }
  | { type: 'kartu_santri'; santriIds: string[] };
