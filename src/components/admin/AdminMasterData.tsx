import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  KeyRound,
  MessageCircle,
  Pencil,
  Plus,
  QrCode,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Kelas, Santri, UserRole, Ustadz, UserAccount } from '../../lib/types';
import {
  buildResetPasswordWaUrl,
  downloadImportTemplate,
  exportToCSV,
  formatRupiah,
  parseExcelOrCSV,
  slugUsername,
  todayISO,
  uid,
} from '../../lib/utils';
import { PersonAvatar } from '../shared/IslamicDecor';
import { EmptyState, Modal } from '../shared/UiPrimitives';

type Tab = 'santri' | 'ustadz' | 'kelas' | 'akun';

interface ImportPreview {
  santri: Record<string, string | number>[];
  ustadz: Record<string, string | number>[];
  kelas: Record<string, string | number>[];
  fileName: string;
}

export const AdminMasterData: React.FC = () => {
  const { db, currentUser, updateDb, openPrint, notify } = useApp();
  const [tab, setTab] = useState<Tab>('santri');
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'L' | 'P'>('all');
  const [kelasFilter, setKelasFilter] = useState<string>('all');
  const [selectedSantriIds, setSelectedSantriIds] = useState<string[]>([]);
  const [akunFilter, setAkunFilter] = useState<'all' | 'aktif' | 'nonaktif'>('all');

  // CRUD modals
  const [santriModal, setSantriModal] = useState<{ open: boolean; editing: Santri | null }>({
    open: false,
    editing: null,
  });
  const [ustadzModal, setUstadzModal] = useState<{ open: boolean; editing: Ustadz | null }>({
    open: false,
    editing: null,
  });
  const [kelasModal, setKelasModal] = useState<{ open: boolean; editing: Kelas | null }>({
    open: false,
    editing: null,
  });

  // Import Excel modal
  const [importOpen, setImportOpen] = useState(false);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [generatedAccounts, setGeneratedAccounts] = useState<UserAccount[] | null>(null);

  // Santri form state
  const [sf, setSf] = useState({
    nis: '',
    nama: '',
    jenisKelamin: 'L' as 'L' | 'P',
    tempatLahir: '',
    tanggalLahir: '2016-01-01',
    kelasId: '',
    waliId: '',
    waliNamaBaru: '',
    waliTelpBaru: '',
    nominalSpp: 75000,
    targetJuz: 1,
    status: 'aktif' as 'aktif' | 'lulus' | 'cuti',
  });

  // Ustadz form state
  const [uf, setUf] = useState({
    nip: '',
    nama: '',
    jenisKelamin: 'L' as 'L' | 'P',
    telepon: '',
    alamat: '',
    jabatan: 'Pengajar',
    pendidikan: 'S1',
    gajiPokok: 500000,
    tunjangan: 150000,
    status: 'aktif' as 'aktif' | 'nonaktif',
  });

  // Kelas form state
  const [kf, setKf] = useState({
    kode: '',
    nama: '',
    tingkat: 'Pemula',
    ustadzId: '',
    jadwal: 'Senin, Rabu, Jumat (16.00–17.30)',
    kapasitas: 20,
  });

  // Akun Login management modals & form state
  const [akunModal, setAkunModal] = useState<{ open: boolean; editing: UserAccount | null }>({
    open: false,
    editing: null,
  });
  const [af, setAf] = useState({
    nama: '',
    role: 'wali' as UserRole,
    username: '',
    password: '123',
    telepon: '',
    aktif: true,
  });
  const [resetResult, setResetResult] = useState<{
    account: UserAccount;
    newPassword: string;
    targetPhone: string;
  } | null>(null);
  const [copiedResetPass, setCopiedResetPass] = useState(false);
  const [deletingAkun, setDeletingAkun] = useState<UserAccount | null>(null);

  if (!db) return null;

  const q = search.trim().toLowerCase();

  const openAddSantri = () => {
    setSf({
      nis: `TPQ-${new Date().getFullYear()}-${String(db.santri.length + 1).padStart(3, '0')}`,
      nama: '',
      jenisKelamin: 'L',
      tempatLahir: db.settings.kota,
      tanggalLahir: '2016-01-01',
      kelasId: db.kelas[0]?.id || '',
      waliId: db.wali[0]?.id || '',
      waliNamaBaru: '',
      waliTelpBaru: '',
      nominalSpp: db.settings.nominalSppDefault,
      targetJuz: 1,
      status: 'aktif',
    });
    setSantriModal({ open: true, editing: null });
  };

  const openEditSantri = (st: Santri) => {
    setSf({
      nis: st.nis,
      nama: st.nama,
      jenisKelamin: st.jenisKelamin,
      tempatLahir: st.tempatLahir,
      tanggalLahir: st.tanggalLahir,
      kelasId: st.kelasId,
      waliId: st.waliId,
      waliNamaBaru: '',
      waliTelpBaru: '',
      nominalSpp: st.nominalSpp,
      targetJuz: st.targetJuz,
      status: st.status,
    });
    setSantriModal({ open: true, editing: st });
  };

  const saveSantri = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sf.nama.trim()) return;

    updateDb(
      (prev) => {
        let waliId = sf.waliId;
        let nextWali = [...prev.wali];
        let nextUsers = [...prev.users];

        if (!santriModal.editing && sf.waliId === '__new__' && sf.waliNamaBaru.trim()) {
          waliId = uid('wal');
          nextWali.push({
            id: waliId,
            nama: sf.waliNamaBaru.trim(),
            telepon: sf.waliTelpBaru.trim(),
            alamat: prev.settings.kota,
            pekerjaan: '-',
          });
          // Auto-generate Wali login
          nextUsers.push({
            id: uid('usr'),
            username: slugUsername('wali', sf.waliNamaBaru),
            password: '123',
            nama: sf.waliNamaBaru.trim(),
            role: 'wali',
            refId: waliId,
            telepon: sf.waliTelpBaru.trim(),
          });
        }

        const item: Santri = {
          id: santriModal.editing?.id || uid('snt'),
          nis: sf.nis.trim(),
          nama: sf.nama.trim(),
          jenisKelamin: sf.jenisKelamin,
          tempatLahir: sf.tempatLahir.trim(),
          tanggalLahir: sf.tanggalLahir,
          kelasId: sf.kelasId || prev.kelas[0]?.id || '',
          waliId: waliId || prev.wali[0]?.id || '',
          tanggalMasuk: santriModal.editing?.tanggalMasuk || todayISO(),
          nominalSpp: Number(sf.nominalSpp) || prev.settings.nominalSppDefault,
          status: sf.status,
          targetJuz: Number(sf.targetJuz) || 1,
        };

        const nextSantri = santriModal.editing
          ? prev.santri.map((x) => (x.id === item.id ? item : x))
          : [...prev.santri, item];

        return { ...prev, wali: nextWali, users: nextUsers, santri: nextSantri };
      },
      {
        action: santriModal.editing ? 'update' : 'create',
        entity: 'Santri',
        summary: `${santriModal.editing ? 'Memperbarui' : 'Menambahkan'} santri: ${sf.nama}`,
      }
    );
    setSantriModal({ open: false, editing: null });
    notify(`Data santri ${sf.nama} tersimpan.`);
  };

  const deleteSantri = (st: Santri) => {
    updateDb(
      (prev) => ({
        ...prev,
        santri: prev.santri.filter((x) => x.id !== st.id),
      }),
      { action: 'delete', entity: 'Santri', summary: `Menghapus santri: ${st.nama}` }
    );
    notify(`Data ${st.nama} dihapus.`, 'info');
  };

  const openAddUstadz = () => {
    setUf({
      nip: `UST-${String(db.ustadz.length + 1).padStart(3, '0')}`,
      nama: '',
      jenisKelamin: 'L',
      telepon: '',
      alamat: db.settings.kota,
      jabatan: 'Pengajar Al-Qur’an',
      pendidikan: 'S1',
      gajiPokok: db.settings.gajiPokokDefault,
      tunjangan: 150000,
      status: 'aktif',
    });
    setUstadzModal({ open: true, editing: null });
  };

  const openEditUstadz = (u: Ustadz) => {
    setUf({
      nip: u.nip,
      nama: u.nama,
      jenisKelamin: u.jenisKelamin,
      telepon: u.telepon,
      alamat: u.alamat,
      jabatan: u.jabatan,
      pendidikan: u.pendidikan,
      gajiPokok: u.gajiPokok,
      tunjangan: u.tunjangan,
      status: u.status,
    });
    setUstadzModal({ open: true, editing: u });
  };

  const saveUstadz = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uf.nama.trim()) return;

    updateDb(
      (prev) => {
        const id = ustadzModal.editing?.id || uid('ust');
        const item: Ustadz = {
          id,
          nip: uf.nip.trim(),
          nama: uf.nama.trim(),
          jenisKelamin: uf.jenisKelamin,
          telepon: uf.telepon.trim(),
          alamat: uf.alamat.trim(),
          jabatan: uf.jabatan.trim(),
          pendidikan: uf.pendidikan.trim(),
          tanggalGabung: ustadzModal.editing?.tanggalGabung || todayISO(),
          gajiPokok: Number(uf.gajiPokok) || 0,
          tunjangan: Number(uf.tunjangan) || 0,
          status: uf.status,
        };

        const nextUstadz = ustadzModal.editing
          ? prev.ustadz.map((x) => (x.id === id ? item : x))
          : [...prev.ustadz, item];

        let nextUsers = [...prev.users];
        if (!ustadzModal.editing) {
          nextUsers.push({
            id: uid('usr'),
            username: slugUsername('ustadz', item.nama),
            password: '123',
            nama: item.nama,
            role: 'ustadz',
            refId: id,
            telepon: item.telepon,
          });
        }

        return { ...prev, ustadz: nextUstadz, users: nextUsers };
      },
      {
        action: ustadzModal.editing ? 'update' : 'create',
        entity: 'Ustadz',
        summary: `${ustadzModal.editing ? 'Memperbarui' : 'Menambahkan'} ustadz: ${uf.nama}`,
      }
    );
    setUstadzModal({ open: false, editing: null });
    notify(`Data ustadz ${uf.nama} tersimpan${ustadzModal.editing ? '.' : ' & akun login otomatis dibuat.'}`);
  };

  const openAddKelas = () => {
    setKf({
      kode: `KLS-${String.fromCharCode(65 + db.kelas.length)}`,
      nama: '',
      tingkat: 'Pemula',
      ustadzId: db.ustadz[0]?.id || '',
      jadwal: 'Senin, Rabu, Jumat (16.00–17.30)',
      kapasitas: 20,
    });
    setKelasModal({ open: true, editing: null });
  };

  const saveKelas = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kf.nama.trim()) return;
    updateDb(
      (prev) => {
        const item: Kelas = {
          id: kelasModal.editing?.id || uid('kls'),
          kode: kf.kode.trim(),
          nama: kf.nama.trim(),
          tingkat: kf.tingkat.trim(),
          ustadzId: kf.ustadzId,
          jadwal: kf.jadwal.trim(),
          kapasitas: Number(kf.kapasitas) || 20,
        };
        const nextKelas = kelasModal.editing
          ? prev.kelas.map((x) => (x.id === item.id ? item : x))
          : [...prev.kelas, item];
        return { ...prev, kelas: nextKelas };
      },
      {
        action: kelasModal.editing ? 'update' : 'create',
        entity: 'Kelas',
        summary: `${kelasModal.editing ? 'Memperbarui' : 'Menambahkan'} kelas: ${kf.nama}`,
      }
    );
    setKelasModal({ open: false, editing: null });
    notify(`Kelas ${kf.nama} tersimpan.`);
  };

  // Excel / CSV file import handlers
  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseExcelOrCSV(file);
      setPreview({ ...parsed, fileName: file.name });
      setGeneratedAccounts(null);
    } catch {
      notify('Gagal membaca file Excel/CSV. Pastikan format sesuai template.', 'error');
    }
    e.target.value = '';
  };

  const applyImport = () => {
    if (!preview) return;
    const newlyCreatedUsers: UserAccount[] = [];

    updateDb(
      (prev) => {
        const nextKelas = [...prev.kelas];
        const nextUstadz = [...prev.ustadz];
        const nextWali = [...prev.wali];
        const nextSantri = [...prev.santri];
        const nextTagihan = [...prev.tagihan];
        const nextUsers = [...prev.users];

        // 1. Kelas
        preview.kelas.forEach((row) => {
          const nama = String(row.NamaKelas || row.nama || row.Kelas || '').trim();
          if (!nama) return;
          if (nextKelas.some((k) => k.nama.toLowerCase() === nama.toLowerCase())) return;
          nextKelas.push({
            id: uid('kls'),
            kode: String(row.Kode || `KLS-${nextKelas.length + 1}`),
            nama,
            tingkat: String(row.Tingkat || 'Umum'),
            ustadzId: nextUstadz[0]?.id || '',
            jadwal: String(row.Jadwal || 'Senin–Jumat (16.00–17.30)'),
            kapasitas: Number(row.Kapasitas) || 20,
          });
        });

        // 2. Ustadz
        preview.ustadz.forEach((row) => {
          const nama = String(row.NamaUstadz || row.nama || row.Nama || '').trim();
          if (!nama) return;
          const ustId = uid('ust');
          const telp = String(row.Telepon || row.telepon || '');
          nextUstadz.push({
            id: ustId,
            nip: String(row.NIP || `UST-${String(nextUstadz.length + 1).padStart(3, '0')}`),
            nama,
            jenisKelamin: String(row.JenisKelamin || 'L').toUpperCase().startsWith('P') ? 'P' : 'L',
            telepon: telp,
            alamat: prev.settings.kota,
            jabatan: String(row.Jabatan || 'Pengajar'),
            pendidikan: String(row.Pendidikan || 'S1'),
            tanggalGabung: todayISO(),
            gajiPokok: Number(row.GajiPokok) || prev.settings.gajiPokokDefault,
            tunjangan: Number(row.Tunjangan) || 150000,
            status: 'aktif',
          });

          const newUser: UserAccount = {
            id: uid('usr'),
            username: slugUsername('ustadz', nama),
            password: `tpq${Math.floor(1000 + Math.random() * 8999)}`,
            nama,
            role: 'ustadz',
            refId: ustId,
            telepon: telp,
          };
          nextUsers.push(newUser);
          newlyCreatedUsers.push(newUser);
        });

        // 3. Santri + Wali + Tunggakan Lama + Auto Login
        preview.santri.forEach((row) => {
          const nama = String(row.NamaSantri || row.nama || row.Nama || '').trim();
          if (!nama) return;

          const kelasNama = String(row.Kelas || row.kelas || '').trim();
          let targetKelas = nextKelas.find(
            (k) => k.nama.toLowerCase() === kelasNama.toLowerCase()
          );
          if (!targetKelas && kelasNama) {
            targetKelas = {
              id: uid('kls'),
              kode: `KLS-${nextKelas.length + 1}`,
              nama: kelasNama,
              tingkat: 'Umum',
              ustadzId: nextUstadz[0]?.id || '',
              jadwal: 'Senin–Jumat',
              kapasitas: 25,
            };
            nextKelas.push(targetKelas);
          }

          const waliNama = String(row.NamaWali || row.Wali || `Wali ${nama}`).trim();
          const waliTelp = String(row.TeleponWali || row.Telepon || '').trim();
          let targetWali = nextWali.find(
            (w) => w.nama.toLowerCase() === waliNama.toLowerCase()
          );
          if (!targetWali) {
            targetWali = {
              id: uid('wal'),
              nama: waliNama,
              telepon: waliTelp,
              alamat: String(row.Alamat || prev.settings.kota),
              pekerjaan: '-',
            };
            nextWali.push(targetWali);

            const newWaliUser: UserAccount = {
              id: uid('usr'),
              username: slugUsername('wali', waliNama),
              password: `tpq${Math.floor(1000 + Math.random() * 8999)}`,
              nama: waliNama,
              role: 'wali',
              refId: targetWali.id,
              telepon: waliTelp,
            };
            nextUsers.push(newWaliUser);
            newlyCreatedUsers.push(newWaliUser);
          }

          const santriId = uid('snt');
          const nominalSpp = Number(row.NominalSPP) || prev.settings.nominalSppDefault;
          nextSantri.push({
            id: santriId,
            nis: String(row.NIS || `TPQ-${new Date().getFullYear()}-${String(nextSantri.length + 1).padStart(3, '0')}`),
            nama,
            jenisKelamin: String(row.JenisKelamin || 'L').toUpperCase().startsWith('P') ? 'P' : 'L',
            tempatLahir: String(row.TempatLahir || prev.settings.kota),
            tanggalLahir: String(row.TanggalLahir || '2016-01-01'),
            kelasId: targetKelas?.id || nextKelas[0]?.id || '',
            waliId: targetWali.id,
            tanggalMasuk: todayISO(),
            nominalSpp,
            status: 'aktif',
            targetJuz: 1,
          });

          const tunggakanLama = Number(row.TunggakanLama || row.SaldoTunggakan || 0);
          if (tunggakanLama > 0) {
            nextTagihan.push({
              id: uid('tgh'),
              santriId,
              periode: 'TUNGGAKAN-AWAL',
              bulanLabel: 'Saldo Tunggakan Lama (Import)',
              nominal: tunggakanLama,
              status: 'belum_bayar',
              tanggalGenerate: todayISO(),
            });
          }
        });

        return {
          ...prev,
          kelas: nextKelas,
          ustadz: nextUstadz,
          wali: nextWali,
          santri: nextSantri,
          tagihan: nextTagihan,
          users: nextUsers,
        };
      },
      {
        action: 'batch',
        entity: 'Import Excel',
        summary: `Import ${preview.santri.length} santri, ${preview.ustadz.length} ustadz, ${preview.kelas.length} kelas dari ${preview.fileName}`,
      }
    );

    setGeneratedAccounts(newlyCreatedUsers);
    setPreview(null);
    notify(`Import berhasil! ${newlyCreatedUsers.length} akun login baru dibuat otomatis.`, 'success');
  };

  const isUserAktif = (u: { aktif?: unknown }) =>
    u.aktif !== false && u.aktif !== 0 && u.aktif !== '0' && u.aktif !== 'false';

  const safeLower = (v: unknown) => String(v ?? '').toLowerCase();

  const santriFiltered = (db.santri || []).filter((s) => {
    if (genderFilter !== 'all' && s.jenisKelamin !== genderFilter) return false;
    if (kelasFilter !== 'all' && s.kelasId !== kelasFilter) return false;
    if (!q) return true;
    const wali = (db.wali || []).find((w) => w.id === s.waliId);
    const kls = (db.kelas || []).find((k) => k.id === s.kelasId);
    return (
      safeLower(s.nama).includes(q) ||
      safeLower(s.nis).includes(q) ||
      safeLower(wali?.nama).includes(q) ||
      safeLower(kls?.nama).includes(q)
    );
  });

  const visibleSantriIds = santriFiltered.map((s) => s.id);
  const allVisibleSelected =
    visibleSantriIds.length > 0 && visibleSantriIds.every((id) => selectedSantriIds.includes(id));

  const toggleSelectSantri = (id: string) => {
    setSelectedSantriIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    setSelectedSantriIds((prev) => {
      if (allVisibleSelected) {
        return prev.filter((id) => !visibleSantriIds.includes(id));
      }
      const next = new Set([...prev, ...visibleSantriIds]);
      return Array.from(next);
    });
  };

  const handleOpenPrintCards = () => {
    const validSelected = selectedSantriIds.filter((id) => db.santri.some((s) => s.id === id));
    const targetIds = validSelected.length > 0 ? validSelected : visibleSantriIds;
    if (targetIds.length === 0) {
      notify('Tidak ada santri yang bisa dicetak kartunya.', 'warning');
      return;
    }
    openPrint({ type: 'kartu_santri', santriIds: targetIds });
  };

  const ustadzFiltered = (db.ustadz || []).filter(
    (u) => !q || safeLower(u.nama).includes(q) || safeLower(u.nip).includes(q)
  );

  const kelasFiltered = (db.kelas || []).filter(
    (k) => !q || safeLower(k.nama).includes(q) || safeLower(k.kode).includes(q)
  );

  const akunFiltered = (db.users || []).filter((u) => {
    if (!u) return false;
    const isAktif = isUserAktif(u);
    if (akunFilter === 'aktif' && !isAktif) return false;
    if (akunFilter === 'nonaktif' && isAktif) return false;
    if (!q) return true;
    return (
      safeLower(u.nama).includes(q) ||
      safeLower(u.username).includes(q) ||
      safeLower(u.role).includes(q) ||
      safeLower(u.telepon).includes(q)
    );
  });

  const openAddAkun = () => {
    setAf({
      nama: '',
      role: 'wali',
      username: '',
      password: '123',
      telepon: '',
      aktif: true,
    });
    setAkunModal({ open: true, editing: null });
  };

  const openEditAkun = (u: UserAccount) => {
    const rawRole = String(u.role ?? 'wali').toLowerCase();
    const role: UserRole =
      rawRole === 'admin' || rawRole === 'ustadz' || rawRole === 'wali' ? rawRole : 'wali';
    setAf({
      nama: String(u.nama ?? u.username ?? ''),
      role,
      username: String(u.username ?? ''),
      password: String(u.password ?? ''),
      telepon: String(u.telepon ?? ''),
      aktif: isUserAktif(u),
    });
    setAkunModal({ open: true, editing: u });
  };

  const saveAkun = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = af.username.trim().toLowerCase().replace(/\s+/g, '.');
    if (!af.nama.trim() || !cleanUsername) {
      notify('Nama dan username wajib diisi.', 'warning');
      return;
    }
    const duplicate = (db.users || []).some(
      (u) => safeLower(u.username) === cleanUsername && u.id !== akunModal.editing?.id
    );
    if (duplicate) {
      notify(`Username "${cleanUsername}" sudah digunakan akun lain.`, 'error');
      return;
    }
    if (!af.password.trim()) {
      notify('Password tidak boleh kosong.', 'warning');
      return;
    }
    if (akunModal.editing && akunModal.editing.id === currentUser?.id && !af.aktif) {
      notify('Tidak dapat menonaktifkan akun yang sedang dipakai.', 'warning');
      return;
    }

    updateDb(
      (prev) => {
        if (akunModal.editing) {
          const targetId = akunModal.editing.id;
          const refId = akunModal.editing.refId;
          const role = akunModal.editing.role;
          return {
            ...prev,
            users: prev.users.map((u) =>
              u.id === targetId
                ? {
                    ...u,
                    nama: af.nama.trim(),
                    role: targetId === currentUser?.id ? u.role : af.role,
                    username: cleanUsername,
                    password: af.password.trim(),
                    telepon: af.telepon.trim(),
                    aktif: targetId === currentUser?.id ? true : af.aktif,
                  }
                : u
            ),
            ustadz:
              role === 'ustadz' && refId
                ? prev.ustadz.map((ust) =>
                    ust.id === refId
                      ? { ...ust, nama: af.nama.trim(), telepon: af.telepon.trim() || ust.telepon }
                      : ust
                  )
                : prev.ustadz,
            wali:
              role === 'wali' && refId
                ? prev.wali.map((w) =>
                    w.id === refId
                      ? { ...w, nama: af.nama.trim(), telepon: af.telepon.trim() || w.telepon }
                      : w
                  )
                : prev.wali,
          };
        }
        return {
          ...prev,
          users: [
            ...prev.users,
            {
              id: uid('usr'),
              nama: af.nama.trim(),
              role: af.role,
              username: cleanUsername,
              password: af.password.trim(),
              telepon: af.telepon.trim(),
              aktif: af.aktif,
            },
          ],
        };
      },
      {
        action: akunModal.editing ? 'update' : 'create',
        entity: 'Akun Login',
        summary: `${akunModal.editing ? 'Edit' : 'Tambah'} akun ${cleanUsername} (${af.role})`,
      }
    );

    setAkunModal({ open: false, editing: null });
    notify(
      akunModal.editing
        ? `Akun ${cleanUsername} berhasil diperbarui.`
        : `Akun baru ${cleanUsername} berhasil dibuat.`,
      'success'
    );
  };

  const toggleAkunAktif = (u: UserAccount) => {
    if (u.id === currentUser?.id) {
      notify('Anda tidak bisa menonaktifkan akun Anda sendiri yang sedang aktif.', 'warning');
      return;
    }
    const nextAktif = !isUserAktif(u);
    updateDb(
      (prev) => ({
        ...prev,
        users: prev.users.map((item) =>
          item.id === u.id ? { ...item, aktif: nextAktif } : item
        ),
      }),
      {
        action: 'update',
        entity: 'Status Akun',
        summary: `${nextAktif ? 'Aktifkan' : 'Nonaktifkan'} akun ${u.username}`,
      }
    );
    notify(
      nextAktif
        ? `Akun ${u.username} telah diaktifkan kembali.`
        : `Akun ${u.username} dinonaktifkan dan tidak bisa login.`,
      nextAktif ? 'success' : 'info'
    );
  };

  const handleQuickResetPassword = (targetAccount: UserAccount | undefined, fallbackPhone?: string, label?: string) => {
    if (!targetAccount) {
      notify(
        `Akun login untuk ${label || 'data ini'} belum ditemukan. Silakan buat di tab Akun Login.`,
        'warning'
      );
      return;
    }
    const newPassword = '123456';
    const resolvedPhone = String(targetAccount.telepon || fallbackPhone || '').trim();
    updateDb(
      (prev) => ({
        ...prev,
        users: prev.users.map((item) =>
          item.id === targetAccount.id ? { ...item, password: newPassword } : item
        ),
      }),
      {
        action: 'update',
        entity: 'Reset Password',
        summary: `Reset password akun ${targetAccount.username} ke ${newPassword}`,
      }
    );
    setCopiedResetPass(false);
    setResetResult({
      account: { ...targetAccount, password: newPassword },
      newPassword,
      targetPhone: resolvedPhone,
    });
    notify(`Password akun ${targetAccount.username} berhasil direset menjadi 123456.`, 'success');
  };

  const confirmDeleteAkun = () => {
    if (!deletingAkun) return;
    if (deletingAkun.id === currentUser?.id) {
      notify('Tidak dapat menghapus akun yang sedang aktif digunakan.', 'warning');
      setDeletingAkun(null);
      return;
    }
    updateDb(
      (prev) => ({
        ...prev,
        users: prev.users.filter((u) => u.id !== deletingAkun.id),
      }),
      {
        action: 'delete',
        entity: 'Akun Login',
        summary: `Hapus akun ${deletingAkun.username}`,
      }
    );
    notify(`Akun ${deletingAkun.username} berhasil dihapus.`, 'info');
    setDeletingAkun(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#687B70]">Data Induk &amp; Import Massal</p>
          <h2 className="text-xl sm:text-2xl font-bold text-[#14251B] tracking-tight mt-0.5">
            Manajemen Data Lembaga
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPreview(null);
              setGeneratedAccounts(null);
              setImportOpen(true);
            }}
            className="px-4 py-2 rounded-full bg-white border border-[#DDD5BF] hover:border-brand text-xs font-medium text-[#14251B] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-brand" />
            Import Excel / CSV
          </button>

          {tab === 'santri' && (
            <>
              <button
                type="button"
                onClick={handleOpenPrintCards}
                className="px-4 py-2 rounded-full bg-white border border-[#DDD5BF] hover:border-brand text-xs font-medium text-[#14251B] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-[#485C50]" />
                {selectedSantriIds.length > 0
                  ? `Cetak Kartu QR (${selectedSantriIds.length})`
                  : 'Cetak Kartu QR'}
              </button>
              <button
                type="button"
                onClick={openAddSantri}
                className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Santri
              </button>
            </>
          )}

          {tab === 'ustadz' && (
            <button
              type="button"
              onClick={openAddUstadz}
              className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Ustadz
            </button>
          )}

          {tab === 'kelas' && (
            <button
              type="button"
              onClick={openAddKelas}
              className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Kelas
            </button>
          )}

          {tab === 'akun' && (
            <>
              <button
                type="button"
                onClick={() =>
                  exportToCSV(
                    'Daftar_Akun_Login_TPQ.csv',
                    ['Nama', 'Peran', 'Username', 'Password', 'Telepon', 'Status'],
                    (db.users || []).map((u) => [
                      u.nama || u.username || '-',
                      u.role || 'wali',
                      u.username || '-',
                      u.password || '',
                      u.telepon || '',
                      isUserAktif(u) ? 'Aktif' : 'Nonaktif',
                    ])
                  )
                }
                className="px-4 py-2 rounded-full bg-white border border-[#DDD5BF] hover:border-brand text-xs font-medium text-[#14251B] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Ekspor CSV Akun
              </button>
              <button
                type="button"
                onClick={openAddAkun}
                className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Akun
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#EFEAD8] rounded-full overflow-x-auto max-w-full">
          {(
            [
              { id: 'santri', label: `Santri (${db.santri.length})` },
              { id: 'ustadz', label: `Ustadz (${db.ustadz.length})` },
              { id: 'kelas', label: `Kelas (${db.kelas.length})` },
              { id: 'akun', label: `Akun Login (${db.users.length})` },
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

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#687B70] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NIS, atau username..."
            className="w-full h-10 pl-10 pr-4 rounded-full bg-white border border-[#E6DFCD] text-xs focus:outline-none focus:border-brand"
          />
        </div>
      </div>

      {/* Segmented Gender Filter matching reference Data Santri screen */}
      {tab === 'santri' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 p-1 bg-white border border-[#E6DFCD] rounded-full islamic-card-shadow">
            {(
              [
                { id: 'all', label: `Semua (${db.santri.length})` },
                { id: 'L', label: `Putra (${db.santri.filter((s) => s.jenisKelamin === 'L').length})` },
                { id: 'P', label: `Putri (${db.santri.filter((s) => s.jenisKelamin === 'P').length})` },
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGenderFilter(g.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  genderFilter === g.id
                    ? 'bg-brand text-white shadow-xs'
                    : 'text-[#485C50] hover:bg-[#F8F5EB]'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter kelas"
              value={kelasFilter}
              onChange={(e) => setKelasFilter(e.target.value)}
              className="h-9 px-3 rounded-full bg-white border border-[#E6DFCD] text-xs text-[#14251B] font-medium focus:outline-none focus:border-brand cursor-pointer"
            >
              <option value="all">Semua Kelas</option>
              {db.kelas.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama}
                </option>
              ))}
            </select>
            {selectedSantriIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedSantriIds([])}
                className="text-xs font-semibold text-brand hover:underline cursor-pointer"
              >
                Hapus pilihan ({selectedSantriIds.length})
              </button>
            )}
            <span className="text-xs text-[#687B70] font-medium">
              Menampilkan {santriFiltered.length} santri
            </span>
          </div>
        </div>
      )}

      {tab === 'akun' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 p-1 bg-white border border-[#E6DFCD] rounded-full islamic-card-shadow">
            {(
              [
                { id: 'all', label: `Semua (${(db.users || []).length})` },
                { id: 'aktif', label: `Aktif (${(db.users || []).filter((u) => u && isUserAktif(u)).length})` },
                { id: 'nonaktif', label: `Nonaktif (${(db.users || []).filter((u) => u && !isUserAktif(u)).length})` },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setAkunFilter(s.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  akunFilter === s.id
                    ? 'bg-brand text-white shadow-xs'
                    : 'text-[#485C50] hover:bg-[#F8F5EB]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-[#687B70] font-medium">
            Menampilkan {akunFiltered.length} akun pengguna
          </span>
        </div>
      )}

      {/* Table Card */}
      <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
        {tab === 'santri' && (
          <div className="overflow-x-auto">
            {santriFiltered.length === 0 ? (
              <EmptyState
                icon={<Search className="w-5 h-5" />}
                title="Tidak ada data santri"
                description="Tambahkan santri baru, ubah filter Putra/Putri, atau gunakan Import Excel/CSV."
              />
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-[#FAF7EE] text-[#485C50] border-b border-[#E6DFCD]">
                  <tr>
                    <th className="py-3 pl-4 pr-2 text-left w-10">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label="Pilih semua santri"
                        className="w-4 h-4 accent-[#0A5828] rounded cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-4 text-left font-semibold">Santri</th>
                    <th className="py-3 px-4 text-left font-semibold">NIS</th>
                    <th className="py-3 px-4 text-left font-semibold">Kelas</th>
                    <th className="py-3 px-4 text-left font-semibold">Wali Santri</th>
                    <th className="py-3 px-4 text-right font-semibold">SPP / Bln</th>
                    <th className="py-3 px-4 text-left font-semibold">Status</th>
                    <th className="py-3 px-4 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EAD8]">
                  {santriFiltered.map((st) => {
                    const kls = db.kelas.find((k) => k.id === st.kelasId);
                    const wali = db.wali.find((w) => w.id === st.waliId);
                    const isChecked = selectedSantriIds.includes(st.id);
                    return (
                      <tr
                        key={st.id}
                        className={`hover:bg-[#FCF9F0] ${isChecked ? 'bg-[#F0FDF4]/60' : ''}`}
                      >
                        <td className="py-3 pl-4 pr-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectSantri(st.id)}
                            aria-label={`Pilih ${st.nama}`}
                            className="w-4 h-4 accent-[#0A5828] rounded cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <PersonAvatar
                              name={st.nama}
                              gender={st.jenisKelamin}
                              role="santri"
                              size="sm"
                            />
                            <div>
                              <p className="font-semibold text-[#14251B]">{st.nama}</p>
                              <p className="text-[11px] text-[#687B70]">
                                {st.jenisKelamin === 'L' ? 'Putra' : 'Putri'} · Target Juz {st.targetJuz}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#687B70] whitespace-nowrap">{st.nis}</td>
                        <td className="py-3 px-4 text-[#485C50] whitespace-nowrap">{kls?.nama || '-'}</td>
                        <td className="py-3 px-4 text-[#485C50] whitespace-nowrap">
                          {wali?.nama || '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-medium">{formatRupiah(st.nominalSpp)}</td>
                        <td className="py-3 px-4 capitalize font-medium text-[#15803D]">{st.status}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const waliAcc = (db.users || []).find(
                                  (acc) => acc.role === 'wali' && acc.refId === st.waliId
                                );
                                handleQuickResetPassword(waliAcc, wali?.telepon, `Wali ${st.nama}`);
                              }}
                              title="Reset Password Wali ke 123456"
                              className="p-1.5 rounded-lg text-[#B45309] hover:bg-[#FDF4DC] cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openPrint({ type: 'kartu_santri', santriIds: [st.id] })}
                              title="Cetak Kartu QR"
                              className="p-1.5 rounded-lg text-[#687B70] hover:text-brand hover:bg-brand-soft cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditSantri(st)}
                              title="Edit"
                              className="p-1.5 rounded-lg text-[#687B70] hover:text-[#14251B] hover:bg-[#F3EFE2] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSantri(st)}
                              title="Hapus"
                              className="p-1.5 rounded-lg text-[#687B70] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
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
            )}
          </div>
        )}

        {tab === 'ustadz' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAF7EE] text-[#485C50] border-b border-[#E6DFCD]">
                <tr>
                  <th className="py-3 px-4 text-left font-semibold">Ustadz/ah</th>
                  <th className="py-3 px-4 text-left font-semibold">NIP</th>
                  <th className="py-3 px-4 text-left font-semibold">Jabatan</th>
                  <th className="py-3 px-4 text-left font-semibold">Telepon</th>
                  <th className="py-3 px-4 text-right font-semibold">Gaji Pokok</th>
                  <th className="py-3 px-4 text-right font-semibold">Tunjangan</th>
                  <th className="py-3 px-4 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAD8]">
                {ustadzFiltered.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FCF9F0]">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <PersonAvatar name={u.nama} gender={u.jenisKelamin} role="ustadz" size="sm" />
                        <span className="font-semibold text-[#14251B]">{u.nama}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#687B70]">{u.nip}</td>
                    <td className="py-3 px-4 text-[#485C50]">{u.jabatan}</td>
                    <td className="py-3 px-4 font-mono text-[#485C50]">{u.telepon}</td>
                    <td className="py-3 px-4 text-right font-mono">{formatRupiah(u.gajiPokok)}</td>
                    <td className="py-3 px-4 text-right font-mono">{formatRupiah(u.tunjangan)}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const ustAcc = (db.users || []).find(
                              (acc) => acc.role === 'ustadz' && acc.refId === u.id
                            );
                            handleQuickResetPassword(ustAcc, u.telepon, u.nama);
                          }}
                          title="Reset Password ke 123456"
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#B45309] bg-[#FDF4DC]/70 hover:bg-[#FDF4DC] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="w-3 h-3" />
                          Reset Password
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditUstadz(u)}
                          title="Edit Ustadz"
                          className="p-1.5 rounded-lg text-[#6C7D76] hover:text-[#14201C] hover:bg-[#F1F5F3] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'kelas' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAF7EE] text-[#485C50] border-b border-[#E6DFCD]">
                <tr>
                  <th className="py-3 px-4 text-left font-semibold">Kode</th>
                  <th className="py-3 px-4 text-left font-semibold">Nama Kelas</th>
                  <th className="py-3 px-4 text-left font-semibold">Wali Kelas</th>
                  <th className="py-3 px-4 text-left font-semibold">Jadwal</th>
                  <th className="py-3 px-4 text-right font-semibold">Santri</th>
                  <th className="py-3 px-4 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAD8]">
                {kelasFiltered.map((k) => {
                  const ust = db.ustadz.find((u) => u.id === k.ustadzId);
                  const count = db.santri.filter((s) => s.kelasId === k.id).length;
                  return (
                    <tr key={k.id} className="hover:bg-[#FCF9F0]">
                      <td className="py-3 px-4 font-mono text-[#687B70]">{k.kode}</td>
                      <td className="py-3 px-4 font-semibold text-[#14251B]">{k.nama}</td>
                      <td className="py-3 px-4 text-[#485C50]">{ust?.nama || '-'}</td>
                      <td className="py-3 px-4 text-[#485C50]">{k.jadwal}</td>
                      <td className="py-3 px-4 text-right font-mono">
                        {count}/{k.kapasitas}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setKf({
                              kode: k.kode,
                              nama: k.nama,
                              tingkat: k.tingkat,
                              ustadzId: k.ustadzId,
                              jadwal: k.jadwal,
                              kapasitas: k.kapasitas,
                            });
                            setKelasModal({ open: true, editing: k });
                          }}
                          className="p-1.5 rounded-lg text-[#687B70] hover:text-brand hover:bg-[#E7F4EC] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'akun' && (
          <div className="overflow-x-auto">
            {akunFiltered.length === 0 ? (
              <EmptyState
                icon={<Search className="w-5 h-5" />}
                title="Akun tidak ditemukan"
                description="Coba ubah filter status atau kata kunci pencarian akun."
              />
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-[#FAF7EE] text-[#485C50] border-b border-[#E6DFCD]">
                  <tr>
                    <th className="py-3 px-4 text-left font-semibold">Nama Pengguna</th>
                    <th className="py-3 px-4 text-left font-semibold">Peran</th>
                    <th className="py-3 px-4 text-left font-semibold">Username</th>
                    <th className="py-3 px-4 text-left font-semibold">Password</th>
                    <th className="py-3 px-4 text-left font-semibold">Telepon</th>
                    <th className="py-3 px-4 text-left font-semibold">Status</th>
                    <th className="py-3 px-4 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EAD8]">
                  {akunFiltered.map((u, idx) => {
                    const isAktif = isUserAktif(u);
                    const isSelf = Boolean(currentUser?.id && u.id === currentUser.id);
                    const displayName = String(u.nama || u.username || 'Pengguna');
                    const displayRole = String(u.role || 'wali').toLowerCase();
                    return (
                      <tr
                        key={u.id || `usr-${idx}`}
                        className={`hover:bg-[#FCF9F0] ${!isAktif ? 'opacity-70 bg-[#FAF7EE]/60' : ''}`}
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <PersonAvatar
                              name={displayName}
                              role={displayRole === 'ustadz' ? 'ustadz' : displayRole === 'wali' ? 'wali' : 'admin'}
                              size="sm"
                              photoUrl={u.fotoDataUrl}
                            />
                            <div>
                              <p className="font-semibold text-[#14251B]">{displayName}</p>
                              {isSelf && (
                                <p className="text-[10px] font-semibold text-brand">Sedang Login</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 capitalize text-[#485C50]">{displayRole}</td>
                        <td className="py-3 px-4 font-mono text-brand font-semibold">
                          {u.username || '-'}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#485C50]">{u.password || '-'}</td>
                        <td className="py-3 px-4 font-mono text-[#687B70]">{u.telepon || '-'}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`text-[11px] font-semibold ${
                              isAktif ? 'text-[#15803D]' : 'text-[#DC2626]'
                            }`}
                          >
                            {isAktif ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditAkun(u)}
                              title="Edit Akun"
                              className="p-1.5 rounded-lg text-[#485C50] hover:text-brand hover:bg-[#E7F4EC] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickResetPassword(u, u.telepon, u.nama)}
                              title="Reset Password ke 123456"
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#B45309] bg-[#FDF4DC]/70 hover:bg-[#FDF4DC] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <KeyRound className="w-3 h-3" />
                              Reset Password
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleAkunAktif(u)}
                              disabled={isSelf}
                              title={isAktif ? 'Nonaktifkan Akun' : 'Aktifkan Akun'}
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                isSelf
                                  ? 'text-[#C5BDA6] cursor-not-allowed'
                                  : isAktif
                                  ? 'text-[#DC2626] hover:bg-[#FEE2E2]'
                                  : 'text-[#15803D] hover:bg-[#E7F4EC]'
                              }`}
                            >
                              {isAktif ? (
                                <UserX className="w-3.5 h-3.5" />
                              ) : (
                                <UserCheck className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingAkun(u)}
                              disabled={isSelf}
                              title="Hapus Akun"
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                isSelf
                                  ? 'text-[#C5BDA6] cursor-not-allowed'
                                  : 'text-[#DC2626] hover:bg-[#FEE2E2]'
                              }`}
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
            )}
          </div>
        )}
      </div>

      {/* Modal Tambah/Edit Santri */}
      <Modal
        open={santriModal.open}
        onClose={() => setSantriModal({ open: false, editing: null })}
        title={santriModal.editing ? 'Edit Data Santri' : 'Tambah Santri Baru'}
      >
        <form onSubmit={saveSantri} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">NIS</label>
              <input
                value={sf.nis}
                onChange={(e) => setSf({ ...sf, nis: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Jenis Kelamin</label>
              <select
                value={sf.jenisKelamin}
                onChange={(e) => setSf({ ...sf, jenisKelamin: e.target.value as 'L' | 'P' })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white"
              >
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Nama Lengkap Santri</label>
            <input
              value={sf.nama}
              onChange={(e) => setSf({ ...sf, nama: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8]"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Kelas</label>
              <select
                value={sf.kelasId}
                onChange={(e) => setSf({ ...sf, kelasId: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white"
              >
                {db.kelas.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Nominal SPP / Bulan</label>
              <input
                type="number"
                value={sf.nominalSpp}
                onChange={(e) => setSf({ ...sf, nominalSpp: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Wali Santri</label>
            <select
              value={sf.waliId}
              onChange={(e) => setSf({ ...sf, waliId: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white"
            >
              {db.wali.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.nama} ({w.telepon})
                </option>
              ))}
              {!santriModal.editing && <option value="__new__">+ Buat Wali Santri Baru (auto akun)</option>}
            </select>
          </div>

          {sf.waliId === '__new__' && (
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-[#F6F8F7] border border-[#E1E7E4]">
              <div>
                <label className="block text-[#4B5B55] font-medium mb-1">Nama Wali Baru</label>
                <input
                  value={sf.waliNamaBaru}
                  onChange={(e) => setSf({ ...sf, waliNamaBaru: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white"
                  required
                />
              </div>
              <div>
                <label className="block text-[#4B5B55] font-medium mb-1">No. WhatsApp Wali</label>
                <input
                  value={sf.waliTelpBaru}
                  onChange={(e) => setSf({ ...sf, waliTelpBaru: e.target.value })}
                  placeholder="0812..."
                  className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white font-mono"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Target Juz</label>
              <input
                type="number"
                min={1}
                max={30}
                value={sf.targetJuz}
                onChange={(e) => setSf({ ...sf, targetJuz: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
              />
            </div>
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Status</label>
              <select
                value={sf.status}
                onChange={(e) => setSf({ ...sf, status: e.target.value as Santri['status'] })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white"
              >
                <option value="aktif">Aktif</option>
                <option value="cuti">Cuti</option>
                <option value="lulus">Lulus</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E1E7E4]">
            <button
              type="button"
              onClick={() => setSantriModal({ open: false, editing: null })}
              className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium"
            >
              Simpan Santri
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah/Edit Ustadz */}
      <Modal
        open={ustadzModal.open}
        onClose={() => setUstadzModal({ open: false, editing: null })}
        title={ustadzModal.editing ? 'Edit Data Ustadz/ah' : 'Tambah Ustadz/ah Baru'}
      >
        <form onSubmit={saveUstadz} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">NIP</label>
              <input
                value={uf.nip}
                onChange={(e) => setUf({ ...uf, nip: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Jenis Kelamin</label>
              <select
                value={uf.jenisKelamin}
                onChange={(e) => setUf({ ...uf, jenisKelamin: e.target.value as 'L' | 'P' })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white"
              >
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Nama Lengkap</label>
            <input
              value={uf.nama}
              onChange={(e) => setUf({ ...uf, nama: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8]"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Jabatan</label>
              <input
                value={uf.jabatan}
                onChange={(e) => setUf({ ...uf, jabatan: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8]"
              />
            </div>
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Telepon / WA</label>
              <input
                value={uf.telepon}
                onChange={(e) => setUf({ ...uf, telepon: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Gaji Pokok</label>
              <input
                type="number"
                value={uf.gajiPokok}
                onChange={(e) => setUf({ ...uf, gajiPokok: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
              />
            </div>
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Tunjangan Tetap</label>
              <input
                type="number"
                value={uf.tunjangan}
                onChange={(e) => setUf({ ...uf, tunjangan: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E1E7E4]">
            <button
              type="button"
              onClick={() => setUstadzModal({ open: false, editing: null })}
              className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium"
            >
              Simpan Ustadz
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah/Edit Kelas */}
      <Modal
        open={kelasModal.open}
        onClose={() => setKelasModal({ open: false, editing: null })}
        title={kelasModal.editing ? 'Edit Kelas' : 'Tambah Kelas Baru'}
      >
        <form onSubmit={saveKelas} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Kode Kelas</label>
              <input
                value={kf.kode}
                onChange={(e) => setKf({ ...kf, kode: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-[#4B5B55] font-medium mb-1">Kapasitas</label>
              <input
                type="number"
                value={kf.kapasitas}
                onChange={(e) => setKf({ ...kf, kapasitas: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Nama Kelas</label>
            <input
              value={kf.nama}
              onChange={(e) => setKf({ ...kf, nama: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8]"
              required
            />
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Wali Kelas / Pengajar</label>
            <select
              value={kf.ustadzId}
              onChange={(e) => setKf({ ...kf, ustadzId: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8] bg-white"
            >
              {db.ustadz.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nama}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[#4B5B55] font-medium mb-1">Jadwal Mengaji</label>
            <input
              value={kf.jadwal}
              onChange={(e) => setKf({ ...kf, jadwal: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#D4DDD8]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E1E7E4]">
            <button
              type="button"
              onClick={() => setKelasModal({ open: false, editing: null })}
              className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium"
            >
              Simpan Kelas
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Import Excel/CSV */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Massal Excel / CSV"
        subtitle="Unggah Ustadz, Kelas, Santri & Saldo Tunggakan Lama sekaligus + Auto-Generate Akun"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#F6F8F7] border border-[#E1E7E4]">
            <div>
              <p className="font-semibold text-[#14201C]">1. Unduh Template Excel Multi-Sheet</p>
              <p className="text-[#6C7D76] mt-0.5">
                Berisi sheet <span className="font-mono">Santri</span> (dengan kolom{' '}
                <span className="font-mono">TunggakanLama</span>),{' '}
                <span className="font-mono">Ustadz</span>, dan{' '}
                <span className="font-mono">Kelas</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadImportTemplate}
              className="px-3.5 py-2 rounded-lg bg-white border border-[#D4DDD8] hover:border-brand text-[#14201C] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Template .xlsx
            </button>
          </div>

          <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-[#CBD5D0] hover:border-brand bg-white cursor-pointer text-center">
            <Upload className="w-6 h-6 text-brand" />
            <span className="font-semibold text-[#14201C]">
              2. Pilih File Excel (.xlsx / .xls) atau CSV (.csv)
            </span>
            <span className="text-[#6C7D76]">
              Otomatis memproses data dan men-generate username/password login
            </span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFilePick}
              className="hidden"
            />
          </label>

          {preview && (
            <div className="space-y-3 border border-[#E1E7E4] rounded-xl p-4">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-[#14201C]">
                  Pratinjau: {preview.fileName}
                </p>
                <p className="text-[#6C7D76] font-mono">
                  {preview.santri.length} santri · {preview.ustadz.length} ustadz · {preview.kelas.length} kelas
                </p>
              </div>
              {preview.santri.length > 0 && (
                <div className="max-h-40 overflow-y-auto border border-[#EEF2F0] rounded-lg">
                  <table className="w-full text-[11px]">
                    <thead className="bg-[#F6F8F7]">
                      <tr>
                        <th className="py-1.5 px-2 text-left">Nama Santri</th>
                        <th className="py-1.5 px-2 text-left">Kelas</th>
                        <th className="py-1.5 px-2 text-left">Wali</th>
                        <th className="py-1.5 px-2 text-right">Tunggakan Lama</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F0]">
                      {preview.santri.map((r, i) => (
                        <tr key={i}>
                          <td className="py-1.5 px-2">{String(r.NamaSantri || r.nama || '-')}</td>
                          <td className="py-1.5 px-2">{String(r.Kelas || r.kelas || '-')}</td>
                          <td className="py-1.5 px-2">{String(r.NamaWali || r.Wali || '-')}</td>
                          <td className="py-1.5 px-2 text-right font-mono">
                            {formatRupiah(Number(r.TunggakanLama || 0))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="px-3.5 py-2 rounded-lg border border-[#D4DDD8] text-[#4B5B55]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={applyImport}
                  className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium"
                >
                  Proses Import &amp; Buat Akun
                </button>
              </div>
            </div>
          )}

          {generatedAccounts && (
            <div className="border border-[#BBF7D0] bg-[#F0FDF4] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-[#166534] flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4" />
                  Import Berhasil — {generatedAccounts.length} Akun Login Dibuat
                </p>
                {generatedAccounts.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportToCSV(
                        'Akun_Hasil_Import_TPQ.csv',
                        ['Nama', 'Role', 'Username', 'Password'],
                        generatedAccounts.map((u) => [u.nama, u.role, u.username, u.password])
                      )
                    }
                    className="text-xs font-medium text-[#166534] underline"
                  >
                    Unduh CSV Kredensial
                  </button>
                )}
              </div>
              {generatedAccounts.length > 0 && (
                <div className="max-h-36 overflow-y-auto bg-white border border-[#DCFCE7] rounded-lg divide-y divide-[#EEF2F0]">
                  {generatedAccounts.map((u) => (
                    <div key={u.id} className="px-3 py-1.5 flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[#14201C]">
                        {u.nama} <span className="text-[#6C7D76] capitalize">({u.role})</span>
                      </span>
                      <span className="font-mono text-[#166534]">
                        {u.username} / {u.password}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Tambah / Edit Akun Login */}
      <Modal
        open={akunModal.open}
        onClose={() => setAkunModal({ open: false, editing: null })}
        title={akunModal.editing ? 'Edit Akun Pengguna' : 'Tambah Akun Login Baru'}
        subtitle="Atur kredensial, peran, nomor telepon, dan status aktif pengguna"
      >
        <form onSubmit={saveAkun} className="space-y-3.5 text-xs">
          <div>
            <label className="block text-[#485C50] font-medium mb-1">Nama Pengguna</label>
            <input
              value={af.nama}
              onChange={(e) => setAf({ ...af, nama: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF]"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[#485C50] font-medium mb-1">Peran</label>
              <select
                value={af.role}
                disabled={akunModal.editing?.id === currentUser?.id}
                onChange={(e) => setAf({ ...af, role: e.target.value as UserRole })}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white"
              >
                <option value="admin">Admin / Pengelola</option>
                <option value="ustadz">Ustadz / Ustadzah</option>
                <option value="wali">Wali Santri</option>
              </select>
            </div>
            <div>
              <label className="block text-[#485C50] font-medium mb-1">No. Telepon / WA</label>
              <input
                value={af.telepon}
                onChange={(e) => setAf({ ...af, telepon: e.target.value })}
                placeholder="0812..."
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[#485C50] font-medium mb-1">Username</label>
              <input
                value={af.username}
                onChange={(e) => setAf({ ...af, username: e.target.value })}
                placeholder="contoh: ustadz.budi"
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-[#485C50] font-medium mb-1">Password</label>
              <input
                value={af.password}
                onChange={(e) => setAf({ ...af, password: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                required
              />
            </div>
          </div>
          <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-[#FAF7EE] border border-[#E6DFCD] cursor-pointer">
            <input
              type="checkbox"
              checked={af.aktif}
              disabled={akunModal.editing?.id === currentUser?.id}
              onChange={(e) => setAf({ ...af, aktif: e.target.checked })}
              className="w-4 h-4 accent-[var(--brand)] rounded"
            />
            <span className="font-medium text-[#14251B]">
              Akun Aktif (dapat login ke aplikasi TPQ)
            </span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#F0EAD8]">
            <button
              type="button"
              onClick={() => setAkunModal({ open: false, editing: null })}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] text-[#485C50] font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold"
            >
              Simpan Akun
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Hasil Reset Password & Kirim WA */}
      <Modal
        open={Boolean(resetResult)}
        onClose={() => setResetResult(null)}
        title="Password Berhasil Direset"
        subtitle={
          resetResult
            ? `Akun: ${resetResult.account.nama} (@${resetResult.account.username})`
            : ''
        }
        maxWidth="max-w-md"
      >
        {resetResult && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-2xl bg-[#E7F4EC] border border-[#CBE6D4] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#485C50]">Username</span>
                <span className="font-mono font-bold text-[#14251B]">
                  {resetResult.account.username}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#485C50]">Password Baru</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-base text-brand">
                    {resetResult.newPassword}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(resetResult.newPassword);
                      setCopiedResetPass(true);
                      window.setTimeout(() => setCopiedResetPass(false), 1800);
                    }}
                    className="p-1.5 rounded-lg bg-white border border-[#CBE6D4] text-[#0A5828] cursor-pointer"
                    title="Salin password baru"
                  >
                    {copiedResetPass ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[#485C50] font-medium mb-1">
                No. WhatsApp Tujuan (Opsional)
              </label>
              <input
                value={resetResult.targetPhone}
                onChange={(e) =>
                  setResetResult({ ...resetResult, targetPhone: e.target.value })
                }
                placeholder="0812..."
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono focus:outline-none focus:border-brand"
              />
            </div>

            <p className="text-[11px] text-[#687B70] leading-relaxed">
              Password sudah aktif di sistem. Klik tombol di bawah untuk mengirim username dan
              password baru ke pengguna melalui WhatsApp.
            </p>

            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2 border-t border-[#F0EAD8]">
              <button
                type="button"
                onClick={() => setResetResult(null)}
                className="px-4 py-2.5 rounded-full border border-[#DDD5BF] text-[#485C50] font-medium cursor-pointer"
              >
                Selesai
              </button>
              <a
                href={buildResetPasswordWaUrl({
                  targetPhone: resetResult.targetPhone,
                  nama: resetResult.account.nama,
                  username: resetResult.account.username,
                  newPassword: resetResult.newPassword,
                  namaTpq: db.settings.namaTpq,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white font-semibold inline-flex items-center justify-center gap-2 shadow-xs"
              >
                <MessageCircle className="w-4 h-4" />
                Kirim Password Baru via WA
              </a>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Hapus Akun */}
      <Modal
        open={Boolean(deletingAkun)}
        onClose={() => setDeletingAkun(null)}
        title="Hapus Akun Login?"
        subtitle={deletingAkun ? `${deletingAkun.nama} (@${deletingAkun.username})` : ''}
      >
        <div className="space-y-4 text-xs">
          <p className="text-[#485C50] leading-relaxed">
            Akun ini akan dihapus dari daftar login aplikasi. Data akademik atau pembayaran yang
            sudah tercatat tidak akan ikut terhapus.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F0EAD8]">
            <button
              type="button"
              onClick={() => setDeletingAkun(null)}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] text-[#485C50] font-medium"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={confirmDeleteAkun}
              className="px-5 py-2 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold"
            >
              Ya, Hapus Akun
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
