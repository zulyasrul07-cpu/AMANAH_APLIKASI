import React, { useEffect, useState } from 'react';
import { Camera, Eye, EyeOff, KeyRound, Save, Trash2, User } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GoldWaveFooter, MosqueSilhouette, PersonAvatar } from './IslamicDecor';

export const ProfileView: React.FC = () => {
  const { db, currentUser, updateDb, notify } = useApp();

  const myUstadz =
    currentUser?.role === 'ustadz' && currentUser.refId
      ? db?.ustadz.find((u) => u.id === currentUser.refId)
      : undefined;
  const myWali =
    currentUser?.role === 'wali' && currentUser.refId
      ? db?.wali.find((w) => w.id === currentUser.refId)
      : undefined;

  const [nama, setNama] = useState(currentUser?.nama || '');
  const [username, setUsername] = useState(currentUser?.username || '');
  const [telepon, setTelepon] = useState(
    currentUser?.telepon || myUstadz?.telepon || myWali?.telepon || ''
  );
  const [alamat, setAlamat] = useState(myUstadz?.alamat || myWali?.alamat || '');
  const [extra1, setExtra1] = useState(
    currentUser?.role === 'ustadz'
      ? myUstadz?.jabatan || ''
      : myWali?.pekerjaan || ''
  );
  const [pendidikan, setPendidikan] = useState(myUstadz?.pendidikan || '');
  const [fotoDataUrl, setFotoDataUrl] = useState(currentUser?.fotoDataUrl || '');

  // Optional password update
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    setNama(currentUser.nama);
    setUsername(currentUser.username);
    setTelepon(currentUser.telepon || myUstadz?.telepon || myWali?.telepon || '');
    setAlamat(myUstadz?.alamat || myWali?.alamat || '');
    setExtra1(
      currentUser.role === 'ustadz'
        ? myUstadz?.jabatan || ''
        : myWali?.pekerjaan || ''
    );
    setPendidikan(myUstadz?.pendidikan || '');
    setFotoDataUrl(currentUser.fotoDataUrl || '');
  }, [currentUser, myUstadz, myWali]);

  if (!db || !currentUser) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024 * 2) {
      notify('Ukuran foto maksimal 2 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNama = nama.trim();
    const cleanUser = username.trim().toLowerCase();

    if (!cleanNama || !cleanUser) {
      notify('Nama lengkap dan username wajib diisi.', 'warning');
      return;
    }

    const duplicate = db.users.some(
      (u) => u.id !== currentUser.id && u.username.toLowerCase() === cleanUser
    );
    if (duplicate) {
      notify(`Username "${cleanUser}" sudah digunakan oleh akun lain.`, 'error');
      return;
    }

    updateDb(
      (prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === currentUser.id
            ? {
                ...u,
                nama: cleanNama,
                username: cleanUser,
                telepon: telepon.trim(),
                fotoDataUrl: fotoDataUrl || undefined,
              }
            : u
        ),
        ustadz:
          currentUser.role === 'ustadz' && currentUser.refId
            ? prev.ustadz.map((ust) =>
                ust.id === currentUser.refId
                  ? {
                      ...ust,
                      nama: cleanNama,
                      telepon: telepon.trim(),
                      alamat: alamat.trim(),
                      jabatan: extra1.trim() || ust.jabatan,
                      pendidikan: pendidikan.trim() || ust.pendidikan,
                    }
                  : ust
              )
            : prev.ustadz,
        wali:
          currentUser.role === 'wali' && currentUser.refId
            ? prev.wali.map((w) =>
                w.id === currentUser.refId
                  ? {
                      ...w,
                      nama: cleanNama,
                      telepon: telepon.trim(),
                      alamat: alamat.trim(),
                      pekerjaan: extra1.trim() || w.pekerjaan,
                    }
                  : w
              )
            : prev.wali,
      }),
      {
        action: 'update',
        entity: 'Profil Pengguna',
        summary: `${cleanNama} memperbarui profil & akun`,
      }
    );

    notify('Profil dan informasi akun berhasil diperbarui!', 'success');
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!oldPassword || !newPassword || !confirmPassword) {
      notify('Mohon lengkapi password lama, password baru, dan konfirmasi.', 'warning');
      return;
    }
    if (oldPassword !== currentUser.password) {
      notify('Password lama yang Anda masukkan tidak sesuai.', 'error');
      return;
    }
    if (newPassword.length < 4) {
      notify('Password baru minimal 4 karakter.', 'warning');
      return;
    }
    if (newPassword !== confirmPassword) {
      notify('Konfirmasi password baru tidak cocok.', 'error');
      return;
    }

    updateDb(
      (prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === currentUser.id ? { ...u, password: newPassword } : u
        ),
      }),
      {
        action: 'update',
        entity: 'Ganti Password',
        summary: `${currentUser.username} memperbarui password akun`,
      }
    );

    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    notify('Password akun Anda berhasil diubah!', 'success');
  };

  const roleLabel =
    currentUser.role === 'admin'
      ? 'Administrator TPQ'
      : currentUser.role === 'ustadz'
      ? 'Ustadz / Ustadzah'
      : 'Wali Santri';

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <form onSubmit={handleSaveProfile} className="space-y-5">
      {/* Header Card */}
      <div className="relative overflow-hidden islamic-hero-gradient rounded-3xl p-6 text-white islamic-card-shadow">
        <MosqueSilhouette
          color="#D4A72C"
          className="absolute right-0 bottom-0 w-56 h-20 opacity-[0.18] pointer-events-none"
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="relative shrink-0">
            <PersonAvatar
              name={nama || currentUser.nama}
              gender={myUstadz?.jenisKelamin || 'L'}
              role={currentUser.role}
              size="lg"
              photoUrl={fotoDataUrl || undefined}
            />
            <label
              title="Ubah Foto Profil"
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#D4A72C] hover:bg-[#B5891B] text-[#14251B] flex items-center justify-center cursor-pointer shadow-sm"
            >
              <Camera className="w-3.5 h-3.5" />
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-[#FDE68A]">{roleLabel}</p>
            <h1 className="text-xl font-bold truncate">{nama || currentUser.nama}</h1>
            <p className="text-xs text-[#E7F4EC] font-mono mt-0.5">@{username || currentUser.username}</p>
          </div>
          {fotoDataUrl && (
            <button
              type="button"
              onClick={() => setFotoDataUrl('')}
              className="self-start sm:self-center px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus Foto
            </button>
          )}
        </div>
      </div>

      {/* Data Profil */}
      <div className="bg-white border border-[#E6DFCD] rounded-3xl p-5 sm:p-6 space-y-4 text-xs islamic-card-shadow">
        <div className="flex items-center gap-2 pb-2.5 border-b border-[#F0EAD8]">
          <User className="w-4 h-4 text-brand" />
          <h2 className="text-sm font-bold text-[#14251B]">Informasi Profil &amp; Akun</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block font-medium text-[#485C50] mb-1">Nama Lengkap</label>
            <input
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
              required
            />
          </div>

          <div>
            <label className="block font-medium text-[#485C50] mb-1">Username Login</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s+/g, '.').toLowerCase())}
              className="w-full h-11 px-3.5 rounded-xl border border-[#DDD5BF] font-mono focus:outline-none focus:border-brand"
              required
            />
          </div>

          <div>
            <label className="block font-medium text-[#485C50] mb-1">No. Telepon / WhatsApp</label>
            <input
              value={telepon}
              onChange={(e) => setTelepon(e.target.value)}
              placeholder="0812..."
              className="w-full h-11 px-3.5 rounded-xl border border-[#DDD5BF] font-mono focus:outline-none focus:border-brand"
            />
          </div>

          {currentUser.role !== 'admin' && (
            <>
              <div>
                <label className="block font-medium text-[#485C50] mb-1">
                  {currentUser.role === 'ustadz' ? 'Jabatan / Amanah' : 'Pekerjaan'}
                </label>
                <input
                  value={extra1}
                  onChange={(e) => setExtra1(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
                />
              </div>

              {currentUser.role === 'ustadz' && (
                <div>
                  <label className="block font-medium text-[#485C50] mb-1">Pendidikan Terakhir</label>
                  <input
                    value={pendidikan}
                    onChange={(e) => setPendidikan(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
                  />
                </div>
              )}

              <div className={currentUser.role === 'ustadz' ? 'sm:col-span-2' : ''}>
                <label className="block font-medium text-[#485C50] mb-1">Alamat Rumah</label>
                <input
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
                />
              </div>
            </>
          )}
          </div>
          <div className="flex justify-end pt-2 border-t border-[#F0EAD8]">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xs cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Simpan Profil
            </button>
          </div>
        </div>
      </form>

      {/* Keamanan / Ganti Password (Standalone Form) */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white border border-[#E6DFCD] rounded-3xl overflow-hidden islamic-card-shadow"
      >
        <div className="p-5 sm:p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#F0EAD8]">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#B5891B]" />
              <h2 className="text-sm font-bold text-[#14251B]">Ganti Password</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="text-[#485C50] hover:text-brand inline-flex items-center gap-1 cursor-pointer"
            >
              {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showPass ? 'Sembunyikan' : 'Tampilkan'}
            </button>
          </div>

          <p className="text-[11px] text-[#687B70]">
            Ubah password bawaan Anda secara berkala agar akun tetap aman.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block font-medium text-[#485C50] mb-1">Password Lama</label>
              <input
                type={showPass ? 'text' : 'password'}
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="Masukkan password lama"
                className="w-full h-11 px-3.5 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-[#485C50] mb-1">Password Baru</label>
              <input
                type={showPass ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 4 karakter"
                className="w-full h-11 px-3.5 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-[#485C50] mb-1">Ulangi Password Baru</label>
              <input
                type={showPass ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ketik ulang password baru"
                className="w-full h-11 px-3.5 rounded-xl border border-[#DDD5BF] focus:outline-none focus:border-brand"
                required
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-[#F0EAD8]">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-full bg-[#D4A72C] hover:bg-[#B5891B] text-[#14251B] text-xs font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              Ganti Password
            </button>
          </div>
        </div>
        <GoldWaveFooter className="w-full h-8 block" />
      </form>
    </div>
  );
};
