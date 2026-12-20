import { User, updateProfile } from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  DocumentReference,
  DocumentSnapshot,
  getDoc,
  getDocFromCache,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { CppStandard, PublicProfile, PublicProfileDraft } from '../types';
import {
  isReservedProfileHandle,
  isValidProfileHandle,
  isValidUidFormat,
  normalizeProfileHandle,
  validatePublicProfileDraft,
} from '../utils/publicProfileUtils';

const profileCache = new Map<string, PublicProfile | null>();
const inFlightProfileReads = new Map<string, Promise<PublicProfile | null>>();

function isOfflineOrUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  const message =
    err instanceof Error ? err.message : 'message' in err ? String((err as { message?: unknown }).message) : '';
  const lower = message.toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'firestore/unavailable' ||
    lower.includes('client is offline') ||
    lower.includes('failed to get document') ||
    lower.includes('network error')
  );
}

async function getDocWithCacheFallback(docRef: DocumentReference): Promise<DocumentSnapshot> {
  try {
    return await getDoc(docRef);
  } catch (err) {
    if (isOfflineOrUnavailableError(err)) {
      try {
        return await getDocFromCache(docRef);
      } catch {
        throw err;
      }
    }
    throw err;
  }
}

function timestampToIso(val: unknown): string | undefined {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString().slice(0, 10);
  }
  if (typeof val === 'string') {
    return val.slice(0, 10);
  }
  return undefined;
}

const HTTPS_URL_RE = /^https:\/\/.+$/i;

function safeHttpsUrl(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim().slice(0, maxLen);
  return HTTPS_URL_RE.test(trimmed) ? trimmed : undefined;
}

function mapDocToPublicProfile(data: Record<string, unknown>, docId: string): PublicProfile | null {
  if (typeof data.handle !== 'string' || typeof data.displayName !== 'string') {
    return null;
  }
  const favStd: CppStandard | undefined =
    data.favoriteStandard === 'cpp17' ||
    data.favoriteStandard === 'cpp20' ||
    data.favoriteStandard === 'cpp23'
      ? data.favoriteStandard
      : undefined;

  return {
    uid: typeof data.uid === 'string' ? data.uid : docId,
    handle: data.handle,
    displayName: data.displayName,
    bio: typeof data.bio === 'string' ? data.bio : '',
    photoURL: safeHttpsUrl(data.photoURL, 500),
    bannerColor: typeof data.bannerColor === 'string' && data.bannerColor ? data.bannerColor : undefined,
    favoriteStandard: favStd,
    atcoderHandle: typeof data.atcoderHandle === 'string' && data.atcoderHandle ? data.atcoderHandle : undefined,
    codeforcesHandle:
      typeof data.codeforcesHandle === 'string' && data.codeforcesHandle ? data.codeforcesHandle : undefined,
    githubHandle: typeof data.githubHandle === 'string' && data.githubHandle ? data.githubHandle : undefined,
    websiteUrl: safeHttpsUrl(data.websiteUrl, 240),
    isPublic: data.isPublic !== false,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function fetchPublicProfileByUid(
  uid: string,
  options?: { forceRefresh?: boolean }
): Promise<PublicProfile | null> {
  const cleanUid = uid.trim();
  if (!isValidUidFormat(cleanUid)) return null;

  if (!options?.forceRefresh && profileCache.has(cleanUid)) {
    return profileCache.get(cleanUid) ?? null;
  }

  const existingInFlight = inFlightProfileReads.get(cleanUid);
  if (existingInFlight) {
    return existingInFlight;
  }

  const path = `publicProfiles/${cleanUid}`;
  const promise = (async () => {
    try {
      const snap = await getDocWithCacheFallback(doc(db, 'publicProfiles', cleanUid));
      const mapped = snap.exists()
        ? mapDocToPublicProfile(snap.data() as Record<string, unknown>, snap.id)
        : null;
      profileCache.set(cleanUid, mapped);
      return mapped;
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : '';
      if (code === 'permission-denied' || code === 'firestore/permission-denied') {
        profileCache.set(cleanUid, null);
        return null;
      }
      handleFirestoreError(error, OperationType.GET, path);
    } finally {
      inFlightProfileReads.delete(cleanUid);
    }
  })();

  inFlightProfileReads.set(cleanUid, promise);
  return promise;
}

export async function fetchPublicProfileByQuery(handleOrUid: string): Promise<PublicProfile | null> {
  const trimmed = handleOrUid.trim();
  if (!trimmed) return null;

  const cleanHandle = normalizeProfileHandle(trimmed);
  if (cleanHandle.length >= 2) {
    const path = 'publicProfiles';
    try {
      const q = query(
        collection(db, path),
        where('isPublic', '==', true),
        where('handle', '==', cleanHandle),
        limit(1)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const first = snap.docs[0];
        const mapped = mapDocToPublicProfile(first.data() as Record<string, unknown>, first.id);
        if (mapped) {
          profileCache.set(mapped.uid, mapped);
          return mapped;
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  if (isValidUidFormat(trimmed.replace(/^@+/, ''))) {
    return fetchPublicProfileByUid(trimmed.replace(/^@+/, ''), { forceRefresh: true });
  }

  return null;
}

export async function fetchPublicProfilesDirectory(): Promise<PublicProfile[]> {
  const path = 'publicProfiles';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      limit(60)
    );
    const snap = await getDocs(q);
    const list: PublicProfile[] = [];
    snap.forEach((docSnap) => {
      const mapped = mapDocToPublicProfile(docSnap.data() as Record<string, unknown>, docSnap.id);
      if (mapped && mapped.isPublic) {
        profileCache.set(mapped.uid, mapped);
        list.push(mapped);
      }
    });
    list.sort((a, b) => a.displayName.localeCompare(b.displayName));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMyPublicProfile(
  user: User,
  rawDraft: PublicProfileDraft,
  _knownExists?: boolean
): Promise<PublicProfile> {
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before saving a public profile.');
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Please check your internet connection and try again.');
  }

  const validation = validatePublicProfileDraft(rawDraft);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  const clean = validation.draft;

  const path = `publicProfiles/${user.uid}`;
  const profileRef = doc(db, 'publicProfiles', user.uid);
  const newHandleRef = doc(db, 'handles', clean.handle);

  const fallbackPhoto = safeHttpsUrl(user.photoURL, 500) || '';
  const photoValue = (clean.photoURL ?? fallbackPhoto).slice(0, 500);

  try {
    await runTransaction(db, async (transaction) => {
      // All transaction reads must happen before writes
      const profileSnap = await transaction.get(profileRef);
      const rawOldHandle = profileSnap.exists()
        ? (profileSnap.data() as { handle?: unknown }).handle
        : undefined;
      const oldHandle =
        typeof rawOldHandle === 'string' ? normalizeProfileHandle(rawOldHandle) : undefined;

      const newHandleSnap = await transaction.get(newHandleRef);
      if (newHandleSnap.exists()) {
        const claimedUid = (newHandleSnap.data() as { uid?: unknown }).uid;
        if (claimedUid !== user.uid) {
          throw new Error(`The handle "@${clean.handle}" is already taken by another creator.`);
        }
      }

      const shouldReleaseOldHandle = Boolean(
        oldHandle && oldHandle !== clean.handle && isValidProfileHandle(oldHandle)
      );
      const oldHandleRef = shouldReleaseOldHandle ? doc(db, 'handles', oldHandle!) : null;
      const oldHandleSnap = oldHandleRef ? await transaction.get(oldHandleRef) : null;

      // Claim new handle for both public and private profiles
      if (!newHandleSnap.exists()) {
        transaction.set(newHandleRef, {
          uid: user.uid,
          createdAt: serverTimestamp(),
        });
      }

      if (profileSnap.exists()) {
        transaction.update(profileRef, {
          handle: clean.handle,
          displayName: clean.displayName,
          bio: clean.bio,
          photoURL: photoValue,
          bannerColor: clean.bannerColor ? clean.bannerColor : deleteField(),
          favoriteStandard: clean.favoriteStandard ? clean.favoriteStandard : deleteField(),
          atcoderHandle: clean.atcoderHandle || '',
          codeforcesHandle: clean.codeforcesHandle || '',
          githubHandle: clean.githubHandle || '',
          websiteUrl: clean.websiteUrl || '',
          isPublic: clean.isPublic,
          updatedAt: serverTimestamp(),
        });
      } else {
        transaction.set(profileRef, {
          uid: user.uid,
          handle: clean.handle,
          displayName: clean.displayName,
          bio: clean.bio,
          ...(photoValue ? { photoURL: photoValue } : {}),
          ...(clean.bannerColor ? { bannerColor: clean.bannerColor } : {}),
          ...(clean.favoriteStandard ? { favoriteStandard: clean.favoriteStandard } : {}),
          atcoderHandle: clean.atcoderHandle || '',
          codeforcesHandle: clean.codeforcesHandle || '',
          githubHandle: clean.githubHandle || '',
          websiteUrl: clean.websiteUrl || '',
          isPublic: clean.isPublic,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Release previous handle only if it belongs to this user
      if (
        oldHandleRef &&
        oldHandleSnap?.exists() &&
        (oldHandleSnap.data() as { uid?: unknown }).uid === user.uid
      ) {
        transaction.delete(oldHandleRef);
      }
    });

    const nextAuthName = clean.displayName;
    const currentAuthName = (user.displayName || '').trim();
    const currentAuthPhoto = (user.photoURL || '').trim();
    if (nextAuthName !== currentAuthName || photoValue !== currentAuthPhoto) {
      await updateProfile(user, {
        displayName: nextAuthName,
        photoURL: photoValue || '',
      }).catch(() => undefined);
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const mapped = mapDocToPublicProfile(
      {
        uid: user.uid,
        ...clean,
        ...(photoValue ? { photoURL: photoValue } : {}),
        updatedAt: todayIso,
      } as Record<string, unknown>,
      user.uid
    );

    if (!mapped) {
      throw new Error('Saved profile could not be constructed.');
    }

    profileCache.set(user.uid, mapped);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('yuzu-public-profile-updated', { detail: mapped }));
    }
    return mapped;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already taken')) {
      throw error;
    }
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (
      (code === 'permission-denied' || code === 'firestore/permission-denied') &&
      isReservedProfileHandle(clean.handle)
    ) {
      throw new Error(`The handle "@${clean.handle}" is already taken by another creator.`);
    }
    if (error instanceof Error && error.message.startsWith('{')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
