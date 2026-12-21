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
            className="inline-flex px-4 py-2 rounded-lg bg-[#168BFF] text-white font-semibold text-sm"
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
        className="inline-flex items-center gap-2 text-xs font-semibold text-[#5A7184] hover:text-[#102A43]"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Tournaments
      </Link>

      {/* Compact Banner Card */}
      <section className="cz-glass relative rounded-2xl overflow-hidden shadow-[0_14px_34px_-12px_rgba(16,42,67,0.22)]">
        <div className="absolute inset-x-0 top-0 h-1.5 cz-rainbow-bar z-10" />
        <div className="relative h-48 sm:h-64 bg-[#0F1D35]">
          <ImageWithFallback
            src={tournament.bannerUrl}
            alt={tournament.name}
            fallbackTitle={tournament.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1D35]/90 via-[#0F1D35]/30 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <StatusLabel status={tournament.status} />
              <span className="px-2 py-0.5 rounded-md bg-white/15 border border-white/25 text-white font-semibold backdrop-blur-sm">
                {tournament.gameMode}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#4F46E5]/50 border border-[#A5B4FC]/40 text-white font-semibold backdrop-blur-sm">
                {teamSizeLabel}
              </span>
              <span className="px-2 py-0.5 rounded-md cz-grad-brand font-mono text-white font-bold shadow-sm">
                {entryCost > 0 ? `${formatRupees(entryCost)} Entry` : 'Free Entry'}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white drop-shadow-sm">
              {tournament.name}
            </h2>
          </div>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            {tournament.description && (
              <p className="text-sm text-[#5A7184] leading-relaxed">{tournament.description}</p>
            )}

            {/* Clean Core Info Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 py-4 border-y border-[#DCE9F8] text-xs">
              <div>
                <p className="text-[#5A7184]">Mode &amp; Map</p>
                <p className="text-[#102A43] font-semibold mt-0.5">
                  {tournament.gameMode} · {tournament.map}
                </p>
              </div>
              <div>
                <p className="text-[#5A7184]">Schedule</p>
                <p className="font-mono text-[#102A43] mt-0.5 tabular-nums">
                  {tournament.matchDate} · {tournament.matchTime}
                </p>
              </div>
              <div>
                <p className="text-[#5A7184]">Entry Fee</p>
                <p className="font-mono text-[#168BFF] font-bold mt-0.5 tabular-nums">
                  {entryCost > 0 ? formatRupees(entryCost) : 'Free'}
                </p>
              </div>
              <div>
                <p className="text-[#5A7184]">Prize Pool</p>
                <p className="font-mono text-[#168BFF] font-bold mt-0.5 tabular-nums">
                  {formatRupees(tournament.rewardPoolPoints || 0)}
                </p>
              </div>
              <div>
                <p className="text-[#5A7184]">Per Kill</p>
                <p className="font-mono text-[#102A43] font-bold mt-0.5 tabular-nums">
                  {perKillInr > 0
                    ? `${formatRupees(perKillInr)}/Kill`
                    : perKillPoints > 0
                      ? `+${perKillPoints} pts`
                      : 'Standard'}
                </p>
                {perKillInr > 0 && perKillPoints > 0 && (
                  <p className="text-[10px] font-mono text-[#5A7184]">+{perKillPoints} pts/kill</p>
                )}
              </div>
            </div>

            {tournament.prizeInfo && (
              <div className="bg-[#F4F9FF] border border-[#DCE9F8] rounded-lg p-3.5 text-xs text-[#5A7184]">
                <span className="font-semibold text-[#102A43] mr-1.5">Rewards:</span>
                {tournament.prizeInfo}
              </div>
            )}

            {tournament.rules && tournament.rules.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-display text-lg font-bold text-[#102A43]">Match Rules</h3>
                <ul className="space-y-1 text-xs sm:text-sm text-[#5A7184] list-disc pl-5">
                  {tournament.rules.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Join & Room Credentials Panel */}
          <div className="lg:col-span-4 bg-[#F5F7FF] border border-[#4F46E5]/18 rounded-2xl p-5 h-fit space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#475569]">Slots Filled</span>
              <span className="font-mono text-sm font-extrabold text-[#0F1D35] tabular-nums">
                {tournament.registeredCount} / {tournament.maxSlots}
              </span>
            </div>
            <div className="w-full h-2.5 bg-[#E0E7FF] rounded-full overflow-hidden">
              <div
                className="h-full cz-rainbow-bar"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((tournament.registeredCount / tournament.maxSlots) * 100)
                  )}%`,
                }}
              />
            </div>

            {firebaseUser && (
              <div className="flex items-center justify-between text-xs py-2 px-3 rounded-lg bg-white border border-[#DCE9F8]">
                <span className="text-[#5A7184] flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-[#168BFF]" />
                  Wallet Balance
                </span>
                <span className="font-mono font-bold text-[#102A43] tabular-nums">
                  {formatRupees(currentBalance)}
                </span>
              </div>
            )}

            {isParticipant ? (
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#168BFF]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>You have joined this tournament</span>
                </div>

                {/* Direct Room ID & Password Unlock Box */}
                {publishedMatchesWithCreds.length > 0 ? (
                  <div className="space-y-2.5">
                    {publishedMatchesWithCreds.map(({ match, creds }) => (
                      <div
                        key={match.id}
                        className="bg-white border border-[#60A5FA] rounded-lg p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-bold text-[#168BFF]">
                            <KeyRound className="w-3.5 h-3.5" />
                            Room ID &amp; Password
                          </span>
                          <span className="text-[11px] text-[#5A7184]">
                            Match #{match.matchNumber}
                          </span>
                        </div>

                        <div className="flex items-center justify-between bg-[#F4F9FF] rounded-lg px-3 py-2">
                          <div>
                            <p className="text-[10px] text-[#5A7184]">Room ID</p>
                            <p className="font-mono text-sm font-bold text-[#168BFF]">
                              {creds.roomId}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText('Room ID', creds.roomId)}
                            className="p-1.5 text-[#5A7184] hover:text-[#102A43] cursor-pointer"
                            aria-label="Copy Room ID"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between bg-[#F4F9FF] rounded-lg px-3 py-2">
                          <div>
                            <p className="text-[10px] text-[#5A7184]">Password</p>
                            <p className="font-mono text-sm font-bold text-[#102A43]">
                              {creds.roomPassword}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText('Room Password', creds.roomPassword)}
                            className="p-1.5 text-[#5A7184] hover:text-[#102A43] cursor-pointer"
                            aria-label="Copy Room Password"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-white border border-[#DCE9F8] rounded-lg p-3 flex items-start gap-2 text-xs text-[#5A7184]">
                    <Lock className="w-4 h-4 text-[#168BFF] shrink-0 mt-0.5" />
                    <span>
                      Room ID &amp; Password will appear right here as soon as the host publishes the match room.
                    </span>
                  </div>
                )}

                <Link
                  to="/matches"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#F0F7FF] border border-[#CFE2F7] text-xs font-semibold text-[#102A43] hover:bg-[#E0F2FE]"
                >
                  Open My Matches
                </Link>
              </div>
            ) : !firebaseUser ? (
              <Link
                to="/auth"
                className="w-full inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#168BFF] text-white font-bold text-sm hover:bg-[#0E77E5]"
              >
                Sign In to Join
              </Link>
            ) : tournament.status !== 'registration_open' || availableSlots <= 0 ? (
              <p className="text-xs text-[#5A7184]">
                Registration is currently unavailable ({tournament.status.replace(/_/g, ' ')}).
              </p>
            ) : !regWindow.allowed ? (
              <p className="text-xs text-amber-800">
                {regWindow.reason || 'Registration window is closed.'}
              </p>
            ) : (
              <div className="space-y-3">
                {!hasSufficientPoints && (
                  <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 space-y-1.5 text-xs">
                    <p className="font-semibold text-rose-700 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Insufficient Wallet Balance
                    </p>
                    <p className="text-[#5A7184]">
                      Entry fee is{' '}
                      <strong className="font-mono text-[#102A43]">{formatRupees(entryCost)}</strong>.
                      Add money to join.
                    </p>
                    <Link
                      to="/wallet"
                      className="inline-block text-[#168BFF] font-semibold hover:underline"
                    >
                      Add Money in Wallet →
                    </Link>
                  </div>
                )}

                <button
                  type="button"
                  onClick={openJoinFlow}
                  className="w-full py-3 px-4 rounded-xl cz-grad-brand text-white font-extrabold text-sm hover:opacity-95 shadow-md cursor-pointer transition-all"
                >
                  {entryCost > 0
                    ? `Join Tournament · ${formatRupees(entryCost)}`
                    : 'Join Free Tournament'}
                </button>
              </div>
            )}

            <div className="pt-2 border-t border-[#DCE9F8] flex items-center gap-2 text-[11px] text-[#5A7184]">
              <ShieldCheck className="w-4 h-4 text-[#168BFF] shrink-0" />
              <span>
                Wallet deduction, Free Fire UID check, and Room ID access are verified automatically.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Published Winners */}
      {winners.length > 0 && (
        <section className="bg-white border border-[#93C5FD]/60 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-xl font-bold text-[#102A43] flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#168BFF]" />
            Official Tournament Winners
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {winners.map((w) => (
              <div
                key={w.id}
                className="bg-[#F4F9FF] border border-[#DCE9F8] rounded-lg p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-[#168BFF]">
                    #{w.placement} Place
                  </span>
                  <span className="font-mono text-xs font-bold text-[#102A43]">
                    +{formatRupees(w.awardedPoints)}
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#102A43] truncate">
                  {w.participantName}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Match Schedule & Standings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#DCE9F8] rounded-xl p-5 space-y-3">
          <h3 className="font-display text-xl font-bold text-[#102A43]">Match Schedule</h3>
          {matches.length === 0 ? (
            <p className="text-xs text-[#5A7184]">Match schedule will be posted by admins soon.</p>
          ) : (
            <div className="divide-y divide-[#EBF2FA]">
              {matches.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#102A43]">
                      Match #{m.matchNumber} · {m.roundName}
                    </p>
                    <p className="text-xs font-mono text-[#5A7184] tabular-nums">
                      {m.map} · {m.scheduledDate} {m.scheduledTime}
                    </p>
                  </div>
                  <StatusLabel status={m.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-[#DCE9F8] rounded-xl p-5 space-y-3">
          <h3 className="font-display text-xl font-bold text-[#102A43]">
            Tournament Leaderboard
          </h3>
          {standings.length === 0 ? (
            <p className="text-xs text-[#5A7184]">
              Standings update automatically after match results are verified.
            </p>
          ) : (
            <div className="divide-y divide-[#EBF2FA]">
              {standings.map((row, idx) => (
                <div key={row.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="truncate">
                    <span className="font-mono text-[#168BFF] mr-2">#{idx + 1}</span>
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
        <section className="bg-white border border-[#DCE9F8] rounded-xl p-5 space-y-3">
          <h3 className="font-display text-xl font-bold text-[#102A43]">
            Registered Participants (Admin View)
          </h3>
          {registrations.length === 0 ? (
            <p className="text-xs text-[#5A7184]">No registrations yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[#5A7184] border-b border-[#DCE9F8]">
                  <tr>
                    <th className="py-2 pr-4">Slot</th>
                    <th className="py-2 pr-4">Player / Team</th>
                    <th className="py-2 pr-4">Free Fire UID / IGN</th>
                    <th className="py-2 pr-4">Entry</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBF2FA]">
                  {registrations.map((reg) => {
                    const approval = reg.approvalStatus || 'approved';
                    return (
                      <tr key={reg.id}>
                        <td className="py-2.5 pr-4 font-mono">#{reg.slotNumber}</td>
                        <td className="py-2.5 pr-4 font-medium text-[#102A43]">
                          {reg.participantName}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[#5A7184]">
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
                              className="px-2.5 py-1 rounded bg-[#168BFF] text-white font-bold cursor-pointer"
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
                              className="px-2.5 py-1 rounded bg-rose-100 text-rose-700 font-semibold cursor-pointer"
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
          className="fixed inset-0 z-50 bg-[#102A43]/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-modal-title"
        >
          <form
            onSubmit={handleConfirmJoin}
            className="bg-white border border-[#B6D4F3] rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="join-modal-title" className="font-display text-xl font-bold text-[#102A43]">
                  Join {tournament.name}
                </h3>
                <p className="text-xs text-[#5A7184] mt-0.5">
                  Confirm wallet entry fee &amp; enter your Free Fire details to unlock Room ID.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                aria-label="Close join dialog"
                className="p-1.5 rounded-lg bg-[#F4F9FF] text-[#5A7184] hover:text-[#102A43] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Wallet Deduction Breakdown */}
            <div className="bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#5A7184]">Wallet Balance</span>
                <span className="font-mono font-bold text-[#102A43] tabular-nums">
                  {formatRupees(currentBalance)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5A7184]">Tournament Entry Fee</span>
                <span className="font-mono font-bold text-[#168BFF] tabular-nums">
                  {entryCost > 0 ? `- ${formatRupees(entryCost)}` : 'Free'}
                </span>
              </div>
              <div className="pt-2 border-t border-[#DCE9F8] flex items-center justify-between">
                <span className="font-semibold text-[#102A43]">Balance After Join</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    hasSufficientPoints ? 'text-[#102A43]' : 'text-rose-600'
                  }`}
                >
                  {hasSufficientPoints
                    ? formatRupees(currentBalance - entryCost)
                    : 'Insufficient'}
                </span>
              </div>
            </div>

            {!hasSufficientPoints ? (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-2.5 text-xs">
                <p className="font-semibold text-rose-700">
                  You need {formatRupees(entryCost - currentBalance)} more in your wallet to join.
                </p>
                <Link
                  to="/wallet"
                  className="w-full inline-flex items-center justify-center py-2.5 px-4 rounded-lg bg-[#168BFF] text-white font-bold text-xs hover:bg-[#0E77E5]"
                >
                  Add Money in Wallet
                </Link>
              </div>
            ) : (
              <>
                {tournament.teamFormat !== 'solo' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#5A7184]">
                      Select {tournament.teamFormat.toUpperCase()} Team ({minTeamSize}–{maxTeamSize} members)
                    </label>
                    {myTeams.length === 0 ? (
                      <div className="bg-[#F4F9FF] border border-amber-300 rounded-lg p-3 text-xs text-amber-800 space-y-1.5">
                        <p>Create a {tournament.teamFormat.toUpperCase()} team first to join.</p>
                        <Link
                          to="/teams"
                          className="inline-flex items-center gap-1.5 text-[#168BFF] font-semibold underline"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Create Team
                        </Link>
                      </div>
                    ) : (
                      <select
                        value={selectedTeamId}
                        onChange={(e) => setSelectedTeamId(e.target.value)}
                        className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-sm text-[#102A43]"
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
                    <label className="block text-xs font-medium text-[#5A7184] mb-1">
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
                      className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#102A43] focus:outline-none focus:border-[#168BFF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5A7184] mb-1">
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
                      className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3.5 py-2.5 text-sm text-[#102A43] focus:outline-none focus:border-[#168BFF]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowJoinModal(false)}
                    disabled={joining}
                    className="px-4 py-2.5 rounded-lg bg-[#F0F7FF] text-xs font-semibold text-[#102A43] cursor-pointer"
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
                    className="flex-1 py-2.5 px-4 rounded-lg bg-[#168BFF] text-white font-bold text-xs sm:text-sm hover:bg-[#0E77E5] disabled:opacity-40 cursor-pointer"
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
