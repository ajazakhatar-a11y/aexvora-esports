import { Timestamp } from 'firebase/firestore';

export type UserRole = 'player' | 'admin' | 'super_admin';
export type AccountStatus = 'active' | 'suspended';
export type TeamFormat = 'solo' | 'duo' | 'squad';
export type TournamentStatus =
  | 'unpublished'
  | 'upcoming'
  | 'registration_open'
  | 'full'
  | 'registration_closed'
  | 'live'
  | 'completed'
  | 'cancelled';
export type MatchStatus = 'scheduled' | 'live' | 'completed' | 'cancelled';
export type ResultStatus = 'pending' | 'under_review' | 'verified' | 'published' | 'disputed';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type LeaderboardScope = 'overall' | 'tournament' | 'weekly' | 'monthly';
export type RegistrationApprovalStatus = 'pending' | 'approved' | 'rejected';

// Validation constants synchronized directly with firebase-blueprint.json & firestore.rules
export const VALIDATION_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  USERNAME_PATTERN: /^[a-zA-Z0-9_]+$/,
  FULL_NAME_MIN: 2,
  FULL_NAME_MAX: 80,
  USERNAME_MIN: 3,
  USERNAME_MAX: 32,
  FF_IGN_MAX: 40,
  FF_UID_MAX: 24,
  TOURNAMENT_NAME_MIN: 3,
  TOURNAMENT_NAME_MAX: 120,
  DESCRIPTION_MAX: 2000,
  TEAM_NAME_MIN: 2,
  TEAM_NAME_MAX: 50,
  TEAM_TAG_MIN: 2,
  TEAM_TAG_MAX: 8,
  SUBJECT_MIN: 3,
  SUBJECT_MAX: 140,
  REPORT_DESC_MIN: 10,
  REPORT_DESC_MAX: 2000,
  DISPUTE_REASON_MIN: 10,
  DISPUTE_REASON_MAX: 1500,
} as const;

export interface PlayerStats {
  totalTournaments: number;
  totalMatches: number;
  totalKills: number;
  totalWins: number;
  totalPoints: number;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  username: string;
  avatarUrl?: string;
  freeFireIgn?: string;
  freeFireUid?: string;
  role: UserRole;
  status: AccountStatus;
  stats: PlayerStats;
  achievements: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface NotificationPrefs {
  registration: boolean;
  roomPublished: boolean;
  results: boolean;
  teamInvites: boolean;
  announcements: boolean;
  pushEnabled: boolean;
}

export interface UserPrivateAccount {
  uid: string;
  email: string;
  emailVerified: boolean;
  firstName?: string;
  lastName?: string;
  phone?: string;
  promoCode?: string;
  notificationPrefs: NotificationPrefs;
  updatedAt: Timestamp;
}

export interface AdminRoleDoc {
  uid: string;
  email: string;
  role: 'admin' | 'super_admin';
  assignedBy: string;
  createdAt: Timestamp;
}

export interface ScoringConfig {
  killPoints: number;
  bonusPoints: number;
  perKillRewardInr?: number;
  rewardRateLocked?: boolean;
  placementPoints: Record<string, number>;
}

export interface Tournament {
  id: string;
  name: string;
  description: string;
  bannerUrl?: string;
  game: string;
  gameMode: string;
  teamFormat: TeamFormat;
  map: string;
  entryType: 'free' | 'virtual_points';
  entryCostPoints?: number;
  minTeamSize?: number;
  maxTeamSize?: number;
  requireApproval?: boolean;
  maxSlots: number;
  registeredCount: number;
  registrationStart: string;
  registrationDeadline: string;
  matchDate: string;
  matchTime: string;
  rules: string[];
  scoringConfig: ScoringConfig;
  rewardPoolPoints?: number;
  prizeInfo?: string;
  rewardBadges?: string[];
  rewardAchievements?: string[];
  status: TournamentStatus;
  featured: boolean;
  isDemo: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Registration {
  id: string;
  tournamentId: string;
  tournamentName: string;
  teamFormat: TeamFormat;
  userId: string;
  leaderId: string;
  teamId?: string | null;
  participantName: string;
  freeFireIgn?: string;
  freeFireUid?: string;
  memberIds: string[];
  slotNumber: number;
  status: 'confirmed' | 'cancelled';
  approvalStatus?: RegistrationApprovalStatus;
  rejectionReason?: string;
  entryCostPaid?: number;
  reviewedBy?: string;
  createdAt: Timestamp;
}

export interface TeamMember {
  uid: string;
  username: string;
  fullName: string;
  freeFireIgn?: string;
  avatarUrl?: string;
  role: 'leader' | 'member';
}

export interface Team {
  id: string;
  name: string;
  tag: string;
  format: 'duo' | 'squad';
  leaderId: string;
  memberIds: string[];
  members: TeamMember[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TeamInvitation {
  id: string;
  teamId: string;
  teamName: string;
  teamTag: string;
  format: 'duo' | 'squad';
  fromUid: string;
  fromUsername: string;
  toUid: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Match {
  id: string;
  tournamentId: string;
  tournamentName: string;
  matchNumber: number;
  roundName: string;
  map: string;
  scheduledDate: string;
  scheduledTime: string;
  roomReleaseAt?: string;
  roomPublished: boolean;
  status: MatchStatus;
  isDemo: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MatchRoomCredentials {
  roomId: string;
  roomPassword: string;
  releaseNotes?: string;
  updatedBy: string;
  updatedAt: Timestamp;
}

export interface ScoreAuditEntry {
  editedBy: string;
  previousTotal: number;
  newTotal: number;
  reason: string;
  timestamp: string;
}

export interface MatchResult {
  id: string;
  tournamentId: string;
  tournamentName: string;
  matchId: string;
  participantId: string;
  participantName: string;
  submittedBy: string;
  kills: number;
  placement: number;
  killPoints: number;
  placementPoints: number;
  bonusPoints: number;
  totalPoints: number;
  screenshotUrl?: string;
  status: ResultStatus;
  verifiedBy?: string | null;
  scoreHistory: ScoreAuditEntry[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LeaderboardEntry {
  id: string;
  scope: LeaderboardScope;
  tournamentId?: string | null;
  periodKey?: string;
  subjectId: string;
  subjectName: string;
  avatarUrl?: string;
  totalKills: number;
  placementPoints: number;
  bonusPoints: number;
  totalPoints: number;
  matchesPlayed: number;
  wins: number;
  isDemo: boolean;
  updatedAt: Timestamp;
}

export type NotificationType =
  | 'registration'
  | 'reminder'
  | 'room_published'
  | 'results'
  | 'cancellation'
  | 'schedule_change'
  | 'team_invite'
  | 'announcement'
  | 'wallet_topup'
  | 'wallet_withdrawal'
  | 'kill_reward'
  | 'admin_payment_alert';

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: Timestamp;
}

export interface VirtualWallet {
  userId: string;
  availablePoints: number;
  reservedPoints?: number;
  earnedPoints: number;
  spentPoints: number;
  lastTransactionId?: string;
  updatedAt: Timestamp;
}

export type WalletTransactionType =
  | 'reward'
  | 'tournament_activity'
  | 'tournament_entry'
  | 'admin_adjustment'
  | 'deposit'
  | 'withdrawal'
  | 'refund'
  | 'reversal';

export interface WalletTransaction {
  id: string;
  userId: string;
  type: WalletTransactionType;
  amount: number;
  balanceAfter: number;
  description: string;
  currency?: 'INR';
  direction?: 'credit' | 'debit';
  previousBalance?: number;
  updatedBalance?: number;
  paymentReference?: string;
  gatewayReference?: string;
  status?: 'pending' | 'completed' | 'failed' | 'reversed';
  idempotencyKey?: string;
  referenceId?: string;
  tournamentId?: string;
  flagged?: boolean;
  flagReason?: string;
  reviewStatus?: 'clear' | 'flagged' | 'reviewed';
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  createdBy: string;
  createdAt: Timestamp;
}

export type PaymentProviderMode = 'manual_upi' | 'razorpay' | 'cashfree';
export type PaymentMethod =
  | 'phonepe'
  | 'gpay'
  | 'paytm'
  | 'bhim'
  | 'fampay'
  | 'upi_qr'
  | 'upi_intent'
  | 'gateway'
  | 'manual_upi'
  | 'razorpay'
  | 'cashfree';
export type VerificationSource = 'manual_bank_check' | 'gateway_webhook' | 'gateway_api' | 'sms_webhook';

export interface PaymentSettings {
  id: string;
  qrImageUrl: string;
  upiId?: string;
  merchantName: string;
  note?: string;
  bankAccountHint?: string;
  verificationMode?: PaymentProviderMode;
  gatewayActive?: boolean;
  minAmount?: number;
  maxAmount?: number;
  feeFlat?: number;
  feePercent?: number;
  upiIntentEnabled?: boolean;
  qrFallbackEnabled?: boolean;
  enabled: boolean;
  updatedBy: string;
  updatedAt: Timestamp;
}

export type TopupRequestStatus =
  | 'pending'
  | 'created'
  | 'payment_submitted'
  | 'verification_pending'
  | 'verified'
  | 'approved'
  | 'success'
  | 'rejected'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'refunded'
  | 'reversed';

export type WithdrawalStatus =
  | 'REQUESTED'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'REJECTED'
  | 'REVERSED'
  | 'pending'
  | 'approved'
  | 'rejected';

export interface StatusHistoryEntry {
  actorId: string;
  actorRole: 'player' | 'admin' | 'super_admin' | 'system';
  previousStatus: TopupRequestStatus | WithdrawalStatus | 'none';
  newStatus: TopupRequestStatus | WithdrawalStatus;
  reason: string;
  timestamp: string;
}

export interface WalletTopupRequest {
  id: string;
  userId: string;
  username: string;
  amount: number;
  currency?: 'INR';
  utrNumber: string;
  screenshotUrl?: string;
  note?: string;
  paymentMethod?: PaymentMethod;
  verificationSource?: VerificationSource;
  gatewayProvider?: PaymentProviderMode;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  verifiedAmount?: number;
  statusHistory?: StatusHistoryEntry[];
  status: TopupRequestStatus;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  reversedBy?: string;
  reversedAt?: Timestamp;
  createdAt: Timestamp;
}

export interface WalletWithdrawalRequest {
  id: string;
  userId: string;
  username: string;
  amount: number;
  currency?: 'INR';
  upiId: string;
  maskedUpiId?: string;
  accountName?: string;
  payoutMethod?: 'upi';
  fundsReserved?: boolean;
  status: WithdrawalStatus | TopupRequestStatus;
  payoutUtr?: string;
  providerReference?: string;
  ledgerTransactionId?: string;
  rejectionReason?: string;
  statusHistory?: StatusHistoryEntry[];
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  settledAt?: Timestamp;
  createdAt: Timestamp;
}

export type KillRewardStatus = 'pending' | 'paid' | 'rejected' | 'correction_requested';

export interface KillRewardRequest {
  id: string;
  tournamentId: string;
  tournamentName: string;
  matchId: string;
  matchNumber?: number;
  participantId: string;
  participantName: string;
  userId: string;
  playerName: string;
  gameUid?: string;
  verifiedKills: number;
  perKillRateInr: number;
  rewardAmount: number;
  currency: 'INR';
  screenshotUrl?: string;
  resultId: string;
  status: KillRewardStatus;
  adminNotes?: string;
  approvedBy?: string | null;
  approvedAt?: Timestamp;
  reviewedBy?: string | null;
  reviewedAt?: Timestamp;
  ledgerTransactionId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TournamentWinner {
  id: string;
  tournamentId: string;
  tournamentName: string;
  placement: number;
  winnerUid: string;
  participantName: string;
  awardedPoints: number;
  awardedBadge?: string;
  awardedAchievement?: string;
  publishedBy: string;
  createdAt: Timestamp;
}

export interface SupportReport {
  id: string;
  userId: string;
  username: string;
  category: 'complaint' | 'technical' | 'suspicious_activity' | 'general';
  subject: string;
  description: string;
  status: TicketStatus;
  adminResponse?: string;
  resolvedBy?: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ResultDispute {
  id: string;
  userId: string;
  username: string;
  tournamentId: string;
  matchId: string;
  resultId: string;
  reason: string;
  evidenceNote?: string;
  status: TicketStatus;
  resolutionNote?: string;
  resolvedBy?: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  priority: 'normal' | 'high';
  authorId: string;
  authorName: string;
  active: boolean;
  isDemo: boolean;
  createdAt: Timestamp;
}

export interface AdminAuditLog {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: 'admin' | 'super_admin';
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  previousState?: string;
  newState?: string;
  createdAt: Timestamp;
}

export interface PlatformSettings {
  platformName: string;
  maintenanceMode: boolean;
  allowRegistrations: boolean;
  defaultKillPoints: number;
  defaultBonusPoints: number;
  supportedGames: string[];
  updatedBy: string;
  updatedAt: Timestamp;
}

export interface HomeBanner {
  id: string;
  imageUrl: string;
  title?: string;
  description?: string;
  linkUrl?: string;
  order: number;
  active: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ContactSettings {
  id: string;
  missionText: string;
  email: string;
  phone: string;
  telegramUrl: string;
  whatsappUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  address: string;
  updatedBy: string;
  updatedAt: Timestamp;
}

export interface PromoCode {
  code: string;
  description?: string;
  active: boolean;
  createdBy: string;
  createdAt: Timestamp;
}

export interface UsernameReservation {
  uid: string;
  username: string;
  createdAt: Timestamp;
}

