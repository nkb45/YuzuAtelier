import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Blocks,
  Boxes,
  Check,
  CheckCircle2,
  Code2,
  Download,
  Eye,
  FileArchive,
  FolderGit2,
  Globe,
  Heart,
  Layers,
  PackageCheck,
  Palette,
  Pencil,
  Play,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
  ThumbsUp,
  Trash2,
  Upload,
  Users,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { WIDGET_CATALOG, WidgetCatalogItem } from '../../data/catalog';
import {
  BUILTIN_COMMUNITY_THEMES,
  CUSTOM_THEME_PRESETS,
  deriveAccentTokens,
  getAllAvailableThemes,
  OFFICIAL_THEMES,
} from '../../data/themes';
import { useAuth } from '../../contexts/AuthContext';
import {
  installExtensionPackage,
  listDevProjects,
  listExtensionPermissions,
  listExtensionVersions,
  listInstalledExtensions,
  rollbackInstalledExtension,
  setExtensionEnabled,
  setExtensionPermissions,
  uninstallExtension,
} from '../../extensions/extensionDb';
import { getPermissionDescriptor } from '../../extensions/permissions';
import { compareSemver, resolveExtensionDependencies } from '../../extensions/semver';
import { createThemeStudioDocFromBase } from '../../extensions/templates';
import type {
  ExtensionDevProject,
  ExtensionPermissionId,
  ExtensionPermissionRecord,
  ExtensionVersionRecord,
  InstalledExtensionRecord,
} from '../../extensions/types';
import { buildExtensionZipPackage, importExtensionZipPackage } from '../../extensions/zipPackage';
import {
  fetchPublishedExtensionVersions,
  HydratedPublishedExtension,
  PublishedExtensionVersionSnapshot,
  setPublishedExtensionStatus,
  toggleLikePublishedExtension,
} from '../../services/extensionStoreService';
import { hasUserLikedPublishedTheme } from '../../services/themeStoreService';
import { GlobalSettings, ThemeColors, ThemeDefinition, WidgetTypeId } from '../../types';
import { isAdminHandle } from '../../utils/publicProfileUtils';
import { deriveCustomTheme, serializeThemeExportJson, validateThemeDefinition } from '../../utils/themeUtils';
import { AccountMenu, CloudSyncState } from '../AccountMenu';
import { IconResolver } from '../IconResolver';
import type { DeveloperHubSection } from '../devhub/DeveloperHubView';

export type MarketplaceTab =
  | 'discover'
  | 'widgets'
  | 'plugins'
  | 'themes'
  | 'installed'
  | 'updates'
  | 'mine';

export type ThemeCategoryFilter =
  | 'All'
  | 'Official'
  | 'Community'
  | 'Light'
  | 'Dark'
  | 'Colorful'
  | 'My Themes'
  | 'Favorites';

type ThemeSortMode = 'recommended' | 'name' | 'updated';

interface ExtensionMarketplaceViewProps {
  initialTab?: MarketplaceTab;
  initialFocusExtensionId?: string | null;
  settings: GlobalSettings;
  publishedExtensions: HydratedPublishedExtension[];
  installedExtensions: InstalledExtensionRecord[];
  publishedThemes: ThemeDefinition[];
  extensionThemes: ThemeDefinition[];
  isLoadingPublishedThemes: boolean;
  previewTheme: ThemeDefinition | null;
  returnLabel: string;
  hasActiveProject: boolean;
  cloudSyncState?: CloudSyncState;
  lastSyncedAt?: number | null;
  onSyncNow?: () => void;
  onBack: () => void;
  onOpenDeveloperHub: (section?: DeveloperHubSection, projectId?: string) => void;
  onAddBuiltinWidgetToWorkspace: (type: WidgetTypeId, customWidgetId?: string) => void;
  onAddExtensionWidgetToWorkspace: (ext: InstalledExtensionRecord) => void;
  onRunPluginNow: (ext: InstalledExtensionRecord) => Promise<void>;
  onStartPreviewTheme: (theme: ThemeDefinition) => void;
  onCancelPreviewTheme: () => void;
  onApplyTheme: (theme: ThemeDefinition) => void;
  onInstallTheme: (theme: ThemeDefinition) => void;
  onToggleFavoriteTheme: (themeId: string) => void;
  onSaveCustomTheme: (theme: ThemeDefinition, applyImmediately?: boolean) => void;
  onDeleteCustomTheme: (themeId: string) => void;
  onImportTheme: (theme: ThemeDefinition) => void;
  onDeleteCommunityTheme: (themeId: string) => void;
  onRefreshAll: () => void;
  onPublishTheme: (theme: ThemeDefinition, publisher: User) => Promise<ThemeDefinition | null>;
  onUnpublishTheme: (themeId: string) => Promise<void>;
  onToggleLikePublishedTheme: (themeId: string, uid: string) => Promise<boolean>;
  onOpenCreatorProfile?: (authorUid: string, fallbackName?: string, fallbackPhotoUrl?: string) => void;
  onOpenCreatorsDirectory?: () => void;
  onOpenMyProfile?: () => void;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
}

const MARKETPLACE_TABS: Array<{ id: MarketplaceTab; label: string }> = [
  { id: 'discover', label: 'Discover' },
  { id: 'widgets', label: 'Widgets' },
  { id: 'plugins', label: 'Plugins' },
  { id: 'themes', label: 'Themes' },
  { id: 'installed', label: 'Installed' },
  { id: 'updates', label: 'Updates' },
  { id: 'mine', label: 'My Extensions' },
];

const THEME_CATEGORIES: ThemeCategoryFilter[] = [
  'All',
  'Official',
  'Community',
  'Light',
  'Dark',
  'Colorful',
  'My Themes',
  'Favorites',
];

const DETAILED_COLOR_TOKENS: Array<{ key: keyof ThemeColors; label: string }> = [
  { key: 'background', label: 'Background' },
  { key: 'surface', label: 'Surface' },
  { key: 'border', label: 'Border' },
  { key: 'text', label: 'Text' },
  { key: 'accent', label: 'Accent' },
  { key: 'editorBg', label: 'Editor BG' },
  { key: 'terminalBg', label: 'Terminal BG' },
  { key: 'syntaxKeyword', label: 'Keyword' },
  { key: 'syntaxString', label: 'String' },
  { key: 'syntaxComment', label: 'Comment' },
  { key: 'syntaxFunction', label: 'Function' },
  { key: 'syntaxVariable', label: 'Variable' },
  { key: 'green', label: 'Green' },
  { key: 'red', label: 'Red' },
];

function MiniIdePreview({ colors, compact = false }: { colors: ThemeColors; compact?: boolean }) {
  return (
    <div
      className="w-full overflow-hidden border select-none"
      style={{
        backgroundColor: colors.background,
        borderColor: colors.border,
        height: compact ? 124 : 200,
        borderRadius: 'var(--yuzu-control-radius)',
      }}
    >
      <div
        className="px-2.5 flex items-center justify-between border-b"
        style={{
          height: compact ? 22 : 28,
          backgroundColor: colors.headerBg,
          borderColor: colors.border,
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: colors.accent }} />
          <span className="font-display font-bold truncate" style={{ color: colors.text, fontSize: compact ? 9 : 11 }}>
            YuzuCode · main.cpp
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span
            className="px-1.5 py-0.5 font-semibold rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: colors.green, color: '#FFFFFF', fontSize: compact ? 7 : 9 }}
          >
            Run
          </span>
        </div>
      </div>

      <div className="flex" style={{ height: compact ? 102 : 172 }}>
        <div
          className="border-r flex flex-col items-center py-2 gap-1.5 shrink-0"
          style={{ width: compact ? 18 : 24, backgroundColor: colors.sidebarBg, borderColor: colors.border }}
        >
          <span className="w-2.5 h-2.5" style={{ backgroundColor: colors.accent }} />
          <span className="w-2.5 h-2.5" style={{ backgroundColor: colors.borderStrong }} />
        </div>
        <div className="flex-1 min-w-0 flex flex-col">
          <div
            className="flex-1 p-2 font-mono leading-snug overflow-hidden"
            style={{ backgroundColor: colors.editorBg, color: colors.text, fontSize: compact ? 8.5 : 10.5 }}
          >
            <div>
              <span style={{ color: colors.syntaxComment }}>// YuzuCode C++20</span>
            </div>
            <div>
              <span style={{ color: colors.syntaxKeyword }}>int</span>{' '}
              <span style={{ color: colors.syntaxFunction }}>solve</span>() &#123;
            </div>
            <div className="pl-3">
              <span style={{ color: colors.syntaxKeyword }}>auto</span>{' '}
              <span style={{ color: colors.syntaxVariable }}>res</span> ={' '}
              <span style={{ color: colors.syntaxString }}>"AC"</span>;
            </div>
            <div className="pl-3">
              <span style={{ color: colors.syntaxKeyword }}>return</span>{' '}
              <span style={{ color: colors.accent }}>0</span>;
            </div>
            <div>&#125;</div>
          </div>
          <div
            className="border-t px-2 py-1 font-mono truncate"
            style={{
              backgroundColor: colors.terminalBg,
              borderColor: colors.border,
              color: colors.green,
              fontSize: compact ? 7.5 : 9.5,
            }}
          >
            $ g++ -std=c++20 main.cpp &amp;&amp; ./a.out · Exit 0
          </div>
        </div>
      </div>
    </div>
  );
}

function CodePreviewBlock({ colors }: { colors: ThemeColors }) {
  return (
    <pre
      className="p-3 border font-mono text-[11px] leading-relaxed overflow-x-auto"
      style={{
        backgroundColor: colors.editorBg,
        borderColor: colors.border,
        color: colors.text,
        borderRadius: 'var(--yuzu-control-radius)',
      }}
    >
      <code>
        <span style={{ color: colors.syntaxComment }}>// Fast Dijkstra template</span>
        {'\n'}
        <span style={{ color: colors.syntaxKeyword }}>#include</span>{' '}
        <span style={{ color: colors.syntaxString }}>&lt;bits/stdc++.h&gt;</span>
        {'\n'}
        <span style={{ color: colors.syntaxKeyword }}>using namespace</span> std;{'\n\n'}
        <span style={{ color: colors.syntaxKeyword }}>long long</span>{' '}
        <span style={{ color: colors.syntaxFunction }}>solve</span>(
        <span style={{ color: colors.syntaxKeyword }}>int</span>{' '}
        <span style={{ color: colors.syntaxVariable }}>n</span>) &#123;{'\n'}
        {'  '}
        <span style={{ color: colors.syntaxKeyword }}>long long</span>{' '}
        <span style={{ color: colors.syntaxVariable }}>ans</span> ={' '}
        <span style={{ color: colors.accent }}>0</span>;{'\n'}
        {'  '}
        <span style={{ color: colors.syntaxKeyword }}>return</span>{' '}
        <span style={{ color: colors.syntaxVariable }}>ans</span>;{'\n'}
        &#125;
      </code>
    </pre>
  );
}

function AuthorInline({
  author,
  authorUid,
  authorHandle,
  authorPhotoUrl,
  onOpenCreatorProfile,
}: {
  author: string;
  authorUid?: string;
  authorHandle?: string;
  authorPhotoUrl?: string;
  onOpenCreatorProfile?: (uid: string, fallbackName?: string, fallbackPhotoUrl?: string) => void;
}) {
  const admin = isAdminHandle(authorHandle);
  const content = (
    <span className="inline-flex items-center gap-1.5 min-w-0">
      {authorPhotoUrl && (
        <img
          src={authorPhotoUrl}
          alt={author}
          referrerPolicy="no-referrer"
          className="w-4 h-4 rounded-full object-cover shrink-0"
        />
      )}
      <span className="truncate">{author}</span>
      {admin && (
        <span
          className="px-1.5 py-0.5 text-[10px] font-semibold inline-flex items-center gap-0.5 shrink-0 border rounded-[var(--yuzu-control-radius)]"
          style={{
            backgroundColor: 'var(--yuzu-accent-soft)',
            borderColor: 'var(--yuzu-accent)',
            color: 'var(--yuzu-accent)',
          }}
        >
          <ShieldCheck className="w-2.5 h-2.5" aria-hidden="true" />
          Admin
        </span>
      )}
    </span>
  );

  if (authorUid && onOpenCreatorProfile) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenCreatorProfile(authorUid, author, authorPhotoUrl);
        }}
        className="inline-flex items-center gap-1 font-medium hover:underline cursor-pointer min-w-0"
        style={{ color: 'var(--yuzu-accent)' }}
      >
        {content}
      </button>
    );
  }
  return <span className="inline-flex items-center gap-1 min-w-0">{content}</span>;
}

export function ExtensionMarketplaceView({
  initialTab = 'discover',
  initialFocusExtensionId = null,
  settings,
  publishedExtensions,
  installedExtensions,
  publishedThemes,
  extensionThemes,
  isLoadingPublishedThemes,
  previewTheme,
  returnLabel,
  hasActiveProject,
  cloudSyncState,
  lastSyncedAt,
  onSyncNow,
  onBack,
  onOpenDeveloperHub,
  onAddBuiltinWidgetToWorkspace,
  onAddExtensionWidgetToWorkspace,
  onRunPluginNow,
  onStartPreviewTheme,
  onCancelPreviewTheme,
  onApplyTheme,
  onInstallTheme,
  onToggleFavoriteTheme,
  onSaveCustomTheme,
  onDeleteCustomTheme,
  onImportTheme,
  onDeleteCommunityTheme,
  onRefreshAll,
  onPublishTheme,
  onUnpublishTheme,
  onToggleLikePublishedTheme,
  onOpenCreatorProfile,
  onOpenCreatorsDirectory,
  onOpenMyProfile,
  onNotice,
}: ExtensionMarketplaceViewProps) {
  const { user, openAuthModal } = useAuth();
  const [activeTab, setActiveTab] = useState<MarketplaceTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedExtension, setSelectedExtension] = useState<HydratedPublishedExtension | null>(null);
  const [selectedInstalled, setSelectedInstalled] = useState<InstalledExtensionRecord | null>(null);
  const [detailTab, setDetailTab] = useState<'overview' | 'permissions' | 'dependencies' | 'versions'>('overview');
  const [remoteVersions, setRemoteVersions] = useState<PublishedExtensionVersionSnapshot[]>([]);
  const [localVersions, setLocalVersions] = useState<ExtensionVersionRecord[]>([]);
  const [devProjects, setDevProjects] = useState<ExtensionDevProject[]>([]);
  const [permRecords, setPermRecords] = useState<Record<string, ExtensionPermissionRecord>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [likedExtIds, setLikedExtIds] = useState<Record<string, boolean>>({});
  const [likeDeltas, setLikeDeltas] = useState<Record<string, number>>({});

  // Theme tab state
  const [themeCategory, setThemeCategory] = useState<ThemeCategoryFilter>('All');
  const [themeSort, setThemeSort] = useState<ThemeSortMode>('recommended');
  const [selectedThemeDetailId, setSelectedThemeDetailId] = useState<string | null>(null);
  const [likedThemeMap, setLikedThemeMap] = useState<Record<string, boolean>>({});
  const [isTogglingThemeLike, setIsTogglingThemeLike] = useState(false);
  const [isPublishingTheme, setIsPublishingTheme] = useState(false);
  const [confirmDeleteThemeId, setConfirmDeleteThemeId] = useState<string | null>(null);
  const [confirmUnpublishThemeId, setConfirmUnpublishThemeId] = useState<string | null>(null);

  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const themeJsonInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!initialFocusExtensionId) return;
    const pub = publishedExtensions.find(
      (e) => e.id === initialFocusExtensionId || e.extensionId === initialFocusExtensionId
    );
    if (pub) {
      setSelectedExtension(pub);
      setSelectedInstalled(null);
      return;
    }
    const inst = installedExtensions.find((e) => e.id === initialFocusExtensionId);
    if (inst) {
      setSelectedInstalled(inst);
      setSelectedExtension(null);
    }
  }, [initialFocusExtensionId, publishedExtensions, installedExtensions]);

  const reloadLocalMeta = async () => {
    const [perms, projects] = await Promise.all([listExtensionPermissions(), listDevProjects()]);
    const map: Record<string, ExtensionPermissionRecord> = {};
    for (const p of perms) map[p.extensionId] = p;
    setPermRecords(map);
    setDevProjects(projects);
  };

  useEffect(() => {
    void reloadLocalMeta();
    const onChanged = () => {
      void reloadLocalMeta();
    };
    window.addEventListener('yuzu-extensions-changed', onChanged);
    return () => window.removeEventListener('yuzu-extensions-changed', onChanged);
  }, []);

  const installedById = useMemo(() => {
    const map = new Map<string, InstalledExtensionRecord>();
    for (const inst of installedExtensions) map.set(inst.id, inst);
    return map;
  }, [installedExtensions]);

  const dependencyMap = useMemo(() => {
    const map = new Map<string, { version: string; enabled: boolean; dependencies?: Record<string, string> }>();
    for (const inst of installedExtensions) {
      map.set(inst.id, {
        version: inst.installedVersion,
        enabled: inst.enabled,
        dependencies: inst.manifest.dependencies,
      });
    }
    return map;
  }, [installedExtensions]);

  const availableUpdates = useMemo(() => {
    const items: Array<{
      installed: InstalledExtensionRecord;
      remote: HydratedPublishedExtension;
    }> = [];
    for (const inst of installedExtensions) {
      const match = publishedExtensions.find(
        (pub) =>
          (inst.sourcePublishedId && pub.id === inst.sourcePublishedId) ||
          pub.extensionId === inst.id
      );
      if (match && compareSemver(match.version, inst.installedVersion) > 0) {
        items.push({ installed: inst, remote: match });
      }
    }
    return items;
  }, [installedExtensions, publishedExtensions]);

  const allThemes = useMemo(() => {
    const mergedPublished = [...publishedThemes, ...extensionThemes];
    return getAllAvailableThemes(settings, mergedPublished);
  }, [settings, publishedThemes, extensionThemes]);

  const selectedThemeDetail = useMemo(
    () => (selectedThemeDetailId ? allThemes.find((t) => t.id === selectedThemeDetailId) || null : null),
    [selectedThemeDetailId, allThemes]
  );

  useEffect(() => {
    if (!selectedThemeDetail || !selectedThemeDetail.authorUid || !user) return;
    let cancelled = false;
    void hasUserLikedPublishedTheme(selectedThemeDetail.id, user.uid).then((liked) => {
      if (!cancelled) setLikedThemeMap((p) => ({ ...p, [selectedThemeDetail.id]: liked }));
    });
    return () => {
      cancelled = true;
    };
  }, [selectedThemeDetail, user]);

  useEffect(() => {
    const targetExtId = selectedExtension?.extensionId || selectedInstalled?.id;
    if (!targetExtId) {
      setRemoteVersions([]);
      setLocalVersions([]);
      return;
    }
    void listExtensionVersions(targetExtId).then(setLocalVersions).catch(() => setLocalVersions([]));
    if (selectedExtension?.id) {
      void fetchPublishedExtensionVersions(selectedExtension.id)
        .then(setRemoteVersions)
        .catch(() => setRemoteVersions([]));
    } else {
      setRemoteVersions([]);
    }
  }, [selectedExtension, selectedInstalled]);

  const handleInstallPublished = async (pub: HydratedPublishedExtension) => {
    setBusyId(pub.id);
    try {
      const installed = await installExtensionPackage({
        manifest: pub.manifest,
        files: pub.filesMap,
        visualWidget: pub.visualWidget,
        pluginWorkflow: pub.pluginWorkflow,
        themeDoc: pub.themeDoc,
        source: 'marketplace',
        sourcePublishedId: pub.id,
      });
      if (installed.kind === 'theme' && (installed.themeDoc || installed.manifest.theme)) {
        const resolvedTone = installed.themeDoc?.baseTone || installed.manifest.theme?.tone || 'dark';
        const resolvedColors = installed.themeDoc?.colors || installed.manifest.theme!.colors;
        onApplyTheme({
          id: installed.id,
          name: installed.manifest.displayName || installed.manifest.name,
          origin: 'community',
          tone: resolvedTone,
          author: installed.manifest.author,
          authorUid: installed.authorUid,
          version: installed.installedVersion,
          description: installed.manifest.description,
          updatedAt: new Date().toISOString().slice(0, 10),
          tags: installed.manifest.tags || ['extension'],
          colors: resolvedColors,
        });
      }
      onNotice('ok', `Installed ${pub.displayName} v${pub.version}.`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to install extension.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleEnable = async (ext: InstalledExtensionRecord) => {
    await setExtensionEnabled(ext.id, !ext.enabled);
    onNotice('ok', `${ext.manifest.displayName} ${!ext.enabled ? 'enabled' : 'disabled'}.`);
  };

  const handleTogglePermission = async (extId: string, perm: ExtensionPermissionId) => {
    const rec = permRecords[extId] || { extensionId: extId, granted: [], denied: [], updatedAt: Date.now() };
    const isGranted = rec.granted.includes(perm);
    const nextGranted = isGranted ? rec.granted.filter((p) => p !== perm) : [...rec.granted, perm];
    const nextDenied = isGranted ? [...rec.denied, perm] : rec.denied.filter((p) => p !== perm);
    await setExtensionPermissions(extId, nextGranted, nextDenied);
    onNotice('ok', `${isGranted ? 'Revoked' : 'Granted'} "${perm}" for ${extId}.`);
  };

  const handleRollback = async (extId: string, targetVersion: string) => {
    setBusyId(extId);
    try {
      await rollbackInstalledExtension(extId, targetVersion);
      onNotice('ok', `Rolled back ${extId} to v${targetVersion}.`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUninstall = async (ext: InstalledExtensionRecord) => {
    setBusyId(ext.id);
    try {
      await uninstallExtension(ext.id);
      if (selectedInstalled?.id === ext.id) setSelectedInstalled(null);
      onNotice('ok', `Uninstalled ${ext.manifest.displayName}.`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Uninstall failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportInstalledZip = (ext: InstalledExtensionRecord) => {
    const bytes = buildExtensionZipPackage({
      manifest: ext.manifest,
      files: ext.files,
      visualWidget: ext.visualWidget,
      pluginWorkflow: ext.pluginWorkflow,
      themeDoc: ext.themeDoc,
    });
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ext.manifest.name || ext.id}-${ext.installedVersion}.yuzu-ext.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportZipFile = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const pkg = await importExtensionZipPackage(new Uint8Array(buf));
      await installExtensionPackage({
        manifest: pkg.manifest,
        files: pkg.files,
        visualWidget: pkg.visualWidget,
        pluginWorkflow: pkg.pluginWorkflow,
        themeDoc: pkg.themeDoc,
        source: 'zip-import',
      });
      onNotice('ok', `Imported and installed ${pkg.manifest.displayName} v${pkg.manifest.version}.`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ZIP import failed.');
    }
  };

  const handleLikePublishedExtension = async (pub: HydratedPublishedExtension) => {
    if (!user) {
      openAuthModal('signin');
      return;
    }
    try {
      const res = await toggleLikePublishedExtension(pub.id, user.uid);
      setLikedExtIds((prev) => ({ ...prev, [pub.id]: res.liked }));
      setLikeDeltas((prev) => ({ ...prev, [pub.id]: (prev[pub.id] || 0) + res.delta }));
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Could not toggle like.');
    }
  };

  const handleForkToDevHub = async (pub: HydratedPublishedExtension) => {
    const sectionMap: Record<HydratedPublishedExtension['kind'], DeveloperHubSection> = {
      widget: 'widget-studio',
      plugin: 'plugin-studio',
      theme: 'theme-studio',
    };
    const { saveDevProject } = await import('../../extensions/extensionDb');
    const now = Date.now();
    const forkedId = `${pub.extensionId}_fork_${now.toString(36).slice(-4)}`;
    const proj: ExtensionDevProject = {
      id: forkedId,
      kind: pub.kind,
      manifest: {
        ...structuredClone(pub.manifest),
        id: forkedId,
        name: `${pub.manifest.name}-fork`,
        displayName: `${pub.displayName} (Fork)`,
        version: '1.0.0',
        author: user?.displayName || 'Local Developer',
      },
      files: structuredClone(pub.filesMap),
      visualWidget: pub.visualWidget ? structuredClone(pub.visualWidget) : undefined,
      pluginWorkflow: pub.pluginWorkflow ? structuredClone(pub.pluginWorkflow) : undefined,
      themeDoc: pub.themeDoc ? structuredClone(pub.themeDoc) : undefined,
      publishStatus: 'draft',
      createdAt: now,
      updatedAt: now,
    };
    await saveDevProject(proj);
    onOpenDeveloperHub(sectionMap[pub.kind], proj.id);
    onNotice('ok', `Forked "${pub.displayName}" into Developer Hub.`);
  };

  const handleOpenThemeInStudio = async (theme: ThemeDefinition) => {
    const { saveDevProject } = await import('../../extensions/extensionDb');
    const now = Date.now();
    const id = `theme_${now.toString(36)}`;
    const proj: ExtensionDevProject = {
      id,
      kind: 'theme',
      manifest: {
        id,
        kind: 'theme',
        name: theme.id,
        displayName: `${theme.name} Remix`,
        version: '1.0.0',
        description: theme.description,
        author: user?.displayName || 'Theme Creator',
        category: 'Themes',
        icon: 'Palette',
        tags: [theme.tone],
        entry: 'theme.json',
        permissions: [],
        dependencies: {},
        sdkVersion: '1.0.0',
        yuzuVersion: '^1.0.0',
        theme: { tone: theme.tone, colors: { ...theme.colors } },
      },
      files: {
        'theme.json': {
          path: 'theme.json',
          language: 'json',
          content: JSON.stringify({ name: `${theme.name} Remix`, tone: theme.tone, colors: theme.colors }, null, 2),
          updatedAt: now,
        },
        'README.md': {
          path: 'README.md',
          language: 'markdown',
          content: `# ${theme.name} Remix\n\nDerived from ${theme.name}.`,
          updatedAt: now,
        },
      },
      themeDoc: {
        ...createThemeStudioDocFromBase(theme.tone),
        colors: { ...theme.colors },
      },
      publishStatus: 'draft',
      createdAt: now,
      updatedAt: now,
    };
    await saveDevProject(proj);
    onOpenDeveloperHub('theme-studio', proj.id);
  };

  const handleImportThemeJson = async (file: File) => {
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      const validation = validateThemeDefinition(parsed);
      if (!validation.valid) {
        onNotice('err', validation.error);
        return;
      }
      onImportTheme(validation.theme);
      onNotice('ok', `Imported theme "${validation.theme.name}".`);
    } catch {
      onNotice('err', 'Failed to parse JSON theme file.');
    }
  };

  const handleExportThemeJson = (theme: ThemeDefinition) => {
    const json = serializeThemeExportJson(theme);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${theme.id}.yuzutheme.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredPublished = useMemo(() => {
    return publishedExtensions.filter((ext) => {
      if (ext.status !== 'published' && ext.authorUid !== user?.uid) return false;
      if (!normalizedSearch) return true;
      return (
        ext.displayName.toLowerCase().includes(normalizedSearch) ||
        ext.description.toLowerCase().includes(normalizedSearch) ||
        ext.author.toLowerCase().includes(normalizedSearch) ||
        ext.tags.some((t) => t.toLowerCase().includes(normalizedSearch))
      );
    });
  }, [publishedExtensions, normalizedSearch, user?.uid]);

  const filteredWidgetsCatalog = useMemo(() => {
    if (!normalizedSearch) return WIDGET_CATALOG;
    return WIDGET_CATALOG.filter(
      (w) =>
        w.name.toLowerCase().includes(normalizedSearch) ||
        w.description.toLowerCase().includes(normalizedSearch) ||
        w.category.toLowerCase().includes(normalizedSearch)
    );
  }, [normalizedSearch]);

  const filteredThemes = useMemo(() => {
    const list = allThemes.filter((t) => {
      if (themeCategory === 'Official' && t.origin !== 'official') return false;
      if (themeCategory === 'Community' && t.origin !== 'community') return false;
      if (themeCategory === 'Light' && t.tone !== 'light') return false;
      if (themeCategory === 'Dark' && t.tone !== 'dark') return false;
      if (themeCategory === 'Colorful' && t.tone !== 'colorful') return false;
      if (themeCategory === 'My Themes' && t.origin !== 'custom' && t.authorUid !== user?.uid) return false;
      if (themeCategory === 'Favorites' && !settings.favoriteThemeIds.includes(t.id)) return false;

      if (!normalizedSearch) return true;
      return (
        t.name.toLowerCase().includes(normalizedSearch) ||
        t.description.toLowerCase().includes(normalizedSearch) ||
        t.author.toLowerCase().includes(normalizedSearch)
      );
    });

    if (themeSort === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (themeSort === 'updated') {
      return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    return [...list].sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0));
  }, [allThemes, themeCategory, themeSort, normalizedSearch, settings.favoriteThemeIds, user?.uid]);

  const installedWidgetExtensions = installedExtensions.filter((e) => e.kind === 'widget');
  const publishedWidgetExtensions = filteredPublished.filter((e) => e.kind === 'widget');
  const publishedPluginExtensions = filteredPublished.filter((e) => e.kind === 'plugin');
  const installedPluginExtensions = installedExtensions.filter((e) => e.kind === 'plugin');
  const myPublishedExtensions = publishedExtensions.filter((e) => user && e.authorUid === user.uid);

  const activeExtensionDetail = selectedExtension;
  const activeInstalledDetail =
    selectedInstalled || (selectedExtension ? installedById.get(selectedExtension.extensionId) || null : null);

  const renderPublishedExtensionCard = (pub: HydratedPublishedExtension) => {
    const installed = installedById.get(pub.extensionId);
    const hasUpdate = installed && compareSemver(pub.version, installed.installedVersion) > 0;
    const likeCount = pub.likeCount + (likeDeltas[pub.id] || 0);

    return (
      <article
        key={pub.id}
        onClick={() => {
          setSelectedExtension(pub);
          setSelectedInstalled(null);
          setDetailTab('overview');
        }}
        className="yuzu-card border p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-[var(--yuzu-accent)] transition-colors"
        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-9 h-9 border flex items-center justify-center shrink-0 rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-accent)' }}
              >
                <IconResolver name={pub.icon || 'Boxes'} className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="font-display font-semibold text-sm truncate">{pub.displayName}</div>
                <div className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                  <span className="capitalize">{pub.kind}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">v{pub.version}</span>
                </div>
              </div>
            </div>
            <span
              className="px-1.5 py-0.5 text-[10px] font-semibold border shrink-0 rounded-[var(--yuzu-control-radius)] tabular-nums"
              style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
            >
              {pub.permissions.length} perms
            </span>
          </div>

          <p className="text-xs line-clamp-2" style={{ color: 'var(--yuzu-text-muted)' }}>
            {pub.description}
          </p>
        </div>

        <div className="pt-2 border-t flex items-center justify-between gap-2 text-[11px]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
          <AuthorInline
            author={pub.author}
            authorUid={pub.authorUid}
            authorHandle={pub.authorHandle}
            authorPhotoUrl={pub.authorPhotoUrl}
            onOpenCreatorProfile={onOpenCreatorProfile}
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
              <ThumbsUp className="w-3 h-3" aria-hidden="true" />
              {likeCount}
            </span>
            {installed ? (
              hasUpdate ? (
                <button
                  type="button"
                  disabled={busyId === pub.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleInstallPublished(pub);
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                >
                  Update
                </button>
              ) : (
                <span
                  className="px-2 py-1 text-[11px] font-medium inline-flex items-center gap-1 rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-active-tint)', color: 'var(--yuzu-text-muted)' }}
                >
                  <Check className="w-3 h-3" aria-hidden="true" />
                  Installed
                </span>
              )
            ) : (
              <button
                type="button"
                disabled={busyId === pub.id}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleInstallPublished(pub);
                }}
                className="px-2.5 py-1 text-[11px] font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
              >
                {busyId === pub.id ? 'Installing...' : 'Install'}
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div
      className="h-dvh w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--yuzu-bg)', color: 'var(--yuzu-text)' }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportZipFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={themeJsonInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportThemeJson(f);
          e.target.value = '';
        }}
      />

      {/* Top Navigation Header */}
      <header
        className="h-12 border-b px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (activeExtensionDetail || selectedInstalled) {
                setSelectedExtension(null);
                setSelectedInstalled(null);
              } else if (selectedThemeDetailId) {
                setSelectedThemeDetailId(null);
              } else {
                onBack();
              }
            }}
            className="px-2.5 py-1.5 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {activeExtensionDetail || selectedInstalled || selectedThemeDetailId ? 'Back to List' : returnLabel}
            </span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <Store className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <h1 className="font-display font-bold text-sm truncate">YuzuAtelier Marketplace</h1>
          </div>
        </div>

        <div className="flex-1 max-w-md hidden md:flex items-center relative mx-2">
          <Search
            className="w-3.5 h-3.5 absolute left-2.5 pointer-events-none"
            style={{ color: 'var(--yuzu-text-subtle)' }}
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search widgets, plugins, themes, authors..."
            className="w-full pl-8 pr-3 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => zipInputRef.current?.click()}
            className="hidden sm:flex px-2.5 py-1.5 border text-xs font-medium items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import ZIP</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenDeveloperHub('overview')}
            className="px-2.5 py-1.5 border text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: 'var(--yuzu-accent-soft)',
              borderColor: 'var(--yuzu-accent)',
              color: 'var(--yuzu-accent)',
            }}
          >
            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Developer Hub</span>
            <span className="sm:hidden">Dev Hub</span>
          </button>

          <button
            type="button"
            onClick={onRefreshAll}
            title="Refresh Marketplace"
            className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] shrink-0 rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPublishedThemes ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>

          <AccountMenu
            compact
            cloudSyncState={cloudSyncState}
            lastSyncedAt={lastSyncedAt}
            onSyncNow={onSyncNow}
            onOpenProfile={onOpenMyProfile}
            onOpenCreators={onOpenCreatorsDirectory}
            onNotice={onNotice}
          />
        </div>
      </header>

      {/* Live Theme Preview Banner */}
      {previewTheme && (
        <div
          className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-accent-soft)',
            borderColor: 'var(--yuzu-accent)',
          }}
        >
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span>
              Live Preview active: <strong>{previewTheme.name}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancelPreviewTheme}
              className="px-2.5 py-1 border font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
            >
              Cancel Preview
            </button>
            <button
              type="button"
              onClick={() => onApplyTheme(previewTheme)}
              className="px-3 py-1 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
            >
              Apply Theme Permanently
            </button>
          </div>
        </div>
      )}

      {/* Primary Section Tabs */}
      {!activeExtensionDetail && !selectedInstalled && !selectedThemeDetail && (
        <nav
          className="border-b px-3 sm:px-5 flex items-center justify-between gap-2 overflow-x-auto shrink-0"
          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          aria-label="Marketplace Sections"
        >
          <div className="flex items-center gap-1">
            {MARKETPLACE_TABS.map((t) => {
              const active = activeTab === t.id;
              const badgeCount =
                t.id === 'updates' && availableUpdates.length > 0
                  ? availableUpdates.length
                  : t.id === 'installed'
                  ? installedExtensions.length
                  : null;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className="px-3 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
                  style={{
                    borderColor: active ? 'var(--yuzu-accent)' : 'transparent',
                    color: active ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                  }}
                >
                  <span>{t.label}</span>
                  {badgeCount !== null && (
                    <span
                      className="px-1.5 py-0.2 text-[10px] font-mono tabular-nums border rounded-[var(--yuzu-control-radius)]"
                      style={{
                        borderColor: t.id === 'updates' ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                        color: t.id === 'updates' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                      }}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="md:hidden py-1.5 w-44 shrink-0">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              className="w-full px-2.5 py-1 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            />
          </div>
        </nav>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* ============================================================== */}
          {/* EXTENSION DETAIL SUBVIEW                                       */}
          {/* ============================================================== */}
          {(activeExtensionDetail || activeInstalledDetail) && (
            <section className="space-y-5">
              {(() => {
                const pub = activeExtensionDetail;
                const inst = activeInstalledDetail;
                const displayName = pub?.displayName || inst?.manifest.displayName || 'Extension';
                const kind = pub?.kind || inst?.kind || 'widget';
                const version = pub?.version || inst?.installedVersion || '1.0.0';
                const description = pub?.description || inst?.manifest.description || '';
                const author = pub?.author || inst?.manifest.author || 'Developer';
                const authorUid = pub?.authorUid || inst?.authorUid;
                const authorHandle = pub?.authorHandle || inst?.authorHandle;
                const authorPhotoUrl = pub?.authorPhotoUrl;
                const iconName = pub?.icon || inst?.manifest.icon || 'Boxes';
                const permissions = pub?.permissions || inst?.manifest.permissions || [];
                const dependencies = pub?.dependencies || inst?.manifest.dependencies || {};
                const longDesc =
                  pub?.longDescription ||
                  inst?.files['README.md']?.content ||
                  inst?.manifest.longDescription ||
                  description;
                const hasUpdate = pub && inst && compareSemver(pub.version, inst.installedVersion) > 0;
                const depResolution = resolveExtensionDependencies(
                  pub?.manifest || inst!.manifest,
                  dependencyMap
                );
                const permRec = inst ? permRecords[inst.id] : undefined;

                return (
                  <>
                    <div
                      className="yuzu-card border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <span
                          className="w-14 h-14 border flex items-center justify-center shrink-0 rounded-[var(--yuzu-card-radius)]"
                          style={{
                            backgroundColor: 'var(--yuzu-accent-soft)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-accent)',
                          }}
                        >
                          <IconResolver name={iconName} className="w-7 h-7" />
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-display font-bold text-xl">{displayName}</h2>
                            <span
                              className="px-2 py-0.5 text-[11px] font-semibold capitalize border rounded-[var(--yuzu-control-radius)]"
                              style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-accent)' }}
                            >
                              {kind}
                            </span>
                            <span className="text-xs font-mono tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                              v{version}
                            </span>
                          </div>
                          <p className="text-xs max-w-2xl" style={{ color: 'var(--yuzu-text-muted)' }}>
                            {description}
                          </p>
                          <div className="text-xs flex flex-wrap items-center gap-2 pt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                            <span>By</span>
                            <AuthorInline
                              author={author}
                              authorUid={authorUid}
                              authorHandle={authorHandle}
                              authorPhotoUrl={authorPhotoUrl}
                              onOpenCreatorProfile={onOpenCreatorProfile}
                            />
                            {inst && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">Installed v{inst.installedVersion}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {pub && (
                          <button
                            type="button"
                            onClick={() => void handleLikePublishedExtension(pub)}
                            className="px-3 py-2 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                            style={{
                              backgroundColor: likedExtIds[pub.id] ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-bg)',
                              borderColor: likedExtIds[pub.id] ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                              color: likedExtIds[pub.id] ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                            }}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="tabular-nums">
                              {pub.likeCount + (likeDeltas[pub.id] || 0)}
                            </span>
                          </button>
                        )}

                        {pub && (
                          <button
                            type="button"
                            onClick={() => void handleForkToDevHub(pub)}
                            className="px-3 py-2 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Fork in Dev Hub</span>
                          </button>
                        )}

                        {inst ? (
                          <>
                            {hasUpdate && pub && (
                              <button
                                type="button"
                                disabled={busyId === pub.id}
                                onClick={() => void handleInstallPublished(pub)}
                                className="px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                              >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Update to v{pub.version}</span>
                              </button>
                            )}

                            {inst.kind === 'widget' && inst.enabled && hasActiveProject && (
                              <button
                                type="button"
                                onClick={() => {
                                  onAddExtensionWidgetToWorkspace(inst);
                                  onBack();
                                }}
                                className="px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Add to Workspace</span>
                              </button>
                            )}

                            {inst.kind === 'plugin' && inst.enabled && (
                              <button
                                type="button"
                                onClick={() => void onRunPluginNow(inst)}
                                className="px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                              >
                                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Run Plugin</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleToggleEnable(inst)}
                              className="px-3 py-2 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            >
                              <Power className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{inst.enabled ? 'Disable' : 'Enable'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleExportInstalledZip(inst)}
                              className="px-3 py-2 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            >
                              <FileArchive className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>ZIP</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleUninstall(inst)}
                              className="px-3 py-2 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-red-soft)] rounded-[var(--yuzu-control-radius)]"
                              style={{ borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }}
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Uninstall</span>
                            </button>
                          </>
                        ) : pub ? (
                          <button
                            type="button"
                            disabled={busyId === pub.id || !depResolution.ok}
                            onClick={() => void handleInstallPublished(pub)}
                            className="px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{busyId === pub.id ? 'Installing...' : 'Install Extension'}</span>
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {/* Detail Sub-tabs */}
                    <div className="flex border-b gap-2 text-xs font-semibold" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                      {(
                        [
                          ['overview', 'Overview & README'],
                          ['permissions', `Permissions (${permissions.length})`],
                          ['dependencies', `Dependencies (${Object.keys(dependencies).length})`],
                          ['versions', `Versions & Changelog (${Math.max(remoteVersions.length, localVersions.length)})`],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setDetailTab(id)}
                          className="px-3 py-2 border-b-2 cursor-pointer"
                          style={{
                            borderColor: detailTab === id ? 'var(--yuzu-accent)' : 'transparent',
                            color: detailTab === id ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {detailTab === 'overview' && (
                      <div
                        className="yuzu-card border p-5 space-y-4 text-xs"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <pre className="whitespace-pre-wrap font-sans leading-relaxed" style={{ color: 'var(--yuzu-text)' }}>
                          {longDesc}
                        </pre>
                        {(pub?.themeDoc || inst?.themeDoc) && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                            <MiniIdePreview colors={(pub?.themeDoc || inst!.themeDoc)!.colors} />
                            <CodePreviewBlock colors={(pub?.themeDoc || inst!.themeDoc)!.colors} />
                          </div>
                        )}
                      </div>
                    )}

                    {detailTab === 'permissions' && (
                      <div
                        className="yuzu-card border p-5 space-y-3 text-xs"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        {permissions.length === 0 ? (
                          <div className="flex items-center gap-2" style={{ color: 'var(--yuzu-text-muted)' }}>
                            <ShieldCheck className="w-4 h-4" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
                            <span>This extension requires zero elevated IDE permissions.</span>
                          </div>
                        ) : (
                          permissions.map((perm) => {
                            const desc = getPermissionDescriptor(perm);
                            const granted = permRec ? permRec.granted.includes(perm) : true;
                            return (
                              <div
                                key={perm}
                                className="p-3 border flex items-center justify-between gap-3 rounded-[var(--yuzu-control-radius)]"
                                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                              >
                                <div className="space-y-0.5">
                                  <div className="font-semibold flex items-center gap-2">
                                    <span>{desc.label}</span>
                                    <span className="font-mono text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                                      {perm}
                                    </span>
                                    <span
                                      className="text-[10px] uppercase font-semibold"
                                      style={{
                                        color:
                                          desc.risk === 'high'
                                            ? 'var(--yuzu-red)'
                                            : desc.risk === 'medium'
                                            ? 'var(--yuzu-warning)'
                                            : 'var(--yuzu-green)',
                                      }}
                                    >
                                      {desc.risk} risk
                                    </span>
                                  </div>
                                  <p style={{ color: 'var(--yuzu-text-muted)' }}>{desc.description}</p>
                                </div>
                                {inst && (
                                  <button
                                    type="button"
                                    onClick={() => void handleTogglePermission(inst.id, perm)}
                                    className="px-3 py-1.5 border font-semibold cursor-pointer shrink-0 rounded-[var(--yuzu-control-radius)]"
                                    style={{
                                      backgroundColor: granted ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                                      borderColor: granted ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                                      color: granted ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                                    }}
                                  >
                                    {granted ? 'Granted' : 'Revoked'}
                                  </button>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}

                    {detailTab === 'dependencies' && (
                      <div
                        className="yuzu-card border p-5 space-y-3 text-xs"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        {!depResolution.ok && (
                          <div
                            className="p-3 border flex items-start gap-2 rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-red-soft)', borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }}
                          >
                            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                            <div>
                              <div className="font-semibold">Dependency requirements are not satisfied</div>
                              {depResolution.missing.map((m) => (
                                <div key={m.id}>Missing: {m.id} ({m.requiredRange})</div>
                              ))}
                              {depResolution.incompatible.map((inc) => (
                                <div key={inc.id}>
                                  Incompatible {inc.id}: requires {inc.requiredRange}, installed {inc.installedVersion}
                                </div>
                              ))}
                              {depResolution.cycles.map((c, idx) => (
                                <div key={idx}>Circular dependency: {c.join(' -> ')}</div>
                              ))}
                            </div>
                          </div>
                        )}
                        {Object.keys(dependencies).length === 0 ? (
                          <div style={{ color: 'var(--yuzu-text-muted)' }}>No external extension dependencies declared.</div>
                        ) : (
                          Object.entries(dependencies).map(([depId, range]) => (
                            <div
                              key={depId}
                              className="p-3 border flex items-center justify-between rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            >
                              <span className="font-mono font-semibold">{depId}</span>
                              <span className="font-mono tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {range}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {detailTab === 'versions' && (
                      <div
                        className="yuzu-card border p-5 space-y-3 text-xs"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        {localVersions.length > 0 && inst && (
                          <div className="space-y-2">
                            <div className="font-semibold">Local Installed Snapshots (Rollback)</div>
                            {localVersions.map((ver) => (
                              <div
                                key={ver.id}
                                className="p-3 border flex items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
                                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                              >
                                <div>
                                  <div className="font-mono font-semibold tabular-nums">v{ver.version}</div>
                                  <div style={{ color: 'var(--yuzu-text-muted)' }}>{ver.changelog}</div>
                                </div>
                                {inst.installedVersion === ver.version ? (
                                  <span className="text-[11px] font-semibold" style={{ color: 'var(--yuzu-accent)' }}>
                                    Active
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => void handleRollback(inst.id, ver.version)}
                                    className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                                    style={{ borderColor: 'var(--yuzu-hairline)' }}
                                  >
                                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                    Rollback
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {remoteVersions.length > 0 && (
                          <div className="space-y-2 pt-2">
                            <div className="font-semibold">Published Marketplace Releases</div>
                            {remoteVersions.map((rv) => (
                              <div
                                key={rv.id}
                                className="p-3 border flex items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
                                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                              >
                                <div>
                                  <div className="font-mono font-semibold tabular-nums">v{rv.version}</div>
                                  <div style={{ color: 'var(--yuzu-text-muted)' }}>{rv.changelog}</div>
                                </div>
                                <span className="tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  {rv.createdAt}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {localVersions.length === 0 && remoteVersions.length === 0 && (
                          <div style={{ color: 'var(--yuzu-text-muted)' }}>
                            {pub?.changelog || inst?.manifest.changelog || 'Initial v1.0.0 release.'}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </section>
          )}

          {/* ============================================================== */}
          {/* THEME DETAIL SUBVIEW                                           */}
          {/* ============================================================== */}
          {!activeExtensionDetail && !selectedInstalled && selectedThemeDetail && (
            <section className="space-y-5">
              <div
                className="yuzu-card border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                    <span className="font-semibold capitalize" style={{ color: 'var(--yuzu-accent)' }}>
                      {selectedThemeDetail.origin} Theme
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{selectedThemeDetail.tone}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">v{selectedThemeDetail.version}</span>
                  </div>
                  <h2 className="font-display font-bold text-xl">{selectedThemeDetail.name}</h2>
                  <p className="text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                    {selectedThemeDetail.description}
                  </p>
                  <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                    <span>By</span>
                    <AuthorInline
                      author={selectedThemeDetail.author}
                      authorUid={selectedThemeDetail.authorUid}
                      authorPhotoUrl={selectedThemeDetail.authorPhotoUrl}
                      onOpenCreatorProfile={onOpenCreatorProfile}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {selectedThemeDetail.authorUid && (
                    <button
                      type="button"
                      disabled={isTogglingThemeLike}
                      onClick={async () => {
                        if (!user) {
                          openAuthModal('signin');
                          return;
                        }
                        setIsTogglingThemeLike(true);
                        try {
                          const liked = await onToggleLikePublishedTheme(selectedThemeDetail.id, user.uid);
                          setLikedThemeMap((p) => ({ ...p, [selectedThemeDetail.id]: liked }));
                        } finally {
                          setIsTogglingThemeLike(false);
                        }
                      }}
                      className="px-3 py-2 border text-xs font-medium flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{
                        backgroundColor: likedThemeMap[selectedThemeDetail.id] ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-bg)',
                        borderColor: likedThemeMap[selectedThemeDetail.id] ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                      }}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="tabular-nums">Like ({selectedThemeDetail.likeCount ?? 0})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleFavoriteTheme(selectedThemeDetail.id)}
                    className="px-3 py-2 border text-xs font-medium flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <Heart
                      className="w-3.5 h-3.5"
                      style={{
                        color: settings.favoriteThemeIds.includes(selectedThemeDetail.id)
                          ? 'var(--yuzu-red)'
                          : 'var(--yuzu-text-muted)',
                      }}
                      fill={settings.favoriteThemeIds.includes(selectedThemeDetail.id) ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                    <span>{settings.favoriteThemeIds.includes(selectedThemeDetail.id) ? 'Favorited' : 'Favorite'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      previewTheme?.id === selectedThemeDetail.id
                        ? onCancelPreviewTheme()
                        : onStartPreviewTheme(selectedThemeDetail)
                    }
                    className="px-3 py-2 border text-xs font-medium flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{previewTheme?.id === selectedThemeDetail.id ? 'Stop Preview' : 'Live Preview'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onApplyTheme(selectedThemeDetail)}
                    className="px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{settings.theme === selectedThemeDetail.id ? 'Active Theme' : 'Apply Theme'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="yuzu-card border p-4 space-y-2" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="text-xs font-semibold">Full IDE Preview</div>
                  <MiniIdePreview colors={selectedThemeDetail.colors} />
                </div>
                <div className="yuzu-card border p-4 space-y-2" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="text-xs font-semibold">C++20 Syntax Preview</div>
                  <CodePreviewBlock colors={selectedThemeDetail.colors} />
                </div>
              </div>

              <div className="yuzu-card border p-4 space-y-3" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                <div className="text-xs font-semibold">Color Palette Tokens</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5 text-[11px]">
                  {DETAILED_COLOR_TOKENS.map(({ key, label }) => {
                    const hex = selectedThemeDetail.colors[key];
                    return (
                      <div
                        key={key}
                        className="border p-2 space-y-1 rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <div className="h-5 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: hex, borderColor: 'var(--yuzu-hairline)' }} />
                        <div className="font-semibold truncate">{label}</div>
                        <div className="font-mono text-[10px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {hex}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div
                className="yuzu-card border p-4 flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleOpenThemeInStudio(selectedThemeDetail)}
                    className="px-3 py-1.5 border font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open in Theme Studio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const copy = deriveCustomTheme(selectedThemeDetail, `${selectedThemeDetail.name} (Copy)`);
                      onSaveCustomTheme(copy, false);
                      onNotice('ok', `Cloned "${selectedThemeDetail.name}" into My Themes.`);
                    }}
                    className="px-3 py-1.5 border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Save Copy to My Themes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportThemeJson(selectedThemeDetail)}
                    className="px-3 py-1.5 border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export JSON</span>
                  </button>

                  {selectedThemeDetail.origin === 'custom' && (
                    <button
                      type="button"
                      disabled={isPublishingTheme}
                      onClick={async () => {
                        if (!user) {
                          openAuthModal('signin');
                          return;
                        }
                        setIsPublishingTheme(true);
                        try {
                          await onPublishTheme(selectedThemeDetail, user);
                        } finally {
                          setIsPublishingTheme(false);
                        }
                      }}
                      className="px-3 py-1.5 font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                    >
                      <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isPublishingTheme ? 'Publishing...' : 'Publish to Store'}</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {selectedThemeDetail.authorUid && user && selectedThemeDetail.authorUid === user.uid && (
                    confirmUnpublishThemeId === selectedThemeDetail.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await onUnpublishTheme(selectedThemeDetail.id);
                          setConfirmUnpublishThemeId(null);
                          setSelectedThemeDetailId(null);
                        }}
                        className="px-3 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-red)', color: '#FFFFFF' }}
                      >
                        Confirm Unpublish
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmUnpublishThemeId(selectedThemeDetail.id)}
                        className="px-3 py-1.5 border font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{ borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }}
                      >
                        Unpublish
                      </button>
                    )
                  )}
                  {(selectedThemeDetail.origin === 'custom' ||
                    (selectedThemeDetail.origin === 'community' &&
                      !selectedThemeDetail.authorUid &&
                      !BUILTIN_COMMUNITY_THEMES.some((b) => b.id === selectedThemeDetail.id))) && (
                    confirmDeleteThemeId === selectedThemeDetail.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedThemeDetail.origin === 'custom') onDeleteCustomTheme(selectedThemeDetail.id);
                          else onDeleteCommunityTheme(selectedThemeDetail.id);
                          setConfirmDeleteThemeId(null);
                          setSelectedThemeDetailId(null);
                        }}
                        className="px-3 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-red)', color: '#FFFFFF' }}
                      >
                        Confirm Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteThemeId(selectedThemeDetail.id)}
                        className="px-3 py-1.5 border font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{ borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }}
                      >
                        Delete
                      </button>
                    )
                  )}
                </div>
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* BROWSE TABS                                                    */}
          {/* ============================================================== */}
          {!activeExtensionDetail && !selectedInstalled && !selectedThemeDetail && (
            <>
              {/* 1. DISCOVER */}
              {activeTab === 'discover' && (
                <div className="space-y-6">
                  <section
                    className="yuzu-card border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <div className="space-y-1.5 max-w-2xl">
                      <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--yuzu-accent)' }}>
                        YuzuAtelier Ecosystem 1.0
                      </div>
                      <h2 className="font-display font-bold text-xl">
                        Customize your C++ IDE with sandboxed Widgets, Plugins, and Themes
                      </h2>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
                        Browse official workspace modules and community extensions, preview themes live across the full editor, or build and publish your own extensions directly inside Developer Hub.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenDeveloperHub('widget-studio')}
                        className="px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                      >
                        <Boxes className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Build a Widget</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDeveloperHub('plugin-studio')}
                        className="px-3.5 py-2 border text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <Workflow className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Create Plugin</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('themes')}
                        className="px-3.5 py-2 border text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Explore Themes</span>
                      </button>
                    </div>
                  </section>

                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold text-sm">Community Extensions ({filteredPublished.length})</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('widgets')}
                        className="text-xs font-medium cursor-pointer hover:underline"
                        style={{ color: 'var(--yuzu-accent)' }}
                      >
                        Browse All Widgets & Plugins
                      </button>
                    </div>
                    {filteredPublished.length === 0 ? (
                      <div
                        className="yuzu-card border p-6 text-center text-xs space-y-2"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                      >
                        <p>No published community extensions match your current filter yet.</p>
                        <button
                          type="button"
                          onClick={() => onOpenDeveloperHub('overview')}
                          className="px-3 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                        >
                          Publish the First Extension in Developer Hub
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredPublished.slice(0, 9).map(renderPublishedExtensionCard)}
                      </div>
                    )}
                  </section>

                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold text-sm">Popular Themes</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('themes')}
                        className="text-xs font-medium cursor-pointer hover:underline"
                        style={{ color: 'var(--yuzu-accent)' }}
                      >
                        View All {allThemes.length} Themes
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {allThemes.slice(0, 3).map((theme) => (
                        <article
                          key={theme.id}
                          onClick={() => {
                            setActiveTab('themes');
                            setSelectedThemeDetailId(theme.id);
                          }}
                          className="yuzu-card border p-3.5 space-y-3 cursor-pointer hover:border-[var(--yuzu-accent)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <MiniIdePreview colors={theme.colors} compact />
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-display font-semibold text-sm truncate">{theme.name}</div>
                              <div className="text-[11px] capitalize" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {theme.origin} · {theme.tone}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onApplyTheme(theme);
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold cursor-pointer shrink-0 rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                            >
                              {settings.theme === theme.id ? 'Applied' : 'Apply'}
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {/* 2. WIDGETS */}
              {activeTab === 'widgets' && (
                <div className="space-y-6">
                  {installedWidgetExtensions.length > 0 && (
                    <section className="space-y-3">
                      <h3 className="font-display font-bold text-sm">
                        Installed Widget Extensions ({installedWidgetExtensions.length})
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {installedWidgetExtensions.map((ext) => (
                          <article
                            key={ext.id}
                            onClick={() => setSelectedInstalled(ext)}
                            className="yuzu-card border p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-[var(--yuzu-accent)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="font-display font-semibold text-sm truncate">{ext.manifest.displayName}</div>
                                <span className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  v{ext.installedVersion}
                                </span>
                              </div>
                              <p className="text-xs line-clamp-2" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {ext.manifest.description}
                              </p>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2 border-t text-xs" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                              <span style={{ color: ext.enabled ? 'var(--yuzu-green)' : 'var(--yuzu-text-muted)' }}>
                                {ext.enabled ? 'Enabled' : 'Disabled'}
                              </span>
                              {hasActiveProject && ext.enabled && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onAddExtensionWidgetToWorkspace(ext);
                                    onBack();
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                                >
                                  Add to Workspace
                                </button>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}

                  <section className="space-y-3">
                    <h3 className="font-display font-bold text-sm">
                      Community Widget Extensions ({publishedWidgetExtensions.length})
                    </h3>
                    {publishedWidgetExtensions.length === 0 ? (
                      <div
                        className="yuzu-card border p-5 text-xs"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                      >
                        No community widget extensions found. Open Widget Studio in Developer Hub to create and publish one.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {publishedWidgetExtensions.map(renderPublishedExtensionCard)}
                      </div>
                    )}
                  </section>

                  <section className="space-y-3">
                    <h3 className="font-display font-bold text-sm">
                      Official IDE Built-in Widgets ({filteredWidgetsCatalog.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {filteredWidgetsCatalog.map((item: WidgetCatalogItem) => (
                        <article
                          key={item.type}
                          className="yuzu-card border p-3.5 flex flex-col justify-between gap-2.5"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <div className="flex items-start gap-2.5">
                            <span
                              className="w-8 h-8 border flex items-center justify-center shrink-0 rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-accent)' }}
                            >
                              <IconResolver name={item.icon} className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="font-semibold text-xs truncate">{item.name}</div>
                              <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {item.category}
                              </div>
                            </div>
                          </div>
                          <p className="text-[11px] line-clamp-2" style={{ color: 'var(--yuzu-text-muted)' }}>
                            {item.description}
                          </p>
                          <div className="flex items-center justify-between pt-2 border-t text-[11px]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                            <span style={{ color: 'var(--yuzu-text-subtle)' }}>Official</span>
                            {hasActiveProject && (
                              <button
                                type="button"
                                onClick={() => {
                                  onAddBuiltinWidgetToWorkspace(item.type);
                                  onBack();
                                }}
                                className="px-2.5 py-1 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                              >
                                Add to Workspace
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {/* 3. PLUGINS */}
              {activeTab === 'plugins' && (
                <div className="space-y-6">
                  {installedPluginExtensions.length > 0 && (
                    <section className="space-y-3">
                      <h3 className="font-display font-bold text-sm">
                        Installed Plugins ({installedPluginExtensions.length})
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {installedPluginExtensions.map((ext) => (
                          <article
                            key={ext.id}
                            onClick={() => setSelectedInstalled(ext)}
                            className="yuzu-card border p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-[var(--yuzu-accent)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="font-display font-semibold text-sm truncate">{ext.manifest.displayName}</div>
                                <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  v{ext.installedVersion}
                                </span>
                              </div>
                              <p className="text-xs line-clamp-2" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {ext.manifest.description}
                              </p>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2 border-t text-xs" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleToggleEnable(ext);
                                }}
                                className="px-2 py-1 border text-[11px] cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                style={{ borderColor: 'var(--yuzu-hairline)' }}
                              >
                                {ext.enabled ? 'Enabled' : 'Disabled'}
                              </button>
                              {ext.enabled && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void onRunPluginNow(ext);
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                                >
                                  <Play className="w-3 h-3" aria-hidden="true" />
                                  Run
                                </button>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}

                  <section className="space-y-3">
                    <h3 className="font-display font-bold text-sm">
                      Community Plugins ({publishedPluginExtensions.length})
                    </h3>
                    {publishedPluginExtensions.length === 0 ? (
                      <div
                        className="yuzu-card border p-6 text-xs flex flex-col items-start gap-3"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                      >
                        <p>No published plugins yet. Build automated IDE workflows or Command Palette extensions in Plugin Studio.</p>
                        <button
                          type="button"
                          onClick={() => onOpenDeveloperHub('plugin-studio')}
                          className="px-3 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                        >
                          Open Plugin Studio
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {publishedPluginExtensions.map(renderPublishedExtensionCard)}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* 4. THEMES (Full Theme Store Integration) */}
              {activeTab === 'themes' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {THEME_CATEGORIES.map((cat) => {
                        const active = themeCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setThemeCategory(cat)}
                            className="px-2.5 py-1 border text-xs font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
                            style={{
                              backgroundColor: active ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                              borderColor: active ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                              color: active ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                            }}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={themeSort}
                        onChange={(e) => setThemeSort(e.target.value as ThemeSortMode)}
                        aria-label="Sort themes"
                        className="px-2.5 py-1.5 border text-xs outline-none cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <option value="recommended">Recommended</option>
                        <option value="name">Name (A-Z)</option>
                        <option value="updated">Recently Updated</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => themeJsonInputRef.current?.click()}
                        className="px-2.5 py-1.5 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Import JSON</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenDeveloperHub('theme-studio')}
                        className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                      >
                        <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open Theme Studio</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredThemes.map((theme) => {
                      const isActive = settings.theme === theme.id;
                      const isFav = settings.favoriteThemeIds.includes(theme.id);
                      const isPreviewing = previewTheme?.id === theme.id;
                      return (
                        <article
                          key={theme.id}
                          onClick={() => setSelectedThemeDetailId(theme.id)}
                          className="group yuzu-card border p-3.5 flex flex-col gap-3 cursor-pointer hover:border-[var(--yuzu-accent)] transition-colors"
                          style={{
                            backgroundColor: 'var(--yuzu-surface)',
                            borderColor: isActive ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                          }}
                        >
                          <MiniIdePreview colors={theme.colors} compact />
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-display font-semibold text-sm truncate">{theme.name}</div>
                              <span className="text-[10px] capitalize shrink-0" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {theme.origin} · {theme.tone}
                              </span>
                            </div>
                            <p className="text-[11px] line-clamp-2" style={{ color: 'var(--yuzu-text-muted)' }}>
                              {theme.description}
                            </p>
                          </div>

                          <div
                            className="pt-2 border-t flex items-center justify-between gap-2 text-xs"
                            style={{ borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <AuthorInline
                              author={theme.author}
                              authorUid={theme.authorUid}
                              authorPhotoUrl={theme.authorPhotoUrl}
                              onOpenCreatorProfile={onOpenCreatorProfile}
                            />
                            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                                onClick={() => onToggleFavoriteTheme(theme.id)}
                                className="p-1.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                style={{ color: isFav ? 'var(--yuzu-red)' : 'var(--yuzu-text-subtle)' }}
                              >
                                <Heart className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  isPreviewing ? onCancelPreviewTheme() : onStartPreviewTheme(theme)
                                }
                                className="px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  backgroundColor: isPreviewing ? 'var(--yuzu-accent-soft)' : 'transparent',
                                  color: isPreviewing ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                                }}
                              >
                                {isPreviewing ? 'Stop' : 'Preview'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onApplyTheme(theme)}
                                disabled={isActive && !previewTheme}
                                className="px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50 rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  backgroundColor: isActive ? 'var(--yuzu-active-tint)' : 'var(--yuzu-accent)',
                                  color: isActive ? 'var(--yuzu-text-muted)' : 'var(--yuzu-accent-text)',
                                }}
                              >
                                {isActive ? 'Applied' : 'Apply'}
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 5. INSTALLED */}
              {activeTab === 'installed' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm">
                      Installed Extensions ({installedExtensions.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => zipInputRef.current?.click()}
                      className="px-3 py-1.5 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Install Local .zip Package</span>
                    </button>
                  </div>

                  {installedExtensions.length === 0 ? (
                    <div
                      className="yuzu-card border p-8 text-center text-xs space-y-2"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                    >
                      <p>No custom extensions are installed yet.</p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('discover')}
                        className="px-3 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                      >
                        Browse Marketplace
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {installedExtensions.map((ext) => {
                        const permRec = permRecords[ext.id];
                        return (
                          <div
                            key={ext.id}
                            className="yuzu-card border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <div
                              className="min-w-0 flex-1 cursor-pointer space-y-1"
                              onClick={() => setSelectedInstalled(ext)}
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display font-semibold text-sm">{ext.manifest.displayName}</span>
                                <span className="text-[11px] capitalize" style={{ color: 'var(--yuzu-accent)' }}>
                                  {ext.kind}
                                </span>
                                <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  v{ext.installedVersion}
                                </span>
                                <span className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                                  · {ext.source}
                                </span>
                              </div>
                              <p className="text-xs truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {ext.manifest.description}
                              </p>
                              {ext.manifest.permissions.length > 0 && (
                                <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  Permissions: {permRec?.granted.length ?? ext.manifest.permissions.length} / {ext.manifest.permissions.length} granted
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                              {ext.kind === 'widget' && ext.enabled && hasActiveProject && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onAddExtensionWidgetToWorkspace(ext);
                                    onBack();
                                  }}
                                  className="px-2.5 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                                >
                                  Add Widget
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedInstalled(ext)}
                                className="px-2.5 py-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                                style={{ borderColor: 'var(--yuzu-hairline)' }}
                              >
                                Permissions & Versions
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleEnable(ext)}
                                className="px-2.5 py-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  borderColor: ext.enabled ? 'var(--yuzu-green)' : 'var(--yuzu-hairline)',
                                  color: ext.enabled ? 'var(--yuzu-green)' : 'var(--yuzu-text-muted)',
                                }}
                              >
                                {ext.enabled ? 'Enabled' : 'Disabled'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleUninstall(ext)}
                                className="px-2.5 py-1.5 border cursor-pointer hover:bg-[var(--yuzu-red-soft)] rounded-[var(--yuzu-control-radius)]"
                                style={{ borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }}
                              >
                                Uninstall
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 6. UPDATES */}
              {activeTab === 'updates' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-sm">
                      Available Extension Updates ({availableUpdates.length})
                    </h3>
                    {availableUpdates.length > 1 && (
                      <button
                        type="button"
                        onClick={async () => {
                          for (const item of availableUpdates) {
                            await handleInstallPublished(item.remote);
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                      >
                        Update All ({availableUpdates.length})
                      </button>
                    )}
                  </div>

                  {availableUpdates.length === 0 ? (
                    <div
                      className="yuzu-card border p-8 text-center text-xs space-y-2"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                    >
                      <CheckCircle2 className="w-6 h-6 mx-auto" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
                      <div>All installed extensions are up to date.</div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {availableUpdates.map(({ installed, remote }) => (
                        <div
                          key={installed.id}
                          className="yuzu-card border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <div className="space-y-1">
                            <div className="font-display font-semibold text-sm">{remote.displayName}</div>
                            <div className="font-mono tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                              v{installed.installedVersion} -&gt; v{remote.version}
                            </div>
                            <div style={{ color: 'var(--yuzu-text-muted)' }}>
                              {remote.changelog || 'Updated marketplace release'}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busyId === remote.id}
                            onClick={() => void handleInstallPublished(remote)}
                            className="px-3.5 py-2 font-semibold cursor-pointer shrink-0 rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                          >
                            {busyId === remote.id ? 'Updating...' : 'Update Now'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 7. MY EXTENSIONS */}
              {activeTab === 'mine' && (
                <div className="space-y-6">
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold text-sm">
                        Local Developer Hub Projects ({devProjects.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => onOpenDeveloperHub('my-extensions')}
                        className="px-3 py-1.5 text-xs font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                      >
                        Open Developer Hub
                      </button>
                    </div>
                    {devProjects.length === 0 ? (
                      <div
                        className="yuzu-card border p-6 text-xs"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                      >
                        No local extension drafts yet. Create a Widget, Plugin, or Theme in Developer Hub.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {devProjects.map((proj) => (
                          <article
                            key={proj.id}
                            className="yuzu-card border p-4 flex flex-col justify-between gap-3 text-xs"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-display font-semibold text-sm truncate">
                                  {proj.manifest.displayName}
                                </span>
                                <span className="capitalize font-mono text-[11px]" style={{ color: 'var(--yuzu-accent)' }}>
                                  {proj.kind}
                                </span>
                              </div>
                              <p className="line-clamp-2" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {proj.manifest.description}
                              </p>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                              <span className="font-mono tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                                v{proj.manifest.version} · {proj.publishStatus}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const sec: DeveloperHubSection =
                                    proj.kind === 'widget'
                                      ? 'widget-studio'
                                      : proj.kind === 'plugin'
                                      ? 'plugin-studio'
                                      : 'theme-studio';
                                  onOpenDeveloperHub(sec, proj.id);
                                }}
                                className="px-2.5 py-1 border font-semibold cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                                style={{ borderColor: 'var(--yuzu-hairline)' }}
                              >
                                Edit in Studio
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="space-y-3">
                    <h3 className="font-display font-bold text-sm">
                      My Published Marketplace Extensions ({myPublishedExtensions.length})
                    </h3>
                    {myPublishedExtensions.length === 0 ? (
                      <div
                        className="yuzu-card border p-6 text-xs"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                      >
                        {user
                          ? 'You have not published any extensions to the public Marketplace yet.'
                          : 'Sign in to view and manage your published Marketplace extensions.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {myPublishedExtensions.map(renderPublishedExtensionCard)}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
