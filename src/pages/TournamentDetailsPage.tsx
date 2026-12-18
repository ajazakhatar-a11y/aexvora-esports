import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Coins,
  Copy,
  KeyRound,
  Lock,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { updatePlayerFreeFireId } from '../services/authService';
import { listLeaderboard } from '../services/leaderboardService';
import { getPrivateRoomCredentials, listMatchesForTournament } from '../services/matchService';
import { listMyTeams } from '../services/teamService';
import {
  adminReviewRegistration,
  checkRegistrationWindow,
  checkUserParticipantInTournament,
  getTournamentById,
  joinTournamentAtomic,
  listTournamentRegistrations,
  listTournamentWinners,
} from '../services/tournamentService';
import {
  LeaderboardEntry,
  Match,
  MatchRoomCredentials,
  Registration,
  Team,
  Tournament,
  TournamentWinner,
  VALIDATION_LIMITS,
} from '../types';
import { formatRupees, getErrorMessage } from '../utils/format';
import {
  EmptyState,
  ImageWithFallback,
  SkeletonRows,
  StatusLabel,
} from '../components/common/UIPrimitives';

export const TournamentDetailsPage: React.FC = () => {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const navigate = useNavigate();
  const { firebaseUser, profile, wallet, isVerified, isAdmin, refreshSession } = useAuth();
  const { showToast, confirm } = useToast();

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [roomCredsMap, setRoomCredsMap] = useState<Record<string, MatchRoomCredentials | null>>({});
  const [standings, setStandings] = useState<LeaderboardEntry[]>([]);
  const [winners, setWinners] = useState<TournamentWinner[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [myTeams, setMyTeams] = useState<Team[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [isParticipant, setIsParticipant] = useState(false);
  const [loading, setLoading] = useState(true);

  // Join Tournament Modal state (Wallet Fee + FF UID + FF Username)
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [ffUidInput, setFfUidInput] = useState('');
  const [ffIgnInput, setFfIgnInput] = useState('');
  const [joining, setJoining] = useState(false);

  const loadData = async () => {
    if (!tournamentId) return;
    setLoading(true);
    try {
      const [trn, mtcs, lb, winList] = await Promise.all([
        getTournamentById(tournamentId),
        listMatchesForTournament(tournamentId),
        listLeaderboard('tournament', tournamentId),
        listTournamentWinners(tournamentId),
      ]);
      setTournament(trn);
      setMatches(mtcs);
      setStandings(lb);
      setWinners(winList);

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
          setSelectedTeamId((prev) => prev || eligibleTeams[0].id);
        }

        // Immediately load private Room ID & Password if participant & published
        if (part || isAdmin) {
          const creds: Record<string, MatchRoomCredentials | null> = {};
          await Promise.all(
            mtcs
              .filter((m) => m.roomPublished || isAdmin)
              .map(async (m) => {
                creds[m.id] = await getPrivateRoomCredentials(m.id);
              })
          );
          setRoomCredsMap(creds);
        } else {
          setRoomCredsMap({});
        }

        if (isAdmin) {
          const regs = await listTournamentRegistrations(tournamentId);
          setRegistrations(regs);
        }
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load tournament details.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [tournamentId, firebaseUser?.uid, isAdmin]);

  useEffect(() => {
    if (profile) {
      setFfUidInput((prev) => prev || profile.freeFireUid || '');
      setFfIgnInput((prev) => prev || profile.freeFireIgn || '');
    }
  }, [profile?.uid, profile?.freeFireUid, profile?.freeFireIgn]);

  if (loading) {
    return <SkeletonRows rows={6} />;
  }

  if (!tournament) {
    return (
      <EmptyState
        title="Tournament Not Found"
        description="This tournament may have been removed, is unpublished, or the URL is incorrect."
        action={
          <Link
            to="/"
            className="inline-flex px-4 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-semibold text-sm"
          >
            Back to Home
          </Link>
        }
      />
    );
  }

  const availableSlots = Math.max(0, tournament.maxSlots - tournament.registeredCount);
  const selectedTeam = myTeams.find((t) => t.id === selectedTeamId) || null;
  const defaultTeamSize =
    tournament.teamFormat === 'duo' ? 2 : tournament.teamFormat === 'squad' ? 4 : 1;
  const minTeamSize = Math.max(1, tournament.minTeamSize ?? defaultTeamSize);
  const maxTeamSize = Math.max(minTeamSize, tournament.maxTeamSize ?? defaultTeamSize);
  const entryCost = Math.max(0, tournament.entryCostPoints || 0);
  const currentBalance = wallet?.availablePoints ?? 0;
  const hasSufficientPoints = entryCost === 0 || currentBalance >= entryCost;
  const perKillPoints = tournament.scoringConfig?.killPoints ?? 0;
  const perKillInr = tournament.scoringConfig?.perKillRewardInr ?? 0;
  const regWindow = checkRegistrationWindow(
    tournament.registrationStart,
    tournament.registrationDeadline
  );

  const teamSizeLabel =
    tournament.teamFormat === 'solo'
      ? 'Solo'
      : `${tournament.teamFormat.toUpperCase()} (${minTeamSize}${minTeamSize !== maxTeamSize ? `–${maxTeamSize}` : ''})`;

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`${label} copied.`, 'success');
    } catch {
      showToast(`Unable to copy ${label}.`, 'error');
    }
  };

  const openJoinFlow = () => {
    if (!firebaseUser || !profile) {
      showToast('Sign in to reserve your tournament slot.', 'info');
      navigate('/auth');
      return;
    }
    if (!isVerified) {
      showToast('Please verify your email using the banner above before joining.', 'error');
      return;
    }
    if (profile.status !== 'active') {
      showToast('Your account is currently suspended from tournament play.', 'error');
      return;
    }
    if (!regWindow.allowed) {
      showToast(regWindow.reason || 'Registration window is closed.', 'error');
      return;
    }
    setFfUidInput(profile.freeFireUid || ffUidInput || '');
    setFfIgnInput(profile.freeFireIgn || ffIgnInput || '');
    setShowJoinModal(true);
  };

  const handleConfirmJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;

    const cleanUid = ffUidInput.trim();
    const cleanIgn = ffIgnInput.trim();

    if (cleanUid.length < 5 || cleanUid.length > VALIDATION_LIMITS.FF_UID_MAX) {
      showToast('Enter a valid Free Fire UID (5–24 characters).', 'error');
      return;
    }
    if (cleanIgn.length < 2 || cleanIgn.length > VALIDATION_LIMITS.FF_IGN_MAX) {
      showToast('Enter your Free Fire Username (2–40 characters).', 'error');
      return;
    }
    if (!hasSufficientPoints) {
      showToast(
        `Insufficient wallet balance. You need ${formatRupees(entryCost)}.`,
        'error'
      );
      return;
    }

    setJoining(true);
    try {
      if (cleanIgn !== (profile.freeFireIgn || '') || cleanUid !== (profile.freeFireUid || '')) {
        await updatePlayerFreeFireId(profile.uid, cleanIgn, cleanUid);
      }

      const reg = await joinTournamentAtomic({
        tournamentId: tournament.id,
        user: {
          ...profile,
          freeFireIgn: cleanIgn,
          freeFireUid: cleanUid,
        },
        team: tournament.teamFormat === 'solo' ? null : selectedTeam,
        freeFireIgn: cleanIgn,
        freeFireUid: cleanUid,
      });

      setShowJoinModal(false);
      showToast(
        entryCost > 0
          ? `Paid ${formatRupees(entryCost)} & joined Slot #${reg.slotNumber}!`
          : `Joined Slot #${reg.slotNumber}!`,
        'success'
      );
      await Promise.all([refreshSession(), loadData()]);
    } catch (err) {
      showToast(getErrorMessage(err, 'Unable to join tournament.'), 'error');
    } finally {
      setJoining(false);
    }
  };

  const publishedMatchesWithCreds = matches
    .filter((m) => m.roomPublished && roomCredsMap[m.id])
    .map((m) => ({ match: m, creds: roomCredsMap[m.id]! }));

  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-xs font-semibold text-[#8E95A5] hover:text-[#F5F7FA]"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Tournaments
      </Link>

      {/* Compact Banner Card */}
      <section className="bg-[#13151A] border border-white/10 rounded-xl overflow-hidden">
        <div className="relative h-36 sm:h-48 bg-[#1A1D24]">
          <ImageWithFallback
            src={tournament.bannerUrl}
            alt={tournament.name}
            fallbackTitle={tournament.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#13151A] via-[#13151A]/55 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <StatusLabel status={tournament.status} />
              <span className="text-[#8E95A5]">·</span>
              <span className="text-[#F5F7FA]">{tournament.gameMode}</span>
              <span className="text-[#8E95A5]">·</span>
              <span className="text-[#F5F7FA]">{teamSizeLabel}</span>
              <span className="text-[#8E95A5]">·</span>
              <span className="font-mono text-[#A3FF12] font-semibold">
                {entryCost > 0 ? `${formatRupees(entryCost)} Entry` : 'Free Entry'}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F7FA]">
              {tournament.name}
            </h2>
          </div>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            {tournament.description && (
              <p className="text-sm text-[#8E95A5] leading-relaxed">{tournament.description}</p>
            )}

            {/* Clean Core Info Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 py-4 border-y border-white/8 text-xs">
              <div>
                <p className="text-[#8E95A5]">Mode &amp; Map</p>
                <p className="text-[#F5F7FA] font-semibold mt-0.5">
                  {tournament.gameMode} · {tournament.map}
                </p>
              </div>
              <div>
                <p className="text-[#8E95A5]">Schedule</p>
                <p className="font-mono text-[#F5F7FA] mt-0.5 tabular-nums">
                  {tournament.matchDate} · {tournament.matchTime}
                </p>
              </div>
              <div>
                <p className="text-[#8E95A5]">Entry Fee</p>
                <p className="font-mono text-[#A3FF12] font-bold mt-0.5 tabular-nums">
                  {entryCost > 0 ? formatRupees(entryCost) : 'Free'}
                </p>
              </div>
              <div>
                <p className="text-[#8E95A5]">Prize Pool</p>
                <p className="font-mono text-[#A3FF12] font-bold mt-0.5 tabular-nums">
                  {formatRupees(tournament.rewardPoolPoints || 0)}
                </p>
              </div>
              <div>
                <p className="text-[#8E95A5]">Per Kill</p>
                <p className="font-mono text-[#F5F7FA] font-bold mt-0.5 tabular-nums">
                  {perKillInr > 0
                    ? `${formatRupees(perKillInr)}/Kill`
                    : perKillPoints > 0
                      ? `+${perKillPoints} pts`
                      : 'Standard'}
                </p>
                {perKillInr > 0 && perKillPoints > 0 && (
                  <p className="text-[10px] font-mono text-[#8E95A5]">+{perKillPoints} pts/kill</p>
                )}
              </div>
            </div>

            {tournament.prizeInfo && (
              <div className="bg-[#0B0C0E] border border-white/8 rounded-lg p-3.5 text-xs text-[#8E95A5]">
                <span className="font-semibold text-[#F5F7FA] mr-1.5">Rewards:</span>
                {tournament.prizeInfo}
              </div>
            )}

            {tournament.rules && tournament.rules.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-display text-lg font-bold text-[#F5F7FA]">Match Rules</h3>
                <ul className="space-y-1 text-xs sm:text-sm text-[#8E95A5] list-disc pl-5">
                  {tournament.rules.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Join & Room Credentials Panel */}
          <div className="lg:col-span-4 bg-[#0B0C0E] border border-white/10 rounded-xl p-5 h-fit space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#8E95A5]">Slots Filled</span>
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

            {firebaseUser && (
              <div className="flex items-center justify-between text-xs py-2 px-3 rounded-lg bg-[#13151A] border border-white/8">
                <span className="text-[#8E95A5] flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-[#A3FF12]" />
                  Wallet Balance
                </span>
                <span className="font-mono font-bold text-[#F5F7FA] tabular-nums">
                  {formatRupees(currentBalance)}
                </span>
              </div>
            )}

            {isParticipant ? (
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#A3FF12]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>You have joined this tournament</span>
                </div>

                {/* Direct Room ID & Password Unlock Box */}
                {publishedMatchesWithCreds.length > 0 ? (
                  <div className="space-y-2.5">
                    {publishedMatchesWithCreds.map(({ match, creds }) => (
                      <div
                        key={match.id}
                        className="bg-[#13151A] border border-[#A3FF12]/35 rounded-lg p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-bold text-[#A3FF12]">
                            <KeyRound className="w-3.5 h-3.5" />
                            Room ID &amp; Password
                          </span>
                          <span className="text-[11px] text-[#8E95A5]">
                            Match #{match.matchNumber}
                          </span>
                        </div>

                        <div className="flex items-center justify-between bg-[#0B0C0E] rounded-lg px-3 py-2">
                          <div>
                            <p className="text-[10px] text-[#8E95A5]">Room ID</p>
                            <p className="font-mono text-sm font-bold text-[#A3FF12]">
                              {creds.roomId}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText('Room ID', creds.roomId)}
                            className="p-1.5 text-[#8E95A5] hover:text-white cursor-pointer"
                            aria-label="Copy Room ID"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between bg-[#0B0C0E] rounded-lg px-3 py-2">
                          <div>
                            <p className="text-[10px] text-[#8E95A5]">Password</p>
                            <p className="font-mono text-sm font-bold text-[#F5F7FA]">
                              {creds.roomPassword}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText('Room Password', creds.roomPassword)}
                            className="p-1.5 text-[#8E95A5] hover:text-white cursor-pointer"
                            aria-label="Copy Room Password"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-[#13151A] border border-white/8 rounded-lg p-3 flex items-start gap-2 text-xs text-[#8E95A5]">
                    <Lock className="w-4 h-4 text-[#A3FF12] shrink-0 mt-0.5" />
                    <span>
                      Room ID &amp; Password will appear right here as soon as the host publishes the match room.
                    </span>
                  </div>
                )}

                <Link
                  to="/matches"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1D24] border border-white/10 text-xs font-semibold text-[#F5F7FA] hover:bg-[#252932]"
                >
                  Open My Matches
                </Link>
              </div>
            ) : !firebaseUser ? (
              <Link
                to="/auth"
                className="w-full inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47]"
              >
                Sign In to Join
              </Link>
            ) : tournament.status !== 'registration_open' || availableSlots <= 0 ? (
              <p className="text-xs text-[#8E95A5]">
                Registration is currently unavailable ({tournament.status.replace(/_/g, ' ')}).
              </p>
            ) : !regWindow.allowed ? (
              <p className="text-xs text-amber-300">
                {regWindow.reason || 'Registration window is closed.'}
              </p>
            ) : (
              <div className="space-y-3">
                {!hasSufficientPoints && (
                  <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg p-3 space-y-1.5 text-xs">
                    <p className="font-semibold text-rose-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Insufficient Wallet Balance
                    </p>
                    <p className="text-[#8E95A5]">
                      Entry fee is{' '}
                      <strong className="font-mono text-[#F5F7FA]">{formatRupees(entryCost)}</strong>.
                      Add money to join.
                    </p>
                    <Link
                      to="/wallet"
                      className="inline-block text-[#A3FF12] font-semibold hover:underline"
                    >
                      Add Money in Wallet →
                    </Link>
                  </div>
                )}

                <button
                  type="button"
                  onClick={openJoinFlow}
                  className="w-full py-3 px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] cursor-pointer"
                >
                  {entryCost > 0
                    ? `Join Tournament · ${formatRupees(entryCost)}`
                    : 'Join Free Tournament'}
                </button>
              </div>
            )}

            <div className="pt-2 border-t border-white/8 flex items-center gap-2 text-[11px] text-[#8E95A5]">
              <ShieldCheck className="w-4 h-4 text-[#A3FF12] shrink-0" />
              <span>
                Wallet deduction, Free Fire UID check, and Room ID access are verified automatically.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Published Winners */}
      {winners.length > 0 && (
        <section className="bg-[#13151A] border border-[#A3FF12]/25 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#A3FF12]" />
            Official Tournament Winners
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {winners.map((w) => (
              <div
                key={w.id}
                className="bg-[#0B0C0E] border border-white/8 rounded-lg p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-[#A3FF12]">
                    #{w.placement} Place
                  </span>
                  <span className="font-mono text-xs font-bold text-[#F5F7FA]">
                    +{formatRupees(w.awardedPoints)}
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#F5F7FA] truncate">
                  {w.participantName}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Match Schedule & Standings */}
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
              Standings update automatically after match results are verified.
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
      {isAdmin && profile && (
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
                    <th className="py-2 pr-4">Player / Team</th>
                    <th className="py-2 pr-4">Free Fire UID / IGN</th>
                    <th className="py-2 pr-4">Entry</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {registrations.map((reg) => {
                    const approval = reg.approvalStatus || 'approved';
                    return (
                      <tr key={reg.id}>
                        <td className="py-2.5 pr-4 font-mono">#{reg.slotNumber}</td>
                        <td className="py-2.5 pr-4 font-medium text-[#F5F7FA]">
                          {reg.participantName}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[#8E95A5]">
                          {reg.freeFireUid
                            ? `${reg.freeFireUid}${reg.freeFireIgn ? ` · ${reg.freeFireIgn}` : ''}`
                            : '—'}
                        </td>
                        <td className="py-2.5 pr-4 font-mono">
                          {reg.entryCostPaid ? formatRupees(reg.entryCostPaid) : 'Free'}
                        </td>
                        <td className="py-2.5 pr-4">
                          <StatusLabel status={approval} />
                        </td>
                        <td className="py-2.5 text-right space-x-2">
                          {approval === 'pending' && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await adminReviewRegistration({
                                    registration: reg,
                                    decision: 'approved',
                                    adminUid: profile.uid,
                                  });
                                  showToast('Registration approved.', 'success');
                                  await loadData();
                                } catch (err) {
                                  showToast(
                                    getErrorMessage(err, 'Failed to approve registration.'),
                                    'error'
                                  );
                                }
                              }}
                              className="px-2.5 py-1 rounded bg-[#A3FF12] text-[#0B0C0E] font-bold cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {approval !== 'rejected' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await confirm({
                                  title: 'Reject Registration',
                                  message: `Reject "${reg.participantName}"?${
                                    reg.entryCostPaid
                                      ? ` ${formatRupees(reg.entryCostPaid)} will be refunded automatically.`
                                      : ''
                                  }`,
                                  destructive: true,
                                  confirmLabel: 'Reject',
                                });
                                if (!ok) return;
                                try {
                                  await adminReviewRegistration({
                                    registration: reg,
                                    decision: 'rejected',
                                    adminUid: profile.uid,
                                    reason: 'Rejected by tournament admin',
                                  });
                                  showToast('Registration rejected.', 'info');
                                  await loadData();
                                } catch (err) {
                                  showToast(
                                    getErrorMessage(err, 'Failed to reject registration.'),
                                    'error'
                                  );
                                }
                              }}
                              className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Join Tournament Modal: Wallet Deduction + Free Fire UID & Username -> Room ID Access */}
      {showJoinModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-modal-title"
        >
          <form
            onSubmit={handleConfirmJoin}
            className="bg-[#13151A] border border-white/15 rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="join-modal-title" className="font-display text-xl font-bold text-[#F5F7FA]">
                  Join {tournament.name}
                </h3>
                <p className="text-xs text-[#8E95A5] mt-0.5">
                  Confirm wallet entry fee &amp; enter your Free Fire details to unlock Room ID.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                aria-label="Close join dialog"
                className="p-1.5 rounded-lg bg-[#0B0C0E] text-[#8E95A5] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Wallet Deduction Breakdown */}
            <div className="bg-[#0B0C0E] border border-white/10 rounded-xl p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#8E95A5]">Wallet Balance</span>
                <span className="font-mono font-bold text-[#F5F7FA] tabular-nums">
                  {formatRupees(currentBalance)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#8E95A5]">Tournament Entry Fee</span>
                <span className="font-mono font-bold text-[#A3FF12] tabular-nums">
                  {entryCost > 0 ? `- ${formatRupees(entryCost)}` : 'Free'}
                </span>
              </div>
              <div className="pt-2 border-t border-white/8 flex items-center justify-between">
                <span className="font-semibold text-[#F5F7FA]">Balance After Join</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    hasSufficientPoints ? 'text-[#F5F7FA]' : 'text-rose-400'
                  }`}
                >
                  {hasSufficientPoints
                    ? formatRupees(currentBalance - entryCost)
                    : 'Insufficient'}
                </span>
              </div>
            </div>

            {!hasSufficientPoints ? (
              <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 space-y-2.5 text-xs">
                <p className="font-semibold text-rose-300">
                  You need {formatRupees(entryCost - currentBalance)} more in your wallet to join.
                </p>
                <Link
                  to="/wallet"
                  className="w-full inline-flex items-center justify-center py-2.5 px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-xs hover:bg-[#B8FF47]"
                >
                  Add Money in Wallet
                </Link>
              </div>
            ) : (
              <>
                {tournament.teamFormat !== 'solo' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#8E95A5]">
                      Select {tournament.teamFormat.toUpperCase()} Team ({minTeamSize}–{maxTeamSize} members)
                    </label>
                    {myTeams.length === 0 ? (
                      <div className="bg-[#0B0C0E] border border-amber-500/30 rounded-lg p-3 text-xs text-amber-300 space-y-1.5">
                        <p>Create a {tournament.teamFormat.toUpperCase()} team first to join.</p>
                        <Link
                          to="/teams"
                          className="inline-flex items-center gap-1.5 text-[#A3FF12] font-semibold underline"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Create Team
                        </Link>
                      </div>
                    ) : (
                      <select
                        value={selectedTeamId}
                        onChange={(e) => setSelectedTeamId(e.target.value)}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F7FA]"
                      >
                        {myTeams.map((t) => (
                          <option key={t.id} value={t.id}>
                            [{t.tag}] {t.name} ({t.memberIds.length}/{maxTeamSize})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#8E95A5] mb-1">
                      Free Fire UID
                    </label>
                    <input
                      type="text"
                      required
                      minLength={5}
                      maxLength={VALIDATION_LIMITS.FF_UID_MAX}
                      value={ffUidInput}
                      onChange={(e) => setFfUidInput(e.target.value)}
                      placeholder="e.g. 2149583012"
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#F5F7FA] focus:outline-none focus:border-[#A3FF12]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#8E95A5] mb-1">
                      Free Fire Username (IGN)
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={VALIDATION_LIMITS.FF_IGN_MAX}
                      value={ffIgnInput}
                      onChange={(e) => setFfIgnInput(e.target.value)}
                      placeholder="e.g. ClutchKing_FF"
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-[#F5F7FA] focus:outline-none focus:border-[#A3FF12]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowJoinModal(false)}
                    disabled={joining}
                    className="px-4 py-2.5 rounded-lg bg-[#1A1D24] text-xs font-semibold text-[#F5F7FA] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      joining ||
                      (tournament.teamFormat !== 'solo' &&
                        (!selectedTeam ||
                          selectedTeam.memberIds.length < minTeamSize ||
                          selectedTeam.memberIds.length > maxTeamSize))
                    }
                    className="flex-1 py-2.5 px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-xs sm:text-sm hover:bg-[#B8FF47] disabled:opacity-40 cursor-pointer"
                  >
                    {joining
                      ? 'Joining...'
                      : entryCost > 0
                        ? `Pay ${formatRupees(entryCost)} & Join`
                        : 'Confirm & Join'}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
};
