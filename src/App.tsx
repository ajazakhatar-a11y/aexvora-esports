import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ClutchZoneLogo } from './components/common/Logo';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { SeoHead } from './components/common/SeoHead';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AuthPage } from './pages/AuthPage';
import { HomeDashboard } from './pages/HomeDashboard';
import { LandingPage } from './pages/LandingPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { TournamentDetailsPage } from './pages/TournamentDetailsPage';
import { TournamentsPage } from './pages/TournamentsPage';
import { isNativeAndroidApp } from './utils/platform';

const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const MyMatchesPage = lazy(() =>
  import('./pages/MyMatchesPage').then((m) => ({ default: m.MyMatchesPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const SuperAdminPage = lazy(() =>
  import('./pages/SuperAdminPage').then((m) => ({ default: m.SuperAdminPage }))
);
const SupportPage = lazy(() =>
  import('./pages/SupportPage').then((m) => ({ default: m.SupportPage }))
);
const TeamsPage = lazy(() =>
  import('./pages/TeamsPage').then((m) => ({ default: m.TeamsPage }))
);
const ContactUsPage = lazy(() =>
  import('./pages/ContactUsPage').then((m) => ({ default: m.ContactUsPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPage }))
);
const SignUpPage = lazy(() =>
  import('./pages/SignUpPage').then((m) => ({ default: m.SignUpPage }))
);
const TermsPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.TermsPage }))
);
const WalletPage = lazy(() =>
  import('./pages/WalletPage').then((m) => ({ default: m.WalletPage }))
);
const WithdrawalsPage = lazy(() =>
  import('./pages/WithdrawalsPage').then((m) => ({ default: m.WithdrawalsPage }))
);

const PageLoader: React.FC = () => (
  <div className="min-h-[40vh] flex items-center justify-center">
    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#2563EB] animate-spin" />
  </div>
);

const AppRoutes: React.FC = () => {
  const { authReady, firebaseUser } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0F172A] flex flex-col items-center justify-center gap-4 px-4">
        <ClutchZoneLogo size="lg" showTagline inverted />
        <div className="w-7 h-7 rounded-full border-2 border-white/20 border-t-[#60A5FA] animate-spin" />
      </div>
    );
  }

  const isApk = isNativeAndroidApp();

  if (!firebaseUser) {
    return (
      <Routes>
        <Route
          path="/"
          element={
            isApk ? (
              <div className="min-h-screen cz-auth-canvas text-white flex flex-col px-4 py-8 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
                <div className="my-auto w-full">
                  <AuthPage />
                </div>
              </div>
            ) : (
              <LandingPage />
            )
          }
        />
        <Route
          path="/auth"
          element={
            <div className="min-h-screen cz-auth-canvas text-white flex flex-col px-4 py-8 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
              <div className="my-auto w-full">
                <AuthPage />
              </div>
            </div>
          }
        />
        <Route
          path="/signup"
          element={
            <div className="min-h-screen cz-auth-canvas text-white flex flex-col px-4 py-8 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
              <div className="my-auto w-full">
                <Suspense fallback={<PageLoader />}>
                  <SignUpPage />
                </Suspense>
              </div>
            </div>
          }
        />
        <Route
          path="/contact"
          element={
            <AppShell>
              <Suspense fallback={<PageLoader />}>
                <ContactUsPage />
              </Suspense>
            </AppShell>
          }
        />
        <Route
          path="/terms"
          element={
            <AppShell>
              <Suspense fallback={<PageLoader />}>
                <TermsPage />
              </Suspense>
            </AppShell>
          }
        />
        <Route
          path="/privacy"
          element={
            <AppShell>
              <Suspense fallback={<PageLoader />}>
                <PrivacyPage />
              </Suspense>
            </AppShell>
          }
        />
        <Route
          path="/tournaments"
          element={
            <AppShell>
              <TournamentsPage />
            </AppShell>
          }
        />
        <Route
          path="/tournaments/:tournamentId"
          element={
            <AppShell>
              <TournamentDetailsPage />
            </AppShell>
          }
        />
        <Route
          path="/leaderboard"
          element={
            <AppShell>
              <LeaderboardPage />
            </AppShell>
          }
        />
        <Route path="/matches" element={<Navigate to="/auth" replace />} />
        <Route path="/teams" element={<Navigate to="/auth" replace />} />
        <Route path="/wallet" element={<Navigate to="/auth" replace />} />
        <Route path="/withdrawals" element={<Navigate to="/auth" replace />} />
        <Route path="/notifications" element={<Navigate to="/auth" replace />} />
        <Route path="/support" element={<Navigate to="/auth" replace />} />
        <Route path="/profile" element={<Navigate to="/auth" replace />} />
        <Route path="/settings" element={<Navigate to="/auth" replace />} />
        <Route path="/admin" element={<Navigate to="/auth" replace />} />
        <Route path="/super-admin" element={<Navigate to="/auth" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  return (
    <AppShell>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<HomeDashboard />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/contact" element={<ContactUsPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/tournaments" element={<TournamentsPage />} />
          <Route path="/tournaments/:tournamentId" element={<TournamentDetailsPage />} />
          <Route path="/matches" element={<MyMatchesPage />} />
          <Route path="/teams" element={<TeamsPage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/wallet" element={<WalletPage />} />
          <Route path="/withdrawals" element={<WithdrawalsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/super-admin" element={<SuperAdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <SeoHead />
            <AppRoutes />
            <OfflineIndicator />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
