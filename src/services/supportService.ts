import {
  collection,
  doc,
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
import { ResultDispute, SupportReport, TicketStatus, VALIDATION_LIMITS } from '../types';

export async function submitSupportReport(params: {
  userId: string;
  username: string;
  category: SupportReport['category'];
  subject: string;
  description: string;
}): Promise<string> {
  const subject = params.subject.trim();
  const description = params.description.trim();
  if (subject.length < VALIDATION_LIMITS.SUBJECT_MIN || subject.length > VALIDATION_LIMITS.SUBJECT_MAX) {
    throw new Error('Subject must be 3-140 characters.');
  }
  if (description.length < VALIDATION_LIMITS.REPORT_DESC_MIN || description.length > VALIDATION_LIMITS.REPORT_DESC_MAX) {
    throw new Error('Description must be 10-2000 characters.');
  }

  const id = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'reports', id), {
      id,
      userId: params.userId,
      username: params.username.slice(0, 32),
      category: params.category,
      subject,
      description,
      status: 'open' as TicketStatus,
      adminResponse: '',
      resolvedBy: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
  }
}

export async function listMyReports(uid: string): Promise<SupportReport[]> {
  try {
    const q = query(collection(db, 'reports'), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SupportReport);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function listAllReports(maxCount = 50): Promise<SupportReport[]> {
  try {
    const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SupportReport);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function adminResolveReport(params: {
  reportId: string;
  adminUid: string;
  status: TicketStatus;
  adminResponse: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', params.reportId), {
      status: params.status,
      adminResponse: params.adminResponse.trim().slice(0, 2000),
      resolvedBy: params.adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${params.reportId}`);
  }
}

export async function submitResultDispute(params: {
  userId: string;
  username: string;
  tournamentId: string;
  matchId: string;
  resultId: string;
  reason: string;
  evidenceNote?: string;
}): Promise<string> {
  const reason = params.reason.trim();
  if (reason.length < VALIDATION_LIMITS.DISPUTE_REASON_MIN || reason.length > VALIDATION_LIMITS.DISPUTE_REASON_MAX) {
    throw new Error('Dispute reason must be 10-1500 characters.');
  }

  const id = `dsp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'disputes', id), {
      id,
      userId: params.userId,
      username: params.username.slice(0, 32),
      tournamentId: params.tournamentId,
      matchId: params.matchId,
      resultId: params.resultId,
      reason,
      evidenceNote: (params.evidenceNote || '').trim().slice(0, 1000),
      status: 'open' as TicketStatus,
      resolutionNote: '',
      resolvedBy: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `disputes/${id}`);
  }
}

export async function listMyDisputes(uid: string): Promise<ResultDispute[]> {
  try {
    const q = query(collection(db, 'disputes'), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ResultDispute);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'disputes');
  }
}

export async function listAllDisputes(maxCount = 50): Promise<ResultDispute[]> {
  try {
    const q = query(collection(db, 'disputes'), orderBy('createdAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ResultDispute);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'disputes');
  }
}

export async function adminResolveDispute(params: {
  disputeId: string;
  adminUid: string;
  status: TicketStatus;
  resolutionNote: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'disputes', params.disputeId), {
      status: params.status,
      resolutionNote: params.resolutionNote.trim().slice(0, 1500),
      resolvedBy: params.adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `disputes/${params.disputeId}`);
  }
}
