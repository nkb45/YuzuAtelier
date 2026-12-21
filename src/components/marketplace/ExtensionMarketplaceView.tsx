import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  ArrowLeft,
  Blocks,
  Compass,
  Eye,
  FileArchive,
  Library,
  Palette,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { deriveAccentTokens, OFFICIAL_THEMES } from '../../data/themes';
import { useAuth } from '../../contexts/AuthContext';
import {
  deleteDevProject,
  installExtensionPackage,
  listDevProjects,
  listExtensionPermissions,
  listExtensionVersions,
  rollbackInstalledExtension,
  saveDevProject,
  setExtensionEnabled,
  setExtensionPermissions,
  uninstallExtension,
} from '../../extensions/extensionDb';
import { createThemeStudioDocFromBase } from '../../extensions/templates';
import type {
  ExtensionDevProject,
  ExtensionPermissionId,
  ExtensionPermissionRecord,
  ExtensionVersionRecord,
  InstalledExtensionRecord,
} from '../../extensions/types';
import { validateExtensionProject } from '../../extensions/validator';
import { buildExtensionZipPackage, importExtensionZipPackage } from '../../extensions/zipPackage';
import {
  deletePublishedExtension,
  fetchPublishedExtensionVersions,
  formatPublishedExtensionError,
  HydratedPublishedExtension,
  publishExtensionProjectToStore,
  PublishedExtensionVersionSnapshot,
  recordPublishedExtensionInstall,
  setPublishedExtensionFeaturedAdmin,
  toggleLikePublishedExtension,
} from '../../services/extensionStoreService';
import {
  checkIsMarketplaceAdmin,
  computeReviewSummaryMap,
  ensurePublicAdminBadge,
  fetchAllVisibleReviews,
  fetchPublishedCollections,
  fetchVerifiedAdminUids,
  FirestoreMarketplaceCollection,
  MarketplaceReportTargetKind,
  MarketplaceReviewDoc,
} from '../../services/marketplaceService';
import { fetchPublicProfileByUid } from '../../services/publicProfileService';
import {
  CustomWidgetDefinition,
  GlobalSettings,
  ThemeDefinition,
  WidgetTypeId,
} from '../../types';
import { AccountMenu, CloudSyncState } from '../AccountMenu';
import type { DeveloperHubSection } from '../devhub/DeveloperHubView';
import { EditPublishedExtensionModal } from './EditPublishedExtensionModal';
import { MarketplaceBrowseView } from './MarketplaceBrowseView';
import { MarketplaceDetailView } from './MarketplaceDetailView';
import { MarketplaceDiscoverView } from './MarketplaceDiscoverView';
import { MarketplaceLibraryView } from './MarketplaceLibraryView';
import {
  MarketplaceCompareModal,
  MarketplaceCompareTray,
  MarketplaceInstallModal,
  MarketplaceQuickCustomWidgetModal,
  MarketplaceReportModal,
  MarketplaceThemeImportModal,
} from './MarketplaceModals';
import {
  buildCuratedCollections,
  buildCustomWidgetExtensionFromDef,
  buildMarketplaceCatalog,
  CanonicalMarketplaceTab,
  clearMarketplaceSearchHistory,
  computePersonalizedRecommendations,
  CuratedCollectionView,
  DEFAULT_MARKETPLACE_FILTERS,
  getSearchSuggestions,
  LibrarySubTab,
  loadMarketplaceSearchHistory,
  MarketplaceFilterState,
  MarketplaceItem,
  MarketplaceTab,
  normalizeMarketplaceTab,
  recordMarketplaceSearchHistory,
} from './marketplaceModel';

export type { MarketplaceTab } from './marketplaceModel';

export type ThemeCategoryFilter =
  | 'All'
  | 'Official'
  | 'Community'
  | 'Light'
  | 'Dark'
  | 'Colorful'
  | 'My Themes'
  | 'Favorites';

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
  onToggleFavoriteExtension?: (itemId: string) => void;
  onToggleFavoriteBuiltinWidget?: (widgetType: WidgetTypeId) => void;
  onRecordStoreView?: (itemUid: string) => void;
  onClearStoreHistory?: () => void;
  onCreateCustomWidget?: (def: Omit<CustomWidgetDefinition, 'id'>) => CustomWidgetDefinition;
  onDeleteCustomWidgetDef?: (defId: string) => void;
  onOpenCreatorProfile?: (authorUid: string, fallbackName?: string, fallbackPhotoUrl?: string) => void;
  onOpenCreatorsDirectory?: () => void;
  onOpenMyProfile?: () => void;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
}

const PRIMARY_NAV_ITEMS: Array<{
  id: CanonicalMarketplaceTab;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'discover', label: 'Discover', Icon: Compass },
  { id: 'widgets', label: 'Widgets', Icon: Store },
  { id: 'plugins', label: 'Plugins', Icon: Workflow },
  { id: 'themes', label: 'Themes', Icon: Palette },
  { id: 'custom-widgets', label: 'Custom Widgets', Icon: Blocks },
  { id: 'library', label: 'My Library', Icon: Library },
];

const MARKETPLACE_TAB_ORDER: Record<CanonicalMarketplaceTab, number> = {
  discover: 0,
  widgets: 1,
  plugins: 2,
  themes: 3,
  'custom-widgets': 4,
  library: 5,
  search: 6,
};

const MARKETPLACE_EASE = [0.22, 1, 0.36, 1] as const;

const viewSlideVariants = {
  enter: ({ direction, isInitial }: { direction: number; isInitial: boolean }) =>
    isInitial
      ? { opacity: 0, y: 18, x: 0, scale: 0.994 }
      : { opacity: 0, x: direction >= 0 ? 36 : -36, y: 0, scale: 1 },
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    transition: { duration: 0.24, ease: MARKETPLACE_EASE },
  },
  exit: ({ direction }: { direction: number; isInitial: boolean }) => ({
    opacity: 0,
    x: direction >= 0 ? -24 : 24,
    y: 0,
    scale: 1,
    transition: { duration: 0.14, ease: MARKETPLACE_EASE },
  }),
};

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
  onDeleteCustomTheme,
  onDeleteCommunityTheme,
  onImportTheme,
  onRefreshAll,
  onPublishTheme,
  onToggleLikePublishedTheme,
  onToggleFavoriteExtension,
  onToggleFavoriteBuiltinWidget,
  onRecordStoreView,
  onClearStoreHistory,
  onCreateCustomWidget,
  onDeleteCustomWidgetDef,
  onOpenCreatorProfile,
  onOpenCreatorsDirectory,
  onOpenMyProfile,
  onNotice,
}: ExtensionMarketplaceViewProps) {
  const { user, openAuthModal } = useAuth();
  const [myAuthorHandle, setMyAuthorHandle] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!user?.uid) {
      setMyAuthorHandle(undefined);
      return;
    }
    let active = true;
    void fetchPublicProfileByUid(user.uid)
      .then((prof) => {
        if (active) setMyAuthorHandle(prof?.handle);
      })
      .catch(() => {
        if (active) setMyAuthorHandle(undefined);
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const initialNormalized = useMemo(() => normalizeMarketplaceTab(initialTab), [initialTab]);
  const [activeTab, setActiveTab] = useState<CanonicalMarketplaceTab>(initialNormalized.tab);
  const [librarySubTab, setLibrarySubTab] = useState<LibrarySubTab>(
    initialNormalized.librarySubTab || 'installed'
  );
  const [filters, setFilters] = useState<MarketplaceFilterState>(DEFAULT_MARKETPLACE_FILTERS);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>(() => loadMarketplaceSearchHistory());

  const [selectedItemUid, setSelectedItemUid] = useState<string | null>(null);
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);

  const [tabDirection, setTabDirection] = useState(1);
  const hasInteractedRef = useRef(false);
  const prevTabRef = useRef<CanonicalMarketplaceTab>(initialNormalized.tab);

  const [devProjects, setDevProjects] = useState<ExtensionDevProject[]>([]);
  const [localPermissionsList, setLocalPermissionsList] = useState<ExtensionPermissionRecord[]>([]);
  const [localVersionsList, setLocalVersionsList] = useState<ExtensionVersionRecord[]>([]);
  const [remoteVersions, setRemoteVersions] = useState<PublishedExtensionVersionSnapshot[]>([]);

  const [allReviews, setAllReviews] = useState<MarketplaceReviewDoc[]>([]);
  const [firestoreCollections, setFirestoreCollections] = useState<FirestoreMarketplaceCollection[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [serverAdminUids, setServerAdminUids] = useState<Set<string>>(() => new Set());

  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [installModalItem, setInstallModalItem] = useState<MarketplaceItem | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);
  const [isModalInstalling, setIsModalInstalling] = useState(false);

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    targetKind: MarketplaceReportTargetKind;
    targetId: string;
    targetTitle: string;
  } | null>(null);
  const [themeImportOpen, setThemeImportOpen] = useState(false);
  const [quickCustomWidgetOpen, setQuickCustomWidgetOpen] = useState(false);
  const [editingPublished, setEditingPublished] = useState<HydratedPublishedExtension | null>(null);

  const lastInstallModalItemRef = useRef<MarketplaceItem | null>(null);
  if (installModalItem) lastInstallModalItemRef.current = installModalItem;
  const displayInstallModalItem = installModalItem ?? lastInstallModalItemRef.current;

  const lastReportTargetRef = useRef<{
    targetKind: MarketplaceReportTargetKind;
    targetId: string;
    targetTitle: string;
  } | null>(null);
  if (reportTarget) lastReportTargetRef.current = reportTarget;
  const displayReportTarget = reportTarget ?? lastReportTargetRef.current;

  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  const scrollMarketplaceToTop = useCallback((behavior: ScrollBehavior = 'auto') => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior });
    }
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior });
    }
  }, []);

  const emitNotice = useCallback(
    (kind: 'ok' | 'err' | 'warn', message: string) => {
      onNotice(kind === 'warn' ? 'err' : kind, message);
    },
    [onNotice]
  );

  // Sync URL-initiated tab updates
  useEffect(() => {
    const norm = normalizeMarketplaceTab(initialTab);
    if (norm.tab !== prevTabRef.current) {
      hasInteractedRef.current = true;
      setTabDirection(
        MARKETPLACE_TAB_ORDER[norm.tab] >= MARKETPLACE_TAB_ORDER[prevTabRef.current] ? 1 : -1
      );
      prevTabRef.current = norm.tab;
    }
    setActiveTab(norm.tab);
    if (norm.librarySubTab) setLibrarySubTab(norm.librarySubTab);
  }, [initialTab]);

  // Reset scroll position when switching library sub-tabs (main view switches scroll in AnimatePresence onExitComplete)
  useEffect(() => {
    scrollMarketplaceToTop('auto');
  }, [librarySubTab, scrollMarketplaceToTop]);

  // Load local dev projects, permissions, versions, reviews, collections & admin check
  const loadStoreMetadata = useCallback(async () => {
    try {
      const [projs, perms, vers, reviews, cols] = await Promise.all([
        listDevProjects(),
        listExtensionPermissions(),
        listExtensionVersions(),
        fetchAllVisibleReviews(),
        fetchPublishedCollections(),
      ]);
      setDevProjects(projs);
      setLocalPermissionsList(perms);
      setLocalVersionsList(vers);
      setAllReviews(reviews);
      setFirestoreCollections(cols);
    } catch (err) {
      console.warn('Error hydrating Marketplace metadata:', err);
    }
  }, []);

  useEffect(() => {
    void loadStoreMetadata();
  }, [loadStoreMetadata, installedExtensions.length]);

  useEffect(() => {
    let active = true;
    void fetchVerifiedAdminUids().then((uids) => {
      if (active) setServerAdminUids(uids);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void checkIsMarketplaceAdmin(user).then((res) => {
      if (!active) return;
      setIsAdmin(res);
      if (res && user?.uid && user.emailVerified) {
        void ensurePublicAdminBadge(user);
        setServerAdminUids((prev) => {
          if (prev.has(user.uid)) return prev;
          const next = new Set(prev);
          next.add(user.uid);
          return next;
        });
      }
    });
    return () => {
      active = false;
    };
  }, [user]);

  const verifiedAdminUids = useMemo(() => {
    const out = new Set<string>(serverAdminUids);
    if (isAdmin && user?.uid && user.emailVerified) {
      out.add(user.uid);
    }
    return out;
  }, [serverAdminUids, isAdmin, user?.uid, user?.emailVerified]);

  // Outside click closes search autocomplete popover
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const reviewSummaries = useMemo(
    () => computeReviewSummaryMap(allReviews),
    [allReviews]
  );

  const activeThemeDef = useMemo(() => {
    const candidateId = previewTheme?.id || settings.theme;
    const allThemes = [...OFFICIAL_THEMES, ...publishedThemes, ...settings.customThemes, ...settings.communityThemes, ...extensionThemes];
    return allThemes.find((t) => t.id === candidateId) || OFFICIAL_THEMES[0];
  }, [previewTheme, settings.theme, publishedThemes, settings.customThemes, settings.communityThemes, extensionThemes]);

  const catalog = useMemo(
    () =>
      buildMarketplaceCatalog({
        settings,
        publishedExtensions,
        installedExtensions,
        publishedThemes,
        extensionThemes,
        devProjects,
        reviewSummaries,
        adminUids: verifiedAdminUids,
      }),
    [
      settings,
      publishedExtensions,
      installedExtensions,
      publishedThemes,
      extensionThemes,
      devProjects,
      reviewSummaries,
      verifiedAdminUids,
    ]
  );

  // Resolve initial focus ID from URL deep link (?ext=...)
  useEffect(() => {
    if (!initialFocusExtensionId || catalog.length === 0) return;
    const match = catalog.find(
      (i) =>
        i.uid === initialFocusExtensionId ||
        i.targetId === initialFocusExtensionId ||
        i.publishedExtension?.id === initialFocusExtensionId
    );
    if (match) {
      setSelectedItemUid(match.uid);
    }
  }, [initialFocusExtensionId, catalog]);

  const selectedItem = useMemo(
    () => (selectedItemUid ? catalog.find((i) => i.uid === selectedItemUid) || null : null),
    [selectedItemUid, catalog]
  );

  // Fetch remote version snapshots when inspecting a published extension detail
  useEffect(() => {
    const pubId = selectedItem?.publishedExtension?.id;
    if (!pubId) {
      setRemoteVersions([]);
      return;
    }
    let active = true;
    void fetchPublishedExtensionVersions(pubId)
      .then((vers) => {
        if (active) setRemoteVersions(vers);
      })
      .catch(() => {
        if (active) setRemoteVersions([]);
      });
    return () => {
      active = false;
    };
  }, [selectedItem?.publishedExtension?.id]);

  const collections = useMemo(
    () => buildCuratedCollections(catalog, firestoreCollections),
    [catalog, firestoreCollections]
  );

  const activeCollection = useMemo(
    () => (activeCollectionId ? collections.find((c) => c.id === activeCollectionId) || null : null),
    [activeCollectionId, collections]
  );

  const recommendations = useMemo(
    () => computePersonalizedRecommendations(catalog, settings.recentlyViewedStoreIds || []),
    [catalog, settings.recentlyViewedStoreIds]
  );

  const updatableCount = useMemo(
    () => catalog.filter((i) => i.hasUpdate).length,
    [catalog]
  );

  const searchSuggestions = useMemo(
    () => getSearchSuggestions(filters.query, catalog, searchHistory),
    [filters.query, catalog, searchHistory]
  );

  const compareItems = useMemo(
    () => compareIds.map((id) => catalog.find((i) => i.uid === id)).filter((x): x is MarketplaceItem => Boolean(x)),
    [compareIds, catalog]
  );

  const markBusy = useCallback((uid: string, busy: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(uid);
      else next.delete(uid);
      return next;
    });
  }, []);

  const handleSelectItem = useCallback(
    (item: MarketplaceItem) => {
      hasInteractedRef.current = true;
      setTabDirection(1);
      setSelectedItemUid(item.uid);
      setSearchFocused(false);
      onRecordStoreView?.(item.uid);
    },
    [onRecordStoreView]
  );

  const handleNavigateTab = useCallback(
    (tab: CanonicalMarketplaceTab, filterPatch?: Partial<MarketplaceFilterState>) => {
      hasInteractedRef.current = true;
      const fromOrder = MARKETPLACE_TAB_ORDER[prevTabRef.current] ?? 0;
      const toOrder = MARKETPLACE_TAB_ORDER[tab] ?? 0;
      if (selectedItemUid || activeCollectionId) {
        setTabDirection(toOrder >= fromOrder ? 1 : -1);
      } else if (toOrder !== fromOrder) {
        setTabDirection(toOrder > fromOrder ? 1 : -1);
      }
      prevTabRef.current = tab;
      setSelectedItemUid(null);
      setActiveCollectionId(null);
      setActiveTab(tab);
      if (filterPatch) {
        setFilters((prev) => ({ ...DEFAULT_MARKETPLACE_FILTERS, ...prev, ...filterPatch }));
      } else {
        setFilters((prev) => ({
          ...DEFAULT_MARKETPLACE_FILTERS,
          query: tab === 'search' ? prev.query : '',
        }));
      }
    },
    [selectedItemUid, activeCollectionId]
  );

  const handleSubmitSearch = useCallback(
    (explicitQuery?: string) => {
      const nextQ = (explicitQuery ?? filters.query).trim();
      setSearchFocused(false);
      if (nextQ) {
        const updated = recordMarketplaceSearchHistory(nextQ);
        setSearchHistory(updated);
      }
      hasInteractedRef.current = true;
      setTabDirection(1);
      prevTabRef.current = 'search';
      setSelectedItemUid(null);
      setActiveCollectionId(null);
      setActiveTab('search');
      setFilters((prev) => ({ ...prev, query: nextQ }));
    },
    [filters.query]
  );

  const executeExtensionInstall = useCallback(
    async (item: MarketplaceItem, grantedPermissions?: ExtensionPermissionId[]) => {
      const pkg = item.publishedExtension;
      const off = item.officialPackage;
      const dev = item.devProject;
      if (!pkg && !off && !dev) {
        throw new Error('No installable package payload found for this item.');
      }
      const manifest = pkg ? pkg.manifest : off ? off.manifest : dev!.manifest;
      const files = pkg ? pkg.filesMap : off ? off.files : dev!.files;
      const record = await installExtensionPackage({
        manifest,
        files,
        visualWidget: pkg?.visualWidget || off?.visualWidget || dev?.visualWidget,
        pluginWorkflow: pkg?.pluginWorkflow || off?.pluginWorkflow || dev?.pluginWorkflow,
        themeDoc: pkg?.themeDoc || off?.themeDoc || dev?.themeDoc,
        source: pkg ? 'marketplace' : 'local-dev',
        sourcePublishedId: pkg?.id,
        grantedPermissions,
      });

      if (pkg && user) {
        void recordPublishedExtensionInstall(pkg.id, user.uid);
      }
      onRefreshAll();
      emitNotice('ok', `Installed "${manifest.displayName}" v${manifest.version}.`);
      return record;
    },
    [user, onRefreshAll, emitNotice]
  );

  const handlePrimaryAction = useCallback(
    async (item: MarketplaceItem) => {
      if (busyIds.has(item.uid)) return;

      // 1. Themes -> apply directly (including theme extensions without themeDef)
      if (item.targetKind === 'theme') {
        if (item.themeDef) {
          onApplyTheme(item.themeDef);
          return;
        }
        const localThemeExt = item.installedExtension;
        const pubThemeExt = item.publishedExtension;
        const tdColors =
          localThemeExt?.themeDoc?.colors ||
          localThemeExt?.manifest.theme?.colors ||
          pubThemeExt?.themeDoc?.colors ||
          pubThemeExt?.manifest.theme?.colors;
        if (tdColors) {
          const tdTone =
            localThemeExt?.themeDoc?.baseTone ||
            localThemeExt?.manifest.theme?.tone ||
            pubThemeExt?.themeDoc?.baseTone ||
            pubThemeExt?.manifest.theme?.tone ||
            'dark';
          const extId = localThemeExt?.id || pubThemeExt?.extensionId || item.targetId;
          const derived = deriveAccentTokens(tdColors.accent);
          onApplyTheme({
            id: extId,
            name: item.title,
            author: item.author,
            authorUid: pubThemeExt?.authorUid || localThemeExt?.authorUid || item.authorUid,
            description: item.description,
            tone: tdTone,
            origin: localThemeExt?.source === 'local-dev' ? 'custom' : 'community',
            version: item.version,
            updatedAt: item.updatedAt,
            tags: item.tags,
            colors: {
              ...tdColors,
              accentHover: tdColors.accentHover || tdColors.accent,
              accentSoft: tdColors.accentSoft || derived?.accentSoft || 'rgba(217, 119, 6, 0.14)',
              accentText: tdColors.accentText || derived?.accentText || '#ffffff',
            },
          });
          return;
        }
      }

      // 2. Built-in official widgets -> add to active IDE workspace
      if (item.targetKind === 'widget' && item.builtinWidget) {
        if (!hasActiveProject) {
          emitNotice('warn', 'Open a C++ project first to place widgets on the workspace.');
          return;
        }
        onAddBuiltinWidgetToWorkspace(item.builtinWidget.type);
        return;
      }

      // 3. Quick custom widgets -> add to workspace
      if (item.customWidgetDef) {
        if (!hasActiveProject) {
          emitNotice('warn', 'Open a C++ project first to add this Custom Widget to its workspace.');
          return;
        }
        onAddBuiltinWidgetToWorkspace('custom-widget', item.customWidgetDef.id);
        return;
      }

      // 4. Installed non-updating extension -> run plugin or add widget to workspace
      if (item.isInstalled && !item.hasUpdate && item.installedExtension) {
        if (item.installedExtension.kind === 'plugin') {
          await onRunPluginNow(item.installedExtension);
        } else if (item.installedExtension.kind === 'widget') {
          if (!hasActiveProject) {
            emitNotice('warn', 'Open a C++ project first to place this widget on its workspace.');
            return;
          }
          onAddExtensionWidgetToWorkspace(item.installedExtension);
        }
        return;
      }

      // 5. Not installed OR Update available -> Open Pre-Install Verification & Permission Modal!
      setInstallError(null);
      setInstallModalItem(item);
    },
    [
      busyIds,
      hasActiveProject,
      onApplyTheme,
      onAddBuiltinWidgetToWorkspace,
      onRunPluginNow,
      onAddExtensionWidgetToWorkspace,
      emitNotice,
    ]
  );

  const handleConfirmModalInstall = useCallback(
    async (grantedPermissions: ExtensionPermissionId[]) => {
      if (!installModalItem || isModalInstalling) return;
      setIsModalInstalling(true);
      setInstallError(null);
      markBusy(installModalItem.uid, true);
      try {
        await executeExtensionInstall(installModalItem, grantedPermissions);
        setInstallModalItem(null);
      } catch (err: unknown) {
        setInstallError(err instanceof Error ? err.message : 'Installation failed.');
      } finally {
        setIsModalInstalling(false);
        markBusy(installModalItem.uid, false);
      }
    },
    [installModalItem, isModalInstalling, markBusy, executeExtensionInstall]
  );

  const handleRegisterCustomWidgetAsExtension = useCallback(
    async (item: MarketplaceItem) => {
      if (!item.customWidgetDef) return;
      markBusy(item.uid, true);
      try {
        const built = buildCustomWidgetExtensionFromDef(item.customWidgetDef);
        await installExtensionPackage({
          manifest: built.manifest,
          files: built.files,
          visualWidget: built.visualWidget,
          source: 'local-dev',
        });
        onRefreshAll();
        emitNotice(
          'ok',
          `Registered "${item.customWidgetDef.name}" as an extension in My Library!`
        );
      } catch (err: unknown) {
        emitNotice('err', err instanceof Error ? err.message : 'Could not register custom widget.');
      } finally {
        markBusy(item.uid, false);
      }
    },
    [markBusy, onRefreshAll, emitNotice]
  );

  const handleToggleFavorite = useCallback(
    (item: MarketplaceItem) => {
      if (item.targetKind === 'theme' && item.themeDef) {
        onToggleFavoriteTheme(item.themeDef.id);
        return;
      }
      if (item.targetKind === 'widget' && item.builtinWidget && onToggleFavoriteBuiltinWidget) {
        onToggleFavoriteBuiltinWidget(item.builtinWidget.type);
        return;
      }
      if (onToggleFavoriteExtension) {
        onToggleFavoriteExtension(item.targetId);
      } else {
        emitNotice('warn', 'Favorites syncing is initializing.');
      }
    },
    [onToggleFavoriteTheme, onToggleFavoriteBuiltinWidget, onToggleFavoriteExtension, emitNotice]
  );

  const handleToggleLikeStoreItem = useCallback(
    (it: MarketplaceItem) => {
      if (!user) {
        emitNotice('warn', 'Sign in first to like community items.');
        return;
      }
      if (!user.emailVerified) {
        emitNotice('warn', 'Please verify your email address before liking items.');
        return;
      }
      if (it.publishedExtension) {
        void toggleLikePublishedExtension(it.publishedExtension.id, user.uid)
          .then((res) => {
            onRefreshAll();
            emitNotice('ok', res.liked ? 'Added like!' : 'Removed like.');
          })
          .catch((err) =>
            emitNotice('err', err instanceof Error ? err.message : 'Could not update like.')
          );
      } else if (
        it.targetKind === 'theme' &&
        !it.isOfficial &&
        (it.themeDef?.origin === 'community' || it.authorUid)
      ) {
        const themeId = it.themeDef?.id || it.targetId;
        void onToggleLikePublishedTheme(themeId, user.uid)
          .then((liked) => {
            onRefreshAll();
            emitNotice('ok', liked ? 'Added like!' : 'Removed like.');
          })
          .catch((err) =>
            emitNotice('err', err instanceof Error ? err.message : 'Could not update like.')
          );
      }
    },
    [user, emitNotice, onRefreshAll, onToggleLikePublishedTheme]
  );

  const handleToggleCompare = useCallback((item: MarketplaceItem) => {
    setCompareIds((prev) => {
      if (prev.includes(item.uid)) return prev.filter((id) => id !== item.uid);
      if (prev.length >= 4) return prev;
      return [...prev, item.uid];
    });
  }, []);

  const handleToggleEnableExtension = useCallback(
    async (ext: InstalledExtensionRecord, nextEnabled: boolean) => {
      try {
        await setExtensionEnabled(ext.id, nextEnabled);
        onRefreshAll();
        emitNotice('ok', `${ext.manifest.displayName} ${nextEnabled ? 'enabled' : 'disabled'}.`);
      } catch (err: unknown) {
        emitNotice('err', err instanceof Error ? err.message : 'Failed to toggle extension.');
      }
    },
    [onRefreshAll, emitNotice]
  );

  const handleUninstallItem = useCallback(
    async (item: MarketplaceItem) => {
      if (!item.installedExtension) return;
      try {
        await uninstallExtension(item.installedExtension.id);
        onRefreshAll();
        emitNotice('ok', `Uninstalled "${item.title}".`);
      } catch (err: unknown) {
        emitNotice('err', err instanceof Error ? err.message : 'Failed to uninstall extension.');
      }
    },
    [onRefreshAll, emitNotice]
  );

  const handleUpdateAll = useCallback(
    async (items: MarketplaceItem[]) => {
      for (const item of items) {
        markBusy(item.uid, true);
        try {
          await executeExtensionInstall(item);
        } catch (err: unknown) {
          emitNotice(
            'err',
            `Failed updating ${item.title}: ${err instanceof Error ? err.message : 'Unknown error'}`
          );
        } finally {
          markBusy(item.uid, false);
        }
      }
    },
    [markBusy, executeExtensionInstall, emitNotice]
  );

  const handleDownloadZip = useCallback(
    async (item: MarketplaceItem) => {
      const manifest =
        item.publishedExtension?.manifest ||
        item.officialPackage?.manifest ||
        item.installedExtension?.manifest ||
        item.devProject?.manifest;
      const files =
        item.publishedExtension?.filesMap ||
        item.officialPackage?.files ||
        item.installedExtension?.files ||
        item.devProject?.files;
      if (!manifest || !files) return;
      try {
        const bytes = await buildExtensionZipPackage({
          manifest,
          files,
          visualWidget:
            item.publishedExtension?.visualWidget ||
            item.officialPackage?.visualWidget ||
            item.installedExtension?.visualWidget ||
            item.devProject?.visualWidget,
          pluginWorkflow:
            item.publishedExtension?.pluginWorkflow ||
            item.officialPackage?.pluginWorkflow ||
            item.installedExtension?.pluginWorkflow ||
            item.devProject?.pluginWorkflow,
          themeDoc:
            item.publishedExtension?.themeDoc ||
            item.officialPackage?.themeDoc ||
            item.installedExtension?.themeDoc ||
            item.devProject?.themeDoc,
        });
        const blob = new Blob(
          [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
          { type: 'application/zip' }
        );
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${manifest.id}-${manifest.version}.yuzu-ext.zip`;
        a.click();
        URL.revokeObjectURL(url);
        emitNotice('ok', `Downloaded ${manifest.id}-${manifest.version}.yuzu-ext.zip`);
      } catch (err: unknown) {
        emitNotice('err', err instanceof Error ? err.message : 'ZIP export failed.');
      }
    },
    [emitNotice]
  );

  const handleForkToDeveloperHub = useCallback(
    async (item: MarketplaceItem) => {
      const manifest =
        item.publishedExtension?.manifest ||
        item.officialPackage?.manifest ||
        item.installedExtension?.manifest ||
        item.devProject?.manifest;
      const files =
        item.publishedExtension?.filesMap ||
        item.officialPackage?.files ||
        item.installedExtension?.files ||
        item.devProject?.files;
      if (!manifest || !files) return;
      try {
        const newId = `${manifest.kind}.fork.${Date.now().toString(36)}`.slice(0, 60);
        const forked: ExtensionDevProject = {
          id: newId,
          kind: manifest.kind,
          manifest: {
            ...structuredClone(manifest),
            id: newId,
            displayName: `${manifest.displayName} (Remix)`.slice(0, 48),
            author: user?.displayName || 'Creator',
            authorUid: user?.uid,
            authorHandle: myAuthorHandle,
          },
          files: structuredClone(files),
          visualWidget:
            item.publishedExtension?.visualWidget ||
            item.officialPackage?.visualWidget ||
            item.installedExtension?.visualWidget ||
            item.devProject?.visualWidget,
          pluginWorkflow:
            item.publishedExtension?.pluginWorkflow ||
            item.officialPackage?.pluginWorkflow ||
            item.installedExtension?.pluginWorkflow ||
            item.devProject?.pluginWorkflow,
          themeDoc:
            item.publishedExtension?.themeDoc ||
            item.officialPackage?.themeDoc ||
            item.installedExtension?.themeDoc ||
            item.devProject?.themeDoc ||
            (manifest.kind === 'theme' && item.themeDef
              ? {
                  ...createThemeStudioDocFromBase(item.themeDef.tone),
                  colors: { ...item.themeDef.colors },
                }
              : undefined),
          publishStatus: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        await saveDevProject(forked);
        emitNotice('ok', `Forked "${manifest.displayName}" into Developer Hub.`);
        onOpenDeveloperHub(
          manifest.kind === 'plugin'
            ? 'plugin-studio'
            : manifest.kind === 'theme'
            ? 'theme-studio'
            : 'widget-studio',
          forked.id
        );
      } catch (err: unknown) {
        emitNotice('err', err instanceof Error ? err.message : 'Failed to fork into Studio.');
      }
    },
    [user, myAuthorHandle, onOpenDeveloperHub, emitNotice]
  );

  const handleImportZipFile = useCallback(
    async (file: File) => {
      try {
        const buffer = new Uint8Array(await file.arrayBuffer());
        const parsed = await importExtensionZipPackage(buffer);
        const existingProj = devProjects.find(
          (p) => p.id === parsed.manifest.id || p.manifest.id === parsed.manifest.id
        );
        const ownPublished =
          user && existingProj?.publishedExtensionId
            ? publishedExtensions.find(
                (pe) => pe.id === existingProj.publishedExtensionId && pe.authorUid === user.uid
              )
            : undefined;
        const devProj: ExtensionDevProject = {
          id: parsed.manifest.id,
          kind: parsed.manifest.kind,
          manifest: parsed.manifest,
          files: parsed.files,
          visualWidget: parsed.visualWidget,
          pluginWorkflow: parsed.pluginWorkflow,
          themeDoc: parsed.themeDoc,
          publishStatus: ownPublished ? 'published' : 'draft',
          ...(ownPublished
            ? { publishedExtensionId: ownPublished.id, publishedVersion: ownPublished.version }
            : {}),
          createdAt: existingProj?.createdAt || Date.now(),
          updatedAt: Date.now(),
        };
        await saveDevProject(devProj);
        await installExtensionPackage({
          manifest: parsed.manifest,
          files: parsed.files,
          visualWidget: parsed.visualWidget,
          pluginWorkflow: parsed.pluginWorkflow,
          themeDoc: parsed.themeDoc,
          source: 'zip-import',
        });
        onRefreshAll();
        void loadStoreMetadata();
        emitNotice(
          'ok',
          `「${parsed.manifest.displayName}」をインポートしました。マイライブラリまたは開発者ハブから公開できます。`
        );
        hasInteractedRef.current = true;
        setTabDirection(
          MARKETPLACE_TAB_ORDER.library >= MARKETPLACE_TAB_ORDER[prevTabRef.current] ? 1 : -1
        );
        prevTabRef.current = 'library';
        setActiveTab('library');
        setLibrarySubTab('installed');
      } catch (err: unknown) {
        emitNotice('err', err instanceof Error ? err.message : 'Invalid .yuzu-ext.zip package.');
      }
    },
    [devProjects, publishedExtensions, user, onRefreshAll, loadStoreMetadata, emitNotice]
  );

  const handlePublishInstalledExtension = useCallback(
    async (item: MarketplaceItem) => {
      const local = item.installedExtension;
      if (!local) return;
      if (!user) {
        openAuthModal('signin');
        return;
      }
      if (!user.emailVerified) {
        openAuthModal('verify');
        emitNotice('warn', '拡張機能・テーマを公開する前にメールアドレスの認証を完了してください。');
        return;
      }

      const authorName =
        (user.displayName || myAuthorHandle || user.email?.split('@')[0] || 'Creator')
          .replace(/[<>]/g, '')
          .trim()
          .slice(0, 48) || 'Creator';
      const existingProj = devProjects.find(
        (p) => p.id === local.id || p.manifest.id === local.id
      );
      const ownedPublishedId =
        item.publishedExtension?.authorUid === user.uid
          ? item.publishedExtension.id
          : existingProj?.publishedExtensionId &&
            publishedExtensions.some(
              (pe) => pe.id === existingProj.publishedExtensionId && pe.authorUid === user.uid
            )
          ? existingProj.publishedExtensionId
          : undefined;

      const preparedManifest = {
        ...structuredClone(local.manifest),
        author: authorName,
        authorUid: user.uid,
      };
      if (myAuthorHandle) {
        preparedManifest.authorHandle = myAuthorHandle;
      } else {
        delete preparedManifest.authorHandle;
      }

      const preparedFiles = structuredClone(local.files);
      preparedFiles['manifest.json'] = {
        path: 'manifest.json',
        content: JSON.stringify(preparedManifest, null, 2),
        language: 'json',
        updatedAt: Date.now(),
      };

      const preparedProj: ExtensionDevProject = {
        id: local.id,
        kind: local.kind,
        manifest: preparedManifest,
        files: preparedFiles,
        visualWidget: local.visualWidget ? structuredClone(local.visualWidget) : undefined,
        pluginWorkflow: local.pluginWorkflow ? structuredClone(local.pluginWorkflow) : undefined,
        themeDoc: local.themeDoc ? structuredClone(local.themeDoc) : undefined,
        publishStatus: ownedPublishedId ? 'published' : 'draft',
        ...(ownedPublishedId ? { publishedExtensionId: ownedPublishedId } : {}),
        createdAt: existingProj?.createdAt || local.installedAt || Date.now(),
        updatedAt: Date.now(),
      };

      const report = validateExtensionProject(preparedProj);
      if (!report.canPublish) {
        await saveDevProject(preparedProj);
        void loadStoreMetadata();
        const blocker = report.issues.find((i) => i.severity === 'critical' || i.severity === 'error');
        const detail =
          blocker?.message ||
          (!preparedManifest.description?.trim()
            ? 'manifest.json に説明文（description）を入力してください。'
            : '検証エラーが発生しました。');
        emitNotice(
          'err',
          `公開前の検証で問題が見つかりました: ${detail}（開発者ハブの Publishing タブから修正できます）`
        );
        return;
      }

      markBusy(item.uid, true);
      try {
        await saveDevProject(preparedProj);
        const published = await publishExtensionProjectToStore(preparedProj, user, {
          changelog: preparedManifest.changelog?.trim() || `Release v${preparedManifest.version}`,
          authorName,
        });
        await saveDevProject({
          ...preparedProj,
          publishStatus: 'published',
          publishedExtensionId: published.id,
          publishedVersion: published.version,
          updatedAt: Date.now(),
        });
        onRefreshAll();
        void loadStoreMetadata();
        emitNotice(
          'ok',
          `「${published.displayName}」v${published.version} をマーケットプレイスに公開しました！`
        );
      } catch (err: unknown) {
        const raw = err instanceof Error ? err.message : '公開に失敗しました。';
        let msg = raw;
        if (raw.startsWith('{')) {
          try {
            const parsed = JSON.parse(raw) as { error?: string; path?: string | null };
            if (parsed.error && /permission|insufficient/i.test(parsed.error)) {
              const loc = parsed.path ? ` (${parsed.path})` : '';
              msg = `権限不足のため公開できませんでした${loc}。メール認証が完了しているか確認し、一度再ログインしてお試しください。`;
            } else if (parsed.error) {
              msg = parsed.path ? `${parsed.error} (${parsed.path})` : parsed.error;
            }
          } catch {
            // keep raw
          }
        }
        emitNotice('err', msg);
      } finally {
        markBusy(item.uid, false);
      }
    },
    [
      user,
      myAuthorHandle,
      devProjects,
      publishedExtensions,
      openAuthModal,
      markBusy,
      onRefreshAll,
      loadStoreMetadata,
      emitNotice,
    ]
  );

  const handleInstallDevProject = useCallback(
    async (proj: ExtensionDevProject) => {
      try {
        await installExtensionPackage({
          manifest: proj.manifest,
          files: proj.files,
          visualWidget: proj.visualWidget,
          pluginWorkflow: proj.pluginWorkflow,
          themeDoc: proj.themeDoc,
          source: 'local-dev',
        });
        onRefreshAll();
        emitNotice('ok', `Installed Studio widget "${proj.manifest.displayName}".`);
      } catch (err: unknown) {
        emitNotice('err', err instanceof Error ? err.message : 'Failed to install Studio project.');
      }
    },
    [onRefreshAll, emitNotice]
  );

  const handleCreateQuickCustomWidget = useCallback(
    async (
      defInput: Omit<CustomWidgetDefinition, 'id'>,
      alsoInstallExtension: boolean
    ) => {
      if (!onCreateCustomWidget) {
        emitNotice('warn', 'Open a workspace or create custom widgets from the Widget Store.');
        return;
      }
      const created = onCreateCustomWidget(defInput);
      if (alsoInstallExtension) {
        const built = buildCustomWidgetExtensionFromDef(created);
        await installExtensionPackage({
          manifest: built.manifest,
          files: built.files,
          visualWidget: built.visualWidget,
          source: 'local-dev',
        });
      }
      onRefreshAll();
      emitNotice('ok', `Created Custom Widget "${created.name}".`);
    },
    [onCreateCustomWidget, onRefreshAll, emitNotice]
  );

  const selectedLocalPerms = useMemo(
    () =>
      selectedItem?.installedExtension
        ? localPermissionsList.find((p) => p.extensionId === selectedItem.installedExtension!.id) || null
        : null,
    [selectedItem, localPermissionsList]
  );

  const selectedLocalVersions = useMemo(
    () =>
      selectedItem?.installedExtension
        ? localVersionsList.filter((v) => v.extensionId === selectedItem.installedExtension!.id)
        : [],
    [selectedItem, localVersionsList]
  );

  const activeViewKey = selectedItem
    ? `detail:${selectedItem.uid}`
    : activeCollection
    ? `collection:${activeCollection.id}`
    : `tab:${activeTab}`;

  const viewMotionCustom = {
    direction: tabDirection,
    isInitial: !hasInteractedRef.current,
  };

  return (
    <MotionConfig reducedMotion="user">
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, ease: MARKETPLACE_EASE }}
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--yuzu-bg)', color: 'var(--yuzu-text)' }}
    >
      {/* Hidden ZIP Upload Input */}
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip,.yuzu-ext.zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleImportZipFile(f);
        }}
      />

      {/* Global Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: MARKETPLACE_EASE }}
        className="shrink-0 z-30 border-b"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="h-14 flex items-center justify-between gap-3">
            {/* Left: Back + Brand */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onBack}
                className="px-2.5 py-1.5 text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--yuzu-accent)]"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{returnLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => handleNavigateTab('discover')}
                className="flex items-center gap-2 text-left cursor-pointer"
              >
                <div
                  className="w-7 h-7 border flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--yuzu-accent)',
                    borderColor: 'var(--yuzu-accent)',
                    color: 'var(--yuzu-accent-text)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold leading-none" style={{ color: 'var(--yuzu-text)' }}>
                    YuzuCode Marketplace
                  </div>
                  <div className="text-[10px] hidden sm:block mt-0.5" style={{ color: 'var(--yuzu-text-subtle)' }}>
                    Widgets · Plugins · Themes · Custom Widgets
                  </div>
                </div>
              </button>
            </div>

            {/* Center: Integrated Live Global Search */}
            <div ref={searchBoxRef} className="relative flex-1 max-w-md hidden md:block">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSubmitSearch();
                }}
                className="relative"
              >
                <Search
                  className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--yuzu-text-subtle)' }}
                />
                <input
                  type="search"
                  value={filters.query}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setFilters((prev) => ({ ...prev, query: e.target.value }));
                    setSearchFocused(true);
                  }}
                  placeholder="Search widgets, plugins, themes, custom widgets..."
                  aria-label="Search YuzuCode Marketplace"
                  className="w-full pl-8 pr-7 py-1.5 text-xs border"
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: searchFocused ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                    color: 'var(--yuzu-text)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                />
                {filters.query && (
                  <button
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, query: '' }))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    style={{ color: 'var(--yuzu-text-subtle)' }}
                    aria-label="Clear search query"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              {/* Autocomplete & Search History Popover */}
              {searchFocused && (
                <div
                  className="absolute left-0 right-0 mt-1 border z-50 overflow-hidden text-xs"
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: 'var(--yuzu-hairline)',
                    borderRadius: 'var(--yuzu-control-radius)',
                    boxShadow: 'var(--yuzu-shadow)',
                  }}
                >
                  {searchSuggestions.matchingItems.length > 0 && (
                    <div className="p-2 border-b space-y-1" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                      <div className="px-2 py-0.5 text-[10px] font-semibold uppercase" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        Matching Items
                      </div>
                      {searchSuggestions.matchingItems.map((it) => (
                        <button
                          key={it.uid}
                          type="button"
                          onClick={() => handleSelectItem(it)}
                          className="w-full px-2 py-1.5 text-left flex items-center justify-between gap-2 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                          style={{ borderRadius: 'var(--yuzu-control-radius)' }}
                        >
                          <span className="font-medium truncate" style={{ color: 'var(--yuzu-text)' }}>
                            {it.title}
                          </span>
                          <span className="text-[10px] shrink-0" style={{ color: 'var(--yuzu-text-subtle)' }}>
                            {it.category}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchSuggestions.history.length > 0 && (
                    <div className="p-2 border-b space-y-1" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                      <div className="px-2 py-0.5 flex items-center justify-between text-[10px] font-semibold uppercase" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        <span>Recent Searches</span>
                        <button
                          type="button"
                          onClick={() => {
                            clearMarketplaceSearchHistory();
                            setSearchHistory([]);
                          }}
                          className="underline lowercase cursor-pointer"
                        >
                          clear
                        </button>
                      </div>
                      {searchSuggestions.history.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => handleSubmitSearch(q)}
                          className="w-full px-2 py-1 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer truncate"
                          style={{ color: 'var(--yuzu-text-muted)', borderRadius: 'var(--yuzu-control-radius)' }}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  )}

                  {searchSuggestions.popularTags.length > 0 && (
                    <div className="p-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold uppercase mr-1" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        Popular:
                      </span>
                      {searchSuggestions.popularTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            handleNavigateTab('search', { tag, query: '' });
                          }}
                          className="px-2 py-0.5 border text-[11px] cursor-pointer"
                          style={{
                            backgroundColor: 'var(--yuzu-surface-alt)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-text)',
                            borderRadius: 'var(--yuzu-control-radius)',
                          }}
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: Store Actions & Account */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => zipInputRef.current?.click()}
                className="px-2.5 py-1.5 text-xs border hidden sm:inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
                title="Import extension .zip package"
              >
                <FileArchive className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Import ZIP</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenDeveloperHub('overview')}
                className="px-2.5 py-1.5 text-xs border hidden sm:inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
                title="Open Developer Hub"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Studio</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onRefreshAll();
                  void loadStoreMetadata();
                }}
                className="p-1.5 border cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text-muted)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
                title="Refresh store catalog"
                aria-label="Refresh store catalog"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPublishedThemes ? 'animate-spin' : ''}`} />
              </button>
              <AccountMenu
                cloudSyncState={cloudSyncState}
                lastSyncedAt={lastSyncedAt}
                onSyncNow={onSyncNow}
                onOpenThemeStore={() => handleNavigateTab('themes')}
                onOpenProfile={onOpenMyProfile}
                onOpenCreators={onOpenCreatorsDirectory}
              />
            </div>
          </div>

          {/* Mobile Search Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmitSearch();
            }}
            className="pb-2.5 md:hidden relative"
          >
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-[13px] pointer-events-none"
              style={{ color: 'var(--yuzu-text-subtle)' }}
            />
            <input
              type="search"
              value={filters.query}
              onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
              placeholder="Search Marketplace..."
              aria-label="Search YuzuCode Marketplace"
              className="w-full pl-8 pr-3 py-1.5 text-xs border"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            />
          </form>

          {/* Primary Editorial Navigation */}
          <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Marketplace sections">
            {PRIMARY_NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = !selectedItem && !activeCollection && activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                    handleNavigateTab(id);
                  }}
                  className="relative px-3.5 py-2.5 text-xs whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  style={{
                    color: active ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                    fontWeight: active ? 600 : 500,
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                  {id === 'library' && updatableCount > 0 && (
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 tabular-nums border"
                      style={{
                        backgroundColor: 'var(--yuzu-accent-soft)',
                        borderColor: 'var(--yuzu-accent)',
                        color: 'var(--yuzu-accent)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      {updatableCount}
                    </span>
                  )}
                  {active && (
                    <motion.span
                      layoutId="yuzu-marketplace-tab-underline"
                      transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.7 }}
                      className="absolute left-0 right-0 bottom-0 h-[2px]"
                      style={{ backgroundColor: 'var(--yuzu-accent)' }}
                    />
                  )}
                </button>
              );
            })}
            {activeTab === 'search' && !selectedItem && (
              <button
                type="button"
                className="relative px-3.5 py-2.5 text-xs whitespace-nowrap inline-flex items-center gap-1.5 font-semibold"
                style={{
                  color: 'var(--yuzu-text)',
                }}
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search Results</span>
                <motion.span
                  layoutId="yuzu-marketplace-tab-underline"
                  transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.7 }}
                  className="absolute left-0 right-0 bottom-0 h-[2px]"
                  style={{ backgroundColor: 'var(--yuzu-accent)' }}
                />
              </button>
            )}
          </nav>
        </div>
      </motion.header>

      {/* Active Live Theme Preview Bar */}
      {previewTheme && (
        <div
          className="shrink-0 border-b"
          style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-accent)' }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Eye className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} />
              <span style={{ color: 'var(--yuzu-text)' }}>
                Live Previewing theme <strong>{previewTheme.name}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancelPreviewTheme}
                className="px-2.5 py-1 border cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                Exit Preview
              </button>
              <button
                type="button"
                onClick={() => onApplyTheme(previewTheme)}
                className="px-3 py-1 font-semibold border cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-accent)',
                  borderColor: 'var(--yuzu-accent)',
                  color: 'var(--yuzu-accent-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                Apply Theme Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main
        ref={mainScrollRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden"
      >
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-6 pb-20">
        <AnimatePresence
          mode="wait"
          custom={viewMotionCustom}
          onExitComplete={() => scrollMarketplaceToTop('auto')}
        >
          <motion.div
            key={activeViewKey}
            custom={viewMotionCustom}
            variants={viewSlideVariants}
            initial="enter"
            animate="center"
            exit="exit"
          >
        {selectedItem ? (
          <MarketplaceDetailView
            item={selectedItem}
            catalog={catalog}
            installedExtensions={installedExtensions}
            localPermissions={selectedLocalPerms}
            localVersions={selectedLocalVersions}
            remoteVersions={remoteVersions}
            activeThemeDef={activeThemeDef}
            currentUser={user}
            currentUserHandle={myAuthorHandle}
            isAdmin={isAdmin}
            verifiedAdminUids={verifiedAdminUids}
            isBusy={busyIds.has(selectedItem.uid)}
            isComparing={compareIds.includes(selectedItem.uid)}
            compareFull={compareIds.length >= 4}
            backLabel={`Back to ${activeCollection ? activeCollection.title : activeTab === 'library' ? 'My Library' : activeTab}`}
            onBack={() => {
              hasInteractedRef.current = true;
              setTabDirection(-1);
              setSelectedItemUid(null);
            }}
            onSelectItem={handleSelectItem}
            onPrimaryAction={(it) => void handlePrimaryAction(it)}
            onUninstallItem={(it) => void handleUninstallItem(it)}
            onToggleEnableExtension={(ext, next) => void handleToggleEnableExtension(ext, next)}
            onUpdateExtensionPermissions={(extId, next) => {
              void setExtensionPermissions(extId, next).then(() => {
                void loadStoreMetadata();
                emitNotice('ok', 'Updated sandbox permissions.');
              });
            }}
            onRollbackExtension={(extId, ver) => {
              void rollbackInstalledExtension(extId, ver)
                .then(() => {
                  onRefreshAll();
                  emitNotice('ok', `Rolled back to v${ver}.`);
                })
                .catch((err) =>
                  emitNotice('err', err instanceof Error ? err.message : 'Rollback failed.')
                );
            }}
            onDownloadZip={(it) => void handleDownloadZip(it)}
            onRegisterCustomWidgetAsExtension={(it) =>
              void handleRegisterCustomWidgetAsExtension(it)
            }
            onForkToDeveloperHub={(it) => void handleForkToDeveloperHub(it)}
            onToggleFavorite={handleToggleFavorite}
            onToggleCompare={handleToggleCompare}
            onToggleLikeStoreItem={handleToggleLikeStoreItem}
            onPreviewTheme={onStartPreviewTheme}
            onPublishCustomTheme={
              user
                ? (themeDef) => {
                    if (!user.emailVerified) {
                      openAuthModal('verify');
                      emitNotice('warn', 'テーマを公開する前にメールアドレスの認証を完了してください。');
                      return;
                    }
                    void onPublishTheme(themeDef, user).catch((err) => {
                      const raw = err instanceof Error ? err.message : 'テーマの公開に失敗しました。';
                      let msg = raw;
                      if (raw.startsWith('{')) {
                        try {
                          const parsed = JSON.parse(raw) as { error?: string; path?: string | null };
                          if (parsed.error && /permission|insufficient/i.test(parsed.error)) {
                            const loc = parsed.path ? ` (${parsed.path})` : '';
                            msg = `権限不足のため公開できませんでした${loc}。一度再ログインしてお試しください。`;
                          } else if (parsed.error) {
                            msg = parsed.error;
                          }
                        } catch {
                          // keep raw
                        }
                      }
                      emitNotice('err', msg);
                    });
                  }
                : undefined
            }
            onPublishInstalledExtension={(it) => void handlePublishInstalledExtension(it)}
            onEditPublishedExtension={(it) => {
              if (it.publishedExtension) setEditingPublished(it.publishedExtension);
            }}
            onDeleteCustomTheme={(themeId) => {
              onDeleteCustomTheme(themeId);
              hasInteractedRef.current = true;
              setTabDirection(-1);
              setSelectedItemUid(null);
            }}
            onDeleteCommunityTheme={(themeId) => {
              onDeleteCommunityTheme(themeId);
              hasInteractedRef.current = true;
              setTabDirection(-1);
              setSelectedItemUid(null);
            }}
            onDeleteCustomWidgetDef={(defId) => {
              onDeleteCustomWidgetDef?.(defId);
              hasInteractedRef.current = true;
              setTabDirection(-1);
              setSelectedItemUid(null);
            }}
            onDeleteDevProject={(projectId, title) => {
              void deleteDevProject(projectId)
                .then(async () => {
                  hasInteractedRef.current = true;
                  setTabDirection(-1);
                  setSelectedItemUid(null);
                  await loadStoreMetadata();
                  emitNotice('ok', `Draft "${title}" deleted.`);
                })
                .catch((err) => {
                  emitNotice('err', err instanceof Error ? err.message : 'Failed to delete draft.');
                });
            }}
            onAdminToggleFeatured={(pubId, nextFeatured) => {
              void setPublishedExtensionFeaturedAdmin(pubId, nextFeatured)
                .then(() => {
                  onRefreshAll();
                  emitNotice('ok', nextFeatured ? 'Marked as Featured.' : 'Removed Featured flag.');
                })
                .catch((err) =>
                  emitNotice('err', formatPublishedExtensionError(err, 'Admin update failed.'))
                );
            }}
            onAdminDeletePublishedExtension={(pubId, displayName) => {
              void deletePublishedExtension(pubId)
                .then(() => {
                  hasInteractedRef.current = true;
                  setTabDirection(-1);
                  setSelectedItemUid(null);
                  onRefreshAll();
                  emitNotice('ok', `「${displayName}」をマーケットプレイスから削除しました。`);
                })
                .catch((err) =>
                  emitNotice('err', formatPublishedExtensionError(err, '削除に失敗しました。'))
                );
            }}
            onOpenReportModal={setReportTarget}
            onOpenCreatorProfile={(uidOrHandle, name) => onOpenCreatorProfile?.(uidOrHandle, name)}
            onReviewsChanged={() => void loadStoreMetadata()}
            onNotice={emitNotice}
          />
        ) : activeTab === 'discover' && !activeCollection ? (
          <MarketplaceDiscoverView
            catalog={catalog}
            collections={collections}
            recommendations={recommendations}
            busyIds={busyIds}
            compareIds={compareIds}
            onSelectItem={handleSelectItem}
            onPrimaryAction={(it) => void handlePrimaryAction(it)}
            onToggleFavorite={handleToggleFavorite}
            onToggleLikeStoreItem={handleToggleLikeStoreItem}
            onToggleCompare={handleToggleCompare}
            onPreviewTheme={onStartPreviewTheme}
            onOpenCreatorProfile={(uidOrHandle, name) => onOpenCreatorProfile?.(uidOrHandle, name)}
            onNavigateTab={handleNavigateTab}
            onOpenCollection={(col) => {
              hasInteractedRef.current = true;
              setTabDirection(1);
              setActiveCollectionId(col.id);
              setFilters(DEFAULT_MARKETPLACE_FILTERS);
            }}
          />
        ) : activeTab === 'library' && !activeCollection ? (
          <MarketplaceLibraryView
            subTab={librarySubTab}
            catalog={catalog}
            devProjects={devProjects}
            recentlyViewedIds={settings.recentlyViewedStoreIds || []}
            busyIds={busyIds}
            compareIds={compareIds}
            onChangeSubTab={setLibrarySubTab}
            onSelectItem={handleSelectItem}
            onPrimaryAction={(it) => void handlePrimaryAction(it)}
            onToggleFavorite={handleToggleFavorite}
            onToggleLikeStoreItem={handleToggleLikeStoreItem}
            onToggleCompare={handleToggleCompare}
            onToggleEnableExtension={(ext, next) => void handleToggleEnableExtension(ext, next)}
            onUninstallItem={(it) => void handleUninstallItem(it)}
            onUpdateAll={(list) => void handleUpdateAll(list)}
            onInstallDevProject={(proj) => void handleInstallDevProject(proj)}
            onPublishInstalledExtension={(it) => void handlePublishInstalledExtension(it)}
            onRegisterCustomWidgetAsExtension={(it) =>
              void handleRegisterCustomWidgetAsExtension(it)
            }
            onClearRecentlyViewed={() => onClearStoreHistory?.()}
            onPreviewTheme={onStartPreviewTheme}
            onOpenCreatorProfile={(uidOrHandle, name) => onOpenCreatorProfile?.(uidOrHandle, name)}
            onOpenZipImport={() => zipInputRef.current?.click()}
            onOpenCustomWidgetCreator={() => setQuickCustomWidgetOpen(true)}
            onOpenDeveloperHub={(sec) => onOpenDeveloperHub(sec)}
          />
        ) : (
          <MarketplaceBrowseView
            mode={activeTab === 'discover' || activeTab === 'library' ? 'search' : activeTab}
            activeCollection={activeCollection}
            catalog={catalog}
            filters={filters}
            searchHistory={searchHistory}
            busyIds={busyIds}
            compareIds={compareIds}
            onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
            onResetFilters={() => setFilters(DEFAULT_MARKETPLACE_FILTERS)}
            onApplySearchSuggestion={(term) => handleSubmitSearch(term)}
            onSelectItem={handleSelectItem}
            onPrimaryAction={(it) => void handlePrimaryAction(it)}
            onToggleFavorite={handleToggleFavorite}
            onToggleLikeStoreItem={handleToggleLikeStoreItem}
            onToggleCompare={handleToggleCompare}
            onPreviewTheme={onStartPreviewTheme}
            onOpenCreatorProfile={(uidOrHandle, name) => onOpenCreatorProfile?.(uidOrHandle, name)}
            onCloseCollection={() => {
              hasInteractedRef.current = true;
              setTabDirection(-1);
              setActiveCollectionId(null);
            }}
            onOpenDeveloperHub={(sec) => onOpenDeveloperHub(sec)}
            onOpenZipImport={() => zipInputRef.current?.click()}
            onOpenThemeImport={() => setThemeImportOpen(true)}
            onOpenCustomWidgetCreator={() => setQuickCustomWidgetOpen(true)}
          />
        )}
          </motion.div>
        </AnimatePresence>
        </div>
      </main>

      {/* Floating Compare Tray */}
      <MarketplaceCompareTray
        items={compareItems}
        onOpenCompare={() => setCompareModalOpen(true)}
        onRemoveItem={(uid) => setCompareIds((prev) => prev.filter((id) => id !== uid))}
        onClearAll={() => setCompareIds([])}
      />

      {/* Pre-Install Verification & Permissions Modal */}
      {displayInstallModalItem && (
        <MarketplaceInstallModal
          open={Boolean(installModalItem)}
          item={displayInstallModalItem}
          installedExtensions={installedExtensions}
          isInstalling={isModalInstalling}
          installError={installError}
          onConfirmInstall={(perms) => void handleConfirmModalInstall(perms)}
          onClose={() => !isModalInstalling && setInstallModalItem(null)}
        />
      )}

      {/* Side-by-Side Comparison Modal */}
      <MarketplaceCompareModal
        open={compareModalOpen && compareItems.length >= 2}
        items={compareItems}
        onClose={() => setCompareModalOpen(false)}
        onSelectItem={handleSelectItem}
        onPrimaryAction={(it) => {
          setCompareModalOpen(false);
          void handlePrimaryAction(it);
        }}
      />

      {/* Report Issue Modal */}
      {displayReportTarget && (
        <MarketplaceReportModal
          open={Boolean(reportTarget)}
          target={displayReportTarget}
          currentUser={user}
          onClose={() => setReportTarget(null)}
          onNotice={emitNotice}
        />
      )}

      {/* Theme JSON Import Modal */}
      <MarketplaceThemeImportModal
        open={themeImportOpen}
        onImportTheme={(t) => {
          onInstallTheme(t);
          onImportTheme(t);
        }}
        onClose={() => setThemeImportOpen(false)}
      />

      {/* Quick Custom Widget Modal */}
      <MarketplaceQuickCustomWidgetModal
        open={quickCustomWidgetOpen}
        onCreateCustomWidget={handleCreateQuickCustomWidget}
        onOpenWidgetStudio={() => onOpenDeveloperHub('widget-studio')}
        onClose={() => setQuickCustomWidgetOpen(false)}
      />

      {/* Edit Published Extension Modal */}
      <EditPublishedExtensionModal
        open={Boolean(editingPublished)}
        extension={editingPublished}
        onClose={() => setEditingPublished(null)}
        onSaved={(msg) => {
          onRefreshAll();
          emitNotice('ok', msg);
        }}
        onDeleted={(_id, msg) => {
          hasInteractedRef.current = true;
          setTabDirection(-1);
          setSelectedItemUid(null);
          onRefreshAll();
          emitNotice('ok', msg);
        }}
        onNotice={emitNotice}
      />
    </motion.div>
    </MotionConfig>
  );
}
