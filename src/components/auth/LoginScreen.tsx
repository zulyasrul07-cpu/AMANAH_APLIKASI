import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MessageCircle,
  ShieldAlert,
  User,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { buildForgotPasswordWaUrl } from '../../lib/utils';
import {
  GoldCornerOrnament,
  GoldWaveFooter,
  HangingLanterns,
  MosqueSilhouette,
} from '../shared/IslamicDecor';
import { BrandLogo, Modal } from '../shared/UiPrimitives';

export const LoginScreen: React.FC = () => {
  const { db, login, isOnline, serverReachable, refreshFromServer, notify } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotTab, setForgotTab] = useState<'umum' | 'admin'>('umum');
  const [forgotInput, setForgotInput] = useState('');

  // Admin recovery state
  const [recoveryConfigured, setRecoveryConfigured] = useState<boolean | null>(null);
  const [recoveryKey, setRecoveryKey] = useState('');
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [showRecoveryPass, setShowRecoveryPass] = useState(false);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  const [recoveredAccount, setRecoveredAccount] = useState<{ username: string; nama: string } | null>(null);

  useEffect(() => {
    if (!forgotOpen || forgotTab !== 'admin') return;
    if (!isOnline) {
      setRecoveryConfigured(null);
      return;
    }
    let active = true;
    fetch('/api/admin-recovery', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean } | null) => {
        if (!active || !data) return;
        setRecoveryConfigured(Boolean(data.configured));
      })
      .catch(() => {
        if (active) setRecoveryConfigured(null);
      });
    return () => {
      active = false;
    };
  }, [forgotOpen, forgotTab, isOnline]);

  const s = db?.settings ?? {
    namaTpq: 'AMANAH TPQ',
    nomorStatistik: 'NSPQ TPQ',
    tagline: "Bersama Membangun Generasi Qur'ani",
    alamat: 'Indonesia',
    kota: '',
    telepon: '',
    logoDataUrl: '',
  };

  const forgotIdentifier = forgotInput.trim();
  const forgotWaUrl = buildForgotPasswordWaUrl({
    adminPhone: s.telepon,
    identifier: forgotIdentifier || '-',
    namaTpq: s.namaTpq,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = login(username, password);
    if (!res.ok && res.error) {
      setError(res.error);
    }
  };

  const handleOpenForgot = () => {
    setForgotInput(username.trim());
    setRecoveryError('');
    setRecoveredAccount(null);
    setForgotOpen(true);
  };

  const handleAdminRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    if (!isOnline) {
      setRecoveryError('Pemulihan akun admin memerlukan koneksi internet ke server.');
      return;
    }
    if (!recoveryKey.trim()) {
      setRecoveryError('Masukkan Kode Pemulihan Admin terlebih dahulu.');
      return;
    }
    if (newAdminPassword.length < 6) {
      setRecoveryError('Password admin baru minimal 6 karakter.');
      return;
    }
    if (newAdminPassword !== confirmAdminPassword) {
      setRecoveryError('Konfirmasi password admin baru tidak cocok.');
      return;
    }

    setRecoveryLoading(true);
    try {
      const res = await fetch('/api/admin-recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          action: 'recover',
          recoveryKey: recoveryKey.trim(),
          newUsername: newAdminUsername.trim(),
          newPassword: newAdminPassword,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        status?: string;
        username?: string;
        nama?: string;
        message?: string;
      } | null;

      if (!res.ok || data?.status !== 'recovered' || !data.username) {
        if (data?.status === 'not_configured') {
          setRecoveryConfigured(false);
        }
        setRecoveryError(data?.message || 'Gagal memulihkan akun admin. Periksa kembali Kode Pemulihan.');
        return;
      }

      await refreshFromServer();
      setRecoveredAccount({
        username: data.username,
        nama: data.nama || 'Administrator',
      });
      setUsername(data.username);
      setPassword(newAdminPassword);
      setRecoveryKey('');
      setNewAdminUsername('');
      setNewAdminPassword('');
      setConfirmAdminPassword('');
      notify(`Akun admin "${data.username}" berhasil dipulihkan!`, 'success');
    } catch {
      setRecoveryError('Tidak dapat terhubung ke server untuk memulihkan akun admin.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F5EB] grid lg:grid-cols-12 items-stretch">
      {/* Left Brand Splash Panel (mirroring Screen 1 of the reference) */}
      <div className="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-gradient-to-b from-[#0A5828] via-[#0F6932] to-[#F3E9C9] flex-col justify-between">
        <GoldCornerOrnament className="absolute -top-6 -left-6 w-48 h-48 opacity-65 pointer-events-none" />
        <HangingLanterns className="absolute top-0 right-6 w-28 h-24 pointer-events-none" />

        {/* Central cream arch matching splash */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-10 pt-16 pb-6">
          <div className="w-full max-w-sm rounded-[36px] bg-gradient-to-b from-[#FFFDF7] via-[#FBF6E6] to-[#F3E8C8]/95 border-2 border-[#D4A72C]/50 px-8 py-10 text-center shadow-2xl">
            <div className="flex justify-center mb-4">
              <div className="w-20 h-20 rounded-full bg-white border-2 border-[#D4A72C] p-1.5 shadow-md flex items-center justify-center">
                <BrandLogo
                  src={s.logoDataUrl}
                  alt={s.namaTpq}
                  size="lg"
                  className="border-0 rounded-full bg-transparent"
                />
              </div>
            </div>
            <h2 className="text-2xl font-bold text-[#0A5828] tracking-tight">
              {s.namaTpq}
            </h2>
            <p className="text-xs font-medium text-[#485C50] mt-1">{s.nomorStatistik}</p>
            <div className="w-16 h-[2px] bg-[#D4A72C] mx-auto my-5 rounded-full" />
            <p className="text-base italic font-medium text-[#0A5828]/90 leading-relaxed">
              &ldquo;{s.tagline}&rdquo;
            </p>
            <p className="text-[11px] text-[#5B6B62] mt-4">
              {s.alamat}, {s.kota}
            </p>
          </div>
        </div>

        {/* Bottom mosque silhouette & flowing emerald-gold wave */}
        <div className="relative w-full h-36 shrink-0 pointer-events-none">
          <MosqueSilhouette
            color="#0A5828"
            className="absolute bottom-6 left-1/2 -translate-x-1/2 w-full max-w-lg h-28 opacity-45"
          />
          <GoldWaveFooter className="absolute inset-x-0 bottom-0 w-full h-24" />
        </div>
      </div>

      {/* Right Login Panel (mirroring Screen 2 of the reference) */}
      <div className="lg:col-span-7 relative flex flex-col justify-between bg-[#FBF8EF] overflow-hidden min-h-screen">
        <GoldCornerOrnament className="absolute -top-6 -left-6 w-36 h-36 opacity-50 pointer-events-none" />
        <GoldCornerOrnament className="absolute -top-6 -right-6 w-36 h-36 opacity-50 -scale-x-100 pointer-events-none" />

        <div className="relative z-10 flex-1 flex flex-col justify-center px-6 py-10 sm:px-12">
          <div className="w-full max-w-md mx-auto">
            {/* Emblem & Brand */}
            <div className="text-center mb-7">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-white border-2 border-[#D4A72C]/70 p-1 shadow-sm mb-3">
                <BrandLogo
                  src={s.logoDataUrl}
                  alt={s.namaTpq}
                  size="md"
                  className="border-0 rounded-full bg-transparent"
                />
              </div>
              <h1 className="text-2xl font-bold text-[#0A5828] tracking-tight">
                {s.namaTpq}
              </h1>
              <p className="text-xs text-[#516358] mt-1">
                Administrasi TPQ &amp; Akademik ·{' '}
                {!isOnline
                  ? 'Mode Offline'
                  : serverReachable === true
                  ? 'Terhubung ke Server'
                  : serverReachable === false
                  ? 'Mode Lokal (Server belum merespons)'
                  : 'Menghubungkan ke server...'}
              </p>
            </div>

            {/* White rounded login card */}
            <div className="bg-white border border-[#E6DFCD] rounded-3xl p-6 sm:p-7 islamic-card-shadow">
              <div className="text-center mb-5">
                <h2 className="text-xl font-bold text-[#14251B]">Selamat Datang</h2>
                <p className="text-xs text-[#687B70] mt-1">
                  Silakan masuk untuk melanjutkan ke portal Anda
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="relative">
                  <User className="w-4 h-4 text-[#687B70] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username"
                    className="w-full h-12 pl-11 pr-4 rounded-2xl bg-[#F8F5EB] border border-[#E4DCCA] text-sm text-[#14251B] placeholder:text-[#86938A] focus:outline-none focus:border-brand focus:bg-white"
                    required
                  />
                </div>

                <div className="relative">
                  <Lock className="w-4 h-4 text-[#687B70] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full h-12 pl-11 pr-11 rounded-2xl bg-[#F8F5EB] border border-[#E4DCCA] text-sm text-[#14251B] placeholder:text-[#86938A] focus:outline-none focus:border-brand focus:bg-white"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Sembunyikan password' : 'Lihat password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#687B70] hover:text-brand"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {error && <p className="text-xs text-[#DC2626] font-medium text-center">{error}</p>}

                <button
                  type="submit"
                  className="w-full h-12 rounded-full bg-brand hover:bg-brand-hover text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm cursor-pointer mt-1"
                >
                  Masuk
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="text-center mt-4">
                <button
                  type="button"
                  onClick={handleOpenForgot}
                  className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                >
                  Lupa Username / Password?
                </button>
              </div>

              <p className="text-[11px] text-[#687B70] text-center mt-3 leading-relaxed">
                Gunakan username dan password resmi yang terdaftar pada lembaga.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom subtle mosque & wave on mobile login too */}
        <div className="relative w-full h-20 lg:h-16 shrink-0 pointer-events-none">
          <MosqueSilhouette
            color="#0A5828"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 w-80 h-16 opacity-20"
          />
          <GoldWaveFooter className="absolute inset-x-0 bottom-0 w-full h-14" />
        </div>
      </div>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Pemulihan Akun"
        subtitle={
          forgotTab === 'admin'
            ? 'Pulihkan username dan password Admin dengan Kode Pemulihan'
            : `Kirim permintaan reset password ke Admin ${s.namaTpq}`
        }
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          {/* Role tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#F4EFE0]">
            <button
              type="button"
              onClick={() => {
                setForgotTab('umum');
                setRecoveryError('');
              }}
              className={`h-9 rounded-xl font-semibold transition-colors cursor-pointer ${
                forgotTab === 'umum'
                  ? 'bg-brand text-white shadow-xs'
                  : 'text-[#485C50] hover:text-[#14251B]'
              }`}
            >
              Ustadz &amp; Wali
            </button>
            <button
              type="button"
              onClick={() => {
                setForgotTab('admin');
                setRecoveryError('');
              }}
              className={`h-9 rounded-xl font-semibold transition-colors cursor-pointer ${
                forgotTab === 'admin'
                  ? 'bg-brand text-white shadow-xs'
                  : 'text-[#485C50] hover:text-[#14251B]'
              }`}
            >
              Pemulihan Admin
            </button>
          </div>

          {forgotTab === 'umum' ? (
            <>
              <p className="text-[#485C50] leading-relaxed">
                Masukkan <strong>Username</strong> atau <strong>No. HP</strong> yang terdaftar pada akun
                Anda. Pesan permintaan reset password akan otomatis disiapkan untuk dikirim ke WhatsApp
                Admin lembaga{s.telepon ? ` (${s.telepon})` : ''}.
              </p>

              <div>
                <label htmlFor="forgot-identifier" className="block font-medium text-[#485C50] mb-1">
                  Username / No. HP
                </label>
                <input
                  id="forgot-identifier"
                  type="text"
                  value={forgotInput}
                  onChange={(e) => setForgotInput(e.target.value)}
                  placeholder="Contoh: wali.ahmad atau 081234567890"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F8F5EB] border border-[#DDD5BF] text-sm text-[#14251B] focus:outline-none focus:border-brand focus:bg-white"
                />
              </div>

              <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2 border-t border-[#F0EAD8]">
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="px-4 py-2.5 rounded-full border border-[#DDD5BF] text-[#485C50] font-medium cursor-pointer"
                >
                  Tutup
                </button>
                {forgotIdentifier ? (
                  <a
                    href={forgotWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setForgotOpen(false)}
                    className="px-5 py-2.5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white font-semibold inline-flex items-center justify-center gap-2 shadow-xs"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Hubungi Admin via WhatsApp
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="px-5 py-2.5 rounded-full bg-[#15803D]/50 text-white font-semibold inline-flex items-center justify-center gap-2 cursor-not-allowed"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Hubungi Admin via WhatsApp
                  </button>
                )}
              </div>
            </>
          ) : recoveredAccount ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-2">
                <div className="flex items-center gap-2 text-[#065F46] font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  Akun Admin Berhasil Dipulihkan
                </div>
                <p className="text-[#065F46]/90 leading-relaxed">
                  Password baru telah disimpan di server. Gunakan username berikut untuk masuk:
                </p>
                <div className="rounded-xl bg-white border border-[#A7F3D0] px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-[#485C50]">Username Admin</span>
                  <span className="font-mono font-bold text-sm text-[#0A5828]">
                    {recoveredAccount.username}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#F0EAD8]">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setForgotOpen(false);
                  }}
                  className="px-5 py-2.5 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  Kembali ke Login
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAdminRecover} className="space-y-3.5">
              {recoveryConfigured === false && (
                <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-3 text-[#92400E] flex items-start gap-2.5 leading-relaxed">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Kode Pemulihan belum diatur di server.</p>
                    <p className="mt-0.5 text-[11px]">
                      Tambahkan variabel rahasia <code className="font-mono font-semibold">ADMIN_RECOVERY_KEY</code> di panel <strong>Secrets / Environment Variables</strong> hosting Anda, lalu masukkan kode tersebut di bawah ini untuk memulihkan username &amp; password Admin.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="admin-recovery-key" className="block font-medium text-[#485C50] mb-1">
                  Kode Pemulihan Admin
                </label>
                <input
                  id="admin-recovery-key"
                  type="password"
                  value={recoveryKey}
                  onChange={(e) => setRecoveryKey(e.target.value)}
                  placeholder="Contoh: TPQ-XXXX-XXXX-XXXX"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F8F5EB] border border-[#DDD5BF] text-sm font-mono text-[#14251B] focus:outline-none focus:border-brand focus:bg-white"
                  required
                />
              </div>

              <div>
                <label htmlFor="admin-new-username" className="block font-medium text-[#485C50] mb-1">
                  Username Admin Baru <span className="text-[#86938A] font-normal">(opsional)</span>
                </label>
                <input
                  id="admin-new-username"
                  type="text"
                  value={newAdminUsername}
                  onChange={(e) => setNewAdminUsername(e.target.value.replace(/\s+/g, '.').toLowerCase())}
                  placeholder="Biarkan kosong jika hanya ingin melihat/memakai username lama"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F8F5EB] border border-[#DDD5BF] text-sm font-mono text-[#14251B] focus:outline-none focus:border-brand focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="admin-new-password" className="block font-medium text-[#485C50] mb-1">
                    Password Admin Baru
                  </label>
                  <div className="relative">
                    <input
                      id="admin-new-password"
                      type={showRecoveryPass ? 'text' : 'password'}
                      value={newAdminPassword}
                      onChange={(e) => setNewAdminPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="w-full h-11 pl-3.5 pr-9 rounded-xl bg-[#F8F5EB] border border-[#DDD5BF] text-sm text-[#14251B] focus:outline-none focus:border-brand focus:bg-white"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowRecoveryPass((v) => !v)}
                      aria-label={showRecoveryPass ? 'Sembunyikan password' : 'Lihat password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#687B70] hover:text-brand"
                    >
                      {showRecoveryPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-confirm-password" className="block font-medium text-[#485C50] mb-1">
                    Ulangi Password Baru
                  </label>
                  <input
                    id="admin-confirm-password"
                    type={showRecoveryPass ? 'text' : 'password'}
                    value={confirmAdminPassword}
                    onChange={(e) => setConfirmAdminPassword(e.target.value)}
                    placeholder="Ketik ulang password"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F8F5EB] border border-[#DDD5BF] text-sm text-[#14251B] focus:outline-none focus:border-brand focus:bg-white"
                    required
                  />
                </div>
              </div>

              {recoveryError && (
                <p className="text-xs text-[#DC2626] font-medium leading-relaxed">{recoveryError}</p>
              )}

              <p className="text-[11px] text-[#687B70] leading-relaxed">
                Kode pemulihan diverifikasi di server menggunakan enkripsi satu arah. Jika belum
                memilikinya, atur secret <code className="font-mono">ADMIN_RECOVERY_KEY</code> di
                pengaturan hosting atau buat kode di menu <strong>Profil Saya</strong> Admin.
              </p>

              <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2 border-t border-[#F0EAD8]">
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="px-4 py-2.5 rounded-full border border-[#DDD5BF] text-[#485C50] font-medium cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={recoveryLoading}
                  className="px-5 py-2.5 rounded-full bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  {recoveryLoading ? 'Memproses...' : 'Pulihkan Akun Admin'}
                </button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
};
