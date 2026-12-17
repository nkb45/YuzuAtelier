import { User, updateProfile } from 'firebase/auth';
import {
  collection,
  deleteField,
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
import { CppStandard, PublicProfile, PublicProfileDraft } from '../types';
import {
  isValidUidFormat,
  normalizeProfileHandle,
  validatePublicProfileDraft,
} from '../utils/publicProfileUtils';

function timestampToIso(val: unknown): string | undefined {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString().slice(0, 10);
  }
  if (typeof val === 'string') {
    return val.slice(0, 10);
  }
  return undefined;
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
    photoURL: typeof data.photoURL === 'string' && data.photoURL ? data.photoURL : undefined,
    bannerColor: typeof data.bannerColor === 'string' && data.bannerColor ? data.bannerColor : undefined,
    favoriteStandard: favStd,
    atcoderHandle: typeof data.atcoderHandle === 'string' && data.atcoderHandle ? data.atcoderHandle : undefined,
    codeforcesHandle:
      typeof data.codeforcesHandle === 'string' && data.codeforcesHandle ? data.codeforcesHandle : undefined,
    githubHandle: typeof data.githubHandle === 'string' && data.githubHandle ? data.githubHandle : undefined,
    websiteUrl: typeof data.websiteUrl === 'string' && data.websiteUrl ? data.websiteUrl : undefined,
    isPublic: data.isPublic !== false,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function fetchPublicProfileByUid(uid: string): Promise<PublicProfile | null> {
  const cleanUid = uid.trim();
  if (!isValidUidFormat(cleanUid)) return null;
  const path = `publicProfiles/${cleanUid}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', cleanUid));
    if (!snap.exists()) return null;
    return mapDocToPublicProfile(snap.data() as Record<string, unknown>, snap.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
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
        if (mapped) return mapped;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  if (isValidUidFormat(trimmed.replace(/^@+/, ''))) {
    return fetchPublicProfileByUid(trimmed.replace(/^@+/, ''));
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
  rawDraft: PublicProfileDraft
): Promise<PublicProfile> {
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before saving a public profile.');
  }

  const validation = validatePublicProfileDraft(rawDraft);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  const clean = validation.draft;

  // Check if handle is already used by another public creator
  const handleQueryPath = 'publicProfiles';
  try {
    const handleCheck = query(
      collection(db, handleQueryPath),
      where('isPublic', '==', true),
      where('handle', '==', clean.handle),
      limit(2)
    );
    const handleSnap = await getDocs(handleCheck);
    const conflict = handleSnap.docs.some((d) => d.id !== user.uid);
    if (conflict) {
      throw new Error(`The handle "@${clean.handle}" is already taken by another creator.`);
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('already taken')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, handleQueryPath);
  }

  const path = `publicProfiles/${user.uid}`;
  const docRef = doc(db, 'publicProfiles', user.uid);

  try {
    const existingSnap = await getDoc(docRef);
    const photoValue = clean.photoURL ?? (user.photoURL ? user.photoURL.trim().slice(0, 500) : '');

    if (existingSnap.exists()) {
      await updateDoc(docRef, {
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
      await setDoc(docRef, {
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

    if (clean.displayName && clean.displayName !== (user.displayName || '').trim()) {
      await updateProfile(user, { displayName: clean.displayName }).catch(() => undefined);
    }

    const refreshed = await getDoc(docRef);
    const mapped = mapDocToPublicProfile(
      (refreshed.data() || {
        uid: user.uid,
        ...clean,
      }) as Record<string, unknown>,
      user.uid
    );
    if (!mapped) {
      throw new Error('Saved profile could not be read back.');
    }
    return mapped;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('{')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
