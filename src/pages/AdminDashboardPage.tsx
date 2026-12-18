import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crosshair,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  History,
  KeyRound,
  Lock,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  AdminDashboardMetrics,
  adminSetPlayerStatus,
  computeAdminMetricsFromLists,
  createAnnouncement,
  deleteAnnouncement,
  fetchAdminDashboardMetrics,
  listAdminAuditLogs,
  listAllPlayersForAdmin,
  listAnnouncements,
  writeAdminAuditLog,
} from '../services/adminService';
import {
  adminReviewKillRewardRequest,
  listKillRewardRequests,
  subscribeKillRewardRequests,
} from '../services/killRewardService';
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
  TOURNAMENT_BANNERS,
  adminCancelTournamentWithRefunds,
  adminPublishTournamentWinner,
  adminReviewRegistration,
  createTournament,
  deleteTournament,
  listAllTournamentsForAdmin,
  listTournamentRegistrations,
  listTournamentWinners,
  seedDemonstrationArena,
  updateTournament,
} from '../services/tournamentService';
import {
  adminAdjustVirtualPoints,
  adminListAllWallets,
  adminReviewWalletTransaction,
  isExternalHttpsUrl,
  isSafeImageUrl,
  isSuspiciousTransaction,
  listAllWalletTransactions,
} from '../services/walletService';
import {
  AdminAuditLog,
  Announcement,
  AppNotification,
  KillRewardRequest,
  KillRewardStatus,
  Match,
  MatchResult,
  Registration,
  ResultDispute,
  ResultStatus,
  SupportReport,
  TeamFormat,
  TicketStatus,
  Tournament,
  TournamentStatus,
  TournamentWinner,
  UserProfile,
  VirtualWallet,
  WalletTransaction,
  WalletTransactionType,
} from '../types';
import { formatDateTime, formatRupees, getErrorMessage } from '../utils/format';
import { buildTransactionsCsv, filterWalletTransactions } from '../utils/walletAudit';
import { EmptyState, SkeletonRows, StatusLabel } from '../components/common/UIPrimitives';

type AdminTab =
  | 'tournaments'
  | 'matches'
  | 'results'
  | 'kill_rewards'
  | 'players'
  | 'support'
  | 'comms'
  | 'audit';

export const AdminDashboardPage: React.FC = () => {
  const { isAdmin, isSuperAdmin, profile, privateAccount, effectiveRole, refreshSession } = useAuth();
  const { showToast, confirm } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>('tournaments');
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [results, setResults] = useState<MatchResult[]>([]);
  const [players, setPlayers] = useState<UserProfile[]>([]);
  const [walletsMap, setWalletsMap] = useState<Record<string, VirtualWallet>>({});
  const [allTransactions, setAllTransactions] = useState<WalletTransaction[]>([]);
  const [reports, setReports] = useState<SupportReport[]>([]);
  const [disputes, setDisputes] = useState<ResultDispute[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [killRewardRequests, setKillRewardRequests] = useState<KillRewardRequest[]>([]);
  const [adminLogs, setAdminLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Kill Reward Review filters & notes
  const [krStatusFilter, setKrStatusFilter] = useState<'all' | KillRewardStatus>('pending');
  const [krSearch, setKrSearch] = useState('');
  const [krNotesMap, setKrNotesMap] = useState<Record<string, string>>({});
  const [reviewingKrId, setReviewingKrId] = useState<string | null>(null);
  const [krScreenshotPreviewUrl, setKrScreenshotPreviewUrl] = useState<string | null>(null);

  // Audit Log filter & pagination
  const [auditSearch, setAuditSearch] = useState('');
  const [auditPage, setAuditPage] = useState(1);

  // Tournament Create / Edit Form
  const [editingTournamentId, setEditingTournamentId] = useState<string | null>(null);
  const [tName, setTName] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tBannerUrl, setTBannerUrl] = useState(TOURNAMENT_BANNERS.Bermuda);
  const [tMode, setTMode] = useState('BR');
  const [tFormat, setTFormat] = useState<TeamFormat>('solo');
  const [tMap, setTMap] = useState('Bermuda');
  const [tSlots, setTSlots] = useState(48);
  const [tMinTeamSize, setTMinTeamSize] = useState(1);
  const [tMaxTeamSize, setTMaxTeamSize] = useState(1);
  const [tEntryCost, setTEntryCost] = useState(20);
  const [tRequireApproval, setTRequireApproval] = useState(false);
  const [tRegStart, setTRegStart] = useState(new Date().toISOString().slice(0, 10));
  const [tRegDeadline, setTRegDeadline] = useState(new Date().toISOString().slice(0, 10));
  const [tMatchDate, setTMatchDate] = useState(new Date().toISOString().slice(0, 10));
  const [tMatchTime, setTMatchTime] = useState('20:00 IST');
  const [tKillPts, setTKillPts] = useState(10);
  const [tPerKillRewardInr, setTPerKillRewardInr] = useState(0);
  const [tRewardRateLocked, setTRewardRateLocked] = useState(false);
  const [tBonusPts, setTBonusPts] = useState(0);
  const [tRewardPool, setTRewardPool] = useState(500);
  const [tPrizeInfo, setTPrizeInfo] = useState('');
  const [tRewardBadges, setTRewardBadges] = useState('');
  const [tRewardAchievements, setTRewardAchievements] = useState('');
  const [tRulesText, setTRulesText] = useState(
    'Valid Free Fire UID required.\nNo emulators or hacks allowed.'
  );
  const [tRoomId, setTRoomId] = useState('');
  const [tRoomPass, setTRoomPass] = useState('');
  const [tStatus, setTStatus] = useState<TournamentStatus>('registration_open');
  const [tFeatured, setTFeatured] = useState(true);

  // Tournament Registrations Drawer/Inspector
  const [inspectTrn, setInspectTrn] = useState<Tournament | null>(null);
  const [inspectRegs, setInspectRegs] = useState<Registration[]>([]);
  const [loadingRegs, setLoadingRegs] = useState(false);
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});

  // Match & Room form
  const [mTrnId, setMTrnId] = useState('');
  const [mNum, setMNum] = useState(1);
  const [mRound, setMRound] = useState('Round 1 · Lobby A');
  const [mDate, setMDate] = useState(new Date().toISOString().slice(0, 10));
  const [mTime, setMTime] = useState('20:00 IST');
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

  // Winner Management state
  const [winTrnId, setWinTrnId] = useState('');
  const [winRegs, setWinRegs] = useState<Registration[]>([]);
  const [winUserUid, setWinUserUid] = useState('');
  const [winParticipantName, setWinParticipantName] = useState('');
  const [winPlacement, setWinPlacement] = useState(1);
  const [winKills, setWinKills] = useState(5);
  const [winPoints, setWinPoints] = useState(500);
  const [winBadge, setWinBadge] = useState('Champion Badge');
  const [winAchievement, setWinAchievement] = useState('Tournament Champion');
  const [publishedWinners, setPublishedWinners] = useState<TournamentWinner[]>([]);
  const [publishingWinner, setPublishingWinner] = useState(false);

  // Player search & wallet management
  const [playerFilter, setPlayerFilter] = useState('');
  const [vpTargetUid, setVpTargetUid] = useState('');
  const [vpMode, setVpMode] = useState<'award' | 'deduct'>('award');
  const [vpAmount, setVpAmount] = useState(100);
  const [vpDesc, setVpDesc] = useState('Tournament placement reward');
  const [txFilterSuspicious, setTxFilterSuspicious] = useState(false);
  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | WalletTransactionType>('all');
  const [txPage, setTxPage] = useState(1);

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

  const resetTournamentForm = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingTournamentId(null);
    setTName('');
    setTDesc('');
    setTMap('Bermuda');
    setTBannerUrl(TOURNAMENT_BANNERS.Bermuda);
    setTMode('BR');
    setTFormat('solo');
    setTSlots(48);
    setTMinTeamSize(1);
    setTMaxTeamSize(1);
    setTEntryCost(20);
    setTRequireApproval(false);
    setTRegStart(today);
    setTRegDeadline(today);
    setTMatchDate(today);
    setTMatchTime('20:00 IST');
    setTKillPts(10);
    setTPerKillRewardInr(0);
    setTRewardRateLocked(false);
    setTBonusPts(0);
    setTRewardPool(500);
    setTPrizeInfo('');
    setTRewardBadges('');
    setTRewardAchievements('');
    setTRulesText('Valid Free Fire UID required.\nNo emulators or hacks allowed.');
    setTRoomId('');
    setTRoomPass('');
    setTStatus('registration_open');
    setTFeatured(true);
  };

  const loadTournamentForEdit = (t: Tournament) => {
    setEditingTournamentId(t.id);
    setTName(t.name);
    setTDesc(t.description);
    setTBannerUrl(t.bannerUrl || TOURNAMENT_BANNERS[t.map] || TOURNAMENT_BANNERS.Arena);
    setTMode(t.gameMode);
    setTFormat(t.teamFormat);
    setTMap(t.map);
    setTSlots(t.maxSlots);
    const defSize = t.teamFormat === 'solo' ? 1 : t.teamFormat === 'duo' ? 2 : 4;
    setTMinTeamSize(t.minTeamSize ?? defSize);
    setTMaxTeamSize(t.maxTeamSize ?? defSize);
    setTEntryCost(t.entryCostPoints ?? 0);
    setTRequireApproval(Boolean(t.requireApproval));
    setTRegStart(t.registrationStart);
    setTRegDeadline(t.registrationDeadline);
    setTMatchDate(t.matchDate);
    setTMatchTime(t.matchTime);
    setTKillPts(t.scoringConfig?.killPoints ?? 10);
    setTPerKillRewardInr(t.scoringConfig?.perKillRewardInr ?? 0);
    setTRewardRateLocked(
      Boolean(
        t.scoringConfig?.rewardRateLocked ||
          t.status === 'live' ||
          t.status === 'completed'
      )
    );
    setTBonusPts(t.scoringConfig?.bonusPoints ?? 25);
    setTRewardPool(t.rewardPoolPoints ?? 0);
    setTPrizeInfo(t.prizeInfo || '');
    setTRewardBadges((t.rewardBadges || []).join(', '));
    setTRewardAchievements((t.rewardAchievements || []).join(', '));
    setTRulesText((t.rules || []).join('\n'));
    setTStatus(t.status);
    setTFeatured(t.featured);
  };

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [
        trns,
        mtcs,
        resList,
        plList,
        walletList,
        txList,
        repList,
        dspList,
        annList,
        krList,
        logList,
      ] = await Promise.all([
        listAllTournamentsForAdmin(100),
        listMatches(100),
        listAllResultsForAdmin(100),
        listAllPlayersForAdmin(100),
        adminListAllWallets(100),
        listAllWalletTransactions(100),
        listAllReports(50),
        listAllDisputes(50),
        listAnnouncements(false),
        listKillRewardRequests(120).catch(() => [] as KillRewardRequest[]),
        listAdminAuditLogs(150).catch(() => [] as AdminAuditLog[]),
      ]);
      setMetrics(
        computeAdminMetricsFromLists({
          players: plList,
          tournaments: trns,
          matches: mtcs,
          results: resList,
          disputes: dspList,
        })
      );
      if (
        plList.length >= 100 ||
        trns.length >= 100 ||
        mtcs.length >= 100 ||
        resList.length >= 100 ||
        dspList.length >= 50
      ) {
        void fetchAdminDashboardMetrics()
          .then((fullMetrics) => setMetrics(fullMetrics))
          .catch(() => {
            // Keep derived metrics if full count query encounters a transient network error
          });
      }
      setTournaments(trns);
      setMatches(mtcs);
      setResults(resList);
      setPlayers(plList);
      const wMap: Record<string, VirtualWallet> = {};
      walletList.forEach((w) => {
        wMap[w.userId] = w;
      });
      setWalletsMap(wMap);
      setAllTransactions(txList);
      setReports(repList);
      setDisputes(dspList);
      setAnnouncements(annList);
      setKillRewardRequests(krList);
      setAdminLogs(logList);

      if (trns.length > 0) {
        if (!mTrnId) setMTrnId(trns[0].id);
        if (!winTrnId) setWinTrnId(trns[0].id);
      }
      if (mtcs.length > 0 && !roomMatchId) setRoomMatchId(mtcs[0].id);
      if (plList.length > 0) {
        if (!vpTargetUid) setVpTargetUid(plList[0].uid);
        if (!winUserUid) {
          setWinUserUid(plList[0].uid);
          setWinParticipantName(plList[0].freeFireIgn || plList[0].username);
        }
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load admin console data.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    void loadAdminData();
    const unsubKr = subscribeKillRewardRequests((items) => {
      setKillRewardRequests(items);
    }, 120);
    return () => {
      unsubKr();
    };
  }, [isAdmin]);

  // Load registrations & published winners when Winner Tournament selection changes
  useEffect(() => {
    if (!isAdmin || !winTrnId) return;
    let active = true;
    Promise.all([listTournamentRegistrations(winTrnId), listTournamentWinners(winTrnId)])
      .then(([regs, wins]) => {
        if (!active) return;
        setWinRegs(regs);
        setPublishedWinners(wins);
        const activeReg = regs.find((r) => r.status === 'confirmed');
        if (activeReg) {
          setWinUserUid(activeReg.userId);
          setWinParticipantName(activeReg.participantName);
        }
      })
      .catch((err) => {
        if (active) {
          showToast(
            getErrorMessage(err, 'Failed to load tournament participants.'),
            'error'
          );
        }
      });
    return () => {
      active = false;
    };
  }, [isAdmin, winTrnId]);

  if (!isAdmin || !profile) {
    return (
      <EmptyState
        title="Administrator Access Required"
        description="This area is restricted to verified CLUTCHZONE administrators."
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

  const handleSaveTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(tSlots) || tSlots < 2 || tSlots > 200) {
      showToast('Slots must be between 2 and 200.', 'error');
      return;
    }
    if (!editingTournamentId && Boolean(tRoomId.trim()) !== Boolean(tRoomPass.trim())) {
      showToast('Enter both Room ID and Room Password, or leave both blank.', 'error');
      return;
    }

    const rules = tRulesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const rewardBadges = tRewardBadges
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const rewardAchievements = tRewardAchievements
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (editingTournamentId) {
        const currentTrn = tournaments.find((item) => item.id === editingTournamentId);
        if (tStatus === 'cancelled' && currentTrn && currentTrn.status !== 'cancelled') {
          const ok = await confirm({
            title: 'Cancel Tournament & Refund Entries',
            message:
              currentTrn.registeredCount > 0
                ? `Cancelling "${currentTrn.name}" will release ${currentTrn.registeredCount} slot(s) and automatically refund paid entry fees to players' wallets. Continue?`
                : `Mark "${currentTrn.name}" as cancelled?`,
            confirmLabel: 'Cancel & Refund',
            destructive: true,
          });
          if (!ok) return;
          const { refundedEntries, totalRefundedAmount } =
            await adminCancelTournamentWithRefunds({
              tournamentId: editingTournamentId,
              adminUid: profile.uid,
              reason: 'Cancelled by tournament administrator',
            });
          await logAction(
            'cancel_tournament_refund',
            'tournament',
            editingTournamentId,
            `Cancelled via editor with ${refundedEntries} refund(s) totalling ₹${totalRefundedAmount}`
          );
          showToast(
            refundedEntries > 0
              ? `Cancelled & refunded ₹${totalRefundedAmount} across ${refundedEntries} registration(s).`
              : 'Tournament cancelled.',
            'info'
          );
          resetTournamentForm();
          await loadAdminData();
          return;
        }
        await updateTournament(editingTournamentId, {
          name: tName,
          description: tDesc || 'Free Fire tournament hosted on CLUTCHZONE.',
          bannerUrl: tBannerUrl,
          gameMode: tMode,
          teamFormat: tFormat,
          map: tMap,
          entryCostPoints: tEntryCost,
          minTeamSize: tMinTeamSize,
          maxTeamSize: Math.max(tMinTeamSize, tMaxTeamSize),
          requireApproval: tRequireApproval,
          maxSlots: tSlots,
          registrationStart: tRegStart,
          registrationDeadline: tRegDeadline,
          matchDate: tMatchDate,
          matchTime: tMatchTime,
          rules,
          scoringConfig: {
            ...DEFAULT_SCORING_CONFIG,
            killPoints: tKillPts,
            perKillRewardInr: tPerKillRewardInr,
            rewardRateLocked: tRewardRateLocked,
            bonusPoints: tBonusPts,
          },
          rewardPoolPoints: tRewardPool,
          prizeInfo: tPrizeInfo,
          rewardBadges,
          rewardAchievements,
          status: tStatus,
          featured: tFeatured,
        });
        await logAction('edit_tournament', 'tournament', editingTournamentId, `Updated ${tName}`);
        showToast('Tournament updated.', 'success');
      } else {
        const id = await createTournament(profile.uid, {
          name: tName,
          description: tDesc || 'Free Fire tournament hosted on CLUTCHZONE.',
          bannerUrl: tBannerUrl,
          game: 'Free Fire',
          gameMode: tMode,
          teamFormat: tFormat,
          map: tMap,
          entryCostPoints: tEntryCost,
          minTeamSize: tMinTeamSize,
          maxTeamSize: Math.max(tMinTeamSize, tMaxTeamSize),
          requireApproval: tRequireApproval,
          maxSlots: tSlots,
          registrationStart: tRegStart,
          registrationDeadline: tRegDeadline || tMatchDate,
          matchDate: tMatchDate,
          matchTime: tMatchTime,
          rules,
          scoringConfig: {
            ...DEFAULT_SCORING_CONFIG,
            killPoints: tKillPts,
            perKillRewardInr: tPerKillRewardInr,
            rewardRateLocked: false,
            bonusPoints: tBonusPts,
          },
          rewardPoolPoints: tRewardPool,
          prizeInfo: tPrizeInfo,
          rewardBadges,
          rewardAchievements,
          status: tStatus,
          featured: tFeatured,
        });

        // Automatically create Match #1 and publish Room ID/Password if provided
        if (tRoomId.trim() && tRoomPass.trim()) {
          const matchId = await createMatch({
            tournamentId: id,
            tournamentName: tName.trim(),
            matchNumber: 1,
            roundName: 'Main Lobby',
            map: tMap,
            scheduledDate: tMatchDate,
            scheduledTime: tMatchTime,
          });
          await saveRoomCredentials(matchId, profile.uid, {
            roomId: tRoomId.trim(),
            roomPassword: tRoomPass.trim(),
            publishNow: true,
          });
        }

        await logAction('create_tournament', 'tournament', id, `Created ${tName}`);
        showToast(
          tStatus === 'unpublished'
            ? 'Tournament saved as unpublished draft.'
            : tRoomId.trim() && tRoomPass.trim()
              ? 'Tournament & Room ID published!'
              : 'Tournament created and published.',
          'success'
        );
      }
      resetTournamentForm();
      await loadAdminData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save tournament.'), 'error');
    }
  };

  const openRegistrationInspector = async (trn: Tournament) => {
    setInspectTrn(trn);
    setLoadingRegs(true);
    try {
      const regs = await listTournamentRegistrations(trn.id);
      setInspectRegs(regs);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load registrations.'), 'error');
    } finally {
      setLoadingRegs(false);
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
      showToast(getErrorMessage(err, 'Failed to schedule match.'), 'error');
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
      showToast(getErrorMessage(err, 'Failed to save room details.'), 'error');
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
      showToast(getErrorMessage(err, 'Failed to update result.'), 'error');
    }
  };

  const handlePublishWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    const trn = tournaments.find((t) => t.id === winTrnId);
    if (!trn || !winUserUid) {
      showToast('Select a tournament and winner player first.', 'error');
      return;
    }

    setPublishingWinner(true);
    try {
      await adminPublishTournamentWinner({
        tournament: trn,
        winnerUid: winUserUid,
        participantName: winParticipantName || winUserUid,
        placement: winPlacement,
        awardedPoints: winPoints,
        awardedBadge: winBadge,
        awardedAchievement: winAchievement,
        adminUid: profile.uid,
        kills: winKills,
      });
      await logAction(
        'publish_winner',
        'tournament',
        trn.id,
        `Published #${winPlacement} winner ${winParticipantName} (+₹${winPoints}, badge=${winBadge})`
      );
      showToast(
        `Winner #${winPlacement} published! Awarded ${formatRupees(winPoints)} & updated leaderboards.`,
        'success'
      );
      const [wins] = await Promise.all([
        listTournamentWinners(trn.id),
        loadAdminData(),
        refreshSession(),
      ]);
      setPublishedWinners(wins);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to publish winner.'), 'error');
    } finally {
      setPublishingWinner(false);
    }
  };

  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vpTargetUid) return;
    if (!Number.isFinite(vpAmount)) {
      showToast('Enter a valid amount.', 'error');
      return;
    }
    const absAmount = Math.abs(Math.trunc(vpAmount));
    if (absAmount <= 0 || absAmount > 1000000) {
      showToast('Amount must be between ₹1 and ₹1,000,000.', 'error');
      return;
    }
    const signedAmount = vpMode === 'award' ? absAmount : -absAmount;
    try {
      const bal = await adminAdjustVirtualPoints({
        targetUid: vpTargetUid,
        adminUid: profile.uid,
        amount: signedAmount,
        type: vpMode === 'award' ? 'reward' : 'admin_adjustment',
        description: vpDesc,
      });
      await logAction(
        'adjust_virtual_points',
        'virtualWallet',
        vpTargetUid,
        `${vpMode === 'award' ? 'Awarded' : 'Deducted'} ₹${absAmount} (${vpDesc}). Balance=₹${bal}`
      );
      showToast(`Wallet updated. New balance: ${formatRupees(bal)}`, 'success');
      await Promise.all([loadAdminData(), refreshSession()]);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to adjust balance.'), 'error');
    }
  };

  const suspiciousCount = allTransactions.filter(isSuspiciousTransaction).length;
  const baseTransactions = txFilterSuspicious
    ? allTransactions.filter(isSuspiciousTransaction)
    : allTransactions;
  const displayedTransactions = filterWalletTransactions(baseTransactions, {
    search: txSearch,
    type: txTypeFilter,
  });
  const ADMIN_TX_PAGE_SIZE = 15;
  const totalAdminTxPages = Math.max(1, Math.ceil(displayedTransactions.length / ADMIN_TX_PAGE_SIZE));
  const safeAdminTxPage = Math.min(txPage, totalAdminTxPages);
  const paginatedAdminTransactions = displayedTransactions.slice(
    (safeAdminTxPage - 1) * ADMIN_TX_PAGE_SIZE,
    safeAdminTxPage * ADMIN_TX_PAGE_SIZE
  );

  const handleDownloadAdminCsv = () => {
    const userMap: Record<string, string> = {};
    for (const p of players) userMap[p.uid] = p.username;
    const csv = buildTransactionsCsv(displayedTransactions, userMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clutchzone-admin-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReviewKillReward = async (
    req: KillRewardRequest,
    decision: 'approve' | 'reject' | 'request_correction'
  ) => {
    const notes = (krNotesMap[req.id] || '').trim();
    if (decision === 'approve') {
      if (req.userId === profile.uid) {
        showToast('Self-approval blocked: another administrator must verify this reward.', 'error');
        return;
      }
      const ok = await confirm({
        title: 'Approve & Credit Per-Kill Reward',
        message: `Credit ${formatRupees(req.rewardAmount)} (${req.verifiedKills} kills × ₹${req.perKillRateInr}) to ${req.playerName}'s wallet?`,
        confirmLabel: `Credit ${formatRupees(req.rewardAmount)}`,
      });
      if (!ok) return;
    }

    setReviewingKrId(req.id);
    try {
      await adminReviewKillRewardRequest({
        request: req,
        decision,
        adminUid: profile.uid,
        adminEmail: privateAccount?.email || 'admin',
        adminRole: effectiveRole === 'super_admin' ? 'super_admin' : 'admin',
        adminNotes: notes,
      });
      showToast(
        decision === 'approve'
          ? `Credited ${formatRupees(req.rewardAmount)} kill reward to ${req.playerName}.`
          : decision === 'reject'
            ? `Rejected kill reward for ${req.playerName}.`
            : `Correction requested for ${req.playerName}.`,
        decision === 'approve' ? 'success' : 'info'
      );
      await Promise.all([loadAdminData(), refreshSession()]);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to review kill reward.'), 'error');
    } finally {
      setReviewingKrId(null);
    }
  };

  const pendingKrRequests = killRewardRequests.filter(
    (k) => k.status === 'pending' || k.status === 'correction_requested'
  );
  const pendingKrTotalInr = killRewardRequests
    .filter((k) => k.status === 'pending')
    .reduce((sum, k) => sum + (Number(k.rewardAmount) || 0), 0);
  const paidKrTotalInr = killRewardRequests
    .filter((k) => k.status === 'paid')
    .reduce((sum, k) => sum + (Number(k.rewardAmount) || 0), 0);
  const correctionKrCount = killRewardRequests.filter(
    (k) => k.status === 'correction_requested'
  ).length;

  const filteredKillRewards = killRewardRequests.filter((k) => {
    if (krStatusFilter !== 'all' && k.status !== krStatusFilter) return false;
    if (krSearch.trim()) {
      const q = krSearch.trim().toLowerCase();
      return (
        k.playerName.toLowerCase().includes(q) ||
        k.participantName.toLowerCase().includes(q) ||
        (k.gameUid || '').toLowerCase().includes(q) ||
        k.tournamentName.toLowerCase().includes(q) ||
        k.matchId.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredAuditLogs = adminLogs.filter((l) => {
    if (!auditSearch.trim()) return true;
    const q = auditSearch.trim().toLowerCase();
    return (
      l.actorEmail.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.targetType.toLowerCase().includes(q) ||
      l.targetId.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q)
    );
  });
  const AUDIT_PAGE_SIZE = 20;
  const totalAuditPages = Math.max(1, Math.ceil(filteredAuditLogs.length / AUDIT_PAGE_SIZE));
  const safeAuditPage = Math.min(auditPage, totalAuditPages);
  const paginatedAuditLogs = filteredAuditLogs.slice(
    (safeAuditPage - 1) * AUDIT_PAGE_SIZE,
    safeAuditPage * AUDIT_PAGE_SIZE
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">Admin Dashboard</h2>
          <p className="text-xs text-[#8E95A5] mt-1">
            Tournament control, registration approvals, per-kill rewards, Rupee wallet &amp; audit logs
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await seedDemonstrationArena(profile);
                showToast('Demo arena records refreshed.', 'success');
                await loadAdminData();
              } catch (err) {
                showToast(getErrorMessage(err, 'Failed to seed demo arena.'), 'error');
              }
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

      {/* Admin KPI Cards */}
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
            { label: 'Pending Kill Rewards', val: pendingKrRequests.length },
            { label: 'Flagged Wallet Tx', val: suspiciousCount },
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
            { id: 'results', label: 'Results & Winners' },
            {
              id: 'kill_rewards',
              label:
                pendingKrRequests.length > 0
                  ? `Kill Rewards (${pendingKrRequests.length})`
                  : 'Kill Rewards',
            },
            { id: 'players', label: 'Players & Wallet' },
            { id: 'support', label: 'Support & Disputes' },
            { id: 'comms', label: 'Announcements & Alerts' },
            { id: 'audit', label: 'Audit Logs' },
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
          {/* TAB 1: ADMIN-CONTROLLED TOURNAMENT SYSTEM */}
          {activeTab === 'tournaments' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleSaveTournament}
                  className="lg:col-span-5 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3 h-fit"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
                      {editingTournamentId ? 'Edit Tournament' : 'Create Tournament'}
                    </h3>
                    {editingTournamentId && (
                      <button
                        type="button"
                        onClick={resetTournamentForm}
                        className="text-xs text-[#8E95A5] hover:text-white cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="text-[11px] text-[#8E95A5]">Tournament Name</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={120}
                      value={tName}
                      onChange={(e) => setTName(e.target.value)}
                      placeholder="e.g. CLUTCHZONE Bermuda Clash"
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-[#8E95A5]">Description</label>
                    <textarea
                      rows={2}
                      value={tDesc}
                      onChange={(e) => setTDesc(e.target.value)}
                      placeholder="Short match overview"
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-[#8E95A5]">Match Selection</label>
                    <div className="grid grid-cols-4 gap-1.5 mt-1">
                      {(['BR', 'CS', 'Lone Wolf', 'Custom'] as const).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setTMode(preset)}
                          className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            tMode.trim().toLowerCase() === preset.toLowerCase()
                              ? 'bg-[#A3FF12] text-[#0B0C0E] border-[#A3FF12]'
                              : 'bg-[#0B0C0E] text-[#8E95A5] border-white/10 hover:text-white'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Format</label>
                      <select
                        value={tFormat}
                        onChange={(e) => {
                          const fmt = e.target.value as TeamFormat;
                          setTFormat(fmt);
                          const def = fmt === 'solo' ? 1 : fmt === 'duo' ? 2 : 4;
                          setTMinTeamSize(def);
                          setTMaxTeamSize(def);
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                      >
                        <option value="solo">Solo</option>
                        <option value="duo">Duo</option>
                        <option value="squad">Squad</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Map</label>
                      <select
                        value={tMap}
                        onChange={(e) => {
                          const nextMap = e.target.value;
                          setTMap(nextMap);
                          if (TOURNAMENT_BANNERS[nextMap]) {
                            setTBannerUrl(TOURNAMENT_BANNERS[nextMap]);
                          }
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                      >
                        <option value="Bermuda">Bermuda</option>
                        <option value="Purgatory">Purgatory</option>
                        <option value="Kalahari">Kalahari</option>
                        <option value="Arena">Arena</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Entry Fee (₹)</label>
                      <input
                        type="number"
                        min={0}
                        max={1000000}
                        value={tEntryCost}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setTEntryCost(Number.isFinite(v) ? Math.max(0, Math.min(1000000, Math.trunc(v))) : 0);
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Prize Pool (₹)</label>
                      <input
                        type="number"
                        min={0}
                        max={1000000}
                        value={tRewardPool}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setTRewardPool(Number.isFinite(v) ? Math.max(0, Math.min(1000000, Math.trunc(v))) : 0);
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] text-[#8E95A5] flex items-center gap-1">
                        Per Kill (Pts)
                        {editingTournamentId && tRewardRateLocked && (
                          <Lock className="w-3 h-3 text-amber-400" />
                        )}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        disabled={Boolean(editingTournamentId && tRewardRateLocked)}
                        value={tKillPts}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setTKillPts(Number.isFinite(v) ? Math.max(0, Math.min(100, Math.trunc(v))) : 0);
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1 disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#8E95A5] flex items-center gap-1">
                        Per-Kill ₹
                        {editingTournamentId && tRewardRateLocked && (
                          <Lock className="w-3 h-3 text-amber-400" />
                        )}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10000}
                        disabled={Boolean(editingTournamentId && tRewardRateLocked)}
                        value={tPerKillRewardInr}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setTPerKillRewardInr(
                            Number.isFinite(v) ? Math.max(0, Math.min(10000, Math.trunc(v))) : 0
                          );
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1 disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Slots</label>
                      <input
                        type="number"
                        min={2}
                        max={200}
                        value={tSlots || ''}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setTSlots(Number.isFinite(v) ? Math.max(0, Math.min(200, Math.trunc(v))) : 0);
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1"
                      />
                    </div>
                  </div>
                  {editingTournamentId && tRewardRateLocked && (
                    <p className="text-[11px] text-amber-300 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      Per-kill points and ₹ reward rate are locked because this tournament has started or completed.
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Match Date</label>
                      <input
                        type="date"
                        value={tMatchDate}
                        onChange={(e) => setTMatchDate(e.target.value)}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Match Time</label>
                      <input
                        type="text"
                        value={tMatchTime}
                        onChange={(e) => setTMatchTime(e.target.value)}
                        placeholder="20:00 IST"
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1"
                      />
                    </div>
                  </div>

                  {!editingTournamentId && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="text-[11px] text-[#8E95A5]">Room ID (Optional)</label>
                        <input
                          type="text"
                          value={tRoomId}
                          onChange={(e) => setTRoomId(e.target.value)}
                          placeholder="e.g. 9482011"
                          className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-[#8E95A5]">Room Password (Optional)</label>
                        <input
                          type="text"
                          value={tRoomPass}
                          onChange={(e) => setTRoomPass(e.target.value)}
                          placeholder="e.g. CZ2026"
                          className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-[11px] text-[#8E95A5]">Status</label>
                    <select
                      value={tStatus}
                      onChange={(e) => setTStatus(e.target.value as TournamentStatus)}
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    >
                      <option value="registration_open">Registration Open</option>
                      <option value="upcoming">Upcoming</option>
                      <option value="live">Live</option>
                      <option value="registration_closed">Registration Closed</option>
                      <option value="full">Full</option>
                      <option value="completed">Completed</option>
                      <option value="unpublished">Unpublished (Draft)</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>

                  <details className="bg-[#0B0C0E] border border-white/8 rounded-lg p-3 text-xs">
                    <summary className="cursor-pointer font-semibold text-[#8E95A5] hover:text-white">
                      Optional Rules &amp; Advanced Settings
                    </summary>
                    <div className="space-y-3 pt-3">
                      <div>
                        <label className="text-[11px] text-[#8E95A5]">Rules (one per line)</label>
                        <textarea
                          rows={2}
                          value={tRulesText}
                          onChange={(e) => setTRulesText(e.target.value)}
                          className="w-full bg-[#13151A] border border-white/10 rounded-lg px-3 py-2 text-xs mt-1"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-[#8E95A5]">Banner Image URL</label>
                        <input
                          type="text"
                          value={tBannerUrl}
                          onChange={(e) => setTBannerUrl(e.target.value)}
                          className="w-full bg-[#13151A] border border-white/10 rounded-lg px-3 py-2 text-xs font-mono mt-1"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-[#8E95A5] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tRequireApproval}
                          onChange={(e) => setTRequireApproval(e.target.checked)}
                          className="accent-[#A3FF12]"
                        />
                        Require manual admin approval
                      </label>
                      <label className="flex items-center gap-2 text-xs text-[#8E95A5] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tFeatured}
                          onChange={(e) => setTFeatured(e.target.checked)}
                          className="accent-[#A3FF12]"
                        />
                        Feature on Home Dashboard
                      </label>
                    </div>
                  </details>

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    {editingTournamentId ? 'Save Changes' : 'Create Tournament'}
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-4">
                  <div className="bg-[#13151A] border border-white/8 rounded-xl divide-y divide-white/6">
                    {tournaments.map((t) => {
                      const isUnpublished = t.status === 'unpublished';
                      const cost = Math.max(0, t.entryCostPoints || 0);
                      return (
                        <div
                          key={t.id}
                          className="p-4 flex flex-col gap-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <Link
                                  to={`/tournaments/${t.id}`}
                                  className="text-sm font-semibold text-[#F5F7FA] hover:text-[#A3FF12] truncate"
                                >
                                  {t.name}
                                </Link>
                                <StatusLabel status={t.status} />
                              </div>
                              <p className="text-xs text-[#8E95A5] font-mono tabular-nums mt-0.5">
                                {t.teamFormat.toUpperCase()} · {t.registeredCount}/{t.maxSlots} slots ·{' '}
                                {cost > 0 ? `${formatRupees(cost)} Entry` : 'Free'} · {t.matchDate} {t.matchTime}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={async () => {
                                  const next: TournamentStatus = isUnpublished
                                    ? 'registration_open'
                                    : 'unpublished';
                                  try {
                                    await updateTournament(t.id, { status: next });
                                    await logAction(
                                      isUnpublished ? 'publish_tournament' : 'unpublish_tournament',
                                      'tournament',
                                      t.id,
                                      `Changed status to ${next}`
                                    );
                                    showToast(
                                      isUnpublished
                                        ? 'Tournament published.'
                                        : 'Tournament unpublished.',
                                      'success'
                                    );
                                    await loadAdminData();
                                  } catch (err) {
                                    showToast(
                                      getErrorMessage(err, 'Failed to update tournament status.'),
                                      'error'
                                    );
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1A1D24] border border-white/10 text-xs text-[#F5F7FA] hover:bg-[#252932] cursor-pointer"
                              >
                                {isUnpublished ? (
                                  <>
                                    <Eye className="w-3.5 h-3.5 text-[#A3FF12]" /> Publish
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5 text-amber-300" /> Unpublish
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => loadTournamentForEdit(t)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1A1D24] border border-white/10 text-xs text-[#F5F7FA] hover:bg-[#252932] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-[#A3FF12]" /> Edit
                              </button>

                              <button
                                type="button"
                                onClick={() => openRegistrationInspector(t)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1A1D24] border border-[#A3FF12]/30 text-xs text-[#A3FF12] hover:bg-[#252932] cursor-pointer"
                              >
                                <Users className="w-3.5 h-3.5" /> Entries ({t.registeredCount})
                              </button>

                              <select
                                value={t.status}
                                onChange={async (e) => {
                                  const next = e.target.value as TournamentStatus;
                                  try {
                                    if (next === 'cancelled' && t.status !== 'cancelled') {
                                      const ok = await confirm({
                                        title: 'Cancel Tournament & Refund Entries',
                                        message:
                                          t.registeredCount > 0
                                            ? `Cancelling "${t.name}" will release ${t.registeredCount} slot(s) and automatically refund paid entry fees to players' wallets. Continue?`
                                            : `Mark "${t.name}" as cancelled?`,
                                        confirmLabel: 'Cancel & Refund',
                                        destructive: true,
                                      });
                                      if (!ok) return;
                                      const { refundedEntries, totalRefundedAmount } =
                                        await adminCancelTournamentWithRefunds({
                                          tournamentId: t.id,
                                          adminUid: profile.uid,
                                          reason: 'Cancelled by tournament administrator',
                                        });
                                      await logAction(
                                        'cancel_tournament_refund',
                                        'tournament',
                                        t.id,
                                        `Cancelled with ${refundedEntries} refund(s) totalling ₹${totalRefundedAmount}`
                                      );
                                      showToast(
                                        refundedEntries > 0
                                          ? `Cancelled & refunded ₹${totalRefundedAmount} across ${refundedEntries} registration(s).`
                                          : 'Tournament cancelled.',
                                        'info'
                                      );
                                      await loadAdminData();
                                      return;
                                    }
                                    await updateTournament(t.id, { status: next });
                                    await logAction('update_tournament_status', 'tournament', t.id, next);
                                    showToast(`Status updated to ${next}.`, 'success');
                                    await loadAdminData();
                                  } catch (err) {
                                    showToast(
                                      getErrorMessage(err, 'Failed to update tournament status.'),
                                      'error'
                                    );
                                  }
                                }}
                                className="bg-[#0B0C0E] border border-white/10 rounded px-2 py-1 text-xs text-[#F5F7FA]"
                              >
                                <option value="unpublished">Unpublished</option>
                                <option value="upcoming">Upcoming</option>
                                <option value="registration_open">Open</option>
                                <option value="registration_closed">Closed</option>
                                <option value="full">Full</option>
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
                                  try {
                                    await deleteTournament(t.id);
                                    await logAction('delete_tournament', 'tournament', t.id, t.name);
                                    showToast('Tournament deleted.', 'info');
                                    if (inspectTrn?.id === t.id) setInspectTrn(null);
                                    await loadAdminData();
                                  } catch (err) {
                                    showToast(
                                      getErrorMessage(err, 'Failed to delete tournament.'),
                                      'error'
                                    );
                                  }
                                }}
                                className="p-1.5 rounded text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                aria-label="Delete tournament"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Registered Players & Teams Approval Inspector */}
                  {inspectTrn && (
                    <div className="bg-[#13151A] border border-[#A3FF12]/30 rounded-xl p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="font-display text-lg font-bold text-[#F5F7FA]">
                            Registered Players & Teams · {inspectTrn.name}
                          </h4>
                          <p className="text-xs text-[#8E95A5]">
                            Approve or reject registrations. Rejecting a paid entry refunds Rupees automatically.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setInspectTrn(null)}
                          className="text-xs text-[#8E95A5] hover:text-white cursor-pointer"
                        >
                          Close
                        </button>
                      </div>

                      {loadingRegs ? (
                        <SkeletonRows rows={3} />
                      ) : inspectRegs.length === 0 ? (
                        <p className="text-xs text-[#8E95A5]">
                          No players or teams have registered for this tournament yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-white/6">
                          {inspectRegs.map((reg) => {
                            const approval = reg.approvalStatus || 'approved';
                            return (
                              <div
                                key={reg.id}
                                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-xs text-[#A3FF12]">
                                      #{reg.slotNumber}
                                    </span>
                                    <p className="text-sm font-semibold text-[#F5F7FA] truncate">
                                      {reg.participantName}
                                    </p>
                                    <StatusLabel status={approval} />
                                  </div>
                                  <p className="text-xs text-[#8E95A5] font-mono mt-0.5">
                                    {reg.teamFormat.toUpperCase()} · {reg.memberIds.length} member(s) ·{' '}
                                    {reg.entryCostPaid ? `${formatRupees(reg.entryCostPaid)} paid` : 'Free entry'}
                                    {reg.freeFireUid ? ` · UID: ${reg.freeFireUid}` : ''}
                                    {reg.freeFireIgn ? ` · FF: ${reg.freeFireIgn}` : ''}
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  {approval !== 'rejected' && (
                                    <input
                                      type="text"
                                      value={rejectReasonMap[reg.id] || ''}
                                      onChange={(e) =>
                                        setRejectReasonMap((m) => ({
                                          ...m,
                                          [reg.id]: e.target.value,
                                        }))
                                      }
                                      placeholder="Rejection reason (optional)"
                                      className="bg-[#0B0C0E] border border-white/10 rounded px-2.5 py-1 text-xs w-44"
                                    />
                                  )}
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
                                          await logAction(
                                            'approve_registration',
                                            'registration',
                                            reg.id,
                                            `Approved ${reg.participantName}`
                                          );
                                          showToast('Registration approved.', 'success');
                                          await openRegistrationInspector(inspectTrn);
                                        } catch (err) {
                                          showToast(
                                            getErrorMessage(err, 'Failed to approve registration.'),
                                            'error'
                                          );
                                        }
                                      }}
                                      className="px-3 py-1.5 rounded bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold cursor-pointer"
                                    >
                                      Approve
                                    </button>
                                  )}
                                  {approval !== 'rejected' && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const reason = rejectReasonMap[reg.id] || 'Rejected by admin';
                                        try {
                                          await adminReviewRegistration({
                                            registration: reg,
                                            decision: 'rejected',
                                            adminUid: profile.uid,
                                            reason,
                                          });
                                          await logAction(
                                            'reject_registration',
                                            'registration',
                                            reg.id,
                                            `Rejected ${reg.participantName}: ${reason}`
                                          );
                                          showToast('Registration rejected & slot freed.', 'info');
                                          await Promise.all([
                                            openRegistrationInspector(inspectTrn),
                                            loadAdminData(),
                                          ]);
                                        } catch (err) {
                                          showToast(
                                            getErrorMessage(err, 'Failed to reject registration.'),
                                            'error'
                                          );
                                        }
                                      }}
                                      className="px-3 py-1.5 rounded bg-rose-500/20 text-rose-300 text-xs font-semibold cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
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
                      max={100}
                      value={mNum || ''}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setMNum(Number.isFinite(v) ? Math.max(1, Math.min(100, Math.trunc(v))) : 1);
                      }}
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
                          try {
                            await updateMatchStatus(m.id, { roomPublished: !m.roomPublished });
                            showToast(
                              m.roomPublished ? 'Room details hidden.' : 'Room details published.',
                              'success'
                            );
                            await loadAdminData();
                          } catch (err) {
                            showToast(
                              getErrorMessage(err, 'Failed to toggle room visibility.'),
                              'error'
                            );
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-[#1A1D24] text-xs text-[#F5F7FA] cursor-pointer"
                      >
                        {m.roomPublished ? 'Hide Room' : 'Publish Room'}
                      </button>
                      <select
                        value={m.status}
                        onChange={async (e) => {
                          try {
                            await updateMatchStatus(m.id, {
                              status: e.target.value as Match['status'],
                            });
                            showToast('Match status updated.', 'success');
                            await loadAdminData();
                          } catch (err) {
                            showToast(
                              getErrorMessage(err, 'Failed to update match status.'),
                              'error'
                            );
                          }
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

          {/* TAB 3: RESULTS & WINNER MANAGEMENT */}
          {activeTab === 'results' && (
            <div className="space-y-6">
              {/* Winner Management Panel */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handlePublishWinner}
                  className="lg:col-span-6 bg-[#13151A] border border-[#A3FF12]/25 rounded-xl p-5 space-y-3"
                >
                  <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-[#A3FF12]" />
                    Winner Management & Rewards
                  </h3>
                  <p className="text-xs text-[#8E95A5]">
                    Select a tournament winner, assign Rupee rewards, award badges/achievements, publish official results, and automatically update leaderboards.
                  </p>

                  <div>
                    <label className="text-[11px] text-[#8E95A5]">Tournament</label>
                    <select
                      value={winTrnId}
                      onChange={(e) => setWinTrnId(e.target.value)}
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    >
                      {tournaments.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] text-[#8E95A5]">
                      Select Winner ({winRegs.length > 0 ? 'Registered Entries & Players' : 'All Players'})
                    </label>
                    <select
                      value={winUserUid}
                      onChange={(e) => {
                        const uid = e.target.value;
                        setWinUserUid(uid);
                        const reg = winRegs.find((r) => r.userId === uid);
                        const pl = players.find((p) => p.uid === uid);
                        setWinParticipantName(
                          reg?.participantName || pl?.freeFireIgn || pl?.username || uid
                        );
                      }}
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    >
                      {winRegs.length > 0 && (
                        <optgroup label="Registered Participants">
                          {winRegs
                            .filter((r) => r.status === 'confirmed')
                            .map((r) => (
                              <option key={r.id} value={r.userId}>
                                Slot #{r.slotNumber} · {r.participantName}
                              </option>
                            ))}
                        </optgroup>
                      )}
                      <optgroup label="All Players">
                        {players.map((p) => (
                          <option key={p.uid} value={p.uid}>
                            @{p.username} ({p.freeFireIgn || p.fullName})
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Placement #</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={winPlacement || ''}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setWinPlacement(Number.isFinite(v) ? Math.max(1, Math.min(100, Math.trunc(v))) : 1);
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Match Kills</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={winKills}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setWinKills(Number.isFinite(v) ? Math.max(0, Math.min(100, Math.trunc(v))) : 0);
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Award Rupees (₹)</label>
                      <input
                        type="number"
                        min={0}
                        max={1000000}
                        value={winPoints}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setWinPoints(Number.isFinite(v) ? Math.max(0, Math.min(1000000, Math.trunc(v))) : 0);
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Badge to Award</label>
                      <input
                        type="text"
                        value={winBadge}
                        onChange={(e) => setWinBadge(e.target.value)}
                        placeholder="e.g. Bermuda Champion"
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#8E95A5]">Achievement Title</label>
                      <input
                        type="text"
                        value={winAchievement}
                        onChange={(e) => setWinAchievement(e.target.value)}
                        placeholder="e.g. Season 1 Winner"
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={publishingWinner}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] disabled:opacity-50 cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                    {publishingWinner
                      ? 'Publishing Winner & Syncing...'
                      : 'Publish Winner, Award ₹ & Update Leaderboard'}
                  </button>
                </form>

                <div className="lg:col-span-6 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
                      Published Winners ({publishedWinners.length})
                    </h3>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const count = await recalculateLeaderboardsFromVerifiedResults();
                          showToast(`Recalculated ${count} leaderboard entries.`, 'success');
                        } catch (err) {
                          showToast(
                            getErrorMessage(err, 'Failed to sync leaderboards.'),
                            'error'
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A1D24] border border-white/10 text-xs font-semibold text-[#F5F7FA] cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#A3FF12]" />
                      Sync Leaderboards
                    </button>
                  </div>

                  {publishedWinners.length === 0 ? (
                    <p className="text-xs text-[#8E95A5] py-4">
                      No winners published yet for the selected tournament.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/6">
                      {publishedWinners.map((w) => (
                        <div key={w.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#F5F7FA] truncate">
                              #{w.placement} · {w.participantName}
                            </p>
                            <p className="text-xs text-[#8E95A5]">
                              {[w.awardedBadge, w.awardedAchievement].filter(Boolean).join(' · ') ||
                                'Official Winner'}
                            </p>
                          </div>
                          <span className="font-mono text-sm font-bold text-[#A3FF12] shrink-0">
                            +{formatRupees(w.awardedPoints)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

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
                        max={100}
                        value={resKills}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setResKills(Number.isFinite(v) ? Math.max(0, Math.min(100, Math.trunc(v))) : 0);
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-[#8E95A5]">Placement #</label>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={resPlacement || ''}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setResPlacement(Number.isFinite(v) ? Math.max(1, Math.min(200, Math.trunc(v))) : 1);
                        }}
                        className="w-full bg-[#0B0C0E] border border-white/10 rounded px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-[#8E95A5]">Bonus Points</label>
                      <input
                        type="number"
                        min={0}
                        max={10000}
                        value={resBonus}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setResBonus(Number.isFinite(v) ? Math.max(0, Math.min(10000, Math.trunc(v))) : 0);
                        }}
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
                <div className="p-4 border-b border-white/8">
                  <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
                    Submitted Match Results ({results.length})
                  </h3>
                </div>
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
                        {isExternalHttpsUrl(r.screenshotUrl) && (
                          <a
                            href={r.screenshotUrl}
                            target="_blank"
                            rel="noopener noreferrer"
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

          {/* TAB 4: PLAYERS & ADMIN WALLET MANAGEMENT */}
          {activeTab === 'players' && (
            <div className="space-y-6">
              {isSuperAdmin && (
                <div className="bg-[#13151A] border border-[#A3FF12]/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#F5F7FA]">
                      Owner PhonePe Scanner &amp; Deposit Approvals
                    </p>
                    <p className="text-xs text-[#8E95A5]">
                      Upload your PhonePe QR scanner and approve player ₹ add-money requests (Super Admin only).
                    </p>
                  </div>
                  <Link
                    to="/super-admin"
                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-xs hover:bg-[#B8FF47] shrink-0"
                  >
                    Open Owner Scanner Panel →
                  </Link>
                </div>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleAdjustPoints}
                  className="lg:col-span-4 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3 h-fit"
                >
                  <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                    <Coins className="w-4 h-4 text-[#A3FF12]" />
                    Admin Wallet Management
                  </h3>
                  <p className="text-xs text-[#8E95A5]">
                    Credit or deduct Rupees (₹) with a mandatory audit reason. Negative balances are blocked atomically.
                  </p>

                  <div>
                    <label className="text-[11px] text-[#8E95A5]">Target Player</label>
                    <select
                      value={vpTargetUid}
                      onChange={(e) => setVpTargetUid(e.target.value)}
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    >
                      {players.map((p) => {
                        const bal = walletsMap[p.uid]?.availablePoints ?? 0;
                        return (
                          <option key={p.uid} value={p.uid}>
                            @{p.username} ({formatRupees(bal)})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setVpMode('award')}
                      className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                        vpMode === 'award'
                          ? 'bg-[#A3FF12] text-[#0B0C0E]'
                          : 'bg-[#0B0C0E] border border-white/10 text-[#8E95A5]'
                      }`}
                    >
                      Credit ₹ (+)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVpMode('deduct')}
                      className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                        vpMode === 'deduct'
                          ? 'bg-rose-500 text-white'
                          : 'bg-[#0B0C0E] border border-white/10 text-[#8E95A5]'
                      }`}
                    >
                      Deduct ₹ (-)
                    </button>
                  </div>

                  <div>
                    <label className="text-[11px] text-[#8E95A5]">Amount (₹)</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={1000000}
                      value={vpAmount || ''}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setVpAmount(Number.isFinite(v) ? Math.max(0, Math.min(1000000, Math.trunc(v))) : 0);
                      }}
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono mt-1"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-[#8E95A5]">Recorded Audit Reason</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={vpDesc}
                      onChange={(e) => setVpDesc(e.target.value)}
                      placeholder="e.g. Tournament MVP bonus / Rule violation deduction"
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm mt-1"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm cursor-pointer"
                  >
                    {vpMode === 'award' ? 'Credit Rupees (₹)' : 'Deduct Rupees (₹)'}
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
                      .map((p) => {
                        const pw = walletsMap[p.uid];
                        return (
                          <div
                            key={p.uid}
                            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#F5F7FA] truncate">
                                @{p.username} · {p.fullName}
                              </p>
                              <p className="text-xs font-mono text-[#8E95A5]">
                                FF IGN: {p.freeFireIgn || '—'} · UID: {p.freeFireUid || '—'} · Role:{' '}
                                {p.role}
                              </p>
                              <p className="text-xs font-mono text-[#A3FF12] mt-1 tabular-nums">
                                Wallet: {formatRupees(pw?.availablePoints ?? 0)} available ·{' '}
                                {formatRupees(pw?.earnedPoints ?? 0)} earned ·{' '}
                                {formatRupees(pw?.spentPoints ?? 0)} spent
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
                                    try {
                                      await adminSetPlayerStatus(p.uid, nextStatus);
                                      await logAction(
                                        'set_player_status',
                                        'user',
                                        p.uid,
                                        `Status changed to ${nextStatus}`
                                      );
                                      showToast(`Account ${nextStatus}.`, 'info');
                                      await loadAdminData();
                                    } catch (err) {
                                      showToast(
                                        getErrorMessage(err, 'Failed to update player status.'),
                                        'error'
                                      );
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded bg-[#1A1D24] text-xs font-semibold hover:bg-[#252932] cursor-pointer"
                                >
                                  {p.status === 'active' ? 'Suspend' : 'Reactivate'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>

              {/* All Wallet Transactions & Suspicious Activity Review */}
              <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                      Global Wallet Transaction Ledger ({displayedTransactions.length})
                    </h3>
                    <p className="text-xs text-[#8E95A5] mt-0.5">
                      Review all Rupee rewards, tournament entry deductions, refunds, and flag suspicious activity.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 self-start">
                    <button
                      type="button"
                      onClick={handleDownloadAdminCsv}
                      disabled={displayedTransactions.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B0C0E] border border-white/15 text-xs font-semibold text-[#A3FF12] hover:border-[#A3FF12]/50 disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      CSV
                    </button>
                    <div className="flex items-center gap-1 p-1 bg-[#0B0C0E] border border-white/10 rounded-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setTxFilterSuspicious(false);
                          setTxPage(1);
                        }}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                          !txFilterSuspicious
                            ? 'bg-[#A3FF12] text-[#0B0C0E]'
                            : 'text-[#8E95A5] hover:text-white'
                        }`}
                      >
                        All ({allTransactions.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTxFilterSuspicious(true);
                          setTxPage(1);
                        }}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                          txFilterSuspicious
                            ? 'bg-rose-500 text-white'
                            : 'text-[#8E95A5] hover:text-white'
                        }`}
                      >
                        Suspicious / Flagged ({suspiciousCount})
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#8E95A5] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={txSearch}
                      onChange={(e) => {
                        setTxSearch(e.target.value);
                        setTxPage(1);
                      }}
                      placeholder="Search by player, tx ID, UTR, or reason..."
                      className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs text-[#F5F7FA]"
                    />
                  </div>
                  <select
                    value={txTypeFilter}
                    onChange={(e) => {
                      setTxTypeFilter(e.target.value as 'all' | WalletTransactionType);
                      setTxPage(1);
                    }}
                    className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F7FA]"
                  >
                    <option value="all">All Types</option>
                    <option value="deposit">Deposits</option>
                    <option value="reward">Winnings / Rewards</option>
                    <option value="tournament_entry">Match Entries</option>
                    <option value="refund">Refunds</option>
                    <option value="reversal">Reversals</option>
                    <option value="withdrawal">Withdrawals</option>
                    <option value="admin_adjustment">Adjustments</option>
                  </select>
                </div>

                {displayedTransactions.length === 0 ? (
                  <p className="text-xs text-[#8E95A5]">No matching wallet transactions found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-[#8E95A5] border-b border-white/8">
                        <tr>
                          <th className="py-2.5 pr-4">Date</th>
                          <th className="py-2.5 pr-4">Player</th>
                          <th className="py-2.5 pr-4">Type</th>
                          <th className="py-2.5 pr-4">Reason / Description</th>
                          <th className="py-2.5 pr-4 text-right">Amount</th>
                          <th className="py-2.5 pr-4 text-right">Balance</th>
                          <th className="py-2.5 pr-4">Audit</th>
                          <th className="py-2.5 text-right">Review</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6">
                        {paginatedAdminTransactions.map((tx) => {
                          const targetPlayer = players.find((p) => p.uid === tx.userId);
                          const suspicious = isSuspiciousTransaction(tx);
                          const auditStatus =
                            tx.reviewStatus || (suspicious ? 'flagged' : 'clear');
                          return (
                            <tr key={tx.id}>
                              <td className="py-2.5 pr-4 font-mono text-[#8E95A5] whitespace-nowrap">
                                {formatDateTime(tx.createdAt)}
                              </td>
                              <td className="py-2.5 pr-4 font-medium text-[#F5F7FA] whitespace-nowrap">
                                {targetPlayer ? `@${targetPlayer.username}` : tx.userId}
                              </td>
                              <td className="py-2.5 pr-4 capitalize whitespace-nowrap">
                                {tx.type.replace(/_/g, ' ')}
                              </td>
                              <td className="py-2.5 pr-4 text-[#8E95A5]">
                                {tx.description}
                                {tx.flagReason && (
                                  <span className="block text-[10px] text-rose-400">
                                    Flag: {tx.flagReason}
                                  </span>
                                )}
                              </td>
                              <td
                                className={`py-2.5 pr-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                                  tx.amount >= 0 ? 'text-[#A3FF12]' : 'text-rose-400'
                                }`}
                              >
                                {tx.amount >= 0
                                  ? `+${formatRupees(tx.amount)}`
                                  : formatRupees(tx.amount)}
                              </td>
                              <td className="py-2.5 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                                {formatRupees(tx.balanceAfter)}
                              </td>
                              <td className="py-2.5 pr-4">
                                <StatusLabel status={auditStatus} />
                              </td>
                              <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                                {auditStatus !== 'flagged' ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await adminReviewWalletTransaction({
                                          transactionId: tx.id,
                                          adminUid: profile.uid,
                                          flagged: true,
                                          reviewStatus: 'flagged',
                                          flagReason: 'Flagged for manual admin review',
                                        });
                                        await logAction(
                                          'flag_wallet_tx',
                                          'walletTransaction',
                                          tx.id,
                                          `Flagged suspicious transaction for ${tx.userId}`
                                        );
                                        showToast('Transaction flagged for review.', 'info');
                                        await loadAdminData();
                                      } catch (err) {
                                        showToast(
                                          getErrorMessage(err, 'Failed to flag transaction.'),
                                          'error'
                                        );
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 font-semibold cursor-pointer"
                                  >
                                    <Flag className="w-3 h-3" /> Flag
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await adminReviewWalletTransaction({
                                          transactionId: tx.id,
                                          adminUid: profile.uid,
                                          flagged: false,
                                          reviewStatus: 'reviewed',
                                          flagReason: '',
                                        });
                                        await logAction(
                                          'clear_wallet_tx',
                                          'walletTransaction',
                                          tx.id,
                                          `Cleared suspicious flag for ${tx.userId}`
                                        );
                                        showToast('Transaction marked reviewed & clear.', 'success');
                                        await loadAdminData();
                                      } catch (err) {
                                        showToast(
                                          getErrorMessage(err, 'Failed to review transaction.'),
                                          'error'
                                        );
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded bg-[#A3FF12] text-[#0B0C0E] font-bold cursor-pointer"
                                  >
                                    Mark Clear
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {totalAdminTxPages > 1 && (
                      <div className="flex items-center justify-between pt-3 text-xs text-[#8E95A5]">
                        <span className="font-mono">
                          Page {safeAdminTxPage} / {totalAdminTxPages} ({displayedTransactions.length} entries)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={safeAdminTxPage <= 1}
                            onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B0C0E] border border-white/10 disabled:opacity-40 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                            Prev
                          </button>
                          <button
                            type="button"
                            disabled={safeAdminTxPage >= totalAdminTxPages}
                            onClick={() => setTxPage((p) => Math.min(totalAdminTxPages, p + 1))}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B0C0E] border border-white/10 disabled:opacity-40 cursor-pointer"
                          >
                            Next
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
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
                          try {
                            await adminResolveReport({
                              reportId: rep.id,
                              adminUid: profile.uid,
                              status: 'resolved' as TicketStatus,
                              adminResponse: responseTextMap[rep.id] || 'Resolved by administration.',
                            });
                            await logAction('resolve_report', 'report', rep.id, 'Marked resolved');
                            showToast('Report resolved.', 'success');
                            await loadAdminData();
                          } catch (err) {
                            showToast(getErrorMessage(err, 'Failed to resolve report.'), 'error');
                          }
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
                          try {
                            await adminResolveDispute({
                              disputeId: dsp.id,
                              adminUid: profile.uid,
                              status: 'resolved',
                              resolutionNote: responseTextMap[dsp.id] || 'Reviewed and resolved.',
                            });
                            await logAction('resolve_dispute', 'dispute', dsp.id, 'Marked resolved');
                            showToast('Dispute resolved.', 'success');
                            await loadAdminData();
                          } catch (err) {
                            showToast(
                              getErrorMessage(err, 'Failed to resolve dispute.'),
                              'error'
                            );
                          }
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
                  try {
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
                  } catch (err) {
                    showToast(getErrorMessage(err, 'Failed to publish announcement.'), 'error');
                  }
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
                  try {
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
                  } catch (err) {
                    showToast(getErrorMessage(err, 'Failed to send notification.'), 'error');
                  }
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
                          try {
                            await deleteAnnouncement(a.id);
                            showToast('Announcement deleted.', 'info');
                            await loadAdminData();
                          } catch (err) {
                            showToast(
                              getErrorMessage(err, 'Failed to delete announcement.'),
                              'error'
                            );
                          }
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
          {/* TAB: KILL REWARDS APPROVAL QUEUE */}
          {activeTab === 'kill_rewards' && (
            <div className="space-y-6">
              <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#13151A] border border-amber-400/25 rounded-xl p-4">
                  <p className="text-[11px] text-[#8E95A5]">Pending Verification</p>
                  <p className="font-mono text-2xl font-bold text-amber-300 tabular-nums mt-0.5">
                    {killRewardRequests.filter((k) => k.status === 'pending').length}
                  </p>
                </div>
                <div className="bg-[#13151A] border border-white/8 rounded-xl p-4">
                  <p className="text-[11px] text-[#8E95A5]">Pending ₹ Value</p>
                  <p className="font-mono text-2xl font-bold text-[#F5F7FA] tabular-nums mt-0.5">
                    {formatRupees(pendingKrTotalInr)}
                  </p>
                </div>
                <div className="bg-[#13151A] border border-[#A3FF12]/25 rounded-xl p-4">
                  <p className="text-[11px] text-[#8E95A5]">Paid Kill Rewards</p>
                  <p className="font-mono text-2xl font-bold text-[#A3FF12] tabular-nums mt-0.5">
                    {formatRupees(paidKrTotalInr)}
                  </p>
                </div>
                <div className="bg-[#13151A] border border-white/8 rounded-xl p-4">
                  <p className="text-[11px] text-[#8E95A5]">Correction Requested</p>
                  <p className="font-mono text-2xl font-bold text-amber-300 tabular-nums mt-0.5">
                    {correctionKrCount}
                  </p>
                </div>
              </section>

              <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                      <Crosshair className="w-5 h-5 text-[#A3FF12]" />
                      Per-Kill Reward Verification Queue
                    </h3>
                    <p className="text-xs text-[#8E95A5]">
                      Verify match kill count &amp; scorecard proof before crediting ₹ to player wallets. Self-approval is blocked automatically.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0C0E] border border-white/10 rounded-lg self-start">
                    {(
                      [
                        ['pending', 'Pending'],
                        ['correction_requested', 'Correction'],
                        ['paid', 'Paid'],
                        ['rejected', 'Rejected'],
                        ['all', `All (${killRewardRequests.length})`],
                      ] as const
                    ).map(([statusKey, label]) => (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => setKrStatusFilter(statusKey)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                          krStatusFilter === statusKey
                            ? 'bg-[#A3FF12] text-[#0B0C0E]'
                            : 'text-[#8E95A5] hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8E95A5] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={krSearch}
                    onChange={(e) => setKrSearch(e.target.value)}
                    placeholder="Search by player, Free Fire UID, tournament, or match ID..."
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs text-[#F5F7FA]"
                  />
                </div>

                {filteredKillRewards.length === 0 ? (
                  <p className="text-xs text-[#8E95A5] py-4">
                    No kill reward requests match the selected filter. Verify a match result in a tournament with Per-Kill ₹ &gt; 0 to generate requests.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {filteredKillRewards.map((req) => {
                      const isSelf = req.userId === profile.uid;
                      const reviewable =
                        req.status === 'pending' || req.status === 'correction_requested';
                      return (
                        <div
                          key={req.id}
                          className="bg-[#0B0C0E] border border-white/8 rounded-xl p-4 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2.5 flex-wrap">
                                <span className="font-mono text-lg font-bold text-[#A3FF12]">
                                  {formatRupees(req.rewardAmount)}
                                </span>
                                <span className="text-sm font-semibold text-[#F5F7FA]">
                                  {req.playerName}
                                </span>
                                <StatusLabel status={req.status} />
                              </div>
                              <p className="text-xs font-mono text-[#8E95A5] mt-1">
                                {req.tournamentName} ·{' '}
                                {req.matchNumber ? `Match #${req.matchNumber}` : req.matchId} ·{' '}
                                <strong className="text-[#F5F7FA]">
                                  {req.verifiedKills} kills × ₹{req.perKillRateInr}
                                </strong>
                                {req.gameUid ? ` · FF UID: ${req.gameUid}` : ''}
                              </p>
                              <p className="text-[11px] font-mono text-[#8E95A5] mt-0.5">
                                Created: {formatDateTime(req.createdAt)}
                                {req.ledgerTransactionId
                                  ? ` · Ledger: ${req.ledgerTransactionId}`
                                  : ''}
                              </p>
                              {req.adminNotes && (
                                <p className="text-xs text-[#8E95A5] mt-1">
                                  Note: {req.adminNotes}
                                </p>
                              )}
                              {isSelf && reviewable && (
                                <p className="text-[11px] text-amber-300 mt-1">
                                  Self-approval blocked: another admin must verify this reward.
                                </p>
                              )}
                            </div>

                            {isSafeImageUrl(req.screenshotUrl) && (
                              <button
                                type="button"
                                onClick={() => setKrScreenshotPreviewUrl(req.screenshotUrl || null)}
                                className="inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-lg bg-[#13151A] border border-white/10 text-xs font-semibold text-[#A3FF12] hover:bg-[#1A1D24] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Inspect Proof
                              </button>
                            )}
                          </div>

                          {reviewable && (
                            <div className="pt-2 border-t border-white/8 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              <input
                                type="text"
                                value={krNotesMap[req.id] ?? ''}
                                onChange={(e) =>
                                  setKrNotesMap((prev) => ({
                                    ...prev,
                                    [req.id]: e.target.value,
                                  }))
                                }
                                placeholder="Admin note / reason (required for reject or correction)"
                                className="flex-1 bg-[#13151A] border border-white/10 rounded-lg px-3 py-2 text-xs"
                              />
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={reviewingKrId === req.id || isSelf}
                                  onClick={() => handleReviewKillReward(req, 'approve')}
                                  className="px-3.5 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-xs hover:bg-[#B8FF47] disabled:opacity-40 cursor-pointer"
                                >
                                  Approve &amp; Credit {formatRupees(req.rewardAmount)}
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewingKrId === req.id}
                                  onClick={() => handleReviewKillReward(req, 'request_correction')}
                                  className="px-3 py-2 rounded-lg bg-amber-500/20 text-amber-300 font-semibold text-xs hover:bg-amber-500/30 disabled:opacity-40 cursor-pointer"
                                >
                                  Request Correction
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewingKrId === req.id}
                                  onClick={() => handleReviewKillReward(req, 'reject')}
                                  className="px-3 py-2 rounded-lg bg-rose-500/20 text-rose-300 font-semibold text-xs hover:bg-rose-500/30 disabled:opacity-40 cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB: AUDIT LOGS */}
          {activeTab === 'audit' && (
            <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                    <History className="w-5 h-5 text-[#A3FF12]" />
                    Administrator Audit Logs ({filteredAuditLogs.length})
                  </h3>
                  <p className="text-xs text-[#8E95A5]">
                    Immutable audit trail of tournament changes, reward credits, wallet actions, and payouts.
                  </p>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8E95A5] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={auditSearch}
                  onChange={(e) => {
                    setAuditSearch(e.target.value);
                    setAuditPage(1);
                  }}
                  placeholder="Filter by actor email, action, target, or details..."
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs text-[#F5F7FA]"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[#8E95A5] border-b border-white/8">
                    <tr>
                      <th className="py-2.5 pr-4">Time</th>
                      <th className="py-2.5 pr-4">Actor</th>
                      <th className="py-2.5 pr-4">Action</th>
                      <th className="py-2.5 pr-4">Target</th>
                      <th className="py-2.5 pr-4">State</th>
                      <th className="py-2.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {paginatedAuditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-[#8E95A5]">
                          No audit logs match your filter.
                        </td>
                      </tr>
                    ) : (
                      paginatedAuditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 pr-4 font-mono text-[#8E95A5] whitespace-nowrap">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="py-2.5 pr-4 text-[#F5F7FA] whitespace-nowrap">
                            {log.actorEmail}{' '}
                            <span className="text-[#A3FF12] uppercase text-[10px]">
                              ({log.actorRole})
                            </span>
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-[#F5F7FA] whitespace-nowrap">
                            {log.action}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-[#8E95A5] whitespace-nowrap">
                            {log.targetType}:{log.targetId}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-[#8E95A5] whitespace-nowrap">
                            {log.previousState || log.newState
                              ? `${log.previousState || '—'} → ${log.newState || '—'}`
                              : '—'}
                          </td>
                          <td className="py-2.5 text-[#8E95A5]">{log.details}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {totalAuditPages > 1 && (
                <div className="flex items-center justify-between pt-2 text-xs text-[#8E95A5]">
                  <span className="font-mono">
                    Page {safeAuditPage} / {totalAuditPages} ({filteredAuditLogs.length} entries)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safeAuditPage <= 1}
                      onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B0C0E] border border-white/10 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={safeAuditPage >= totalAuditPages}
                      onClick={() => setAuditPage((p) => Math.min(totalAuditPages, p + 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B0C0E] border border-white/10 disabled:opacity-40 cursor-pointer"
                    >
                      Next
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Kill Reward Scorecard Preview Modal */}
      {krScreenshotPreviewUrl && isSafeImageUrl(krScreenshotPreviewUrl) && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setKrScreenshotPreviewUrl(null)}
        >
          <div
            className="bg-[#13151A] border border-white/15 rounded-2xl max-w-lg w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display text-lg font-bold text-[#F5F7FA]">
                Match Scorecard Proof
              </h4>
              <button
                type="button"
                onClick={() => setKrScreenshotPreviewUrl(null)}
                aria-label="Close proof preview"
                className="p-1.5 rounded-lg bg-[#1A1D24] text-[#8E95A5] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={krScreenshotPreviewUrl}
              alt="Kill reward scorecard screenshot"
              className="w-full max-h-[70vh] object-contain rounded-xl bg-[#0B0C0E]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
