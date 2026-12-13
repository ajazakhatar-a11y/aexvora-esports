import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase/config';
import { Team, TeamInvitation, TeamMember, UserProfile, VALIDATION_LIMITS } from '../types';

export async function listMyTeams(uid: string): Promise<Team[]> {
  try {
    const q = query(
      collection(db, 'teams'),
      where('memberIds', 'array-contains', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Team);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'teams');
  }
}

export async function createTeam(
  leader: UserProfile,
  input: { name: string; tag: string; format: 'duo' | 'squad' }
): Promise<Team> {
  const name = input.name.trim();
  const tag = input.tag.trim().toUpperCase();

  if (name.length < VALIDATION_LIMITS.TEAM_NAME_MIN || name.length > VALIDATION_LIMITS.TEAM_NAME_MAX) {
    throw new Error('Team name must be 2-50 characters.');
  }
  if (tag.length < VALIDATION_LIMITS.TEAM_TAG_MIN || tag.length > VALIDATION_LIMITS.TEAM_TAG_MAX) {
    throw new Error('Team tag must be 2-8 characters.');
  }

  const id = `team_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const leaderMember: TeamMember = {
    uid: leader.uid,
    username: leader.username,
    fullName: leader.fullName,
    freeFireIgn: leader.freeFireIgn || '',
    avatarUrl: leader.avatarUrl || '',
    role: 'leader',
  };

  try {
    await setDoc(doc(db, 'teams', id), {
      id,
      name,
      tag,
      format: input.format,
      leaderId: leader.uid,
      memberIds: [leader.uid],
      members: [leaderMember],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'teams', id));
    return snap.data() as Team;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `teams/${id}`);
  }
}

export async function inviteTeammate(
  team: Team,
  fromUser: UserProfile,
  toUser: UserProfile
): Promise<void> {
  const maxMembers = team.format === 'duo' ? 2 : 4;
  if (team.memberIds.length >= maxMembers) {
    throw new Error(`This ${team.format} team is already at full capacity (${maxMembers} members).`);
  }
  if (team.memberIds.includes(toUser.uid)) {
    throw new Error(`${toUser.username} is already a member of this team.`);
  }
  if (team.leaderId !== fromUser.uid) {
    throw new Error('Only the team leader can send invitations.');
  }

  const invId = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'teamInvitations', invId), {
      id: invId,
      teamId: team.id,
      teamName: team.name,
      teamTag: team.tag,
      format: team.format,
      fromUid: fromUser.uid,
      fromUsername: fromUser.username,
      toUid: toUser.uid,
      toUsername: toUser.username,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const ntfId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await setDoc(doc(db, 'notifications', ntfId), {
      id: ntfId,
      userId: toUser.uid,
      type: 'team_invite',
      title: 'Team Invitation Received',
      message: `${fromUser.username} invited you to join [${team.tag}] ${team.name} (${team.format.toUpperCase()}).`,
      link: '/teams',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `teamInvitations/${invId}`);
  }
}

export async function listIncomingInvitations(uid: string): Promise<TeamInvitation[]> {
  try {
    const q = query(
      collection(db, 'teamInvitations'),
      where('toUid', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TeamInvitation);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'teamInvitations');
  }
}

export async function listOutgoingInvitations(uid: string): Promise<TeamInvitation[]> {
  try {
    const q = query(
      collection(db, 'teamInvitations'),
      where('fromUid', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TeamInvitation);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'teamInvitations');
  }
}

export async function respondToTeamInvitation(
  invitation: TeamInvitation,
  user: UserProfile,
  decision: 'accepted' | 'rejected'
): Promise<void> {
  const invRef = doc(db, 'teamInvitations', invitation.id);
  const teamRef = doc(db, 'teams', invitation.teamId);

  try {
    await runTransaction(db, async (tx) => {
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) throw new Error('Invitation no longer exists.');
      const currentInv = invSnap.data() as TeamInvitation;
      if (currentInv.status !== 'pending') {
        throw new Error('Invitation has already been resolved.');
      }

      if (decision === 'accepted') {
        const teamSnap = await tx.get(teamRef);
        if (!teamSnap.exists()) throw new Error('Team no longer exists.');
        const team = teamSnap.data() as Team;
        const maxMembers = team.format === 'duo' ? 2 : 4;
        if (team.memberIds.includes(user.uid)) {
          throw new Error('You are already on this team.');
        }
        if (team.memberIds.length >= maxMembers) {
          throw new Error('Team is already full.');
        }

        const newMember: TeamMember = {
          uid: user.uid,
          username: user.username,
          fullName: user.fullName,
          freeFireIgn: user.freeFireIgn || '',
          avatarUrl: user.avatarUrl || '',
          role: 'member',
        };

        tx.update(teamRef, {
          memberIds: [...team.memberIds, user.uid],
          members: [...team.members, newMember],
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(invRef, {
        status: decision,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `teamInvitations/${invitation.id}`);
  }
}

export async function transferTeamLeadership(team: Team, newLeaderUid: string): Promise<void> {
  if (!team.memberIds.includes(newLeaderUid)) {
    throw new Error('Selected player must be a current member of the team.');
  }
  const updatedMembers = team.members.map((m) => ({
    ...m,
    role: (m.uid === newLeaderUid ? 'leader' : 'member') as 'leader' | 'member',
  }));
  try {
    await updateDoc(doc(db, 'teams', team.id), {
      leaderId: newLeaderUid,
      members: updatedMembers,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `teams/${team.id}`);
  }
}

export async function removeOrLeaveTeam(team: Team, targetUid: string): Promise<void> {
  if (targetUid === team.leaderId) {
    throw new Error('Transfer leadership before leaving, or disband the team.');
  }
  try {
    await updateDoc(doc(db, 'teams', team.id), {
      memberIds: team.memberIds.filter((id) => id !== targetUid),
      members: team.members.filter((m) => m.uid !== targetUid),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `teams/${team.id}`);
  }
}

export async function deleteTeam(teamId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'teams', teamId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `teams/${teamId}`);
  }
}
