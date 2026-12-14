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
            className="inline-flex px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm"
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
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">Team Management</h2>
        <p className="text-xs text-[#8E95A5] mt-1">
          Build verified Duo (2 players) and Squad (4 players) rosters before tournament check-in
        </p>
      </div>

      {/* Incoming Invitations */}
      {pendingInvites.length > 0 && (
        <section className="bg-[#13151A] border border-[#A3FF12]/30 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
            Pending Team Invitations
          </h3>
          <div className="divide-y divide-white/6">
            {pendingInvites.map((inv) => (
              <div
                key={inv.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-[#F5F7FA]">
                    [{inv.teamTag}] {inv.teamName} ({inv.format.toUpperCase()})
                  </p>
                  <p className="text-xs text-[#8E95A5]">
                    Invited by @{inv.fromUsername}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRespondInvite(inv, 'accepted')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold hover:bg-[#B8FF47] cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRespondInvite(inv, 'rejected')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1A1D24] text-[#F5F7FA] text-xs font-semibold hover:bg-[#252932] cursor-pointer"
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
          className="lg:col-span-5 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4 h-fit"
        >
          <h3 className="font-display text-xl font-bold text-[#F5F7FA]">Create New Team</h3>
          <div>
            <label className="block text-xs text-[#8E95A5] mb-1.5">Team Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={50}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Apex Vanguard"
              className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-[#F5F7FA]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#8E95A5] mb-1.5">Tag (2-8 chars)</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={8}
                value={teamTag}
                onChange={(e) => setTeamTag(e.target.value.toUpperCase())}
                placeholder="APX"
                className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3.5 py-2 text-sm font-mono text-[#F5F7FA]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8E95A5] mb-1.5">Division Format</label>
              <select
                value={teamFormat}
                onChange={(e) => setTeamFormat(e.target.value as 'duo' | 'squad')}
                className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F7FA]"
              >
                <option value="squad">Squad (4 Players)</option>
                <option value="duo">Duo (2 Players)</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {creating ? 'Creating...' : 'Create Team'}
          </button>
        </form>

        <div className="lg:col-span-7 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
          <h3 className="font-display text-xl font-bold text-[#F5F7FA]">Invite Teammates</h3>
          <form onSubmit={handleSearchPlayers} className="flex flex-col sm:flex-row gap-3">
            <select
              value={inviteTeamId}
              onChange={(e) => setInviteTeamId(e.target.value)}
              className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F7FA]"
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
              <Search className="w-4 h-4 text-[#8E95A5] absolute left-3 top-2.5" />
              <input
                type="search"
                value={playerQuery}
                onChange={(e) => setPlayerQuery(e.target.value)}
                placeholder="Search active player by username or IGN..."
                className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-[#F5F7FA]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-4 py-2 rounded-lg bg-[#1A1D24] border border-white/10 text-sm font-semibold text-[#F5F7FA] hover:bg-[#252932] cursor-pointer"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="divide-y divide-white/6 border-t border-white/6 pt-2">
              {searchResults.slice(0, 6).map((u) => (
                <div key={u.uid} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#F5F7FA]">
                      @{u.username}{' '}
                      <span className="text-xs font-normal text-[#8E95A5]">
                        ({u.freeFireIgn || u.fullName})
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleInvite(u)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold hover:bg-[#B8FF47] cursor-pointer"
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
        <h3 className="font-display text-2xl font-bold text-[#F5F7FA]">My Rosters</h3>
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
                  className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="font-display text-2xl font-bold text-[#F5F7FA]">
                        <span className="text-[#A3FF12] font-mono mr-2">[{team.tag}]</span>
                        {team.name}
                      </h4>
                      <p className="text-xs text-[#8E95A5]">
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
                        className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title="Disband team"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-white/6 border-t border-white/6">
                    {team.members.map((m) => (
                      <div key={m.uid} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#F5F7FA] truncate">
                            @{m.username}{' '}
                            {m.role === 'leader' && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-[#A3FF12] ml-1.5">
                                <Crown className="w-3 h-3" /> Leader
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[#8E95A5]">
                            {m.freeFireIgn || m.fullName}
                          </p>
                        </div>

                        {isLeader && m.uid !== profile.uid && (
                          <div className="flex items-center gap-2 shrink-0">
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
                              className="text-xs text-[#A3FF12] hover:underline cursor-pointer"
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
                              className="text-xs text-rose-400 hover:underline cursor-pointer"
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
                            className="text-xs text-rose-400 hover:underline cursor-pointer"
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
                    <span className="text-[#8E95A5]">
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
