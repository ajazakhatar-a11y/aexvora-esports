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
            className="inline-flex px-5 py-2.5 rounded-xl cz-grad-brand text-white font-bold text-sm hover:opacity-95"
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
      <section className="cz-hero-navy relative overflow-hidden rounded-2xl p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="absolute inset-x-0 top-0 h-[3px] cz-rainbow-bar" />
        <div className="pointer-events-none absolute -top-20 -right-16 w-52 h-52 rounded-full bg-[#38BDF8]/15 blur-3xl" />

        <div className="relative flex items-center gap-5">
          <div className="p-[3px] rounded-2xl cz-rainbow-bar shrink-0 shadow-lg">
            <img
              src={resolveAssetUrl(profile.avatarUrl, DEFAULT_AVATAR_URL)}
              alt={profile.username}
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-[13px] object-cover bg-[#0F1D35]"
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-3xl font-extrabold text-white">
                {profile.fullName}
              </h2>
              <StatusLabel status={profile.status} />
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sky-100/85">
              <span className="font-mono font-bold text-[#7DD3FC]">@{profile.username}</span>
              <span aria-hidden="true">·</span>
              <span>Joined {formatTimestamp(profile.createdAt)}</span>
              {privateAccount?.email && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[200px] sm:max-w-none">{privateAccount.email}</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-1">
              <span className="text-sky-100/85">
                Free Fire IGN:{' '}
                <strong className="text-white font-bold">
                  {profile.freeFireIgn || 'Not linked'}
                </strong>
              </span>
              <span className="text-sky-100/85">
                Free Fire UID:{' '}
                <strong className="font-mono text-[#7DD3FC] font-bold">
                  {profile.freeFireUid || 'Not linked'}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl cz-grad-brand text-white text-sm font-bold hover:opacity-95 shadow-md transition-all"
            >
              <Shield className="w-4 h-4" />
              Admin Panel
            </Link>
          )}
          {isSuperAdmin && (
            <Link
              to="/super-admin"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 border border-[#7DD3FC]/40 text-white text-sm font-bold hover:bg-white/22 shadow-md transition-all backdrop-blur-sm"
            >
              <Crown className="w-4 h-4 text-[#7DD3FC]" />
              Super Admin
            </Link>
          )}
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/12 border border-white/25 text-sm font-bold text-white hover:bg-white/20 transition-colors cursor-pointer backdrop-blur-sm"
          >
            <Edit3 className="w-4 h-4 text-[#7DD3FC]" />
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
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/12 border border-white/25 text-sm font-bold text-white hover:bg-rose-500/80 transition-colors cursor-pointer backdrop-blur-sm"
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
            className="cz-glass rounded-xl p-3.5 min-h-[48px] flex items-center justify-center gap-2.5 text-xs font-extrabold text-[#0F1D35] hover:border-[#4F46E5]/35 hover:-translate-y-0.5 transition-all"
          >
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#2563EB] to-[#7C3AED] text-white flex items-center justify-center shrink-0">
              <Icon className="w-3.5 h-3.5" />
            </span>
            {label}
          </Link>
        ))}
      </section>

      {/* Edit Form */}
      {editing && (
        <form
          onSubmit={handleSaveProfile}
          className="cz-glass relative overflow-hidden rounded-2xl p-6 space-y-4"
        >
          <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
          <div className="flex items-center justify-between gap-2 border-b border-[#DCE9F8] pb-3">
            <h3 className="font-display text-xl font-bold text-[#102A43]">
              Update Permitted Profile Information
            </h3>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#5A7184]">
              <ShieldCheck className="w-4 h-4 text-[#168BFF]" />
              Never enter your Free Fire account password
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#5A7184] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3.5 py-2.5 text-sm text-[#102A43] focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A7184] mb-1.5">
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
                className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3.5 py-2.5 text-sm text-[#102A43] focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A7184] mb-1.5">
                Free Fire In-Game Name (IGN)
              </label>
              <input
                type="text"
                maxLength={40}
                value={freeFireIgn}
                onChange={(e) => setFreeFireIgn(e.target.value)}
                placeholder="e.g. ClutchKing_FF"
                className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3.5 py-2.5 text-sm text-[#102A43] focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A7184] mb-1.5">
                Free Fire UID (Numeric ID only)
              </label>
              <input
                type="text"
                maxLength={24}
                value={freeFireUid}
                onChange={(e) => setFreeFireUid(e.target.value)}
                placeholder="e.g. 2048912345"
                className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#102A43] focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5A7184] mb-1.5">
              Update Profile Photo (PNG / JPEG / WebP, max 2MB)
            </label>
            <label className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-lg bg-[#F4F9FF] border border-dashed border-[#B6D4F3] text-xs text-[#5A7184] hover:border-[#168BFF] cursor-pointer">
              <Upload className="w-4 h-4 text-[#168BFF]" />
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
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl cz-grad-brand text-white font-bold text-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Career Statistics Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          { label: 'Total Tournaments', value: profile.stats?.totalTournaments ?? 0, bar: 'from-[#38BDF8] to-[#2563EB]', num: 'text-[#0F1D35]' },
          { label: 'Total Matches', value: profile.stats?.totalMatches ?? 0, bar: 'from-[#2563EB] to-[#4F46E5]', num: 'text-[#2563EB]' },
          { label: 'Total Kills', value: profile.stats?.totalKills ?? 0, bar: 'from-[#4F46E5] to-[#6366F1]', num: 'text-[#4F46E5]' },
          { label: 'Total Wins', value: profile.stats?.totalWins ?? 0, bar: 'from-[#6366F1] to-[#7C3AED]', num: 'text-[#6D28D9]' },
          { label: 'Career Points', value: profile.stats?.totalPoints ?? 0, bar: 'from-[#38BDF8] via-[#4F46E5] to-[#7C3AED]', num: 'text-[#0F1D35]' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="cz-glass relative overflow-hidden rounded-2xl p-4 space-y-1 shadow-sm"
          >
            <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${stat.bar}`} />
            <p className="text-xs font-semibold text-[#475569]">{stat.label}</p>
            <p className={`font-mono text-2xl font-extrabold tabular-nums ${stat.num}`}>
              {stat.value}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
};
