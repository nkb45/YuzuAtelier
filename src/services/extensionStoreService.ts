import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  FieldValue,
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
import {
  ExtensionDevProject,
  ExtensionFileEntry,
  ExtensionKind,
  ExtensionManifest,
  ExtensionPermissionId,
  PluginWorkflowDocument,
  PublishedExtensionItem,
  PublishStatus,
  ThemeStudioDocument,
  VisualBuilderDocument,
  YUZU_ATELIER_VERSION,
  YUZU_SDK_VERSION,
} from '../extensions/types';
import { isValidPermissionId } from '../extensions/permissions';
import {
  decodeFirestoreDataDeep,
  sanitizeForFirestoreDeep,
} from '../extensions/firestoreSanitize';
import { validateExtensionProject } from '../extensions/validator';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { applyVerifiedPublisherHandle } from '../utils/publicProfileUtils';
import { fetchPublicProfileByUid } from './publicProfileService';

function sanitizeDocId(rawId?: string): string {
  const cleaned = (rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  if (cleaned.length >= 3) return cleaned;
  return `ext_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function isFirestoreSentinel(val: unknown): boolean {
  return val instanceof FieldValue || val instanceof Timestamp;
}

function stripUndefinedDeep<T>(val: T): T {
  return sanitizeForFirestoreDeep(val, isFirestoreSentinel);
}

function restoreFirestoreDataDeep<T>(val: T): T {
  return decodeFirestoreDataDeep(val, isFirestoreSentinel);
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString().slice(0, 10);
  if (typeof val === 'string') return val.slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

export function normalizeExtensionIconUrl(raw?: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return undefined;
  if (!/^https:\/\/[^\s]+$/.test(trimmed)) return undefined;
  return trimmed;
}

export interface PublishedExtensionVersionSnapshot {
  id: string;
  version: string;
  changelog: string;
  manifest: ExtensionManifest;
  files: ExtensionFileEntry[];
  visualWidget?: VisualBuilderDocument;
  pluginWorkflow?: PluginWorkflowDocument;
  themeDoc?: ThemeStudioDocument;
  createdAt: string;
}

export interface HydratedPublishedExtension extends PublishedExtensionItem {
  filesMap: Record<string, ExtensionFileEntry>;
  visualWidget?: VisualBuilderDocument;
  pluginWorkflow?: PluginWorkflowDocument;
  themeDoc?: ThemeStudioDocument;
}

function mapDocToHydratedExtension(
  rawData: Record<string, unknown>,
  docId: string
): HydratedPublishedExtension | null {
  const data = restoreFirestoreDataDeep(rawData);
  const manifest = data.manifest as ExtensionManifest | undefined;
  if (!manifest || typeof manifest !== 'object' || typeof manifest.id !== 'string') return null;
  const kind = (data.kind || manifest.kind) as ExtensionKind;
  if (!['widget', 'plugin', 'theme'].includes(kind)) return null;

  const filesArr = Array.isArray(data.files) ? (data.files as ExtensionFileEntry[]) : [];
  const filesMap: Record<string, ExtensionFileEntry> = {};
  for (const f of filesArr) {
    if (f && typeof f.path === 'string' && typeof f.content === 'string') {
      filesMap[f.path] = f;
    }
  }

  const perms = Array.isArray(data.permissions)
    ? (data.permissions.filter((p) => isValidPermissionId(String(p))) as ExtensionPermissionId[])
    : [];

  const rawPhoto = typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl.trim() : '';
  const iconUrl = normalizeExtensionIconUrl(data.iconUrl) || normalizeExtensionIconUrl(manifest.iconUrl);

  return {
    id: docId,
    extensionId: String(data.extensionId || manifest.id),
    kind,
    name: String(data.name || manifest.name),
    displayName: String(data.displayName || manifest.displayName || manifest.name),
    description: String(data.description || ''),
    longDescription: String(data.longDescription || data.description || ''),
    author: String(data.author || manifest.author || 'Creator'),
    authorUid: String(data.authorUid || ''),
    authorHandle: typeof data.authorHandle === 'string' ? data.authorHandle : undefined,
    authorPhotoUrl: /^https:\/\/.+$/i.test(rawPhoto) ? rawPhoto : undefined,
    icon: String(data.icon || manifest.icon || 'Boxes'),
    iconUrl,
    category: String(data.category || manifest.category || 'Utilities'),
    tags: Array.isArray(data.tags) ? data.tags.map((t) => String(t)) : [],
    version: String(data.version || manifest.version),
    sdkVersion: String(data.sdkVersion || manifest.sdkVersion || '1.0.0'),
    yuzuVersion: String(data.yuzuVersion || manifest.yuzuVersion || '^1.0.0'),
    permissions: perms,
    dependencies:
      data.dependencies && typeof data.dependencies === 'object'
        ? (data.dependencies as Record<string, string>)
        : {},
    changelog: String(data.changelog || ''),
    status: (data.status as PublishStatus) || 'published',
    manifest,
    bundleJson: '',
    likeCount: typeof data.likeCount === 'number' ? data.likeCount : 0,
    installCount: typeof data.installCount === 'number' ? data.installCount : 0,
    featured: Boolean(data.featured),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
    filesMap,
    visualWidget: data.visualWidget as VisualBuilderDocument | undefined,
    pluginWorkflow: data.pluginWorkflow as PluginWorkflowDocument | undefined,
    themeDoc: data.themeDoc as ThemeStudioDocument | undefined,
  };
}

export async function fetchPublishedExtensions(
  includeAuthorUid?: string
): Promise<HydratedPublishedExtension[]> {
  const path = 'publishedExtensions';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'published'),
      limit(100)
    );
    const snap = await getDocs(q);
    const byId = new Map<string, HydratedPublishedExtension>();
    snap.forEach((docSnap) => {
      const mapped = mapDocToHydratedExtension(docSnap.data() as Record<string, unknown>, docSnap.id);
      if (mapped) byId.set(mapped.id, mapped);
    });

    if (includeAuthorUid) {
      const mineQ = query(
        collection(db, path),
        where('authorUid', '==', includeAuthorUid),
        limit(60)
      );
      const mineSnap = await getDocs(mineQ);
      mineSnap.forEach((docSnap) => {
        const mapped = mapDocToHydratedExtension(docSnap.data() as Record<string, unknown>, docSnap.id);
        if (mapped) byId.set(mapped.id, mapped);
      });
    }

    const list = Array.from(byId.values());
    list.sort((a, b) => {
      const likeDiff = b.likeCount - a.likeCount;
      if (likeDiff !== 0) return likeDiff;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublishedExtensionVersions(
  publishedDocId: string
): Promise<PublishedExtensionVersionSnapshot[]> {
  const path = `publishedExtensions/${publishedDocId}/versions`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(25)));
    const list: PublishedExtensionVersionSnapshot[] = [];
    snap.forEach((d) => {
      const raw = restoreFirestoreDataDeep(d.data() as Record<string, unknown>);
      if (typeof raw.version === 'string' && raw.manifest) {
        list.push({
          id: d.id,
          version: raw.version,
          changelog: String(raw.changelog || ''),
          manifest: raw.manifest as ExtensionManifest,
          files: Array.isArray(raw.files) ? (raw.files as ExtensionFileEntry[]) : [],
          visualWidget: raw.visualWidget as VisualBuilderDocument | undefined,
          pluginWorkflow: raw.pluginWorkflow as PluginWorkflowDocument | undefined,
          themeDoc: raw.themeDoc as ThemeStudioDocument | undefined,
          createdAt: timestampToIso(raw.createdAt),
        });
      }
    });
    return list.sort((a, b) => b.version.localeCompare(a.version));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function publishExtensionProjectToStore(
  project: ExtensionDevProject,
  user: User,
  options?: { changelog?: string; authorName?: string; iconUrl?: string }
): Promise<HydratedPublishedExtension> {
  if (!user.emailVerified) {
    throw new Error('拡張機能・テーマを公開する前にメールアドレスの認証を完了してください。');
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
          ? 'このアカウントは管理者により削除されているため、公開できません。'
          : 'このアカウントは管理者により停止されているため、公開できません。'
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('管理者により')) {
      throw err;
    }
  }

  const rawIconUrlInput = options?.iconUrl !== undefined ? options.iconUrl.trim() : (project.manifest.iconUrl || '').trim();
  if (rawIconUrlInput) {
    const validatedIcon = normalizeExtensionIconUrl(rawIconUrlInput);
    if (!validatedIcon) {
      throw new Error('Icon URL must start with https:// and be 500 characters or fewer (no spaces).');
    }
  }
  const safeIconUrl = rawIconUrlInput ? normalizeExtensionIconUrl(rawIconUrlInput) : undefined;

  const projectForValidation: ExtensionDevProject = {
    ...project,
    manifest: {
      ...project.manifest,
      ...(safeIconUrl ? { iconUrl: safeIconUrl } : { iconUrl: undefined }),
    },
  };

  const report = validateExtensionProject(projectForValidation);
  if (!report.canPublish) {
    const blocker = report.issues.find((i) => i.severity === 'critical' || i.severity === 'error');
    throw new Error(
      blocker?.message ||
        (!project.manifest.description?.trim()
          ? 'Please add a short description before publishing.'
          : 'Extension failed validation checks before publishing.')
    );
  }

  const mintFreshId = () =>
    sanitizeDocId(`pub_${project.kind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);

  let targetId = project.publishedExtensionId
    ? sanitizeDocId(project.publishedExtensionId)
    : mintFreshId();

  const priorityOrder = new Map<string, number>([
    ['manifest.json', 0],
    [project.manifest.entry, 1],
    ['README.md', 2],
    ['visual-widget.json', 3],
    ['plugin-workflow.json', 4],
    ['theme-tokens.json', 5],
  ]);
  const rawFilesList = Object.values(project.files)
    .sort((a, b) => {
      const pa = priorityOrder.get(a.path) ?? 100;
      const pb = priorityOrder.get(b.path) ?? 100;
      if (pa !== pb) return pa - pb;
      return a.path.localeCompare(b.path);
    })
    .slice(0, 40)
    .map((f) => ({
      path: String(f.path || 'README.md').slice(0, 120) || 'README.md',
      content: typeof f.content === 'string' ? f.content : '',
      language: String(f.language || 'plaintext').slice(0, 32) || 'plaintext',
      updatedAt: Number.isFinite(f.updatedAt) ? f.updatedAt : Date.now(),
    }));
  const filesList =
    rawFilesList.length > 0
      ? rawFilesList
      : [
          {
            path: 'README.md',
            content: String(project.manifest.longDescription || project.manifest.description || project.manifest.displayName || 'YuzuCode Extension'),
            language: 'markdown',
            updatedAt: Date.now(),
          },
        ];

  let publisherProfile: { handle?: string | null } | null = null;
  try {
    publisherProfile = await fetchPublicProfileByUid(user.uid, { forceRefresh: true });
  } catch {
    publisherProfile = null;
  }

  const { manifest: manifestWithVerifiedHandle, authorHandle: resolvedHandle } =
    applyVerifiedPublisherHandle(project.manifest, publisherProfile);

  // Always credit the creator by their username (profile display name / verified handle / account display name)
  const authorName =
    (options?.authorName || user.displayName || resolvedHandle || user.email?.split('@')[0] || 'Creator')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, 48) || 'Creator';

  const rawPhoto = user.photoURL ? user.photoURL.trim().slice(0, 500) : '';
  const authorPhotoUrl = /^https:\/\/[^\s]+$/.test(rawPhoto) ? rawPhoto : '';
  const readme =
    project.files['README.md']?.content ||
    project.manifest.longDescription ||
    project.manifest.description ||
    project.manifest.displayName;
  const changelog = (options?.changelog || project.manifest.changelog || `Release v${project.manifest.version || '1.0.0'}`)
    .trim()
    .slice(0, 1000) || 'Initial release';

  const safeExtId = (manifestWithVerifiedHandle.id || project.id || targetId).trim().slice(0, 64);
  const normalizedExtId = safeExtId.length >= 3 ? safeExtId : targetId;
  const safeName = (manifestWithVerifiedHandle.name || manifestWithVerifiedHandle.displayName || normalizedExtId)
    .trim()
    .slice(0, 64) || 'yuzu-extension';
  const safeDisplayName = (manifestWithVerifiedHandle.displayName || safeName).trim().slice(0, 64) || safeName;
  const safeDescription = (manifestWithVerifiedHandle.description || safeDisplayName).trim().slice(0, 240) || safeDisplayName;
  const safeVersion = (manifestWithVerifiedHandle.version || '1.0.0').trim().slice(0, 24) || '1.0.0';
  const safeSdkVersion = (manifestWithVerifiedHandle.sdkVersion || YUZU_SDK_VERSION).trim().slice(0, 24) || YUZU_SDK_VERSION;
  const safeYuzuVersion =
    (manifestWithVerifiedHandle.yuzuVersion || `^${YUZU_ATELIER_VERSION}`).trim().slice(0, 24) || `^${YUZU_ATELIER_VERSION}`;
  const safeIcon = (manifestWithVerifiedHandle.icon || 'Boxes').trim().slice(0, 40) || 'Boxes';
  const safeCategory = (manifestWithVerifiedHandle.category || 'Utilities').trim().slice(0, 48) || 'Utilities';
  const safeDependencies = Object.fromEntries(
    Object.entries(manifestWithVerifiedHandle.dependencies || {}).slice(0, 25)
  );

  const sanitizedManifest: ExtensionManifest = stripUndefinedDeep({
    ...manifestWithVerifiedHandle,
    id: normalizedExtId,
    name: safeName,
    displayName: safeDisplayName,
    description: safeDescription,
    version: safeVersion,
    sdkVersion: safeSdkVersion,
    yuzuVersion: safeYuzuVersion,
    icon: safeIcon,
    category: safeCategory,
    dependencies: safeDependencies,
    author: authorName,
    authorUid: user.uid,
    iconUrl: safeIconUrl || undefined,
    changelog,
  });

  const payload = stripUndefinedDeep({
    id: targetId,
    extensionId: normalizedExtId,
    kind: project.kind,
    name: safeName,
    displayName: safeDisplayName,
    description: safeDescription,
    longDescription: String(readme).slice(0, 8000),
    author: authorName,
    authorUid: user.uid,
    ...(resolvedHandle ? { authorHandle: resolvedHandle } : {}),
    ...(authorPhotoUrl ? { authorPhotoUrl } : {}),
    icon: safeIcon,
    ...(safeIconUrl ? { iconUrl: safeIconUrl } : {}),
    category: safeCategory,
    tags: (sanitizedManifest.tags || []).slice(0, 8).map((t) => String(t).slice(0, 24)).filter(Boolean),
    version: safeVersion,
    sdkVersion: safeSdkVersion,
    yuzuVersion: safeYuzuVersion,
    permissions: (sanitizedManifest.permissions || []).slice(0, 13),
    dependencies: safeDependencies,
    changelog,
    status: 'published' as PublishStatus,
    manifest: sanitizedManifest,
    files: filesList,
    ...(project.visualWidget ? { visualWidget: project.visualWidget } : {}),
    ...(project.pluginWorkflow ? { pluginWorkflow: project.pluginWorkflow } : {}),
    ...(project.themeDoc ? { themeDoc: project.themeDoc } : {}),
  });

  let path = `publishedExtensions/${targetId}`;
  try {
    let isUpdate = false;
    if (project.publishedExtensionId) {
      try {
        const existingSnap = await getDoc(doc(db, 'publishedExtensions', targetId));
        if (existingSnap.exists()) {
          if ((existingSnap.data() as { authorUid?: string }).authorUid === user.uid) {
            isUpdate = true;
          } else {
            targetId = mintFreshId();
            path = `publishedExtensions/${targetId}`;
            payload.id = targetId;
          }
        }
      } catch (lookupErr) {
        const code = (lookupErr as { code?: string })?.code;
        if (code !== 'permission-denied' && code !== 'not-found') {
          throw lookupErr;
        }
        targetId = mintFreshId();
        path = `publishedExtensions/${targetId}`;
        payload.id = targetId;
      }
    }

    const docRef = doc(db, 'publishedExtensions', targetId);
    const versionDocId = sanitizeDocId(`v_${sanitizedManifest.version.replace(/\./g, '_')}_${Date.now().toString(36)}`);
    const verRef = doc(db, 'publishedExtensions', targetId, 'versions', versionDocId);

    const batch = writeBatch(db);
    if (isUpdate) {
      batch.update(docRef, {
        ...payload,
        ...(!safeIconUrl ? { iconUrl: deleteField() } : {}),
        ...(!resolvedHandle ? { authorHandle: deleteField() } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(docRef, {
        ...payload,
        likeCount: 0,
        installCount: 0,
        featured: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(verRef, {
      ...stripUndefinedDeep({
        id: versionDocId,
        extensionId: sanitizedManifest.id,
        version: sanitizedManifest.version,
        changelog,
        authorUid: user.uid,
        manifest: sanitizedManifest,
        files: filesList,
        ...(project.visualWidget ? { visualWidget: project.visualWidget } : {}),
        ...(project.pluginWorkflow ? { pluginWorkflow: project.pluginWorkflow } : {}),
        ...(project.themeDoc ? { themeDoc: project.themeDoc } : {}),
      }),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    const freshSnap = await getDoc(docRef);
    const mapped = mapDocToHydratedExtension(
      (freshSnap.data() || payload) as Record<string, unknown>,
      targetId
    );
    if (!mapped) throw new Error('Published extension validation failed.');
    return mapped;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('{')) throw error;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function formatPublishedExtensionError(err: unknown, fallback = '操作に失敗しました。'): string {
  const raw = err instanceof Error ? err.message : fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; path?: string | null };
      if (parsed.error && /permission|insufficient/i.test(parsed.error)) {
        const loc = parsed.path ? ` (${parsed.path})` : '';
        return `権限不足のため操作できませんでした${loc}。メール認証が完了しているか確認し、一度再ログインしてお試しください。`;
      }
      if (parsed.error) {
        return parsed.path ? `${parsed.error} (${parsed.path})` : parsed.error;
      }
    } catch {
      // keep raw
    }
  }
  return raw || fallback;
}

export interface UpdatePublishedExtensionMetadataInput {
  displayName: string;
  description: string;
  longDescription?: string;
  icon: string;
  iconUrl?: string;
  category: string;
  tags?: string[];
  changelog?: string;
}

export async function updatePublishedExtensionMetadata(
  existing: HydratedPublishedExtension,
  patch: UpdatePublishedExtensionMetadataInput
): Promise<void> {
  const safeId = sanitizeDocId(existing.id);
  const path = `publishedExtensions/${safeId}`;

  const rawIconUrl = (patch.iconUrl ?? '').trim();
  const safeIconUrl = rawIconUrl ? normalizeExtensionIconUrl(rawIconUrl) : null;
  if (rawIconUrl && !safeIconUrl) {
    throw new Error('Icon URL must start with https:// and be 500 characters or fewer (no spaces).');
  }

  const safeDisplayName = patch.displayName.trim().slice(0, 64);
  if (!safeDisplayName) {
    throw new Error('表示名を入力してください。');
  }
  const safeDescription = patch.description.trim().slice(0, 240);
  const safeLongDescription = (patch.longDescription ?? existing.longDescription ?? '').slice(0, 8000);
  const safeIcon = (patch.icon.trim() || existing.icon || 'Boxes').slice(0, 40);
  const safeCategory = (patch.category.trim() || existing.category || 'Utilities').slice(0, 48);
  const safeTags = Array.from(
    new Set(
      (patch.tags ?? existing.tags ?? [])
        .map((t) => String(t).trim().slice(0, 24))
        .filter(Boolean)
    )
  ).slice(0, 8);
  const safeChangelog = (patch.changelog ?? existing.changelog ?? '').trim().slice(0, 1000);

  const nextManifest: ExtensionManifest = stripUndefinedDeep({
    ...existing.manifest,
    displayName: safeDisplayName,
    description: safeDescription,
    longDescription: safeLongDescription || undefined,
    icon: safeIcon,
    iconUrl: safeIconUrl || undefined,
    category: safeCategory,
    tags: safeTags,
    changelog: safeChangelog || undefined,
  });

  const nextFilesMap = { ...existing.filesMap };
  const now = Date.now();
  nextFilesMap['manifest.json'] = {
    path: 'manifest.json',
    content: JSON.stringify(nextManifest, null, 2),
    language: 'json',
    updatedAt: now,
  };
  if (patch.longDescription !== undefined && nextFilesMap['README.md']) {
    nextFilesMap['README.md'] = {
      ...nextFilesMap['README.md'],
      content: safeLongDescription,
      updatedAt: now,
    };
  }

  const priorityOrder = new Map<string, number>([
    ['manifest.json', 0],
    [nextManifest.entry, 1],
    ['README.md', 2],
    ['visual-widget.json', 3],
    ['plugin-workflow.json', 4],
    ['theme-tokens.json', 5],
  ]);
  const filesList = Object.values(nextFilesMap)
    .sort((a, b) => {
      const pa = priorityOrder.get(a.path) ?? 100;
      const pb = priorityOrder.get(b.path) ?? 100;
      if (pa !== pb) return pa - pb;
      return a.path.localeCompare(b.path);
    })
    .slice(0, 40)
    .map((f) => ({
      path: String(f.path || 'README.md').slice(0, 120) || 'README.md',
      content: typeof f.content === 'string' ? f.content : '',
      language: String(f.language || 'plaintext').slice(0, 32) || 'plaintext',
      updatedAt: Number.isFinite(f.updatedAt) ? f.updatedAt : now,
    }));

  try {
    await updateDoc(doc(db, 'publishedExtensions', safeId), {
      ...stripUndefinedDeep({
        displayName: safeDisplayName,
        description: safeDescription,
        longDescription: safeLongDescription,
        icon: safeIcon,
        category: safeCategory,
        tags: safeTags,
        changelog: safeChangelog,
        manifest: nextManifest,
        files: filesList,
      }),
      ...(safeIconUrl ? { iconUrl: safeIconUrl } : { iconUrl: deleteField() }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setPublishedExtensionStatus(
  publishedDocId: string,
  status: 'published' | 'unpublished'
): Promise<void> {
  const safeId = sanitizeDocId(publishedDocId);
  const path = `publishedExtensions/${safeId}`;
  try {
    await updateDoc(doc(db, 'publishedExtensions', safeId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePublishedExtension(publishedDocId: string): Promise<void> {
  const safeId = sanitizeDocId(publishedDocId);
  const path = `publishedExtensions/${safeId}`;
  try {
    await deleteDoc(doc(db, 'publishedExtensions', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function hasUserLikedPublishedExtension(
  publishedDocId: string,
  uid: string
): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'publishedExtensions', publishedDocId, 'likes', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleLikePublishedExtension(
  publishedDocId: string,
  uid: string
): Promise<{ liked: boolean; delta: number }> {
  const extRef = doc(db, 'publishedExtensions', publishedDocId);
  const likeRef = doc(db, 'publishedExtensions', publishedDocId, 'likes', uid);
  const path = `publishedExtensions/${publishedDocId}/likes/${uid}`;

  try {
    const snap = await getDoc(likeRef);
    const batch = writeBatch(db);
    if (snap.exists()) {
      batch.delete(likeRef);
      batch.update(extRef, { likeCount: increment(-1) });
      await batch.commit();
      return { liked: false, delta: -1 };
    } else {
      batch.set(likeRef, { userId: uid, extensionId: publishedDocId, createdAt: serverTimestamp() });
      batch.update(extRef, { likeCount: increment(1) });
      await batch.commit();
      return { liked: true, delta: 1 };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordPublishedExtensionInstall(
  publishedDocId: string,
  uid: string
): Promise<boolean> {
  const safeExtId = sanitizeDocId(publishedDocId);
  const installRef = doc(db, 'publishedExtensions', safeExtId, 'installs', uid);
  const extRef = doc(db, 'publishedExtensions', safeExtId);
  const path = `publishedExtensions/${safeExtId}/installs/${uid}`;
  try {
    const existing = await getDoc(installRef);
    if (existing.exists()) {
      return false;
    }
    const batch = writeBatch(db);
    batch.set(installRef, {
      userId: uid,
      extensionId: safeExtId,
      createdAt: serverTimestamp(),
    });
    batch.update(extRef, {
      installCount: increment(1),
    });
    await batch.commit();
    return true;
  } catch (error) {
    // Non-fatal if user is offline or email not verified; local install still proceeds
    console.warn(`Could not record verified install for ${path}:`, error);
    return false;
  }
}

export async function setPublishedExtensionFeaturedAdmin(
  publishedDocId: string,
  featured: boolean
): Promise<void> {
  const safeId = sanitizeDocId(publishedDocId);
  const path = `publishedExtensions/${safeId}`;
  try {
    await updateDoc(doc(db, 'publishedExtensions', safeId), {
      featured,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

