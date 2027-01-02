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
    <div className="cz-app-dark relative min-h-screen text-slate-100 flex overflow-x-hidden">
      {/* Ambient Dark Blue / Dark Sky Blue / Dark Red Glowing Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <div className="absolute -top-40 -left-32 w-[520px] h-[520px] rounded-full cz-ambient-glow-blue blur-3xl opacity-80" />
        <div className="absolute top-[18%] -right-40 w-[480px] h-[480px] rounded-full cz-ambient-glow-sky blur-3xl opacity-70" />
        <div className="absolute -bottom-44 left-[26%] w-[560px] h-[560px] rounded-full cz-ambient-glow-red blur-3xl opacity-75" />
      </div>

      {/* Desktop Sidebar (248px) — Deep Midnight Blue with Sky Blue Glow Trim */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:fixed lg:inset-y-0 bg-[#070E1F]/95 backdrop-blur-xl border-r border-[#38BDF8]/16 shadow-[8px_0_32px_-16px_rgba(2,6,23,0.9)] z-30">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line"
        />
        <div className="px-5 h-16 flex items-center border-b border-[#38BDF8]/14">
          <NavLink to="/" className="block focus:outline-none">
            <ClutchZoneLogo size="md" showTagline inverted />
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
                      ? 'bg-gradient-to-r from-[#1D4ED8]/28 via-[#0284C7]/20 to-transparent text-white font-semibold border border-[#38BDF8]/35 shadow-[0_0_20px_-8px_rgba(56,189,248,0.55)]'
                      : 'text-slate-400 font-medium border border-transparent hover:text-[#E0F2FE] hover:bg-[#0E1B36]/80 hover:border-[#38BDF8]/15'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-gradient-to-b from-[#38BDF8] via-[#1D4ED8] to-[#B91C1C] shadow-[0_0_10px_rgba(56,189,248,0.85)]"
                      />
                    )}
                    <span className="flex items-center gap-3">
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 transition-transform duration-200 ${
                          isActive
                            ? 'text-[#38BDF8] scale-105'
                            : 'text-slate-400 group-hover:text-[#7DD3FC]'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.to === '/notifications' && unreadCount > 0 && (
                      <span className="font-mono text-xs text-[#F87171] font-semibold tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}

          {firebaseUser && (
            <div className="pt-4 mt-4 border-t border-[#38BDF8]/14 space-y-1">
              <p className="px-3.5 pb-1 text-[11px] font-semibold tracking-wider text-[#7DD3FC]/65">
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
                          ? 'bg-gradient-to-r from-[#1D4ED8]/28 via-[#0284C7]/20 to-transparent text-white font-semibold border border-[#38BDF8]/35 shadow-[0_0_20px_-8px_rgba(56,189,248,0.55)]'
                          : 'text-slate-400 font-medium border border-transparent hover:text-[#E0F2FE] hover:bg-[#0E1B36]/80 hover:border-[#38BDF8]/15'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-gradient-to-b from-[#38BDF8] via-[#1D4ED8] to-[#B91C1C] shadow-[0_0_10px_rgba(56,189,248,0.85)]"
                          />
                        )}
                        <Icon
                          className={`w-[18px] h-[18px] shrink-0 transition-transform duration-200 ${
                            isActive
                              ? 'text-[#38BDF8] scale-105'
                              : 'text-slate-400 group-hover:text-[#7DD3FC]'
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
            <div className="pt-4 mt-4 border-t border-[#991B1B]/35 space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-[#F87171]/80">
                Administration
              </p>
              {isAdmin && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${
                      isActive
                        ? 'bg-gradient-to-r from-[#7F1D1D]/45 to-[#1D4ED8]/20 text-white font-semibold border border-[#DC2626]/45 shadow-[0_0_18px_-8px_rgba(220,38,38,0.55)]'
                        : 'text-slate-300 border border-transparent hover:text-white hover:bg-[#1E0C14]/80'
                    }`
                  }
                >
                  <Shield className="w-4 h-4 shrink-0 text-[#F87171]" />
                  <span>Admin Dashboard</span>
                </NavLink>
              )}
              {isSuperAdmin && (
                <NavLink
                  to="/super-admin"
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${
                      isActive
                        ? 'bg-gradient-to-r from-[#7F1D1D]/45 to-[#0369A1]/25 text-white font-semibold border border-[#38BDF8]/40 shadow-[0_0_18px_-8px_rgba(56,189,248,0.55)]'
                        : 'text-slate-300 border border-transparent hover:text-white hover:bg-[#0E1B36]/80'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Crown className="w-4 h-4 shrink-0 text-[#38BDF8]" />
                    <span>Super Admin</span>
                  </span>
                  {pendingOwnerCount > 0 && (
                    <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-[#991B1B] border border-[#F87171]/40 text-white tabular-nums">
                      {pendingOwnerCount}
                    </span>
                  )}
                </NavLink>
              )}
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-[#38BDF8]/14 bg-[#050A14]/70">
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
                  className="w-8 h-8 rounded-full object-cover border border-[#38BDF8]/40 shadow-[0_0_12px_-3px_rgba(56,189,248,0.55)] shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {profile.username}
                  </p>
                  <p className="text-xs text-[#7DD3FC]/80 truncate capitalize">
                    {isSuperAdmin ? 'Super Admin' : isAdmin ? 'Admin' : 'Player'}
                  </p>
                </div>
              </NavLink>
              <button
                type="button"
                onClick={handleLogout}
                title="Log out"
                aria-label="Log out"
                className="p-2 rounded-lg text-slate-400 hover:text-[#F87171] hover:bg-[#7F1D1D]/25 transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <NavLink
              to="/auth"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl cz-glow-btn font-semibold text-sm whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              Sign In
            </NavLink>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 lg:pl-[248px] flex flex-col min-w-0">
        {/* Glowing Frosted Sticky Top Bar */}
        <header className="sticky top-0 z-20 bg-[#070E1F]/88 backdrop-blur-xl border-b border-[#38BDF8]/18 shadow-[0_8px_28px_-14px_rgba(2,6,23,0.92)]">
          <div className="h-[60px] px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              <div className="lg:hidden">
                <NavLink to="/" className="block focus:outline-none">
                  <ClutchZoneLogo size="sm" inverted />
                </NavLink>
              </div>
              <h1 className="hidden lg:block font-display text-[19px] font-bold tracking-[-0.025em] text-white truncate">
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl bg-[#0B1730] hover:bg-[#11244A] border border-[#38BDF8]/30 text-xs font-mono font-semibold text-white shadow-[0_0_16px_-8px_rgba(56,189,248,0.6)] transition-all tabular-nums shrink-0"
                >
                  <Coins className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                  <span>{formatRupees(wallet?.availablePoints ?? 0)}</span>
                </NavLink>
              )}
              {firebaseUser && (
                <NavLink
                  to="/notifications"
                  aria-label="Notifications"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-[#0E1E3C] border border-transparent hover:border-[#38BDF8]/25 transition-all relative shrink-0"
                >
                  <Bell className="w-[18px] h-[18px]" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-[#991B1B] to-[#DC2626] text-white font-mono text-[10px] font-bold flex items-center justify-center leading-none tabular-nums shadow-[0_0_10px_rgba(220,38,38,0.75)]">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </NavLink>
              )}
              {isSuperAdmin && (
                <NavLink
                  to="/super-admin"
                  aria-label="Owner Super Admin Panel"
                  className="hidden lg:inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold border border-[#38BDF8]/30 bg-[#0B1730] text-[#BAE6FD] hover:bg-[#11244A] transition-colors whitespace-nowrap shrink-0"
                >
                  <Crown className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                  <span>Owner</span>
                  {pendingOwnerCount > 0 && (
                    <span className="font-mono text-[10px] font-bold px-1.5 rounded bg-[#991B1B] text-white tabular-nums">
                      {pendingOwnerCount}
                    </span>
                  )}
                </NavLink>
              )}
              {isAdmin && (
                <NavLink
                  to="/admin"
                  aria-label="Admin Dashboard"
                  className="hidden lg:inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold cz-glow-btn-red whitespace-nowrap shrink-0"
                >
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span>Admin</span>
                </NavLink>
              )}
              {!firebaseUser && (
                <NavLink
                  to="/auth"
                  className="px-4 py-2 min-h-[40px] inline-flex items-center rounded-xl cz-glow-btn text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Sign In
                </NavLink>
              )}
            </div>
          </div>
          <div aria-hidden="true" className="h-[2px] w-full cz-glow-line opacity-85" />
        </header>

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:py-6 space-y-5">
          {firebaseUser && !profile && (connectionError || retryingConnection) && (
            <div className="cz-glow-card-red rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <p className="text-rose-100 font-medium">
                {retryingConnection
                  ? 'Reconnecting to game server...'
                  : connectionError}
              </p>
              {!retryingConnection && (
                <button
                  type="button"
                  onClick={() => void refreshSession()}
                  className="px-3.5 py-1.5 rounded-lg cz-glow-btn font-semibold shrink-0 cursor-pointer self-start sm:self-auto"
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

          <DisclaimerFooter variant="dark" />
        </main>
      </div>

      {/* Glowing Frosted Mobile Bottom Navigation Bar */}
      {(() => {
        const items = firebaseUser ? MOBILE_BOTTOM_NAV : PUBLIC_NAV;
        const activeIdx = items.findIndex((item) =>
          item.to === '/'
            ? location.pathname === '/'
            : location.pathname.startsWith(item.to)
        );
        return (
          <nav
            className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#070E1F]/94 backdrop-blur-xl border-t border-[#38BDF8]/25 shadow-[0_-10px_30px_-10px_rgba(2,6,23,0.95)] pb-[env(safe-area-inset-bottom)]"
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
                  <span className="w-12 h-full rounded-b-full cz-glow-line shadow-[0_2px_12px_rgba(56,189,248,0.8)]" />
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
                          ? 'text-[#38BDF8] font-semibold'
                          : 'text-slate-400 font-medium hover:text-[#BAE6FD]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={`flex items-center justify-center w-10 h-7 rounded-full transition-all duration-200 ${
                            isActive
                              ? 'bg-[#0EA5E9]/20 border border-[#38BDF8]/35 shadow-[0_0_16px_-4px_rgba(56,189,248,0.65)] scale-105'
                              : 'bg-transparent border border-transparent'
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
