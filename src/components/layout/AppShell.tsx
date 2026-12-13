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
  Settings,
  Shield,
  Swords,
  Trophy,
  User,
  Users,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { logoutUser, resendVerificationEmail } from '../../services/authService';
import { AexvoraLogo } from '../common/Logo';
import { DisclaimerFooter, VerificationBanner } from '../common/UIPrimitives';

interface NavItem {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const PLAYER_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/tournaments', label: 'Tournaments', icon: Trophy },
  { to: '/matches', label: 'My Matches', icon: Swords },
  { to: '/teams', label: 'Teams', icon: Users },
  { to: '/leaderboard', label: 'Leaderboard', icon: BarChart3 },
  { to: '/wallet', label: 'Virtual Points', icon: Coins },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/support', label: 'Support', icon: HelpCircle },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const MOBILE_BOTTOM_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/tournaments', label: 'Tournaments', icon: Trophy },
  { to: '/matches', label: 'My Matches', icon: Swords },
  { to: '/leaderboard', label: 'Leaderboard', icon: BarChart3 },
  { to: '/profile', label: 'Profile', icon: User },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    firebaseUser,
    profile,
    isAdmin,
    isSuperAdmin,
    isVerified,
    unreadCount,
    refreshSession,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    try {
      await logoutUser();
      showToast('Signed out of AEXVORA ESPORTS.', 'info');
      navigate('/');
    } catch {
      showToast('Failed to sign out.', 'error');
    }
  };

  const pageTitle = (() => {
    const path = location.pathname;
    if (path === '/') return 'Command Dashboard';
    if (path.startsWith('/tournaments/')) return 'Tournament Details';
    if (path.startsWith('/tournaments')) return 'Tournaments';
    if (path.startsWith('/matches')) return 'My Matches & Rooms';
    if (path.startsWith('/teams')) return 'Team Management';
    if (path.startsWith('/leaderboard')) return 'Leaderboard';
    if (path.startsWith('/wallet')) return 'Virtual Points Wallet';
    if (path.startsWith('/notifications')) return 'Notifications';
    if (path.startsWith('/support')) return 'Support Center';
    if (path.startsWith('/profile')) return 'Player Profile';
    if (path.startsWith('/settings')) return 'Settings';
    if (path.startsWith('/admin')) return 'Admin Control Center';
    if (path.startsWith('/super-admin')) return 'Super Admin Panel';
    if (path.startsWith('/auth')) return 'Account Access';
    return 'AEXVORA ESPORTS';
  })();

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-[#F5F7FA] flex">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[260px] lg:fixed lg:inset-y-0 bg-[#13151A] border-r border-white/8 z-30">
        <div className="px-5 py-5 border-b border-white/8">
          <NavLink to="/" className="block focus:outline-none">
            <AexvoraLogo size="md" showTagline />
          </NavLink>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary Sidebar">
          {PLAYER_NAV.map((item) => {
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
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#1A1D24] text-[#A3FF12]'
                        : 'text-[#8E95A5] hover:text-[#F5F7FA] hover:bg-[#1A1D24]/60'
                    }`
                  }
                >
                  <Crown className="w-4 h-4 shrink-0" />
                  <span>Super Admin</span>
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
                  src={profile.avatarUrl || '/src/assets/images/avatar_pro_player_1_1797130824749.jpg'}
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
        <header className="sticky top-0 z-20 h-14 bg-[#0B0C0E]/90 backdrop-blur-md border-b border-white/8 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <NavLink to="/">
                <AexvoraLogo size="sm" />
              </NavLink>
            </div>
            <h1 className="hidden lg:block font-display text-xl font-bold tracking-wide text-[#F5F7FA] truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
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
            {isAdmin && (
              <NavLink
                to="/admin"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1A1D24] border border-[#A3FF12]/30 text-[#F5F7FA] hover:bg-[#252932] transition-colors whitespace-nowrap"
              >
                <Shield className="w-3.5 h-3.5 text-[#A3FF12]" />
                Admin
              </NavLink>
            )}
            {firebaseUser ? (
              <NavLink
                to="/tournaments"
                className="px-3.5 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold hover:bg-[#B8FF47] transition-colors whitespace-nowrap shrink-0"
              >
                Browse Events
              </NavLink>
            ) : (
              <NavLink
                to="/auth"
                className="px-3.5 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold hover:bg-[#B8FF47] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </NavLink>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {firebaseUser && !isVerified && (
            <VerificationBanner
              onResend={async () => {
                await resendVerificationEmail();
                showToast('Verification email sent. Check your inbox.', 'success');
              }}
              onRefresh={async () => {
                await refreshSession();
                showToast('Session refreshed.', 'info');
              }}
            />
          )}

          {children}

          <DisclaimerFooter />
        </main>
      </div>

      {/* Mobile Bottom Tab Navigation (5 tabs, 60px height) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-[#13151A]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 items-center"
        aria-label="Mobile Bottom Navigation"
      >
        {MOBILE_BOTTOM_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium transition-colors ${
                  isActive ? 'text-[#A3FF12]' : 'text-[#8E95A5]'
                }`
              }
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};
