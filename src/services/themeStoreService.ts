import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ThemeColors, ThemeDefinition, ThemeTone } from '../types';
import { validateThemeDefinition } from '../utils/themeUtils';

const RESERVED_OFFICIAL_IDS = new Set(['yuzu-light', 'yuzu-dark', 'yuzu-citrus']);

const THEME_COLOR_KEYS: Array<keyof ThemeColors> = [
  'background',
  'surface',
  'surfaceAlt',
  'surfaceHover',
  'border',
  'borderStrong',
  'text',
  'textMuted',
  'textSubtle',
  'accent',
  'accentHover',
  'accentSoft',
  'accentText',
  'sidebarBg',
  'headerBg',
  'editorBg',
  'terminalBg',
  'terminalText',
  'green',
  'red',
  'syntaxKeyword',
  'syntaxString',
  'syntaxComment',
  'syntaxFunction',
  'syntaxVariable',
];

function sanitizeDocId(rawId?: string): string {
  const cleaned = (rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  if (cleaned.length >= 3 && !RESERVED_OFFICIAL_IDS.has(cleaned)) {
    return cleaned;
  }
  return `pub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function buildSanitizedColorsMap(colors: ThemeColors): Record<keyof ThemeColors, string> {
  const out = {} as Record<keyof ThemeColors, string>;
  for (const key of THEME_COLOR_KEYS) {
    const raw = typeof colors[key] === 'string' ? colors[key].trim() : '';
    out[key] = raw.slice(0, 64) || '#000000';
  }
  return out;
}

function sanitizePublishedPayload(
  theme: ThemeDefinition,
  user: User,
  targetId: string
) {
  const validated = validateThemeDefinition({
    ...theme,
    id: targetId,
    origin: 'community',
  });
  if (!validated.valid) {
    throw new Error(validated.error);
  }

  const safeTheme = validated.theme;
  const authorName = (user.displayName || safeTheme.author || user.email?.split('@')[0] || 'Creator')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 48) || 'Creator';

  const tone: ThemeTone =
    safeTheme.tone === 'light' || safeTheme.tone === 'dark' || safeTheme.tone === 'colorful'
      ? safeTheme.tone
      : 'light';

  const tags = Array.from(
    new Set(
      (safeTheme.tags || [])
        .map((t) => t.replace(/[<>]/g, '').trim().slice(0, 24))
        .filter((t) => t.length >= 1)
    )
  ).slice(0, 8);

  const rawPhoto = user.photoURL ? user.photoURL.trim().slice(0, 500) : '';
  const authorPhotoUrl = /^https:\/\/[^\s]+$/.test(rawPhoto) ? rawPhoto : '';

  return {
    id: targetId,
    name: safeTheme.name.slice(0, 60),
    description: (safeTheme.description || '').slice(0, 240),
    author: authorName,
    authorUid: user.uid,
    ...(authorPhotoUrl ? { authorPhotoUrl } : {}),
    tone,
    status: 'published' as const,
    version: (safeTheme.version || '1.0.0').slice(0, 20),
    tags,
    colors: buildSanitizedColorsMap(safeTheme.colors),
  };
}

function mapDocToThemeDefinition(data: Record<string, unknown>, docId: string): ThemeDefinition | null {
  const updatedAtRaw = data.updatedAt;
  const updatedAtStr =
    updatedAtRaw instanceof Timestamp
      ? updatedAtRaw.toDate().toISOString().slice(0, 10)
      : typeof data.updatedAt === 'string'
      ? data.updatedAt.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

  const res = validateThemeDefinition({
    ...data,
    id: docId,
    origin: 'community',
    updatedAt: updatedAtStr,
  });
  if (!res.valid) return null;

  const rawAuthorPhoto =
    typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl.trim().slice(0, 500) : '';

  return {
    ...res.theme,
    id: docId,
    origin: 'community',
    updatedAt: updatedAtStr,
    authorUid: typeof data.authorUid === 'string' ? data.authorUid : undefined,
    authorPhotoUrl: /^https:\/\/.+$/i.test(rawAuthorPhoto) ? rawAuthorPhoto : undefined,
    likeCount: typeof data.likeCount === 'number' && Number.isFinite(data.likeCount) ? data.likeCount : 0,
  };
}

export async function fetchPublishedThemes(): Promise<ThemeDefinition[]> {
  const path = 'publishedThemes';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'published'),
      limit(100)
    );
    const snapshot = await getDocs(q);
    const results: ThemeDefinition[] = [];
    snapshot.forEach((docSnap) => {
      const mapped = mapDocToThemeDefinition(docSnap.data() as Record<string, unknown>, docSnap.id);
      if (mapped) results.push(mapped);
    });
    results.sort((a, b) => {
      const likeDiff = (b.likeCount || 0) - (a.likeCount || 0);
      if (likeDiff !== 0) return likeDiff;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function publishThemeToStore(
  theme: ThemeDefinition,
  user: User
): Promise<ThemeDefinition> {
  if (!user.emailVerified) {
    throw new Error('テーマを公開する前にメールアドレスの認証を完了してください。');
  }
  try {
    const tokenRes = await user.getIdTokenResult(true);
    if (tokenRes?.claims?.email_verified !== true) {
      throw new Error('メール認証の状態がまだ反映されていません。一度ログアウトして再ログインしてください。');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('メール認証')) {
      throw err;
    }
  }
  try {
    const suspSnap = await getDoc(doc(db, 'suspendedAccounts', user.uid));
    if (suspSnap.exists()) {
      const status = (suspSnap.data() as { status?: string })?.status;
      throw new Error(
        status === 'deleted'
          ? 'このアカウントは管理者により削除されているため、テーマを公開できません。'
          : 'このアカウントは管理者により停止されているため、テーマを公開できません。'
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('管理者により')) {
      throw err;
    }
  }

  const mintFreshId = () =>
    sanitizeDocId(`pub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);

  let targetId = theme.publishedThemeId
    ? sanitizeDocId(theme.publishedThemeId)
    : mintFreshId();
  let path = `publishedThemes/${targetId}`;

  try {
    if (theme.publishedThemeId) {
      const docRef = doc(db, 'publishedThemes', targetId);
      try {
        const existingSnap = await getDoc(docRef);
        if (existingSnap.exists()) {
          const existingData = existingSnap.data() as Record<string, unknown>;
          if (existingData.authorUid === user.uid) {
            const sanitized = sanitizePublishedPayload(theme, user, targetId);
            await updateDoc(docRef, {
              name: sanitized.name,
              description: sanitized.description,
              author: sanitized.author,
              ...(sanitized.authorPhotoUrl ? { authorPhotoUrl: sanitized.authorPhotoUrl } : {}),
              tone: sanitized.tone,
              status: 'published',
              version: sanitized.version,
              tags: sanitized.tags,
              colors: sanitized.colors,
              updatedAt: serverTimestamp(),
            });
            const updatedSnap = await getDoc(docRef);
            const mapped = mapDocToThemeDefinition(
              (updatedSnap.data() || sanitized) as Record<string, unknown>,
              targetId
            );
            if (!mapped) throw new Error('Published theme validation failed.');
            return mapped;
          }

          // Collision with another creator's document ID: mint a fresh ID
          targetId = mintFreshId();
          path = `publishedThemes/${targetId}`;
        }
      } catch (readErr) {
        const code =
          readErr && typeof readErr === 'object' && 'code' in readErr
            ? String((readErr as { code?: unknown }).code)
            : '';
        if (code === 'permission-denied' || code === 'firestore/permission-denied') {
          targetId = mintFreshId();
          path = `publishedThemes/${targetId}`;
        } else {
          throw readErr;
        }
      }
    }

    const freshRef = doc(db, 'publishedThemes', targetId);
    const sanitized = sanitizePublishedPayload(theme, user, targetId);
    const batch = writeBatch(db);
    batch.set(freshRef, {
      ...sanitized,
      likeCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const createdSnap = await getDoc(freshRef);
    const mapped = mapDocToThemeDefinition(
      (createdSnap.data() || sanitized) as Record<string, unknown>,
      targetId
    );
    if (!mapped) throw new Error('Published theme validation failed.');
    return mapped;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('{')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unpublishThemeFromStore(themeId: string): Promise<void> {
  const safeId = sanitizeDocId(themeId);
  const path = `publishedThemes/${safeId}`;
  try {
    await updateDoc(doc(db, 'publishedThemes', safeId), {
      status: 'unpublished',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function hasUserLikedPublishedTheme(themeId: string, uid: string): Promise<boolean> {
  const path = `publishedThemes/${themeId}/likes/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'publishedThemes', themeId, 'likes', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function toggleLikePublishedTheme(
  themeId: string,
  uid: string
): Promise<{ liked: boolean; delta: number }> {
  const themeRef = doc(db, 'publishedThemes', themeId);
  const likeRef = doc(db, 'publishedThemes', themeId, 'likes', uid);
  const path = `publishedThemes/${themeId}/likes/${uid}`;

  try {
    const likeSnap = await getDoc(likeRef);
    const batch = writeBatch(db);
    if (likeSnap.exists()) {
      batch.delete(likeRef);
      batch.update(themeRef, { likeCount: increment(-1) });
      await batch.commit();
      return { liked: false, delta: -1 };
    } else {
      batch.set(likeRef, {
        userId: uid,
        themeId,
        createdAt: serverTimestamp(),
      });
      batch.update(themeRef, { likeCount: increment(1) });
      await batch.commit();
      return { liked: true, delta: 1 };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
