import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Lock, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { listLeaderboard } from '../services/leaderboardService';
import { listMatchesForTournament } from '../services/matchService';
import { listMyTeams } from '../services/teamService';
import {
  checkUserParticipantInTournament,
  getTournamentById,
  joinTournamentAtomic,
  listTournamentRegistrations,
} from '../services/tournamentService';
import { LeaderboardEntry, Match, Registration, Team, Tournament } from '../types';
import {
  EmptyState,
  ImageWithFallback,
  SkeletonRows,
  StatusLabel,
} from '../components/common/UIPrimitives';

export const TournamentDetailsPage: React.FC = () => {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const { firebaseUser, profile, isVerified, isAdmin } = useAuth();
  const { showToast, confirm } = useToast();

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [standings, setStandings] = useState<LeaderboardEntry[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [myTeams, setMyTeams] = useState<Team[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [isParticipant, setIsParticipant] = useState(false);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  const loadData = async () => {
    if (!tournamentId) return;
    setLoading(true);
    try {
      const [trn, mtcs, lb] = await Promise.all([
        getTournamentById(tournamentId),
        listMatchesForTournament(tournamentId),
        listLeaderboard('tournament', tournamentId),
      ]);
      setTournament(trn);
      setMatches(mtcs);
      setStandings(lb);

      if (firebaseUser && trn) {
        const [part, teams] = await Promise.all([
          checkUserParticipantInTournament(tournamentId, firebaseUser.uid),
          trn.teamFormat !== 'solo' ? listMyTeams(firebaseUser.uid) : Promise.resolve([]),
        ]);
        setIsParticipant(part);
        const eligibleTeams = teams.filter(
          (t) => t.format === trn.teamFormat && t.leaderId === firebaseUser.uid
        );
        setMyTeams(eligibleTeams);
        if (eligibleTeams.length > 0) {
          setSelectedTeamId(eligibleTeams[0].id);
        }
        if (isAdmin) {
          const regs = await listTournamentRegistrations(tournamentId);
          setRegistrations(regs);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [tournamentId, firebaseUser?.uid, isAdmin]);

  if (loading) {
    return <SkeletonRows rows={6} />;
  }

  if (!tournament) {
    return (
      <EmptyState
        title="Tournament Not Found"
        description="This tournament may have been removed or the URL is incorrect."
        action={
          <Link
            to="/tournaments"
            className="inline-flex px-4 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-semibold text-sm"
          >
            Back to Tournaments
          </Link>
        }
      />
    );
  }

  const availableSlots = Math.max(0, tournament.maxSlots - tournament.registeredCount);
  const selectedTeam = myTeams.find((t) => t.id === selectedTeamId) || null;
  const requiredTeamSize =
    tournament.teamFormat === 'duo' ? 2 : tournament.teamFormat === 'squad' ? 4 : 1;

  const handleJoin = async () => {
    if (!firebaseUser || !profile) {
      showToast('Please sign in to register for this tournament.', 'info');
      return;
    }
    if (!isVerified) {
      showToast('Please verify your email address before registering.', 'error');
      return;
    }
    if (profile.status !== 'active') {
      showToast('Your account is currently suspended from tournament play.', 'error');
      return;
    }

    const ok = await confirm({
      title: 'Confirm Tournament Registration',
      message:
        tournament.teamFormat === 'solo'
          ? `Reserve 1 solo slot in "${tournament.name}"?`
          : `Register team "${selectedTeam?.name || ''}" (${requiredTeamSize} players) in "${tournament.name}"?`,
      confirmLabel: 'Confirm Entry',
    });
    if (!ok) return;

    setJoining(true);
    try {
      const reg = await joinTournamentAtomic({
        tournamentId: tournament.id,
        user: profile,
        team: tournament.teamFormat === 'solo' ? null : selectedTeam,
      });
      showToast(`Slot #${reg.slotNumber} confirmed!`, 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Registration failed.', 'error');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="space-y-6">
      <Link
        to="/tournaments"
        className="inline-flex items-center gap-2 text-xs font-semibold text-[#8E95A5] hover:text-[#F5F7FA]"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Tournaments
      </Link>

      {/* Hero Detail Banner */}
      <section className="bg-[#13151A] border border-white/10 rounded-xl overflow-hidden">
        <div className="relative h-56 sm:h-72 bg-[#1A1D24]">
          <ImageWithFallback
            src={tournament.bannerUrl}
            alt={tournament.name}
            fallbackTitle={tournament.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#13151A] via-[#13151A]/50 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 space-y-2">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <StatusLabel status={tournament.status} />
              <span className="text-[#8E95A5]">·</span>
              <span className="text-[#F5F7FA]">{tournament.game}</span>
              <span className="text-[#8E95A5]">·</span>
              <span className="text-[#F5F7FA]">{tournament.teamFormat.toUpperCase()}</span>
              {tournament.isDemo && (
                <>
                  <span className="text-[#8E95A5]">·</span>
                  <span className="font-mono text-amber-300">Demonstration Event</span>
                </>
              )}
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F7FA]">
              {tournament.name}
            </h2>
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            <p className="text-sm text-[#8E95A5] leading-relaxed">{tournament.description}</p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-white/8 text-xs">
              <div>
                <p className="text-[#8E95A5]">Map & Mode</p>
                <p className="text-[#F5F7FA] font-semibold mt-0.5">
                  {tournament.map} · {tournament.gameMode}
                </p>
              </div>
              <div>
                <p className="text-[#8E95A5]">Match Date & Time</p>
                <p className="font-mono text-[#F5F7FA] mt-0.5 tabular-nums">
                  {tournament.matchDate} · {tournament.matchTime}
                </p>
              </div>
              <div>
                <p className="text-[#8E95A5]">Registration Window</p>
                <p className="font-mono text-[#F5F7FA] mt-0.5 tabular-nums">
                  {tournament.registrationStart} → {tournament.registrationDeadline}
                </p>
              </div>
              <div>
                <p className="text-[#8E95A5]">Reward Pool (VP)</p>
                <p className="font-mono text-[#A3FF12] font-bold mt-0.5 tabular-nums">
                  {tournament.rewardPoolPoints || 0} VP
                </p>
              </div>
            </div>

            {/* Rules */}
            <div className="space-y-2.5">
              <h3 className="font-display text-xl font-bold text-[#F5F7FA]">Tournament Rules</h3>
              <ul className="space-y-1.5 text-sm text-[#8E95A5] list-disc pl-5">
                {tournament.rules.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>

            {/* Scoring Config */}
            <div className="space-y-2.5">
              <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
                Scoring Configuration
              </h3>
              <div className="bg-[#0B0C0E] border border-white/8 rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap gap-6 text-xs">
                  <span>
                    Kill Points:{' '}
                    <strong className="font-mono text-[#A3FF12]">
                      +{tournament.scoringConfig.killPoints} / kill
                    </strong>
                  </span>
                  <span>
                    Default Bonus:{' '}
                    <strong className="font-mono text-[#F5F7FA]">
                      +{tournament.scoringConfig.bonusPoints}
                    </strong>
                  </span>
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 pt-2 border-t border-white/6 text-center">
                  {Object.entries(tournament.scoringConfig.placementPoints || {}).map(
                    ([rank, pts]) => (
                      <div key={rank} className="bg-[#13151A] rounded p-2">
                        <p className="text-[10px] text-[#8E95A5]">#{rank}</p>
                        <p className="font-mono text-xs font-bold text-[#F5F7FA] tabular-nums">
                          {pts}
                        </p>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Registration Box */}
          <div className="lg:col-span-4 bg-[#0B0C0E] border border-white/10 rounded-xl p-5 h-fit space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#8E95A5]">Slot Capacity</span>
              <span className="font-mono text-sm font-bold text-[#F5F7FA] tabular-nums">
                {tournament.registeredCount} / {tournament.maxSlots}
              </span>
            </div>
            <div className="w-full h-2 bg-[#1A1D24] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#A3FF12]"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((tournament.registeredCount / tournament.maxSlots) * 100)
                  )}%`,
                }}
              />
            </div>

            {isParticipant ? (
              <div className="space-y-3 pt-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#A3FF12]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>You are registered for this event</span>
                </div>
                <Link
                  to="/matches"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1D24] border border-white/10 text-sm font-semibold text-[#F5F7FA] hover:bg-[#252932]"
                >
                  <Lock className="w-4 h-4 text-[#A3FF12]" />
                  Open My Matches & Room ID
                </Link>
              </div>
            ) : !firebaseUser ? (
              <Link
                to="/auth"
                className="w-full inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47]"
              >
                Sign In to Register
              </Link>
            ) : tournament.status !== 'registration_open' || availableSlots <= 0 ? (
              <p className="text-xs text-[#8E95A5]">
                Registration is currently unavailable ({tournament.status.replace(/_/g, ' ')}).
              </p>
            ) : (
              <div className="space-y-3">
                {tournament.teamFormat !== 'solo' && (
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-[#8E95A5]">
                      Select {tournament.teamFormat.toUpperCase()} Team (Leader only, {requiredTeamSize}{' '}
                      members required)
                    </label>
                    {myTeams.length === 0 ? (
                      <div className="text-xs text-amber-300 space-y-2">
                        <p>
                          You do not lead a {tournament.teamFormat.toUpperCase()} team yet.
                        </p>
                        <Link
                          to="/teams"
                          className="inline-flex items-center gap-1.5 text-[#A3FF12] underline"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Create a Team
                        </Link>
                      </div>
                    ) : (
                      <select
                        value={selectedTeamId}
                        onChange={(e) => setSelectedTeamId(e.target.value)}
                        className="w-full bg-[#13151A] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F7FA]"
                      >
                        {myTeams.map((t) => (
                          <option key={t.id} value={t.id}>
                            [{t.tag}] {t.name} ({t.memberIds.length}/{requiredTeamSize})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  disabled={
                    joining ||
                    (tournament.teamFormat !== 'solo' &&
                      (!selectedTeam || selectedTeam.memberIds.length !== requiredTeamSize))
                  }
                  onClick={handleJoin}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] disabled:opacity-40 cursor-pointer"
                >
                  {joining ? 'Confirming Slot...' : 'Register Free Entry'}
                </button>
              </div>
            )}

            <div className="pt-2 border-t border-white/8 flex items-center gap-2 text-[11px] text-[#8E95A5]">
              <ShieldCheck className="w-4 h-4 text-[#A3FF12] shrink-0" />
              <span>Duplicate entries and overbooking are prevented via atomic database locks.</span>
            </div>
          </div>
        </div>
      </section>

      {/* Match Schedule & Tournament Standings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-xl font-bold text-[#F5F7FA]">Match Schedule</h3>
          {matches.length === 0 ? (
            <p className="text-xs text-[#8E95A5]">Match schedule will be posted by admins soon.</p>
          ) : (
            <div className="divide-y divide-white/6">
              {matches.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#F5F7FA]">
                      Match #{m.matchNumber} · {m.roundName}
                    </p>
                    <p className="text-xs font-mono text-[#8E95A5] tabular-nums">
                      {m.map} · {m.scheduledDate} {m.scheduledTime}
                    </p>
                  </div>
                  <StatusLabel status={m.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
            Tournament Leaderboard
          </h3>
          {standings.length === 0 ? (
            <p className="text-xs text-[#8E95A5]">
              Standings will update automatically after match results are verified.
            </p>
          ) : (
            <div className="divide-y divide-white/6">
              {standings.map((row, idx) => (
                <div key={row.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="truncate">
                    <span className="font-mono text-[#A3FF12] mr-2">#{idx + 1}</span>
                    {row.subjectName}
                  </span>
                  <span className="font-mono font-bold tabular-nums">{row.totalPoints} pts</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Admin Participant List */}
      {isAdmin && (
        <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
            Registered Participants (Admin View)
          </h3>
          {registrations.length === 0 ? (
            <p className="text-xs text-[#8E95A5]">No registrations yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[#8E95A5] border-b border-white/8">
                  <tr>
                    <th className="py-2 pr-4">Slot</th>
                    <th className="py-2 pr-4">Participant / Team</th>
                    <th className="py-2 pr-4">Format</th>
                    <th className="py-2 pr-4">Members</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {registrations.map((reg) => (
                    <tr key={reg.id}>
                      <td className="py-2.5 pr-4 font-mono">#{reg.slotNumber}</td>
                      <td className="py-2.5 pr-4 font-medium text-[#F5F7FA]">
                        {reg.participantName}
                      </td>
                      <td className="py-2.5 pr-4 uppercase">{reg.teamFormat}</td>
                      <td className="py-2.5 pr-4 font-mono">{reg.memberIds.length}</td>
                      <td className="py-2.5">
                        <StatusLabel status={reg.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
