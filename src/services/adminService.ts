import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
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
  PlatformSettings,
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

export async function fetchAdminDashboardMetrics(): Promise<AdminDashboardMetrics> {
  try {
    const [
      totalPlayersSnap,
      activePlayersSnap,
      totalTournamentsSnap,
      upcomingTournamentsSnap,
      liveTournamentsSnap,
      completedTournamentsSnap,
      totalMatchesSnap,
      pendingResultsSnap,
      pendingDisputesSnap,
    ] = await Promise.all([
      getCountFromServer(collection(db, 'users')),
      getCountFromServer(query(collection(db, 'users'), where('status', '==', 'active'))),
      getCountFromServer(collection(db, 'tournaments')),
      getCountFromServer(
        query(collection(db, 'tournaments'), where('status', 'in', ['upcoming', 'registration_open']))
      ),
      getCountFromServer(query(collection(db, 'tournaments'), where('status', '==', 'live'))),
      getCountFromServer(query(collection(db, 'tournaments'), where('status', '==', 'completed'))),
      getCountFromServer(collection(db, 'matches')),
      getCountFromServer(
        query(collection(db, 'results'), where('status', 'in', ['pending', 'under_review']))
      ),
      getCountFromServer(
        query(collection(db, 'disputes'), where('status', 'in', ['open', 'in_progress']))
      ),
    ]);

    return {
      totalPlayers: totalPlayersSnap.data().count,
      activePlayers: activePlayersSnap.data().count,
      totalTournaments: totalTournamentsSnap.data().count,
      upcomingTournaments: upcomingTournamentsSnap.data().count,
      liveTournaments: liveTournamentsSnap.data().count,
      completedTournaments: completedTournamentsSnap.data().count,
      totalMatches: totalMatchesSnap.data().count,
      pendingResults: pendingResultsSnap.data().count,
      pendingDisputes: pendingDisputesSnap.data().count,
    };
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
