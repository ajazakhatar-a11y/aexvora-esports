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
  activeClass: string;
}

const BRAND_ACTIVE =
  'bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] text-white shadow-[0_8px_20px_-6px_rgba(79,70,229,0.58)]';

const MOBILE_ACTIVE =
  'bg-gradient-to-br from-[#2563EB] to-[#7C3AED] text-white shadow-[0_6px_16px_-4px_rgba(79,70,229,0.62)]';

const PLAYER_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home, activeClass: BRAND_ACTIVE },
  { to: '/matches', label: 'My Matches', icon: Swords, activeClass: BRAND_ACTIVE },
  { to: '/wallet', label: 'Wallet', icon: Coins, activeClass: BRAND_ACTIVE },
  { to: '/profile', label: 'Profile', icon: User, activeClass: BRAND_ACTIVE },
];

const MOBILE_BOTTOM_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home, activeClass: MOBILE_ACTIVE },
  { to: '/matches', label: 'Matches', icon: Swords, activeClass: MOBILE_ACTIVE },
  { to: '/wallet', label: 'Wallet', icon: Coins, activeClass: MOBILE_ACTIVE },
  { to: '/profile', label: 'Profile', icon: User, activeClass: MOBILE_ACTIVE },
];

const PUBLIC_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home, activeClass: BRAND_ACTIVE },
  { to: '/tournaments', label: 'Tournaments', icon: Swords, activeClass: BRAND_ACTIVE },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy, activeClass: BRAND_ACTIVE },
  { to: '/auth', label: 'Sign In', icon: LogIn, activeClass: BRAND_ACTIVE },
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
    if (path.startsWith('/contact')) return 'Contact Us';
    if (path.startsWith('/support')) return 'Support Center';
    if (path.startsWith('/terms')) return 'Terms & Conditions';
    if (path.startsWith('/privacy')) return 'Privacy Policy';
    if (path.startsWith('/profile')) return 'Player Profile';
    if (path.startsWith('/settings')) return 'Settings';
    if (path.startsWith('/admin')) return 'Admin Control Center';
    if (path.startsWith('/super-admin')) return 'Super Admin Panel';
    if (path.startsWith('/auth')) return 'Account Access';
    if (path.startsWith('/signup')) return 'Sign Up';
    return 'CLUTCHZONE';
  })();

  return (
    <div className="min-h-screen cz-rainbow-canvas text-[#102A43] flex overflow-x-hidden">
      {/* Desktop Sidebar (260px) — Unified Midnight Navy → Deep Indigo */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[260px] lg:fixed lg:inset-y-0 bg-gradient-to-b from-[#0F1D35] via-[#152548] to-[#1F1B4D] text-white z-30 shadow-[4px_0_32px_rgba(15,29,53,0.3)]">
        <div className="h-[3px] w-full cz-rainbow-bar shrink-0" />
        <div className="px-5 py-5 border-b border-white/10">
          <NavLink to="/" className="block focus:outline-none">
            <ClutchZoneLogo size="md" showTagline inverted />
          </NavLink>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5" aria-label="Primary Sidebar">
          {(firebaseUser ? PLAYER_NAV : PUBLIC_NAV).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                    isActive
                      ? item.activeClass
                      : 'text-slate-200/80 hover:text-white hover:bg-white/8'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.to === '/notifications' && unreadCount > 0 && (
                  <span className="font-mono text-xs text-[#7DD3FC] tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}

          {(isAdmin || isSuperAdmin) && (
            <div className="pt-4 mt-4 border-t border-white/10 space-y-1.5">
              <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-indigo-200/70">
                Administration
              </p>
              {isAdmin && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                      isActive
                        ? BRAND_ACTIVE
                        : 'text-slate-200/80 hover:text-white hover:bg-white/8'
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
                    `flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                      isActive
                        ? BRAND_ACTIVE
                        : 'text-slate-200/80 hover:text-white hover:bg-white/8'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Crown className="w-4 h-4 shrink-0 text-[#7DD3FC]" />
                    <span>Super Admin</span>
                  </span>
                  {pendingOwnerCount > 0 && (
                    <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-[#38BDF8] text-[#0F1D35] tabular-nums">
                      {pendingOwnerCount}
                    </span>
                  )}
                </NavLink>
              )}
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-white/10 bg-black/15">
          {firebaseUser && profile ? (
            <div className="flex items-center justify-between gap-2">
              <NavLink
                to="/profile"
                className="flex items-center gap-2.5 min-w-0 hover:opacity-90 transition-opacity"
              >
                <div className="p-[2px] rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#7C3AED] shrink-0">
                  <img
                    src={resolveAssetUrl(profile.avatarUrl, DEFAULT_AVATAR_URL)}
                    alt={profile.username}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-[10px] object-cover block"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {profile.username}
                  </p>
                  <p className="text-xs text-[#7DD3FC] truncate capitalize">
                    {isSuperAdmin ? 'Super Admin' : isAdmin ? 'Admin' : 'Player'}
                  </p>
                </div>
              </NavLink>
              <button
                type="button"
                onClick={handleLogout}
                title="Log out"
                aria-label="Log out"
                className="p-2 rounded-xl text-slate-300/80 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <NavLink
              to="/auth"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl cz-grad-brand text-white font-bold text-sm hover:opacity-95 transition-all shadow-md whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              Sign In
            </NavLink>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-w-0">
        {/* Compact Top Bar (exact icon layout preserved, unified Midnight Navy + Sapphire-Violet edge) */}
        <header className="sticky top-0 z-20 bg-gradient-to-r from-[#0F1D35]/96 via-[#172B52]/96 to-[#241D54]/96 backdrop-blur-xl shadow-[0_6px_24px_rgba(15,29,53,0.22)]">
          <div className="min-h-14 pt-[env(safe-area-inset-top)] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 min-w-0 shrink">
              <div className="lg:hidden min-w-0">
                <NavLink to="/" className="block truncate">
                  <ClutchZoneLogo size="sm" inverted />
                </NavLink>
              </div>
              <h1 className="hidden lg:block font-display text-xl font-bold tracking-wide text-white truncate">
                {pageTitle}
              </h1>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              <div className="hidden sm:block">
                <PWAInstallButton variant="header" />
              </div>
              {firebaseUser && (
                <NavLink
                  to="/wallet"
                  aria-label={`Wallet balance ${formatRupees(wallet?.availablePoints ?? 0)}`}
                  className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-white/10 border border-[#38BDF8]/35 text-xs font-mono font-bold text-white hover:bg-white/16 hover:border-[#38BDF8]/60 transition-colors tabular-nums shrink-0"
                >
                  <Coins className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" />
                  <span className="max-w-[72px] sm:max-w-none truncate">
                    {formatRupees(wallet?.availablePoints ?? 0)}
                  </span>
                </NavLink>
              )}
              {firebaseUser && (
                <NavLink
                  to="/notifications"
                  aria-label="Notifications"
                  className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 transition-colors relative shrink-0"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 font-mono text-[10px] font-bold text-[#7DD3FC]">
                      {unreadCount}
                    </span>
                  )}
                </NavLink>
              )}
              {isSuperAdmin && (
                <NavLink
                  to="/super-admin"
                  aria-label="Owner Super Admin Panel"
                  className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 min-h-[36px] min-w-[36px] rounded-xl text-xs font-bold bg-white/14 border border-white/25 text-white hover:bg-white/22 transition-all whitespace-nowrap relative shrink-0"
                >
                  <Crown className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" />
                  <span className="hidden sm:inline">Owner</span>
                  {pendingOwnerCount > 0 && (
                    <span className="sm:ml-0.5 font-mono text-[10px] font-extrabold px-1.5 rounded-full bg-[#38BDF8] text-[#0F1D35] tabular-nums">
                      {pendingOwnerCount}
                    </span>
                  )}
                </NavLink>
              )}
              {isAdmin && (
                <NavLink
                  to="/admin"
                  aria-label="Admin Dashboard"
                  className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 min-h-[36px] min-w-[36px] rounded-xl text-xs font-bold cz-grad-brand text-white hover:opacity-95 transition-all whitespace-nowrap shrink-0 shadow-md"
                >
                  <Shield className="w-3.5 h-3.5 text-white shrink-0" />
                  <span className="hidden sm:inline">Admin</span>
                </NavLink>
              )}
              {!firebaseUser && (
                <NavLink
                  to="/auth"
                  className="px-3.5 py-2 rounded-xl cz-grad-brand text-white text-xs font-bold hover:opacity-95 transition-all whitespace-nowrap shrink-0 shadow-md"
                >
                  Sign In
                </NavLink>
              )}
            </div>
          </div>
          <div className="h-[2.5px] w-full cz-rainbow-bar" />
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:py-6 space-y-6">
          {firebaseUser && !profile && (connectionError || retryingConnection) && (
            <div className="bg-amber-50/95 border border-amber-300 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-sm">
              <p className="text-amber-900 font-medium">
                {retryingConnection
                  ? 'Reconnecting to game server...'
                  : connectionError}
              </p>
              {!retryingConnection && (
                <button
                  type="button"
                  onClick={() => void refreshSession()}
                  className="px-3.5 py-1.5 rounded-xl cz-grad-brand text-white font-bold shrink-0 cursor-pointer self-start sm:self-auto"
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

      {/* Mobile Floating Glass Bottom Navigation (unified Midnight Navy + Sapphire-Violet active pill) */}
      <div className="lg:hidden fixed bottom-3 left-4 right-4 z-30 flex justify-center pointer-events-none">
        <div className="pointer-events-auto w-full max-w-md p-[1px] rounded-2xl bg-gradient-to-r from-[#38BDF8]/60 via-[#4F46E5]/60 to-[#7C3AED]/60 shadow-[0_14px_34px_rgba(15,29,53,0.34)]">
          <nav
            className="w-full h-[62px] px-2 rounded-[15px] bg-[#0F1D35]/95 backdrop-blur-2xl grid grid-cols-4 items-center gap-1"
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
                    `flex flex-col items-center justify-center h-[48px] rounded-xl text-[11px] font-bold transition-all duration-200 ${
                      isActive
                        ? item.activeClass
                        : 'text-slate-300/75 hover:text-white'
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
      </div>

      {firebaseUser && <PermissionOnboardingModal />}
    </div>
  );
};
