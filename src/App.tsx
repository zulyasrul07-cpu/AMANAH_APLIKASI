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

const AppRouter: React.FC = () => {
  const { ready, currentUser, publicReport } = useApp();

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-[#6C7D76]">Memuat database offline TPQ...</p>
        </div>
      </div>
    );
  }

  if (publicReport?.active) {
    return (
      <>
        <PublicReportShareView />
        <ToastStack />
      </>
    );
  }

  return (
    <>
      {!currentUser ? (
        <LoginScreen />
      ) : currentUser.role === 'admin' ? (
        <AdminShell />
      ) : currentUser.role === 'ustadz' ? (
        <UstadzShell />
      ) : (
        <WaliShell />
      )}
      <PrintPortal />
      <ToastStack />
    </>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}
