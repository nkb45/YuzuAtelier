import { WIDGET_CATALOG, WidgetCatalogItem } from '../../data/catalog';
import { getDefaultPortsForWidgetType } from '../../data/connectionCatalog';
import { OFFICIAL_THEMES, deriveAccentTokens, getAllAvailableThemes } from '../../data/themes';
import {
  OFFICIAL_EXTENSION_PACKAGES,
  OfficialExtensionPackage,
} from '../../extensions/officialCatalog';
import { getPermissionDescriptor } from '../../extensions/permissions';
import { compareSemver, resolveExtensionDependencies } from '../../extensions/semver';
import { generateWidgetSourceFromVisual } from '../../extensions/templates';
import {
  ExtensionDevProject,
  ExtensionFileEntry,
  ExtensionManifest,
  ExtensionPermissionId,
  InstalledExtensionRecord,
  VisualBuilderDocument,
  YUZU_ATELIER_VERSION,
  YUZU_SDK_VERSION,
} from '../../extensions/types';
import { validateExtensionProject } from '../../extensions/validator';
import type { HydratedPublishedExtension } from '../../services/extensionStoreService';
import type {
  FirestoreMarketplaceCollection,
  MarketplaceReviewTargetKind,
  ReviewSummary,
} from '../../services/marketplaceService';
import type { CustomWidgetDefinition, GlobalSettings, ThemeDefinition } from '../../types';
import { isVerifiedAdminAuthorUid } from '../../utils/publicProfileUtils';

export type MarketplaceTab =
  | 'discover'
  | 'widgets'
  | 'plugins'
  | 'themes'
  | 'custom-widgets'
  | 'library'
  | 'search'
  // Backward-compatible URL aliases mapped automatically to library
  | 'installed'
  | 'updates'
  | 'mine';

export type CanonicalMarketplaceTab =
  | 'discover'
  | 'widgets'
  | 'plugins'
  | 'themes'
  | 'custom-widgets'
  | 'library'
  | 'search';

export type LibrarySubTab = 'installed' | 'favorites' | 'updates' | 'recent';

export type MarketplaceItemKind = 'widget' | 'plugin' | 'theme' | 'custom-widget';

export type MarketplaceSortMode =
  | 'recommended'
  | 'popular'
  | 'trending'
  | 'newest'
  | 'updated'
  | 'rating'
  | 'downloads'
  | 'name';

export type MarketplaceTrustTier = 'official' | 'verified-admin' | 'validated' | 'community';

export interface MarketplaceFilterState {
  query: string;
  kind: 'all' | MarketplaceItemKind;
  category: string;
  tag: string;
  minRating: 0 | 3 | 4;
  updatedWithinDays: 0 | 7 | 30 | 90;
  installStatus: 'all' | 'installed' | 'not-installed' | 'updatable';
  compatibility: 'all' | 'compatible';
  tone: 'all' | 'light' | 'dark' | 'colorful';
  sortBy: MarketplaceSortMode;
}

export const DEFAULT_MARKETPLACE_FILTERS: MarketplaceFilterState = {
  query: '',
  kind: 'all',
  category: 'All',
  tag: 'All',
  minRating: 0,
  updatedWithinDays: 0,
  installStatus: 'all',
  compatibility: 'all',
  tone: 'all',
  sortBy: 'recommended',
};

export interface MarketplaceItem {
  uid: string;
  targetKind: MarketplaceItemKind;
  targetId: string;
  title: string;
  subtitle: string;
  description: string;
  longDescription: string;
  author: string;
  authorUid?: string;
  authorHandle?: string;
  authorPhotoUrl?: string;
  icon: string;
  iconUrl?: string;
  category: string;
  tags: string[];
  version: string;
  sdkVersion: string;
  yuzuVersion: string;
  createdAt: string;
  updatedAt: string;
  likeCount: number;
  installCount: number;
  usageCount: number;
  averageRating: number;
  reviewCount: number;
  featured: boolean;
  isOfficial: boolean;
  isInstalled: boolean;
  isEnabled: boolean;
  isActiveTheme: boolean;
  isFavorited: boolean;
  hasUpdate: boolean;
  installedVersion?: string;
  latestVersion: string;
  trustTier: MarketplaceTrustTier;
  compatibility: {
    compatible: boolean;
    reasons: string[];
  };
  permissions: ExtensionPermissionId[];
  dependencies: Record<string, string>;
  capabilities: string[];
  changelog: string;
  tone?: ThemeDefinition['tone'];
  // Original payloads
  builtinWidget?: WidgetCatalogItem;
  customWidgetDef?: CustomWidgetDefinition;
  officialPackage?: OfficialExtensionPackage;
  publishedExtension?: HydratedPublishedExtension;
  installedExtension?: InstalledExtensionRecord;
  devProject?: ExtensionDevProject;
  themeDef?: ThemeDefinition;
}

export interface CuratedCollectionView {
  id: string;
  title: string;
  tagline: string;
  description: string;
  kind: 'mixed' | MarketplaceItemKind;
  isEditorialFirestore: boolean;
  items: MarketplaceItem[];
}

export interface PersonalizedRecommendation {
  item: MarketplaceItem;
  reason: string;
  score: number;
}

export interface PreflightReport {
  compatible: boolean;
  canInstall: boolean;
  errors: string[];
  warnings: string[];
  missingDependencies: Array<{ id: string; requiredRange: string }>;
  incompatibleDependencies: Array<{ id: string; requiredRange: string; installedVersion: string }>;
  permissions: Array<{
    id: ExtensionPermissionId;
    label: string;
    description: string;
    risk: 'low' | 'medium' | 'high';
  }>;
}

const SEARCH_HISTORY_KEY = 'yuzucode_marketplace_search_history_v1';
const MAX_SEARCH_HISTORY = 8;

export function normalizeMarketplaceTab(tab?: MarketplaceTab | string | null): {
  tab: CanonicalMarketplaceTab;
  librarySubTab?: LibrarySubTab;
} {
  switch (tab) {
    case 'installed':
      return { tab: 'library', librarySubTab: 'installed' };
    case 'updates':
      return { tab: 'library', librarySubTab: 'updates' };
    case 'mine':
      return { tab: 'library', librarySubTab: 'favorites' };
    case 'widgets':
    case 'plugins':
    case 'themes':
    case 'custom-widgets':
    case 'library':
    case 'search':
    case 'discover':
      return { tab };
    default:
      return { tab: 'discover' };
  }
}

export function loadMarketplaceSearchHistory(): string[] {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      .slice(0, MAX_SEARCH_HISTORY);
  } catch {
    return [];
  }
}

export function recordMarketplaceSearchHistory(query: string): string[] {
  const clean = query.trim().slice(0, 80);
  if (!clean || typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return loadMarketplaceSearchHistory();
  }
  const existing = loadMarketplaceSearchHistory().filter(
    (q) => q.toLowerCase() !== clean.toLowerCase()
  );
  const next = [clean, ...existing].slice(0, MAX_SEARCH_HISTORY);
  try {
    window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function clearMarketplaceSearchHistory(): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.removeItem(SEARCH_HISTORY_KEY);
  } catch {
    // ignore
  }
}

export function checkHostCompatibility(
  yuzuVersionRange?: string,
  sdkVersion?: string
): { compatible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const hostMajor = Number(YUZU_ATELIER_VERSION.split('.')[0] || 1);
  const sdkMajor = Number(YUZU_SDK_VERSION.split('.')[0] || 1);

  if (yuzuVersionRange && yuzuVersionRange.trim()) {
    const cleaned = yuzuVersionRange.trim();
    const numeric = cleaned.replace(/^[\^~>=<]+/, '').split('.')[0];
    const reqMajor = Number(numeric);
    if (Number.isFinite(reqMajor) && reqMajor > hostMajor) {
      reasons.push(`Requires YuzuCode ${cleaned} (host is ${YUZU_ATELIER_VERSION})`);
    }
  }
  if (sdkVersion && sdkVersion.trim()) {
    const reqSdkMajor = Number(sdkVersion.trim().split('.')[0]);
    if (Number.isFinite(reqSdkMajor) && reqSdkMajor > sdkMajor) {
      reasons.push(`Requires SDK ${sdkVersion} (host SDK is ${YUZU_SDK_VERSION})`);
    }
  }
  return {
    compatible: reasons.length === 0,
    reasons,
  };
}

function getReviewStat(
  summaries: Record<string, ReviewSummary>,
  kind: MarketplaceReviewTargetKind,
  id: string
): { averageRating: number; reviewCount: number } {
  const entry = summaries[`${kind}::${id}`];
  return entry
    ? { averageRating: entry.averageRating, reviewCount: entry.reviewCount }
    : { averageRating: 0, reviewCount: 0 };
}

export function getTrustTier(opts: {
  isOfficial?: boolean;
  authorUid?: string;
  adminUids?: ReadonlySet<string> | readonly string[];
  isValidated?: boolean;
}): MarketplaceTrustTier {
  if (opts.isOfficial) return 'official';
  if (opts.authorUid && isVerifiedAdminAuthorUid(opts.authorUid, opts.adminUids)) return 'verified-admin';
  if (opts.isValidated) return 'validated';
  return 'community';
}

export interface BuildCatalogInput {
  settings: GlobalSettings;
  publishedExtensions: HydratedPublishedExtension[];
  installedExtensions: InstalledExtensionRecord[];
  publishedThemes: ThemeDefinition[];
  extensionThemes: ThemeDefinition[];
  devProjects?: ExtensionDevProject[];
  reviewSummaries?: Record<string, ReviewSummary>;
  adminUids?: ReadonlySet<string> | readonly string[];
}

function isCustomWidgetTaggedExtension(ext: {
  tags?: string[];
  category?: string;
  visualWidget?: VisualBuilderDocument;
}): boolean {
  const tags = (ext.tags || []).map((t) => t.toLowerCase());
  return (
    tags.includes('custom-widget') ||
    ext.category === 'Custom Widgets' ||
    Boolean(ext.visualWidget)
  );
}

export function buildThemeDefFromExtension(params: {
  id: string;
  name: string;
  author: string;
  authorUid?: string;
  description: string;
  origin: ThemeDefinition['origin'];
  version: string;
  updatedAt: string;
  tags: string[];
  likeCount?: number;
  themeDoc?: { baseTone?: ThemeDefinition['tone']; colors?: Partial<ThemeDefinition['colors']> };
  manifestTheme?: { tone?: ThemeDefinition['tone']; colors?: Partial<ThemeDefinition['colors']> };
  files?: Record<string, ExtensionFileEntry>;
}): ThemeDefinition | undefined {
  let rawColors = params.themeDoc?.colors || params.manifestTheme?.colors;
  let rawTone = params.themeDoc?.baseTone || params.manifestTheme?.tone;

  if ((!rawColors || typeof rawColors !== 'object') && params.files?.['theme.json']?.content) {
    try {
      const parsed = JSON.parse(params.files['theme.json'].content) as {
        baseTone?: ThemeDefinition['tone'];
        tone?: ThemeDefinition['tone'];
        colors?: Partial<ThemeDefinition['colors']>;
      };
      if (parsed && typeof parsed === 'object') {
        if (parsed.colors && typeof parsed.colors === 'object') {
          rawColors = parsed.colors;
        }
        if (!rawTone && (parsed.baseTone || parsed.tone)) {
          rawTone = parsed.baseTone || parsed.tone;
        }
      }
    } catch {
      // Ignore malformed theme.json fallback
    }
  }

  if (!rawColors || typeof rawColors !== 'object') return undefined;

  const tone: ThemeDefinition['tone'] =
    rawTone === 'light' || rawTone === 'dark' || rawTone === 'colorful' ? rawTone : 'dark';
  const fallbackBase =
    tone === 'light'
      ? OFFICIAL_THEMES[0]
      : tone === 'colorful'
      ? OFFICIAL_THEMES[2]
      : OFFICIAL_THEMES[1];
  const baseColors = fallbackBase.colors;
  const pick = (key: keyof ThemeDefinition['colors']) => {
    const val = rawColors?.[key];
    return typeof val === 'string' && val.trim() ? val.trim() : baseColors[key];
  };
  const accent = pick('accent');
  const derived = deriveAccentTokens(accent);

  return {
    id: params.id,
    name: params.name,
    author: params.author || 'Creator',
    authorUid: params.authorUid,
    description: params.description || 'Custom YuzuCode color theme.',
    tone,
    origin: params.origin,
    version: params.version || '1.0.0',
    updatedAt: params.updatedAt,
    tags: params.tags.length > 0 ? params.tags : [tone, 'theme'],
    likeCount: params.likeCount,
    colors: {
      background: pick('background'),
      surface: pick('surface'),
      surfaceAlt: pick('surfaceAlt'),
      surfaceHover: pick('surfaceHover'),
      border: pick('border'),
      borderStrong: pick('borderStrong'),
      text: pick('text'),
      textMuted: pick('textMuted'),
      textSubtle: pick('textSubtle'),
      accent,
      accentHover: pick('accentHover'),
      accentSoft:
        (typeof rawColors.accentSoft === 'string' && rawColors.accentSoft.trim()) ||
        derived?.accentSoft ||
        baseColors.accentSoft,
      accentText:
        (typeof rawColors.accentText === 'string' && rawColors.accentText.trim()) ||
        derived?.accentText ||
        baseColors.accentText,
      sidebarBg: pick('sidebarBg'),
      headerBg: pick('headerBg'),
      editorBg: pick('editorBg'),
      terminalBg: pick('terminalBg'),
      terminalText: pick('terminalText'),
      green: pick('green'),
      red: pick('red'),
      syntaxKeyword: pick('syntaxKeyword'),
      syntaxString: pick('syntaxString'),
      syntaxComment: pick('syntaxComment'),
      syntaxFunction: pick('syntaxFunction'),
      syntaxVariable: pick('syntaxVariable'),
    },
  };
}

export function buildMarketplaceCatalog(input: BuildCatalogInput): MarketplaceItem[] {
  const {
    settings,
    publishedExtensions,
    installedExtensions,
    publishedThemes,
    extensionThemes,
    devProjects = [],
    reviewSummaries = {},
    adminUids,
  } = input;

  const items: MarketplaceItem[] = [];
  const favExtSet = new Set(settings.favoriteExtensionIds || []);
  const favWidgetSet = new Set<string>(settings.favoriteWidgetIds || []);
  const favThemeSet = new Set<string>(settings.favoriteThemeIds || []);
  const installedThemeSet = new Set<string>(settings.installedThemeIds || []);
  const usageCounts = settings.widgetUsageCounts || {};

  const installedById = new Map<string, InstalledExtensionRecord>(
    installedExtensions.map((ext) => [ext.id, ext])
  );
  const publishedByExtensionId = new Map<string, HydratedPublishedExtension>();
  for (const pub of publishedExtensions) {
    if (pub.status === 'published') {
      publishedByExtensionId.set(pub.extensionId, pub);
    }
  }

  // 1. Official Built-in Widgets
  for (const w of WIDGET_CATALOG) {
    const rev = getReviewStat(reviewSummaries, 'widget', w.type);
    const usage = usageCounts[w.type] || 0;
    const ports = getDefaultPortsForWidgetType(w.type);
    const targetId = `builtin:${w.type}`;
    items.push({
      uid: `widget:${targetId}`,
      targetKind: 'widget',
      targetId,
      title: w.name,
      subtitle: w.category,
      description: w.description,
      longDescription: `${w.description}\n\nBuilt directly into YuzuCode with full workspace docking, connection ports (${ports.length}), and native performance.`,
      author: 'YuzuCode',
      icon: w.icon,
      category: w.category,
      tags: ['official', w.category.toLowerCase(), ...(ports.length > 0 ? ['connectable'] : [])],
      version: YUZU_ATELIER_VERSION,
      sdkVersion: YUZU_SDK_VERSION,
      yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
      createdAt: '2026-01-01',
      updatedAt: '2026-03-01',
      likeCount: 0,
      installCount: 0,
      usageCount: usage,
      averageRating: rev.averageRating,
      reviewCount: rev.reviewCount,
      featured: w.type === 'code-editor' || w.type === 'test-runner-suite' || w.type === 'stress-test',
      isOfficial: true,
      isInstalled: true,
      isEnabled: true,
      isActiveTheme: false,
      isFavorited: favWidgetSet.has(w.type) || favExtSet.has(targetId) || favExtSet.has(`widget:${targetId}`),
      hasUpdate: false,
      installedVersion: YUZU_ATELIER_VERSION,
      latestVersion: YUZU_ATELIER_VERSION,
      trustTier: 'official',
      compatibility: { compatible: true, reasons: [] },
      permissions: [],
      dependencies: {},
      capabilities: [
        `Workspace docking (${w.defaultColSpan}×${w.defaultRowSpan} grid)`,
        w.minColSpan && w.minRowSpan
          ? `Minimum panel ${w.minColSpan}×${w.minRowSpan}`
          : 'Resizable workspace panel',
        ports.length > 0 ? `${ports.length} connection ports` : 'Standalone tool',
      ],
      changelog: `Included natively in YuzuCode v${YUZU_ATELIER_VERSION}`,
      builtinWidget: w,
    });
  }

  // 2. Published Extensions (Widgets, Plugins, Themes, Visual/Custom Widgets)
  const seenExtensionIds = new Set<string>();
  for (const pub of publishedExtensions) {
    if (pub.status !== 'published') continue;
    seenExtensionIds.add(pub.extensionId);
    const local = installedById.get(pub.extensionId);
    const isCustomWidget = pub.kind === 'widget' && isCustomWidgetTaggedExtension(pub);
    const targetKind: MarketplaceItemKind =
      pub.kind === 'theme'
        ? 'theme'
        : isCustomWidget
        ? 'custom-widget'
        : pub.kind;
    const rev = getReviewStat(
      reviewSummaries,
      targetKind,
      pub.extensionId
    );
    const hasUpdate = Boolean(local && compareSemver(pub.version, local.installedVersion) > 0);
    const compat = checkHostCompatibility(pub.yuzuVersion, pub.sdkVersion);
    const uid = `ext:${pub.extensionId}`;
    const pubThemeDef =
      pub.kind === 'theme'
        ? buildThemeDefFromExtension({
            id: pub.extensionId,
            name: pub.displayName,
            author: pub.author,
            authorUid: pub.authorUid,
            description: pub.description || 'Community theme for YuzuCode.',
            origin: 'community',
            version: pub.version,
            updatedAt: pub.updatedAt,
            tags: pub.tags || [],
            likeCount: pub.likeCount || 0,
            themeDoc: pub.themeDoc,
            manifestTheme: pub.manifest.theme,
            files: pub.filesMap,
          })
        : undefined;

    items.push({
      uid,
      targetKind,
      targetId: pub.extensionId,
      title: pub.displayName,
      subtitle: pub.category,
      description: pub.description || 'Community extension for YuzuCode.',
      longDescription: pub.longDescription || pub.description || '',
      author: pub.author,
      authorUid: pub.authorUid,
      authorHandle: pub.authorHandle,
      authorPhotoUrl: pub.authorPhotoUrl,
      icon: pub.icon || (targetKind === 'plugin' ? 'Workflow' : targetKind === 'theme' ? 'Palette' : 'Boxes'),
      iconUrl: pub.iconUrl || pub.manifest.iconUrl,
      category: pub.category || 'Utilities',
      tags: pub.tags || [],
      version: pub.version,
      sdkVersion: pub.sdkVersion,
      yuzuVersion: pub.yuzuVersion,
      createdAt: pub.createdAt,
      updatedAt: pub.updatedAt,
      likeCount: pub.likeCount || 0,
      installCount: pub.installCount || 0,
      usageCount: usageCounts[pub.extensionId] || 0,
      averageRating: rev.averageRating,
      reviewCount: rev.reviewCount,
      featured: Boolean(pub.featured),
      isOfficial: false,
      isInstalled: Boolean(local),
      isEnabled: local ? local.enabled : false,
      isActiveTheme:
        pub.kind === 'theme' &&
        (settings.theme === pub.extensionId || settings.theme === `ext-theme-${pub.extensionId}`),
      isFavorited:
        favExtSet.has(pub.extensionId) ||
        favExtSet.has(uid) ||
        (pub.kind === 'theme' && favThemeSet.has(pub.extensionId)),
      hasUpdate,
      installedVersion: local?.installedVersion,
      latestVersion: pub.version,
      trustTier: getTrustTier({
        authorUid: pub.authorUid,
        adminUids,
        isValidated: true,
      }),
      compatibility: compat,
      permissions: pub.permissions || [],
      dependencies: pub.dependencies || {},
      capabilities: pubThemeDef
        ? [
            `${pubThemeDef.tone} UI & CodeMirror syntax palette`,
            'Instant live IDE preview',
            'JSON theme export & remix',
          ]
        : [
            ...(pub.permissions || []).slice(0, 4).map((p) => getPermissionDescriptor(p).label),
            pub.visualWidget ? 'Interactive sandbox widget' : `${pub.kind} runtime`,
          ],
      changelog: pub.changelog || '',
      tone: pubThemeDef?.tone,
      themeDef: pubThemeDef,
      publishedExtension: pub,
      installedExtension: local,
    });
  }

  // 2.5. Official Bundled Extension Packages (Widgets & Plugins)
  for (const off of OFFICIAL_EXTENSION_PACKAGES) {
    if (seenExtensionIds.has(off.extensionId)) continue;
    seenExtensionIds.add(off.extensionId);
    const local = installedById.get(off.extensionId);
    const targetKind: MarketplaceItemKind = off.kind;
    const rev = getReviewStat(reviewSummaries, targetKind, off.extensionId);
    const hasUpdate = Boolean(
      local && compareSemver(off.manifest.version, local.installedVersion) > 0
    );
    const compat = checkHostCompatibility(off.manifest.yuzuVersion, off.manifest.sdkVersion);
    const uid = `ext:${off.extensionId}`;

    items.push({
      uid,
      targetKind,
      targetId: off.extensionId,
      title: off.manifest.displayName,
      subtitle: `${off.manifest.category} · Official Extension`,
      description: off.manifest.description,
      longDescription: off.manifest.longDescription || off.manifest.description,
      author: off.manifest.author,
      icon: off.manifest.icon || (off.kind === 'plugin' ? 'Workflow' : 'Boxes'),
      iconUrl: off.manifest.iconUrl,
      category: off.manifest.category || 'Utilities',
      tags: off.manifest.tags || ['official'],
      version: off.manifest.version,
      sdkVersion: off.manifest.sdkVersion,
      yuzuVersion: off.manifest.yuzuVersion,
      createdAt: off.createdAt,
      updatedAt: off.updatedAt,
      likeCount: 0,
      installCount: 0,
      usageCount: usageCounts[off.extensionId] || 0,
      averageRating: rev.averageRating,
      reviewCount: rev.reviewCount,
      featured: Boolean(off.featured),
      isOfficial: true,
      isInstalled: Boolean(local),
      isEnabled: local ? local.enabled : false,
      isActiveTheme: false,
      isFavorited: favExtSet.has(off.extensionId) || favExtSet.has(uid),
      hasUpdate,
      installedVersion: local?.installedVersion,
      latestVersion: off.manifest.version,
      trustTier: 'official',
      compatibility: compat,
      permissions: off.manifest.permissions || [],
      dependencies: off.manifest.dependencies || {},
      capabilities: [
        ...(off.manifest.permissions || []).slice(0, 4).map((p) => getPermissionDescriptor(p).label),
        off.kind === 'widget' ? 'Interactive sandbox widget' : 'Workflow automation plugin',
      ],
      changelog: off.changelog,
      officialPackage: off,
      installedExtension: local,
    });
  }

  // 3. Locally Installed Extensions not in public store (ZIP imports / local dev)
  for (const local of installedExtensions) {
    if (seenExtensionIds.has(local.id)) continue;
    const isCustomWidget =
      local.kind === 'widget' &&
      isCustomWidgetTaggedExtension({
        tags: local.manifest.tags,
        category: local.manifest.category,
        visualWidget: local.visualWidget,
      });
    const targetKind: MarketplaceItemKind =
      local.kind === 'theme'
        ? 'theme'
        : isCustomWidget
        ? 'custom-widget'
        : local.kind;
    const rev = getReviewStat(reviewSummaries, targetKind, local.id);
    const compat = checkHostCompatibility(local.manifest.yuzuVersion, local.manifest.sdkVersion);
    const uid = `ext:${local.id}`;
    const localUpdatedAt = new Date(local.updatedAt).toISOString().slice(0, 10);
    const localThemeDef =
      local.kind === 'theme'
        ? buildThemeDefFromExtension({
            id: local.id,
            name: local.manifest.displayName || local.manifest.name,
            author: local.manifest.author || 'Local Creator',
            authorUid: local.authorUid || local.manifest.authorUid,
            description: local.manifest.description || 'Locally installed theme package.',
            origin: local.source === 'local-dev' ? 'custom' : 'community',
            version: local.installedVersion,
            updatedAt: localUpdatedAt,
            tags: local.manifest.tags || ['local'],
            themeDoc: local.themeDoc,
            manifestTheme: local.manifest.theme,
            files: local.files,
          })
        : undefined;

    items.push({
      uid,
      targetKind,
      targetId: local.id,
      title: local.manifest.displayName || local.manifest.name,
      subtitle: `${local.manifest.category || 'Local'} · ${local.source === 'zip-import' ? 'ZIP Package' : 'Local'}`,
      description: local.manifest.description || 'Locally installed extension package.',
      longDescription: local.files['README.md']?.content || local.manifest.longDescription || local.manifest.description || '',
      author: local.manifest.author || 'Local Creator',
      authorUid: local.authorUid || local.manifest.authorUid,
      authorHandle: local.authorHandle || local.manifest.authorHandle,
      icon: local.manifest.icon || (local.kind === 'theme' ? 'Palette' : 'PackageCheck'),
      iconUrl: local.manifest.iconUrl,
      category: local.manifest.category || 'Utilities',
      tags: local.manifest.tags || ['local'],
      version: local.installedVersion,
      sdkVersion: local.manifest.sdkVersion || YUZU_SDK_VERSION,
      yuzuVersion: local.manifest.yuzuVersion || `^${YUZU_ATELIER_VERSION}`,
      createdAt: new Date(local.installedAt).toISOString().slice(0, 10),
      updatedAt: localUpdatedAt,
      likeCount: 0,
      installCount: 1,
      usageCount: usageCounts[local.id] || 0,
      averageRating: rev.averageRating,
      reviewCount: rev.reviewCount,
      featured: false,
      isOfficial: false,
      isInstalled: true,
      isEnabled: local.enabled,
      isActiveTheme:
        local.kind === 'theme' &&
        (settings.theme === local.id || settings.theme === `ext-theme-${local.id}`),
      isFavorited:
        favExtSet.has(local.id) ||
        favExtSet.has(uid) ||
        (local.kind === 'theme' && favThemeSet.has(local.id)),
      hasUpdate: false,
      installedVersion: local.installedVersion,
      latestVersion: local.installedVersion,
      trustTier: getTrustTier({
        authorUid: local.authorUid || local.manifest.authorUid,
        adminUids,
        isValidated: true,
      }),
      compatibility: compat,
      permissions: local.manifest.permissions || [],
      dependencies: local.manifest.dependencies || {},
      capabilities: localThemeDef
        ? [
            `${localThemeDef.tone} UI & CodeMirror syntax palette`,
            'Instant live IDE preview',
            'JSON theme export & remix',
          ]
        : [
            local.source === 'zip-import' ? 'Imported .yuzu-ext.zip package' : 'Installed from Developer Hub',
            local.visualWidget ? 'Visual Widget Studio component' : `${local.kind} sandbox`,
          ],
      changelog: local.manifest.changelog || '',
      tone: localThemeDef?.tone,
      themeDef: localThemeDef,
      installedExtension: local,
    });
  }

  // 4. Unified Themes (Official + Built-in Community + Firestore Published + User Custom + Extension Themes)
  const allThemes = getAllAvailableThemes(settings, publishedThemes, extensionThemes);
  for (const theme of allThemes) {
    // Avoid duplicating extension themes already indexed via extension store
    if (seenExtensionIds.has(theme.id)) {
      continue;
    }
    if (theme.id.startsWith('ext-theme-') && seenExtensionIds.has(theme.id.slice('ext-theme-'.length))) {
      continue;
    }
    const rev = getReviewStat(reviewSummaries, 'theme', theme.id);
    const isOff = theme.origin === 'official';
    const isInstalled = isOff || installedThemeSet.has(theme.id) || settings.theme === theme.id;
    const uid = `theme:${theme.id}`;

    items.push({
      uid,
      targetKind: 'theme',
      targetId: theme.id,
      title: theme.name,
      subtitle: `${theme.tone.toUpperCase()} · ${isOff ? 'Official' : theme.origin === 'custom' ? 'My Theme' : 'Community'}`,
      description: theme.description || 'Custom YuzuCode color theme.',
      longDescription: `${theme.description}\n\nIncludes full 25-token UI, CodeMirror syntax, terminal, and accent surface styling calibrated for ${theme.tone} mode.`,
      author: theme.author || 'YuzuCode',
      authorUid: theme.authorUid,
      icon: 'Palette',
      category: theme.tone === 'dark' ? 'Dark' : theme.tone === 'light' ? 'Light' : 'Colorful',
      tags: Array.from(new Set([theme.tone, ...(theme.tags || [])])).slice(0, 8),
      version: theme.version || '1.0.0',
      sdkVersion: YUZU_SDK_VERSION,
      yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
      createdAt: theme.updatedAt || '2026-01-01',
      updatedAt: theme.updatedAt || '2026-02-01',
      likeCount: theme.likeCount || 0,
      installCount: 0,
      usageCount: settings.theme === theme.id ? 1 : 0,
      averageRating: rev.averageRating,
      reviewCount: rev.reviewCount,
      featured: OFFICIAL_THEMES.some((o) => o.id === theme.id),
      isOfficial: isOff,
      isInstalled,
      isEnabled: settings.theme === theme.id,
      isActiveTheme: settings.theme === theme.id,
      isFavorited: favThemeSet.has(theme.id) || favExtSet.has(uid),
      hasUpdate: false,
      installedVersion: isInstalled ? theme.version || '1.0.0' : undefined,
      latestVersion: theme.version || '1.0.0',
      trustTier: getTrustTier({
        isOfficial: isOff,
        authorUid: theme.authorUid,
        adminUids,
        isValidated: true,
      }),
      compatibility: { compatible: true, reasons: [] },
      permissions: [],
      dependencies: {},
      capabilities: [
        `${theme.tone} UI & CodeMirror syntax palette`,
        'Instant live IDE preview',
        'JSON theme export & remix',
      ],
      changelog: `Theme v${theme.version || '1.0.0'}`,
      tone: theme.tone,
      themeDef: theme,
    });
  }

  // 5. Custom Widget Definitions (User Quick Custom Widgets)
  for (const def of settings.customWidgetDefs || []) {
    const wrappedExtId = `widget.yuzu.cw-${def.id.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')}`;
    const localExt = installedById.get(wrappedExtId) || installedById.get(`custom-widget-${def.id}`);
    const rev = getReviewStat(reviewSummaries, 'custom-widget', def.id);
    const uid = `custom:${def.id}`;
    const checklistLines = (def.defaultContent || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    items.push({
      uid,
      targetKind: 'custom-widget',
      targetId: def.id,
      title: def.name,
      subtitle: `Quick Custom Widget · ${def.template}`,
      description: def.description || `Reusable ${def.template} custom widget template.`,
      longDescription: `${def.description || ''}\n\nTemplate type: ${def.template}. Can be added directly to any project workspace or registered into Extensions for sandboxed distribution.`,
      author: 'You (Workspace)',
      icon: def.icon || 'Blocks',
      category: 'Custom Widgets',
      tags: ['custom-widget', def.template, 'workspace'],
      version: localExt?.installedVersion || '1.0.0',
      sdkVersion: YUZU_SDK_VERSION,
      yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
      createdAt: '2026-03-01',
      updatedAt: '2026-03-01',
      likeCount: 0,
      installCount: 0,
      usageCount: usageCounts[def.id] || 0,
      averageRating: rev.averageRating,
      reviewCount: rev.reviewCount,
      featured: false,
      isOfficial: false,
      isInstalled: Boolean(localExt) || true,
      isEnabled: localExt ? localExt.enabled : true,
      isActiveTheme: false,
      isFavorited: favExtSet.has(def.id) || favExtSet.has(uid),
      hasUpdate: false,
      installedVersion: localExt?.installedVersion || '1.0.0',
      latestVersion: '1.0.0',
      trustTier: 'validated',
      compatibility: { compatible: true, reasons: [] },
      permissions: ['widget.register', 'storage.read', 'storage.write'],
      dependencies: {},
      capabilities: [
        `Template: ${def.template}`,
        def.template === 'checklist'
          ? `${checklistLines.length} checklist items`
          : `Default content (${(def.defaultContent || '').length} chars)`,
        localExt ? 'Registered as sandbox extension' : 'Quick workspace widget',
      ],
      changelog: 'Local custom widget definition',
      customWidgetDef: def,
      installedExtension: localExt,
    });
  }

  // 6. Developer Studio Draft Widget Projects not yet published or installed
  for (const proj of devProjects) {
    if (proj.kind !== 'widget') continue;
    const extId = proj.manifest.id;
    if (seenExtensionIds.has(extId) || installedById.has(extId)) continue;
    const rev = getReviewStat(reviewSummaries, 'custom-widget', extId);
    const uid = `dev:${proj.id}`;
    items.push({
      uid,
      targetKind: 'custom-widget',
      targetId: extId,
      title: proj.manifest.displayName || proj.manifest.name,
      subtitle: 'Widget Studio Draft',
      description: proj.manifest.description || 'Custom widget created in Widget Studio.',
      longDescription: proj.files['README.md']?.content || proj.manifest.longDescription || proj.manifest.description || '',
      author: proj.manifest.author || 'You (Studio)',
      icon: proj.manifest.icon || 'Wrench',
      iconUrl: proj.manifest.iconUrl,
      category: proj.manifest.category || 'Custom Widgets',
      tags: Array.from(new Set(['custom-widget', 'studio-draft', ...(proj.manifest.tags || [])])),
      version: proj.manifest.version,
      sdkVersion: proj.manifest.sdkVersion,
      yuzuVersion: proj.manifest.yuzuVersion,
      createdAt: new Date(proj.createdAt).toISOString().slice(0, 10),
      updatedAt: new Date(proj.updatedAt).toISOString().slice(0, 10),
      likeCount: 0,
      installCount: 0,
      usageCount: 0,
      averageRating: rev.averageRating,
      reviewCount: rev.reviewCount,
      featured: false,
      isOfficial: false,
      isInstalled: false,
      isEnabled: false,
      isActiveTheme: false,
      isFavorited: favExtSet.has(extId) || favExtSet.has(uid),
      hasUpdate: false,
      latestVersion: proj.manifest.version,
      trustTier: 'validated',
      compatibility: checkHostCompatibility(proj.manifest.yuzuVersion, proj.manifest.sdkVersion),
      permissions: proj.manifest.permissions || [],
      dependencies: proj.manifest.dependencies || {},
      capabilities: [
        'Created in Widget Studio',
        'Ready to install locally or publish to store',
      ],
      changelog: proj.manifest.changelog || 'Studio draft',
      devProject: proj,
    });
  }

  return items;
}

function diceBigrams(str: string): Set<string> {
  const s = str.toLowerCase().trim();
  const out = new Set<string>();
  for (let i = 0; i < s.length - 1; i += 1) {
    out.add(s.slice(i, i + 2));
  }
  return out;
}

function stringSimilarity(a: string, b: string): number {
  const s1 = diceBigrams(a);
  const s2 = diceBigrams(b);
  if (s1.size === 0 || s2.size === 0) return 0;
  let hits = 0;
  s1.forEach((bg) => {
    if (s2.has(bg)) hits += 1;
  });
  return (2 * hits) / (s1.size + s2.size);
}

export function getSearchSuggestions(
  query: string,
  catalog: MarketplaceItem[],
  history: string[]
): { matchingItems: MarketplaceItem[]; didYouMean: string[]; popularTags: string[]; history: string[] } {
  const q = query.trim().toLowerCase();
  const tagFreq = new Map<string, number>();
  for (const item of catalog) {
    for (const t of item.tags) {
      if (t.length >= 2) {
        tagFreq.set(t, (tagFreq.get(t) || 0) + 1);
      }
    }
  }
  const popularTags = Array.from(tagFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([tag]) => tag);

  if (!q) {
    return { matchingItems: [], didYouMean: [], popularTags, history };
  }

  const matchingItems = catalog
    .filter((item) => {
      const hay = `${item.title} ${item.description} ${item.author} ${item.authorHandle || ''} ${item.category} ${item.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 6);

  const didYouMean: string[] = [];
  if (matchingItems.length < 2 && q.length >= 3) {
    const candidates = new Set<string>();
    for (const item of catalog) {
      candidates.add(item.title);
      candidates.add(item.category);
      for (const t of item.tags) candidates.add(t);
    }
    const scored = Array.from(candidates)
      .map((term) => ({ term, score: stringSimilarity(q, term) }))
      .filter((x) => x.score >= 0.35 && x.term.toLowerCase() !== q)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((x) => x.term);
    didYouMean.push(...scored);
  }

  return { matchingItems, didYouMean, popularTags, history };
}

export function filterAndSortCatalog(
  catalog: MarketplaceItem[],
  filters: MarketplaceFilterState
): MarketplaceItem[] {
  const q = filters.query.trim().toLowerCase();
  const nowMs = Date.now();
  const cutoffMs =
    filters.updatedWithinDays > 0
      ? nowMs - filters.updatedWithinDays * 24 * 60 * 60 * 1000
      : 0;

  const filtered = catalog.filter((item) => {
    if (filters.kind !== 'all' && item.targetKind !== filters.kind) return false;
    if (filters.category !== 'All') {
      if (filters.category === 'Favorites') {
        if (!item.isFavorited) return false;
      } else if (filters.category === 'Official') {
        if (!item.isOfficial) return false;
      } else if (filters.category === 'Community') {
        if (item.isOfficial) return false;
      } else if (item.category.toLowerCase() !== filters.category.toLowerCase()) {
        return false;
      }
    }
    if (filters.tag !== 'All') {
      const hasTag = item.tags.some((t) => t.toLowerCase() === filters.tag.toLowerCase());
      if (!hasTag) return false;
    }
    if (filters.minRating > 0 && item.averageRating < filters.minRating) return false;
    if (cutoffMs > 0) {
      const ts = Date.parse(item.updatedAt);
      if (!Number.isNaN(ts) && ts < cutoffMs) return false;
    }
    if (filters.installStatus === 'installed' && !item.isInstalled) return false;
    if (filters.installStatus === 'not-installed' && item.isInstalled) return false;
    if (filters.installStatus === 'updatable' && !item.hasUpdate) return false;
    if (filters.compatibility === 'compatible' && !item.compatibility.compatible) return false;
    if (filters.tone !== 'all' && item.tone !== filters.tone) return false;

    if (q) {
      const hay = `${item.title} ${item.subtitle} ${item.description} ${item.author} ${item.authorHandle || ''} ${item.category} ${item.tags.join(' ')} ${item.targetId}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (filters.sortBy === 'name') {
      return a.title.localeCompare(b.title);
    }
    if (filters.sortBy === 'newest') {
      return b.createdAt.localeCompare(a.createdAt) || b.likeCount - a.likeCount;
    }
    if (filters.sortBy === 'updated') {
      return b.updatedAt.localeCompare(a.updatedAt) || b.likeCount - a.likeCount;
    }
    if (filters.sortBy === 'rating') {
      return b.averageRating - a.averageRating || b.reviewCount - a.reviewCount || b.likeCount - a.likeCount;
    }
    if (filters.sortBy === 'downloads') {
      const dlA = a.installCount + a.usageCount;
      const dlB = b.installCount + b.usageCount;
      return dlB - dlA || b.likeCount - a.likeCount;
    }
    if (filters.sortBy === 'popular') {
      const popA = a.installCount * 3 + a.likeCount * 2 + a.usageCount + a.reviewCount * 2;
      const popB = b.installCount * 3 + b.likeCount * 2 + b.usageCount + b.reviewCount * 2;
      return popB - popA || Number(b.isOfficial) - Number(a.isOfficial);
    }
    if (filters.sortBy === 'trending') {
      const ageDays = (iso: string) => {
        const ms = Date.parse(iso);
        if (Number.isNaN(ms)) return 90;
        return Math.max(1, (nowMs - ms) / (1000 * 60 * 60 * 24));
      };
      const trendA = (a.likeCount * 2 + a.installCount * 3 + a.reviewCount * 2 + 1) / Math.sqrt(ageDays(a.updatedAt));
      const trendB = (b.likeCount * 2 + b.installCount * 3 + b.reviewCount * 2 + 1) / Math.sqrt(ageDays(b.updatedAt));
      return trendB - trendA;
    }
    // recommended (default)
    if (q) {
      const exactA = a.title.toLowerCase().startsWith(q) ? 1 : 0;
      const exactB = b.title.toLowerCase().startsWith(q) ? 1 : 0;
      if (exactB !== exactA) return exactB - exactA;
    }
    const scoreA =
      (a.featured ? 40 : 0) +
      (a.isOfficial ? 18 : 0) +
      a.likeCount * 2 +
      a.installCount * 2 +
      a.averageRating * 5 +
      a.usageCount;
    const scoreB =
      (b.featured ? 40 : 0) +
      (b.isOfficial ? 18 : 0) +
      b.likeCount * 2 +
      b.installCount * 2 +
      b.averageRating * 5 +
      b.usageCount;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return sorted;
}

export function computePersonalizedRecommendations(
  catalog: MarketplaceItem[],
  recentlyViewedIds: string[] = []
): PersonalizedRecommendation[] {
  const favorites = catalog.filter((i) => i.isFavorited);
  const installed = catalog.filter((i) => i.isInstalled && !i.isOfficial);
  const recentSet = new Set(recentlyViewedIds);
  const recentItems = catalog.filter((i) => recentSet.has(i.uid) || recentSet.has(i.targetId));

  const preferredCategories = new Map<string, number>();
  const preferredTags = new Map<string, number>();

  for (const item of [...favorites, ...installed, ...recentItems]) {
    preferredCategories.set(item.category, (preferredCategories.get(item.category) || 0) + 3);
    for (const tag of item.tags) {
      preferredTags.set(tag.toLowerCase(), (preferredTags.get(tag.toLowerCase()) || 0) + 1);
    }
  }

  const activeTheme = catalog.find((i) => i.isActiveTheme);
  const candidates = catalog.filter(
    (item) => !item.isActiveTheme && !(item.targetKind !== 'widget' && item.isInstalled && !item.hasUpdate)
  );

  const scored: PersonalizedRecommendation[] = [];
  for (const item of candidates) {
    let score = 0;
    let reason = 'Recommended for YuzuCode workflows';

    const catBonus = preferredCategories.get(item.category) || 0;
    if (catBonus > 0) {
      score += catBonus * 6;
      reason = `Matches your interest in ${item.category}`;
    }

    let tagHits = 0;
    for (const tag of item.tags) {
      tagHits += preferredTags.get(tag.toLowerCase()) || 0;
    }
    if (tagHits > 0) {
      score += tagHits * 4;
      if (catBonus === 0) reason = 'Shares tags with items in your library';
    }

    if (activeTheme?.tone && item.targetKind === 'theme' && item.tone === activeTheme.tone) {
      score += 10;
      if (catBonus === 0) reason = `Matches your active ${activeTheme.tone} workspace theme`;
    }

    if (item.hasUpdate) {
      score += 25;
      reason = `Update available (${item.installedVersion} → ${item.latestVersion})`;
    } else if (item.featured) {
      score += 12;
      if (score === 12) reason = 'Featured by YuzuCode Marketplace';
    } else if (item.installCount > 0 || item.likeCount > 0) {
      score += Math.min(20, item.installCount * 2 + item.likeCount);
      if (catBonus === 0 && tagHits === 0) reason = 'Popular with the YuzuCode community';
    } else if (item.isOfficial) {
      score += 8;
      if (catBonus === 0) reason = 'Official YuzuCode workspace tool';
    }

    if (score > 0) {
      scored.push({ item, reason, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.item.updatedAt.localeCompare(a.item.updatedAt));
  return scored.slice(0, 8);
}

export function buildCuratedCollections(
  catalog: MarketplaceItem[],
  firestoreCollections: FirestoreMarketplaceCollection[] = []
): CuratedCollectionView[] {
  const byId = new Map<string, MarketplaceItem>();
  for (const item of catalog) {
    byId.set(item.uid, item);
    byId.set(item.targetId, item);
  }

  const out: CuratedCollectionView[] = [];
  for (const fc of firestoreCollections) {
    if (fc.status !== 'published') continue;
    const resolved = fc.itemRefs
      .map((ref) => byId.get(ref))
      .filter((x): x is MarketplaceItem => Boolean(x));
    if (resolved.length === 0) continue;
    out.push({
      id: fc.id,
      title: fc.title,
      tagline: fc.tagline || 'Curated Collection',
      description: fc.description,
      kind: fc.kind,
      isEditorialFirestore: true,
      items: resolved,
    });
  }

  const cpKit = catalog.filter((i) =>
    ['builtin:test-runner-suite', 'builtin:sample-parser', 'builtin:complexity-estimator', 'builtin:competitive-presets', 'builtin:snippets'].includes(
      i.targetId
    )
  );
  if (cpKit.length > 0) {
    out.push({
      id: 'curated-cp-kit',
      title: 'Competitive Programming Essentials',
      tagline: 'Speed & Accuracy',
      description: 'Official sample parsing, batch test runner, complexity estimator, and contest snippet panels.',
      kind: 'widget',
      isEditorialFirestore: false,
      items: cpKit,
    });
  }

  const communityAndPlugins = catalog.filter(
    (i) => i.targetKind === 'plugin' || (i.targetKind === 'widget' && !i.isOfficial) || i.targetKind === 'custom-widget'
  );
  if (communityAndPlugins.length > 0) {
    out.push({
      id: 'curated-community-extensions',
      title: 'Community Extensions & Custom Tools',
      tagline: 'Sandboxed SDK',
      description: 'Creator-built plugins, sandbox widgets, and reusable custom widgets validated for YuzuCode.',
      kind: 'mixed',
      isEditorialFirestore: false,
      items: communityAndPlugins.slice(0, 8),
    });
  }

  const minimalThemes = catalog.filter((i) => i.targetKind === 'theme').slice(0, 8);
  if (minimalThemes.length > 0) {
    out.push({
      id: 'curated-themes-atelier',
      title: 'Studio Theme Collection',
      tagline: 'Calibrated Contrast',
      description: 'Light, dark, and high-craft accent palettes crafted for long coding sessions.',
      kind: 'theme',
      isEditorialFirestore: false,
      items: minimalThemes,
    });
  }

  return out;
}

export function inspectExtensionPreflight(
  item: MarketplaceItem,
  installedExtensions: InstalledExtensionRecord[]
): PreflightReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const compat = checkHostCompatibility(item.yuzuVersion, item.sdkVersion);
  if (!compat.compatible) {
    errors.push(...compat.reasons);
  }

  const pub = item.publishedExtension;
  const off = item.officialPackage;
  const dev = item.devProject;
  const manifest: ExtensionManifest | undefined =
    pub?.manifest || off?.manifest || dev?.manifest || item.installedExtension?.manifest;
  const filesMap: Record<string, ExtensionFileEntry> = pub
    ? pub.filesMap
    : off
    ? off.files
    : dev
    ? dev.files
    : item.installedExtension
    ? item.installedExtension.files
    : {};

  let missingDependencies: Array<{ id: string; requiredRange: string }> = [];
  let incompatibleDependencies: Array<{
    id: string;
    requiredRange: string;
    installedVersion: string;
  }> = [];

  if (manifest) {
    const installedMap = new Map(
      installedExtensions
        .filter((e) => e.id !== manifest.id)
        .map((e) => [
          e.id,
          {
            version: e.installedVersion,
            enabled: e.enabled,
            dependencies: e.manifest.dependencies,
          },
        ])
    );

    if (Object.keys(filesMap).length > 0) {
      const val = validateExtensionProject(
        {
          manifest,
          files: filesMap,
          visualWidget: pub?.visualWidget || off?.visualWidget || dev?.visualWidget || item.installedExtension?.visualWidget,
          pluginWorkflow: pub?.pluginWorkflow || off?.pluginWorkflow || dev?.pluginWorkflow || item.installedExtension?.pluginWorkflow,
          themeDoc: pub?.themeDoc || off?.themeDoc || dev?.themeDoc || item.installedExtension?.themeDoc,
        },
        installedMap
      );
      for (const issue of val.issues) {
        if (issue.severity === 'critical' || issue.severity === 'error') {
          errors.push(issue.message);
        } else if (issue.severity === 'warning') {
          warnings.push(issue.message);
        }
      }
    }

    const depCheck = resolveExtensionDependencies(manifest, installedMap);
    missingDependencies = depCheck.missing;
    incompatibleDependencies = depCheck.incompatible;
    if (depCheck.cycles.length > 0) {
      errors.push(`Circular dependency: ${depCheck.cycles[0].join(' -> ')}`);
    }
  }

  const permissions = (item.permissions || []).map((id) => {
    const d = getPermissionDescriptor(id);
    return {
      id: d.id,
      label: d.label,
      description: d.description,
      risk: d.risk,
    };
  });

  if (permissions.some((p) => p.risk === 'high')) {
    warnings.push('Requests elevated permissions. Review carefully before granting access.');
  }

  return {
    compatible: compat.compatible,
    canInstall:
      errors.length === 0 &&
      missingDependencies.length === 0 &&
      incompatibleDependencies.length === 0,
    errors: Array.from(new Set(errors)),
    warnings: Array.from(new Set(warnings)),
    missingDependencies,
    incompatibleDependencies,
    permissions,
  };
}

export function buildCustomWidgetExtensionFromDef(def: CustomWidgetDefinition): {
  manifest: ExtensionManifest;
  files: Record<string, ExtensionFileEntry>;
  visualWidget: VisualBuilderDocument;
} {
  const safeSlug =
    def.id
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || `widget-${Date.now().toString(36)}`;
  const extId = `widget.yuzu.cw-${safeSlug}`.slice(0, 60);
  const now = Date.now();

  const nodes: VisualBuilderDocument['nodes'] = [
    {
      id: 'cw-header',
      type: 'text',
      label: 'Header',
      props: { text: def.name },
      style: { fontSize: '14px', fontWeight: '700' },
      events: {},
    },
    {
      id: 'cw-desc',
      type: 'text',
      label: 'Description',
      props: { text: def.description || `Custom ${def.template} widget` },
      style: { fontSize: '12px', color: 'var(--yuzu-text-muted)' },
      events: {},
    },
  ];

  if (def.template === 'checklist') {
    const items = (def.defaultContent || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 12)
      .map((line) => (/^\[[ xX]\]/.test(line) ? line : `[ ] ${line}`));
    nodes.push({
      id: 'cw-list',
      type: 'list',
      label: 'Checklist Items',
      props: {
        items: items.length > 0 ? items : ['[ ] Task 1', '[ ] Task 2'],
      },
      style: {},
      events: {},
    });
  } else if (def.template === 'snippet-pad') {
    nodes.push({
      id: 'cw-code',
      type: 'code-display',
      label: 'Snippet Pad',
      props: {
        codeLanguage: 'cpp',
        codeContent: def.defaultContent || '// Custom C++ snippet',
      },
      style: {},
      events: {},
    });
  } else {
    nodes.push({
      id: 'cw-body',
      type: 'textarea',
      label: 'Note Content',
      props: {
        stateKey: 'note',
        defaultValue: def.defaultContent || '',
        placeholder: 'Write notes here...',
      },
      style: {},
      events: { onChangeStateKey: 'note' },
    });
  }

  const visualWidget: VisualBuilderDocument = {
    version: 3,
    mode: 'hybrid',
    rootLayout: 'vstack',
    initialState: { note: def.defaultContent || '' },
    codeOnlyBody: `yuzu.onMount(function () {\n  yuzu.log('Mounted ${def.name.replace(/'/g, '')}');\n});`,
    nodes,
    variables: [],
    states: [],
    dataSources: [],
    behavior: { nodes: [], edges: [], groups: [], annotations: [] },
  };

  const manifest: ExtensionManifest = {
    id: extId,
    name: `cw-${safeSlug}`.slice(0, 48),
    displayName: def.name.slice(0, 48),
    kind: 'widget',
    version: '1.0.0',
    sdkVersion: YUZU_SDK_VERSION,
    yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
    description: (def.description || `Custom ${def.template} widget`).slice(0, 220),
    longDescription: `Converted from YuzuCode Custom Widget (${def.template}). Installable and previewable inside the sandboxed widget host.`,
    author: 'Workspace Creator',
    icon: def.icon || 'Blocks',
    category: 'Custom Widgets',
    tags: ['custom-widget', def.template],
    license: 'MIT',
    entry: 'widget.js',
    permissions: ['widget.register', 'storage.read', 'storage.write', 'theme.read'],
    dependencies: {},
    widget: {
      defaultColSpan: 6,
      defaultRowSpan: 5,
      minColSpan: 3,
      minRowSpan: 3,
      resizable: true,
      supportsTabs: true,
      ports: [],
    },
    changelog: 'Registered as installable Custom Widget extension v1.0.0',
  };

  const files: Record<string, ExtensionFileEntry> = {
    'manifest.json': {
      path: 'manifest.json',
      content: JSON.stringify(manifest, null, 2),
      language: 'json',
      updatedAt: now,
    },
    'widget.js': {
      path: 'widget.js',
      content: generateWidgetSourceFromVisual(visualWidget, manifest),
      language: 'javascript',
      updatedAt: now,
    },
    'visual-widget.json': {
      path: 'visual-widget.json',
      content: JSON.stringify(visualWidget, null, 2),
      language: 'json',
      updatedAt: now,
    },
    'styles.css': {
      path: 'styles.css',
      content: '/* Custom widget stylesheet */\n.yuzu-ext-root { font-family: inherit; }\n',
      language: 'css',
      updatedAt: now,
    },
    'README.md': {
      path: 'README.md',
      content: `# ${def.name}\n\n${def.description || `Reusable ${def.template} custom widget.`}\n`,
      language: 'markdown',
      updatedAt: now,
    },
  };

  return { manifest, files, visualWidget };
}

export function getRelatedMarketplaceItems(
  item: MarketplaceItem,
  catalog: MarketplaceItem[],
  limit = 4
): MarketplaceItem[] {
  const itemTags = new Set(item.tags.map((t) => t.toLowerCase()));
  return catalog
    .filter((other) => other.uid !== item.uid)
    .map((other) => {
      let score = 0;
      if (other.targetKind === item.targetKind) score += 3;
      if (other.category === item.category) score += 4;
      for (const t of other.tags) {
        if (itemTags.has(t.toLowerCase())) score += 2;
      }
      if (other.authorUid && item.authorUid && other.authorUid === item.authorUid) {
        score += 3;
      }
      return { other, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.other.likeCount - a.other.likeCount)
    .slice(0, limit)
    .map((x) => x.other);
}
