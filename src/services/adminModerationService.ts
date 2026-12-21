import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  deletePublishedExtension,
  setPublishedExtensionStatus,
} from './extensionStoreService';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'nkbwindow@outlook.jp';

export async function checkClientAdminAccess(user: User | null | undefined): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  const email = (user.email || '').trim().toLowerCase();
  if (email === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  try {
    const tokenResult = await user.getIdTokenResult();
    if (tokenResult?.claims?.yuzuAdmin === true) return true;
  } catch {
    // continue to Firestore check
  }
  if (!VALID_ID_RE.test(user.uid)) return false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export type ModerationContentKind = 'widget' | 'plugin' | 'theme' | 'legacy-theme';

export interface AdminContentItem {
  id: string;
  docId: string;
  collectionName: 'publishedExtensions' | 'publishedThemes';
  kind: ModerationContentKind;
  name: string;
  displayName: string;
  description: string;
  author: string;
  authorUid: string;
  authorHandle?: string;
  version: string;
  status: 'published' | 'unpublished';
  likeCount: number;
  installCount: number;
  featured: boolean;
  updatedAt: string;
}

export interface AdminAccountSuspension {
  uid: string;
  status: 'suspended' | 'deleted';
  reason: string;
  suspendedByUid: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminAccountRecord {
  uid: string;
  displayName: string;
  email: string;
  handle?: string;
  photoURL?: string;
  hasUserDoc: boolean;
  hasPublicProfile: boolean;
  isPublicProfileVisible: boolean;
  suspension: AdminAccountSuspension | null;
  uploadedCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AccountDeleteOptions {
  reason: string;
  handle?: string;
  itemMode: 'keep' | 'unpublish' | 'delete';
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_HANDLE_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString().slice(0, 10);
  }
  if (typeof val === 'string' && val.trim()) {
    return val.slice(0, 10);
  }
  return '';
}

function safeHttpsUrl(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim().slice(0, 500);
  return /^https:\/\/.+$/i.test(trimmed) ? trimmed : undefined;
}

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : '';
  return (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    /permission|insufficient/i.test(msg)
  );
}

export async function fetchMyAccountSuspension(
  uid: string
): Promise<AdminAccountSuspension | null> {
  const cleanUid = uid.trim();
  if (!VALID_ID_RE.test(cleanUid)) return null;
  try {
    const snap = await getDoc(doc(db, 'suspendedAccounts', cleanUid));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const status = d.status === 'deleted' ? 'deleted' : 'suspended';
    return {
      uid: typeof d.uid === 'string' ? d.uid : cleanUid,
      status,
      reason: typeof d.reason === 'string' ? d.reason : '',
      suspendedByUid: typeof d.suspendedByUid === 'string' ? d.suspendedByUid : '',
      createdAt: timestampToIso(d.createdAt),
      updatedAt: timestampToIso(d.updatedAt),
    };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return null;
    }
    return null;
  }
}

export async function listAllModerationContentAdmin(): Promise<AdminContentItem[]> {
  const extCol = 'publishedExtensions';
  const themeCol = 'publishedThemes';
  const items: AdminContentItem[] = [];

  try {
    const [extSnap, themeSnap] = await Promise.all([
      getDocs(query(collection(db, extCol), limit(200))),
      getDocs(query(collection(db, themeCol), limit(200))),
    ]);

    extSnap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const rawKind = String(d.kind || 'widget');
      const kind: ModerationContentKind =
        rawKind === 'plugin' || rawKind === 'theme' ? rawKind : 'widget';
      items.push({
        id: `ext:${docSnap.id}`,
        docId: docSnap.id,
        collectionName: 'publishedExtensions',
        kind,
        name: String(d.name || d.displayName || docSnap.id),
        displayName: String(d.displayName || d.name || docSnap.id),
        description: String(d.description || ''),
        author: String(d.author || 'Creator'),
        authorUid: String(d.authorUid || ''),
        authorHandle: typeof d.authorHandle === 'string' ? d.authorHandle : undefined,
        version: String(d.version || '1.0.0'),
        status: d.status === 'unpublished' ? 'unpublished' : 'published',
        likeCount: typeof d.likeCount === 'number' ? d.likeCount : 0,
        installCount: typeof d.installCount === 'number' ? d.installCount : 0,
        featured: Boolean(d.featured),
        updatedAt: timestampToIso(d.updatedAt),
      });
    });

    themeSnap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      items.push({
        id: `theme:${docSnap.id}`,
        docId: docSnap.id,
        collectionName: 'publishedThemes',
        kind: 'legacy-theme',
        name: String(d.name || docSnap.id),
        displayName: String(d.name || docSnap.id),
        description: String(d.description || ''),
        author: String(d.author || 'Creator'),
        authorUid: String(d.authorUid || ''),
        version: String(d.version || '1.0.0'),
        status: d.status === 'unpublished' ? 'unpublished' : 'published',
        likeCount: typeof d.likeCount === 'number' ? d.likeCount : 0,
        installCount: 0,
        featured: false,
        updatedAt: timestampToIso(d.updatedAt),
      });
    });

    items.sort((a, b) => {
      const dateDiff = b.updatedAt.localeCompare(a.updatedAt);
      if (dateDiff !== 0) return dateDiff;
      return a.displayName.localeCompare(b.displayName);
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, extCol);
  }
}

export async function setContentStatusAdmin(
  item: Pick<AdminContentItem, 'collectionName' | 'docId'>,
  status: 'published' | 'unpublished'
): Promise<void> {
  if (item.collectionName === 'publishedExtensions') {
    await setPublishedExtensionStatus(item.docId, status);
    return;
  }
  const path = `publishedThemes/${item.docId}`;
  try {
    await updateDoc(doc(db, 'publishedThemes', item.docId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteContentAdmin(
  item: Pick<AdminContentItem, 'collectionName' | 'docId'>
): Promise<void> {
  if (item.collectionName === 'publishedExtensions') {
    await deletePublishedExtension(item.docId);
    return;
  }
  const path = `publishedThemes/${item.docId}`;
  try {
    await deleteDoc(doc(db, 'publishedThemes', item.docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listAllAccountsAdmin(
  contentItems: AdminContentItem[] = []
): Promise<AdminAccountRecord[]> {
  try {
    const [usersSnap, profilesSnap, suspendedSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(200))),
      getDocs(query(collection(db, 'publicProfiles'), limit(200))),
      getDocs(query(collection(db, 'suspendedAccounts'), limit(200))),
    ]);

    const uploadCounts = new Map<string, number>();
    for (const item of contentItems) {
      if (item.authorUid) {
        uploadCounts.set(item.authorUid, (uploadCounts.get(item.authorUid) || 0) + 1);
      }
    }

    const byUid = new Map<string, AdminAccountRecord>();

    const ensureAccount = (uid: string): AdminAccountRecord => {
      const existing = byUid.get(uid);
      if (existing) return existing;
      const fresh: AdminAccountRecord = {
        uid,
        displayName: 'User',
        email: '',
        hasUserDoc: false,
        hasPublicProfile: false,
        isPublicProfileVisible: false,
        suspension: null,
        uploadedCount: uploadCounts.get(uid) || 0,
      };
      byUid.set(uid, fresh);
      return fresh;
    };

    usersSnap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const uid = typeof d.uid === 'string' && VALID_ID_RE.test(d.uid) ? d.uid : docSnap.id;
      const rec = ensureAccount(uid);
      rec.hasUserDoc = true;
      rec.displayName = typeof d.displayName === 'string' && d.displayName ? d.displayName : rec.displayName;
      rec.email = typeof d.email === 'string' ? d.email : rec.email;
      rec.photoURL = safeHttpsUrl(d.photoURL) || rec.photoURL;
      rec.createdAt = timestampToIso(d.createdAt) || rec.createdAt;
      rec.updatedAt = timestampToIso(d.updatedAt) || rec.updatedAt;
    });

    profilesSnap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const uid = typeof d.uid === 'string' && VALID_ID_RE.test(d.uid) ? d.uid : docSnap.id;
      const rec = ensureAccount(uid);
      rec.hasPublicProfile = true;
      rec.isPublicProfileVisible = d.isPublic === true;
      rec.handle = typeof d.handle === 'string' && d.handle ? d.handle : rec.handle;
      if (typeof d.displayName === 'string' && d.displayName) {
        rec.displayName = d.displayName;
      }
      rec.photoURL = safeHttpsUrl(d.photoURL) || rec.photoURL;
      rec.createdAt = rec.createdAt || timestampToIso(d.createdAt);
      const profUpdated = timestampToIso(d.updatedAt);
      if (profUpdated && (!rec.updatedAt || profUpdated > rec.updatedAt)) {
        rec.updatedAt = profUpdated;
      }
    });

    suspendedSnap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const uid = typeof d.uid === 'string' && VALID_ID_RE.test(d.uid) ? d.uid : docSnap.id;
      const rec = ensureAccount(uid);
      rec.suspension = {
        uid,
        status: d.status === 'deleted' ? 'deleted' : 'suspended',
        reason: typeof d.reason === 'string' ? d.reason : '',
        suspendedByUid: typeof d.suspendedByUid === 'string' ? d.suspendedByUid : '',
        createdAt: timestampToIso(d.createdAt),
        updatedAt: timestampToIso(d.updatedAt),
      };
    });

    // Ensure authors of content appear even if they don't have a users/profile doc
    for (const item of contentItems) {
      if (item.authorUid && VALID_ID_RE.test(item.authorUid) && !byUid.has(item.authorUid)) {
        const rec = ensureAccount(item.authorUid);
        rec.displayName = item.author || 'Creator';
        rec.handle = item.authorHandle;
        rec.updatedAt = item.updatedAt;
      }
    }

    const list = Array.from(byUid.values());
    list.sort((a, b) => {
      const aFlag = a.suspension ? 1 : 0;
      const bFlag = b.suspension ? 1 : 0;
      if (aFlag !== bFlag) return bFlag - aFlag;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function suspendAccountAdmin(
  actorUid: string,
  targetUid: string,
  reason: string,
  status: 'suspended' | 'deleted' = 'suspended'
): Promise<AdminAccountSuspension> {
  const cleanTarget = targetUid.trim();
  if (!VALID_ID_RE.test(cleanTarget)) {
    throw new Error('有効なユーザー UID を指定してください。');
  }
  if (cleanTarget === actorUid) {
    throw new Error('管理者自身のアカウントは停止・削除できません。');
  }
  const cleanReason = reason.trim().slice(0, 300);
  const docRef = doc(db, 'suspendedAccounts', cleanTarget);
  const path = `suspendedAccounts/${cleanTarget}`;

  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, {
        status,
        reason: cleanReason,
        suspendedByUid: actorUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        uid: cleanTarget,
        status,
        reason: cleanReason,
        suspendedByUid: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Hide public profile if present
    try {
      const profRef = doc(db, 'publicProfiles', cleanTarget);
      const profSnap = await getDoc(profRef);
      if (profSnap.exists() && (profSnap.data() as { isPublic?: boolean }).isPublic === true) {
        await updateDoc(profRef, {
          isPublic: false,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal if profile doesn't exist
    }

    const nowIso = new Date().toISOString().slice(0, 10);
    return {
      uid: cleanTarget,
      status,
      reason: cleanReason,
      suspendedByUid: actorUid,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function restoreAccountAdmin(targetUid: string): Promise<void> {
  const cleanTarget = targetUid.trim();
  if (!VALID_ID_RE.test(cleanTarget)) {
    throw new Error('有効なユーザー UID を指定してください。');
  }
  const path = `suspendedAccounts/${cleanTarget}`;
  try {
    await deleteDoc(doc(db, 'suspendedAccounts', cleanTarget));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteAccountDataAdmin(
  actorUid: string,
  targetUid: string,
  options: AccountDeleteOptions
): Promise<{ removedItems: number; unpublishedItems: number }> {
  const cleanTarget = targetUid.trim();
  if (!VALID_ID_RE.test(cleanTarget)) {
    throw new Error('有効なユーザー UID を指定してください。');
  }
  if (cleanTarget === actorUid) {
    throw new Error('管理者自身のアカウントは削除できません。');
  }

  // 1. Mark account as deleted first so active sessions are blocked by rules
  await suspendAccountAdmin(actorUid, cleanTarget, options.reason || '管理者により削除されました', 'deleted');

  // 2. Delete user profile, public profile, handle reservation, and AI access request if present
  const safeDelete = async (col: string, id: string) => {
    try {
      await deleteDoc(doc(db, col, id));
    } catch {
      // Ignore missing docs
    }
  };

  let handleToRelease = options.handle?.trim().toLowerCase() || '';
  if (!handleToRelease) {
    try {
      const profSnap = await getDoc(doc(db, 'publicProfiles', cleanTarget));
      if (profSnap.exists()) {
        const rawHandle = (profSnap.data() as { handle?: unknown }).handle;
        if (typeof rawHandle === 'string') {
          handleToRelease = rawHandle.trim().toLowerCase();
        }
      }
    } catch {
      // ignore
    }
  }

  await Promise.all([
    safeDelete('users', cleanTarget),
    safeDelete('publicProfiles', cleanTarget),
    safeDelete('aiAccessRequests', cleanTarget),
    ...(handleToRelease && VALID_HANDLE_RE.test(handleToRelease)
      ? [safeDelete('handles', handleToRelease)]
      : []),
  ]);

  let removedItems = 0;
  let unpublishedItems = 0;

  if (options.itemMode !== 'keep') {
    const [extSnap, themeSnap] = await Promise.all([
      getDocs(query(collection(db, 'publishedExtensions'), where('authorUid', '==', cleanTarget), limit(200))),
      getDocs(query(collection(db, 'publishedThemes'), where('authorUid', '==', cleanTarget), limit(200))),
    ]);

    const tasks: Promise<void>[] = [];
    extSnap.forEach((docSnap) => {
      if (options.itemMode === 'delete') {
        tasks.push(
          deleteDoc(doc(db, 'publishedExtensions', docSnap.id)).then(() => {
            removedItems += 1;
          })
        );
      } else {
        tasks.push(
          updateDoc(doc(db, 'publishedExtensions', docSnap.id), {
            status: 'unpublished',
            updatedAt: serverTimestamp(),
          }).then(() => {
            unpublishedItems += 1;
          })
        );
      }
    });

    themeSnap.forEach((docSnap) => {
      if (options.itemMode === 'delete') {
        tasks.push(
          deleteDoc(doc(db, 'publishedThemes', docSnap.id)).then(() => {
            removedItems += 1;
          })
        );
      } else {
        tasks.push(
          updateDoc(doc(db, 'publishedThemes', docSnap.id), {
            status: 'unpublished',
            updatedAt: serverTimestamp(),
          }).then(() => {
            unpublishedItems += 1;
          })
        );
      }
    });

    await Promise.all(tasks);
  }

  return { removedItems, unpublishedItems };
}
