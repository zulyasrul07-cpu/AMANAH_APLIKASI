import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarDays,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { KalenderPendidikan, KomponenNilai, Mapel } from '../../lib/types';
import { formatTanggalIndo, todayISO, uid } from '../../lib/utils';
import { AiNarrativeButton } from '../shared/AiNarrativeButton';
import { GoldWaveFooter, MosqueSilhouette } from '../shared/IslamicDecor';
import { EmptyState, Modal } from '../shared/UiPrimitives';

type SettingsTab = 'mapel' | 'kalender' | 'nilai';

export const TeacherSettingsView: React.FC = () => {
  const { db, updateDb, notify } = useApp();
  const [tab, setTab] = useState<SettingsTab>('mapel');

  // Mapel modal
  const [mapelModal, setMapelModal] = useState<{ open: boolean; editing: Mapel | null }>({
    open: false,
    editing: null,
  });
  const [mf, setMf] = useState<Omit<Mapel, 'id'>>({
    kode: '',
    nama: '',
    kategori: "Al-Qur'an",
    kkm: 75,
    keterangan: '',
    aktif: true,
  });

  // Kalender Pendidikan modal
  const [kalModal, setKalModal] = useState<{ open: boolean; editing: KalenderPendidikan | null }>({
    open: false,
    editing: null,
  });
  const [kf, setKf] = useState<Omit<KalenderPendidikan, 'id'>>({
    tanggal: todayISO(),
    tanggalSelesai: '',
    judul: '',
    jenis: 'Kegiatan',
    keterangan: '',
  });

  // Komponen Nilai modal
  const [nilModal, setNilModal] = useState<{ open: boolean; editing: KomponenNilai | null }>({
    open: false,
    editing: null,
  });
  const [nf, setNf] = useState<Omit<KomponenNilai, 'id'>>({
    nama: '',
    mapelId: '',
    bobot: 20,
    nilaiMaksimal: 100,
    kategori: 'Harian',
    keterangan: '',
  });

  if (!db) return null;

  const mapelList = db.mapel || [];
  const kalenderList = [...(db.kalenderPendidikan || [])].sort((a, b) =>
    a.tanggal.localeCompare(b.tanggal)
  );
  const komponenList = db.komponenNilai || [];
  const totalBobot = komponenList.reduce((acc, k) => acc + (Number(k.bobot) || 0), 0);

  // Handlers Mapel
  const openAddMapel = () => {
    setMf({
      kode: `MPL-${String(mapelList.length + 1).padStart(2, '0')}`,
      nama: '',
      kategori: "Al-Qur'an",
      kkm: 75,
      keterangan: '',
      aktif: true,
    });
    setMapelModal({ open: true, editing: null });
  };

  const saveMapel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mf.nama.trim()) return;
    const item: Mapel = {
      id: mapelModal.editing?.id || uid('mpl'),
      ...mf,
      kode: mf.kode.trim(),
      nama: mf.nama.trim(),
      kkm: Math.max(0, Math.min(100, Number(mf.kkm) || 75)),
      keterangan: mf.keterangan?.trim() || '',
    };
    updateDb(
      (prev) => {
        const list = prev.mapel || [];
        const next = mapelModal.editing
          ? list.map((x) => (x.id === item.id ? item : x))
          : [...list, item];
        return { ...prev, mapel: next };
      },
      {
        action: mapelModal.editing ? 'update' : 'create',
        entity: 'Mata Pelajaran',
        summary: `${mapelModal.editing ? 'Memperbarui' : 'Menambah'} mapel: ${item.nama}`,
      }
    );
    setMapelModal({ open: false, editing: null });
    notify(`Mata pelajaran "${item.nama}" tersimpan.`);
  };

  const deleteMapel = (m: Mapel) => {
    updateDb(
      (prev) => ({ ...prev, mapel: (prev.mapel || []).filter((x) => x.id !== m.id) }),
      { action: 'delete', entity: 'Mata Pelajaran', summary: `Menghapus mapel: ${m.nama}` }
    );
    notify(`Mapel "${m.nama}" dihapus.`, 'info');
  };

  // Handlers Kalender
  const openAddKal = () => {
    setKf({
      tanggal: todayISO(),
      tanggalSelesai: '',
      judul: '',
      jenis: 'Kegiatan',
      keterangan: '',
    });
    setKalModal({ open: true, editing: null });
  };

  const saveKal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kf.judul.trim() || !kf.tanggal) return;
    const item: KalenderPendidikan = {
      id: kalModal.editing?.id || uid('kal'),
      tanggal: kf.tanggal,
      tanggalSelesai: kf.tanggalSelesai || undefined,
      judul: kf.judul.trim(),
      jenis: kf.jenis,
      keterangan: kf.keterangan?.trim() || '',
    };
    updateDb(
      (prev) => {
        const list = prev.kalenderPendidikan || [];
        const next = kalModal.editing
          ? list.map((x) => (x.id === item.id ? item : x))
          : [...list, item];
        return { ...prev, kalenderPendidikan: next };
      },
      {
        action: kalModal.editing ? 'update' : 'create',
        entity: 'Kalender Pendidikan',
        summary: `${kalModal.editing ? 'Memperbarui' : 'Menambah'} agenda: ${item.judul}`,
      }
    );
    setKalModal({ open: false, editing: null });
    notify(`Agenda "${item.judul}" tersimpan di Kalender Pendidikan.`);
  };

  const deleteKal = (k: KalenderPendidikan) => {
    updateDb(
      (prev) => ({
        ...prev,
        kalenderPendidikan: (prev.kalenderPendidikan || []).filter((x) => x.id !== k.id),
      }),
      { action: 'delete', entity: 'Kalender Pendidikan', summary: `Menghapus agenda: ${k.judul}` }
    );
    notify(`Agenda "${k.judul}" dihapus.`, 'info');
  };

  // Handlers Komponen Nilai
  const openAddNil = () => {
    setNf({
      nama: '',
      mapelId: mapelList[0]?.id || '',
      bobot: 20,
      nilaiMaksimal: 100,
      kategori: 'Harian',
      keterangan: '',
    });
    setNilModal({ open: true, editing: null });
  };

  const saveNil = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nf.nama.trim()) return;
    const item: KomponenNilai = {
      id: nilModal.editing?.id || uid('kpn'),
      nama: nf.nama.trim(),
      mapelId: nf.mapelId || undefined,
      bobot: Math.max(0, Math.min(100, Number(nf.bobot) || 0)),
      nilaiMaksimal: Math.max(1, Number(nf.nilaiMaksimal) || 100),
      kategori: nf.kategori,
      keterangan: nf.keterangan?.trim() || '',
    };
    updateDb(
      (prev) => {
        const list = prev.komponenNilai || [];
        const next = nilModal.editing
          ? list.map((x) => (x.id === item.id ? item : x))
          : [...list, item];
        return { ...prev, komponenNilai: next };
      },
      {
        action: nilModal.editing ? 'update' : 'create',
        entity: 'Komponen Nilai',
        summary: `${nilModal.editing ? 'Memperbarui' : 'Menambah'} komponen nilai: ${item.nama}`,
      }
    );
    setNilModal({ open: false, editing: null });
    notify(`Komponen nilai "${item.nama}" tersimpan.`);
  };

  const deleteNil = (n: KomponenNilai) => {
    updateDb(
      (prev) => ({
        ...prev,
        komponenNilai: (prev.komponenNilai || []).filter((x) => x.id !== n.id),
      }),
      { action: 'delete', entity: 'Komponen Nilai', summary: `Menghapus komponen nilai: ${n.nama}` }
    );
    notify(`Komponen nilai "${n.nama}" dihapus.`, 'info');
  };

  const kalBadge = (jenis: KalenderPendidikan['jenis']) => {
    switch (jenis) {
      case 'Ujian':
        return 'bg-[#EFEAFB] text-[#7C3AED]';
      case 'Libur':
        return 'bg-[#FDECEC] text-[#DC2626]';
      case 'KBM':
        return 'bg-[#E7F4EC] text-[#0A5828]';
      case 'Rapat':
        return 'bg-[#E6F0FC] text-[#2563EB]';
      default:
        return 'bg-[#FDF4DC] text-[#B5891B]';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="relative overflow-hidden islamic-hero-gradient rounded-3xl p-6 text-white islamic-card-shadow">
        <MosqueSilhouette
          color="#D4A72C"
          className="absolute right-0 bottom-0 w-56 h-20 opacity-[0.18] pointer-events-none"
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium text-[#FDE68A]">Pengaturan Akademik Guru</p>
            <h1 className="text-xl font-bold mt-0.5">
              Mapel, Kalender Pendidikan &amp; Komponen Nilai
            </h1>
            <p className="text-xs text-[#E7F4EC] mt-1">
              Sesuaikan kurikulum, jadwal kegiatan tahun ajaran {db.settings.tahunAjaran}, serta bobot penilaian santri.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (tab === 'mapel') openAddMapel();
              else if (tab === 'kalender') openAddKal();
              else openAddNil();
            }}
            className="px-4 py-2.5 rounded-full bg-[#D4A72C] hover:bg-[#B5891B] text-[#14251B] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {tab === 'mapel'
              ? 'Tambah Mapel'
              : tab === 'kalender'
              ? 'Tambah Agenda'
              : 'Tambah Komponen Nilai'}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EFEAD8] rounded-full overflow-x-auto max-w-full">
        {(
          [
            { id: 'mapel', label: `Mata Pelajaran (${mapelList.length})`, icon: BookOpen },
            { id: 'kalender', label: `Kalender Pendidikan (${kalenderList.length})`, icon: CalendarDays },
            { id: 'nilai', label: `Komponen Nilai (${komponenList.length})`, icon: Award },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'bg-brand text-white shadow-xs'
                  : 'text-[#485C50] hover:text-[#14251B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: MAPEL */}
      {tab === 'mapel' && (
        <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
          {mapelList.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-5 h-5" />}
              title="Belum ada mata pelajaran"
              description="Klik Tambah Mapel untuk menyusun materi ajar TPQ."
            />
          ) : (
            <div className="divide-y divide-[#F0EAD8]">
              {mapelList.map((m) => (
                <div
                  key={m.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FCF9F0]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EC] text-[#0A5828]">
                        {m.kode}
                      </span>
                      <h3 className="text-sm font-bold text-[#14251B]">{m.nama}</h3>
                      {!m.aktif && (
                        <span className="text-[11px] font-semibold text-[#DC2626]">(Nonaktif)</span>
                      )}
                    </div>
                    <p className="text-xs text-[#485C50] mt-1">
                      Kategori: <strong>{m.kategori}</strong> · KKM:{' '}
                      <strong className="font-mono text-brand">{m.kkm}</strong>
                      {m.keterangan ? ` · ${m.keterangan}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setMf({
                          kode: m.kode,
                          nama: m.nama,
                          kategori: m.kategori,
                          kkm: m.kkm,
                          keterangan: m.keterangan || '',
                          aktif: m.aktif,
                        });
                        setMapelModal({ open: true, editing: m });
                      }}
                      className="p-2 rounded-xl text-[#687B70] hover:text-brand hover:bg-[#E7F4EC] cursor-pointer"
                      title="Edit Mapel"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMapel(m)}
                      className="p-2 rounded-xl text-[#687B70] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                      title="Hapus Mapel"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <GoldWaveFooter className="w-full h-8 block" />
        </div>
      )}

      {/* TAB 2: KALENDER PENDIDIKAN */}
      {tab === 'kalender' && (
        <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
          {kalenderList.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="w-5 h-5" />}
              title="Belum ada agenda kalender pendidikan"
              description="Tambahkan jadwal KBM, ujian, libur, atau kegiatan santri."
            />
          ) : (
            <div className="divide-y divide-[#F0EAD8]">
              {kalenderList.map((k) => (
                <div
                  key={k.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FCF9F0]"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className={`px-3 py-1.5 rounded-2xl text-[11px] font-bold shrink-0 ${kalBadge(k.jenis)}`}>
                      {k.jenis}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#14251B]">{k.judul}</h3>
                      <p className="text-xs font-mono text-brand font-medium mt-0.5">
                        {formatTanggalIndo(k.tanggal)}
                        {k.tanggalSelesai && k.tanggalSelesai !== k.tanggal
                          ? ` s/d ${formatTanggalIndo(k.tanggalSelesai)}`
                          : ''}
                      </p>
                      {k.keterangan && (
                        <p className="text-xs text-[#687B70] mt-1">{k.keterangan}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setKf({
                          tanggal: k.tanggal,
                          tanggalSelesai: k.tanggalSelesai || '',
                          judul: k.judul,
                          jenis: k.jenis,
                          keterangan: k.keterangan || '',
                        });
                        setKalModal({ open: true, editing: k });
                      }}
                      className="p-2 rounded-xl text-[#687B70] hover:text-brand hover:bg-[#E7F4EC] cursor-pointer"
                      title="Edit Agenda"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteKal(k)}
                      className="p-2 rounded-xl text-[#687B70] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                      title="Hapus Agenda"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <GoldWaveFooter className="w-full h-8 block" />
        </div>
      )}

      {/* TAB 3: KOMPONEN NILAI */}
      {tab === 'nilai' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E6DFCD] rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 islamic-card-shadow">
            <div className="text-xs">
              <p className="font-bold text-[#14251B]">Total Bobot Penilaian Saat Ini</p>
              <p className="text-[#687B70] mt-0.5">
                Idealnya total seluruh bobot komponen nilai berjumlah 100%.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-32 h-2.5 rounded-full bg-[#EFEAD8] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    totalBobot === 100
                      ? 'bg-[#15803D]'
                      : totalBobot > 100
                      ? 'bg-[#DC2626]'
                      : 'bg-[#D4A72C]'
                  }`}
                  style={{ width: `${Math.min(100, totalBobot)}%` }}
                />
              </div>
              <span
                className={`font-mono font-bold text-sm ${
                  totalBobot === 100
                    ? 'text-[#15803D]'
                    : totalBobot > 100
                    ? 'text-[#DC2626]'
                    : 'text-[#B45309]'
                }`}
              >
                {totalBobot}%
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
            {komponenList.length === 0 ? (
              <EmptyState
                icon={<Award className="w-5 h-5" />}
                title="Belum ada komponen nilai"
                description="Tambahkan aspek penilaian yang diperlukan di menu Raport."
              />
            ) : (
              <div className="divide-y divide-[#F0EAD8]">
                {komponenList.map((n) => {
                  const mpl = mapelList.find((m) => m.id === n.mapelId);
                  return (
                    <div
                      key={n.id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FCF9F0]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-[#14251B]">{n.nama}</h3>
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FDF4DC] text-[#92680B]">
                            Bobot {n.bobot}%
                          </span>
                        </div>
                        <p className="text-xs text-[#485C50] mt-1">
                          Kategori: <strong>{n.kategori}</strong> · Skala Maks:{' '}
                          <strong className="font-mono">{n.nilaiMaksimal}</strong>
                          {mpl ? ` · Mapel: ${mpl.nama}` : ''}
                        </p>
                        {n.keterangan && (
                          <p className="text-[11px] text-[#687B70] mt-0.5">{n.keterangan}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setNf({
                              nama: n.nama,
                              mapelId: n.mapelId || '',
                              bobot: n.bobot,
                              nilaiMaksimal: n.nilaiMaksimal,
                              kategori: n.kategori,
                              keterangan: n.keterangan || '',
                            });
                            setNilModal({ open: true, editing: n });
                          }}
                          className="p-2 rounded-xl text-[#687B70] hover:text-brand hover:bg-[#E7F4EC] cursor-pointer"
                          title="Edit Komponen"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteNil(n)}
                          className="p-2 rounded-xl text-[#687B70] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                          title="Hapus Komponen"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <GoldWaveFooter className="w-full h-8 block" />
          </div>
        </div>
      )}

      {/* Modal Mapel */}
      <Modal
        open={mapelModal.open}
        onClose={() => setMapelModal({ open: false, editing: null })}
        title={mapelModal.editing ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
      >
        <form onSubmit={saveMapel} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#485C50] mb-1">Kode Mapel</label>
              <input
                value={mf.kode}
                onChange={(e) => setMf({ ...mf, kode: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-[#485C50] mb-1">KKM (0–100)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={mf.kkm}
                onChange={(e) => setMf({ ...mf, kkm: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                required
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#485C50] mb-1">Nama Mata Pelajaran</label>
            <input
              value={mf.nama}
              onChange={(e) => setMf({ ...mf, nama: e.target.value })}
              placeholder="Contoh: Doa Harian & Hadits Pilihan"
              className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF]"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#485C50] mb-1">Kategori</label>
              <select
                value={mf.kategori}
                onChange={(e) => setMf({ ...mf, kategori: e.target.value as Mapel['kategori'] })}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white"
              >
                <option value="Al-Qur'an">Al-Qur&apos;an</option>
                <option value="Hafalan">Hafalan</option>
                <option value="Tajwid">Tajwid</option>
                <option value="Ibadah">Ibadah</option>
                <option value="Akhlak">Akhlak</option>
                <option value="Umum">Umum</option>
              </select>
            </div>
            <label className="flex items-center gap-2 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={mf.aktif}
                onChange={(e) => setMf({ ...mf, aktif: e.target.checked })}
                className="w-4 h-4 accent-[var(--brand)]"
              />
              <span className="font-medium text-[#14251B]">Mapel Aktif</span>
            </label>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block font-medium text-[#485C50]">Keterangan (Opsional)</label>
              <AiNarrativeButton
                kind="mapel_keterangan"
                context={{
                  namaTpq: db.settings.namaTpq,
                  namaMapel: mf.nama,
                  kategori: mf.kategori,
                  kode: mf.kode,
                  status: mf.aktif ? 'Aktif' : 'Nonaktif',
                }}
                hint={mf.keterangan}
                label="Deskripsi AI"
                disabled={!mf.nama.trim()}
                onGenerated={(text) => setMf({ ...mf, keterangan: text })}
                onSuccess={() => notify('Deskripsi mata pelajaran disusun dengan AI.')}
                onError={(msg) => notify(msg, 'error')}
              />
            </div>
            <textarea
              rows={2}
              value={mf.keterangan || ''}
              onChange={(e) => setMf({ ...mf, keterangan: e.target.value })}
              placeholder="Tulis keterangan atau klik Deskripsi AI..."
              className="w-full p-3 rounded-xl border border-[#DDD5BF]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMapelModal({ open: false, editing: null })}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] text-[#485C50]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold"
            >
              Simpan Mapel
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Kalender Pendidikan */}
      <Modal
        open={kalModal.open}
        onClose={() => setKalModal({ open: false, editing: null })}
        title={kalModal.editing ? 'Edit Agenda Kalender' : 'Tambah Agenda Kalender Pendidikan'}
      >
        <form onSubmit={saveKal} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-[#485C50] mb-1">Judul Agenda / Kegiatan</label>
            <input
              value={kf.judul}
              onChange={(e) => setKf({ ...kf, judul: e.target.value })}
              placeholder="Contoh: Ujian Kenaikan Jilid Iqra'"
              className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF]"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#485C50] mb-1">Tanggal Mulai</label>
              <input
                type="date"
                value={kf.tanggal}
                onChange={(e) => setKf({ ...kf, tanggal: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-[#485C50] mb-1">Tanggal Selesai (Opsional)</label>
              <input
                type="date"
                value={kf.tanggalSelesai || ''}
                onChange={(e) => setKf({ ...kf, tanggalSelesai: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#485C50] mb-1">Jenis Agenda</label>
            <select
              value={kf.jenis}
              onChange={(e) => setKf({ ...kf, jenis: e.target.value as KalenderPendidikan['jenis'] })}
              className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white"
            >
              <option value="KBM">Kegiatan Belajar Mengajar (KBM)</option>
              <option value="Ujian">Ujian / Evaluasi</option>
              <option value="Kegiatan">Kegiatan Santri / Wali</option>
              <option value="Libur">Libur Akademik</option>
              <option value="Rapat">Rapat Pengajar</option>
            </select>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block font-medium text-[#485C50]">Keterangan (Opsional)</label>
              <AiNarrativeButton
                kind="kalender_keterangan"
                context={{
                  namaTpq: db.settings.namaTpq,
                  judulAgenda: kf.judul,
                  jenis: kf.jenis,
                  tanggalMulai: formatTanggalIndo(kf.tanggal),
                  tanggalSelesai: kf.tanggalSelesai ? formatTanggalIndo(kf.tanggalSelesai) : undefined,
                }}
                hint={kf.keterangan}
                label="Deskripsi AI"
                disabled={!kf.judul.trim()}
                onGenerated={(text) => setKf({ ...kf, keterangan: text })}
                onSuccess={() => notify('Deskripsi agenda kalender disusun dengan AI.')}
                onError={(msg) => notify(msg, 'error')}
              />
            </div>
            <textarea
              rows={2}
              value={kf.keterangan || ''}
              onChange={(e) => setKf({ ...kf, keterangan: e.target.value })}
              placeholder="Tulis keterangan agenda atau klik Deskripsi AI..."
              className="w-full p-3 rounded-xl border border-[#DDD5BF]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setKalModal({ open: false, editing: null })}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] text-[#485C50]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold"
            >
              Simpan Agenda
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Komponen Nilai */}
      <Modal
        open={nilModal.open}
        onClose={() => setNilModal({ open: false, editing: null })}
        title={nilModal.editing ? 'Edit Komponen Nilai' : 'Tambah Komponen Nilai'}
      >
        <form onSubmit={saveNil} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-[#485C50] mb-1">Nama Komponen Penilaian</label>
            <input
              value={nf.nama}
              onChange={(e) => setNf({ ...nf, nama: e.target.value })}
              placeholder="Contoh: Praktik Shalat & Doa Harian"
              className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF]"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#485C50] mb-1">Kategori</label>
              <select
                value={nf.kategori}
                onChange={(e) => setNf({ ...nf, kategori: e.target.value as KomponenNilai['kategori'] })}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white"
              >
                <option value="Harian">Harian</option>
                <option value="Ujian Bulanan">Ujian Bulanan</option>
                <option value="Ujian Semester">Ujian Semester</option>
                <option value="Praktik">Praktik</option>
                <option value="Sikap">Sikap / Akhlak</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#485C50] mb-1">Terkait Mapel (Opsional)</label>
              <select
                value={nf.mapelId || ''}
                onChange={(e) => setNf({ ...nf, mapelId: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white"
              >
                <option value="">Umum / Semua Mapel</option>
                {mapelList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#485C50] mb-1">Bobot (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={nf.bobot}
                onChange={(e) => setNf({ ...nf, bobot: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-[#485C50] mb-1">Nilai Maksimal</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={nf.nilaiMaksimal}
                onChange={(e) => setNf({ ...nf, nilaiMaksimal: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] font-mono"
                required
              />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block font-medium text-[#485C50]">Keterangan (Opsional)</label>
              <AiNarrativeButton
                kind="komponen_keterangan"
                context={{
                  namaTpq: db.settings.namaTpq,
                  namaKomponen: nf.nama,
                  kategori: nf.kategori,
                  bobotPersen: nf.bobot,
                  nilaiMaksimal: nf.nilaiMaksimal,
                  mapel: nf.mapelId
                    ? mapelList.find((m) => m.id === nf.mapelId)?.nama
                    : 'Umum / Semua Mapel',
                }}
                hint={nf.keterangan}
                label="Deskripsi AI"
                disabled={!nf.nama.trim()}
                onGenerated={(text) => setNf({ ...nf, keterangan: text })}
                onSuccess={() => notify('Deskripsi komponen nilai disusun dengan AI.')}
                onError={(msg) => notify(msg, 'error')}
              />
            </div>
            <textarea
              rows={2}
              value={nf.keterangan || ''}
              onChange={(e) => setNf({ ...nf, keterangan: e.target.value })}
              placeholder="Tulis keterangan rubrik penilaian atau klik Deskripsi AI..."
              className="w-full p-3 rounded-xl border border-[#DDD5BF]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNilModal({ open: false, editing: null })}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] text-[#485C50]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold"
            >
              Simpan Komponen
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
