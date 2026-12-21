import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type { EditorRegisteredActions } from './components/CodeEditorPane';
import type { BottomPanelTabId } from './components/BottomPanel';
import type { PaletteCommand } from './components/CommandPalette';
import { OfflineIndicator, PWAUpdateBanner } from './components/PWAInstallButton';
import { ConfirmDialog } from './components/ui';
import { AnimatedModal } from './components/ui/AnimatedOverlay';
import type { IdeActionsContext, PendingAiSelectionInfo } from './components/WidgetsContent';
import { useOnlineStatus } from './hooks/usePWAInstall';

const HomeView = lazy(() => import('./components/HomeView').then((m) => ({ default: m.HomeView })));
const IdeTopBar = lazy(() => import('./components/IdeShellChrome').then((m) => ({ default: m.IdeTopBar })));
const ActivityBarAndSidePanel = lazy(() =>
  import('./components/IdeShellChrome').then((m) => ({ default: m.ActivityBarAndSidePanel }))
);
const IdeStatusBar = lazy(() => import('./components/IdeShellChrome').then((m) => ({ default: m.IdeStatusBar })));
const WidgetWorkspace = lazy(() =>
  import('./components/WidgetWorkspace').then((m) => ({ default: m.WidgetWorkspace }))
);
const WidgetBodyRenderer = lazy(() =>
  import('./components/WidgetsContent').then((m) => ({ default: m.WidgetBodyRenderer }))
);
const BottomPanel = lazy(() => import('./components/BottomPanel').then((m) => ({ default: m.BottomPanel })));
const ConnectionEditorView = lazy(() =>
  import('./components/ConnectionEditorView').then((m) => ({ default: m.ConnectionEditorView }))
);
const WidgetStoreModal = lazy(() =>
  import('./components/WidgetStoreModal').then((m) => ({ default: m.WidgetStoreModal }))
);
const SampleImportModal = lazy(() =>
  import('./components/SampleImportModal').then((m) => ({ default: m.SampleImportModal }))
);
const SaveLayoutPresetModal = lazy(() =>
  import('./components/SaveLayoutPresetModal').then((m) => ({ default: m.SaveLayoutPresetModal }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const SettingsPanel = lazy(() =>
  import('./components/SettingsPanel').then((m) => ({ default: m.SettingsPanel }))
);
const ExtensionMarketplaceView = lazy(() =>
  import('./components/marketplace/ExtensionMarketplaceView').then((m) => ({
    default: m.ExtensionMarketplaceView,
  }))
);
const DeveloperHubView = lazy(() =>
  import('./components/devhub/DeveloperHubView').then((m) => ({ default: m.DeveloperHubView }))
);
const PublicProfileModal = lazy(() =>
  import('./components/PublicProfileModal').then((m) => ({ default: m.PublicProfileModal }))
);
const AiAdminModal = lazy(() =>
  import('./components/AiAdminModal').then((m) => ({ default: m.AiAdminModal }))
);

import type { MarketplaceTab } from './components/marketplace/ExtensionMarketplaceView';
import type { DeveloperHubSection } from './components/devhub/DeveloperHubView';

function FullScreenFallback() {
  return (
    <div
      className="h-dvh w-screen flex items-center justify-center text-xs"
      style={{ backgroundColor: 'var(--yuzu-bg)', color: 'var(--yuzu-text-muted)' }}
    >
      Loading workspace...
    </div>
  );
}

function PanelFallback() {
  return (
    <div
      className="h-full w-full flex items-center justify-center text-xs"
      style={{ color: 'var(--yuzu-text-muted)' }}
    >
      Loading...
    </div>
  );
}
import { getCatalogItem, WIDGET_CATALOG } from './data/catalog';
import {
  buildWorkspaceFromSavedLayout,
  extractSavedSlotsFromWorkspace,
  mapLegacyPresetToLayoutId,
  STANDARD_LAYOUT_PRESETS,
} from './data/layouts';
import { applyThemeToDocument, deriveAccentTokens, resolveEffectiveTheme } from './data/themes';
import {
  AppearanceOverrides,
  BackupPayload,
  ConnectionErrorRecord,
  ConnectionEventType,
  ConnectionExecutionLogEntry,
  ConnectionTemplate,
  CustomWidgetDefinition,
  DefaultLayoutPreset,
  ExecutionRecord,
  GlobalSettings,
  GridPanel,
  ProjectConnectionGraph,
  ProjectData,
  ProjectFile,
  ProjectTemplateKind,
  ProjectType,
  SavedLayoutDefinition,
  TestCaseResult,
  ThemeDefinition,
  TodoItem,
  WidgetInstance,
  WidgetTypeId,
  WorkspaceLayout,
} from './types';

function clearManualThemeColorOverrides(appearance: AppearanceOverrides): AppearanceOverrides {
  return {
    ...appearance,
    accentColor: '',
    backgroundColor: '',
    surfaceColor: '',
    borderColor: '',
    textColor: '',
    sidebarBgColor: '',
    editorBgColor: '',
    terminalBgColor: '',
  };
}
import {
  applyConnectionTemplate,
  countConnectionsForWidget,
  createDefaultConnectionGraph,
  EngineDispatchAction,
  executeConnectionPropagation,
  findMissingWidgetTypesForTemplate,
  removeWidgetAndCleanupConnections,
  syncWidgetTitlesInGraph,
  validateEntireGraph,
} from './utils/connectionEngine';
import {
  addPanelTiled,
  bundleCppSourceForExecution,
  dockNewWidgetIntoTarget,
  DockZone,
  evaluateTestCaseVerdict,
  formatCppCode,
  generateRandomTestInput,
  normalizeJudgeOutput,
  packPanelsTightly,
  RandomInputKind,
  reclaimSpaceOnClose,
  summarizeOverallVerdict,
} from './utils/cppUtils';
import {
  clearAllIndexedDbData,
  createEmptyProject,
  createId,
  DEFAULT_GLOBAL_SETTINGS,
  deleteProjectFromDb,
  loadAllProjects,
  loadGlobalSettings,
  normalizeStartupScreen,
  replaceAllBackupData,
  resolveStartupProjectId,
  saveGlobalSettings,
  saveProjectToDb,
  validateBackupPayload,
} from './utils/storage';
import { matchesShortcut } from './utils/themeUtils';
import { auth } from './firebase';
import { useAuth } from './contexts/AuthContext';
import type { CloudSyncState } from './components/AccountMenu';
import {
  fetchPublishedThemes,
  publishThemeToStore,
  toggleLikePublishedTheme,
  unpublishThemeFromStore,
} from './services/themeStoreService';
import {
  fetchPublishedExtensions,
  HydratedPublishedExtension,
} from './services/extensionStoreService';
import { listExtensionPermissions, listInstalledExtensions } from './extensions/extensionDb';
import { hasRunnablePluginCode } from './extensions/pluginRunnerUtils';
import { ExtensionHostBridge, runPluginWorkflow } from './extensions/runtimeHost';
import type { ExtensionPermissionId, InstalledExtensionRecord } from './extensions/types';
import { validateNewProjectFile } from './utils/projectFileOps';
import {
  clearUserSyncCache,
  deleteUserCloudProject,
  fetchUserCloudProjects,
  fetchUserCloudSettings,
  saveUserCloudProject,
  saveUserCloudSettings,
} from './services/userSyncService';

const PluginSandboxRunner = lazy(() =>
  import('./components/PluginSandboxRunner').then((m) => ({ default: m.PluginSandboxRunner }))
);

type FullScreenPortalState =
  | { view: 'marketplace'; tab: MarketplaceTab; focusId?: string | null }
  | { view: 'devhub'; section: DeveloperHubSection; projectId?: string | null };

function buildStarterIdeProject(s: GlobalSettings): ProjectData {
  const baseProj = createEmptyProject({
    name: 'Main Project',
    description: 'Default IDE workspace project',
    type: 'multi-file',
    icon: 'FolderCode',
    color: '#D97706',
    tags: ['cpp'],
    template: 'hello-world',
    compilerDefaults: {
      standard: s.defaultCppStandard,
      options: s.defaultCompilerOptions,
      cpuTimeLimitSec: s.defaultExecutionTimeoutSec,
      stdin: s.defaultStdin,
    },
    defaultRowHeight: s.defaultWidgetRowHeight,
  });
  const available = [...STANDARD_LAYOUT_PRESETS, ...s.customLayouts];
  const fallbackLayoutId =
    s.defaultLayoutId || mapLegacyPresetToLayoutId(s.defaultLayoutPreset) || 'layout-default';
  const chosenLayout =
    available.find((l) => l.id === fallbackLayoutId) ||
    available.find((l) => l.id === 'layout-default') ||
    STANDARD_LAYOUT_PRESETS[0];
  const workspace = buildWorkspaceFromSavedLayout({
    layout: chosenLayout,
    files: baseProj.files,
    rowHeight: s.defaultWidgetRowHeight,
    headerMode: s.defaultPanelHeaderMode,
    preserveWidgetStates: false,
  });
  return {
    ...baseProj,
    activeLayoutId: chosenLayout.id,
    workspace,
  };
}

export default function App() {
  const { user, authReady, authModalOpen, openAuthModal } = useAuth();
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_GLOBAL_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);
  const [publishedThemes, setPublishedThemes] = useState<ThemeDefinition[]>([]);
  const [isLoadingPublished, setIsLoadingPublished] = useState(false);

  const [publishedExtensions, setPublishedExtensions] = useState<HydratedPublishedExtension[]>([]);
  const [installedExtensions, setInstalledExtensions] = useState<InstalledExtensionRecord[]>([]);
  const [extensionPermissionsMap, setExtensionPermissionsMap] = useState<
    Record<string, ExtensionPermissionId[]>
  >({});
  const [workflowPluginCommands, setWorkflowPluginCommands] = useState<PaletteCommand[]>([]);
  const [runtimePluginCommands, setRuntimePluginCommands] = useState<PaletteCommand[]>([]);
  const allPluginCommandsRef = useRef<PaletteCommand[]>([]);

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [showStore, setShowStore] = useState(false);
  const [showConnectionEditor, setShowConnectionEditor] = useState(false);
  const [fullScreenView, setFullScreenView] = useState<FullScreenPortalState | null>(null);
  const [profileModal, setProfileModal] = useState<{
    open: boolean;
    targetQuery: string | null;
    fallbackAuthor?: { uid?: string; name?: string; photoUrl?: string } | null;
    initialMode: 'profile' | 'edit' | 'directory';
  }>({
    open: false,
    targetQuery: null,
    fallbackAuthor: null,
    initialMode: 'profile',
  });
  const [showGlobalSettings, setShowGlobalSettings] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showSampleImport, setShowSampleImport] = useState(false);
  const [showSaveLayoutModal, setShowSaveLayoutModal] = useState(false);
  const [showAiAdminModal, setShowAiAdminModal] = useState(false);
  const [previewTheme, setPreviewTheme] = useState<ThemeDefinition | null>(null);

  useEffect(() => {
    const onOpenAiAdmin = () => setShowAiAdminModal(true);
    window.addEventListener('yuzu-open-ai-admin', onOpenAiAdmin);
    return () => window.removeEventListener('yuzu-open-ai-admin', onOpenAiAdmin);
  }, []);

  const [settingsPanelWidgetId, setSettingsPanelWidgetId] = useState<string | null>(null);
  const [showWidgetSettingsPanel, setShowWidgetSettingsPanel] = useState(false);

  const [bottomPanelOpen, setBottomPanelOpen] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('yuzucode-bottom-panel-open');
      if (saved === 'true') return true;
      if (saved === 'false') return false;
      return false;
    } catch {
      return false;
    }
  });
  const [bottomPanelTab, setBottomPanelTab] = useState<BottomPanelTabId>('terminal');
  const [bottomPanelMounted, setBottomPanelMounted] = useState<boolean>(bottomPanelOpen);
  const [bottomPanelHeight, setBottomPanelHeight] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('yuzucode-bottom-panel-height'));
      return Number.isFinite(saved) && saved >= 140 && saved <= 540 ? saved : 196;
    } catch {
      return 196;
    }
  });

  useEffect(() => {
    if (bottomPanelOpen) setBottomPanelMounted(true);
    try {
      window.localStorage.setItem('yuzucode-bottom-panel-open', String(bottomPanelOpen));
    } catch {
      // ignore
    }
  }, [bottomPanelOpen]);

  useEffect(() => {
    try {
      window.localStorage.setItem('yuzucode-bottom-panel-height', String(bottomPanelHeight));
    } catch {
      // ignore
    }
  }, [bottomPanelHeight]);

  const [executionPhase, setExecutionPhase] = useState<'idle' | 'compiling' | 'running'>('idle');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const cursorPositionRef = useRef<{ line: number; col: number }>({ line: 1, col: 1 });
  const cursorListenersRef = useRef<Set<(pos: { line: number; col: number }) => void>>(new Set());
  const handleCursorPositionChange = useCallback((line: number, col: number) => {
    const next = { line, col };
    cursorPositionRef.current = next;
    for (const listener of cursorListenersRef.current) {
      listener(next);
    }
  }, []);
  const subscribeCursorPosition = useCallback(
    (listener: (pos: { line: number; col: number }) => void) => {
      listener(cursorPositionRef.current);
      cursorListenersRef.current.add(listener);
      return () => {
        cursorListenersRef.current.delete(listener);
      };
    },
    []
  );
  const [pendingAiSelection, setPendingAiSelection] = useState<PendingAiSelectionInfo | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pendingImportBackup, setPendingImportBackup] = useState<BackupPayload | null>(null);
  const [importError, setImportError] = useState('');
  const [pendingAccountSwitch, setPendingAccountSwitch] = useState<{
    uid: string;
    localProjectCount: number;
    cloudProjectCount: number;
  } | null>(null);
  const accountSwitchDecisionRef = useRef<{ uid: string; action: 'merge' | 'discard' } | null>(null);

  const openedModalsRef = useRef({
    store: false,
    sampleImport: false,
    saveLayout: false,
    commandPalette: false,
    globalSettings: false,
    profile: false,
    aiAdmin: false,
  });
  if (showStore) openedModalsRef.current.store = true;
  if (showSampleImport) openedModalsRef.current.sampleImport = true;
  if (showSaveLayoutModal) openedModalsRef.current.saveLayout = true;
  if (showCommandPalette) openedModalsRef.current.commandPalette = true;
  if (showGlobalSettings) openedModalsRef.current.globalSettings = true;
  if (profileModal.open) openedModalsRef.current.profile = true;
  if (showAiAdminModal) openedModalsRef.current.aiAdmin = true;

  const lastAccountSwitchRef = useRef<{
    uid: string;
    localProjectCount: number;
    cloudProjectCount: number;
  } | null>(null);
  if (pendingAccountSwitch) lastAccountSwitchRef.current = pendingAccountSwitch;
  const displayAccountSwitch = pendingAccountSwitch ?? lastAccountSwitchRef.current;

  const lastImportBackupRef = useRef<BackupPayload | null>(null);
  if (pendingImportBackup) lastImportBackupRef.current = pendingImportBackup;
  const displayImportBackup = pendingImportBackup ?? lastImportBackupRef.current;

  // Connection System runtime state
  const [connectionNodeInputs, setConnectionNodeInputs] = useState<Record<string, Record<string, unknown>>>({});
  const [connectionNodeOutputs, setConnectionNodeOutputs] = useState<Record<string, Record<string, unknown>>>({});
  const [connectionLogs, setConnectionLogs] = useState<ConnectionExecutionLogEntry[]>([]);
  const [connectionErrors, setConnectionErrors] = useState<ConnectionErrorRecord[]>([]);
  const [pendingDeleteWidgetConfirm, setPendingDeleteWidgetConfirm] = useState<{
    widgetId: string;
    title: string;
    count: number;
  } | null>(null);
  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncState>('idle');
  const [lastCloudSyncedAt, setLastCloudSyncedAt] = useState<number | null>(null);
  const [cloudHydrateAttempt, setCloudHydrateAttempt] = useState(0);
  const isOnline = useOnlineStatus();

  const editorActionsRef = useRef<Record<string, EditorRegisteredActions>>({});
  const autosaveTimerRef = useRef<number | null>(null);
  const dirtyProjectRef = useRef<ProjectData | null>(null);
  const activeExecAbortRef = useRef<AbortController | null>(null);
  const pendingScrollRef = useRef<{ fileId: string; line: number; col?: number } | null>(null);
  const activeProjectRef = useRef<ProjectData | null>(null);
  const connectionInputsRef = useRef<Record<string, Record<string, unknown>>>({});
  const connectionOutputsRef = useRef<Record<string, Record<string, unknown>>>({});
  const executionPhaseRef = useRef<'idle' | 'compiling' | 'running'>('idle');
  const lastAutomatedRunAtRef = useRef<number>(0);
  const runActiveCodeRef = useRef<((customStdin?: string, compileOnly?: boolean) => Promise<ExecutionRecord | null>) | null>(null);
  const runAllTestCasesRef = useRef<((singleIndex?: number) => Promise<void>) | null>(null);
  const emitWidgetTypeSignalsRef = useRef<
    ((widgetTypes: WidgetTypeId[], portId: string, payload: unknown, eventType?: ConnectionEventType) => void) | null
  >(null);
  const emitWidgetSignalRef = useRef<
    ((widgetId: string, portId: string, payload: unknown, eventType?: ConnectionEventType) => void) | null
  >(null);
  const effectiveThemeDefRef = useRef<ThemeDefinition | null>(null);

  const cloudSyncedUidRef = useRef<string | null>(null);
  const lastSyncedSettingsHashRef = useRef<string>('');
  const lastSyncedProjectHashRef = useRef<Map<string, string>>(new Map());
  const lastCheckedProjectObjRef = useRef<Map<string, ProjectData>>(new Map());
  const settingsSyncTimerRef = useRef<number | null>(null);
  const projectSyncTimersRef = useRef<Map<string, number>>(new Map());
  const flushProjectSaveRef = useRef<(() => Promise<void>) | null>(null);
  const formatFileByIdRef = useRef<((fileId: string) => void) | null>(null);
  const latestSettingsRef = useRef<GlobalSettings>(settings);
  latestSettingsRef.current = settings;
  const latestProjectsRef = useRef<ProjectData[]>(projects);
  latestProjectsRef.current = projects;
  const installedExtensionsRef = useRef<InstalledExtensionRecord[]>(installedExtensions);
  installedExtensionsRef.current = installedExtensions;
  const extensionPermissionsMapRef = useRef<Record<string, ExtensionPermissionId[]>>(extensionPermissionsMap);
  extensionPermissionsMapRef.current = extensionPermissionsMap;
  const pendingMarketplaceRef = useRef<{ tab: MarketplaceTab; focusId?: string | null } | null>(null);
  const userNavigatedHomeRef = useRef(false);
  const startupIdeHandledRef = useRef(false);

  const showNotice = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  const openMyProfile = useCallback(() => {
    if (!user) {
      setProfileModal({
        open: true,
        targetQuery: null,
        fallbackAuthor: null,
        initialMode: 'directory',
      });
      return;
    }
    setProfileModal({
      open: true,
      targetQuery: user.uid,
      fallbackAuthor: {
        uid: user.uid,
        name: user.displayName || undefined,
        photoUrl: user.photoURL || undefined,
      },
      initialMode: 'profile',
    });
  }, [user]);

  const openCreatorsDirectory = useCallback(() => {
    setProfileModal({
      open: true,
      targetQuery: null,
      fallbackAuthor: null,
      initialMode: 'directory',
    });
  }, []);

  const openCreatorProfile = useCallback(
    (authorUid: string, fallbackName?: string, fallbackPhotoUrl?: string) => {
      setProfileModal({
        open: true,
        targetQuery: authorUid,
        fallbackAuthor: { uid: authorUid, name: fallbackName, photoUrl: fallbackPhotoUrl },
        initialMode: 'profile',
      });
    },
    []
  );

  const closeProfileModal = useCallback(() => {
    setProfileModal((prev) => ({ ...prev, open: false }));
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('u') || url.searchParams.has('profile')) {
        url.searchParams.delete('u');
        url.searchParams.delete('profile');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // ignore URL cleanup errors
    }
  }, []);

  const syncPortalQueryToUrl = useCallback((next: FullScreenPortalState | null) => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      url.searchParams.delete('tab');
      url.searchParams.delete('ext');
      url.searchParams.delete('section');
      url.searchParams.delete('project');
      if (next?.view === 'marketplace') {
        url.searchParams.set('view', 'marketplace');
        if (next.tab && next.tab !== 'discover') url.searchParams.set('tab', next.tab);
        if (next.focusId) url.searchParams.set('ext', next.focusId);
      } else if (next?.view === 'devhub') {
        url.searchParams.set('view', 'devhub');
        if (next.section && next.section !== 'overview') url.searchParams.set('section', next.section);
        if (next.projectId) url.searchParams.set('project', next.projectId);
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // ignore URL update errors
    }
  }, []);

  const openMarketplaceView = useCallback(
    (tab: MarketplaceTab = 'discover', focusId?: string | null) => {
      if (!user) {
        pendingMarketplaceRef.current = { tab, focusId: focusId || null };
        showNotice('err', 'Please sign in to open the Marketplace.');
        openAuthModal('signin');
        return;
      }
      pendingMarketplaceRef.current = null;
      const next: FullScreenPortalState = { view: 'marketplace', tab, focusId: focusId || null };
      setFullScreenView(next);
      syncPortalQueryToUrl(next);
    },
    [openAuthModal, showNotice, syncPortalQueryToUrl, user]
  );

  const openDeveloperHubView = useCallback(
    (section: DeveloperHubSection = 'overview', projectId?: string | null) => {
      const next: FullScreenPortalState = { view: 'devhub', section, projectId: projectId || null };
      setFullScreenView(next);
      syncPortalQueryToUrl(next);
    },
    [syncPortalQueryToUrl]
  );

  const closeFullScreenView = useCallback(() => {
    setFullScreenView(null);
    syncPortalQueryToUrl(null);
  }, [syncPortalQueryToUrl]);

  useEffect(() => {
    const checkUrlQueries = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const target = params.get('u') || params.get('profile');
        if (target && target.trim()) {
          setProfileModal({
            open: true,
            targetQuery: target.trim(),
            fallbackAuthor: null,
            initialMode: 'profile',
          });
        }
        const viewParam = params.get('view');
        if (viewParam === 'marketplace') {
          const tabParam = (params.get('tab') as MarketplaceTab | null) || 'discover';
          const extParam = params.get('ext');
          if (authReady && !user) {
            pendingMarketplaceRef.current = { tab: tabParam, focusId: extParam };
            setFullScreenView(null);
            syncPortalQueryToUrl(null);
            showNotice('err', 'Sign in is required to open the Marketplace.');
            openAuthModal('signin');
          } else {
            setFullScreenView({ view: 'marketplace', tab: tabParam, focusId: extParam });
          }
        } else if (viewParam === 'devhub') {
          const secParam = (params.get('section') as DeveloperHubSection | null) || 'overview';
          const projParam = params.get('project');
          setFullScreenView({ view: 'devhub', section: secParam, projectId: projParam });
        }
      } catch {
        // ignore URL parse errors
      }
    };
    checkUrlQueries();
    window.addEventListener('popstate', checkUrlQueries);
    return () => window.removeEventListener('popstate', checkUrlQueries);
  }, [authReady, openAuthModal, showNotice, syncPortalQueryToUrl, user]);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      if (fullScreenView?.view === 'marketplace') {
        pendingMarketplaceRef.current = {
          tab: fullScreenView.tab,
          focusId: fullScreenView.focusId || null,
        };
        setFullScreenView(null);
        syncPortalQueryToUrl(null);
        showNotice('err', 'Sign in is required to open the Marketplace.');
        openAuthModal('signin');
        return;
      }
      if (!authModalOpen) {
        pendingMarketplaceRef.current = null;
      }
      return;
    }
    if (pendingMarketplaceRef.current) {
      const pending = pendingMarketplaceRef.current;
      pendingMarketplaceRef.current = null;
      const next: FullScreenPortalState = {
        view: 'marketplace',
        tab: pending.tab,
        focusId: pending.focusId || null,
      };
      setFullScreenView(next);
      syncPortalQueryToUrl(next);
    }
  }, [authModalOpen, authReady, fullScreenView, openAuthModal, showNotice, syncPortalQueryToUrl, user]);

  // Load projects & settings from IndexedDB on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [loadedProjects, loadedSettings] = await Promise.all([
          loadAllProjects(),
          loadGlobalSettings(),
        ]);
        if (!mounted) return;
        setProjects(loadedProjects);
        setSettings(loadedSettings);
        const startupProjectId = !userNavigatedHomeRef.current
          ? resolveStartupProjectId(loadedProjects, loadedSettings)
          : null;
        if (startupProjectId) {
          setActiveProjectId(startupProjectId);
        }
      } catch (err: unknown) {
        showNotice('err', err instanceof Error ? err.message : 'Failed to load data from IndexedDB.');
      } finally {
        if (mounted) setIsLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [showNotice]);

  // Hydrate and synchronize per-account settings (themes, layouts, connection templates) and projects
  useEffect(() => {
    if (!isLoaded) return;

    const uid = user && user.emailVerified ? user.uid : null;
    if (!uid) {
      cloudSyncedUidRef.current = null;
      lastSyncedSettingsHashRef.current = '';
      lastSyncedProjectHashRef.current.clear();
      lastCheckedProjectObjRef.current.clear();
      setPendingAccountSwitch(null);
      if (settingsSyncTimerRef.current) {
        window.clearTimeout(settingsSyncTimerRef.current);
        settingsSyncTimerRef.current = null;
      }
      for (const timer of projectSyncTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      projectSyncTimersRef.current.clear();
      setCloudSyncState('idle');
      return;
    }

    if (!isOnline) {
      cloudSyncedUidRef.current = null;
      setCloudSyncState('offline');
      return;
    }

    let cancelled = false;
    cloudSyncedUidRef.current = null;
    setCloudSyncState('syncing');

    const LAST_CLOUD_UID_KEY = 'yuzucode_last_cloud_uid';
    let lastCloudUid: string | null = null;
    try {
      lastCloudUid = window.localStorage.getItem(LAST_CLOUD_UID_KEY);
    } catch {
      lastCloudUid = null;
    }
    const isSameOrGuestAccount = !lastCloudUid || lastCloudUid === uid;

    (async () => {
      try {
        const [cloudSettings, cloudProjects] = await Promise.all([
          fetchUserCloudSettings(uid),
          fetchUserCloudProjects(uid),
        ]);
        if (cancelled) return;

        const localSettings = latestSettingsRef.current;
        const localProjects = latestProjectsRef.current;

        const switchDecision =
          accountSwitchDecisionRef.current?.uid === uid ? accountSwitchDecisionRef.current.action : null;

        if (!isSameOrGuestAccount && localProjects.length > 0 && !switchDecision) {
          setPendingAccountSwitch({
            uid,
            localProjectCount: localProjects.length,
            cloudProjectCount: cloudProjects.length,
          });
          setCloudSyncState('idle');
          return;
        }
        accountSwitchDecisionRef.current = null;
        setPendingAccountSwitch(null);

        const shouldMergeLocal = isSameOrGuestAccount || switchDecision === 'merge';

        const mergeById = <T extends { id: string }>(primary: T[], secondary: T[]): T[] => {
          const map = new Map<string, T>();
          for (const item of primary) map.set(item.id, item);
          for (const item of secondary) {
            if (!map.has(item.id)) map.set(item.id, item);
          }
          return Array.from(map.values());
        };

        let nextSettings: GlobalSettings;
        let shouldUploadSettings = false;
        if (!shouldMergeLocal) {
          nextSettings = cloudSettings || DEFAULT_GLOBAL_SETTINGS;
          shouldUploadSettings = !cloudSettings;
        } else if (!cloudSettings) {
          nextSettings = localSettings;
          shouldUploadSettings = true;
        } else {
          const mergedCustomThemes = mergeById(cloudSettings.customThemes, localSettings.customThemes);
          const mergedCommunityThemes = mergeById(cloudSettings.communityThemes, localSettings.communityThemes);
          const mergedCustomLayouts = mergeById(cloudSettings.customLayouts, localSettings.customLayouts);
          const mergedCustomWidgets = mergeById(cloudSettings.customWidgetDefs, localSettings.customWidgetDefs);
          const mergedConnectionTemplates = mergeById(
            cloudSettings.connectionTemplates || [],
            localSettings.connectionTemplates || []
          );
          const mergedInstalledThemes = Array.from(
            new Set([...cloudSettings.installedThemeIds, ...localSettings.installedThemeIds])
          );
          const mergedFavoriteExtensions = Array.from(
            new Set([
              ...(cloudSettings.favoriteExtensionIds || []),
              ...(localSettings.favoriteExtensionIds || []),
            ])
          ).slice(0, 150);
          const mergedRecentStore = Array.from(
            new Set([
              ...(localSettings.recentlyViewedStoreIds || []),
              ...(cloudSettings.recentlyViewedStoreIds || []),
            ])
          ).slice(0, 40);

          nextSettings = {
            ...cloudSettings,
            customThemes: mergedCustomThemes,
            communityThemes: mergedCommunityThemes,
            customLayouts: mergedCustomLayouts,
            customWidgetDefs: mergedCustomWidgets,
            connectionTemplates: mergedConnectionTemplates,
            installedThemeIds: mergedInstalledThemes,
            favoriteExtensionIds: mergedFavoriteExtensions,
            recentlyViewedStoreIds: mergedRecentStore,
          };

          shouldUploadSettings = JSON.stringify(nextSettings) !== JSON.stringify(cloudSettings);
        }

        let nextProjects: ProjectData[];
        const projectsToUpload: ProjectData[] = [];
        let truncatedBeyondCap = false;
        if (!shouldMergeLocal) {
          nextProjects = cloudProjects;
        } else {
          const cloudMap = new Map(cloudProjects.map((p) => [p.id, p]));
          const mergedMap = new Map(cloudProjects.map((p) => [p.id, p]));
          for (const lp of localProjects) {
            const cp = cloudMap.get(lp.id);
            if (!cp) {
              mergedMap.set(lp.id, lp);
              projectsToUpload.push(lp);
            } else if ((lp.updatedAt || 0) > (cp.updatedAt || 0)) {
              mergedMap.set(lp.id, lp);
              projectsToUpload.push(lp);
            }
          }
          const sortedMerged = Array.from(mergedMap.values()).sort(
            (a, b) => (b.lastOpenedAt || b.updatedAt || 0) - (a.lastOpenedAt || a.updatedAt || 0)
          );
          if (sortedMerged.length > 50) {
            truncatedBeyondCap = true;
          }
          nextProjects = sortedMerged.slice(0, 50);
        }

        await replaceAllBackupData({
          app: 'YuzuCode',
          version: 3,
          exportedAt: Date.now(),
          settings: nextSettings,
          projects: nextProjects,
        });
        if (cancelled) return;

        setSettings(nextSettings);
        setProjects(nextProjects);
        setActiveProjectId((currActiveId) => {
          if (currActiveId && nextProjects.some((p) => p.id === currActiveId && p.trashedAt === null)) {
            return currActiveId;
          }
          if (!userNavigatedHomeRef.current) {
            const startupProjectId = resolveStartupProjectId(nextProjects, nextSettings);
            if (startupProjectId) {
              return startupProjectId;
            }
          }
          return null;
        });

        if (shouldUploadSettings) {
          await saveUserCloudSettings(uid, nextSettings);
        }
        const nextIds = new Set(nextProjects.map((p) => p.id));
        for (const proj of projectsToUpload) {
          if (nextIds.has(proj.id)) {
            await saveUserCloudProject(uid, proj);
          }
        }
        if (cancelled) return;

        lastSyncedSettingsHashRef.current = JSON.stringify(nextSettings);
        const projHashes = new Map<string, string>();
        const projObjs = new Map<string, ProjectData>();
        for (const p of nextProjects) {
          projHashes.set(p.id, JSON.stringify(p));
          projObjs.set(p.id, p);
        }
        lastSyncedProjectHashRef.current = projHashes;
        lastCheckedProjectObjRef.current = projObjs;

        try {
          window.localStorage.setItem(LAST_CLOUD_UID_KEY, uid);
        } catch {
          // ignore localStorage write errors
        }
        cloudSyncedUidRef.current = uid;
        setCloudSyncState('synced');
        setLastCloudSyncedAt(Date.now());
        if (truncatedBeyondCap) {
          showNotice('err', 'Account sync keeps up to 50 recent projects. Export older projects as JSON backups.');
        }
      } catch (err: unknown) {
        if (!cancelled) {
          console.error('Account cloud sync hydration failed:', err);
          setCloudSyncState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isOnline, cloudHydrateAttempt, user?.uid, user?.emailVerified, showNotice]);

  // Debounced cloud sync for global settings (themes, custom layouts, connection templates, shortcuts)
  useEffect(() => {
    const uid = user && user.emailVerified ? user.uid : null;
    if (!uid || cloudSyncedUidRef.current !== uid) return;

    const serialized = JSON.stringify(settings);
    if (serialized === lastSyncedSettingsHashRef.current) return;

    if (!isOnline) {
      setCloudSyncState('offline');
      return;
    }

    if (settingsSyncTimerRef.current) {
      window.clearTimeout(settingsSyncTimerRef.current);
    }
    setCloudSyncState('syncing');
    settingsSyncTimerRef.current = window.setTimeout(() => {
      settingsSyncTimerRef.current = null;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setCloudSyncState('offline');
        return;
      }
      const latest = latestSettingsRef.current;
      const latestSerialized = JSON.stringify(latest);
      if (latestSerialized === lastSyncedSettingsHashRef.current) {
        setCloudSyncState('synced');
        return;
      }
      void saveUserCloudSettings(uid, latest)
        .then(() => {
          lastSyncedSettingsHashRef.current = latestSerialized;
          setCloudSyncState('synced');
          setLastCloudSyncedAt(Date.now());
        })
        .catch((err) => {
          console.error('Cloud settings sync failed:', err);
          setCloudSyncState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
        });
    }, 2000);

    return () => {
      if (settingsSyncTimerRef.current) {
        window.clearTimeout(settingsSyncTimerRef.current);
        settingsSyncTimerRef.current = null;
      }
    };
  }, [settings, isOnline, user?.uid, user?.emailVerified]);

  // Debounced cloud sync per modified project (uses O(1) object-ref check on keystrokes; JSON diff runs inside debounce)
  useEffect(() => {
    const uid = user && user.emailVerified ? user.uid : null;
    if (!uid || cloudSyncedUidRef.current !== uid) return;

    if (projects.length > 50) {
      // Only top 50 recent projects are synced to Firestore per account
    }

    for (const proj of projects.slice(0, 50)) {
      if (lastCheckedProjectObjRef.current.get(proj.id) === proj) continue;
      lastCheckedProjectObjRef.current.set(proj.id, proj);

      if (!isOnline) {
        setCloudSyncState('offline');
        continue;
      }

      const existingTimer = projectSyncTimersRef.current.get(proj.id);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
      }
      setCloudSyncState('syncing');

      const projId = proj.id;
      const timer = window.setTimeout(() => {
        projectSyncTimersRef.current.delete(projId);
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setCloudSyncState('offline');
          return;
        }
        const latestProj = latestProjectsRef.current.find((p) => p.id === projId);
        if (!latestProj) return;
        const latestSerialized = JSON.stringify(latestProj);
        if (lastSyncedProjectHashRef.current.get(projId) === latestSerialized) {
          if (projectSyncTimersRef.current.size === 0) {
            setCloudSyncState('synced');
          }
          return;
        }

        void saveUserCloudProject(uid, latestProj)
          .then(() => {
            lastSyncedProjectHashRef.current.set(projId, latestSerialized);
            lastCheckedProjectObjRef.current.set(projId, latestProj);
            setCloudSyncState('synced');
            setLastCloudSyncedAt(Date.now());
          })
          .catch((err) => {
            console.error(`Cloud project sync failed (${projId}):`, err);
            setCloudSyncState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
          });
      }, 2000);

      projectSyncTimersRef.current.set(projId, timer);
    }
  }, [projects, isOnline, user?.uid, user?.emailVerified]);

  const handleSyncNow = useCallback(async (silent = false) => {
    if (!user || !user.emailVerified) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setCloudSyncState('offline');
      if (!silent) {
        showNotice('err', 'You are offline. Changes are saved locally and will sync when back online.');
      }
      return;
    }
    const uid = user.uid;
    if (cloudSyncedUidRef.current !== uid) {
      setCloudHydrateAttempt((n) => n + 1);
      return;
    }
    setCloudSyncState('syncing');
    try {
      if (settingsSyncTimerRef.current) {
        window.clearTimeout(settingsSyncTimerRef.current);
        settingsSyncTimerRef.current = null;
      }
      for (const timer of projectSyncTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      projectSyncTimersRef.current.clear();

      let uploadedCount = 0;
      const currSettings = latestSettingsRef.current;
      const currSettingsJson = JSON.stringify(currSettings);
      if (currSettingsJson !== lastSyncedSettingsHashRef.current) {
        await saveUserCloudSettings(uid, currSettings);
        lastSyncedSettingsHashRef.current = currSettingsJson;
        uploadedCount += 1;
      }

      for (const p of latestProjectsRef.current.slice(0, 50)) {
        const pJson = JSON.stringify(p);
        if (lastSyncedProjectHashRef.current.get(p.id) !== pJson) {
          await saveUserCloudProject(uid, p);
          lastSyncedProjectHashRef.current.set(p.id, pJson);
          uploadedCount += 1;
        }
      }

      cloudSyncedUidRef.current = uid;
      setCloudSyncState('synced');
      setLastCloudSyncedAt(Date.now());
      if (!silent) {
        showNotice('ok', 'Workspace layouts, themes, connections, and projects synced to your account.');
      } else if (uploadedCount > 0) {
        showNotice('ok', 'Back online — queued workspace changes synced to your account.');
      }
    } catch (err: unknown) {
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      setCloudSyncState(offline ? 'offline' : 'error');
      if (!silent) {
        showNotice(
          'err',
          offline
            ? 'Connection lost. Changes stay saved locally and will sync automatically.'
            : `Cloud sync failed: ${err instanceof Error ? err.message : 'Unknown error'}`
        );
      }
    }
  }, [user, showNotice]);

  // Automatically flush queued cloud sync changes when connectivity returns
  const wasOnlineRef = useRef(isOnline);
  useEffect(() => {
    const wasOnline = wasOnlineRef.current;
    wasOnlineRef.current = isOnline;
    if (!isOnline) {
      if (user && user.emailVerified) {
        setCloudSyncState('offline');
      }
      return;
    }
    if (!wasOnline && user && user.emailVerified) {
      void handleSyncNow(true);
    }
  }, [isOnline, user?.uid, user?.emailVerified, handleSyncNow]);

  const refreshLocalExtensions = useCallback(async () => {
    try {
      const [installedList, permRecords] = await Promise.all([
        listInstalledExtensions(),
        listExtensionPermissions(),
      ]);
      setInstalledExtensions(installedList);
      const map: Record<string, ExtensionPermissionId[]> = {};
      for (const rec of permRecords) {
        map[rec.extensionId] = rec.granted;
      }
      setExtensionPermissionsMap(map);
    } catch {
      // ignore extension IndexedDB errors on startup
    }
  }, []);

  useEffect(() => {
    void refreshLocalExtensions();
    const onExtChanged = () => void refreshLocalExtensions();
    window.addEventListener('yuzu-extensions-changed', onExtChanged);
    return () => window.removeEventListener('yuzu-extensions-changed', onExtChanged);
  }, [refreshLocalExtensions]);

  const refreshPublishedThemes = useCallback(
    async (silent = false) => {
      setIsLoadingPublished(true);
      try {
        const [themeList, extList] = await Promise.all([
          fetchPublishedThemes(),
          fetchPublishedExtensions(user?.uid).catch(() => [] as HydratedPublishedExtension[]),
        ]);
        setPublishedThemes(themeList);
        setPublishedExtensions(extList);
      } catch (err: unknown) {
        if (!silent) {
          showNotice('err', err instanceof Error ? err.message : 'Failed to load published items.');
        }
      } finally {
        setIsLoadingPublished(false);
      }
    },
    [showNotice, user?.uid]
  );

  useEffect(() => {
    void refreshPublishedThemes(true);
  }, [refreshPublishedThemes]);

  const extensionThemes = useMemo<ThemeDefinition[]>(() => {
    const byId = new Map<string, ThemeDefinition>();
    const pushExtTheme = (params: {
      id: string;
      name: string;
      author: string;
      authorUid?: string;
      description: string;
      version: string;
      updatedAt: string;
      tags: string[];
      likeCount?: number;
      tdColors?: Partial<ThemeDefinition['colors']>;
      tdTone?: ThemeDefinition['tone'];
      files?: Record<string, { content: string }>;
    }) => {
      let rawColors = params.tdColors;
      let rawTone = params.tdTone;
      if ((!rawColors || typeof rawColors !== 'object') && params.files?.['theme.json']?.content) {
        try {
          const parsed = JSON.parse(params.files['theme.json'].content) as {
            baseTone?: ThemeDefinition['tone'];
            tone?: ThemeDefinition['tone'];
            colors?: Partial<ThemeDefinition['colors']>;
          };
          if (parsed && typeof parsed === 'object') {
            if (parsed.colors && typeof parsed.colors === 'object') rawColors = parsed.colors;
            if (!rawTone && (parsed.baseTone || parsed.tone)) rawTone = parsed.baseTone || parsed.tone;
          }
        } catch {
          // ignore malformed theme.json
        }
      }
      if (!rawColors || typeof rawColors !== 'object' || !rawColors.accent) return;
      const tdTone: ThemeDefinition['tone'] =
        rawTone === 'light' || rawTone === 'dark' || rawTone === 'colorful' ? rawTone : 'dark';
      const accentTokens = deriveAccentTokens(rawColors.accent);
      byId.set(params.id, {
        id: params.id,
        name: params.name,
        author: params.author || 'Extension Author',
        authorUid: params.authorUid,
        description: params.description || 'Extension theme package.',
        tone: tdTone,
        origin: 'community',
        version: params.version || '1.0.0',
        updatedAt: params.updatedAt,
        tags: params.tags.length ? params.tags : ['extension', tdTone],
        likeCount: params.likeCount,
        colors: {
          ...(rawColors as ThemeDefinition['colors']),
          accentHover: rawColors.accentHover || rawColors.accent,
          accentSoft: rawColors.accentSoft || accentTokens?.accentSoft || 'rgba(217, 119, 6, 0.14)',
          accentText: rawColors.accentText || accentTokens?.accentText || '#ffffff',
        },
      });
    };

    for (const pub of publishedExtensions) {
      if (pub.kind !== 'theme' || pub.status !== 'published') continue;
      pushExtTheme({
        id: pub.extensionId,
        name: pub.displayName || pub.name,
        author: pub.author,
        authorUid: pub.authorUid,
        description: pub.description,
        version: pub.version,
        updatedAt: pub.updatedAt,
        tags: pub.tags || [],
        likeCount: pub.likeCount,
        tdColors: pub.themeDoc?.colors || pub.manifest.theme?.colors,
        tdTone: pub.themeDoc?.baseTone || pub.manifest.theme?.tone,
        files: pub.filesMap,
      });
    }

    for (const ext of installedExtensions) {
      if (ext.kind !== 'theme' || !ext.enabled) continue;
      pushExtTheme({
        id: ext.id,
        name: ext.manifest.displayName || ext.manifest.name,
        author: ext.manifest.author || 'Extension Author',
        authorUid: ext.authorUid || ext.manifest.authorUid,
        description: ext.manifest.description || 'Extension theme package.',
        version: ext.installedVersion || ext.manifest.version || '1.0.0',
        updatedAt: new Date(ext.updatedAt || Date.now()).toISOString().slice(0, 10),
        tags: ext.manifest.tags || [],
        tdColors: ext.themeDoc?.colors || ext.manifest.theme?.colors,
        tdTone: ext.themeDoc?.baseTone || ext.manifest.theme?.tone,
        files: ext.files,
      });
    }

    return Array.from(byId.values());
  }, [publishedExtensions, installedExtensions]);

  const installedExtensionWidgets = useMemo(
    () => installedExtensions.filter((ext) => ext.kind === 'widget' && ext.enabled),
    [installedExtensions]
  );

  const effectiveThemeDef = useMemo(
    () =>
      previewTheme ||
      resolveEffectiveTheme(settings.theme, settings, publishedThemes, extensionThemes),
    [previewTheme, settings, publishedThemes, extensionThemes]
  );
  effectiveThemeDefRef.current = effectiveThemeDef;

  // Apply active or live-preview theme + appearance overrides to documentElement
  useEffect(() => {
    applyThemeToDocument(effectiveThemeDef, settings.appearance);
    window.dispatchEvent(
      new CustomEvent('yuzu-extension-host-event', {
        detail: {
          eventName: 'theme.changed',
          payload: {
            themeId: effectiveThemeDef.id,
            name: effectiveThemeDef.name,
            tone: effectiveThemeDef.tone,
            colors: effectiveThemeDef.colors,
          },
        },
      })
    );
  }, [effectiveThemeDef, settings.appearance]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId && p.trashedAt === null) || null,
    [projects, activeProjectId]
  );
  activeProjectRef.current = activeProject;
  executionPhaseRef.current = executionPhase;

  // Lock page-level scrolling while inside an open project workspace
  const isInProjectWorkspace = Boolean(activeProject && !fullScreenView);
  useEffect(() => {
    if (!isInProjectWorkspace) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';
    window.scrollTo(0, 0);

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isInProjectWorkspace]);

  // Persist global settings immediately when changed
  const updateGlobalSettings = useCallback(
    (updater: (prev: GlobalSettings) => GlobalSettings) => {
      setSettings((prev) => {
        const next = updater(prev);
        void saveGlobalSettings(next).catch((err) => {
          showNotice('err', `Failed to save settings: ${err instanceof Error ? err.message : 'Unknown error'}`);
        });
        return next;
      });
    },
    [showNotice]
  );

  const allAvailableLayouts = useMemo(
    () => [...STANDARD_LAYOUT_PRESETS, ...settings.customLayouts],
    [settings.customLayouts]
  );

  // If startup screen is configured to open IDE directly, ensure an active project opens even if none existed yet
  useEffect(() => {
    if (!isLoaded || !authReady) return;
    const expectsCloudHydrate = Boolean(user && user.emailVerified && isOnline);
    if (expectsCloudHydrate && cloudSyncState !== 'synced' && cloudSyncState !== 'error') {
      return;
    }
    if (startupIdeHandledRef.current) return;
    startupIdeHandledRef.current = true;
    if (userNavigatedHomeRef.current || activeProjectRef.current) return;

    const currentSettings = latestSettingsRef.current;
    if (normalizeStartupScreen(currentSettings.startupScreen) !== 'ide') return;

    const currentProjects = latestProjectsRef.current;
    const resolvedId = resolveStartupProjectId(currentProjects, currentSettings);
    if (resolvedId) {
      setActiveProjectId(resolvedId);
      if (currentSettings.lastActiveProjectId !== resolvedId) {
        updateGlobalSettings((s) => ({ ...s, lastActiveProjectId: resolvedId }));
      }
      return;
    }

    const starter = buildStarterIdeProject(currentSettings);
    setProjects((prev) => [starter, ...prev]);
    setActiveProjectId(starter.id);
    updateGlobalSettings((s) => ({ ...s, lastActiveProjectId: starter.id }));
    void saveProjectToDb(starter).catch(() => undefined);
  }, [authReady, cloudSyncState, isLoaded, isOnline, updateGlobalSettings, user]);

  const syncDirtyEditorsNow = useCallback((): ProjectData | null => {
    const edits = new Map<string, string>();
    for (const actions of Object.values(editorActionsRef.current)) {
      const flushed = actions?.flushPendingContent?.(false);
      if (flushed) {
        for (const item of flushed) {
          edits.set(item.fileId, item.content);
        }
      }
    }
    const baseProj = activeProjectRef.current;
    if (!baseProj) return null;
    if (edits.size === 0) return baseProj;

    const now = Date.now();
    const updatedProj: ProjectData = {
      ...baseProj,
      updatedAt: now,
      files: baseProj.files.map((f) =>
        edits.has(f.id) ? { ...f, content: edits.get(f.id)!, updatedAt: now } : f
      ),
    };
    activeProjectRef.current = updatedProj;
    dirtyProjectRef.current = updatedProj;
    setProjects((prev) => prev.map((p) => (p.id === updatedProj.id ? updatedProj : p)));
    return updatedProj;
  }, []);

  const openProjectById = useCallback(
    (pid: string, layoutId?: string) => {
      userNavigatedHomeRef.current = false;
      if (activeProjectRef.current && activeProjectRef.current.id !== pid) {
        const flushedPrev = syncDirtyEditorsNow();
        if (flushedPrev && dirtyProjectRef.current?.id === flushedPrev.id) {
          void saveProjectToDb(flushedPrev).catch(() => undefined);
          dirtyProjectRef.current = null;
        }
      }
      const targetLayout = layoutId
        ? allAvailableLayouts.find((l) => l.id === layoutId) || null
        : null;
      const now = Date.now();
      let updatedToSave: ProjectData | null = null;

      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== pid) return p;
          let nextWorkspace = p.workspace;
          let nextActiveLayoutId = p.activeLayoutId;
          const nextHistory = [...(p.workHistory || [])];

          if (targetLayout) {
            nextWorkspace = buildWorkspaceFromSavedLayout({
              layout: targetLayout,
              files: p.files,
              rowHeight: settings.defaultWidgetRowHeight,
              headerMode: settings.defaultPanelHeaderMode,
              existingWorkspace: p.workspace,
              preserveWidgetStates: true,
            });
            nextActiveLayoutId = targetLayout.id;
            nextHistory.unshift({
              id: createId('hist'),
              timestamp: now,
              action: 'Opened with Layout',
              detail: targetLayout.name,
            });
          } else {
            nextHistory.unshift({
              id: createId('hist'),
              timestamp: now,
              action: 'Opened Project',
              detail: p.name,
            });
          }

          updatedToSave = {
            ...p,
            lastOpenedAt: now,
            workspace: nextWorkspace,
            activeLayoutId: nextActiveLayoutId,
            workHistory: nextHistory.slice(0, 30),
          };
          return updatedToSave;
        })
      );

      if (updatedToSave) {
        void saveProjectToDb(updatedToSave).catch(() => undefined);
      }

      setActiveProjectId(pid);
      setShowWidgetSettingsPanel(false);
      setSettingsPanelWidgetId(null);
      setPendingAiSelection(null);
      setShowConnectionEditor(false);
      setPendingDeleteWidgetConfirm(null);
      connectionInputsRef.current = {};
      connectionOutputsRef.current = {};
      setConnectionNodeInputs({});
      setConnectionNodeOutputs({});
      setConnectionLogs([]);
      setConnectionErrors([]);
      updateGlobalSettings((s) => ({
        ...s,
        lastActiveProjectId: pid,
        recentLayoutIds: targetLayout
          ? [targetLayout.id, ...s.recentLayoutIds.filter((id) => id !== targetLayout.id)].slice(0, 8)
          : s.recentLayoutIds,
      }));
    },
    [allAvailableLayouts, settings.defaultWidgetRowHeight, settings.defaultPanelHeaderMode, syncDirtyEditorsNow, updateGlobalSettings]
  );

  // Configurable debounced auto-save for project edits
  const scheduleProjectSave = useCallback(
    (projectToSave: ProjectData) => {
      dirtyProjectRef.current = projectToSave;
      setSaveStatus('saving');
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      if (!settings.autoSaveEnabled) return;
      const delayMs = Math.max(1000, settings.autoSaveIntervalSec * 1000);
      autosaveTimerRef.current = window.setTimeout(() => {
        const target = dirtyProjectRef.current;
        if (!target) return;
        void saveProjectToDb(target)
          .then(() => {
            dirtyProjectRef.current = null;
            setSaveStatus('saved');
          })
          .catch((err) => {
            setSaveStatus('error');
            showNotice('err', `Auto-save failed: ${err instanceof Error ? err.message : 'IndexedDB write error'}`);
          });
      }, delayMs);
    },
    [settings.autoSaveEnabled, settings.autoSaveIntervalSec, showNotice]
  );

  const flushProjectSave = useCallback(
    async (explicitProject?: ProjectData) => {
      const synced = explicitProject ? null : syncDirtyEditorsNow();
      const target = explicitProject || dirtyProjectRef.current || synced || activeProject;
      if (!target) return;
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      setSaveStatus('saving');
      try {
        await saveProjectToDb(target);
        dirtyProjectRef.current = null;
        setSaveStatus('saved');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('yuzu-project-saved', { detail: { projectId: target.id } }));
        }
        if (!explicitProject) {
          showNotice('ok', 'Project saved to IndexedDB.');
          const activeFile = target.files.find((f) => f.id === target.activeFileId) || target.files[0];
          emitWidgetTypeSignalsRef.current?.(
            ['code-editor'],
            'on-file-saved',
            {
              type: 'file.saved',
              fileId: activeFile?.id || null,
              fileName: activeFile?.name || null,
              timestamp: Date.now(),
            },
            'file.saved'
          );
        }
      } catch (err: unknown) {
        setSaveStatus('error');
        showNotice('err', `Save failed: ${err instanceof Error ? err.message : 'IndexedDB error'}`);
      }
    },
    [activeProject, showNotice, syncDirtyEditorsNow]
  );

  const updateActiveProject = useCallback(
    (updater: (prev: ProjectData) => ProjectData) => {
      if (!activeProjectId) return;
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== activeProjectId) return p;
          const next = { ...updater(p), updatedAt: Date.now() };
          if (activeProjectRef.current?.id === next.id) {
            activeProjectRef.current = next;
          }
          scheduleProjectSave(next);
          return next;
        })
      );
    },
    [activeProjectId, scheduleProjectSave]
  );

  const updateWidgetState = useCallback(
    (widgetId: string, statePatch: Record<string, unknown>) => {
      updateActiveProject((p) => {
        const w = p.workspace.widgets[widgetId];
        if (!w) return p;
        return {
          ...p,
          workspace: {
            ...p.workspace,
            widgets: {
              ...p.workspace.widgets,
              [widgetId]: { ...w, state: { ...w.state, ...statePatch } },
            },
          },
        };
      });
    },
    [updateActiveProject]
  );

  // Connection System dispatch executor & propagation engine helpers
  const executeConnectionDispatches = useCallback(
    (dispatches: EngineDispatchAction[]) => {
      if (dispatches.length === 0) return;
      for (const action of dispatches) {
        switch (action.kind) {
          case 'update-stdin':
            updateActiveProject((p) => ({ ...p, stdin: action.stdin }));
            break;

          case 'compile-code': {
            const now = Date.now();
            if (executionPhaseRef.current === 'idle' && now - lastAutomatedRunAtRef.current > 600) {
              lastAutomatedRunAtRef.current = now;
              window.setTimeout(() => {
                void runActiveCodeRef.current?.('', true);
              }, 0);
            }
            break;
          }

          case 'run-code': {
            const now = Date.now();
            if (executionPhaseRef.current === 'idle' && now - lastAutomatedRunAtRef.current > 600) {
              lastAutomatedRunAtRef.current = now;
              window.setTimeout(() => {
                void runActiveCodeRef.current?.(action.stdin, Boolean(action.compileOnly));
              }, 0);
            }
            break;
          }

          case 'run-tests': {
            const now = Date.now();
            if (executionPhaseRef.current === 'idle' && now - lastAutomatedRunAtRef.current > 600) {
              lastAutomatedRunAtRef.current = now;
              window.setTimeout(() => {
                void runAllTestCasesRef.current?.();
              }, 0);
            }
            break;
          }

          case 'open-file':
            updateActiveProject((p) => {
              if (!p.files.some((f) => f.id === action.fileId)) return p;
              const nextWidgets = { ...p.workspace.widgets };
              const firstEditor = Object.values(nextWidgets).find((w) => w.type === 'code-editor');
              if (firstEditor) {
                const tabs = Array.isArray(firstEditor.state.openTabIds)
                  ? (firstEditor.state.openTabIds as string[])
                  : [];
                nextWidgets[firstEditor.id] = {
                  ...firstEditor,
                  state: {
                    ...firstEditor.state,
                    openTabIds: tabs.includes(action.fileId) ? tabs : [...tabs, action.fileId],
                    activeTabId: action.fileId,
                  },
                };
              }
              return {
                ...p,
                activeFileId: action.fileId,
                workspace: { ...p.workspace, widgets: nextWidgets },
              };
            });
            break;

          case 'update-editor-code':
            updateActiveProject((p) => {
              const fid = p.activeFileId || p.files[0]?.id;
              if (!fid) return p;
              return {
                ...p,
                files: p.files.map((f) =>
                  f.id === fid ? { ...f, content: action.code, updatedAt: Date.now() } : f
                ),
              };
            });
            break;

          case 'format-active-file':
            updateActiveProject((p) => {
              const fid = p.activeFileId || p.files[0]?.id;
              if (!fid) return p;
              return {
                ...p,
                files: p.files.map((f) =>
                  f.id === fid
                    ? { ...f, content: formatCppCode(f.content, settings.editorTabSize), updatedAt: Date.now() }
                    : f
                ),
              };
            });
            break;

          case 'send-ai-prompt': {
            const proj = activeProjectRef.current;
            const activeFile = proj?.files.find((f) => f.id === proj.activeFileId) || proj?.files[0];
            setPendingAiSelection({
              fileId: activeFile?.id || '',
              fileName: activeFile?.name || 'workflow-context',
              selection: action.prompt,
              lineFrom: 1,
              lineTo: 1,
            });
            const hasAiWidget =
              proj && Object.values(proj.workspace.widgets).some((w) => w.type === 'ai-assistant');
            if (!hasAiWidget) {
              updateGlobalSettings((s) => ({
                ...s,
                sidePanelOpen: true,
                activeActivitySection: 'ai',
              }));
            }
            showNotice('ok', 'Sent workflow diagnostics to AI Assistant context.');
            break;
          }

          case 'update-widget-state':
            updateWidgetState(action.widgetId, action.statePatch);
            break;

          case 'append-notepad':
            updateActiveProject((p) => {
              const target = p.workspace.widgets[action.widgetId];
              if (!target) return p;
              const prevText = typeof target.state.text === 'string' ? target.state.text : '';
              const nextText = prevText ? `${prevText}\n${action.text}` : action.text;
              return {
                ...p,
                workspace: {
                  ...p.workspace,
                  widgets: {
                    ...p.workspace.widgets,
                    [action.widgetId]: {
                      ...target,
                      state: { ...target.state, text: nextText },
                    },
                  },
                },
              };
            });
            break;

          case 'append-terminal-log':
            updateActiveProject((p) => {
              const target = p.workspace.widgets[action.widgetId];
              if (!target) return p;
              const prevLines = Array.isArray(target.state.lines) ? target.state.lines : [];
              const nextLines = [
                ...prevLines,
                { id: createId('term'), kind: 'out', text: `[workflow] ${action.text}` },
              ].slice(-200);
              return {
                ...p,
                workspace: {
                  ...p.workspace,
                  widgets: {
                    ...p.workspace.widgets,
                    [action.widgetId]: {
                      ...target,
                      state: { ...target.state, lines: nextLines },
                    },
                  },
                },
              };
            });
            break;

          case 'run-terminal-command': {
            const cmd = action.command.trim().toLowerCase();
            if (cmd === 'yuzu build' || cmd === 'build') {
              void runActiveCodeRef.current?.('', true);
            } else if (cmd === 'yuzu test' || cmd === 'test') {
              void runAllTestCasesRef.current?.();
            } else if (cmd.startsWith('yuzu run') || cmd === 'run') {
              void runActiveCodeRef.current?.(undefined, false);
            } else {
              updateActiveProject((p) => {
                const target = p.workspace.widgets[action.widgetId];
                if (!target) return p;
                const prevLines = Array.isArray(target.state.lines) ? target.state.lines : [];
                const nextLines = [
                  ...prevLines,
                  { id: createId('term'), kind: 'cmd', text: `$ ${action.command}` },
                ].slice(-200);
                return {
                  ...p,
                  workspace: {
                    ...p.workspace,
                    widgets: {
                      ...p.workspace.widgets,
                      [action.widgetId]: { ...target, state: { ...target.state, lines: nextLines } },
                    },
                  },
                };
              });
            }
            break;
          }

          case 'update-shared-markdown':
            updateActiveProject((p) => ({ ...p, sharedMarkdown: action.text }));
            break;

          case 'add-todo':
            if (action.text.trim()) {
              const item: TodoItem = { id: createId('todo'), text: action.text.trim(), done: false };
              updateActiveProject((p) => ({ ...p, todos: [...p.todos, item] }));
            }
            break;

          case 'show-notification':
            showNotice(action.tone === 'err' ? 'err' : 'ok', action.message);
            break;

          case 'record-error-view': {
            const errRec: ConnectionErrorRecord = {
              id: createId('cerr'),
              timestamp: Date.now(),
              nodeId: action.nodeId,
              code: 'WORKFLOW_ERROR_VIEW',
              message: `${action.title}: ${action.message}`,
            };
            setConnectionErrors((prev) => [...prev, errRec].slice(-100));
            showNotice('err', `${action.title}: ${action.message}`);
            break;
          }
        }
      }
    },
    [settings.editorTabSize, showNotice, updateActiveProject, updateGlobalSettings, updateWidgetState]
  );

  const propagateConnectionNodeOutput = useCallback(
    (
      sourceNodeId: string,
      sourcePortId: string,
      payload: unknown,
      eventType?: ConnectionEventType,
      forceEvaluate = false
    ) => {
      const proj = activeProjectRef.current;
      if (!proj) return;
      const graph = proj.connectionGraph || createDefaultConnectionGraph();
      const hasNode = graph.nodes.some((n) => n.nodeId === sourceNodeId);
      if (!hasNode) return;

      const hasOutgoing = graph.connections.some(
        (c) =>
          c.sourceNodeId === sourceNodeId &&
          c.sourcePortId === sourcePortId &&
          c.enabled &&
          !c.paused
      );

      if (!hasOutgoing && !forceEvaluate) {
        connectionOutputsRef.current = {
          ...connectionOutputsRef.current,
          [sourceNodeId]: {
            ...(connectionOutputsRef.current[sourceNodeId] || {}),
            [sourcePortId]: payload,
          },
        };
        return;
      }

      const res = executeConnectionPropagation(graph, {
        sourceNodeId,
        sourcePortId,
        payload,
        eventType,
        initialNodeInputs: connectionInputsRef.current,
        initialNodeOutputs: connectionOutputsRef.current,
      });

      connectionInputsRef.current = res.nodeInputs;
      connectionOutputsRef.current = res.nodeOutputs;
      setConnectionNodeInputs(res.nodeInputs);
      setConnectionNodeOutputs(res.nodeOutputs);
      if (res.logs.length > 0) {
        setConnectionLogs((prev) => [...prev, ...res.logs].slice(-150));
      }
      if (res.errors.length > 0) {
        setConnectionErrors((prev) => [...prev, ...res.errors].slice(-100));
      }
      if (res.graph !== graph) {
        updateActiveProject((p) => ({ ...p, connectionGraph: res.graph }));
      }
      if (res.dispatches.length > 0) {
        executeConnectionDispatches(res.dispatches);
      }
    },
    [executeConnectionDispatches, updateActiveProject]
  );

  const emitWidgetSignal = useCallback(
    (widgetId: string, portId: string, payload: unknown, eventType?: ConnectionEventType) => {
      const proj = activeProjectRef.current;
      if (!proj?.connectionGraph) return;
      const matchingNodes = proj.connectionGraph.nodes.filter((n) => n.widgetId === widgetId);
      for (const node of matchingNodes) {
        propagateConnectionNodeOutput(node.nodeId, portId, payload, eventType, false);
      }
    },
    [propagateConnectionNodeOutput]
  );
  emitWidgetSignalRef.current = emitWidgetSignal;

  const emitWidgetTypeSignals = useCallback(
    (widgetTypes: WidgetTypeId[], portId: string, payload: unknown, eventType?: ConnectionEventType) => {
      const proj = activeProjectRef.current;
      if (!proj?.connectionGraph) return;
      const typeSet = new Set(widgetTypes);
      const matchingNodes = proj.connectionGraph.nodes.filter((n) => {
        if (n.kind !== 'widget') return false;
        const wType = n.widgetType || (n.widgetId ? proj.workspace.widgets[n.widgetId]?.type : undefined);
        return Boolean(wType && typeSet.has(wType));
      });
      for (const node of matchingNodes) {
        propagateConnectionNodeOutput(node.nodeId, portId, payload, eventType, false);
      }
    },
    [propagateConnectionNodeOutput]
  );
  emitWidgetTypeSignalsRef.current = emitWidgetTypeSignals;

  const applySavedLayout = useCallback(
    (layout: SavedLayoutDefinition, preserveStates = true) => {
      if (!activeProject) return;
      const nextWorkspace = buildWorkspaceFromSavedLayout({
        layout,
        files: activeProject.files,
        rowHeight: settings.defaultWidgetRowHeight,
        headerMode: settings.defaultPanelHeaderMode,
        existingWorkspace: activeProject.workspace,
        preserveWidgetStates: preserveStates,
      });
      updateActiveProject((p) => ({
        ...p,
        activeLayoutId: layout.id,
        workspace: nextWorkspace,
        workHistory: [
          {
            id: createId('hist'),
            timestamp: Date.now(),
            action: 'Applied Layout',
            detail: layout.name,
          },
          ...(p.workHistory || []),
        ].slice(0, 30),
      }));
      updateGlobalSettings((s) => ({
        ...s,
        recentLayoutIds: [layout.id, ...s.recentLayoutIds.filter((id) => id !== layout.id)].slice(0, 8),
      }));
      showNotice('ok', `Applied layout "${layout.name}".`);
    },
    [
      activeProject,
      settings.defaultWidgetRowHeight,
      settings.defaultPanelHeaderMode,
      updateActiveProject,
      updateGlobalSettings,
      showNotice,
    ]
  );

  const handleSaveNewLayoutPreset = useCallback(
    ({ name, description, setAsDefault }: { name: string; description: string; setAsDefault: boolean }) => {
      if (!activeProject) return;
      const slots = extractSavedSlotsFromWorkspace(activeProject.workspace);
      if (slots.length === 0) {
        showNotice('err', 'Add at least one widget before saving a layout preset.');
        return;
      }
      const newLayout: SavedLayoutDefinition = {
        id: createId('layout'),
        name,
        description,
        presetId: 'custom',
        gridCols: activeProject.workspace.gridCols || 24,
        slots,
        isBuiltin: false,
        isFavorite: false,
        updatedAt: Date.now(),
      };
      updateGlobalSettings((s) => ({
        ...s,
        customLayouts: [newLayout, ...s.customLayouts].slice(0, 30),
        defaultLayoutId: setAsDefault ? newLayout.id : s.defaultLayoutId,
        recentLayoutIds: [newLayout.id, ...s.recentLayoutIds.filter((id) => id !== newLayout.id)].slice(0, 8),
      }));
      updateActiveProject((p) => ({
        ...p,
        activeLayoutId: newLayout.id,
      }));
      showNotice('ok', `Saved custom preset "${newLayout.name}".`);
    },
    [activeProject, showNotice, updateActiveProject, updateGlobalSettings]
  );

  const handleOverwriteLayoutPreset = useCallback(
    (
      layoutId: string,
      { name, description, setAsDefault }: { name: string; description: string; setAsDefault: boolean }
    ) => {
      if (!activeProject) return;
      const slots = extractSavedSlotsFromWorkspace(activeProject.workspace);
      if (slots.length === 0) {
        showNotice('err', 'Add at least one widget before updating a layout preset.');
        return;
      }
      updateGlobalSettings((s) => ({
        ...s,
        customLayouts: s.customLayouts.map((l) =>
          l.id === layoutId
            ? {
                ...l,
                name,
                description,
                gridCols: activeProject.workspace.gridCols || 24,
                slots,
                updatedAt: Date.now(),
              }
            : l
        ),
        defaultLayoutId: setAsDefault ? layoutId : s.defaultLayoutId,
      }));
      updateActiveProject((p) => ({
        ...p,
        activeLayoutId: layoutId,
      }));
      showNotice('ok', `Updated custom preset "${name}".`);
    },
    [activeProject, showNotice, updateActiveProject, updateGlobalSettings]
  );

  const handleDeleteCustomLayoutPreset = useCallback(
    (layoutId: string) => {
      updateGlobalSettings((s) => ({
        ...s,
        customLayouts: s.customLayouts.filter((l) => l.id !== layoutId),
        defaultLayoutId: s.defaultLayoutId === layoutId ? 'layout-default' : s.defaultLayoutId,
        recentLayoutIds: s.recentLayoutIds.filter((id) => id !== layoutId),
      }));
      if (activeProject?.activeLayoutId === layoutId) {
        updateActiveProject((p) => ({ ...p, activeLayoutId: 'layout-custom' }));
      }
      showNotice('ok', 'Deleted custom layout preset.');
    },
    [activeProject?.activeLayoutId, showNotice, updateActiveProject, updateGlobalSettings]
  );

  const buildWorkspaceFromPreset = useCallback(
    (preset: DefaultLayoutPreset, files: ProjectFile[], rowHeight: number): WorkspaceLayout => {
      const mappedId = mapLegacyPresetToLayoutId(preset);
      const found =
        allAvailableLayouts.find((l) => l.id === mappedId) ||
        allAvailableLayouts.find((l) => l.id === 'layout-blank') ||
        STANDARD_LAYOUT_PRESETS[0];
      return buildWorkspaceFromSavedLayout({
        layout: found,
        files,
        rowHeight,
        headerMode: settings.defaultPanelHeaderMode,
        preserveWidgetStates: false,
      });
    },
    [allAvailableLayouts, settings.defaultPanelHeaderMode]
  );

  // Project Management handlers
  const handleCreateProject = async (data: {
    name: string;
    description: string;
    type: ProjectType;
    icon: string;
    color: string;
    tags: string[];
    template: ProjectTemplateKind;
    initialLayoutId: string;
  }) => {
    const baseProj = createEmptyProject({
      name: data.name,
      description: data.description,
      type: data.type,
      icon: data.icon,
      color: data.color,
      tags: data.tags,
      template: data.template,
      compilerDefaults: {
        standard: settings.defaultCppStandard,
        options: settings.defaultCompilerOptions,
        cpuTimeLimitSec: settings.defaultExecutionTimeoutSec,
        stdin: settings.defaultStdin,
      },
      defaultRowHeight: settings.defaultWidgetRowHeight,
    });
    const fallbackLayoutId =
      data.initialLayoutId || settings.defaultLayoutId || mapLegacyPresetToLayoutId(settings.defaultLayoutPreset) || 'layout-default';
    const chosenLayout =
      allAvailableLayouts.find((l) => l.id === fallbackLayoutId) ||
      allAvailableLayouts.find((l) => l.id === 'layout-default') ||
      STANDARD_LAYOUT_PRESETS[0];
    const workspace = buildWorkspaceFromSavedLayout({
      layout: chosenLayout,
      files: baseProj.files,
      rowHeight: settings.defaultWidgetRowHeight,
      headerMode: settings.defaultPanelHeaderMode,
      preserveWidgetStates: false,
    });
    const proj: ProjectData = {
      ...baseProj,
      activeLayoutId: chosenLayout.id,
      workspace,
    };

    setProjects((prev) => [proj, ...prev]);
    updateGlobalSettings((s) => ({
      ...s,
      recentLayoutIds: [chosenLayout.id, ...s.recentLayoutIds.filter((id) => id !== chosenLayout.id)].slice(0, 8),
    }));
    try {
      await saveProjectToDb(proj);
      showNotice('ok', `Created project "${proj.name}".`);
    } catch (err: unknown) {
      showNotice('err', `Failed to save project: ${err instanceof Error ? err.message : 'IndexedDB error'}`);
    }
  };

  const handleRenameProject = useCallback(
    async (projectId: string, rawName: string) => {
      const nextName = rawName.trim();
      if (!nextName) return;
      let updated: ProjectData | null = null;
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          updated = { ...p, name: nextName, updatedAt: Date.now() };
          return updated;
        })
      );
      if (updated) {
        await saveProjectToDb(updated).catch(() => showNotice('err', 'Failed to rename project.'));
        showNotice('ok', `Renamed project to "${nextName}".`);
      }
    },
    [showNotice]
  );

  const handleDuplicateProject = useCallback(
    async (projectId: string) => {
      const orig = projects.find((p) => p.id === projectId);
      if (!orig) return;
      const now = Date.now();
      const copy: ProjectData = {
        ...JSON.parse(JSON.stringify(orig)),
        id: createId('proj'),
        name: `${orig.name} (Copy)`,
        createdAt: now,
        updatedAt: now,
        lastOpenedAt: now,
        isFavorite: false,
        trashedAt: null,
        workHistory: [
          {
            id: createId('hist'),
            timestamp: now,
            action: 'Duplicated Project',
            detail: `From ${orig.name}`,
          },
        ],
      };
      setProjects((prev) => [copy, ...prev]);
      await saveProjectToDb(copy).catch(() => showNotice('err', 'Failed to save duplicated project.'));
      showNotice('ok', `Duplicated "${orig.name}".`);
    },
    [projects, showNotice]
  );

  const handleToggleFavoriteProject = useCallback(
    async (projectId: string) => {
      let updated: ProjectData | null = null;
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          updated = { ...p, isFavorite: !p.isFavorite };
          return updated;
        })
      );
      if (updated) {
        await saveProjectToDb(updated).catch(() => undefined);
      }
    },
    []
  );

  const handleExportProjectJson = useCallback(
    (projectId: string) => {
      const proj = projects.find((p) => p.id === projectId);
      if (!proj) return;
      const payload = {
        app: 'YuzuCode-Project',
        version: 3,
        exportedAt: Date.now(),
        project: proj,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'project'}.yuzucode.json`;
      a.click();
      URL.revokeObjectURL(url);
      showNotice('ok', `Exported "${proj.name}" as JSON.`);
    },
    [projects, showNotice]
  );

  const handleMoveToTrash = async (projectId: string) => {
    const target = latestProjectsRef.current.find((p) => p.id === projectId);
    if (!target) return;
    const now = Date.now();
    const updated: ProjectData = { ...target, trashedAt: now, updatedAt: now };
    setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
    if (activeProjectId === projectId) setActiveProjectId(null);
    await saveProjectToDb(updated).catch(() => showNotice('err', 'Failed to update Trash in IndexedDB.'));
  };

  const handleRestoreProject = async (projectId: string) => {
    const target = latestProjectsRef.current.find((p) => p.id === projectId);
    if (!target) return;
    const updated: ProjectData = { ...target, trashedAt: null, updatedAt: Date.now() };
    setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
    await saveProjectToDb(updated).catch(() => showNotice('err', 'Failed to restore project.'));
  };

  const handleDeletePermanently = async (projectId: string) => {
    const timer = projectSyncTimersRef.current.get(projectId);
    if (timer) {
      window.clearTimeout(timer);
      projectSyncTimersRef.current.delete(projectId);
    }
    lastSyncedProjectHashRef.current.delete(projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    await deleteProjectFromDb(projectId).catch(() => showNotice('err', 'Failed to delete project permanently.'));
    if (user && user.emailVerified && cloudSyncedUidRef.current === user.uid) {
      await deleteUserCloudProject(user.uid, projectId).catch(() => undefined);
    }
  };

  const handleEmptyTrash = async () => {
    const trashedIds = projects.filter((p) => p.trashedAt !== null).map((p) => p.id);
    setProjects((prev) => prev.filter((p) => p.trashedAt === null));
    for (const id of trashedIds) {
      const timer = projectSyncTimersRef.current.get(id);
      if (timer) {
        window.clearTimeout(timer);
        projectSyncTimersRef.current.delete(id);
      }
      lastSyncedProjectHashRef.current.delete(id);
      await deleteProjectFromDb(id).catch(() => undefined);
      if (user && user.emailVerified && cloudSyncedUidRef.current === user.uid) {
        await deleteUserCloudProject(user.uid, id).catch(() => undefined);
      }
    }
  };

  // Widget addition / duplication / closing
  const createWidgetInstance = useCallback(
    (type: WidgetTypeId, initialState: Record<string, unknown> = {}): WidgetInstance => {
      const cat = getCatalogItem(type);
      const baseState: Record<string, unknown> = { ...initialState };
      if (type === 'code-editor' && !Array.isArray(baseState.openTabIds)) {
        const activeFid = activeProject?.activeFileId || activeProject?.files[0]?.id;
        baseState.openTabIds = activeFid ? [activeFid] : [];
        baseState.activeTabId = activeFid || null;
      }
      if (type === 'code-editor' && typeof baseState.showCombinedIo !== 'boolean') {
        baseState.showCombinedIo = true;
      }
      return {
        id: createId('w'),
        type,
        appearance: {
          backgroundColor: '',
          textColor: '',
          borderColor: '',
          borderWidth: 1,
          borderRadius: 0,
          opacity: 1,
          shadow: 'none',
          headerVisible: true,
          headerMode: settings.defaultPanelHeaderMode,
          title: cat.name,
          icon: cat.icon,
        },
        state: baseState,
      };
    },
    [activeProject, settings.defaultPanelHeaderMode]
  );

  const addWidgetToWorkspace = useCallback(
    (
      type: WidgetTypeId,
      col?: number,
      row?: number,
      initialState?: Record<string, unknown>,
      dockTarget?: { targetPanelId: string; zone: DockZone },
      customDefId?: string,
      extensionId?: string
    ) => {
      if (!activeProject) return;

      const customDef = customDefId
        ? settings.customWidgetDefs.find((d) => d.id === customDefId)
        : undefined;
      const extRecord = extensionId
        ? installedExtensionsRef.current.find((ext) => ext.id === extensionId && ext.kind === 'widget')
        : undefined;

      const cat = getCatalogItem(type);
      const instance: WidgetInstance = extRecord
        ? {
            id: createId('w'),
            type: 'extension-widget',
            extensionId: extRecord.id,
            appearance: {
              backgroundColor: '',
              textColor: '',
              borderColor: '',
              borderWidth: 1,
              borderRadius: 0,
              opacity: 1,
              shadow: 'none',
              headerVisible: true,
              headerMode: settings.defaultPanelHeaderMode,
              title: extRecord.manifest.displayName || extRecord.manifest.name,
              icon: extRecord.manifest.icon || 'Blocks',
            },
            state: {
              ...(initialState || {}),
            },
          }
        : customDef
        ? {
            id: createId('w'),
            type: 'custom-widget',
            customDefId: customDef.id,
            appearance: {
              backgroundColor: '',
              textColor: '',
              borderColor: '',
              borderWidth: 1,
              borderRadius: 0,
              opacity: 1,
              shadow: 'none',
              headerVisible: true,
              headerMode: settings.defaultPanelHeaderMode,
              title: customDef.name,
              icon: customDef.icon,
            },
            state: {
              content: customDef.defaultContent || '',
              items: [],
              ...(initialState || {}),
            },
          }
        : createWidgetInstance(type, initialState);

      const defaultColSpan =
        extRecord?.manifest.widget?.defaultColSpan || customDef?.defaultColSpan || cat.defaultColSpan;
      const defaultRowSpan =
        extRecord?.manifest.widget?.defaultRowSpan || customDef?.defaultRowSpan || cat.defaultRowSpan;

      updateActiveProject((p) => {
        let nextPanels: GridPanel[];
        if (dockTarget && p.workspace.panels.length > 0) {
          nextPanels = dockNewWidgetIntoTarget({
            panels: p.workspace.panels,
            newPanelId: createId('panel'),
            widgetIds: [instance.id],
            activeWidgetId: instance.id,
            targetPanelId: dockTarget.targetPanelId,
            zone: dockTarget.zone,
            totalCols: p.workspace.gridCols || 24,
          });
        } else {
          const preferredPanel =
            typeof col === 'number' && typeof row === 'number'
              ? p.workspace.panels.find(
                  (pl) =>
                    col >= pl.col &&
                    col < pl.col + pl.colSpan &&
                    row >= pl.row &&
                    row < pl.row + pl.rowSpan
                )
              : undefined;
          nextPanels = addPanelTiled(p.workspace.panels, {
            panelId: createId('panel'),
            widgetId: instance.id,
            widgetType: instance.type,
            defaultColSpan,
            defaultRowSpan,
            totalCols: p.workspace.gridCols || 24,
            preferredTargetPanelId: preferredPanel?.id,
          });
        }

        return {
          ...p,
          workspace: {
            ...p.workspace,
            widgets: { ...p.workspace.widgets, [instance.id]: instance },
            panels: nextPanels,
          },
        };
      });

      const usageKey = extRecord ? extRecord.id : customDef ? customDef.id : instance.type;
      updateGlobalSettings((s) => ({
        ...s,
        widgetAddOrder: [...s.widgetAddOrder.filter((t) => t !== instance.type), instance.type],
        widgetUsageCounts: {
          ...s.widgetUsageCounts,
          [usageKey]: (s.widgetUsageCounts[usageKey] || 0) + 1,
        },
      }));
    },
    [
      activeProject,
      createWidgetInstance,
      settings.customWidgetDefs,
      settings.defaultPanelHeaderMode,
      updateActiveProject,
      updateGlobalSettings,
    ]
  );

  const handleAddExtensionWidgetToWorkspace = useCallback(
    (ext: InstalledExtensionRecord) => {
      if (!activeProject) {
        showNotice('err', 'Open a C++ project first to place extension widgets on its workspace.');
        return;
      }
      addWidgetToWorkspace('extension-widget', undefined, undefined, undefined, undefined, undefined, ext.id);
      showNotice('ok', `Added extension widget "${ext.manifest.displayName || ext.manifest.name}" to workspace.`);
    },
    [activeProject, addWidgetToWorkspace, showNotice]
  );

  const handleAddCustomWidget = useCallback(
    (def: CustomWidgetDefinition) => {
      if (!activeProject) return;
      const wid = createId('w');
      const instance: WidgetInstance = {
        id: wid,
        type: 'custom-widget',
        customDefId: def.id,
        appearance: {
          backgroundColor: '',
          textColor: '',
          borderColor: '',
          borderWidth: 1,
          borderRadius: 0,
          opacity: 1,
          shadow: 'none',
          headerVisible: true,
          headerMode: settings.defaultPanelHeaderMode,
          title: def.name,
          icon: def.icon,
        },
        state: {
          content: def.defaultContent || '',
          items: [],
        },
      };

      updateActiveProject((p) => {
        const nextPanels = addPanelTiled(p.workspace.panels, {
          panelId: createId('panel'),
          widgetId: wid,
          widgetType: 'custom-widget',
          defaultColSpan: def.defaultColSpan || 8,
          defaultRowSpan: def.defaultRowSpan || 8,
          totalCols: p.workspace.gridCols || 24,
        });
        return {
          ...p,
          workspace: {
            ...p.workspace,
            widgets: { ...p.workspace.widgets, [wid]: instance },
            panels: nextPanels,
          },
        };
      });

      updateGlobalSettings((s) => ({
        ...s,
        widgetAddOrder: [...s.widgetAddOrder.filter((t) => t !== 'custom-widget'), 'custom-widget'],
        widgetUsageCounts: {
          ...s.widgetUsageCounts,
          [def.id]: (s.widgetUsageCounts[def.id] || 0) + 1,
        },
      }));
    },
    [activeProject, settings.defaultPanelHeaderMode, updateActiveProject, updateGlobalSettings]
  );

  const duplicateWidget = useCallback(
    (widgetId: string) => {
      if (!activeProject) return;
      const orig = activeProject.workspace.widgets[widgetId];
      if (!orig) return;
      const origPanel = activeProject.workspace.panels.find((pl) => pl.widgetIds.includes(widgetId));
      const origCat = getCatalogItem(orig.type);
      const newWidgetId = createId('w');
      const cloned: WidgetInstance = {
        ...orig,
        id: newWidgetId,
        appearance: { ...orig.appearance, title: `${orig.appearance.title} (Copy)` },
        state: JSON.parse(JSON.stringify(orig.state)),
      };

      updateActiveProject((p) => {
        const nextPanels = addPanelTiled(p.workspace.panels, {
          panelId: createId('panel'),
          widgetId: newWidgetId,
          widgetType: orig.type,
          defaultColSpan: origCat.defaultColSpan,
          defaultRowSpan: origCat.defaultRowSpan,
          totalCols: p.workspace.gridCols || 24,
          preferredTargetPanelId: origPanel?.id,
        });
        return {
          ...p,
          workspace: {
            ...p.workspace,
            widgets: { ...p.workspace.widgets, [newWidgetId]: cloned },
            panels: nextPanels,
          },
        };
      });
    },
    [activeProject, updateActiveProject]
  );

  const executeCloseWidget = useCallback(
    (widgetId: string) => {
      updateActiveProject((p) => {
        const nextWidgets = { ...p.workspace.widgets };
        delete nextWidgets[widgetId];
        const nextPanels: GridPanel[] = [];
        let removedPanel: GridPanel | null = null;
        for (const panel of p.workspace.panels) {
          if (!panel.widgetIds.includes(widgetId)) {
            nextPanels.push(panel);
            continue;
          }
          const remaining = panel.widgetIds.filter((id) => id !== widgetId);
          if (remaining.length > 0) {
            nextPanels.push({
              ...panel,
              widgetIds: remaining,
              activeWidgetId: panel.activeWidgetId === widgetId ? remaining[0] : panel.activeWidgetId,
            });
          } else {
            removedPanel = panel;
          }
        }
        const finalPanels = removedPanel
          ? reclaimSpaceOnClose(nextPanels, removedPanel)
          : nextPanels;
        const cleanedGraph = removeWidgetAndCleanupConnections(
          p.connectionGraph || createDefaultConnectionGraph(),
          widgetId
        ).graph;
        return {
          ...p,
          workspace: { ...p.workspace, widgets: nextWidgets, panels: finalPanels },
          connectionGraph: cleanedGraph,
        };
      });
      if (settingsPanelWidgetId === widgetId) {
        setShowWidgetSettingsPanel(false);
        setSettingsPanelWidgetId(null);
      }
    },
    [updateActiveProject, settingsPanelWidgetId]
  );

  const requestCloseWidget = useCallback(
    (widgetId: string) => {
      const proj = activeProjectRef.current;
      if (!proj) return;
      const count = countConnectionsForWidget(proj.connectionGraph, widgetId);
      if (count > 0) {
        const w = proj.workspace.widgets[widgetId];
        setPendingDeleteWidgetConfirm({
          widgetId,
          title: w?.appearance.title || widgetId,
          count,
        });
        return;
      }
      executeCloseWidget(widgetId);
    },
    [executeCloseWidget]
  );

  const handleApplyConnectionTemplate = useCallback(
    (template: ConnectionTemplate, autoAddMissing: boolean, replaceExisting: boolean) => {
      const proj = activeProjectRef.current;
      if (!proj) return;

      let workingWidgets = { ...proj.workspace.widgets };
      let workingPanels = [...proj.workspace.panels];
      let addedWidgetCount = 0;

      if (autoAddMissing) {
        const missingTypes = findMissingWidgetTypesForTemplate(template, workingWidgets);
        for (const wType of missingTypes) {
          const cat = getCatalogItem(wType);
          const instance = createWidgetInstance(wType);
          workingWidgets = { ...workingWidgets, [instance.id]: instance };
          workingPanels = addPanelTiled(workingPanels, {
            panelId: createId('panel'),
            widgetId: instance.id,
            widgetType: wType,
            defaultColSpan: cat.defaultColSpan,
            defaultRowSpan: cat.defaultRowSpan,
            totalCols: proj.workspace.gridCols || 24,
          });
          addedWidgetCount++;
        }
      }

      const applied = applyConnectionTemplate({
        graph: proj.connectionGraph || createDefaultConnectionGraph(),
        template,
        workspaceWidgets: workingWidgets,
        replaceExisting,
      });

      updateActiveProject((p) => ({
        ...p,
        workspace: {
          ...p.workspace,
          widgets: workingWidgets,
          panels: workingPanels,
        },
        connectionGraph: syncWidgetTitlesInGraph(applied.graph, workingWidgets),
      }));

      const extraMsg = addedWidgetCount > 0 ? `, auto-added ${addedWidgetCount} widget(s)` : '';
      showNotice(
        'ok',
        `Applied template "${template.name}" (${applied.addedNodes} nodes, ${applied.addedConnections} connections${extraMsg}).`
      );
    },
    [createWidgetInstance, showNotice, updateActiveProject]
  );

  // File Operations
  const createNewFile = useCallback(
    (rawName: string): { ok: boolean; fileId?: string; error?: string } => {
      const check = validateNewProjectFile(activeProject, rawName);
      if (!check.ok) return { ok: false, error: check.error };
      const { name } = check;

      const newFileId = createId('file');
      updateActiveProject((p) => {
        // Also open the new file in the first code-editor widget if one exists
        const nextWidgets = { ...p.workspace.widgets };
        const firstEditor = Object.values(nextWidgets).find((w) => w.type === 'code-editor');
        if (firstEditor) {
          const tabs = Array.isArray(firstEditor.state.openTabIds) ? (firstEditor.state.openTabIds as string[]) : [];
          nextWidgets[firstEditor.id] = {
            ...firstEditor,
            state: {
              ...firstEditor.state,
              openTabIds: [...tabs, newFileId],
              activeTabId: newFileId,
            },
          };
        }
        return {
          ...p,
          files: [
            ...p.files,
            { id: newFileId, name, content: '', order: p.files.length, updatedAt: Date.now() },
          ],
          activeFileId: newFileId,
          workspace: { ...p.workspace, widgets: nextWidgets },
        };
      });
      return { ok: true, fileId: newFileId };
    },
    [activeProject, updateActiveProject]
  );

  const renameFile = useCallback(
    (fileId: string, rawName: string): { ok: boolean; error?: string } => {
      if (!activeProject) return { ok: false, error: 'No active project.' };
      const name = rawName.trim();
      if (!name) return { ok: false, error: 'File name cannot be empty.' };
      if (activeProject.files.some((f) => f.id !== fileId && f.name.toLowerCase() === name.toLowerCase())) {
        return { ok: false, error: `File "${name}" already exists.` };
      }
      updateActiveProject((p) => ({
        ...p,
        files: p.files.map((f) => (f.id === fileId ? { ...f, name, updatedAt: Date.now() } : f)),
      }));
      return { ok: true };
    },
    [activeProject, updateActiveProject]
  );

  const deleteFile = useCallback(
    (fileId: string) => {
      updateActiveProject((p) => {
        const remaining = p.files.filter((f) => f.id !== fileId);
        const nextWidgets = { ...p.workspace.widgets };
        for (const w of Object.values(nextWidgets)) {
          if (w.type === 'code-editor') {
            const tabs = ((w.state.openTabIds as string[]) || []).filter((id) => id !== fileId);
            nextWidgets[w.id] = {
              ...w,
              state: {
                ...w.state,
                openTabIds: tabs,
                activeTabId: w.state.activeTabId === fileId ? tabs[0] || null : w.state.activeTabId,
              },
            };
          }
        }
        return {
          ...p,
          files: remaining,
          activeFileId: p.activeFileId === fileId ? remaining[0]?.id || null : p.activeFileId,
          workspace: { ...p.workspace, widgets: nextWidgets },
        };
      });
    },
    [updateActiveProject]
  );

  const moveFileOrder = useCallback(
    (fileId: string, dir: -1 | 1) => {
      updateActiveProject((p) => {
        const sorted = [...p.files].sort((a, b) => a.order - b.order);
        const idx = sorted.findIndex((f) => f.id === fileId);
        const nextIdx = idx + dir;
        if (idx === -1 || nextIdx < 0 || nextIdx >= sorted.length) return p;
        [sorted[idx], sorted[nextIdx]] = [sorted[nextIdx], sorted[idx]];
        return {
          ...p,
          files: sorted.map((f, i) => ({ ...f, order: i })),
        };
      });
    },
    [updateActiveProject]
  );

  const runPluginNowRef = useRef<((ext: InstalledExtensionRecord, triggerNodeId?: string) => Promise<void>) | null>(null);
  const triggerEnabledPluginsRef = useRef<((triggerKind: string) => void) | null>(null);

  const selectFileInEditor = useCallback(
    (fileId: string) => {
      updateActiveProject((p) => {
        const nextWidgets = { ...p.workspace.widgets };
        const firstEditor = Object.values(nextWidgets).find((w) => w.type === 'code-editor');
        if (firstEditor) {
          const tabs = Array.isArray(firstEditor.state.openTabIds) ? (firstEditor.state.openTabIds as string[]) : [];
          nextWidgets[firstEditor.id] = {
            ...firstEditor,
            state: {
              ...firstEditor.state,
              openTabIds: tabs.includes(fileId) ? tabs : [...tabs, fileId],
              activeTabId: fileId,
            },
          };
        }
        return {
          ...p,
          activeFileId: fileId,
          workspace: { ...p.workspace, widgets: nextWidgets },
        };
      });
      const fileObj = activeProjectRef.current?.files.find((f) => f.id === fileId);
      if (fileObj) {
        emitWidgetTypeSignals(['file-explorer'], 'selected-file', fileObj, 'file.changed');
        emitWidgetTypeSignals(['file-explorer'], 'on-file-changed', fileObj, 'file.changed');
        emitWidgetTypeSignals(['code-editor'], 'code', fileObj.content, 'file.changed');
        triggerEnabledPluginsRef.current?.('trigger.file-opened');
        window.dispatchEvent(
          new CustomEvent('yuzu-extension-host-event', {
            detail: {
              eventName: 'file.opened',
              payload: { id: fileObj.id, name: fileObj.name, updatedAt: fileObj.updatedAt },
            },
          })
        );
      }
    },
    [emitWidgetTypeSignals, updateActiveProject]
  );

  const openInNewEditorWidget = useCallback(
    (fileId: string) => {
      addWidgetToWorkspace('code-editor', undefined, undefined, {
        openTabIds: [fileId],
        activeTabId: fileId,
      });
    },
    [addWidgetToWorkspace]
  );

  const formatFileById = useCallback(
    (fileId: string) => {
      syncDirtyEditorsNow();
      updateActiveProject((p) => ({
        ...p,
        files: p.files.map((f) =>
          f.id === fileId
            ? { ...f, content: formatCppCode(f.content, settings.editorTabSize), updatedAt: Date.now() }
            : f
        ),
      }));
      showNotice('ok', 'Formatted C++ file.');
    },
    [syncDirtyEditorsNow, updateActiveProject, settings.editorTabSize, showNotice]
  );

  const registerEditorActions = useCallback(
    (widgetId: string, actions: EditorRegisteredActions) => {
      editorActionsRef.current[widgetId] = actions;
    },
    []
  );

  const jumpToFileLine = useCallback(
    (fileId: string, lineNumber: number, colNumber = 1) => {
      if (!activeProject) return;
      pendingScrollRef.current = {
        fileId,
        line: Math.max(1, lineNumber),
        col: Math.max(1, colNumber || 1),
      };

      const editors = Object.values(activeProject.workspace.widgets).filter(
        (w) => w.type === 'code-editor'
      );
      if (editors.length === 0) {
        addWidgetToWorkspace('code-editor', undefined, undefined, {
          openTabIds: [fileId],
          activeTabId: fileId,
        });
        updateActiveProject((p) => ({ ...p, activeFileId: fileId }));
        return;
      }

      const firstEditor = editors[0];
      if (activeProject.activeFileId === fileId && firstEditor.state.activeTabId === fileId) {
        editorActionsRef.current[firstEditor.id]?.scrollToLine(
          Math.max(1, lineNumber),
          Math.max(1, colNumber || 1)
        );
        pendingScrollRef.current = null;
        return;
      }
      selectFileInEditor(fileId);
    },
    [activeProject, addWidgetToWorkspace, selectFileInEditor, updateActiveProject]
  );

  // Flush queued scroll-to-line after switching file or mounting a code editor widget
  useEffect(() => {
    const pending = pendingScrollRef.current;
    if (!pending || !activeProject || activeProject.activeFileId !== pending.fileId) return;
    const firstEditor = Object.values(activeProject.workspace.widgets).find(
      (w) => w.type === 'code-editor'
    );
    if (!firstEditor) return;
    const raf = window.requestAnimationFrame(() => {
      const act = editorActionsRef.current[firstEditor.id];
      if (act) {
        act.scrollToLine(pending.line, pending.col);
        pendingScrollRef.current = null;
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeProject]);

  const handleSendSelectionToAi = useCallback(
    (info: PendingAiSelectionInfo) => {
      setPendingAiSelection(info);
      const hasAiWidgetOnCanvas =
        activeProject &&
        Object.values(activeProject.workspace.widgets).some((w) => w.type === 'ai-assistant');
      if (!hasAiWidgetOnCanvas) {
        updateGlobalSettings((s) => ({
          ...s,
          sidePanelOpen: true,
          activeActivitySection: 'ai',
        }));
      }
    },
    [activeProject, updateGlobalSettings]
  );

  const insertTextIntoActiveEditor = useCallback(
    (txt: string) => {
      if (!activeProject) return;
      const editors = Object.values(activeProject.workspace.widgets).filter((w) => w.type === 'code-editor');
      const target = editors[0];
      if (!target) {
        showNotice('err', 'Add a Code Editor widget to insert code.');
        return;
      }
      editorActionsRef.current[target.id]?.insertText(txt);
    },
    [activeProject, showNotice]
  );

  const handleStopExecution = useCallback(() => {
    if (activeExecAbortRef.current) {
      activeExecAbortRef.current.abort();
      activeExecAbortRef.current = null;
    }
    setExecutionPhase('idle');
    showNotice('ok', 'Execution stopped.');
  }, [showNotice]);

  // OnlineCompiler.io Execution Engine (Backend Proxy)
  const callCompilerEndpoint = useCallback(
    async (
      sourceCode: string,
      stdin: string,
      compileOnly: boolean,
      projSnapshot: ProjectData,
      signal?: AbortSignal
    ): Promise<ExecutionRecord> => {
      const endpoint = compileOnly ? '/api/compiler/compile' : '/api/compiler/run';
      const activeFile =
        projSnapshot.files.find((f) => f.id === projSnapshot.activeFileId) || projSnapshot.files[0];

      const activeUser = user || auth.currentUser;
      if (!activeUser) {
        openAuthModal('signin');
        const message = 'Sign in with a verified email to compile or run C++ code.';
        return {
          id: createId('exec'),
          timestamp: Date.now(),
          fileName: activeFile?.name || 'main.cpp',
          cppStandard: projSnapshot.compiler.standard,
          compilerOptions: projSnapshot.compiler.options,
          stdin,
          stdout: '',
          stderr: message,
          compileOutput: '',
          statusDescription: message,
          errorType: 'auth_required',
          executionTimeMs: 0,
          memoryUsageKb: 0,
          exitCode: null,
        };
      }
      if (!activeUser.emailVerified) {
        openAuthModal('verify');
        const message = 'Verify your email address before running or compiling C++ code.';
        return {
          id: createId('exec'),
          timestamp: Date.now(),
          fileName: activeFile?.name || 'main.cpp',
          cppStandard: projSnapshot.compiler.standard,
          compilerOptions: projSnapshot.compiler.options,
          stdin,
          stdout: '',
          stderr: message,
          compileOutput: '',
          statusDescription: message,
          errorType: 'email_not_verified',
          executionTimeMs: 0,
          memoryUsageKb: 0,
          exitCode: null,
        };
      }

      const idToken = await activeUser.getIdToken();
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        signal,
        body: JSON.stringify({
          sourceCode,
          stdin,
          cppStandard: projSnapshot.compiler.standard,
          compilerOptions: projSnapshot.compiler.options,
          cpuTimeLimit: projSnapshot.compiler.cpuTimeLimitSec,
          memoryLimit: projSnapshot.compiler.memoryLimitKb,
        }),
      });

      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok || !data) {
        const message = (data?.message as string) || `Server returned HTTP ${res.status}`;
        const errType = (data?.errorType as string) || 'compiler_api_error';
        if (res.status === 401 || errType === 'auth_required' || errType === 'invalid_auth_token') {
          openAuthModal('signin');
        } else if (res.status === 403 && errType === 'email_not_verified') {
          openAuthModal('verify');
        }
        return {
          id: createId('exec'),
          timestamp: Date.now(),
          fileName: activeFile?.name || 'main.cpp',
          cppStandard: projSnapshot.compiler.standard,
          compilerOptions: projSnapshot.compiler.options,
          stdin,
          stdout: '',
          stderr: [message, data?.details ? String(data.details) : ''].filter(Boolean).join('\n'),
          compileOutput: '',
          statusDescription: message,
          errorType: errType,
          executionTimeMs: 0,
          memoryUsageKb: 0,
          exitCode: null,
        };
      }

      return {
        id: createId('exec'),
        timestamp: Date.now(),
        fileName: activeFile?.name || 'main.cpp',
        cppStandard: projSnapshot.compiler.standard,
        compilerOptions: projSnapshot.compiler.options,
        stdin,
        stdout: String(data.stdout ?? ''),
        stderr: String(data.stderr ?? ''),
        compileOutput: String(data.compileOutput ?? ''),
        statusDescription: String(data.statusDescription ?? 'Completed'),
        errorType: String(data.errorType ?? 'none'),
        executionTimeMs: Number(data.executionTimeMs ?? 0),
        memoryUsageKb: Number(data.memoryUsageKb ?? 0),
        exitCode: typeof data.exitCode === 'number' ? data.exitCode : null,
        compilerName: typeof data.compilerName === 'string' ? data.compilerName : undefined,
        compilerFlags: typeof data.compilerFlags === 'string' ? data.compilerFlags : undefined,
        note: typeof data.note === 'string' ? data.note : undefined,
      };
    },
    [openAuthModal, user]
  );

  const runActiveCode = useCallback(
    async (customStdin?: string, compileOnly = false): Promise<ExecutionRecord | null> => {
      const syncedProj = syncDirtyEditorsNow() || activeProject;
      if (!syncedProj) return null;
      const activeUser = user || auth.currentUser;
      if (!activeUser) {
        openAuthModal('signin');
        showNotice('err', 'Sign in with a verified email to compile or run C++ code.');
        return null;
      }
      if (!activeUser.emailVerified) {
        openAuthModal('verify');
        showNotice('err', 'Verify your email address before running or compiling C++ code.');
        return null;
      }
      const activeFile =
        syncedProj.files.find((f) => f.id === syncedProj.activeFileId) || syncedProj.files[0];
      if (!activeFile || !activeFile.content.trim()) {
        showNotice('err', 'Active C++ file is empty. Write code before running.');
        return null;
      }

      activeExecAbortRef.current?.abort();
      const controller = new AbortController();
      activeExecAbortRef.current = controller;

      setExecutionPhase('compiling');
      emitWidgetTypeSignals(
        ['compiler-settings', 'terminal'],
        'on-execution-started',
        {
          type: 'execution.started',
          fileName: activeFile.name,
          compileOnly,
          timestamp: Date.now(),
        },
        'execution.started'
      );

      const timer = window.setTimeout(() => {
        if (!compileOnly && !controller.signal.aborted) setExecutionPhase('running');
      }, 450);

      try {
        const stdinToUse = customStdin !== undefined ? customStdin : syncedProj.stdin;
        const bundled = bundleCppSourceForExecution(
          activeFile,
          syncedProj.files,
          syncedProj.compiler.options
        );
        const record = await callCompilerEndpoint(
          bundled.code,
          stdinToUse,
          compileOnly,
          syncedProj,
          controller.signal
        );
        updateActiveProject((p) => ({
          ...p,
          lastExecution: record,
          executionHistory: [record, ...p.executionHistory].slice(0, 50),
        }));
        if (record.errorType !== 'none') {
          showNotice('err', record.statusDescription);
        }

        const isOk = record.errorType === 'none';
        const evtType: ConnectionEventType = isOk ? 'execution.completed' : 'execution.failed';
        emitWidgetTypeSignals(
          ['compiler-settings', 'terminal', 'execution-history'],
          'execution-result',
          record,
          evtType
        );
        emitWidgetTypeSignals(
          ['compiler-settings', 'terminal', 'stdout-output'],
          'stdout',
          record.stdout,
          evtType
        );
        emitWidgetTypeSignals(['runtime-memory'], 'time-ms', record.executionTimeMs, evtType);
        emitWidgetTypeSignals(['runtime-memory'], 'memory-kb', record.memoryUsageKb, evtType);

        if (isOk) {
          emitWidgetTypeSignals(['compiler-settings', 'terminal'], 'on-execution-completed', record, evtType);
          emitWidgetTypeSignals(['debug-information'], 'has-error', false, evtType);
        } else {
          const diag = record.compileOutput || record.stderr || record.statusDescription;
          emitWidgetTypeSignals(['compiler-settings'], 'stderr', diag, evtType);
          emitWidgetTypeSignals(['compiler-settings', 'debug-information'], 'on-execution-failed', record, evtType);
          emitWidgetTypeSignals(['debug-information'], 'error-text', diag, evtType);
          emitWidgetTypeSignals(['debug-information'], 'has-error', true, evtType);
        }
        triggerEnabledPluginsRef.current?.('trigger.code-executed');
        window.dispatchEvent(
          new CustomEvent('yuzu-extension-host-event', {
            detail: { eventName: 'code.executed', payload: record },
          })
        );

        return record;
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return null;
        }
        const msg = err instanceof Error ? err.message : 'Network error calling OnlineCompiler.io proxy.';
        showNotice('err', msg);
        return null;
      } finally {
        window.clearTimeout(timer);
        if (activeExecAbortRef.current === controller) {
          activeExecAbortRef.current = null;
        }
        setExecutionPhase('idle');
      }
    },
    [activeProject, callCompilerEndpoint, emitWidgetTypeSignals, openAuthModal, showNotice, syncDirtyEditorsNow, updateActiveProject, user]
  );
  runActiveCodeRef.current = runActiveCode;

  const runAllTestCases = useCallback(
    async (singleIndex?: number) => {
      const syncedProj = syncDirtyEditorsNow() || activeProject;
      if (!syncedProj) return;
      const activeUser = user || auth.currentUser;
      if (!activeUser) {
        openAuthModal('signin');
        showNotice('err', 'Sign in with a verified email to run test cases.');
        return;
      }
      if (!activeUser.emailVerified) {
        openAuthModal('verify');
        showNotice('err', 'Verify your email address before running test cases.');
        return;
      }
      const activeFile =
        syncedProj.files.find((f) => f.id === syncedProj.activeFileId) || syncedProj.files[0];
      if (!activeFile || !activeFile.content.trim()) {
        showNotice('err', 'Active C++ file is empty.');
        return;
      }
      const cases = singleIndex
        ? syncedProj.testCases[singleIndex - 1]
          ? [syncedProj.testCases[singleIndex - 1]]
          : []
        : syncedProj.testCases;
      if (cases.length === 0) {
        showNotice('err', 'No test cases available to run.');
        return;
      }

      activeExecAbortRef.current?.abort();
      const controller = new AbortController();
      activeExecAbortRef.current = controller;

      setExecutionPhase('running');
      const results: TestCaseResult[] = [];
      const timeLimitMs = syncedProj.compiler.cpuTimeLimitSec * 1000;

      try {
        const bundled = bundleCppSourceForExecution(
          activeFile,
          syncedProj.files,
          syncedProj.compiler.options
        );
        for (const tc of cases) {
          if (controller.signal.aborted) break;
          const rec = await callCompilerEndpoint(
            bundled.code,
            tc.input,
            false,
            syncedProj,
            controller.signal
          );
          const statusId =
            rec.errorType === 'compilation_error'
              ? 6
              : rec.errorType === 'timeout'
              ? 5
              : rec.errorType === 'runtime_error'
              ? 11
              : rec.errorType === 'compiler_api_error' ||
                rec.errorType === 'judge0_api_error' ||
                rec.errorType === 'network_error' ||
                rec.errorType === 'auth_required' ||
                rec.errorType === 'email_not_verified' ||
                rec.errorType === 'invalid_auth_token'
              ? 13
              : 3;

          const verdict = evaluateTestCaseVerdict({
            statusId,
            actualOutput: rec.stdout,
            expectedOutput: tc.expectedOutput,
            executionTimeMs: rec.executionTimeMs,
            timeLimitMs,
          });

          results.push({
            testCaseId: tc.id,
            testCaseName: tc.name,
            verdict,
            actualOutput: rec.stdout,
            expectedOutput: tc.expectedOutput,
            stderr: rec.stderr,
            compileOutput: rec.compileOutput,
            executionTimeMs: rec.executionTimeMs,
            memoryUsageKb: rec.memoryUsageKb,
            exitCode: rec.exitCode,
          });

          if (verdict === 'CE' || verdict === 'ERR') {
            break;
          }
        }

        if (!controller.signal.aborted) {
          updateActiveProject((p) => ({
            ...p,
            lastTestResults: results,
          }));

          const overall = summarizeOverallVerdict(results);
          const failedCount = results.filter((r) => r.verdict !== 'AC').length;
          const summaryObj = {
            overallVerdict: overall,
            passed: results.length - failedCount,
            total: results.length,
            maxTimeMs: results.reduce((m, r) => Math.max(m, r.executionTimeMs), 0),
          };
          const evtType: ConnectionEventType = failedCount > 0 ? 'test.failed' : 'test.completed';
          emitWidgetTypeSignals(['test-case-manager', 'test-runner-suite', 'test-results'], 'test-results', results, evtType);
          emitWidgetTypeSignals(['test-case-manager', 'test-runner-suite'], 'verdict-summary', summaryObj, evtType);
          emitWidgetTypeSignals(['test-results', 'verdict'], 'overall-verdict', overall, evtType);
          emitWidgetTypeSignals(['test-results'], 'failed-count', failedCount, evtType);
          emitWidgetTypeSignals(['verdict'], 'is-ac', failedCount === 0 && results.length > 0, evtType);
          emitWidgetTypeSignals(
            ['test-case-manager', 'test-runner-suite'],
            failedCount > 0 ? 'on-test-failed' : 'on-test-completed',
            summaryObj,
            evtType
          );
        }
      } catch (err: unknown) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          showNotice('err', err instanceof Error ? err.message : 'Test execution failed.');
        }
      } finally {
        if (activeExecAbortRef.current === controller) {
          activeExecAbortRef.current = null;
        }
        setExecutionPhase('idle');
      }
    },
    [activeProject, callCompilerEndpoint, emitWidgetTypeSignals, openAuthModal, showNotice, syncDirtyEditorsNow, updateActiveProject, user]
  );
  runAllTestCasesRef.current = runAllTestCases;

  const runStressTest = useCallback(
    async (params: {
      bruteCode: string;
      trials: number;
      kind: RandomInputKind;
      count: number;
      minVal: number;
      maxVal: number;
    }) => {
      const syncedProj = syncDirtyEditorsNow() || activeProject;
      if (!syncedProj) return { status: 'No active project.' };
      const activeUser = user || auth.currentUser;
      if (!activeUser) {
        openAuthModal('signin');
        return { status: 'Sign in with a verified email to run stress tests.' };
      }
      if (!activeUser.emailVerified) {
        openAuthModal('verify');
        return { status: 'Verify your email address before running stress tests.' };
      }
      const activeFile =
        syncedProj.files.find((f) => f.id === syncedProj.activeFileId) || syncedProj.files[0];
      if (!activeFile || !activeFile.content.trim()) {
        return { status: 'Active C++ file is empty.' };
      }

      activeExecAbortRef.current?.abort();
      const controller = new AbortController();
      activeExecAbortRef.current = controller;
      setExecutionPhase('running');

      const bundledMain = bundleCppSourceForExecution(
        activeFile,
        syncedProj.files,
        syncedProj.compiler.options
      );
      const bundledBrute = bundleCppSourceForExecution(
        { name: '__brute.cpp', content: params.bruteCode },
        syncedProj.files,
        syncedProj.compiler.options
      );

      try {
        for (let t = 1; t <= params.trials; t++) {
          if (controller.signal.aborted) {
            return { status: 'Stress test stopped by user.' };
          }
          const input = generateRandomTestInput({
            kind: params.kind,
            count: params.count,
            minVal: params.minVal,
            maxVal: params.maxVal,
          });
          const [mainRec, bruteRec] = await Promise.all([
            callCompilerEndpoint(bundledMain.code, input, false, syncedProj, controller.signal),
            callCompilerEndpoint(bundledBrute.code, input, false, syncedProj, controller.signal),
          ]);
          if (controller.signal.aborted) {
            return { status: 'Stress test stopped by user.' };
          }
          if (mainRec.errorType !== 'none' || bruteRec.errorType !== 'none') {
            return {
              status: `Stopped on trial #${t}: ${mainRec.errorType !== 'none' ? mainRec.statusDescription : bruteRec.statusDescription}`,
              counterexample: input,
              mainOut: mainRec.stdout,
              bruteOut: bruteRec.stdout,
            };
          }
          if (normalizeJudgeOutput(mainRec.stdout) !== normalizeJudgeOutput(bruteRec.stdout)) {
            return {
              status: `Mismatch found on trial #${t}!`,
              counterexample: input,
              mainOut: mainRec.stdout,
              bruteOut: bruteRec.stdout,
            };
          }
        }
        return { status: `All ${params.trials} stress test trials matched!` };
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return { status: 'Stress test stopped by user.' };
        }
        return {
          status: `Stress test error: ${err instanceof Error ? err.message : 'Execution failed'}`,
        };
      } finally {
        if (activeExecAbortRef.current === controller) {
          activeExecAbortRef.current = null;
        }
        setExecutionPhase('idle');
      }
    },
    [activeProject, callCompilerEndpoint, openAuthModal, syncDirtyEditorsNow, user]
  );

  // Backup Export & Import
  const handleExportBackup = useCallback(() => {
    const payload: BackupPayload = {
      app: 'YuzuCode',
      version: 2,
      exportedAt: Date.now(),
      settings,
      projects,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yuzucode-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('ok', 'JSON backup exported.');
  }, [projects, settings, showNotice]);

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const check = validateBackupPayload(parsed);
        if (!check.valid) {
          setImportError(check.error);
          return;
        }
        setImportError('');
        setPendingImportBackup(check.data);
      } catch {
        setImportError('Selected file is not valid JSON.');
      }
    };
    reader.readAsText(file);
  };

  const confirmImportBackup = async () => {
    if (!pendingImportBackup) return;
    try {
      await replaceAllBackupData(pendingImportBackup);
      setProjects(pendingImportBackup.projects);
      setSettings(pendingImportBackup.settings);
      setActiveProjectId(null);
      setPendingImportBackup(null);
      showNotice('ok', 'Backup imported and restored.');
    } catch (err: unknown) {
      showNotice('err', `Import failed: ${err instanceof Error ? err.message : 'IndexedDB error'}`);
    }
  };

  const extensionHostBridge = useMemo<ExtensionHostBridge>(
    () => ({
      getCode: () => {
        const proj = activeProjectRef.current;
        if (!proj) return '';
        const f = proj.files.find((item) => item.id === proj.activeFileId) || proj.files[0];
        return f?.content || '';
      },
      setCode: (nextCode: string) => {
        const proj = activeProjectRef.current;
        if (!proj) return;
        const fid = proj.activeFileId || proj.files[0]?.id;
        if (!fid) return;
        updateActiveProject((p) => ({
          ...p,
          files: p.files.map((f) =>
            f.id === fid ? { ...f, content: nextCode, updatedAt: Date.now() } : f
          ),
        }));
      },
      getSelection: () => {
        const proj = activeProjectRef.current;
        if (!proj) return { from: 0, to: 0, text: '' };
        const editors = Object.values(proj.workspace.widgets).filter((w) => w.type === 'code-editor');
        if (!editors[0]) return { from: 0, to: 0, text: '' };
        return editorActionsRef.current[editors[0].id]?.getSelection() ?? { from: 0, to: 0, text: '' };
      },
      insertText: (text: string) => {
        const proj = activeProjectRef.current;
        if (!proj) return;
        const editors = Object.values(proj.workspace.widgets).filter((w) => w.type === 'code-editor');
        if (editors[0]) {
          editorActionsRef.current[editors[0].id]?.insertText(text);
        }
      },
      listFiles: () =>
        (activeProjectRef.current?.files || []).map((f) => ({
          id: f.id,
          name: f.name,
          updatedAt: f.updatedAt,
        })),
      getActiveFile: () => {
        const proj = activeProjectRef.current;
        if (!proj) return null;
        const f = proj.files.find((item) => item.id === proj.activeFileId) || proj.files[0];
        return f ? { id: f.id, name: f.name, content: f.content, updatedAt: f.updatedAt } : null;
      },
      readFile: (idOrName: string) => {
        const proj = activeProjectRef.current;
        if (!proj) return null;
        const found = proj.files.find((f) => f.id === idOrName || f.name === idOrName);
        return found ? found.content : null;
      },
      writeFile: (idOrName: string, content: string) => {
        updateActiveProject((p) => ({
          ...p,
          files: p.files.map((f) =>
            f.id === idOrName || f.name === idOrName ? { ...f, content, updatedAt: Date.now() } : f
          ),
        }));
      },
      createFile: (rawName: string, content = '') => {
        const check = validateNewProjectFile(activeProjectRef.current, rawName);
        if (!check.ok) {
          throw new Error(check.error);
        }
        const newId = createId('file');
        const name = check.name;
        updateActiveProject((p) => {
          const nextWidgets = { ...p.workspace.widgets };
          const firstEditor = Object.values(nextWidgets).find((w) => w.type === 'code-editor');
          if (firstEditor) {
            const tabs = Array.isArray(firstEditor.state.openTabIds)
              ? (firstEditor.state.openTabIds as string[])
              : [];
            nextWidgets[firstEditor.id] = {
              ...firstEditor,
              state: {
                ...firstEditor.state,
                openTabIds: [...tabs, newId],
                activeTabId: newId,
              },
            };
          }
          return {
            ...p,
            files: [
              ...p.files,
              { id: newId, name, content, order: p.files.length, updatedAt: Date.now() },
            ],
            activeFileId: newId,
            workspace: { ...p.workspace, widgets: nextWidgets },
          };
        });
        return newId;
      },
      runActive: async (stdinOverride?: string) => {
        if (!runActiveCodeRef.current) return null;
        return runActiveCodeRef.current(stdinOverride, false);
      },
      compileOnly: async () => {
        if (!runActiveCodeRef.current) return null;
        return runActiveCodeRef.current('', true);
      },
      runTests: async () => {
        if (runAllTestCasesRef.current) {
          await runAllTestCasesRef.current();
        }
        const results = activeProjectRef.current?.lastTestResults || [];
        return {
          passed: results.filter((r) => r.verdict === 'AC').length,
          total: results.length,
        };
      },
      getLastExecution: () => activeProjectRef.current?.lastExecution || null,
      getThemeTokens: () => {
        const td = effectiveThemeDefRef.current;
        return {
          themeId: td?.id || 'yuzu-light',
          name: td?.name || 'Yuzu Light',
          tone: td?.tone || 'light',
          colors: (td?.colors as unknown as Record<string, string>) || {},
        };
      },
      notify: (kind: 'ok' | 'err' | 'warn', message: string) => {
        showNotice(kind === 'err' ? 'err' : 'ok', message);
      },
      registerCommand: (
        extensionId: string,
        commandId: string,
        title: string,
        handler: () => void | Promise<void>
      ) => {
        const fullId = `ext:${extensionId}:${commandId}`;
        setRuntimePluginCommands((prev) => {
          const nextCmd: PaletteCommand = {
            id: fullId,
            title,
            category: 'Extensions',
            run: () => void handler(),
          };
          const exists = prev.some((c) => c.id === fullId);
          return exists ? prev.map((c) => (c.id === fullId ? nextCmd : c)) : [...prev, nextCmd];
        });
      },
      unregisterCommand: (extensionId: string, commandId: string) => {
        const fullId = `ext:${extensionId}:${commandId}`;
        setRuntimePluginCommands((prev) => prev.filter((c) => c.id !== fullId));
      },
      unregisterExtensionCommands: (extensionId: string) => {
        const prefix = `ext:${extensionId}:`;
        setRuntimePluginCommands((prev) => prev.filter((c) => !c.id.startsWith(prefix)));
      },
      executeCommand: (extensionId: string, commandId: string) => {
        const fullId = `ext:${extensionId}:${commandId}`;
        const found = allPluginCommandsRef.current.find(
          (c) => c.id === fullId || c.id === commandId
        );
        if (!found) return false;
        found.run();
        return true;
      },
      emitWidgetPort: (widgetId: string, portId: string, payload: unknown) => {
        emitWidgetSignalRef.current?.(widgetId, portId, payload);
      },
      updateWidgetMeta: (
        widgetId: string,
        patch: { title?: string; state?: Record<string, unknown> }
      ) => {
        updateActiveProject((p) => {
          const w = p.workspace.widgets[widgetId];
          if (!w) return p;
          return {
            ...p,
            workspace: {
              ...p.workspace,
              widgets: {
                ...p.workspace.widgets,
                [widgetId]: {
                  ...w,
                  appearance: patch.title ? { ...w.appearance, title: patch.title } : w.appearance,
                  state: patch.state ? { ...w.state, ...patch.state } : w.state,
                },
              },
            },
          };
        });
      },
      getWidgetState: (widgetId: string) =>
        activeProjectRef.current?.workspace.widgets[widgetId]?.state || {},
    }),
    [showNotice, updateActiveProject]
  );

  const runInstalledPlugin = useCallback(
    async (ext: InstalledExtensionRecord, triggerNodeId?: string) => {
      const label = ext.manifest.displayName || ext.manifest.name;
      if (ext.kind !== 'plugin') {
        showNotice('err', `"${label}" is not a runnable plugin.`);
        return;
      }
      if (ext.pluginWorkflow && ext.pluginWorkflow.nodes.length > 0) {
        const granted = extensionPermissionsMapRef.current[ext.id];
        const res = await runPluginWorkflow(
          ext.id,
          ext.pluginWorkflow,
          extensionHostBridge,
          granted,
          triggerNodeId
        );
        if (!res.ok) {
          showNotice('err', res.error || `Plugin "${label}" execution failed.`);
        } else {
          showNotice('ok', `Plugin "${label}" executed (${res.steps.length} steps).`);
        }
        return;
      }
      if (hasRunnablePluginCode(ext)) {
        const prefix = `ext:${ext.id}:`;
        const registered = allPluginCommandsRef.current.find((c) => c.id.startsWith(prefix));
        if (registered) {
          registered.run();
          return;
        }
      }
      showNotice('err', `"${label}" has no runnable plugin workflow or command handler.`);
    },
    [extensionHostBridge, showNotice]
  );
  runPluginNowRef.current = runInstalledPlugin;

  const triggerEnabledPlugins = useCallback(
    (triggerKind: string) => {
      const enabledPlugins = installedExtensionsRef.current.filter(
        (ext) => ext.kind === 'plugin' && ext.enabled && ext.pluginWorkflow
      );
      for (const ext of enabledPlugins) {
        const wf = ext.pluginWorkflow!;
        for (const node of wf.nodes) {
          if (node.kind === triggerKind) {
            void runPluginWorkflow(
              ext.id,
              wf,
              extensionHostBridge,
              extensionPermissionsMapRef.current[ext.id],
              node.id
            );
          }
        }
      }
    },
    [extensionHostBridge]
  );
  triggerEnabledPluginsRef.current = triggerEnabledPlugins;

  // Register palette commands declared by enabled plugins
  useEffect(() => {
    const nextCmds: PaletteCommand[] = [];
    for (const ext of installedExtensions) {
      if (ext.kind !== 'plugin' || !ext.enabled || !ext.pluginWorkflow) continue;
      const wf = ext.pluginWorkflow;
      const extLabel = ext.manifest.displayName || ext.manifest.name;
      for (const node of wf.nodes) {
        if (node.kind === 'trigger.manual' || node.kind === 'trigger.button-click') {
          const title = String(node.config.title || node.title || `${extLabel}: Run`);
          const cmdId = String(node.config.commandId || node.id);
          nextCmds.push({
            id: `ext:${ext.id}:${cmdId}`,
            title: `${extLabel} — ${title}`,
            category: 'Extensions',
            run: () => void runInstalledPlugin(ext, node.id),
          });
        }
      }
    }
    setWorkflowPluginCommands(nextCmds);
  }, [installedExtensions, runInstalledPlugin]);

  const pluginCommands = useMemo<PaletteCommand[]>(() => {
    const merged = new Map<string, PaletteCommand>();
    for (const c of workflowPluginCommands) merged.set(c.id, c);
    for (const c of runtimePluginCommands) merged.set(c.id, c);
    return Array.from(merged.values());
  }, [workflowPluginCommands, runtimePluginCommands]);
  allPluginCommandsRef.current = pluginCommands;

  const activeRunnablePlugins = useMemo(
    () => installedExtensions.filter((ext) => ext.enabled && hasRunnablePluginCode(ext)),
    [installedExtensions]
  );

  // Unified Command Palette registry
  const paletteCommands = useMemo<PaletteCommand[]>(() => {
    const activeFile = activeProject?.files.find((f) => f.id === activeProject.activeFileId);
    const cmds: PaletteCommand[] = [
      {
        id: 'exec-run',
        title: 'Run Active File',
        category: 'Execution',
        shortcut: settings.shortcuts['run-active'],
        disabledReason: !activeProject ? 'Open a project first.' : !activeFile ? 'No active C++ file selected.' : undefined,
        run: () => void runActiveCode(undefined, false),
      },
      {
        id: 'exec-compile',
        title: 'Compile Active File (Build Only)',
        category: 'Execution',
        shortcut: settings.shortcuts['compile-active'],
        disabledReason: !activeProject ? 'Open a project first.' : !activeFile ? 'No active C++ file selected.' : undefined,
        run: () => void runActiveCode('', true),
      },
      {
        id: 'editor-format',
        title: 'Format C++ File',
        category: 'Editor',
        shortcut: settings.shortcuts['format-file'],
        disabledReason: !activeFile ? 'No active C++ file open to format.' : undefined,
        run: () => activeFile && formatFileById(activeFile.id),
      },
      {
        id: 'editor-toggle-minimap',
        title: settings.editorMinimap ? 'Disable Editor Minimap' : 'Enable Editor Minimap',
        category: 'Editor',
        run: () => updateGlobalSettings((s) => ({ ...s, editorMinimap: !s.editorMinimap })),
      },
      {
        id: 'editor-toggle-wrap',
        title: settings.editorWordWrap ? 'Disable Word Wrap' : 'Enable Word Wrap',
        category: 'Editor',
        run: () => updateGlobalSettings((s) => ({ ...s, editorWordWrap: !s.editorWordWrap })),
      },
      {
        id: 'cp-run-tests',
        title: 'Run All Test Cases',
        category: 'Competitive Programming',
        disabledReason:
          !activeProject || activeProject.testCases.length === 0
            ? 'Add at least one test case first.'
            : undefined,
        run: () => void runAllTestCases(),
      },
      {
        id: 'cp-import-samples',
        title: 'Import Sample Test Cases',
        category: 'Competitive Programming',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => setShowSampleImport(true),
      },
      {
        id: 'store-open',
        title: 'Open Widget Store',
        category: 'Widgets',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => setShowStore(true),
      },
      {
        id: 'connection-editor-open',
        title: 'Open Widget Connection Editor',
        category: 'Connections',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => setShowConnectionEditor(true),
      },
      {
        id: 'connection-graph-validate',
        title: 'Validate Connection Graph',
        category: 'Connections',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => {
          if (!activeProject) return;
          const res = validateEntireGraph(
            activeProject.connectionGraph || createDefaultConnectionGraph(),
            activeProject.workspace.widgets
          );
          if (res.issues.length === 0) {
            showNotice('ok', 'Connection graph is valid with zero issues.');
          } else {
            showNotice('err', `Connection validation: ${res.issues[0].message} (${res.issues.length} issue(s))`);
          }
        },
      },
      {
        id: 'layout-pack-tightly',
        title: 'Pack Panels Tightly (Remove Gaps)',
        category: 'Layout',
        disabledReason:
          !activeProject || activeProject.workspace.panels.length === 0
            ? 'Add at least one widget first.'
            : undefined,
        run: () =>
          updateActiveProject((p) => ({
            ...p,
            workspace: {
              ...p.workspace,
              gridGap: 0,
              tightLayoutMigrated: true,
              panels: packPanelsTightly(p.workspace.panels, (wId) => {
                const w = p.workspace.widgets[wId];
                const cat = getCatalogItem(w?.type || 'notepad');
                return {
                  widgetType: w?.type || 'notepad',
                  defaultColSpan: cat.defaultColSpan,
                  defaultRowSpan: cat.defaultRowSpan,
                };
              }),
            },
          })),
      },
      {
        id: 'layout-clear',
        title: 'Clear Workspace Widgets',
        category: 'Layout',
        disabledReason:
          !activeProject || activeProject.workspace.panels.length === 0
            ? 'Workspace is already blank.'
            : undefined,
        requiresConfirmation: 'Remove all placed widgets from this workspace? Your source files will be preserved.',
        run: () =>
          updateActiveProject((p) => {
            let nextGraph = p.connectionGraph || createDefaultConnectionGraph();
            for (const wid of Object.keys(p.workspace.widgets)) {
              nextGraph = removeWidgetAndCleanupConnections(nextGraph, wid).graph;
            }
            return {
              ...p,
              workspace: { ...p.workspace, panels: [], widgets: {} },
              connectionGraph: nextGraph,
            };
          }),
      },
      {
        id: 'term-close-all',
        title: 'Close All Terminal Widgets',
        category: 'Terminal',
        disabledReason:
          !activeProject ||
          !Object.values(activeProject.workspace.widgets).some((w) => w.type === 'terminal')
            ? 'No Terminal widget is currently open.'
            : undefined,
        run: () => {
          if (!activeProject) return;
          const termIds = Object.values(activeProject.workspace.widgets)
            .filter((w) => w.type === 'terminal')
            .map((w) => w.id);
          for (const id of termIds) executeCloseWidget(id);
        },
      },
      {
        id: 'theme-light',
        title: 'Switch Theme to Yuzu Light',
        category: 'Settings',
        run: () => updateGlobalSettings((s) => ({ ...s, theme: 'yuzu-light' })),
      },
      {
        id: 'theme-dark',
        title: 'Switch Theme to Yuzu Dark',
        category: 'Settings',
        run: () => updateGlobalSettings((s) => ({ ...s, theme: 'yuzu-dark' })),
      },
      {
        id: 'theme-citrus',
        title: 'Switch Theme to Yuzu Citrus',
        category: 'Settings',
        run: () => updateGlobalSettings((s) => ({ ...s, theme: 'yuzu-citrus' })),
      },
      {
        id: 'proj-save',
        title: 'Save Project Now',
        category: 'Project',
        shortcut: settings.shortcuts['save-project'],
        disabledReason: !activeProject ? 'No active project open.' : undefined,
        run: () => void flushProjectSave(),
      },
      {
        id: 'nav-home',
        title: 'Return to Home / Project Manager',
        category: 'Project',
        run: () => {
          void flushProjectSave();
          closeFullScreenView();
          userNavigatedHomeRef.current = true;
          setActiveProjectId(null);
        },
      },
      {
        id: 'marketplace-open',
        title: 'Open Extension Marketplace',
        category: 'Extensions',
        run: () => openMarketplaceView('discover'),
      },
      {
        id: 'devhub-open',
        title: 'Open Developer Hub (Build Extensions & Themes)',
        category: 'Extensions',
        run: () => openDeveloperHubView('overview'),
      },
      {
        id: 'theme-store-open',
        title: 'Open Marketplace: Themes',
        category: 'Settings',
        shortcut: settings.shortcuts['open-theme-store'],
        run: () => openMarketplaceView('themes'),
      },
      {
        id: 'backup-export',
        title: 'Export JSON Backup',
        category: 'Settings',
        run: handleExportBackup,
      },
      {
        id: 'exec-stop',
        title: 'Stop Active Execution',
        category: 'Execution',
        disabledReason: executionPhase === 'idle' ? 'No execution is currently running.' : undefined,
        run: handleStopExecution,
      },
      {
        id: 'settings-open',
        title: 'Open Settings Drawer',
        category: 'Settings',
        shortcut: settings.shortcuts['toggle-settings'],
        run: () => setShowGlobalSettings(true),
      },
      {
        id: 'layout-toggle-edit-mode',
        title: settings.workspaceEditMode ? 'Lock Workspace Layout' : 'Enable Workspace Edit Mode',
        category: 'Layout',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => updateGlobalSettings((s) => ({ ...s, workspaceEditMode: !s.workspaceEditMode })),
      },
      {
        id: 'view-toggle-activity-bar',
        title: settings.activityBarVisible ? 'Hide Activity Bar' : 'Show Activity Bar',
        category: 'View',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => updateGlobalSettings((s) => ({ ...s, activityBarVisible: !s.activityBarVisible })),
      },
      {
        id: 'view-toggle-status-bar',
        title: settings.statusBarVisible ? 'Hide Status Bar' : 'Show Status Bar',
        category: 'View',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => updateGlobalSettings((s) => ({ ...s, statusBarVisible: !s.statusBarVisible })),
      },
      {
        id: 'view-toggle-widget-headers',
        title: settings.widgetHeadersVisible
          ? 'Hide Widget Header Bars'
          : 'Show Widget Header Bars',
        category: 'View',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () =>
          updateGlobalSettings((s) => ({ ...s, widgetHeadersVisible: !s.widgetHeadersVisible })),
      },
      {
        id: 'view-toggle-collapsible-widget-headers',
        title: settings.collapsibleWidgetHeaders
          ? 'Disable Collapsible Widget Header Bars'
          : 'Enable Collapsible Widget Header Bars',
        category: 'View',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () =>
          updateGlobalSettings((s) => ({
            ...s,
            collapsibleWidgetHeaders: !s.collapsibleWidgetHeaders,
          })),
      },
      {
        id: 'view-toggle-bottom-panel',
        title: bottomPanelOpen ? 'Hide Integrated Bottom Panel' : 'Show Integrated Bottom Panel',
        category: 'View',
        shortcut: 'Ctrl+J',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => setBottomPanelOpen((v) => !v),
      },
      {
        id: 'panel-ai',
        title: 'Open Side Panel: AI Assistant',
        category: 'AI & Tools',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () =>
          updateGlobalSettings((s) => ({
            ...s,
            sidePanelOpen: true,
            activeActivitySection: 'ai',
          })),
      },
      {
        id: 'panel-git',
        title: 'Open Side Panel: Git Source Control',
        category: 'AI & Tools',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () =>
          updateGlobalSettings((s) => ({
            ...s,
            sidePanelOpen: true,
            activeActivitySection: 'git',
          })),
      },
      {
        id: 'panel-search',
        title: 'Open Side Panel: Global Search',
        category: 'Editor',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () =>
          updateGlobalSettings((s) => ({
            ...s,
            sidePanelOpen: true,
            activeActivitySection: 'search',
          })),
      },
      {
        id: 'panel-problems',
        title: 'Open Side Panel: Problems & Diagnostics',
        category: 'Execution',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () =>
          updateGlobalSettings((s) => ({
            ...s,
            sidePanelOpen: true,
            activeActivitySection: 'problems',
          })),
      },
      {
        id: 'proj-export-json',
        title: 'Export Active Project JSON',
        category: 'Project',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => activeProject && handleExportProjectJson(activeProject.id),
      },
      {
        id: 'layout-save-preset',
        title: 'Save / Manage Custom Layout Presets',
        category: 'Layout',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => setShowSaveLayoutModal(true),
      },
    ];

    // Switch saved / preset layouts
    for (const lay of allAvailableLayouts) {
      cmds.push({
        id: `apply-layout-${lay.id}`,
        title: `Switch Layout: ${lay.name}`,
        category: 'Layout',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => applySavedLayout(lay, true),
      });
    }

    // Open project files directly
    if (activeProject) {
      for (const f of activeProject.files) {
        cmds.push({
          id: `open-file-${f.id}`,
          title: `Open File: ${f.name}`,
          category: 'Files',
          run: () => jumpToFileLine(f.id, 1),
        });
      }
    }

    // Add quick commands for adding every widget from the catalog
    for (const item of WIDGET_CATALOG) {
      cmds.push({
        id: `add-widget-${item.type}`,
        title: `Add Widget: ${item.name}`,
        category: 'Widgets',
        disabledReason: !activeProject ? 'Open a project first.' : undefined,
        run: () => addWidgetToWorkspace(item.type),
      });
    }

    // Add quick project switchers
    for (const p of projects.filter((pr) => !pr.trashedAt && pr.id !== activeProjectId)) {
      cmds.push({
        id: `switch-proj-${p.id}`,
        title: `Switch Project: ${p.name}`,
        category: 'Project',
        run: () => openProjectById(p.id),
      });
    }

    // Registered Extension Plugin commands
    for (const pc of pluginCommands) {
      cmds.push(pc);
    }

    return cmds;
  }, [
    activeProject,
    activeProjectId,
    allAvailableLayouts,
    executionPhase,
    projects,
    settings,
    runActiveCode,
    handleStopExecution,
    runAllTestCases,
    formatFileById,
    updateGlobalSettings,
    updateActiveProject,
    executeCloseWidget,
    flushProjectSave,
    addWidgetToWorkspace,
    applySavedLayout,
    jumpToFileLine,
    handleExportBackup,
    handleExportProjectJson,
    openProjectById,
    openMarketplaceView,
    openDeveloperHubView,
    closeFullScreenView,
    pluginCommands,
    bottomPanelOpen,
    showNotice,
  ]);

  flushProjectSaveRef.current = flushProjectSave;
  formatFileByIdRef.current = formatFileById;

  // Dynamic global keyboard shortcuts (stable single listener reading latest refs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const sc = latestSettingsRef.current.shortcuts;
      const currProj = activeProjectRef.current;
      if (matchesShortcut(e, sc['command-palette'])) {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
      } else if (matchesShortcut(e, sc['save-project'])) {
        e.preventDefault();
        if (currProj) void flushProjectSaveRef.current?.();
      } else if (matchesShortcut(e, sc['run-active'])) {
        if (currProj) {
          e.preventDefault();
          void runActiveCodeRef.current?.(undefined, false);
        }
      } else if (matchesShortcut(e, sc['compile-active'])) {
        if (currProj) {
          e.preventDefault();
          void runActiveCodeRef.current?.('', true);
        }
      } else if (matchesShortcut(e, sc['open-widget-store'])) {
        if (currProj) {
          e.preventDefault();
          setShowStore((v) => !v);
        }
      } else if (matchesShortcut(e, sc['open-theme-store'])) {
        e.preventDefault();
        setFullScreenView((prev) =>
          prev?.view === 'marketplace' && prev.tab === 'themes'
            ? null
            : { view: 'marketplace', tab: 'themes' }
        );
      } else if (matchesShortcut(e, sc['toggle-settings'])) {
        e.preventDefault();
        setShowGlobalSettings((v) => !v);
      } else if (matchesShortcut(e, sc['format-file'])) {
        const fid = currProj?.activeFileId || currProj?.files[0]?.id;
        if (fid) {
          e.preventDefault();
          formatFileByIdRef.current?.(fid);
        }
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'j') {
        if (currProj) {
          e.preventDefault();
          setBottomPanelOpen((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const ideContext: IdeActionsContext | null = useMemo(
    () =>
      activeProject
        ? {
            project: activeProject,
            allProjects: projects,
            settings,
            isExecuting: executionPhase !== 'idle',
            executionPhase,
            pendingAiSelection,
            setPendingAiSelection,
            updateProject: updateActiveProject,
            updateWidgetState,
            updateGlobalSettings,
            runActiveCode,
            runAllTestCases,
            runStressTest,
            stopExecution: handleStopExecution,
            switchProject: openProjectById,
            openInNewEditorWidget,
            jumpToFileLine,
            applySavedLayout,
            createNewFile,
            renameFile,
            deleteFile,
            moveFileOrder,
            formatFileById,
            insertTextIntoActiveEditor,
            registerEditorActions,
            onCursorPositionChange: handleCursorPositionChange,
            onSendSelectionToAi: handleSendSelectionToAi,
            openWidgetSettings: (wId) => {
              setSettingsPanelWidgetId(wId);
              setShowWidgetSettingsPanel(true);
            },
            duplicateWidget,
            closeWidget: requestCloseWidget,
            activeThemeDef: effectiveThemeDef,
            openThemeStore: () => openMarketplaceView('themes'),
            openMarketplace: (tab, focusId) =>
              openMarketplaceView((tab as MarketplaceTab) || 'discover', focusId),
            openDeveloperHub: (section, projectId) =>
              openDeveloperHubView((section as DeveloperHubSection) || 'overview', projectId),
            installedExtensions,
            extensionPermissionsMap,
            extensionHostBridge,
            openGlobalSettings: () => setShowGlobalSettings(true),
            openSampleImport: () => setShowSampleImport(true),
            connectionNodeInputs,
            connectionNodeOutputs,
            connectionLogs,
            connectionErrors,
            emitWidgetSignal,
            openConnectionEditor: () => setShowConnectionEditor(true),
            onUpdateConnectionGraph: (nextGraph: ProjectConnectionGraph) =>
              updateActiveProject((p) => ({ ...p, connectionGraph: nextGraph })),
            onTestConnectionNodeOutput: (nodeId, portId, samplePayload) => {
              propagateConnectionNodeOutput(nodeId, portId, samplePayload, undefined, true);
              showNotice('ok', 'Triggered connection test signal downstream.');
            },
            onApplyConnectionTemplate: handleApplyConnectionTemplate,
            onClearConnectionLogsAndErrors: () => {
              setConnectionLogs([]);
              setConnectionErrors([]);
            },
            onSaveProjectNow: () => void flushProjectSave(),
            onNotice: showNotice,
          }
        : null,
    [
      activeProject,
      projects,
      settings,
      executionPhase,
      pendingAiSelection,
      updateActiveProject,
      updateWidgetState,
      updateGlobalSettings,
      runActiveCode,
      runAllTestCases,
      runStressTest,
      handleStopExecution,
      openProjectById,
      openInNewEditorWidget,
      jumpToFileLine,
      applySavedLayout,
      createNewFile,
      renameFile,
      deleteFile,
      moveFileOrder,
      formatFileById,
      insertTextIntoActiveEditor,
      registerEditorActions,
      handleCursorPositionChange,
      handleSendSelectionToAi,
      duplicateWidget,
      requestCloseWidget,
      effectiveThemeDef,
      openMarketplaceView,
      openDeveloperHubView,
      installedExtensions,
      extensionPermissionsMap,
      extensionHostBridge,
      connectionNodeInputs,
      connectionNodeOutputs,
      connectionLogs,
      connectionErrors,
      emitWidgetSignal,
      propagateConnectionNodeOutput,
      handleApplyConnectionTemplate,
      flushProjectSave,
      showNotice,
    ]
  );

  if (!isLoaded) {
    return (
      <div
        className="h-screen w-screen flex items-center justify-center text-sm font-medium"
        style={{ backgroundColor: 'var(--yuzu-bg)', color: 'var(--yuzu-text-muted)' }}
      >
        Loading YuzuCode workspace...
      </div>
    );
  }

  const handleClearExecutionHistoryAll = async () => {
    const cleared = projects.map((p) => ({
      ...p,
      lastExecution: null,
      executionHistory: [],
    }));
    setProjects(cleared);
    for (const p of cleared) {
      await saveProjectToDb(p).catch(() => undefined);
    }
    showNotice('ok', 'Cleared execution history across all projects.');
  };

  const handleResetAllLocalData = async () => {
    try {
      await clearAllIndexedDbData();
      clearUserSyncCache();
      lastSyncedSettingsHashRef.current = '';
      lastSyncedProjectHashRef.current.clear();
      lastCheckedProjectObjRef.current.clear();
      setProjects([]);
      setSettings(DEFAULT_GLOBAL_SETTINGS);
      setActiveProjectId(null);
      setPreviewTheme(null);
      closeFullScreenView();
      showNotice('ok', 'All local IndexedDB projects, themes, and settings were reset.');
    } catch (err: unknown) {
      showNotice('err', err instanceof Error ? err.message : 'Failed to reset local data.');
    }
  };

  return (
    <>
      {fullScreenView?.view === 'marketplace' && user ? (
        <Suspense fallback={<FullScreenFallback />}>
          <ExtensionMarketplaceView
            initialTab={fullScreenView.tab}
            initialFocusExtensionId={fullScreenView.focusId}
            settings={settings}
            publishedExtensions={publishedExtensions}
            installedExtensions={installedExtensions}
            publishedThemes={publishedThemes}
            extensionThemes={extensionThemes}
            isLoadingPublishedThemes={isLoadingPublished}
            previewTheme={previewTheme}
            returnLabel={activeProject ? `Back to ${activeProject.name}` : 'Back to Home'}
            hasActiveProject={Boolean(activeProject)}
            cloudSyncState={cloudSyncState}
            lastSyncedAt={lastCloudSyncedAt}
            onSyncNow={() => void handleSyncNow()}
            onBack={closeFullScreenView}
            onOpenDeveloperHub={(section, projId) =>
              openDeveloperHubView(section || 'overview', projId)
            }
            onAddBuiltinWidgetToWorkspace={(type, customWidgetId) => {
              if (!activeProject) {
                showNotice('err', 'Open a C++ project first to place widgets on its workspace.');
                return;
              }
              addWidgetToWorkspace(type, undefined, undefined, undefined, undefined, customWidgetId);
              showNotice('ok', 'Widget added to workspace.');
            }}
            onAddExtensionWidgetToWorkspace={handleAddExtensionWidgetToWorkspace}
            onRunPluginNow={runInstalledPlugin}
            onStartPreviewTheme={(t) => setPreviewTheme(t)}
            onCancelPreviewTheme={() => setPreviewTheme(null)}
            onApplyTheme={(t) => {
              setPreviewTheme(null);
              updateGlobalSettings((s) => {
                let nextCommunity = s.communityThemes;
                let nextCustom = s.customThemes;
                if (t.origin === 'community' && t.authorUid) {
                  const exists = s.communityThemes.some((c) => c.id === t.id);
                  nextCommunity = exists
                    ? s.communityThemes.map((c) => (c.id === t.id ? t : c))
                    : [t, ...s.communityThemes];
                } else if (t.origin === 'custom') {
                  const exists = s.customThemes.some((c) => c.id === t.id);
                  nextCustom = exists
                    ? s.customThemes.map((c) => (c.id === t.id ? t : c))
                    : [t, ...s.customThemes];
                }
                return {
                  ...s,
                  theme: t.id,
                  appearance: clearManualThemeColorOverrides(s.appearance),
                  communityThemes: nextCommunity,
                  customThemes: nextCustom,
                  installedThemeIds: s.installedThemeIds.includes(t.id)
                    ? s.installedThemeIds
                    : [...s.installedThemeIds, t.id],
                };
              });
              showNotice('ok', `Applied theme "${t.name}".`);
            }}
            onInstallTheme={(t) => {
              updateGlobalSettings((s) => {
                let nextCommunity = s.communityThemes;
                if (t.origin === 'community' && t.authorUid) {
                  const exists = s.communityThemes.some((c) => c.id === t.id);
                  nextCommunity = exists
                    ? s.communityThemes.map((c) => (c.id === t.id ? t : c))
                    : [t, ...s.communityThemes];
                }
                return {
                  ...s,
                  communityThemes: nextCommunity,
                  installedThemeIds: s.installedThemeIds.includes(t.id)
                    ? s.installedThemeIds
                    : [...s.installedThemeIds, t.id],
                };
              });
              showNotice('ok', `Installed theme "${t.name}".`);
            }}
            onToggleFavoriteTheme={(themeId) => {
              updateGlobalSettings((s) => ({
                ...s,
                favoriteThemeIds: s.favoriteThemeIds.includes(themeId)
                  ? s.favoriteThemeIds.filter((id) => id !== themeId)
                  : [...s.favoriteThemeIds, themeId],
              }));
            }}
            onSaveCustomTheme={(customTheme, applyImmediately) => {
              const cleaned: ThemeDefinition = {
                ...customTheme,
                origin: 'custom',
                updatedAt: new Date().toISOString().slice(0, 10),
              };
              if (applyImmediately) setPreviewTheme(null);
              updateGlobalSettings((s) => {
                const exists = s.customThemes.some((t) => t.id === cleaned.id);
                const nextCustom = exists
                  ? s.customThemes.map((t) => (t.id === cleaned.id ? cleaned : t))
                  : [cleaned, ...s.customThemes];
                const nextInstalled = applyImmediately
                  ? s.installedThemeIds.includes(cleaned.id)
                    ? s.installedThemeIds
                    : [...s.installedThemeIds, cleaned.id]
                  : s.installedThemeIds;
                return {
                  ...s,
                  customThemes: nextCustom,
                  installedThemeIds: nextInstalled,
                  theme: applyImmediately ? cleaned.id : s.theme,
                  appearance: applyImmediately
                    ? clearManualThemeColorOverrides(s.appearance)
                    : s.appearance,
                };
              });
              showNotice(
                'ok',
                applyImmediately
                  ? `Saved & applied "${cleaned.name}".`
                  : `Saved draft theme "${cleaned.name}" locally.`
              );
            }}
            onDeleteCustomTheme={(themeId) => {
              updateGlobalSettings((s) => ({
                ...s,
                customThemes: s.customThemes.filter((t) => t.id !== themeId),
                installedThemeIds: s.installedThemeIds.filter((id) => id !== themeId),
                favoriteThemeIds: s.favoriteThemeIds.filter((id) => id !== themeId),
                theme: s.theme === themeId ? 'yuzu-light' : s.theme,
              }));
              showNotice('ok', 'Custom theme deleted.');
            }}
            onImportTheme={(importedTheme) => {
              updateGlobalSettings((s) => {
                if (importedTheme.origin === 'community') {
                  const exists = s.communityThemes.some((t) => t.id === importedTheme.id);
                  return {
                    ...s,
                    communityThemes: exists
                      ? s.communityThemes.map((t) => (t.id === importedTheme.id ? importedTheme : t))
                      : [importedTheme, ...s.communityThemes],
                    installedThemeIds: s.installedThemeIds.includes(importedTheme.id)
                      ? s.installedThemeIds
                      : [...s.installedThemeIds, importedTheme.id],
                  };
                }
                const asCustom: ThemeDefinition = { ...importedTheme, origin: 'custom' };
                const exists = s.customThemes.some((t) => t.id === asCustom.id);
                return {
                  ...s,
                  customThemes: exists
                    ? s.customThemes.map((t) => (t.id === asCustom.id ? asCustom : t))
                    : [asCustom, ...s.customThemes],
                  installedThemeIds: s.installedThemeIds.includes(asCustom.id)
                    ? s.installedThemeIds
                    : [...s.installedThemeIds, asCustom.id],
                };
              });
              showNotice('ok', `Imported theme "${importedTheme.name}".`);
            }}
            onDeleteCommunityTheme={(themeId) => {
              updateGlobalSettings((s) => ({
                ...s,
                communityThemes: s.communityThemes.filter((t) => t.id !== themeId),
                installedThemeIds: s.installedThemeIds.filter((id) => id !== themeId),
                favoriteThemeIds: s.favoriteThemeIds.filter((id) => id !== themeId),
                theme: s.theme === themeId ? 'yuzu-light' : s.theme,
              }));
              showNotice('ok', 'Imported community theme removed.');
            }}
            onRefreshAll={() => {
              void refreshPublishedThemes(false);
              void refreshLocalExtensions();
            }}
            onPublishTheme={async (themeToPublish, publisher) => {
              const published = await publishThemeToStore(themeToPublish, publisher);
              setPublishedThemes((prev) => {
                const exists = prev.some((t) => t.id === published.id);
                return exists
                  ? prev.map((t) => (t.id === published.id ? published : t))
                  : [published, ...prev];
              });
              updateGlobalSettings((s) => ({
                ...s,
                customThemes: s.customThemes.map((t) =>
                  t.id === themeToPublish.id ? { ...t, publishedThemeId: published.id } : t
                ),
                communityThemes: s.communityThemes.some((t) => t.id === published.id)
                  ? s.communityThemes.map((t) => (t.id === published.id ? published : t))
                  : [published, ...s.communityThemes],
                installedThemeIds: s.installedThemeIds.includes(published.id)
                  ? s.installedThemeIds
                  : [...s.installedThemeIds, published.id],
              }));
              showNotice('ok', `Published "${published.name}" to the public Theme Store!`);
              return published;
            }}
            onUnpublishTheme={async (themeId) => {
              await unpublishThemeFromStore(themeId);
              setPublishedThemes((prev) => prev.filter((t) => t.id !== themeId));
              updateGlobalSettings((s) => ({
                ...s,
                customThemes: s.customThemes.map((t) =>
                  t.publishedThemeId === themeId ? { ...t, publishedThemeId: undefined } : t
                ),
                communityThemes: s.communityThemes.filter((t) => t.id !== themeId),
                installedThemeIds: s.installedThemeIds.filter((id) => id !== themeId),
                favoriteThemeIds: s.favoriteThemeIds.filter((id) => id !== themeId),
                theme: s.theme === themeId ? 'yuzu-light' : s.theme,
              }));
              showNotice('ok', 'Theme unpublished from public store.');
            }}
            onToggleLikePublishedTheme={async (themeId, uid) => {
              const res = await toggleLikePublishedTheme(themeId, uid);
              setPublishedThemes((prev) =>
                prev.map((t) =>
                  t.id === themeId
                    ? { ...t, likeCount: Math.max(0, (t.likeCount || 0) + res.delta) }
                    : t
                )
              );
              return res.liked;
            }}
            onToggleFavoriteExtension={(itemId) => {
              updateGlobalSettings((s) => {
                const prev = s.favoriteExtensionIds || [];
                return {
                  ...s,
                  favoriteExtensionIds: prev.includes(itemId)
                    ? prev.filter((id) => id !== itemId)
                    : [itemId, ...prev].slice(0, 150),
                };
              });
            }}
            onToggleFavoriteBuiltinWidget={(widgetType) => {
              updateGlobalSettings((s) => ({
                ...s,
                favoriteWidgetIds: s.favoriteWidgetIds.includes(widgetType)
                  ? s.favoriteWidgetIds.filter((id) => id !== widgetType)
                  : [...s.favoriteWidgetIds, widgetType],
              }));
            }}
            onRecordStoreView={(itemUid) => {
              updateGlobalSettings((s) => {
                const prev = s.recentlyViewedStoreIds || [];
                return {
                  ...s,
                  recentlyViewedStoreIds: [itemUid, ...prev.filter((id) => id !== itemUid)].slice(0, 40),
                };
              });
            }}
            onClearStoreHistory={() => {
              updateGlobalSettings((s) => ({
                ...s,
                recentlyViewedStoreIds: [],
              }));
              showNotice('ok', 'Cleared Marketplace viewing history.');
            }}
            onCreateCustomWidget={(defInput) => {
              const created: CustomWidgetDefinition = {
                ...defInput,
                id: `cw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              };
              updateGlobalSettings((s) => ({
                ...s,
                customWidgetDefs: [created, ...s.customWidgetDefs],
              }));
              return created;
            }}
            onDeleteCustomWidgetDef={(defId) => {
              updateGlobalSettings((s) => ({
                ...s,
                customWidgetDefs: s.customWidgetDefs.filter((w) => w.id !== defId),
              }));
              showNotice('ok', 'Custom widget deleted.');
            }}
            onOpenCreatorProfile={openCreatorProfile}
            onOpenCreatorsDirectory={openCreatorsDirectory}
            onOpenMyProfile={openMyProfile}
            onNotice={showNotice}
          />
        </Suspense>
      ) : fullScreenView?.view === 'marketplace' ? (
        <FullScreenFallback />
      ) : fullScreenView?.view === 'devhub' ? (
        <Suspense fallback={<FullScreenFallback />}>
          <DeveloperHubView
            initialSection={fullScreenView.section}
            initialProjectId={fullScreenView.projectId}
            bridge={extensionHostBridge}
            themeSnapshot={{
              background: effectiveThemeDef.colors.background,
              surface: effectiveThemeDef.colors.surface,
              surfaceAlt: effectiveThemeDef.colors.surfaceAlt,
              border: effectiveThemeDef.colors.border,
              text: effectiveThemeDef.colors.text,
              textMuted: effectiveThemeDef.colors.textMuted,
              accent: effectiveThemeDef.colors.accent,
              accentText: effectiveThemeDef.colors.accentText,
              green: effectiveThemeDef.colors.green,
              red: effectiveThemeDef.colors.red,
            }}
            publishedExtensions={publishedExtensions}
            onRefreshPublished={() => {
              void refreshPublishedThemes(false);
              void refreshLocalExtensions();
            }}
            onApplyThemeNow={(themeDef) => {
              setPreviewTheme(null);
              updateGlobalSettings((s) => ({
                ...s,
                customThemes: s.customThemes.some((t) => t.id === themeDef.id)
                  ? s.customThemes.map((t) => (t.id === themeDef.id ? themeDef : t))
                  : [themeDef, ...s.customThemes],
                installedThemeIds: s.installedThemeIds.includes(themeDef.id)
                  ? s.installedThemeIds
                  : [...s.installedThemeIds, themeDef.id],
                theme: themeDef.id,
                appearance: clearManualThemeColorOverrides(s.appearance),
              }));
              showNotice('ok', `Applied theme "${themeDef.name}" immediately.`);
            }}
            onOpenMarketplace={() => openMarketplaceView('discover')}
            onBackToIde={closeFullScreenView}
            onNotice={showNotice}
            cloudSyncState={cloudSyncState}
            lastSyncedAt={lastCloudSyncedAt}
            onSyncNow={() => void handleSyncNow()}
            onOpenProfile={openMyProfile}
            onOpenCreators={openCreatorsDirectory}
          />
        </Suspense>
      ) : !activeProject || !ideContext ? (
        <Suspense fallback={<FullScreenFallback />}>
          <HomeView
            projects={projects}
            settings={settings}
            onCreateProject={(data) => void handleCreateProject(data)}
            onOpenProject={openProjectById}
            onRenameProject={(pid, name) => void handleRenameProject(pid, name)}
            onDuplicateProject={(pid) => void handleDuplicateProject(pid)}
            onToggleFavoriteProject={(pid) => void handleToggleFavoriteProject(pid)}
            onExportProjectJson={handleExportProjectJson}
            onMoveToTrash={(pid) => void handleMoveToTrash(pid)}
            onRestoreProject={(pid) => void handleRestoreProject(pid)}
            onDeletePermanently={(pid) => void handleDeletePermanently(pid)}
            onEmptyTrash={() => void handleEmptyTrash()}
            onOpenThemeStore={() => openMarketplaceView('themes')}
            onOpenMarketplace={() => openMarketplaceView('discover')}
            onOpenDeveloperHub={() => openDeveloperHubView('overview')}
            onOpenSettings={() => setShowGlobalSettings(true)}
            onOpenProfile={openMyProfile}
            onOpenCreators={openCreatorsDirectory}
            onOpenAiAdmin={() => setShowAiAdminModal(true)}
            onNotice={showNotice}
            cloudSyncState={cloudSyncState}
            lastCloudSyncedAt={lastCloudSyncedAt}
            onSyncNow={() => void handleSyncNow()}
          />
        </Suspense>
      ) : (
        <Suspense fallback={<FullScreenFallback />}>
          <div
            className="h-dvh w-screen flex flex-col overflow-hidden overscroll-none"
            style={{ backgroundColor: 'var(--yuzu-bg)', color: 'var(--yuzu-text)' }}
          >
          {/* Modular IDE Top Bar */}
          <IdeTopBar
            project={activeProject}
            allProjects={projects}
            settings={settings}
            isExecuting={executionPhase !== 'idle'}
            executionPhase={executionPhase}
            saveStatus={saveStatus}
            showConnectionEditor={showConnectionEditor}
            bottomPanelOpen={bottomPanelOpen}
            onGoHome={() => {
              void flushProjectSave();
              userNavigatedHomeRef.current = true;
              setActiveProjectId(null);
            }}
            onSwitchProject={(pid) => openProjectById(pid)}
            onSaveProject={() => void flushProjectSave()}
            onRunActive={() => void runActiveCode(undefined, false)}
            onCompileOnly={() => void runActiveCode('', true)}
            onStopExecution={handleStopExecution}
            onApplyLayout={(lay) => applySavedLayout(lay, true)}
            onOpenSaveLayoutPreset={() => setShowSaveLayoutModal(true)}
            onToggleEditMode={() =>
              updateGlobalSettings((s) => ({ ...s, workspaceEditMode: !s.workspaceEditMode }))
            }
            onOpenWidgetStore={() => setShowStore(true)}
            onOpenConnectionEditor={() => setShowConnectionEditor((v) => !v)}
            onToggleBottomPanel={() => setBottomPanelOpen((v) => !v)}
            onOpenSettings={() => setShowGlobalSettings(true)}
            onOpenThemeStore={() => openMarketplaceView('themes')}
            onOpenMarketplace={() => openMarketplaceView('discover')}
            onOpenDeveloperHub={() => openDeveloperHubView('overview')}
            onOpenProfile={openMyProfile}
            onOpenCreators={openCreatorsDirectory}
            onOpenAiAdmin={() => setShowAiAdminModal(true)}
            onOpenCommandPalette={() => setShowCommandPalette(true)}
            onExportProjectJson={() => handleExportProjectJson(activeProject.id)}
            onExportBackupJson={handleExportBackup}
            onUpdateSettings={updateGlobalSettings}
            onNotice={showNotice}
            cloudSyncState={cloudSyncState}
            lastCloudSyncedAt={lastCloudSyncedAt}
            onSyncNow={() => void handleSyncNow()}
          />

          {/* Main IDE Body: Activity Rail + Side Panel + Workspace/Connection Studio + Bottom Panel */}
          <div className="flex-1 min-h-0 flex overflow-hidden relative">
            <ActivityBarAndSidePanel
              ctx={ideContext}
              showConnectionEditor={showConnectionEditor}
              onGoHome={() => {
                void flushProjectSave();
                userNavigatedHomeRef.current = true;
                setActiveProjectId(null);
              }}
              onAddWidget={(type) => addWidgetToWorkspace(type)}
              onOpenWidgetStore={() => setShowStore(true)}
              onOpenFullSettings={() => setShowGlobalSettings(true)}
            />

            <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
              <div
                className="flex-1 min-w-0 min-h-0 flex overflow-hidden"
                onMouseDown={() => {
                  if (settings.sidePanelOpen && !settings.sidePanelPinned && settings.sidePanelAutoHide) {
                    updateGlobalSettings((s) => ({ ...s, sidePanelOpen: false }));
                  }
                }}
              >
                {showConnectionEditor ? (
                  <Suspense fallback={<PanelFallback />}>
                    <ConnectionEditorView
                      embedded
                      graph={activeProject.connectionGraph}
                      workspaceWidgets={activeProject.workspace.widgets}
                      templates={settings.connectionTemplates || []}
                      nodeInputs={connectionNodeInputs}
                      nodeOutputs={connectionNodeOutputs}
                      logs={connectionLogs}
                      errors={connectionErrors}
                      onUpdateGraph={(nextGraph) =>
                        updateActiveProject((p) => ({ ...p, connectionGraph: nextGraph }))
                      }
                      onTestNodeOutput={(nodeId, portId, samplePayload) => {
                        propagateConnectionNodeOutput(nodeId, portId, samplePayload, undefined, true);
                        showNotice('ok', 'Triggered connection test signal downstream.');
                      }}
                      onApplyTemplate={handleApplyConnectionTemplate}
                      onSaveTemplates={(updater) =>
                        updateGlobalSettings((s) => ({
                          ...s,
                          connectionTemplates: updater(s.connectionTemplates || []),
                        }))
                      }
                      onClearLogsAndErrors={() => {
                        setConnectionLogs([]);
                        setConnectionErrors([]);
                      }}
                      onSaveProjectNow={() => void flushProjectSave()}
                      onClose={() => setShowConnectionEditor(false)}
                      onNotice={showNotice}
                    />
                  </Suspense>
                ) : (
                  <WidgetWorkspace
                    workspace={activeProject.workspace}
                    editMode={settings.workspaceEditMode}
                    widgetHeadersVisible={settings.widgetHeadersVisible}
                    collapsibleWidgetHeaders={settings.collapsibleWidgetHeaders}
                    selectedWidgetIdForSettings={settingsPanelWidgetId}
                    showSettingsPanel={showWidgetSettingsPanel}
                    onOpenStore={() => setShowStore(true)}
                    onUpdateWorkspace={(nextWs) => {
                      if (settings.autoSaveLayout) {
                        updateActiveProject((p) => ({
                          ...p,
                          workspace: nextWs,
                          connectionGraph: p.connectionGraph?.nodes.length
                            ? syncWidgetTitlesInGraph(p.connectionGraph, nextWs.widgets)
                            : p.connectionGraph,
                        }));
                      } else {
                        setProjects((prev) =>
                          prev.map((p) =>
                            p.id === activeProject.id
                              ? {
                                  ...p,
                                  workspace: nextWs,
                                  connectionGraph: p.connectionGraph?.nodes.length
                                    ? syncWidgetTitlesInGraph(p.connectionGraph, nextWs.widgets)
                                    : p.connectionGraph,
                                  updatedAt: Date.now(),
                                }
                              : p
                          )
                        );
                      }
                    }}
                    onAddWidgetAt={(type, col, row, dockTarget, customDefId, extensionId) =>
                      addWidgetToWorkspace(type, col, row, undefined, dockTarget, customDefId, extensionId)
                    }
                    onOpenWidgetSettings={(wId) => {
                      setSettingsPanelWidgetId(wId);
                      setShowWidgetSettingsPanel(true);
                    }}
                    onCloseSettingsPanel={() => setShowWidgetSettingsPanel(false)}
                    onDuplicateWidget={duplicateWidget}
                    onCloseWidget={requestCloseWidget}
                    renderWidgetBody={(widget) => (
                      <Suspense fallback={<PanelFallback />}>
                        <WidgetBodyRenderer widget={widget} ctx={ideContext} />
                      </Suspense>
                    )}
                  />
                )}
              </div>

              {/* Integrated Bottom Panel */}
              {bottomPanelMounted && (
                <Suspense fallback={null}>
                  <BottomPanel
                    open={bottomPanelOpen}
                    activeTab={bottomPanelTab}
                    height={bottomPanelHeight}
                    onChangeTab={setBottomPanelTab}
                    onChangeHeight={setBottomPanelHeight}
                    onClose={() => setBottomPanelOpen(false)}
                    ctx={ideContext}
                  />
                </Suspense>
              )}
            </div>
          </div>

          {/* IDE Bottom Status Bar */}
          <IdeStatusBar
            project={activeProject}
            settings={settings}
            activeTheme={effectiveThemeDef}
            subscribeCursorPosition={subscribeCursorPosition}
            executionPhase={executionPhase}
            saveStatus={saveStatus}
            cloudSyncState={cloudSyncState}
            onSyncNow={() => void handleSyncNow()}
            bottomPanelOpen={bottomPanelOpen}
            onToggleBottomPanel={() => setBottomPanelOpen((v) => !v)}
            onCycleCppStandard={(nextStd) => {
              updateActiveProject((p) => ({
                ...p,
                compiler: { ...p.compiler, standard: nextStd },
              }));
              showNotice('ok', `Switched C++ standard to ${nextStd.toUpperCase()}.`);
            }}
            onCycleTabSize={(nextSize) =>
              updateGlobalSettings((s) => ({ ...s, editorTabSize: nextSize }))
            }
            onToggleLineEnding={() =>
              updateActiveProject((p) => ({
                ...p,
                lineEnding: p.lineEnding === 'CRLF' ? 'LF' : 'CRLF',
              }))
            }
            onOpenThemeStore={() => openMarketplaceView('themes')}
            onOpenWidgetsPanel={() =>
              updateGlobalSettings((s) => ({
                ...s,
                sidePanelOpen: true,
                activeActivitySection: 'widgets',
              }))
            }
          />

          {openedModalsRef.current.store && (
            <Suspense fallback={null}>
              <WidgetStoreModal
                open={showStore}
                returnLabel={`Back to ${activeProject.name}`}
                favoriteIds={settings.favoriteWidgetIds}
                addOrder={settings.widgetAddOrder}
                usageCounts={settings.widgetUsageCounts}
                customWidgets={settings.customWidgetDefs}
                installedExtensionWidgets={installedExtensionWidgets}
                onClose={() => setShowStore(false)}
                onAddWidget={(type) => addWidgetToWorkspace(type)}
                onAddCustomWidget={handleAddCustomWidget}
                onAddExtensionWidget={handleAddExtensionWidgetToWorkspace}
                onCreateCustomWidget={(def) => {
                  updateGlobalSettings((s) => ({
                    ...s,
                    customWidgetDefs: [def, ...s.customWidgetDefs],
                  }));
                  showNotice('ok', `Created custom widget "${def.name}".`);
                }}
                onDeleteCustomWidget={(id) => {
                  updateGlobalSettings((s) => ({
                    ...s,
                    customWidgetDefs: s.customWidgetDefs.filter((w) => w.id !== id),
                  }));
                  showNotice('ok', 'Custom widget deleted.');
                }}
                onToggleFavorite={(type) =>
                  updateGlobalSettings((s) => ({
                    ...s,
                    favoriteWidgetIds: s.favoriteWidgetIds.includes(type)
                      ? s.favoriteWidgetIds.filter((id) => id !== type)
                      : [...s.favoriteWidgetIds, type],
                  }))
                }
                onOpenMarketplace={() => {
                  setShowStore(false);
                  openMarketplaceView('widgets');
                }}
                onOpenDeveloperHub={() => {
                  setShowStore(false);
                  openDeveloperHubView('widget-studio');
                }}
              />
            </Suspense>
          )}

          {/* Connected Widget Deletion Confirmation Dialog */}
          <ConfirmDialog
            open={Boolean(pendingDeleteWidgetConfirm)}
            title="Delete Connected Widget?"
            message={
              pendingDeleteWidgetConfirm
                ? `"${pendingDeleteWidgetConfirm.title}" currently has ${pendingDeleteWidgetConfirm.count} active connection(s) in the Widget Connection Graph. Removing this widget will also remove its node and linked connections.`
                : ''
            }
            confirmLabel="Remove Widget & Connections"
            cancelLabel="Cancel"
            danger
            onConfirm={() => {
              if (pendingDeleteWidgetConfirm) {
                executeCloseWidget(pendingDeleteWidgetConfirm.widgetId);
                showNotice('ok', `Removed "${pendingDeleteWidgetConfirm.title}" and cleaned up linked connections.`);
              }
              setPendingDeleteWidgetConfirm(null);
            }}
            onCancel={() => setPendingDeleteWidgetConfirm(null)}
          />

          {openedModalsRef.current.sampleImport && (
            <Suspense fallback={null}>
              <SampleImportModal
                open={showSampleImport}
                existingCount={activeProject.testCases.length}
                onClose={() => setShowSampleImport(false)}
                onImport={({ cases, mode, loadFirstIntoStdin }) => {
                  const baseIdx = mode === 'replace' ? 0 : activeProject.testCases.length;
                  const created = cases.map((c, idx) => ({
                    id: createId('tc'),
                    name: c.name || `Sample ${baseIdx + idx + 1}`,
                    input: c.input,
                    expectedOutput: c.expectedOutput,
                  }));
                  updateActiveProject((p) => ({
                    ...p,
                    testCases: mode === 'replace' ? created : [...p.testCases, ...created],
                    lastTestResults: mode === 'replace' ? [] : p.lastTestResults,
                    stdin: loadFirstIntoStdin && created[0] ? created[0].input : p.stdin,
                  }));
                  setShowSampleImport(false);
                  showNotice('ok', `Imported ${created.length} sample test case(s).`);
                }}
              />
            </Suspense>
          )}

          {openedModalsRef.current.saveLayout && (
            <Suspense fallback={null}>
              <SaveLayoutPresetModal
                open={showSaveLayoutModal}
                activeProjectName={activeProject.name}
                activeLayoutId={activeProject.activeLayoutId || 'layout-default'}
                defaultLayoutId={settings.defaultLayoutId || 'layout-default'}
                customLayouts={settings.customLayouts}
                currentPanelCount={activeProject.workspace.panels.length}
                currentWidgetCount={Object.keys(activeProject.workspace.widgets).length}
                onClose={() => setShowSaveLayoutModal(false)}
                onSaveNewPreset={handleSaveNewLayoutPreset}
                onOverwritePreset={handleOverwriteLayoutPreset}
                onApplyPreset={(lay) => applySavedLayout(lay, true)}
                onSetDefaultPreset={(layoutId) => {
                  updateGlobalSettings((s) => ({ ...s, defaultLayoutId: layoutId }));
                  showNotice('ok', 'Updated default layout preset for new projects.');
                }}
                onDeletePreset={handleDeleteCustomLayoutPreset}
              />
            </Suspense>
          )}
        </div>
        </Suspense>
      )}

      {/* Unified Command Palette */}
      {openedModalsRef.current.commandPalette && (
        <Suspense fallback={null}>
          <CommandPalette
            open={showCommandPalette}
            commands={paletteCommands}
            recentIds={settings.recentCommands}
            onClose={() => setShowCommandPalette(false)}
            onExecute={(cmd) => {
              cmd.run();
              updateGlobalSettings((s) => ({
                ...s,
                recentCommands: [cmd.id, ...s.recentCommands.filter((id) => id !== cmd.id)].slice(0, 8),
              }));
            }}
          />
        </Suspense>
      )}

      {/* Right-Side Slide-In Settings Panel */}
      {openedModalsRef.current.globalSettings && (
        <Suspense fallback={null}>
          <SettingsPanel
            open={showGlobalSettings}
            settings={settings}
            projects={projects}
            activeProject={activeProject}
            importError={importError}
            onClose={() => setShowGlobalSettings(false)}
            onUpdateSettings={updateGlobalSettings}
            onOpenThemeStore={() => openMarketplaceView('themes')}
            onApplyLayoutPresetToProject={(preset) => {
              if (!activeProject) return;
              const nextWorkspace = buildWorkspaceFromPreset(
                preset,
                activeProject.files,
                settings.defaultWidgetRowHeight
              );
              updateActiveProject((p) => ({ ...p, workspace: nextWorkspace }));
              showNotice('ok', `Applied "${preset}" workspace layout to "${activeProject.name}".`);
            }}
            onApplySavedLayoutToProject={(layout) => applySavedLayout(layout, true)}
            onOpenSaveLayoutPreset={() => setShowSaveLayoutModal(true)}
            onDeleteCustomLayout={handleDeleteCustomLayoutPreset}
            onApplyExecutionDefaultsToProject={() => {
              if (!activeProject) return;
              updateActiveProject((p) => ({
                ...p,
                stdin: settings.defaultStdin,
                compiler: {
                  ...p.compiler,
                  standard: settings.defaultCppStandard,
                  options: settings.defaultCompilerOptions,
                  cpuTimeLimitSec: settings.defaultExecutionTimeoutSec,
                },
              }));
              showNotice('ok', `Applied execution defaults to "${activeProject.name}".`);
            }}
            onExportBackup={handleExportBackup}
            onImportBackupFile={handleImportFile}
            onClearExecutionHistory={() => void handleClearExecutionHistoryAll()}
            onEmptyTrash={() => void handleEmptyTrash()}
            onResetAllData={() => void handleResetAllLocalData()}
          />
        </Suspense>
      )}

      {/* Public Creator Profiles & Creators Directory Modal */}
      {openedModalsRef.current.profile && (
        <Suspense fallback={null}>
          <PublicProfileModal
            open={profileModal.open}
            targetQuery={profileModal.targetQuery}
            fallbackAuthor={profileModal.fallbackAuthor}
            initialMode={profileModal.initialMode}
            publishedThemes={publishedThemes}
            publishedExtensions={publishedExtensions}
            activeThemeId={settings.theme}
            onClose={closeProfileModal}
            onApplyTheme={(t) => {
              setPreviewTheme(null);
              updateGlobalSettings((s) => {
                let nextCommunity = s.communityThemes;
                let nextCustom = s.customThemes;
                if (t.origin === 'community' && t.authorUid) {
                  const exists = s.communityThemes.some((c) => c.id === t.id);
                  nextCommunity = exists
                    ? s.communityThemes.map((c) => (c.id === t.id ? t : c))
                    : [t, ...s.communityThemes];
                } else if (t.origin === 'custom') {
                  const exists = s.customThemes.some((c) => c.id === t.id);
                  nextCustom = exists
                    ? s.customThemes.map((c) => (c.id === t.id ? t : c))
                    : [t, ...s.customThemes];
                }
                return {
                  ...s,
                  theme: t.id,
                  appearance: clearManualThemeColorOverrides(s.appearance),
                  communityThemes: nextCommunity,
                  customThemes: nextCustom,
                  installedThemeIds: s.installedThemeIds.includes(t.id)
                    ? s.installedThemeIds
                    : [...s.installedThemeIds, t.id],
                };
              });
              showNotice('ok', `Applied theme "${t.name}".`);
            }}
            onStartPreviewTheme={(t) => {
              setPreviewTheme(t);
              showNotice('ok', `Previewing "${t.name}". Open Marketplace Themes or apply to keep it.`);
            }}
            onOpenThemeStore={() => openMarketplaceView('themes')}
            onOpenMarketplaceItem={(tab, itemId) => openMarketplaceView(tab, itemId)}
            onNotice={showNotice}
          />
        </Suspense>
      )}

      {openedModalsRef.current.aiAdmin && (
        <Suspense fallback={null}>
          <AiAdminModal
            open={showAiAdminModal}
            onClose={() => setShowAiAdminModal(false)}
            onNotice={showNotice}
            onUpdated={() => window.dispatchEvent(new Event('yuzu-ai-access-updated'))}
          />
        </Suspense>
      )}

      {/* Account Switch Local Data Confirmation Modal */}
      <AnimatedModal
        open={Boolean(pendingAccountSwitch)}
        closeOnBackdropClick={false}
        closeOnEscape={false}
        ariaLabelledBy="account-switch-title"
        backdropClassName="bg-black/50 backdrop-blur-[2px]"
        panelClassName="yuzu-modal w-full max-w-md border p-5 flex flex-col gap-3.5 text-xs"
        panelStyle={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-border)',
          color: 'var(--yuzu-text)',
        }}
      >
        <h2 id="account-switch-title" className="font-display font-bold text-base">
          Keep Local Projects Before Switching Accounts?
        </h2>
        <p style={{ color: 'var(--yuzu-text-muted)' }}>
          You currently have <strong>{displayAccountSwitch?.localProjectCount ?? 0}</strong> local project(s) on this device, and your signed-in account has{' '}
          <strong>{displayAccountSwitch?.cloudProjectCount ?? 0}</strong> cloud project(s). Choose whether to merge your local projects into this account or replace local data with the account&apos;s cloud workspace.
        </p>
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleExportBackup}
            className="px-3 py-1.5 border cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors mr-auto"
            style={{ borderColor: 'var(--yuzu-border)' }}
          >
            Export Local Backup
          </button>
          <button
            type="button"
            onClick={() => {
              if (!pendingAccountSwitch) return;
              accountSwitchDecisionRef.current = { uid: pendingAccountSwitch.uid, action: 'discard' };
              setPendingAccountSwitch(null);
              setCloudHydrateAttempt((n) => n + 1);
            }}
            className="px-3 py-1.5 border font-semibold cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            style={{ borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }}
          >
            Discard Local
          </button>
          <button
            type="button"
            onClick={() => {
              if (!pendingAccountSwitch) return;
              accountSwitchDecisionRef.current = { uid: pendingAccountSwitch.uid, action: 'merge' };
              setPendingAccountSwitch(null);
              setCloudHydrateAttempt((n) => n + 1);
            }}
            className="px-3.5 py-1.5 font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
          >
            Merge into Account
          </button>
        </div>
      </AnimatedModal>

      {/* Backup Import Overwrite Confirmation Modal */}
      <AnimatedModal
        open={Boolean(pendingImportBackup)}
        onClose={() => setPendingImportBackup(null)}
        ariaLabelledBy="import-confirm-title"
        backdropClassName="bg-black/50 backdrop-blur-[2px]"
        panelClassName="yuzu-modal w-full max-w-md border p-5 flex flex-col gap-3.5 text-xs"
        panelStyle={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-border)',
          color: 'var(--yuzu-text)',
        }}
      >
        <h2 id="import-confirm-title" className="font-display font-bold text-base">
          Overwrite Existing Data?
        </h2>
        <p style={{ color: 'var(--yuzu-text-muted)' }}>
          Importing this backup ({displayImportBackup?.projects.length ?? 0} project(s)) will{' '}
          <strong>overwrite all existing projects and settings</strong> currently stored in your browser.
        </p>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => setPendingImportBackup(null)}
            className="px-3.5 py-1.5 border cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            style={{ borderColor: 'var(--yuzu-border)' }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void confirmImportBackup()}
            className="px-3.5 py-1.5 font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--yuzu-red)', color: '#fff' }}
          >
            Overwrite & Import
          </button>
        </div>
      </AnimatedModal>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-9 right-4 z-[60] px-3.5 py-2 border shadow-xl backdrop-blur-sm flex items-center gap-2 text-xs font-medium max-w-md"
          style={{
            backgroundColor: toast.kind === 'err' ? 'var(--yuzu-red-soft)' : 'var(--yuzu-surface)',
            borderColor: toast.kind === 'err' ? 'var(--yuzu-red)' : 'var(--yuzu-border)',
            color: toast.kind === 'err' ? 'var(--yuzu-red)' : 'var(--yuzu-text)',
            borderRadius: 'var(--yuzu-card-radius)',
          }}
        >
          {toast.kind === 'err' ? (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
          )}
          <span className="leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="p-0.5 ml-1 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 rounded-[var(--yuzu-control-radius)] shrink-0"
            style={{ color: 'var(--yuzu-text-muted)' }}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <PWAUpdateBanner />
      <OfflineIndicator />

      {/* Headless sandbox runners for enabled plugins containing runnable plugin.js code */}
      {activeRunnablePlugins.map((ext) => (
        <Suspense key={ext.id} fallback={null}>
          <PluginSandboxRunner
            extension={ext}
            grantedPermissions={extensionPermissionsMap[ext.id] ?? []}
            bridge={extensionHostBridge}
            theme={{
              background: effectiveThemeDef.colors.background,
              surface: effectiveThemeDef.colors.surface,
              surfaceAlt: effectiveThemeDef.colors.surfaceAlt,
              border: effectiveThemeDef.colors.border,
              text: effectiveThemeDef.colors.text,
              textMuted: effectiveThemeDef.colors.textMuted,
              accent: effectiveThemeDef.colors.accent,
              accentText: effectiveThemeDef.colors.accentText,
              green: effectiveThemeDef.colors.green,
              red: effectiveThemeDef.colors.red,
            }}
          />
        </Suspense>
      ))}
    </>
  );
}
