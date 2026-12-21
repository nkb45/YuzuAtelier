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

export type MarketplaceReviewTargetKind = 'widget' | 'plugin' | 'theme' | 'custom-widget';
export type MarketplaceReportTargetKind = MarketplaceReviewTargetKind | 'review';
export type MarketplaceReportReason = 'broken' | 'security' | 'spam' | 'copyright' | 'other';
export type MarketplaceCollectionKind = 'mixed' | 'widget' | 'plugin' | 'theme' | 'custom-widget';

export interface MarketplaceReviewDoc {
  id: string;
  targetKind: MarketplaceReviewTargetKind;
  targetId: string;
  authorUid: string;
  authorName: string;
  authorHandle?: string;
  authorPhotoUrl?: string;
  rating: number;
  title: string;
  comment: string;
  targetVersion?: string;
  status: 'visible' | 'hidden';
  createdAt: string;
  updatedAt: string;
}

export interface ReviewSummary {
  averageRating: number;
  reviewCount: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface FirestoreMarketplaceCollection {
  id: string;
  title: string;
  description: string;
  tagline: string;
  kind: MarketplaceCollectionKind;
  itemRefs: string[];
  status: 'published' | 'draft';
  sortOrder: number;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceReportInput {
  targetKind: MarketplaceReportTargetKind;
  targetId: string;
  targetTitle: string;
  reason: MarketplaceReportReason;
  details: string;
}

function sanitizeRuleId(raw: string, maxLen = 128): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, maxLen);
  return cleaned || `id_${Date.now().toString(36)}`;
}

function timestampToIsoFull(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.trim()) return val;
  return new Date().toISOString();
}

export function buildReviewDocId(
  targetKind: MarketplaceReviewTargetKind,
  targetId: string,
  uid: string
): string {
  const safeKind = sanitizeRuleId(targetKind, 16);
  const safeTarget = sanitizeRuleId(targetId, 60);
  const safeUid = sanitizeRuleId(uid, 44);
  return `${safeKind}__${safeTarget}__${safeUid}`.slice(0, 128);
}

function mapReviewDoc(raw: Record<string, unknown>, id: string): MarketplaceReviewDoc | null {
  const targetKind = raw.targetKind as MarketplaceReviewTargetKind;
  if (!['widget', 'plugin', 'theme', 'custom-widget'].includes(targetKind)) return null;
  if (typeof raw.targetId !== 'string' || typeof raw.authorUid !== 'string') return null;
  const rating = Number(raw.rating);
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) return null;
  const rawPhoto = typeof raw.authorPhotoUrl === 'string' ? raw.authorPhotoUrl.trim() : '';

  return {
    id,
    targetKind,
    targetId: raw.targetId,
    authorUid: raw.authorUid,
    authorName: String(raw.authorName || 'YuzuCode User'),
    authorHandle: typeof raw.authorHandle === 'string' && raw.authorHandle ? raw.authorHandle : undefined,
    authorPhotoUrl: /^https:\/\/.+$/i.test(rawPhoto) ? rawPhoto : undefined,
    rating: Math.round(rating),
    title: String(raw.title || ''),
    comment: String(raw.comment || ''),
    targetVersion: typeof raw.targetVersion === 'string' && raw.targetVersion ? raw.targetVersion : undefined,
    status: raw.status === 'hidden' ? 'hidden' : 'visible',
    createdAt: timestampToIsoFull(raw.createdAt),
    updatedAt: timestampToIsoFull(raw.updatedAt),
  };
}

export async function fetchAllVisibleReviews(): Promise<MarketplaceReviewDoc[]> {
  const path = 'marketplaceReviews';
  try {
    const q = query(collection(db, path), where('status', '==', 'visible'), limit(250));
    const snap = await getDocs(q);
    const items: MarketplaceReviewDoc[] = [];
    snap.forEach((docSnap) => {
      const mapped = mapReviewDoc(docSnap.data() as Record<string, unknown>, docSnap.id);
      if (mapped) items.push(mapped);
    });
    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return items;
  } catch (error) {
    console.warn('Could not load marketplace reviews (offline or unavailable):', error);
    return [];
  }
}

export async function fetchReviewsForTarget(
  targetKind: MarketplaceReviewTargetKind,
  targetId: string
): Promise<MarketplaceReviewDoc[]> {
  const path = 'marketplaceReviews';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'visible'),
      where('targetId', '==', targetId.slice(0, 80)),
      limit(100)
    );
    const snap = await getDocs(q);
    const items: MarketplaceReviewDoc[] = [];
    snap.forEach((docSnap) => {
      const mapped = mapReviewDoc(docSnap.data() as Record<string, unknown>, docSnap.id);
      if (mapped && mapped.targetKind === targetKind) items.push(mapped);
    });
    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return items;
  } catch (error) {
    console.warn('Could not load reviews for item:', error);
    return [];
  }
}

export function computeReviewSummaryMap(
  reviews: MarketplaceReviewDoc[]
): Record<string, ReviewSummary> {
  const acc = new Map<string, { sum: number; count: number; dist: Record<1 | 2 | 3 | 4 | 5, number> }>();
  for (const rev of reviews) {
    if (rev.status !== 'visible') continue;
    const key = `${rev.targetKind}::${rev.targetId}`;
    let entry = acc.get(key);
    if (!entry) {
      entry = { sum: 0, count: 0, dist: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
      acc.set(key, entry);
    }
    const r = Math.max(1, Math.min(5, Math.round(rev.rating))) as 1 | 2 | 3 | 4 | 5;
    entry.sum += r;
    entry.count += 1;
    entry.dist[r] += 1;
  }
  const out: Record<string, ReviewSummary> = {};
  acc.forEach((val, key) => {
    out[key] = {
      averageRating: val.count > 0 ? Math.round((val.sum / val.count) * 10) / 10 : 0,
      reviewCount: val.count,
      distribution: val.dist,
    };
  });
  return out;
}

export async function submitMarketplaceReview(
  input: {
    targetKind: MarketplaceReviewTargetKind;
    targetId: string;
    rating: number;
    title: string;
    comment: string;
    targetVersion?: string;
    authorHandle?: string;
  },
  user: User
): Promise<MarketplaceReviewDoc> {
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before posting a review.');
  }
  const cleanComment = input.comment.trim().slice(0, 1500);
  if (!cleanComment) {
    throw new Error('Review comment cannot be empty.');
  }
  const cleanTitle = input.title.trim().slice(0, 100);
  const safeRating = Math.max(1, Math.min(5, Math.round(input.rating)));
  const reviewId = buildReviewDocId(input.targetKind, input.targetId, user.uid);
  const ref = doc(db, 'marketplaceReviews', reviewId);
  const path = `marketplaceReviews/${reviewId}`;

  const authorName =
    (user.displayName || user.email?.split('@')[0] || 'Creator')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, 48) || 'Creator';
  const rawPhoto = user.photoURL ? user.photoURL.trim().slice(0, 500) : '';
  const authorPhotoUrl = /^https:\/\/.+$/i.test(rawPhoto) ? rawPhoto : undefined;

  try {
    let existingExists = false;
    try {
      const existing = await getDoc(ref);
      existingExists = existing.exists();
    } catch (lookupErr) {
      const code = (lookupErr as { code?: string })?.code;
      if (code !== 'permission-denied' && code !== 'not-found') {
        throw lookupErr;
      }
      existingExists = false;
    }
    if (existingExists) {
      await updateDoc(ref, {
        authorName,
        ...(input.authorHandle ? { authorHandle: input.authorHandle.slice(0, 32) } : {}),
        ...(authorPhotoUrl ? { authorPhotoUrl } : {}),
        rating: safeRating,
        title: cleanTitle,
        comment: cleanComment,
        ...(input.targetVersion ? { targetVersion: input.targetVersion.slice(0, 24) } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: reviewId,
        targetKind: input.targetKind,
        targetId: input.targetId.slice(0, 80),
        authorUid: user.uid,
        authorName,
        ...(input.authorHandle ? { authorHandle: input.authorHandle.slice(0, 32) } : {}),
        ...(authorPhotoUrl ? { authorPhotoUrl } : {}),
        rating: safeRating,
        title: cleanTitle,
        comment: cleanComment,
        ...(input.targetVersion ? { targetVersion: input.targetVersion.slice(0, 24) } : {}),
        status: 'visible',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const fresh = await getDoc(ref);
    const mapped = fresh.exists()
      ? mapReviewDoc(fresh.data() as Record<string, unknown>, reviewId)
      : null;
    return (
      mapped || {
        id: reviewId,
        targetKind: input.targetKind,
        targetId: input.targetId.slice(0, 80),
        authorUid: user.uid,
        authorName,
        authorHandle: input.authorHandle,
        authorPhotoUrl,
        rating: safeRating,
        title: cleanTitle,
        comment: cleanComment,
        targetVersion: input.targetVersion,
        status: 'visible',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMarketplaceReview(reviewId: string): Promise<void> {
  const safeId = sanitizeRuleId(reviewId, 128);
  const path = `marketplaceReviews/${safeId}`;
  try {
    await deleteDoc(doc(db, 'marketplaceReviews', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchPublishedCollections(): Promise<FirestoreMarketplaceCollection[]> {
  const path = 'marketplaceCollections';
  try {
    const q = query(collection(db, path), where('status', '==', 'published'), limit(40));
    const snap = await getDocs(q);
    const items: FirestoreMarketplaceCollection[] = [];
    snap.forEach((d) => {
      const raw = d.data() as Record<string, unknown>;
      if (typeof raw.title === 'string' && Array.isArray(raw.itemRefs)) {
        items.push({
          id: d.id,
          title: raw.title,
          description: String(raw.description || ''),
          tagline: String(raw.tagline || ''),
          kind: (raw.kind as MarketplaceCollectionKind) || 'mixed',
          itemRefs: raw.itemRefs.map((x) => String(x)).slice(0, 24),
          status: raw.status === 'draft' ? 'draft' : 'published',
          sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : 100,
          createdByUid: String(raw.createdByUid || ''),
          createdAt: timestampToIsoFull(raw.createdAt),
          updatedAt: timestampToIsoFull(raw.updatedAt),
        });
      }
    });
    items.sort((a, b) => a.sortOrder - b.sortOrder);
    return items;
  } catch (error) {
    console.warn('Could not load curated collections:', error);
    return [];
  }
}

export async function saveMarketplaceCollectionAdmin(
  collectionData: {
    id: string;
    title: string;
    description: string;
    tagline: string;
    kind: MarketplaceCollectionKind;
    itemRefs: string[];
    status: 'published' | 'draft';
    sortOrder: number;
  },
  uid: string
): Promise<void> {
  const safeId = sanitizeRuleId(collectionData.id, 64);
  const ref = doc(db, 'marketplaceCollections', safeId);
  const path = `marketplaceCollections/${safeId}`;
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        title: collectionData.title.trim().slice(0, 80),
        description: collectionData.description.trim().slice(0, 300),
        tagline: collectionData.tagline.trim().slice(0, 60),
        kind: collectionData.kind,
        itemRefs: collectionData.itemRefs.slice(0, 24),
        status: collectionData.status,
        sortOrder: Math.max(0, Math.min(10000, Math.round(collectionData.sortOrder))),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        title: collectionData.title.trim().slice(0, 80),
        description: collectionData.description.trim().slice(0, 300),
        tagline: collectionData.tagline.trim().slice(0, 60),
        kind: collectionData.kind,
        itemRefs: collectionData.itemRefs.slice(0, 24),
        status: collectionData.status,
        sortOrder: Math.max(0, Math.min(10000, Math.round(collectionData.sortOrder))),
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitMarketplaceReport(
  input: MarketplaceReportInput,
  user: User
): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before submitting a report.');
  }
  const reportId = sanitizeRuleId(
    `rep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    64
  );
  const path = `marketplaceReports/${reportId}`;
  try {
    await setDoc(doc(db, 'marketplaceReports', reportId), {
      id: reportId,
      targetKind: input.targetKind,
      targetId: input.targetId.slice(0, 128),
      targetTitle: (input.targetTitle.trim() || input.targetId).slice(0, 100),
      reason: input.reason,
      details: input.details.trim().slice(0, 600),
      reporterUid: user.uid,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function checkIsMarketplaceAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  try {
    const token = await user.getIdTokenResult();
    if (token.claims?.yuzuAdmin === true) return true;
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensurePublicAdminBadge(user: User | null): Promise<void> {
  if (!user || !user.emailVerified) return;
  try {
    const ref = doc(db, 'publicAdminBadges', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists() && (snap.data() as { verified?: boolean }).verified === true) {
      return;
    }
    await setDoc(ref, {
      uid: user.uid,
      verified: true,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal: succeeds strictly for verified admins allowed by Firestore rules
  }
}

export async function fetchVerifiedAdminUids(): Promise<Set<string>> {
  const out = new Set<string>();
  const [serverRes, firestoreRes] = await Promise.allSettled([
    fetch('/api/marketplace/verified-admin-uids').then(async (res) => {
      if (!res.ok) return [] as string[];
      const data = (await res.json().catch(() => null)) as { adminUids?: unknown } | null;
      return data && Array.isArray(data.adminUids) ? data.adminUids : [];
    }),
    getDocs(
      query(collection(db, 'publicAdminBadges'), where('verified', '==', true), limit(50))
    ),
  ]);
  if (serverRes.status === 'fulfilled') {
    for (const uid of serverRes.value) {
      if (typeof uid === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(uid.trim())) {
        out.add(uid.trim());
      }
    }
  }
  if (firestoreRes.status === 'fulfilled') {
    firestoreRes.value.forEach((docSnap) => {
      const data = docSnap.data() as { uid?: unknown; verified?: unknown };
      const candidate = typeof data.uid === 'string' ? data.uid.trim() : docSnap.id;
      if (data.verified === true && /^[A-Za-z0-9_-]{1,128}$/.test(candidate)) {
        out.add(candidate);
      }
    });
  }
  return out;
}
