import React, { useState } from 'react';
import { ArrowRight, BookOpen, Eye, EyeOff, Lock, ShieldCheck, User, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  GoldCornerOrnament,
  GoldWaveFooter,
  HangingLanterns,
  MosqueSilhouette,
} from '../shared/IslamicDecor';
import { BrandLogo } from '../shared/UiPrimitives';

export const LoginScreen: React.FC = () => {
  const { db, login, switchDemoUser, isOnline, serverReachable } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');

  const s = db?.settings ?? {
    namaTpq: 'AMANAH TPQ',
    nomorStatistik: 'NSPQ TPQ',
    tagline: "Bersama Membangun Generasi Qur'ani",
    alamat: 'Indonesia',
    kota: '',
    logoDataUrl: '',
  };
  const users = Array.isArray(db?.users) ? db.users : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = login(username, password);
    if (!res.ok && res.error) {
      setError(res.error);
    }
  };

  const demoAccounts = [
    {
      id: 'usr_admin',
      label: 'Admin / Pengelola',
      sub: 'admin · password default: admin123',
      bg: 'bg-[#E7F4EC]',
      color: 'text-[#0A5828]',
      icon: ShieldCheck,
    },
    {
      id: 'usr_ust_1',
      label: 'Ustadz Ahmad Fauzi',
      sub: 'ustadz.ahmad · Absensi QR, Setoran & Raport',
      bg: 'bg-[#E6F0FC]',
      color: 'text-[#2563EB]',
      icon: BookOpen,
    },
    {
      id: 'usr_ust_2',
      label: 'Ustadzah Fatimah',
      sub: 'ustadzah.fatimah · Kelas Iqra’ & Sesi Badal',
      bg: 'bg-[#EFEAFB]',
      color: 'text-[#7C3AED]',
      icon: BookOpen,
    },
    {
      id: 'usr_wali_1',
      label: 'Wali Murid — Bapak Hendra',
      sub: 'wali.hendra · Pantau 2 anak (Rayyan & Aisyah)',
      bg: 'bg-[#FDF4DC]',
      color: 'text-[#B5891B]',
      icon: Users,
    },
  ];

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
                    placeholder="Username (mis: admin / wali.hendra)"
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
                    placeholder="Password (admin: admin123 / demo: 123)"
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
            </div>

            {/* Akses Cepat Demo */}
            <div className="mt-6">
              <p className="text-xs font-semibold text-[#485C50] text-center mb-3">
                Akses Cepat Demo (Ganti Peran)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {demoAccounts.map((acc) => {
                  const account = users.find((u) => u.id === acc.id);
                  if (!account || account.aktif === false) return null;
                  const Icon = acc.icon;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => switchDemoUser(acc.id)}
                      className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-white border border-[#E6DFCD] hover:border-brand hover:bg-[#FCF9F0] text-left min-h-[54px] islamic-card-shadow cursor-pointer"
                    >
                      <div className={`w-9 h-9 rounded-xl ${acc.bg} ${acc.color} flex items-center justify-center shrink-0`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#14251B] truncate">{acc.label}</p>
                        <p className="text-[10.5px] text-[#687B70] truncate">{acc.sub}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#687B70] text-center mt-3">
                Akun default admin: <span className="font-mono font-semibold text-brand">admin / admin123</span>
                {' · '}Demo lainnya: <span className="font-mono font-semibold text-brand">123</span>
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
    </div>
  );
};
