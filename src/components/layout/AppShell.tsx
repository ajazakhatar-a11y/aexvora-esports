import React from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Coins,
  Crown,
  HelpCircle,
  Home,
  LogIn,
  LogOut,
  Shield,
  Swords,
  Trophy,
  User,
  Users,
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

const PLAYER_EXPLORE_NAV: NavItem[] = [
  { to: '/teams', label: 'Teams', icon: Users },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/support', label: 'Support', icon: HelpCircle },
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
    if (path.startsWith('/withdrawals')) return 'Withdrawals';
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
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex overflow-x-hidden">
      {/* Desktop Sidebar (248px) — Clean White Surface */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="px-5 h-16 flex items-center border-b border-slate-200">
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
                  `group relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm tracking-[-0.01em] transition-all duration-200 whitespace-nowrap active:scale-[0.98] ${
                    isActive
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold shadow-[inset_0_0_0_1px_rgba(37,99,235,0.12)]'
                      : 'text-slate-600 font-medium hover:text-slate-900 hover:bg-slate-100/80'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-[#2563EB]"
                      />
                    )}
                    <span className="flex items-center gap-3">
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 transition-transform duration-200 ${
                          isActive ? 'text-[#2563EB] scale-105' : 'text-slate-400 group-hover:text-slate-700'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.to === '/notifications' && unreadCount > 0 && (
                      <span className="font-mono text-xs text-[#2563EB] font-semibold tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}

          {firebaseUser && (
            <div className="pt-4 mt-4 border-t border-slate-200 space-y-1">
              <p className="px-3.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Explore
              </p>
              {PLAYER_EXPLORE_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm tracking-[-0.01em] transition-all duration-200 whitespace-nowrap active:scale-[0.98] ${
                        isActive
                          ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold shadow-[inset_0_0_0_1px_rgba(37,99,235,0.12)]'
                          : 'text-slate-600 font-medium hover:text-slate-900 hover:bg-slate-100/80'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-[#2563EB]"
                          />
                        )}
                        <Icon
                          className={`w-[18px] h-[18px] shrink-0 transition-transform duration-200 ${
                            isActive ? 'text-[#2563EB] scale-105' : 'text-slate-400 group-hover:text-slate-700'
                          }`}
                        />
                        <span>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          )}

          {(isAdmin || isSuperAdmin) && (
            <div className="pt-4 mt-4 border-t border-slate-200 space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Administration
              </p>
              {isAdmin && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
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
                        ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Crown className="w-4 h-4 shrink-0" />
                    <span>Super Admin</span>
                  </span>
                  {pendingOwnerCount > 0 && (
                    <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-[#2563EB] text-white tabular-nums">
                      {pendingOwnerCount}
                    </span>
                  )}
                </NavLink>
              )}
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-200">
          {firebaseUser && profile ? (
            <div className="flex items-center justify-between gap-2">
              <NavLink
                to="/profile"
                className="flex items-center gap-2.5 min-w-0 hover:opacity-80 transition-opacity"
              >
                <img
                  src={resolveAssetUrl(profile.avatarUrl, DEFAULT_AVATAR_URL)}
                  alt={profile.username}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {profile.username}
                  </p>
                  <p className="text-xs text-slate-500 truncate capitalize">
                    {isSuperAdmin ? 'Super Admin' : isAdmin ? 'Admin' : 'Player'}
                  </p>
                </div>
              </NavLink>
              <button
                type="button"
                onClick={handleLogout}
                title="Log out"
                aria-label="Log out"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <NavLink
              to="/auth"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm transition-colors whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              Sign In
            </NavLink>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        {/* Frosted Smooth Sticky Top Bar */}
        <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-slate-200/80 shadow-[0_1px_12px_-4px_rgba(15,23,42,0.06)]">
          <div className="h-[60px] px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              <div className="lg:hidden">
                <NavLink to="/" className="block focus:outline-none">
                  <ClutchZoneLogo size="sm" />
                </NavLink>
              </div>
              <h1 className="hidden lg:block font-display text-[19px] font-bold tracking-[-0.025em] text-slate-900 truncate">
                {pageTitle}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:block">
                <PWAInstallButton variant="header" />
              </div>
              {firebaseUser && (
                <NavLink
                  to="/wallet"
                  aria-label={`Wallet balance ${formatRupees(wallet?.availablePoints ?? 0)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg bg-slate-100 hover:bg-slate-200/80 border border-slate-200/80 text-xs font-mono font-semibold text-slate-900 transition-colors tabular-nums shrink-0"
                >
                  <Coins className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                  <span>{formatRupees(wallet?.availablePoints ?? 0)}</span>
                </NavLink>
              )}
              {firebaseUser && (
                <NavLink
                  to="/notifications"
                  aria-label="Notifications"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors relative shrink-0"
                >
                  <Bell className="w-[18px] h-[18px]" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#2563EB] text-white font-mono text-[10px] font-bold flex items-center justify-center leading-none tabular-nums">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </NavLink>
              )}
              {isSuperAdmin && (
                <NavLink
                  to="/super-admin"
                  aria-label="Owner Super Admin Panel"
                  className="hidden lg:inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Crown className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                  <span>Owner</span>
                  {pendingOwnerCount > 0 && (
                    <span className="font-mono text-[10px] font-bold px-1.5 rounded bg-[#2563EB] text-white tabular-nums">
                      {pendingOwnerCount}
                    </span>
                  )}
                </NavLink>
              )}
              {isAdmin && (
                <NavLink
                  to="/admin"
                  aria-label="Admin Dashboard"
                  className="hidden lg:inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span>Admin</span>
                </NavLink>
              )}
              {!firebaseUser && (
                <NavLink
                  to="/auth"
                  className="px-4 py-2 min-h-[40px] inline-flex items-center rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </NavLink>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:py-6 space-y-5">
          {firebaseUser && !profile && (connectionError || retryingConnection) && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <p className="text-amber-900 font-medium">
                {retryingConnection
                  ? 'Reconnecting to game server...'
                  : connectionError}
              </p>
              {!retryingConnection && (
                <button
                  type="button"
                  onClick={() => void refreshSession()}
                  className="px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold shrink-0 cursor-pointer self-start sm:self-auto"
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

      {/* Smooth Frosted Mobile Bottom Navigation Bar with Gliding Active Indicator */}
      {(() => {
        const items = firebaseUser ? MOBILE_BOTTOM_NAV : PUBLIC_NAV;
        const activeIdx = items.findIndex((item) =>
          item.to === '/'
            ? location.pathname === '/'
            : location.pathname.startsWith(item.to)
        );
        return (
          <nav
            className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/90 backdrop-blur-lg border-t border-slate-200/80 shadow-[0_-6px_24px_-10px_rgba(15,23,42,0.1)] pb-[env(safe-area-inset-bottom)]"
            aria-label="Mobile Bottom Navigation"
          >
            <div className="relative grid grid-cols-4 h-[64px]">
              {activeIdx >= 0 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 h-[3px] flex justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${100 / items.length}%`,
                    transform: `translateX(${activeIdx * 100}%)`,
                  }}
                >
                  <span className="w-10 h-full rounded-b-full bg-[#2563EB] shadow-[0_2px_8px_rgba(37,99,235,0.45)]" />
                </span>
              )}

              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      `flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] tracking-[-0.01em] transition-all duration-200 active:scale-95 ${
                        isActive
                          ? 'text-[#2563EB] font-semibold'
                          : 'text-slate-500 font-medium hover:text-slate-900'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={`flex items-center justify-center w-9 h-7 rounded-full transition-all duration-200 ${
                            isActive ? 'bg-[#EFF6FF] scale-105' : 'bg-transparent'
                          }`}
                        >
                          <Icon className="w-[19px] h-[19px]" />
                        </span>
                        <span className="truncate max-w-full px-1 leading-none">
                          {item.label}
                        </span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </nav>
        );
      })()}

      {firebaseUser && <PermissionOnboardingModal />}
    </div>
  );
};
