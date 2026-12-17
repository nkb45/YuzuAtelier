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
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  buildEmailAllowlistDocIdBrowser,
  buildUidAllowlistDocId,
} from '../utils/aiAccessUtils';

export interface AiAccessConfigDoc {
  id: 'global';
  aiEnabled: boolean;
  flashliteDailyLimit: number;
  gemmaDailyLimit: number;
  globalFlashliteDailyLimit: number;
  globalGemmaDailyLimit: number;
  updatedByUid: string;
  updatedAt?: string;
}

export interface AiAllowedUserDoc {
  id: string;
  matchType: 'email' | 'uid';
  targetValue: string;
  label: string;
  enabled: boolean;
  addedByUid: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AiAccessRequestDoc {
  uid: string;
  email: string;
  displayName: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: string;
  updatedAt?: string;
}

export interface AiServerOverview {
  todayKey: string;
  globalUsed: {
    flashlite: number;
    gemma: number;
  };
  limits: {
    flashliteDailyLimit: number;
    gemmaDailyLimit: number;
    globalFlashliteDailyLimit: number;
    globalGemmaDailyLimit: number;
    aiEnabled: boolean;
  };
  activeUsersToday: number;
  envAllowlistCount: number;
  envAdminCount: number;
  resetAt: string;
}

function timestampToIsoString(val: unknown): string | undefined {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') {
    return val;
  }
  return undefined;
}

function clampInt(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export async function invalidateServerAiCache(): Promise<void> {
  try {
    const user = auth.currentUser;
    if (!user) return;
    const idToken = await user.getIdToken();
    await fetch('/api/ai/admin/invalidate-cache', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    });
  } catch {
    // Non-fatal; TTL cache expires automatically
  }
}

export async function fetchServerAiOverview(): Promise<AiServerOverview | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const idToken = await user.getIdToken();
  const res = await fetch('/api/ai/admin/overview', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(errBody?.message || `Failed to load AI admin overview (${res.status})`);
  }
  return (await res.json()) as AiServerOverview;
}

export async function fetchAiAccessConfig(defaults?: {
  flashliteDailyLimit?: number;
  gemmaDailyLimit?: number;
}): Promise<AiAccessConfigDoc> {
  const path = 'aiAccessConfig/global';
  try {
    const snap = await getDoc(doc(db, 'aiAccessConfig', 'global'));
    if (!snap.exists()) {
      return {
        id: 'global',
        aiEnabled: true,
        flashliteDailyLimit: defaults?.flashliteDailyLimit ?? 100,
        gemmaDailyLimit: defaults?.gemmaDailyLimit ?? 500,
        globalFlashliteDailyLimit: 0,
        globalGemmaDailyLimit: 0,
        updatedByUid: '',
      };
    }
    const d = snap.data() as Record<string, unknown>;
    return {
      id: 'global',
      aiEnabled: d.aiEnabled !== false,
      flashliteDailyLimit: clampInt(Number(d.flashliteDailyLimit), 1, 10000, defaults?.flashliteDailyLimit ?? 100),
      gemmaDailyLimit: clampInt(Number(d.gemmaDailyLimit), 1, 50000, defaults?.gemmaDailyLimit ?? 500),
      globalFlashliteDailyLimit: clampInt(Number(d.globalFlashliteDailyLimit), 0, 1000000, 0),
      globalGemmaDailyLimit: clampInt(Number(d.globalGemmaDailyLimit), 0, 1000000, 0),
      updatedByUid: typeof d.updatedByUid === 'string' ? d.updatedByUid : '',
      updatedAt: timestampToIsoString(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveAiAccessConfig(
  actorUid: string,
  input: {
    aiEnabled: boolean;
    flashliteDailyLimit: number;
    gemmaDailyLimit: number;
    globalFlashliteDailyLimit: number;
    globalGemmaDailyLimit: number;
  }
): Promise<AiAccessConfigDoc> {
  const path = 'aiAccessConfig/global';
  const ref = doc(db, 'aiAccessConfig', 'global');
  const sanitized = {
    id: 'global' as const,
    aiEnabled: Boolean(input.aiEnabled),
    flashliteDailyLimit: clampInt(input.flashliteDailyLimit, 1, 10000, 100),
    gemmaDailyLimit: clampInt(input.gemmaDailyLimit, 1, 50000, 500),
    globalFlashliteDailyLimit: clampInt(input.globalFlashliteDailyLimit, 0, 1000000, 0),
    globalGemmaDailyLimit: clampInt(input.globalGemmaDailyLimit, 0, 1000000, 0),
    updatedByUid: actorUid,
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    }
    await invalidateServerAiCache();
    return {
      ...sanitized,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listAiAllowedUsers(): Promise<AiAllowedUserDoc[]> {
  const colPath = 'aiAllowedUsers';
  try {
    const q = query(collection(db, colPath), orderBy('updatedAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      return {
        id: docSnap.id,
        matchType: d.matchType === 'uid' ? 'uid' : 'email',
        targetValue: typeof d.targetValue === 'string' ? d.targetValue : '',
        label: typeof d.label === 'string' ? d.label : '',
        enabled: d.enabled !== false,
        addedByUid: typeof d.addedByUid === 'string' ? d.addedByUid : '',
        createdAt: timestampToIsoString(d.createdAt),
        updatedAt: timestampToIsoString(d.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function upsertAiAllowedUser(
  actorUid: string,
  params: {
    matchType: 'email' | 'uid';
    targetValue: string;
    label?: string;
    enabled?: boolean;
  }
): Promise<AiAllowedUserDoc> {
  const cleanTarget =
    params.matchType === 'email'
      ? params.targetValue.trim().toLowerCase()
      : params.targetValue.trim();

  if (params.matchType === 'email') {
    if (!cleanTarget || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTarget) || cleanTarget.length > 254) {
      throw new Error('有効なメールアドレスを入力してください。');
    }
  } else if (!/^[A-Za-z0-9_-]{1,120}$/.test(cleanTarget)) {
    throw new Error('有効な Firebase UID（英数字・_・- のみ）を入力してください。');
  }

  const entryId =
    params.matchType === 'email'
      ? await buildEmailAllowlistDocIdBrowser(cleanTarget)
      : buildUidAllowlistDocId(cleanTarget);

  const label = (params.label || '').trim().slice(0, 80);
  const enabled = params.enabled !== false;
  const docPath = `aiAllowedUsers/${entryId}`;
  const docRef = doc(db, 'aiAllowedUsers', entryId);

  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, {
        label,
        enabled,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: entryId,
        matchType: params.matchType,
        targetValue: cleanTarget,
        label,
        enabled,
        addedByUid: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await invalidateServerAiCache();
    return {
      id: entryId,
      matchType: params.matchType,
      targetValue: cleanTarget,
      label,
      enabled,
      addedByUid: actorUid,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function toggleAiAllowedUser(entryId: string, enabled: boolean): Promise<void> {
  const docPath = `aiAllowedUsers/${entryId}`;
  try {
    await updateDoc(doc(db, 'aiAllowedUsers', entryId), {
      enabled: Boolean(enabled),
      updatedAt: serverTimestamp(),
    });
    await invalidateServerAiCache();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function removeAiAllowedUser(entryId: string): Promise<void> {
  const docPath = `aiAllowedUsers/${entryId}`;
  try {
    await deleteDoc(doc(db, 'aiAllowedUsers', entryId));
    await invalidateServerAiCache();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function listAiAccessRequests(): Promise<AiAccessRequestDoc[]> {
  const colPath = 'aiAccessRequests';
  try {
    const q = query(collection(db, colPath), orderBy('updatedAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const status =
        d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending';
      return {
        uid: typeof d.uid === 'string' ? d.uid : docSnap.id,
        email: typeof d.email === 'string' ? d.email : '',
        displayName: typeof d.displayName === 'string' ? d.displayName : 'Creator',
        note: typeof d.note === 'string' ? d.note : '',
        status,
        createdAt: timestampToIsoString(d.createdAt),
        updatedAt: timestampToIsoString(d.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function fetchMyAiAccessRequest(uid: string): Promise<AiAccessRequestDoc | null> {
  const docPath = `aiAccessRequests/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'aiAccessRequests', uid));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const status =
      d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending';
    return {
      uid: typeof d.uid === 'string' ? d.uid : snap.id,
      email: typeof d.email === 'string' ? d.email : '',
      displayName: typeof d.displayName === 'string' ? d.displayName : 'Creator',
      note: typeof d.note === 'string' ? d.note : '',
      status,
      createdAt: timestampToIsoString(d.createdAt),
      updatedAt: timestampToIsoString(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }
}

export async function submitMyAiAccessRequest(
  actor: { uid: string; email: string; displayName: string },
  note: string
): Promise<AiAccessRequestDoc> {
  const docPath = `aiAccessRequests/${actor.uid}`;
  const ref = doc(db, 'aiAccessRequests', actor.uid);
  const cleanEmail = actor.email.trim().toLowerCase();
  const cleanName = (actor.displayName || cleanEmail.split('@')[0] || 'Creator').trim().slice(0, 64);
  const cleanNote = note.trim().slice(0, 200);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        displayName: cleanName,
        note: cleanNote,
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: actor.uid,
        email: cleanEmail,
        displayName: cleanName,
        note: cleanNote,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      uid: actor.uid,
      email: cleanEmail,
      displayName: cleanName,
      note: cleanNote,
      status: 'pending',
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function reviewAiAccessRequest(
  actorUid: string,
  reqItem: AiAccessRequestDoc,
  decision: 'approved' | 'rejected'
): Promise<void> {
  const docPath = `aiAccessRequests/${reqItem.uid}`;
  try {
    if (decision === 'approved') {
      await upsertAiAllowedUser(actorUid, {
        matchType: 'email',
        targetValue: reqItem.email,
        label: reqItem.displayName,
        enabled: true,
      });
    }
    await updateDoc(doc(db, 'aiAccessRequests', reqItem.uid), {
      status: decision,
      updatedAt: serverTimestamp(),
    });
    await invalidateServerAiCache();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}
