import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Crown, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { searchActivePlayers } from '../services/authService';
import {
  createTeam,
  deleteTeam,
  inviteTeammate,
  listIncomingInvitations,
  listMyTeams,
  removeOrLeaveTeam,
  respondToTeamInvitation,
  transferTeamLeadership,
} from '../services/teamService';
import { Team, TeamInvitation, UserProfile } from '../types';
import { getErrorMessage } from '../utils/format';
import { EmptyState, SkeletonRows, StatusLabel } from '../components/common/UIPrimitives';

export const TeamsPage: React.FC = () => {
  const { firebaseUser, profile, isVerified } = useAuth();
  const { showToast, confirm } = useToast();

  const [teams, setTeams] = useState<Team[]>([]);
  const [invitations, setInvitations] = useState<TeamInvitation[]>([]);
  const [loading, setLoading] = useState(true);

  // Create team state
  const [teamName, setTeamName] = useState('');
  const [teamTag, setTeamTag] = useState('');
  const [teamFormat, setTeamFormat] = useState<'duo' | 'squad'>('squad');
  const [creating, setCreating] = useState(false);

  // Invite search state
  const [inviteTeamId, setInviteTeamId] = useState('');
  const [playerQuery, setPlayerQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);

  const loadTeamsData = async () => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [tList, iList] = await Promise.all([
        listMyTeams(firebaseUser.uid),
        listIncomingInvitations(firebaseUser.uid),
      ]);
      setTeams(tList);
      setInvitations(iList);
      if (tList.length > 0 && !inviteTeamId) {
        setInviteTeamId(tList[0].id);
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load teams.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTeamsData();
  }, [firebaseUser?.uid]);

  if (!firebaseUser || !profile) {
    return (
      <EmptyState
        title="Sign In to Manage Teams"
        description="Form Duo or Squad rosters, invite teammates, and enter team tournaments."
        action={
          <Link
            to="/auth"
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm transition-colors"
          >
            Sign In
          </Link>
        }
      />
    );
  }

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVerified) {
      showToast('Verify your email first to create teams.', 'error');
      return;
    }
    setCreating(true);
    try {
      const created = await createTeam(profile, {
        name: teamName,
        tag: teamTag,
        format: teamFormat,
      });
      setTeamName('');
      setTeamTag('');
      setInviteTeamId(created.id);
      showToast(`Team [${created.tag}] ${created.name} created.`, 'success');
      await loadTeamsData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to create team.'), 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleSearchPlayers = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    try {
      const found = await searchActivePlayers(playerQuery);
      setSearchResults(found.filter((u) => u.uid !== profile.uid));
    } catch (err) {
      showToast(getErrorMessage(err, 'Player search failed.'), 'error');
    } finally {
      setSearching(false);
    }
  };

  const handleInvite = async (target: UserProfile) => {
    if (!isVerified) {
      showToast('Verify your email to send invitations.', 'error');
      return;
    }
    const targetTeam = teams.find((t) => t.id === inviteTeamId);
    if (!targetTeam) {
      showToast('Select a team first.', 'error');
      return;
    }
    try {
      await inviteTeammate(targetTeam, profile, target);
      showToast(`Invitation sent to @${target.username}.`, 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not send invite.'), 'error');
    }
  };

  const handleRespondInvite = async (inv: TeamInvitation, decision: 'accepted' | 'rejected') => {
    if (!isVerified) {
      showToast('Verify your email first.', 'error');
      return;
    }
    try {
      await respondToTeamInvitation(inv, profile, decision);
      showToast(
        decision === 'accepted' ? `Joined [${inv.teamTag}] ${inv.teamName}!` : 'Invitation declined.',
        decision === 'accepted' ? 'success' : 'info'
      );
      await loadTeamsData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Action failed.'), 'error');
    }
  };

  const pendingInvites = invitations.filter((i) => i.status === 'pending');

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900">
          Teams
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Build Duo (2 players) and Squad (4 players) rosters before tournament check-in
        </p>
      </div>

      {/* Incoming Invitations */}
      {pendingInvites.length > 0 && (
        <section className="bg-white border border-blue-200 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-lg font-bold text-slate-900">
            Pending Team Invitations
          </h3>
          <div className="divide-y divide-slate-100">
            {pendingInvites.map((inv) => (
              <div
                key={inv.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    [{inv.teamTag}] {inv.teamName} ({inv.format.toUpperCase()})
                  </p>
                  <p className="text-xs text-slate-500">
                    Invited by @{inv.fromUsername}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRespondInvite(inv, 'accepted')}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRespondInvite(inv, 'rejected')}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Create Team & Invite Teammate Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreateTeam}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit"
        >
          <h3 className="font-display text-lg font-bold text-slate-900">Create New Team</h3>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Team Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={50}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Apex Vanguard"
              className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Tag (2-8 chars)</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={8}
                value={teamTag}
                onChange={(e) => setTeamTag(e.target.value.toUpperCase())}
                placeholder="APX"
                className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Division Format</label>
              <select
                value={teamFormat}
                onChange={(e) => setTeamFormat(e.target.value as 'duo' | 'squad')}
                className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              >
                <option value="squad">Squad (4 Players)</option>
                <option value="duo">Duo (2 Players)</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {creating ? 'Creating...' : 'Create Team'}
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="font-display text-lg font-bold text-slate-900">Invite Teammates</h3>
          <form onSubmit={handleSearchPlayers} className="flex flex-col sm:flex-row gap-3">
            <select
              value={inviteTeamId}
              onChange={(e) => setInviteTeamId(e.target.value)}
              className="min-h-[44px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
            >
              <option value="">Select team...</option>
              {teams
                .filter((t) => t.leaderId === profile.uid)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.tag}] {t.name} ({t.memberIds.length}/{t.format === 'duo' ? 2 : 4})
                  </option>
                ))}
            </select>
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={playerQuery}
                onChange={(e) => setPlayerQuery(e.target.value)}
                placeholder="Search active player by username or IGN..."
                className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
              {searchResults.slice(0, 6).map((u) => (
                <div key={u.uid} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      @{u.username}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({u.freeFireIgn || u.fullName})
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleInvite(u)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors shrink-0 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Invite
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* My Teams List */}
      <section className="space-y-4">
        <h3 className="font-display text-xl font-bold text-slate-900">My Rosters</h3>
        {loading ? (
          <SkeletonRows rows={3} />
        ) : teams.length === 0 ? (
          <EmptyState
            title="No Teams Yet"
            description="Create a Duo or Squad roster above or accept a teammate invitation."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {teams.map((team) => {
              const capacity = team.format === 'duo' ? 2 : 4;
              const isLeader = team.leaderId === profile.uid;
              return (
                <div
                  key={team.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="font-display text-xl font-bold text-slate-900">
                        <span className="text-[#2563EB] font-mono mr-2">[{team.tag}]</span>
                        {team.name}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {team.format.toUpperCase()} · {team.memberIds.length} / {capacity} Members
                      </p>
                    </div>
                    {isLeader && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirm({
                            title: 'Disband Team',
                            message: `Delete [${team.tag}] ${team.name}?`,
                            destructive: true,
                            confirmLabel: 'Disband',
                          });
                          if (!ok) return;
                          try {
                            await deleteTeam(team.id);
                            showToast('Team disbanded.', 'info');
                            await loadTeamsData();
                          } catch (err) {
                            showToast(getErrorMessage(err, 'Failed to disband team.'), 'error');
                          }
                        }}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Disband team"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                    {team.members.map((m) => (
                      <div key={m.uid} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            @{m.username}{' '}
                            {m.role === 'leader' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] ml-1.5">
                                <Crown className="w-3 h-3" /> Leader
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">
                            {m.freeFireIgn || m.fullName}
                          </p>
                        </div>

                        {isLeader && m.uid !== profile.uid && (
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await transferTeamLeadership(team, m.uid);
                                  showToast(`Transferred leadership to @${m.username}.`, 'success');
                                  await loadTeamsData();
                                } catch (err) {
                                  showToast(
                                    getErrorMessage(err, 'Failed to transfer leadership.'),
                                    'error'
                                  );
                                }
                              }}
                              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                            >
                              Make Leader
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await removeOrLeaveTeam(team, m.uid);
                                  showToast(`Removed @${m.username}.`, 'info');
                                  await loadTeamsData();
                                } catch (err) {
                                  showToast(
                                    getErrorMessage(err, 'Failed to remove teammate.'),
                                    'error'
                                  );
                                }
                              }}
                              className="text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        )}

                        {!isLeader && m.uid === profile.uid && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await removeOrLeaveTeam(team, profile.uid);
                                showToast('Left team.', 'info');
                                await loadTeamsData();
                              } catch (err) {
                                showToast(getErrorMessage(err, 'Failed to leave team.'), 'error');
                              }
                            }}
                            className="text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                          >
                            Leave Team
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="pt-1 flex items-center justify-between text-xs">
                    <StatusLabel
                      status={team.memberIds.length === capacity ? 'confirmed' : 'pending'}
                    />
                    <span className="text-slate-500">
                      {team.memberIds.length === capacity
                        ? 'Ready for tournament registration'
                        : `Invite ${capacity - team.memberIds.length} more`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
