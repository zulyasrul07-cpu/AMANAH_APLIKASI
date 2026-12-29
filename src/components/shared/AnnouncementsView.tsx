import React, { useState } from 'react';
import { Bell, Calendar, Info, Megaphone, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Pengumuman } from '../../lib/types';
import { formatTanggalIndo, todayISO, uid } from '../../lib/utils';
import { AiNarrativeButton } from './AiNarrativeButton';
import { GoldWaveFooter, MosqueSilhouette } from './IslamicDecor';
import { EmptyState, Modal } from './UiPrimitives';

interface Props {
  canManage?: boolean;
}

export const AnnouncementsView: React.FC<Props> = ({ canManage = false }) => {
  const { db, currentUser, updateDb, notify } = useApp();
  const [open, setOpen] = useState(false);
  const [judul, setJudul] = useState('');
  const [kategori, setKategori] = useState<Pengumuman['kategori']>('Info');
  const [isi, setIsi] = useState('');
  const [selected, setSelected] = useState<Pengumuman | null>(null);

  if (!db) return null;

  const list = [...(db.pengumuman || [])].sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!judul.trim() || !isi.trim()) return;
    const item: Pengumuman = {
      id: uid('pgm'),
      judul: judul.trim(),
      isi: isi.trim(),
      tanggal: todayISO(),
      kategori,
      penulis: currentUser?.nama || 'Admin',
    };
    updateDb(
      (prev) => ({
        ...prev,
        pengumuman: [item, ...(prev.pengumuman || [])],
      }),
      {
        action: 'create',
        entity: 'Pengumuman',
        summary: `Menambah pengumuman: ${item.judul}`,
      }
    );
    setJudul('');
    setIsi('');
    setKategori('Info');
    setOpen(false);
    notify('Pengumuman baru berhasil dipublikasikan.');
  };

  const handleDelete = (item: Pengumuman) => {
    updateDb(
      (prev) => ({
        ...prev,
        pengumuman: (prev.pengumuman || []).filter((p) => p.id !== item.id),
      }),
      {
        action: 'delete',
        entity: 'Pengumuman',
        summary: `Menghapus pengumuman: ${item.judul}`,
      }
    );
    setSelected(null);
    notify('Pengumuman dihapus.', 'info');
  };

  const iconStyle = (kat: Pengumuman['kategori']) => {
    switch (kat) {
      case 'Ujian':
        return { bg: 'bg-[#E6F0FC]', color: 'text-[#2563EB]', Icon: Calendar };
      case 'Kegiatan':
        return { bg: 'bg-[#E7F4EC]', color: 'text-[#0A5828]', Icon: Megaphone };
      case 'Keuangan':
        return { bg: 'bg-[#FDF4DC]', color: 'text-[#D97706]', Icon: Bell };
      case 'Libur':
        return { bg: 'bg-[#FDECEC]', color: 'text-[#DC2626]', Icon: Calendar };
      default:
        return { bg: 'bg-[#EFEAFB]', color: 'text-[#7C3AED]', Icon: Info };
    }
  };

  return (
    <div className="space-y-5">
      {/* Banner card matching the Pengumuman screen */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FBF5DF] via-[#F5E9C2] to-[#EBD89B] border border-[#E6D5A1] p-6 islamic-card-shadow">
        <MosqueSilhouette
          color="#0A5828"
          className="absolute right-0 bottom-0 w-64 h-24 opacity-[0.14] pointer-events-none"
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-brand text-[#FDE68A] flex items-center justify-center shadow-sm shrink-0">
              <Megaphone className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#14251B] leading-tight">
                Pengumuman Terbaru
              </h2>
              <p className="text-xs text-[#485C50] mt-0.5">
                Informasi resmi kegiatan, jadwal ujian, dan pemberitahuan {db.settings.namaTpq}
              </p>
            </div>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="px-4 py-2.5 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Buat Pengumuman
            </button>
          )}
        </div>
      </div>

      {/* Announcement List */}
      <div className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow">
        {list.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="w-5 h-5" />}
            title="Belum ada pengumuman"
            description="Pengumuman resmi dari Admin TPQ akan tampil di sini."
          />
        ) : (
          <div className="divide-y divide-[#F0EAD8]">
            {list.map((item) => {
              const { bg, color, Icon } = iconStyle(item.kategori);
              return (
                <div
                  key={item.id}
                  onClick={() => setSelected(item)}
                  className="p-4 sm:p-5 flex items-start gap-4 hover:bg-[#FCF9F0] cursor-pointer"
                >
                  <div className={`w-12 h-12 rounded-2xl ${bg} ${color} flex items-center justify-center shrink-0`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#14251B]">{item.judul}</h3>
                      <span className="text-[11px] font-mono text-[#687B70]">
                        {formatTanggalIndo(item.tanggal)}
                      </span>
                    </div>
                    <p className="text-xs text-[#485C50] mt-1 line-clamp-2 leading-relaxed">
                      {item.isi}
                    </p>
                    <p className="text-[11px] text-[#687B70] mt-1.5">
                      {item.kategori} · Oleh {item.penulis}
                    </p>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(item);
                      }}
                      title="Hapus pengumuman"
                      className="p-2 rounded-xl text-[#687B70] hover:text-[#DC2626] hover:bg-[#FEF2F2] shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <GoldWaveFooter className="w-full h-10 opacity-90 block" />
      </div>

      {/* Modal Tambah Pengumuman */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Buat Pengumuman Baru"
        subtitle="Akan langsung tampil pada dashboard Ustadz/Ustadzah dan Wali Murid"
      >
        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-[#485C50] mb-1">Judul Pengumuman</label>
            <input
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Contoh: Libur Awal Ramadhan & Jadwal Pesantren Kilat"
              className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
              required
            />
          </div>
          <div>
            <label className="block font-medium text-[#485C50] mb-1">Kategori</label>
            <select
              value={kategori}
              onChange={(e) => setKategori(e.target.value as Pengumuman['kategori'])}
              className="w-full h-10 px-3 rounded-xl border border-[#DDD5BF] bg-white focus:outline-none focus:border-brand"
            >
              <option value="Info">Informasi Umum</option>
              <option value="Ujian">Jadwal Ujian</option>
              <option value="Kegiatan">Kegiatan Santri</option>
              <option value="Keuangan">Keuangan / SPP</option>
              <option value="Libur">Libur Belajar</option>
            </select>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block font-medium text-[#485C50]">Isi Pengumuman</label>
              <AiNarrativeButton
                kind="pengumuman"
                context={{
                  namaTpq: db.settings.namaTpq,
                  judul: judul.trim() || '(Belum diisi)',
                  kategori,
                  penulis: currentUser?.nama || 'Admin',
                  tanggal: formatTanggalIndo(todayISO()),
                }}
                hint={isi}
                label="Tulis AI"
                disabled={!judul.trim()}
                onGenerated={(text) => setIsi(text)}
                onSuccess={() => notify('Isi pengumuman berhasil disusun dengan AI.')}
                onError={(msg) => notify(msg, 'error')}
              />
            </div>
            <textarea
              rows={4}
              value={isi}
              onChange={(e) => setIsi(e.target.value)}
              placeholder="Tulis rincian pengumuman atau isi judul lalu klik Tulis AI..."
              className="w-full p-3 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2 rounded-full border border-[#DDD5BF] text-[#485C50] font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold"
            >
              Publikasikan
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Detail Pengumuman */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.judul || 'Detail Pengumuman'}
        subtitle={
          selected
            ? `${selected.kategori} · ${formatTanggalIndo(selected.tanggal)} · ${selected.penulis}`
            : ''
        }
      >
        {selected && (
          <div className="space-y-4">
            <p className="text-sm text-[#14251B] leading-relaxed whitespace-pre-line">
              {selected.isi}
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#F0EAD8]">
              {canManage && (
                <button
                  type="button"
                  onClick={() => handleDelete(selected)}
                  className="px-4 py-2 rounded-full border border-[#FECACA] text-[#DC2626] text-xs font-medium"
                >
                  Hapus
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-5 py-2 rounded-full bg-brand text-white text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
