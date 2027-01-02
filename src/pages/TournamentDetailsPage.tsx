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
  SmoothProgressBar,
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
            className="inline-flex px-4 py-2.5 rounded-xl cz-glow-btn text-white font-semibold text-sm transition-all"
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
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-[#7DD3FC] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Tournaments
      </Link>

      {/* Banner Card */}
      <section className="relative cz-glow-card rounded-2xl overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] cz-glow-line" />
        <div className="relative h-52 sm:h-64 bg-[#070E1F]">
          <ImageWithFallback
            src={tournament.bannerUrl}
            alt={tournament.name}
            fallbackTitle={tournament.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060B17] via-[#060B17]/55 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300">
              <span className="font-semibold text-white">
                {tournament.status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
              </span>
              <span aria-hidden="true" className="text-[#38BDF8]/50">·</span>
              <span>{tournament.gameMode}</span>
              <span aria-hidden="true" className="text-[#38BDF8]/50">·</span>
              <span>{teamSizeLabel}</span>
              <span aria-hidden="true" className="text-[#38BDF8]/50">·</span>
              <span className="font-mono font-semibold text-[#F87171]">
                {entryCost > 0 ? `${formatRupees(entryCost)} Entry` : 'Free Entry'}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight text-balance">
              {tournament.name}
            </h2>
          </div>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            {tournament.description && (
              <p className="text-sm text-slate-300 leading-relaxed">{tournament.description}</p>
            )}

            {/* Unified Match Stats Box: Prize Pool, Per Kill, Kill Points, Entry Fee, Mode/Map, Schedule */}
            <div className="rounded-xl cz-glow-inset overflow-hidden">
              <div className="grid grid-cols-2 sm:grid-cols-3 divide-x divide-y divide-[#38BDF8]/12 -ml-px -mt-px">
                <div className="px-4 py-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Prize Pool</p>
                  <p className="font-mono text-base font-bold text-[#7DD3FC] mt-1 tabular-nums">
                    {formatRupees(tournament.rewardPoolPoints || 0)}
                  </p>
                </div>
                <div className="px-4 py-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Per Kill Reward</p>
                  <p className="font-mono text-base font-bold text-white mt-1 tabular-nums">
                    {perKillInr > 0
                      ? `${formatRupees(perKillInr)}/kill`
                      : perKillPoints > 0
                        ? `+${perKillPoints} pts`
                        : 'Standard'}
                  </p>
                </div>
                <div className="px-4 py-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Entry Fee</p>
                  <p className="font-mono text-base font-bold text-[#F87171] mt-1 tabular-nums">
                    {entryCost > 0 ? formatRupees(entryCost) : 'Free'}
                  </p>
                </div>
                <div className="px-4 py-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Kill Points</p>
                  <p className="font-mono text-sm font-bold text-white mt-1 tabular-nums">
                    {perKillPoints > 0 ? `+${perKillPoints} pts / kill` : 'Standard'}
                  </p>
                </div>
                <div className="px-4 py-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Mode &amp; Map</p>
                  <p className="text-sm font-semibold text-white mt-1">
                    {tournament.gameMode} · {tournament.map}
                  </p>
                </div>
                <div className="px-4 py-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Schedule</p>
                  <p className="font-mono text-xs sm:text-sm font-semibold text-white mt-1 tabular-nums">
                    {tournament.matchDate} · {tournament.matchTime}
                  </p>
                </div>
              </div>
            </div>

            {tournament.prizeInfo && (
              <div className="cz-glow-inset rounded-xl p-4 text-xs sm:text-sm text-slate-300">
                <span className="font-semibold text-[#7DD3FC] mr-1.5">Reward Breakdown:</span>
                {tournament.prizeInfo}
              </div>
            )}

            {tournament.rules && tournament.rules.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="font-display text-lg font-bold text-white">Match Rules</h3>
                <ul className="space-y-1.5 text-xs sm:text-sm text-slate-300 list-disc pl-5 leading-relaxed">
                  {tournament.rules.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Join & Room Credentials Panel */}
          <div className="lg:col-span-4 cz-glow-inset rounded-xl p-5 h-fit space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">Slots Filled</span>
              <span className="font-mono text-sm font-bold text-white tabular-nums">
                {tournament.registeredCount} / {tournament.maxSlots}
              </span>
            </div>
            <SmoothProgressBar
              percent={Math.round((tournament.registeredCount / Math.max(1, tournament.maxSlots)) * 100)}
              tone={
                tournament.registeredCount >= tournament.maxSlots
                  ? 'danger'
                  : tournament.registeredCount / Math.max(1, tournament.maxSlots) >= 0.8
                    ? 'warning'
                    : 'primary'
              }
              size="md"
              ariaLabel={`${tournament.registeredCount} of ${tournament.maxSlots} slots filled`}
            />

            {firebaseUser && (
              <div className="flex items-center justify-between text-xs py-2.5 px-3 rounded-lg bg-[#070E1F] border border-[#38BDF8]/20">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Wallet Balance
                </span>
                <span className="font-mono font-bold text-[#7DD3FC] tabular-nums">
                  {formatRupees(currentBalance)}
                </span>
              </div>
            )}

            {isParticipant ? (
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#7DD3FC]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#38BDF8]" />
                  <span>You have joined this tournament</span>
                </div>

                {/* Direct Room ID & Password Unlock Box */}
                {publishedMatchesWithCreds.length > 0 ? (
                  <div className="space-y-2.5">
                    {publishedMatchesWithCreds.map(({ match, creds }) => (
                      <div
                        key={match.id}
                        className="relative overflow-hidden cz-glow-card rounded-xl p-3.5 space-y-2.5"
                      >
                        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-semibold text-[#7DD3FC]">
                            <KeyRound className="w-3.5 h-3.5 text-[#38BDF8]" />
                            Room ID &amp; Password
                          </span>
                          <span className="text-[11px] font-mono text-slate-400">
                            Match #{match.matchNumber}
                          </span>
                        </div>

                        <div className="flex items-center justify-between bg-[#070E1F] border border-[#38BDF8]/20 rounded-lg px-3 py-2">
                          <div>
                            <p className="text-[10px] text-slate-400">Room ID</p>
                            <p className="font-mono text-sm font-bold text-[#7DD3FC]">
                              {creds.roomId}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText('Room ID', creds.roomId)}
                            className="p-2 text-slate-400 hover:text-[#7DD3FC] cursor-pointer"
                            aria-label="Copy Room ID"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between bg-[#070E1F] border border-[#38BDF8]/20 rounded-lg px-3 py-2">
                          <div>
                            <p className="text-[10px] text-slate-400">Password</p>
                            <p className="font-mono text-sm font-bold text-white">
                              {creds.roomPassword}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText('Room Password', creds.roomPassword)}
                            className="p-2 text-slate-400 hover:text-[#7DD3FC] cursor-pointer"
                            aria-label="Copy Room Password"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-[#070E1F] border border-[#38BDF8]/18 rounded-lg p-3 flex items-start gap-2 text-xs text-slate-300">
                    <Lock className="w-4 h-4 text-[#38BDF8]/70 shrink-0 mt-0.5" />
                    <span>
                      Room ID &amp; Password will appear here as soon as the host publishes the match room.
                    </span>
                  </div>
                )}

                <Link
                  to="/matches"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0B1730] border border-[#38BDF8]/25 hover:border-[#38BDF8]/50 text-xs font-semibold text-slate-100 hover:text-white transition-colors"
                >
                  Open My Matches
                </Link>
              </div>
            ) : !firebaseUser ? (
              <Link
                to="/auth"
                className="w-full inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] rounded-xl cz-glow-btn text-white font-semibold text-sm transition-all"
              >
                Sign In to Join
              </Link>
            ) : tournament.status !== 'registration_open' || availableSlots <= 0 ? (
              <p className="text-xs text-slate-400">
                Registration is currently unavailable ({tournament.status.replace(/_/g, ' ')}).
              </p>
            ) : !regWindow.allowed ? (
              <p className="text-xs text-amber-300">
                {regWindow.reason || 'Registration window is closed.'}
              </p>
            ) : (
              <div className="space-y-3">
                {!hasSufficientPoints && (
                  <div className="cz-glow-card-red rounded-xl p-3 space-y-1.5 text-xs">
                    <p className="font-semibold text-[#FCA5A5] flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-[#F87171]" />
                      Insufficient Wallet Balance
                    </p>
                    <p className="text-slate-300">
                      Entry fee is{' '}
                      <strong className="font-mono text-white">{formatRupees(entryCost)}</strong>.
                      Add money to join.
                    </p>
                    <Link
                      to="/wallet"
                      className="inline-block text-[#7DD3FC] font-semibold hover:underline"
                    >
                      Add Money in Wallet →
                    </Link>
                  </div>
                )}

                <button
                  type="button"
                  onClick={openJoinFlow}
                  className="w-full py-3 px-4 min-h-[46px] rounded-xl cz-glow-btn text-white font-semibold text-sm cursor-pointer transition-all"
                >
                  {entryCost > 0
                    ? `Join Tournament · ${formatRupees(entryCost)}`
                    : 'Join Free Tournament'}
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-[#38BDF8]/15 flex items-start gap-2 text-[11px] text-slate-400">
              <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
              <span>
                Wallet deduction, Free Fire UID check, and Room ID access are verified automatically.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Published Winners */}
      {winners.length > 0 && (
        <section className="relative overflow-hidden cz-glow-card rounded-2xl p-5 space-y-3">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            Official Winners
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {winners.map((w) => (
              <div
                key={w.id}
                className="cz-glow-inset rounded-xl p-4 space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-[#7DD3FC]">
                    #{w.placement} Place
                  </span>
                  <span className="font-mono text-xs font-bold text-[#F87171] tabular-nums">
                    +{formatRupees(w.awardedPoints)}
                  </span>
                </div>
                <p className="text-sm font-semibold text-white truncate">
                  {w.participantName}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Match Schedule & Standings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="relative overflow-hidden cz-glow-card rounded-2xl p-5 space-y-3">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
          <h3 className="font-display text-lg font-bold text-white">Match Schedule</h3>
          {matches.length === 0 ? (
            <p className="text-xs text-slate-400">Match schedule will be posted by admins soon.</p>
          ) : (
            <div className="divide-y divide-[#38BDF8]/12">
              {matches.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Match #{m.matchNumber} · {m.roundName}
                    </p>
                    <p className="text-xs font-mono text-slate-400 tabular-nums">
                      {m.map} · {m.scheduledDate} {m.scheduledTime}
                    </p>
                  </div>
                  <StatusLabel status={m.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="relative overflow-hidden cz-glow-card rounded-2xl p-5 space-y-3">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
          <h3 className="font-display text-lg font-bold text-white">
            Leaderboard
          </h3>
          {standings.length === 0 ? (
            <p className="text-xs text-slate-400">
              Standings update automatically after match results are verified.
            </p>
          ) : (
            <div className="divide-y divide-[#38BDF8]/12">
              {standings.map((row, idx) => (
                <div key={row.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="truncate text-slate-100">
                    <span className="font-mono font-semibold text-[#38BDF8] mr-2">#{idx + 1}</span>
                    {row.subjectName}
                  </span>
                  <span className="font-mono font-bold text-[#7DD3FC] tabular-nums">
                    {row.totalPoints} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Admin Participant List */}
      {isAdmin && profile && (
        <section className="relative overflow-hidden cz-glow-card-red rounded-2xl p-5 space-y-3">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line-red" />
          <h3 className="font-display text-lg font-bold text-white">
            Registered Participants
          </h3>
          {registrations.length === 0 ? (
            <p className="text-xs text-slate-400">No registrations yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-[#38BDF8]/18">
                  <tr>
                    <th className="py-2 pr-4">Slot</th>
                    <th className="py-2 pr-4">Player / Team</th>
                    <th className="py-2 pr-4">Free Fire UID / IGN</th>
                    <th className="py-2 pr-4">Entry</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#38BDF8]/12">
                  {registrations.map((reg) => {
                    const approval = reg.approvalStatus || 'approved';
                    return (
                      <tr key={reg.id}>
                        <td className="py-2.5 pr-4 font-mono text-[#7DD3FC]">#{reg.slotNumber}</td>
                        <td className="py-2.5 pr-4 font-medium text-white">
                          {reg.participantName}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-slate-300">
                          {reg.freeFireUid
                            ? `${reg.freeFireUid}${reg.freeFireIgn ? ` · ${reg.freeFireIgn}` : ''}`
                            : '—'}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-slate-200">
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
                              className="px-2.5 py-1 rounded-md cz-glow-btn text-white font-semibold cursor-pointer"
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
                              className="px-2.5 py-1 rounded-md cz-glow-btn-red text-white font-semibold cursor-pointer"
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
          className="fixed inset-0 z-50 bg-[#03060E]/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-modal-title"
        >
          <form
            onSubmit={handleConfirmJoin}
            className="relative overflow-hidden cz-glow-card rounded-t-2xl sm:rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
            <div className="w-10 h-1 rounded-full bg-[#38BDF8]/30 mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="join-modal-title" className="font-display text-xl font-bold text-white">
                  Join {tournament.name}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Confirm entry fee and enter your Free Fire details to unlock Room ID.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                aria-label="Close join dialog"
                className="p-2 rounded-lg bg-[#0B1730] border border-[#38BDF8]/20 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Wallet Deduction Breakdown */}
            <div className="cz-glow-inset rounded-xl p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Wallet Balance</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {formatRupees(currentBalance)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Tournament Entry Fee</span>
                <span className="font-mono font-bold text-[#F87171] tabular-nums">
                  {entryCost > 0 ? `- ${formatRupees(entryCost)}` : 'Free'}
                </span>
              </div>
              <div className="pt-2 border-t border-[#38BDF8]/15 flex items-center justify-between">
                <span className="font-semibold text-slate-200">Balance After Join</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    hasSufficientPoints ? 'text-[#7DD3FC]' : 'text-[#F87171]'
                  }`}
                >
                  {hasSufficientPoints
                    ? formatRupees(currentBalance - entryCost)
                    : 'Insufficient'}
                </span>
              </div>
            </div>

            {!hasSufficientPoints ? (
              <div className="cz-glow-card-red rounded-xl p-4 space-y-2.5 text-xs">
                <p className="font-semibold text-[#FCA5A5]">
                  You need {formatRupees(entryCost - currentBalance)} more in your wallet to join.
                </p>
                <Link
                  to="/wallet"
                  className="w-full inline-flex items-center justify-center py-2.5 px-4 min-h-[44px] rounded-xl cz-glow-btn text-white font-semibold text-xs transition-all"
                >
                  Add Money in Wallet
                </Link>
              </div>
            ) : (
              <>
                {tournament.teamFormat !== 'solo' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-300">
                      Select {tournament.teamFormat.toUpperCase()} Team ({minTeamSize}–{maxTeamSize} members)
                    </label>
                    {myTeams.length === 0 ? (
                      <div className="bg-amber-950/35 border border-amber-400/30 rounded-lg p-3 text-xs text-amber-200 space-y-1.5">
                        <p>Create a {tournament.teamFormat.toUpperCase()} team first to join.</p>
                        <Link
                          to="/teams"
                          className="inline-flex items-center gap-1.5 text-[#7DD3FC] font-semibold underline"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Create Team
                        </Link>
                      </div>
                    ) : (
                      <select
                        value={selectedTeamId}
                        onChange={(e) => setSelectedTeamId(e.target.value)}
                        className="w-full min-h-[44px] cz-glow-input rounded-lg px-3 py-2 text-sm"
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
                    <label className="block text-xs font-medium text-slate-300 mb-1">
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
                      className="w-full min-h-[44px] cz-glow-input rounded-lg px-3.5 py-2.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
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
                      className="w-full min-h-[44px] cz-glow-input rounded-lg px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowJoinModal(false)}
                    disabled={joining}
                    className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0B1730] border border-[#38BDF8]/25 hover:border-[#38BDF8]/50 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer transition-colors"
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
                    className="flex-1 py-2.5 px-4 min-h-[44px] rounded-xl cz-glow-btn text-white font-semibold text-xs sm:text-sm disabled:opacity-40 cursor-pointer transition-all"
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
