import React, { useState } from 'react';
import {
  Banknote,
  ClipboardCheck,
  FileBarChart2,
  Home,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  Sparkles,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AiNarrativeStudio } from '../shared/AiNarrativeStudio';
import { AnnouncementsView } from '../shared/AnnouncementsView';
import { ProfileView } from '../shared/ProfileView';
import { MosqueSilhouette } from '../shared/IslamicDecor';
import { BrandLogo, SyncDrawer, SyncStatusButton } from '../shared/UiPrimitives';
import { AdminOverview } from './AdminOverview';
import { AdminMasterData } from './AdminMasterData';
import { AdminFinance } from './AdminFinance';
import { AdminTeacherAttendance } from './AdminTeacherAttendance';
import { AdminPayroll, AdminReports, AdminSettings } from './AdminPayrollReportsSettings';
import { LoginScreen } from '../auth/LoginScreen';

const NAV_ITEMS = [
  { id: 'overview', label: 'Beranda', icon: LayoutDashboard },
  { id: 'data', label: 'Data & Import Excel', icon: Users },
  { id: 'absensi_guru', label: 'Absensi Guru', icon: ClipboardCheck },
  { id: 'keuangan', label: 'Keuangan & SPP', icon: Wallet },
  { id: 'payroll', label: 'Gaji Pengajar', icon: Banknote },
  { id: 'laporan', label: 'Laporan & Ekspor', icon: FileBarChart2 },
  { id: 'narasi_ai', label: 'Narasi AI', icon: Sparkles },
  { id: 'pengumuman', label: 'Pengumuman', icon: Megaphone },
  { id: 'pengaturan', label: 'Pengaturan Lembaga', icon: Settings },
  { id: 'profil', label: 'Profil Saya', icon: User },
] as const;

const MOBILE_TABS = [
  { id: 'overview', label: 'Beranda', icon: Home },
  { id: 'data', label: 'Santri', icon: Users },
  { id: 'keuangan', label: 'Keuangan', icon: Wallet },
  { id: 'pengaturan', label: 'Atur', icon: Settings },
  { id: 'profil', label: 'Profil', icon: User },
] as const;

export const AdminShell: React.FC = () => {
  const { db, currentUser, logout } = useApp();
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);

  const validTabs = React.useMemo(() => new Set<string>(NAV_ITEMS.map((n) => n.id)), []);
  const resolvedTab = validTabs.has(activeTab) ? activeTab : 'overview';

  React.useEffect(() => {
    if (!validTabs.has(activeTab)) {
      setActiveTab('overview');
    }
  }, [activeTab, validTabs]);

  if (!db || !currentUser) return <LoginScreen />;

  const activeLabel = NAV_ITEMS.find((n) => n.id === resolvedTab)?.label || 'Beranda';
  const pendingTeacherCount = (db.absensiUstadz || []).filter(
    (a) => a.statusVerifikasi === 'menunggu'
  ).length;

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#FFFEFA]">
      <div className="relative overflow-hidden px-5 py-5 islamic-hero-gradient text-white">
        <MosqueSilhouette color="#FFFFFF" className="absolute right-0 bottom-0 w-36 h-12 opacity-15 pointer-events-none" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white border-2 border-[#D4A72C] p-0.5 flex items-center justify-center shrink-0">
            <BrandLogo
              src={db.settings.logoDataUrl}
              alt={db.settings.namaTpq}
              size="sm"
              className="border-0 rounded-full bg-transparent"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold truncate leading-tight">{db.settings.namaTpq}</p>
            <p className="text-[11px] text-[#FDE68A] truncate">Panel Admin</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-left min-h-[44px] cursor-pointer ${
                active
                  ? 'bg-brand text-white shadow-sm'
                  : 'text-[#485C50] hover:bg-[#F3EFE2] hover:text-[#14251B]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1">{item.label}</span>
              {item.id === 'absensi_guru' && pendingTeacherCount > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    active ? 'bg-white text-brand' : 'bg-[#FEF3C7] text-[#92400E]'
                  }`}
                >
                  {pendingTeacherCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E6DFCD] bg-[#FBF8EF]">
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-full text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] hover:bg-[#FEE2E2] cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Keluar
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F5EB] no-print">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-[264px] shrink-0 border-r border-[#E6DFCD] sticky top-0 h-screen flex-col shadow-sm">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-[#0A1F12]/50 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[276px] max-w-[85vw] h-full shadow-2xl flex flex-col relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3 right-3 z-20 p-2 rounded-full bg-white/20 text-white hover:bg-white/30"
              aria-label="Tutup menu"
            >
              <X className="w-4 h-4" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-brand lg:bg-[#FBF8EF]/95 lg:backdrop-blur-md border-b border-transparent lg:border-[#E6DFCD] text-white lg:text-[#14251B] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shadow-sm lg:shadow-none">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden p-2 -ml-2 rounded-xl text-white hover:bg-white/15 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="text-sm font-bold truncate">
              <span className="hidden lg:inline text-[#687B70] font-normal">Admin / </span>
              {activeLabel}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <SyncStatusButton onClick={() => setSyncOpen(true)} />
            <div className="hidden sm:block text-right">
              <p className="text-xs font-bold leading-tight">{currentUser.nama}</p>
              <p className="text-[11px] opacity-75">Administrator</p>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 pb-24 lg:pb-8 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
          {resolvedTab === 'overview' && (
            <AdminOverview onNavigate={setActiveTab} onOpenSync={() => setSyncOpen(true)} />
          )}
          {resolvedTab === 'data' && <AdminMasterData />}
          {resolvedTab === 'absensi_guru' && <AdminTeacherAttendance />}
          {resolvedTab === 'keuangan' && <AdminFinance />}
          {resolvedTab === 'payroll' && <AdminPayroll />}
          {resolvedTab === 'laporan' && <AdminReports />}
          {resolvedTab === 'narasi_ai' && <AiNarrativeStudio mode="admin" />}
          {resolvedTab === 'pengumuman' && <AnnouncementsView canManage />}
          {resolvedTab === 'pengaturan' && <AdminSettings />}
          {resolvedTab === 'profil' && <ProfileView />}
        </main>
      </div>

      {/* Mobile Bottom Nav Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-[#FFFEFA] border-t border-[#E6DFCD] grid grid-cols-5 h-16 shadow-[0_-2px_10px_rgba(10,88,40,0.06)]">
        {MOBILE_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
                active ? 'text-brand font-bold' : 'text-[#687B70]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] tracking-tight">{t.label}</span>
            </button>
          );
        })}
      </nav>

      <SyncDrawer open={syncOpen} onClose={() => setSyncOpen(false)} />
    </div>
  );
};
