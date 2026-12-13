import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Coins,
  KeyRound,
  Megaphone,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  AdminDashboardMetrics,
  adminSetPlayerStatus,
  createAnnouncement,
  deleteAnnouncement,
  fetchAdminDashboardMetrics,
  listAllPlayersForAdmin,
  listAnnouncements,
  writeAdminAuditLog,
} from '../services/adminService';
import {
  recalculateLeaderboardsFromVerifiedResults,
  syncPlayerStatsFromResult,
} from '../services/leaderboardService';
import {
  adminUpdateResultAndVerify,
  createMatch,
  listAllResultsForAdmin,
  listMatches,
  saveRoomCredentials,
  updateMatchStatus,
} from '../services/matchService';
import {
  adminBroadcastNotification,
  adminSendNotification,
} from '../services/notificationService';
import {
  adminResolveDispute,
  adminResolveReport,
  listAllDisputes,
  listAllReports,
} from '../services/supportService';
import {
  DEFAULT_SCORING_CONFIG,
  createTournament,
  deleteTournament,
  listTournaments,
  seedDemonstrationArena,
  updateTournament,
} from '../services/tournamentService';
import { adminAdjustVirtualPoints } from '../services/walletService';
import {
  Announcement,
  AppNotification,
  Match,
  MatchResult,
  ResultDispute,
  ResultStatus,
  SupportReport,
  TeamFormat,
  TicketStatus,
  Tournament,
  TournamentStatus,
  UserProfile,
} from '../types';
import { EmptyState, SkeletonRows, StatusLabel } from '../components/common/UIPrimitives';

type AdminTab =
  | 'tournaments'
  | 'matches'
  | 'results'
  | 'players'
  | 'support'
  | 'comms';

export const AdminDashboardPage: React.FC = () => {
  const { isAdmin, profile, privateAccount, effectiveRole } = useAuth();
  const { showToast, confirm } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>('tournaments');
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [results, setResults] = useState<MatchResult[]>([]);
  const [players, setPlayers] = useState<UserProfile[]>([]);
  const [reports, setReports] = useState<SupportReport[]>([]);
  const [disputes, setDisputes] = useState<ResultDispute[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  // Create tournament form
  const [tName, setTName] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tMode, setTMode] = useState('Battle Royale · Classic');
  const [tFormat, setTFormat] = useState<TeamFormat>('squad');
  const [tMap, setTMap] = useState('Bermuda');
  const [tSlots, setTSlots] = useState(12);
  const [tMatchDate, setTMatchDate] = useState('2026-12-30');
  const [tMatchTime, setTMatchTime] = useState('20:00 UTC');
  const [tKillPts, setTKillPts] = useState(10);
  const [tBonusPts, setTBonusPts] = useState(25);
  const [tRewardPool, setTRewardPool] = useState(2000);
  const [tFeatured, setTFeatured] = useState(true);

  // Match & Room form
  const [mTrnId, setMTrnId] = useState('');
  const [mNum, setMNum] = useState(1);
  const [mRound, setMRound] = useState('Round 1 · Lobby A');
  const [mDate, setMDate] = useState('2026-12-30');
  const [mTime, setMTime] = useState('20:00 UTC');
  const [roomMatchId, setRoomMatchId] = useState('');
  const [roomIdVal, setRoomIdVal] = useState('');
  const [roomPassVal, setRoomPassVal] = useState('');
  const [publishRoomNow, setPublishRoomNow] = useState(true);

  // Result verification edit state
  const [editingResult, setEditingResult] = useState<MatchResult | null>(null);
  const [resKills, setResKills] = useState(0);
  const [resPlacement, setResPlacement] = useState(1);
  const [resBonus, setResBonus] = useState(0);
  const [resStatus, setResStatus] = useState<ResultStatus>('published');
  const [resReason, setResReason] = useState('Verified via match screenshot');

  // Player search & wallet adjustment
  const [playerFilter, setPlayerFilter] = useState('');
  const [vpTargetUid, setVpTargetUid] = useState('');
  const [vpAmount, setVpAmount] = useState(100);
  const [vpDesc, setVpDesc] = useState('Tournament placement reward');

  // Support response state
  const [responseTextMap, setResponseTextMap] = useState<Record<string, string>>({});

  // Announcements & notifications
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'high'>('normal');
  const [ntfTargetUid, setNtfTargetUid] = useState('ALL');
  const [ntfType, setNtfType] = useState<AppNotification['type']>('announcement');
  const [ntfTitle, setNtfTitle] = useState('');
  const [ntfMsg, setNtfMsg] = useState('');

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [m, trns, mtcs, resList, plList, repList, dspList, annList] = await Promise.all([
        fetchAdminDashboardMetrics(),
        listTournaments(60),
        listMatches(60),
        listAllResultsForAdmin(60),
        listAllPlayersForAdmin(80),
        listAllReports(50),
        listAllDisputes(50),
        listAnnouncements(false),
      ]);
      setMetrics(m);
      setTournaments(trns);
      setMatches(mtcs);
      setResults(resList);
      setPlayers(plList);
      setReports(repList);
      setDisputes(dspList);
      setAnnouncements(annList);
      if (trns.length > 0 && !mTrnId) setMTrnId(trns[0].id);
      if (mtcs.length > 0 && !roomMatchId) setRoomMatchId(mtcs[0].id);
      if (plList.length > 0 && !vpTargetUid) setVpTargetUid(plList[0].uid);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAdminData();
    }
  }, [isAdmin]);

  if (!isAdmin || !profile) {
    return (
      <EmptyState
        title="Administrator Access Required"
        description="This area is restricted to verified AEXVORA ESPORTS administrators."
        action={
          <Link
            to="/"
            className="inline-flex px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm"
          >
            Return to Home
          </Link>
        }
      />
    );
  }

  const logAction = async (action: string, targetType: string, targetId: string, details: string) => {
    await writeAdminAuditLog({
      actorId: profile.uid,
      actorEmail: privateAccount?.email || 'admin',
      actorRole: effectiveRole === 'super_admin' ? 'super_admin' : 'admin',
      action,
      targetType,
      targetId,
      details,
    });
  };

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = await createTournament(profile.uid, {
        name: tName,
        description: tDesc || 'Free Fire community tournament hosted on AEXVORA ESPORTS.',
        game: 'Free Fire',
        gameMode: tMode,
        teamFormat: tFormat,
        map: tMap,
        maxSlots: tSlots,
        registrationStart: new Date().toISOString().slice(0, 10),
        registrationDeadline: tMatchDate,
        matchDate: tMatchDate,
        matchTime: tMatchTime,
        rules: [
          'Valid Free Fire UID must be linked in player profile.',
          'No emulators or unauthorized scripts.',
          'Screenshots required for result verification.',
        ],
        scoringConfig: {
          ...DEFAULT_SCORING_CONFIG,
          killPoints: tKillPts,
          bonusPoints: tBonusPts,
        },
        rewardPoolPoints: tRewardPool,
        status: 'registration_open',
        featured: tFeatured,
      });
      await logAction('create_tournament', 'tournament', id, `Created ${tName}`);
      setTName('');
      setTDesc('');
      showToast('Tournament created and published.', 'success');
      await loadAdminData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create tournament.', 'error');
    }
  };

  const handleScheduleMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trn = tournaments.find((t) => t.id === mTrnId);
    if (!trn) return;
    try {
      const id = await createMatch({
        tournamentId: trn.id,
        tournamentName: trn.name,
        matchNumber: mNum,
        roundName: mRound,
        map: trn.map,
        scheduledDate: mDate,
        scheduledTime: mTime,
      });
      await logAction('create_match', 'match', id, `Scheduled Match #${mNum} for ${trn.name}`);
      showToast('Match scheduled.', 'success');
      await loadAdminData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to schedule match.', 'error');
    }
  };

  const handleSaveRoomCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomMatchId) return;
    try {
      await saveRoomCredentials(roomMatchId, profile.uid, {
        roomId: roomIdVal,
        roomPassword: roomPassVal,
        publishNow: publishRoomNow,
      });
      await logAction(
        'update_room_credentials',
        'match',
        roomMatchId,
        `Room credentials updated (published=${publishRoomNow})`
      );
      showToast(
        publishRoomNow
          ? 'Room ID & password saved and released to registered players.'
          : 'Room credentials saved privately (not yet published).',
        'success'
      );
      await loadAdminData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save room details.', 'error');
    }
  };

  const handleVerifyAndPublishResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingResult) return;
    const trn = tournaments.find((t) => t.id === editingResult.tournamentId);
    const config = trn?.scoringConfig || DEFAULT_SCORING_CONFIG;

    try {
      const updated = await adminUpdateResultAndVerify({
        result: editingResult,
        adminUid: profile.uid,
        kills: resKills,
        placement: resPlacement,
        bonusPoints: resBonus,
        scoringConfig: config,
        nextStatus: resStatus,
        reason: resReason,
      });
      await recalculateLeaderboardsFromVerifiedResults();
      await syncPlayerStatsFromResult(
        updated.submittedBy,
        updated.kills,
        updated.totalPoints,
        updated.placement === 1
      );
      await logAction(
        'verify_result',
        'result',
        updated.id,
        `Set status=${resStatus}, totalPoints=${updated.totalPoints} (${resReason})`
      );
      setEditingResult(null);
      showToast('Result updated & leaderboard synchronized.', 'success');
      await loadAdminData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update result.', 'error');
    }
  };

  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vpTargetUid) return;
    try {
      const bal = await adminAdjustVirtualPoints({
        targetUid: vpTargetUid,
        adminUid: profile.uid,
        amount: vpAmount,
        type: 'admin_adjustment',
        description: vpDesc,
      });
      await logAction(
        'adjust_virtual_points',
        'virtualWallet',
        vpTargetUid,
        `Adjusted ${vpAmount} VP (${vpDesc}). Balance=${bal}`
      );
      showToast(`Virtual wallet updated. New balance: ${bal} VP`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to adjust points.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">Admin Dashboard</h2>
          <p className="text-xs text-[#8E95A5] mt-1">
            Tournament operations, match rooms, result verification, players, and support
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await seedDemonstrationArena(profile);
              showToast('Demo arena records refreshed.', 'success');
              await loadAdminData();
            }}
            className="px-3.5 py-2 rounded-lg bg-[#1A1D24] border border-white/10 text-xs font-semibold text-[#F5F7FA] hover:bg-[#252932] cursor-pointer"
          >
            Seed Demo Arena
          </button>
          <button
            type="button"
            onClick={() => loadAdminData()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1A1D24] border border-white/10 text-xs font-semibold text-[#F5F7FA] hover:bg-[#252932] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#A3FF12]" />
            Refresh
          </button>
        </div>
      </div>

      {/* 9 Admin KPI Cards */}
      {metrics && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { label: 'Total Players', val: metrics.totalPlayers },
            { label: 'Active Players', val: metrics.activePlayers },
            { label: 'Total Tournaments', val: metrics.totalTournaments },
            { label: 'Upcoming / Open', val: metrics.upcomingTournaments },
            { label: 'Live Tournaments', val: metrics.liveTournaments },
            { label: 'Completed', val: metrics.completedTournaments },
            { label: 'Total Matches', val: metrics.totalMatches },
            { label: 'Pending Results', val: metrics.pendingResults },
            { label: 'Pending Disputes', val: metrics.pendingDisputes },
          ].map((k) => (
            <div
              key={k.label}
              className="bg-[#13151A] border border-white/8 rounded-xl p-4 space-y-1"
            >
              <p className="text-[11px] text-[#8E95A5]">{k.label}</p>
              <p className="font-mono text-2xl font-bold text-[#F5F7FA] tabular-nums">
                {k.val}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#13151A] border border-white/8 rounded-lg overflow-x-auto">
        {(
          [
            { id: 'tournaments', label: 'Tournaments' },
            { id: 'matches', label: 'Matches & Rooms' },
            { id: 'results', label: 'Results & Scoring' },
            { id: 'players', label: 'Players & Wallet' },
            { id: 'support', label: 'Support & Disputes' },
            { id: 'comms', label: 'Announcements & Alerts' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#A3FF12] text-[#0B0C0E]'
                : 'text-[#8E95A5] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonRows rows={6} />
      ) : (
        <>
          {/* TAB 1: TOURNAMENTS */}
          {activeTab === 'tournaments' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateTournament}
                className="lg:col-span-5 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3 h-fit"
              >
                <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
                  Create Tournament
                </h3>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="Tournament Name"
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  value={tDesc}
                  onChange={(e) => setTDesc(e.target.value)}
                  placeholder="Description & format overview"
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={tFormat}
                    onChange={(e) => setTFormat(e.target.value as TeamFormat)}
                    className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="solo">Solo</option>
                    <option value="duo">Duo</option>
                    <option value="squad">Squad</option>
                  </select>
                  <select
                    value={tMap}
                    onChange={(e) => setTMap(e.target.value)}
                    className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="Bermuda">Bermuda</option>
                    <option value="Purgatory">Purgatory</option>
                    <option value="Kalahari">Kalahari</option>
                    <option value="Arena">Arena</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={tMode}
                    onChange={(e) => setTMode(e.target.value)}
                    placeholder="Game Mode"
                    className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={2}
                    max={200}
                    value={tSlots}
                    onChange={(e) => setTSlots(Number(e.target.value))}
                    placeholder="Max Slots"
                    className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="date"
                    value={tMatchDate}
                    onChange={(e) => setTMatchDate(e.target.value)}
                    className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                  <input
                    type="text"
                    value={tMatchTime}
                    onChange={(e) => setTMatchTime(e.target.value)}
                    placeholder="20:00 UTC"
                    className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-[#8E95A5]">Kill Pts</label>
                    <input
                      type="number"
                      min={0}
                      value={tKillPts}
                      onChange={(e) => setTKillPts(Number(e.target.value))}
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-2.5 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#8E95A5]">Bonus Pts</label>
                    <input
                      type="number"
                      min={0}
                      value={tBonusPts}
                      onChange={(e) => setTBonusPts(Number(e.target.value))}
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-2.5 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#8E95A5]">Reward VP</label>
                    <input
                      type="number"
                      min={0}
                      value={tRewardPool}
                      onChange={(e) => setTRewardPool(Number(e.target.value))}
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-2.5 py-1.5 text-sm font-mono"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-[#8E95A5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tFeatured}
                    onChange={(e) => setTFeatured(e.target.checked)}
                    className="accent-[#A3FF12]"
                  />
                  Feature on Home Dashboard
                </label>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create & Publish Tournament
                </button>
              </form>

              <div className="lg:col-span-7 bg-[#13151A] border border-white/8 rounded-xl divide-y divide-white/6">
                {tournaments.map((t) => (
                  <div
                    key={t.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <Link
                        to={`/tournaments/${t.id}`}
                        className="text-sm font-semibold text-[#F5F7FA] hover:text-[#A3FF12] truncate block"
                      >
                        {t.name}
                      </Link>
                      <p className="text-xs text-[#8E95A5] font-mono tabular-nums mt-0.5">
                        {t.teamFormat.toUpperCase()} · {t.registeredCount}/{t.maxSlots} slots ·{' '}
                        {t.matchDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={t.status}
                        onChange={async (e) => {
                          const next = e.target.value as TournamentStatus;
                          await updateTournament(t.id, { status: next });
                          await logAction('update_tournament_status', 'tournament', t.id, next);
                          showToast(`Status updated to ${next}.`, 'success');
                          await loadAdminData();
                        }}
                        className="bg-[#0B0C0E] border border-white/10 rounded px-2 py-1 text-xs text-[#F5F7FA]"
                      >
                        <option value="upcoming">Upcoming</option>
                        <option value="registration_open">Registration Open</option>
                        <option value="registration_closed">Registration Closed</option>
                        <option value="live">Live</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirm({
                            title: 'Delete Tournament',
                            message: `Permanently delete "${t.name}"?`,
                            destructive: true,
                            confirmLabel: 'Delete',
                          });
                          if (!ok) return;
                          await deleteTournament(t.id);
                          await logAction('delete_tournament', 'tournament', t.id, t.name);
                          showToast('Tournament deleted.', 'info');
                          await loadAdminData();
                        }}
                        className="p-1.5 rounded text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        aria-label="Delete tournament"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: MATCHES & ROOMS */}
          {activeTab === 'matches' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-6">
                <form
                  onSubmit={handleScheduleMatch}
                  className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3"
                >
                  <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
                    Schedule Match
                  </h3>
                  <select
                    value={mTrnId}
                    onChange={(e) => setMTrnId(e.target.value)}
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  >
                    {tournaments.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min={1}
                      value={mNum}
                      onChange={(e) => setMNum(Number(e.target.value))}
                      placeholder="Match #"
                      className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                    <input
                      type="text"
                      value={mRound}
                      onChange={(e) => setMRound(e.target.value)}
                      placeholder="Round Name"
                      className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="date"
                      value={mDate}
                      onChange={(e) => setMDate(e.target.value)}
                      className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                    <input
                      type="text"
                      value={mTime}
                      onChange={(e) => setMTime(e.target.value)}
                      placeholder="20:00 UTC"
                      className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] cursor-pointer"
                  >
                    Create Match Lobby
                  </button>
                </form>

                <form
                  onSubmit={handleSaveRoomCredentials}
                  className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3"
                >
                  <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#A3FF12]" />
                    Room ID & Password
                  </h3>
                  <select
                    value={roomMatchId}
                    onChange={(e) => setRoomMatchId(e.target.value)}
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  >
                    {matches.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.tournamentName} · Match #{m.matchNumber}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={roomIdVal}
                      onChange={(e) => setRoomIdVal(e.target.value)}
                      placeholder="Room ID"
                      className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                    <input
                      type="text"
                      required
                      value={roomPassVal}
                      onChange={(e) => setRoomPassVal(e.target.value)}
                      placeholder="Password"
                      className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#8E95A5] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={publishRoomNow}
                      onChange={(e) => setPublishRoomNow(e.target.checked)}
                      className="accent-[#A3FF12]"
                    />
                    Publish immediately to verified participants
                  </label>
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-[#1A1D24] border border-[#A3FF12]/40 text-[#A3FF12] font-bold text-sm hover:bg-[#252932] cursor-pointer"
                  >
                    Save Private Room Credentials
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-[#13151A] border border-white/8 rounded-xl divide-y divide-white/6">
                {matches.map((m) => (
                  <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#F5F7FA]">
                        {m.tournamentName} · Match #{m.matchNumber}
                      </p>
                      <p className="text-xs font-mono text-[#8E95A5]">
                        {m.roundName} · {m.scheduledDate} {m.scheduledTime} ·{' '}
                        {m.roomPublished ? 'Room Published' : 'Room Sealed'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateMatchStatus(m.id, { roomPublished: !m.roomPublished });
                          await loadAdminData();
                        }}
                        className="px-2.5 py-1 rounded bg-[#1A1D24] text-xs text-[#F5F7FA] cursor-pointer"
                      >
                        {m.roomPublished ? 'Hide Room' : 'Publish Room'}
                      </button>
                      <select
                        value={m.status}
                        onChange={async (e) => {
                          await updateMatchStatus(m.id, {
                            status: e.target.value as Match['status'],
                          });
                          await loadAdminData();
                        }}
                        className="bg-[#0B0C0E] border border-white/10 rounded px-2 py-1 text-xs"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="live">Live</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: RESULTS & SCORING */}
          {activeTab === 'results' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    const count = await recalculateLeaderboardsFromVerifiedResults();
                    showToast(`Recalculated ${count} leaderboard entries.`, 'success');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Recalculate All Leaderboards
                </button>
              </div>

              {editingResult && (
                <form
                  onSubmit={handleVerifyAndPublishResult}
                  className="bg-[#13151A] border border-[#A3FF12]/30 rounded-xl p-5 space-y-4"
                >
                  <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
                    Verify & Score: {editingResult.participantName}
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="text-xs text-[#8E95A5]">Kills</label>
                      <input
                        type="number"
                        min={0}
                        value={resKills}
                        onChange={(e) => setResKills(Number(e.target.value))}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-[#8E95A5]">Placement #</label>
                      <input
                        type="number"
                        min={1}
                        value={resPlacement}
                        onChange={(e) => setResPlacement(Number(e.target.value))}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-[#8E95A5]">Bonus Points</label>
                      <input
                        type="number"
                        min={0}
                        value={resBonus}
                        onChange={(e) => setResBonus(Number(e.target.value))}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-[#8E95A5]">Next Status</label>
                      <select
                        value={resStatus}
                        onChange={(e) => setResStatus(e.target.value as ResultStatus)}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded px-3 py-2 text-sm"
                      >
                        <option value="under_review">Under Review</option>
                        <option value="verified">Verified</option>
                        <option value="published">Published</option>
                        <option value="disputed">Disputed</option>
                      </select>
                    </div>
                  </div>
                  <input
                    type="text"
                    required
                    value={resReason}
                    onChange={(e) => setResReason(e.target.value)}
                    placeholder="Audit reason for verification or score correction"
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded px-3 py-2 text-sm"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingResult(null)}
                      className="px-4 py-2 rounded bg-[#1A1D24] text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold cursor-pointer"
                    >
                      Save & Update Leaderboard
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-[#13151A] border border-white/8 rounded-xl divide-y divide-white/6">
                {results.length === 0 ? (
                  <p className="p-6 text-xs text-[#8E95A5]">No match results submitted yet.</p>
                ) : (
                  results.map((r) => (
                    <div
                      key={r.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#F5F7FA]">
                          {r.participantName} · {r.tournamentName}
                        </p>
                        <p className="text-xs font-mono text-[#8E95A5] tabular-nums">
                          Rank #{r.placement} · {r.kills} Kills · {r.totalPoints} Total Pts ·{' '}
                          {r.scoreHistory.length} edits
                        </p>
                        {r.screenshotUrl && (
                          <a
                            href={r.screenshotUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-[#A3FF12] underline mt-1 inline-block"
                          >
                            Inspect Screenshot
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusLabel status={r.status} />
                        <button
                          type="button"
                          onClick={() => {
                            setEditingResult(r);
                            setResKills(r.kills);
                            setResPlacement(r.placement);
                            setResBonus(r.bonusPoints);
                            setResStatus('published');
                          }}
                          className="px-3 py-1.5 rounded bg-[#1A1D24] text-xs font-semibold text-[#F5F7FA] hover:bg-[#252932] cursor-pointer"
                        >
                          Verify / Score
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: PLAYERS & VIRTUAL WALLET */}
          {activeTab === 'players' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleAdjustPoints}
                className="lg:col-span-4 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3 h-fit"
              >
                <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                  <Coins className="w-4 h-4 text-[#A3FF12]" />
                  Adjust Virtual Points
                </h3>
                <select
                  value={vpTargetUid}
                  onChange={(e) => setVpTargetUid(e.target.value)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                >
                  {players.map((p) => (
                    <option key={p.uid} value={p.uid}>
                      @{p.username} ({p.fullName})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  value={vpAmount}
                  onChange={(e) => setVpAmount(Number(e.target.value))}
                  placeholder="Points (+ or -)"
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                />
                <input
                  type="text"
                  required
                  value={vpDesc}
                  onChange={(e) => setVpDesc(e.target.value)}
                  placeholder="Audit description"
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm cursor-pointer"
                >
                  Apply Wallet Transaction
                </button>
              </form>

              <div className="lg:col-span-8 space-y-3">
                <input
                  type="search"
                  value={playerFilter}
                  onChange={(e) => setPlayerFilter(e.target.value)}
                  placeholder="Search players by username, full name, or Free Fire IGN..."
                  className="w-full bg-[#13151A] border border-white/10 rounded-lg px-4 py-2.5 text-sm"
                />
                <div className="bg-[#13151A] border border-white/8 rounded-xl divide-y divide-white/6">
                  {players
                    .filter(
                      (p) =>
                        !playerFilter.trim() ||
                        p.username.toLowerCase().includes(playerFilter.toLowerCase()) ||
                        p.fullName.toLowerCase().includes(playerFilter.toLowerCase()) ||
                        (p.freeFireIgn || '').toLowerCase().includes(playerFilter.toLowerCase())
                    )
                    .map((p) => (
                      <div
                        key={p.uid}
                        className="p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F5F7FA] truncate">
                            @{p.username} · {p.fullName}
                          </p>
                          <p className="text-xs font-mono text-[#8E95A5]">
                            FF IGN: {p.freeFireIgn || '—'} · UID: {p.freeFireUid || '—'} · Role:{' '}
                            {p.role}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <StatusLabel status={p.status} />
                          {p.role === 'player' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const nextStatus =
                                  p.status === 'active' ? 'suspended' : 'active';
                                await adminSetPlayerStatus(p.uid, nextStatus);
                                await logAction(
                                  'set_player_status',
                                  'user',
                                  p.uid,
                                  `Status changed to ${nextStatus}`
                                );
                                showToast(`Account ${nextStatus}.`, 'info');
                                await loadAdminData();
                              }}
                              className="px-3 py-1.5 rounded bg-[#1A1D24] text-xs font-semibold hover:bg-[#252932] cursor-pointer"
                            >
                              {p.status === 'active' ? 'Suspend' : 'Reactivate'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: SUPPORT & DISPUTES */}
          {activeTab === 'support' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#13151A] border border-white/8 rounded-xl divide-y divide-white/6">
                <div className="p-4 border-b border-white/8">
                  <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
                    Support Tickets ({reports.length})
                  </h3>
                </div>
                {reports.map((rep) => (
                  <div key={rep.id} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#F5F7FA]">
                        {rep.subject} (@{rep.username})
                      </p>
                      <StatusLabel status={rep.status} />
                    </div>
                    <p className="text-xs text-[#8E95A5]">{rep.description}</p>
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={responseTextMap[rep.id] ?? rep.adminResponse ?? ''}
                        onChange={(e) =>
                          setResponseTextMap((m) => ({ ...m, [rep.id]: e.target.value }))
                        }
                        placeholder="Admin response..."
                        className="flex-1 bg-[#0B0C0E] border border-white/10 rounded px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await adminResolveReport({
                            reportId: rep.id,
                            adminUid: profile.uid,
                            status: 'resolved' as TicketStatus,
                            adminResponse: responseTextMap[rep.id] || 'Resolved by administration.',
                          });
                          await logAction('resolve_report', 'report', rep.id, 'Marked resolved');
                          showToast('Report resolved.', 'success');
                          await loadAdminData();
                        }}
                        className="px-3 py-1.5 rounded bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold cursor-pointer"
                      >
                        Resolve
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-[#13151A] border border-white/8 rounded-xl divide-y divide-white/6">
                <div className="p-4 border-b border-white/8">
                  <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                    Result Disputes ({disputes.length})
                  </h3>
                </div>
                {disputes.map((dsp) => (
                  <div key={dsp.id} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#F5F7FA]">
                        @{dsp.username} · Result {dsp.resultId}
                      </p>
                      <StatusLabel status={dsp.status} />
                    </div>
                    <p className="text-xs text-[#8E95A5]">{dsp.reason}</p>
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={responseTextMap[dsp.id] ?? dsp.resolutionNote ?? ''}
                        onChange={(e) =>
                          setResponseTextMap((m) => ({ ...m, [dsp.id]: e.target.value }))
                        }
                        placeholder="Resolution note..."
                        className="flex-1 bg-[#0B0C0E] border border-white/10 rounded px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await adminResolveDispute({
                            disputeId: dsp.id,
                            adminUid: profile.uid,
                            status: 'resolved',
                            resolutionNote: responseTextMap[dsp.id] || 'Reviewed and resolved.',
                          });
                          await logAction('resolve_dispute', 'dispute', dsp.id, 'Marked resolved');
                          showToast('Dispute resolved.', 'success');
                          await loadAdminData();
                        }}
                        className="px-3 py-1.5 rounded bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold cursor-pointer"
                      >
                        Resolve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 6: ANNOUNCEMENTS & NOTIFICATIONS */}
          {activeTab === 'comms' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const id = await createAnnouncement({
                    authorId: profile.uid,
                    authorName: profile.fullName,
                    title: annTitle,
                    body: annBody,
                    priority: annPriority,
                  });
                  await logAction('create_announcement', 'announcement', id, annTitle);
                  setAnnTitle('');
                  setAnnBody('');
                  showToast('Announcement published.', 'success');
                  await loadAdminData();
                }}
                className="lg:col-span-5 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3 h-fit"
              >
                <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#A3FF12]" />
                  Publish Announcement
                </h3>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Announcement Title"
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                />
                <textarea
                  required
                  rows={3}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Details for players..."
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg p-3 text-sm"
                />
                <select
                  value={annPriority}
                  onChange={(e) => setAnnPriority(e.target.value as 'normal' | 'high')}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="normal">Normal Priority</option>
                  <option value="high">High Priority</option>
                </select>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm cursor-pointer"
                >
                  Publish Announcement
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (ntfTargetUid === 'ALL') {
                    const count = await adminBroadcastNotification({
                      type: ntfType,
                      title: ntfTitle,
                      message: ntfMsg,
                    });
                    await logAction(
                      'broadcast_notification',
                      'notification',
                      'ALL',
                      `Broadcasted to ${count} active players`
                    );
                    showToast(`Sent notification to ${count} active players.`, 'success');
                  } else {
                    const nid = await adminSendNotification({
                      userId: ntfTargetUid,
                      type: ntfType,
                      title: ntfTitle,
                      message: ntfMsg,
                    });
                    await logAction('send_notification', 'notification', nid, ntfTitle);
                    showToast('Targeted notification sent.', 'success');
                  }
                  setNtfTitle('');
                  setNtfMsg('');
                }}
                className="lg:col-span-7 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3"
              >
                <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#A3FF12]" />
                  Send Player Notifications
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={ntfTargetUid}
                    onChange={(e) => setNtfTargetUid(e.target.value)}
                    className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="ALL">All Active Players (Broadcast)</option>
                    {players.map((p) => (
                      <option key={p.uid} value={p.uid}>
                        @{p.username}
                      </option>
                    ))}
                  </select>
                  <select
                    value={ntfType}
                    onChange={(e) => setNtfType(e.target.value as AppNotification['type'])}
                    className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="announcement">Announcement</option>
                    <option value="reminder">Tournament Reminder</option>
                    <option value="room_published">Room Details Published</option>
                    <option value="results">Result Announcement</option>
                    <option value="schedule_change">Schedule Change</option>
                    <option value="cancellation">Tournament Cancellation</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={ntfTitle}
                  onChange={(e) => setNtfTitle(e.target.value)}
                  placeholder="Notification Title"
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                />
                <textarea
                  required
                  rows={2}
                  value={ntfMsg}
                  onChange={(e) => setNtfMsg(e.target.value)}
                  placeholder="Notification message..."
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg p-3 text-sm"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#1A1D24] border border-[#A3FF12]/40 text-[#A3FF12] font-bold text-sm cursor-pointer"
                >
                  Dispatch Notification
                </button>

                <div className="pt-4 border-t border-white/8 space-y-2">
                  <p className="text-xs font-semibold text-[#8E95A5]">Active Announcements</p>
                  {announcements.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-2 text-xs py-1"
                    >
                      <span className="truncate">{a.title}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteAnnouncement(a.id);
                          await loadAdminData();
                        }}
                        className="text-rose-400 hover:underline cursor-pointer shrink-0"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
};
