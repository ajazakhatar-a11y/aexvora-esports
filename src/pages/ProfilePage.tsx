import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Crown, Edit3, Save, Shield, ShieldCheck, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { updatePlayerProfile, uploadAvatarFile } from '../services/authService';
import { listMySubmittedResults } from '../services/matchService';
import { listUserRegistrations } from '../services/tournamentService';
import { MatchResult, Registration } from '../types';
import { formatTimestamp } from '../utils/format';
import { EmptyState, SkeletonRows, StatusLabel } from '../components/common/UIPrimitives';

export const ProfilePage: React.FC = () => {
  const { firebaseUser, profile, privateAccount, isVerified, isAdmin, isSuperAdmin, refreshSession } = useAuth();
  const { showToast } = useToast();

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [freeFireIgn, setFreeFireIgn] = useState('');
  const [freeFireUid, setFreeFireUid] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [results, setResults] = useState<MatchResult[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setUsername(profile.username);
      setFreeFireIgn(profile.freeFireIgn || '');
      setFreeFireUid(profile.freeFireUid || '');
    }
  }, [profile]);

  useEffect(() => {
    if (!firebaseUser) {
      setLoadingHistory(false);
      return;
    }
    let active = true;
    setLoadingHistory(true);
    Promise.all([
      listUserRegistrations(firebaseUser.uid),
      listMySubmittedResults(firebaseUser.uid),
    ])
      .then(([regs, res]) => {
        if (!active) return;
        setRegistrations(regs);
        setResults(res);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  if (!firebaseUser || !profile) {
    return (
      <EmptyState
        title="Sign In to View Your Player Profile"
        description="Track your Free Fire IGN, UID, career stats, tournament history, match logs, and competitive achievements."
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
      showToast(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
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
            src={profile.avatarUrl || '/src/assets/images/avatar_pro_player_1_1797130824749.jpg'}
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
            {editing ? 'Cancel Edit' : 'Edit Profile'}
          </button>
        </div>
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
                placeholder="e.g. AEX_Vortex"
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
          { label: 'Total Tournaments', value: profile.stats.totalTournaments },
          { label: 'Total Matches', value: profile.stats.totalMatches },
          { label: 'Total Kills', value: profile.stats.totalKills },
          { label: 'Total Wins', value: profile.stats.totalWins },
          { label: 'Career Points', value: profile.stats.totalPoints },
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

      {/* Achievements */}
      <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#A3FF12]" />
          <h3 className="font-display text-lg font-bold text-[#F5F7FA]">Achievements</h3>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#F5F7FA]">
          {(profile.achievements?.length ? profile.achievements : ['Founding Competitor']).map(
            (ach, i) => (
              <span key={i} className="inline-flex items-center gap-1.5">
                <span className="text-[#A3FF12]">◆</span>
                {ach}
              </span>
            )
          )}
        </div>
      </section>

      {/* Tournament & Match History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="space-y-3">
          <h3 className="font-display text-xl font-bold text-[#F5F7FA]">Tournament History</h3>
          {loadingHistory ? (
            <SkeletonRows rows={3} />
          ) : registrations.length === 0 ? (
            <EmptyState
              title="No Tournament Entries Yet"
              description="Join an open tournament to reserve your lobby slot."
            />
          ) : (
            <div className="bg-[#13151A] border border-white/8 rounded-xl divide-y divide-white/6">
              {registrations.map((reg) => (
                <Link
                  key={reg.id}
                  to={`/tournaments/${reg.tournamentId}`}
                  className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-[#1A1D24]/60 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F5F7FA] truncate">
                      {reg.tournamentName}
                    </p>
                    <p className="text-xs text-[#8E95A5] mt-0.5">
                      {reg.teamFormat.toUpperCase()} · Slot #{reg.slotNumber} · {reg.participantName}
                    </p>
                  </div>
                  <StatusLabel status={reg.status} />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="font-display text-xl font-bold text-[#F5F7FA]">Match History</h3>
          {loadingHistory ? (
            <SkeletonRows rows={3} />
          ) : results.length === 0 ? (
            <EmptyState
              title="No Match Results Recorded"
              description="Submitted and verified match scorecards will appear here."
            />
          ) : (
            <div className="bg-[#13151A] border border-white/8 rounded-xl divide-y divide-white/6">
              {results.map((res) => (
                <div
                  key={res.id}
                  className="px-5 py-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F5F7FA] truncate">
                      {res.tournamentName}
                    </p>
                    <p className="text-xs font-mono text-[#8E95A5] mt-0.5 tabular-nums">
                      Rank #{res.placement} · {res.kills} Kills · {res.totalPoints} Pts
                    </p>
                  </div>
                  <StatusLabel status={res.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
