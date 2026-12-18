import React from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Coins,
  Crown,
  Home,
  LogIn,
  LogOut,
  Shield,
  Swords,
  Trophy,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { logoutUser, resendVerificationEmail } from '../../services/authService';
import { formatRupees, getErrorMessage } from '../../utils/format';
import { DEFAULT_AVATAR_URL, resolveAssetUrl } from '../../assets/media';
import { ClutchZoneLogo } from '../common/Logo';
import { PermissionOnboardingModal } from '../common/PermissionOnboardingModal';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { DisclaimerFooter, VerificationBanner } from '../common/UIPrimitives';

interface NavItem {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const PLAYER_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/matches', label: 'My Matches', icon: Swords },
  { to: '/wallet', label: 'Wallet', icon: Coins },
  { to: '/profile', label: 'Profile', icon: User },
];

const MOBILE_BOTTOM_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/matches', label: 'Matches', icon: Swords },
  { to: '/wallet', label: 'Wallet', icon: Coins },
  { to: '/profile', label: 'Profile', icon: User },
];

const PUBLIC_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/tournaments', label: 'Tournaments', icon: Swords },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/auth', label: 'Sign In', icon: LogIn },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    firebaseUser,
    profile,
    wallet,
    isAdmin,
    isSuperAdmin,
    isVerified,
    unreadCount,
    pendingOwnerTopupsCount,
    pendingOwnerWithdrawalsCount,
    connectionError,
    retryingConnection,
    refreshSession,
  } = useAuth();
  const pendingOwnerCount = pendingOwnerTopupsCount + pendingOwnerWithdrawalsCount;
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    try {
      await logoutUser();
      showToast('Signed out of CLUTCHZONE.', 'info');
      navigate('/');
    } catch {
      showToast('Failed to sign out.', 'error');
    }
  };

  const pageTitle = (() => {
    const path = location.pathname;
    if (path === '/') return 'Tournaments';
    if (path.startsWith('/tournaments/')) return 'Tournament Details';
    if (path.startsWith('/tournaments')) return 'Tournaments';
    if (path.startsWith('/matches')) return 'My Matches';
    if (path.startsWith('/teams')) return 'Teams';
    if (path.startsWith('/wallet')) return 'Wallet';
    if (path.startsWith('/notifications')) return 'Notifications';
    if (path.startsWith('/support')) return 'Support Center';
    if (path.startsWith('/profile')) return 'Player Profile';
    if (path.startsWith('/settings')) return 'Settings';
    if (path.startsWith('/admin')) return 'Admin Control Center';
    if (path.startsWith('/super-admin')) return 'Super Admin Panel';
    if (path.startsWith('/auth')) return 'Account Access';
    return 'CLUTCHZONE';
  })();

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-[#F5F7FA] flex overflow-x-hidden">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[260px] lg:fixed lg:inset-y-0 bg-[#13151A] border-r border-white/8 z-30">
        <div className="px-5 py-5 border-b border-white/8">
          <NavLink to="/" className="block focus:outline-none">
            <ClutchZoneLogo size="md" showTagline />
          </NavLink>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary Sidebar">
          {(firebaseUser ? PLAYER_NAV : PUBLIC_NAV).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#1A1D24] text-[#A3FF12]'
                      : 'text-[#8E95A5] hover:text-[#F5F7FA] hover:bg-[#1A1D24]/60'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.to === '/notifications' && unreadCount > 0 && (
                  <span className="font-mono text-xs text-[#A3FF12] tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}

          {(isAdmin || isSuperAdmin) && (
            <div className="pt-4 mt-4 border-t border-white/8 space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-[#8E95A5]">
                Administration
              </p>
              {isAdmin && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#1A1D24] text-[#A3FF12]'
                        : 'text-[#8E95A5] hover:text-[#F5F7FA] hover:bg-[#1A1D24]/60'
                    }`
                  }
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>Admin Dashboard</span>
                </NavLink>
              )}
              {isSuperAdmin && (
                <NavLink
                  to="/super-admin"
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#1A1D24] text-[#A3FF12]'
                        : 'text-[#8E95A5] hover:text-[#F5F7FA] hover:bg-[#1A1D24]/60'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Crown className="w-4 h-4 shrink-0" />
                    <span>Super Admin</span>
                  </span>
                  {pendingOwnerCount > 0 && (
                    <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 tabular-nums">
                      {pendingOwnerCount}
                    </span>
                  )}
                </NavLink>
              )}
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-white/8">
          {firebaseUser && profile ? (
            <div className="flex items-center justify-between gap-2">
              <NavLink
                to="/profile"
                className="flex items-center gap-2.5 min-w-0 hover:opacity-90 transition-opacity"
              >
                <img
                  src={resolveAssetUrl(profile.avatarUrl, DEFAULT_AVATAR_URL)}
                  alt={profile.username}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-lg object-cover border border-white/10 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F5F7FA] truncate">
                    {profile.username}
                  </p>
                  <p className="text-xs text-[#8E95A5] truncate capitalize">
                    {isSuperAdmin ? 'Super Admin' : isAdmin ? 'Admin' : 'Player'}
                  </p>
                </div>
              </NavLink>
              <button
                type="button"
                onClick={handleLogout}
                title="Log out"
                aria-label="Log out"
                className="p-2 rounded-lg text-[#8E95A5] hover:text-white hover:bg-[#1A1D24] transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <NavLink
              to="/auth"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-semibold text-sm hover:bg-[#B8FF47] transition-colors whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              Sign In
            </NavLink>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-w-0">
        {/* Compact Top Bar (<= 56px on mobile to respect 15% sticky cap) */}
        <header className="sticky top-0 z-20 min-h-14 pt-[env(safe-area-inset-top)] bg-[#0B0C0E]/90 backdrop-blur-md border-b border-white/8 px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <NavLink to="/">
                <ClutchZoneLogo size="sm" />
              </NavLink>
            </div>
            <h1 className="hidden lg:block font-display text-xl font-bold tracking-wide text-[#F5F7FA] truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton variant="header" />
            {firebaseUser && (
              <NavLink
                to="/wallet"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#13151A] border border-white/10 text-xs font-mono font-bold text-[#F5F7FA] hover:border-[#A3FF12]/40 transition-colors tabular-nums"
              >
                <Coins className="w-3.5 h-3.5 text-[#A3FF12]" />
                {formatRupees(wallet?.availablePoints ?? 0)}
              </NavLink>
            )}
            {firebaseUser && (
              <NavLink
                to="/notifications"
                aria-label="Notifications"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#8E95A5] hover:text-white hover:bg-[#13151A] transition-colors relative"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 font-mono text-[10px] font-bold text-[#A3FF12]">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            )}
            {isSuperAdmin && (
              <NavLink
                to="/super-admin"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#A3FF12]/15 border border-[#A3FF12]/40 text-[#A3FF12] hover:bg-[#A3FF12]/25 transition-colors whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5" />
                Owner
                {pendingOwnerCount > 0 && (
                  <span className="ml-0.5 font-mono text-[10px] font-extrabold px-1.5 py-0.2 rounded-full bg-amber-400 text-[#0B0C0E] tabular-nums">
                    {pendingOwnerCount}
                  </span>
                )}
              </NavLink>
            )}
            {isAdmin && (
              <NavLink
                to="/admin"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1A1D24] border border-[#A3FF12]/30 text-[#F5F7FA] hover:bg-[#252932] transition-colors whitespace-nowrap"
              >
                <Shield className="w-3.5 h-3.5 text-[#A3FF12]" />
                Admin
              </NavLink>
            )}
            {!firebaseUser && (
              <NavLink
                to="/auth"
                className="px-3.5 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold hover:bg-[#B8FF47] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </NavLink>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:py-6 space-y-6">
          {firebaseUser && !profile && (connectionError || retryingConnection) && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <p className="text-amber-200">
                {retryingConnection
                  ? 'Reconnecting to game server...'
                  : connectionError}
              </p>
              {!retryingConnection && (
                <button
                  type="button"
                  onClick={() => void refreshSession()}
                  className="px-3.5 py-1.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold shrink-0 cursor-pointer self-start sm:self-auto"
                >
                  Retry Connection
                </button>
              )}
            </div>
          )}

          {firebaseUser && !isVerified && (
            <VerificationBanner
              onResend={async () => {
                try {
                  await resendVerificationEmail();
                  showToast('Verification email sent. Check your inbox.', 'success');
                } catch (err) {
                  showToast(
                    getErrorMessage(err, 'Failed to send verification email.'),
                    'error'
                  );
                }
              }}
              onRefresh={async () => {
                try {
                  await refreshSession();
                  showToast('Session refreshed.', 'info');
                } catch (err) {
                  showToast(
                    getErrorMessage(err, 'Failed to refresh verification status.'),
                    'error'
                  );
                }
              }}
            />
          )}

          {children}

          <DisclaimerFooter />
        </main>
      </div>

      {/* Mobile Floating Glass Bottom Navigation (4 tabs: Home, Matches, Wallet, Profile) */}
      <div className="lg:hidden fixed bottom-3 left-4 right-4 z-30 flex justify-center pointer-events-none">
        <nav
          className="pointer-events-auto w-full max-w-md h-[60px] px-2 rounded-2xl bg-[#13151A]/70 backdrop-blur-2xl border border-white/15 ring-1 ring-inset ring-white/8 shadow-[0_14px_40px_rgba(0,0,0,0.65)] grid grid-cols-4 items-center gap-1"
          aria-label="Mobile Bottom Navigation"
        >
          {(firebaseUser ? MOBILE_BOTTOM_NAV : PUBLIC_NAV).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center h-[46px] rounded-xl text-[11px] font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-white/10 text-[#A3FF12] shadow-inner'
                      : 'text-[#8E95A5] hover:text-[#F5F7FA]'
                  }`
                }
              >
                <Icon className="w-[18px] h-[18px] mb-0.5" />
                <span className="truncate max-w-full px-1 leading-none">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {firebaseUser && <PermissionOnboardingModal />}
    </div>
  );
};
