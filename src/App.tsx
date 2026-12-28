/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { LoginScreen } from './components/auth/LoginScreen';
import { AdminShell } from './components/admin/AdminShell';
import { UstadzShell } from './components/ustadz/UstadzShell';
import { WaliShell } from './components/wali/WaliShell';
import { PrintPortal } from './components/shared/PrintDocuments';
import { PublicReportShareView } from './components/shared/PublicReportShareView';
import { ToastStack } from './components/shared/UiPrimitives';

const MAX_LOADING_MS = 2000;

const AppRouter: React.FC = () => {
  const { ready, db, currentUser, publicReport } = useApp();
  const [loadingTimedOut, setLoadingTimedOut] = React.useState(false);

  React.useEffect(() => {
    if (ready) return;
    const timer = window.setTimeout(() => {
      setLoadingTimedOut(true);
    }, MAX_LOADING_MS);
    return () => window.clearTimeout(timer);
  }, [ready]);

  const isLoading = !ready && !loadingTimedOut;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-[#6C7D76]">Memuat database offline TPQ...</p>
        </div>
      </div>
    );
  }

  if (publicReport?.active && db) {
    return (
      <>
        <PublicReportShareView />
        <ToastStack />
      </>
    );
  }

  const normalizedRole = String(currentUser?.role ?? '').trim().toLowerCase();

  let activeScreen: React.ReactNode;
  if (!currentUser || !db) {
    activeScreen = <LoginScreen />;
  } else if (normalizedRole === 'admin') {
    activeScreen = <AdminShell />;
  } else if (normalizedRole === 'ustadz') {
    activeScreen = <UstadzShell />;
  } else if (normalizedRole === 'wali') {
    activeScreen = <WaliShell />;
  } else {
    activeScreen = <LoginScreen />;
  }

  return (
    <>
      {activeScreen}
      <PrintPortal />
      <ToastStack />
    </>
  );
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Kesalahan tampilan tidak terduga.' };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F5EB] p-6">
          <div className="max-w-md w-full bg-white border border-[#E6DFCD] rounded-3xl p-6 text-center space-y-3 islamic-card-shadow">
            <h1 className="text-lg font-bold text-[#14251B]">Tampilan Mengalami Kendala</h1>
            <p className="text-xs text-[#687B70] leading-relaxed">
              Ada data yang tidak lengkap saat membuka menu ini. Klik tombol di bawah untuk
              memuat ulang tampilan dengan aman.
            </p>
            <p className="text-[11px] font-mono text-[#DC2626] bg-[#FEE2E2]/60 rounded-xl px-3 py-2 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-5 py-2.5 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </AppErrorBoundary>
  );
}
