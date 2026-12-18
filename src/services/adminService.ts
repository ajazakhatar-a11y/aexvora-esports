import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase/config';
import {
  AdminAuditLog,
  AdminRoleDoc,
  Announcement,
  Match,
  MatchResult,
  PlatformSettings,
  ResultDispute,
  Tournament,
  UserProfile,
  UserRole,
} from '../types';

export interface AdminDashboardMetrics {
  totalPlayers: number;
  activePlayers: number;
  totalTournaments: number;
  upcomingTournaments: number;
  liveTournaments: number;
  completedTournaments: number;
  totalMatches: number;
  pendingResults: number;
  pendingDisputes: number;
}

export function computeAdminMetricsFromLists(lists: {
  players: Pick<UserProfile, 'status'>[];
  tournaments: Pick<Tournament, 'status'>[];
  matches: Pick<Match, 'id'>[];
  results: Pick<MatchResult, 'status'>[];
  disputes: Pick<ResultDispute, 'status'>[];
}): AdminDashboardMetrics {
  return {
    totalPlayers: lists.players.length,
    activePlayers: lists.players.filter((p) => p.status === 'active').length,
    totalTournaments: lists.tournaments.length,
    upcomingTournaments: lists.tournaments.filter(
      (t) => t.status === 'upcoming' || t.status === 'registration_open'
    ).length,
    liveTournaments: lists.tournaments.filter((t) => t.status === 'live').length,
    completedTournaments: lists.tournaments.filter((t) => t.status === 'completed').length,
    totalMatches: lists.matches.length,
    pendingResults: lists.results.filter(
      (r) => r.status === 'pending' || r.status === 'under_review'
    ).length,
    pendingDisputes: lists.disputes.filter(
      (d) => d.status === 'open' || d.status === 'in_progress'
    ).length,
  };
}

export async function fetchAdminDashboardMetrics(): Promise<AdminDashboardMetrics> {
  try {
    const [usersSnap, tournamentsSnap, matchesSnap, resultsSnap, disputesSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(500))),
      getDocs(query(collection(db, 'tournaments'), limit(500))),
      getDocs(query(collection(db, 'matches'), limit(500))),
      getDocs(
        query(collection(db, 'results'), where('status', 'in', ['pending', 'under_review']), limit(500))
      ),
      getDocs(
        query(collection(db, 'disputes'), where('status', 'in', ['open', 'in_progress']), limit(500))
      ),
    ]);

    return computeAdminMetricsFromLists({
      players: usersSnap.docs.map((d) => d.data() as UserProfile),
      tournaments: tournamentsSnap.docs.map((d) => d.data() as Tournament),
      matches: matchesSnap.docs.map((d) => d.data() as Match),
      results: resultsSnap.docs.map((d) => d.data() as MatchResult),
      disputes: disputesSnap.docs.map((d) => d.data() as ResultDispute),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_metrics');
  }
}

export async function listAllPlayersForAdmin(maxCount = 80): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function adminSetPlayerStatus(
  targetUid: string,
  status: 'active' | 'suspended'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function listAnnouncements(onlyActive = true): Promise<Announcement[]> {
  try {
    const q = onlyActive
      ? query(collection(db, 'announcements'), where('active', '==', true), limit(20))
      : query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Announcement)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'announcements');
  }
}

export async function createAnnouncement(params: {
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  priority: 'normal' | 'high';
}): Promise<string> {
  const id = `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'announcements', id), {
      id,
      title: params.title.trim().slice(0, 140),
      body: params.body.trim().slice(0, 2000),
      priority: params.priority,
      authorId: params.authorId,
      authorName: params.authorName.slice(0, 60),
      active: true,
      isDemo: false,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
  }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
  }
}

export async function writeAdminAuditLog(params: {
  actorId: string;
  actorEmail: string;
  actorRole: 'admin' | 'super_admin';
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  previousState?: string;
  newState?: string;
}): Promise<void> {
  const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'adminLogs', id), {
      id,
      actorId: params.actorId,
      actorEmail: params.actorEmail.slice(0, 254),
      actorRole: params.actorRole,
      action: params.action.slice(0, 100),
      targetType: params.targetType.slice(0, 60),
      targetId: params.targetId.slice(0, 128),
      details: params.details.slice(0, 1000),
      ...(params.previousState ? { previousState: params.previousState.slice(0, 300) } : {}),
      ...(params.newState ? { newState: params.newState.slice(0, 300) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `adminLogs/${id}`);
  }
}

export async function listAdminAuditLogs(maxCount = 60): Promise<AdminAuditLog[]> {
  try {
    const q = query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminAuditLog);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adminLogs');
  }
}

export async function listAdminRoles(): Promise<AdminRoleDoc[]> {
  try {
    const q = query(collection(db, 'admins'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminRoleDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admins');
  }
}

export async function superAdminAssignRole(params: {
  targetUid: string;
  targetEmail: string;
  role: UserRole;
  superAdminUid: string;
}): Promise<void> {
  try {
    if (params.role === 'player') {
      await deleteDoc(doc(db, 'admins', params.targetUid));
    } else {
      await setDoc(doc(db, 'admins', params.targetUid), {
        uid: params.targetUid,
        email: params.targetEmail.slice(0, 254),
        role: params.role,
        assignedBy: params.superAdminUid,
        createdAt: serverTimestamp(),
      });
    }
    await updateDoc(doc(db, 'users', params.targetUid), {
      role: params.role,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${params.targetUid}`);
  }
}

export async function getPlatformSettings(): Promise<PlatformSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'global'));
    return snap.exists() ? (snap.data() as PlatformSettings) : null;
  } catch {
    return null;
  }
}

export async function updatePlatformSettings(
  superAdminUid: string,
  settings: Omit<PlatformSettings, 'updatedBy' | 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'platformSettings', 'global'), {
      ...settings,
      updatedBy: superAdminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformSettings/global');
  }
}
