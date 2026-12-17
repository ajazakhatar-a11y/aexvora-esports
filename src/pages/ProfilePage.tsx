import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Crown, Edit3, HelpCircle, LogOut, Save, Settings, Shield, ShieldCheck, Upload, Users } from 'lucide-react';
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
            className="inline-flex px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47]"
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
      <section className="bg-[#13151A] border border-white/8 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <img
            src={resolveAssetUrl(profile.avatarUrl, DEFAULT_AVATAR_URL)}
            alt={profile.username}
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-xl object-cover border border-white/12 shrink-0"
          />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">
                {profile.fullName}
              </h2>
              <StatusLabel status={profile.status} />
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#8E95A5]">
              <span className="font-mono text-[#F5F7FA]">@{profile.username}</span>
              <span aria-hidden="true">·</span>
              <span>Joined {formatTimestamp(profile.createdAt)}</span>
              {privateAccount?.email && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{privateAccount.email}</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-1">
              <span className="text-[#8E95A5]">
                Free Fire IGN:{' '}
                <strong className="text-[#F5F7FA] font-medium">
                  {profile.freeFireIgn || 'Not linked'}
                </strong>
              </span>
              <span className="text-[#8E95A5]">
                Free Fire UID:{' '}
                <strong className="font-mono text-[#A3FF12]">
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
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-sm font-bold hover:bg-[#B8FF47] transition-colors"
            >
              <Shield className="w-4 h-4" />
              Admin Panel
            </Link>
          )}
          {isSuperAdmin && (
            <Link
              to="/super-admin"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1D24] border border-[#A3FF12]/40 text-sm font-semibold text-[#A3FF12] hover:bg-[#252932] transition-colors"
            >
              <Crown className="w-4 h-4" />
              Super Admin
            </Link>
          )}
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1D24] border border-white/10 text-sm font-semibold text-[#F5F7FA] hover:bg-[#252932] transition-colors cursor-pointer"
          >
            <Edit3 className="w-4 h-4 text-[#A3FF12]" />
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
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#1A1D24] border border-white/10 text-sm font-semibold text-rose-300 hover:bg-[#252932] transition-colors cursor-pointer"
            aria-label="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Player Utilities Strip */}
      <section className="grid grid-cols-3 gap-3">
        <Link
          to="/teams"
          className="bg-[#13151A] border border-white/8 rounded-xl p-3.5 min-h-[44px] flex items-center justify-center gap-2 text-xs font-semibold text-[#F5F7FA] hover:border-[#A3FF12]/40 transition-colors"
        >
          <Users className="w-4 h-4 text-[#A3FF12]" />
          My Teams
        </Link>
        <Link
          to="/support"
          className="bg-[#13151A] border border-white/8 rounded-xl p-3.5 min-h-[44px] flex items-center justify-center gap-2 text-xs font-semibold text-[#F5F7FA] hover:border-[#A3FF12]/40 transition-colors"
        >
          <HelpCircle className="w-4 h-4 text-[#A3FF12]" />
          Support
        </Link>
        <Link
          to="/settings"
          className="bg-[#13151A] border border-white/8 rounded-xl p-3.5 min-h-[44px] flex items-center justify-center gap-2 text-xs font-semibold text-[#F5F7FA] hover:border-[#A3FF12]/40 transition-colors"
        >
          <Settings className="w-4 h-4 text-[#A3FF12]" />
          Settings
        </Link>
      </section>

      {/* Edit Form */}
      {editing && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-[#13151A] border border-white/10 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-3">
            <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
              Update Permitted Profile Information
            </h3>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#8E95A5]">
              <ShieldCheck className="w-4 h-4 text-[#A3FF12]" />
              Never enter your Free Fire account password
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#8E95A5] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-[#F5F7FA] focus:outline-none focus:border-[#A3FF12]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8E95A5] mb-1.5">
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
                className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-[#F5F7FA] focus:outline-none focus:border-[#A3FF12]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8E95A5] mb-1.5">
                Free Fire In-Game Name (IGN)
              </label>
              <input
                type="text"
                maxLength={40}
                value={freeFireIgn}
                onChange={(e) => setFreeFireIgn(e.target.value)}
                placeholder="e.g. ClutchKing_FF"
                className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-[#F5F7FA] focus:outline-none focus:border-[#A3FF12]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8E95A5] mb-1.5">
                Free Fire UID (Numeric ID only)
              </label>
              <input
                type="text"
                maxLength={24}
                value={freeFireUid}
                onChange={(e) => setFreeFireUid(e.target.value)}
                placeholder="e.g. 2048912345"
                className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#F5F7FA] focus:outline-none focus:border-[#A3FF12]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#8E95A5] mb-1.5">
              Update Profile Photo (PNG / JPEG / WebP, max 2MB)
            </label>
            <label className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-lg bg-[#0B0C0E] border border-dashed border-white/15 text-xs text-[#8E95A5] hover:border-[#A3FF12] cursor-pointer">
              <Upload className="w-4 h-4 text-[#A3FF12]" />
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
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] disabled:opacity-50 cursor-pointer"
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
          { label: 'Total Tournaments', value: profile.stats?.totalTournaments ?? 0 },
          { label: 'Total Matches', value: profile.stats?.totalMatches ?? 0 },
          { label: 'Total Kills', value: profile.stats?.totalKills ?? 0 },
          { label: 'Total Wins', value: profile.stats?.totalWins ?? 0 },
          { label: 'Career Points', value: profile.stats?.totalPoints ?? 0 },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-[#13151A] border border-white/8 rounded-xl p-4 space-y-1"
          >
            <p className="text-xs text-[#8E95A5]">{stat.label}</p>
            <p className="font-mono text-2xl font-bold text-[#F5F7FA] tabular-nums">
              {stat.value}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
};
