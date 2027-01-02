import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Crown, Edit3, HelpCircle, LogOut, Mail, Save, Settings, Shield, ShieldCheck, Upload, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { logoutUser, updatePlayerProfile, uploadAvatarFile } from '../services/authService';
import { formatTimestamp, getErrorMessage } from '../utils/format';
import { DEFAULT_AVATAR_URL, resolveAssetUrl } from '../assets/media';
import { EmptyState, StatusLabel } from '../components/common/UIPrimitives';

export const ProfilePage: React.FC = () => {
  const { firebaseUser, profile, privateAccount, isVerified, isAdmin, isSuperAdmin, refreshSession } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [freeFireIgn, setFreeFireIgn] = useState('');
  const [freeFireUid, setFreeFireUid] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setUsername(profile.username);
      setFreeFireIgn(profile.freeFireIgn || '');
      setFreeFireUid(profile.freeFireUid || '');
    }
  }, [profile]);

  if (!firebaseUser || !profile) {
    return (
      <EmptyState
        title="Sign In to View Your Player Profile"
        description="Manage your Free Fire IGN, UID, career stats, teams, and account settings."
        action={
          <Link
            to="/auth"
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl cz-glow-btn text-white font-semibold text-sm transition-all"
          >
            Sign In / Register
          </Link>
        }
      />
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVerified) {
      showToast('Please verify your email address before updating your profile.', 'error');
      return;
    }
    setSaving(true);
    try {
      let avatarUrl = profile.avatarUrl;
      if (avatarFile) {
        avatarUrl = await uploadAvatarFile(profile.uid, avatarFile);
      }
      await updatePlayerProfile(profile.uid, {
        fullName,
        username,
        freeFireIgn,
        freeFireUid,
        avatarUrl,
      });
      await refreshSession();
      setEditing(false);
      setAvatarFile(null);
      showToast('Player profile updated.', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update profile.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <section className="relative overflow-hidden cz-glow-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
        <div className="flex items-center gap-4">
          <img
            src={resolveAssetUrl(profile.avatarUrl, DEFAULT_AVATAR_URL)}
            alt={profile.username}
            referrerPolicy="no-referrer"
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-[#38BDF8]/45 shadow-[0_0_18px_rgba(56,189,248,0.28)] shrink-0"
          />
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                {profile.fullName}
              </h2>
              <StatusLabel status={profile.status} />
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
              <span className="font-mono font-semibold text-[#7DD3FC]">@{profile.username}</span>
              <span aria-hidden="true" className="text-[#38BDF8]/40">·</span>
              <span>Joined {formatTimestamp(profile.createdAt)}</span>
              {privateAccount?.email && (
                <>
                  <span aria-hidden="true" className="text-[#38BDF8]/40">·</span>
                  <span className="truncate max-w-[200px] sm:max-w-none">{privateAccount.email}</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-0.5">
              <span className="text-slate-400">
                Free Fire IGN:{' '}
                <strong className="text-white font-semibold">
                  {profile.freeFireIgn || 'Not linked'}
                </strong>
              </span>
              <span className="text-slate-400">
                Free Fire UID:{' '}
                <strong className="font-mono text-[#7DD3FC] font-semibold">
                  {profile.freeFireUid || 'Not linked'}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg cz-glow-btn-red text-white text-xs font-semibold transition-all"
            >
              <Shield className="w-4 h-4" />
              Admin Panel
            </Link>
          )}
          {isSuperAdmin && (
            <Link
              to="/super-admin"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#0B1730] border border-[#38BDF8]/30 text-[#7DD3FC] text-xs font-semibold hover:text-white hover:border-[#38BDF8]/60 transition-colors"
            >
              <Crown className="w-4 h-4 text-[#38BDF8]" />
              Super Admin
            </Link>
          )}
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#0B1730] border border-[#38BDF8]/25 hover:border-[#38BDF8]/55 text-xs font-semibold text-slate-100 hover:text-white transition-colors cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#38BDF8]" />
            {editing ? 'Cancel' : 'Edit'}
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await logoutUser();
                showToast('Signed out.', 'info');
                navigate('/');
              } catch {
                showToast('Failed to sign out.', 'error');
              }
            }}
            className="inline-flex items-center justify-center px-3 py-2 min-h-[40px] rounded-lg bg-[#0B1730] border border-[#DC2626]/35 text-[#F87171] hover:text-white hover:bg-[#7F1D1D]/55 hover:border-[#F87171]/60 transition-colors cursor-pointer"
            aria-label="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Player Utilities Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { to: '/teams', label: 'My Teams', Icon: Users },
          { to: '/support', label: 'Support', Icon: HelpCircle },
          { to: '/contact', label: 'Contact Us', Icon: Mail },
          { to: '/settings', label: 'Settings', Icon: Settings },
        ].map(({ to, label, Icon }) => (
          <Link
            key={to}
            to={to}
            className="cz-glow-card cz-glow-card-hover rounded-xl p-3.5 min-h-[48px] flex items-center justify-center gap-2 text-xs font-semibold text-slate-100 hover:text-white transition-all"
          >
            <Icon className="w-4 h-4 text-[#38BDF8] shrink-0" />
            {label}
          </Link>
        ))}
      </section>

      {/* Edit Form */}
      {editing && (
        <form
          onSubmit={handleSaveProfile}
          className="relative overflow-hidden cz-glow-card rounded-2xl p-5 space-y-4"
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#38BDF8]/15 pb-3">
            <h3 className="font-display text-lg font-bold text-white">
              Update Profile Information
            </h3>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <ShieldCheck className="w-4 h-4 text-[#38BDF8]" />
              Never enter your Free Fire password
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-[44px] cz-glow-input rounded-lg px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Username
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={32}
                pattern="^[a-zA-Z0-9_]+$"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full min-h-[44px] cz-glow-input rounded-lg px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Free Fire In-Game Name (IGN)
              </label>
              <input
                type="text"
                maxLength={40}
                value={freeFireIgn}
                onChange={(e) => setFreeFireIgn(e.target.value)}
                placeholder="e.g. ClutchKing_FF"
                className="w-full min-h-[44px] cz-glow-input rounded-lg px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Free Fire UID (Numeric ID only)
              </label>
              <input
                type="text"
                maxLength={24}
                value={freeFireUid}
                onChange={(e) => setFreeFireUid(e.target.value)}
                placeholder="e.g. 2048912345"
                className="w-full min-h-[44px] cz-glow-input rounded-lg px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Update Profile Photo (PNG / JPEG / WebP, max 2MB)
            </label>
            <label className="inline-flex items-center gap-2.5 px-4 py-2.5 min-h-[44px] rounded-lg cz-glow-inset border-dashed border-[#38BDF8]/35 text-xs text-slate-300 hover:border-[#38BDF8] cursor-pointer transition-colors">
              <Upload className="w-4 h-4 text-[#38BDF8]" />
              <span>{avatarFile ? avatarFile.name : 'Choose new profile photo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl cz-glow-btn text-white font-semibold text-sm disabled:opacity-50 cursor-pointer transition-all"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Unified Career Statistics Box */}
      <section className="relative cz-glow-card rounded-2xl overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
        <div className="px-4 py-3 border-b border-[#38BDF8]/15">
          <h3 className="font-display text-sm font-bold text-white">Career Stats</h3>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 divide-x divide-y sm:divide-y-0 divide-[#38BDF8]/12">
          {[
            { label: 'Tournaments', value: profile.stats?.totalTournaments ?? 0, tone: 'text-white' },
            { label: 'Matches', value: profile.stats?.totalMatches ?? 0, tone: 'text-white' },
            { label: 'Kills', value: profile.stats?.totalKills ?? 0, tone: 'text-[#F87171]' },
            { label: 'Wins', value: profile.stats?.totalWins ?? 0, tone: 'text-amber-300' },
            { label: 'Points', value: profile.stats?.totalPoints ?? 0, tone: 'text-[#7DD3FC]' },
          ].map((stat) => (
            <div key={stat.label} className="p-4 text-center sm:text-left">
              <p className="text-[11px] font-medium text-slate-400">{stat.label}</p>
              <p className={`font-mono text-xl sm:text-2xl font-bold tabular-nums mt-0.5 ${stat.tone}`}>
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
