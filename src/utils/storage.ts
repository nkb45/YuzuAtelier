import { DEFAULT_SNIPPETS } from '../data/catalog';
import { INITIAL_CONNECTION_TEMPLATES } from '../data/connectionCatalog';
import {
  ActivitySectionId,
  AiModelId,
  BackupPayload,
  ConnectionTemplate,
  CppStandard,
  GlobalSettings,
  ProjectData,
  ProjectTemplateKind,
  ProjectType,
  StartupScreen,
  WorkspaceLayout,
} from '../types';
import { createDefaultConnectionGraph, sanitizeConnectionGraph } from './connectionEngine';
import { DEFAULT_APPEARANCE_OVERRIDES, DEFAULT_SHORTCUTS, validateThemeDefinition } from './themeUtils';

export const WORKSPACE_GRID_COLS = 24;

export function migrateWorkspaceToFineGrid(workspace?: WorkspaceLayout): WorkspaceLayout {
  if (!workspace) {
    return {
      panels: [],
      widgets: {},
      gridGap: 0,
      rowHeight: 72,
      gridCols: WORKSPACE_GRID_COLS,
      tightLayoutMigrated: true,
    };
  }
  const currentCols = workspace.gridCols === 24 ? 24 : 12;
  if (currentCols === WORKSPACE_GRID_COLS && workspace.tightLayoutMigrated) {
    return workspace;
  }
  const scale = currentCols === 12 ? 2 : 1;
  return {
    ...workspace,
    gridGap: 0,
    gridCols: WORKSPACE_GRID_COLS,
    tightLayoutMigrated: true,
    panels: Array.isArray(workspace.panels)
      ? workspace.panels.map((p) => ({
          ...p,
          col: p.col * scale,
          row: p.row * scale,
          colSpan: p.colSpan * scale,
          rowSpan: p.rowSpan * scale,
        }))
      : [],
  };
}

const DB_NAME = 'yuzucode_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_SETTINGS = 'settings';
const SETTINGS_KEY = 'global_settings';

export const DEFAULT_GLOBAL_SETTINGS: GlobalSettings = {
  theme: 'yuzu-light',
  installedThemeIds: ['yuzu-light', 'yuzu-dark', 'yuzu-citrus'],
  favoriteThemeIds: ['yuzu-light', 'yuzu-citrus'],
  customThemes: [],
  communityThemes: [],
  appearance: { ...DEFAULT_APPEARANCE_OVERRIDES },
  fileExplorerMode: 'widget',
  editorFontFamily: "'JetBrains Mono', ui-monospace, monospace",
  editorFontSize: 13,
  editorLineHeight: 1.5,
  editorMinimap: true,
  editorWordWrap: false,
  editorTabSize: 4,
  editorLineNumbers: true,
  editorHighlightActiveLine: true,
  editorAutoIndent: true,
  editorBracketMatching: true,
  defaultLayoutPreset: 'standard-cpp',
  defaultLayoutId: 'layout-default',
  defaultWidgetRowHeight: 72,
  sidebarDefaultExpanded: true,
  activityBarVisible: true,
  statusBarVisible: true,
  sidePanelOpen: false,
  sidePanelPinned: true,
  sidePanelAutoHide: false,
  sidePanelWidth: 276,
  activeActivitySection: 'explorer',
  defaultPanelHeaderMode: 'standard',
  widgetHeadersVisible: true,
  collapsibleWidgetHeaders: true,
  workspaceEditMode: false,
  customLayouts: [],
  favoriteLayoutIds: ['layout-default', 'layout-competitive', 'layout-blank'],
  recentLayoutIds: ['layout-default', 'layout-competitive'],
  widgetUsageCounts: {},
  customWidgetDefs: [],
  aiModel: 'gemini-3.5-flash-lite',
  aiIncludeSurroundingContext: true,
  aiRequireReviewConfirm: true,
  startupScreen: 'home',
  lastActiveProjectId: null,
  autoSaveLayout: true,
  defaultCppStandard: 'cpp20',
  defaultCompilerOptions: '-O2 -Wall',
  defaultExecutionTimeoutSec: 2,
  defaultStdin: '',
  autoSaveEnabled: true,
  autoSaveIntervalSec: 3,
  shortcuts: { ...DEFAULT_SHORTCUTS },
  favoriteWidgetIds: ['code-editor', 'test-runner-suite', 'terminal', 'ai-assistant'],
  favoriteExtensionIds: [],
  recentlyViewedStoreIds: [],
  recentCommands: [],
  widgetAddOrder: [],
  connectionTemplates: INITIAL_CONNECTION_TEMPLATES,
};

export function normalizeStartupScreen(value: unknown): 'home' | 'ide' {
  if (value === 'ide' || value === 'last-project') return 'ide';
  return 'home';
}

export function resolveStartupProjectId(
  projects: ProjectData[],
  settings: Pick<GlobalSettings, 'startupScreen' | 'lastActiveProjectId'>
): string | null {
  if (normalizeStartupScreen(settings.startupScreen) !== 'ide') {
    return null;
  }
  const activeProjects = projects.filter((p) => p.trashedAt === null);
  if (activeProjects.length === 0) return null;
  if (
    settings.lastActiveProjectId &&
    activeProjects.some((p) => p.id === settings.lastActiveProjectId)
  ) {
    return settings.lastActiveProjectId;
  }
  const sorted = [...activeProjects].sort(
    (a, b) => (b.lastOpenedAt || b.updatedAt || 0) - (a.lastOpenedAt || a.updatedAt || 0)
  );
  return sorted[0]?.id ?? null;
}

export function mergeGlobalSettings(raw?: Partial<GlobalSettings> | null): GlobalSettings {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const officialIds = ['yuzu-light', 'yuzu-dark', 'yuzu-citrus'];
  const installedSet = new Set<string>([
    ...officialIds,
    ...(Array.isArray(src.installedThemeIds)
      ? src.installedThemeIds.filter((id): id is string => typeof id === 'string')
      : []),
  ]);

  const customThemes = Array.isArray(src.customThemes)
    ? src.customThemes
        .map((t) => validateThemeDefinition(t))
        .filter((r): r is { valid: true; theme: GlobalSettings['customThemes'][number] } => r.valid)
        .map((r) => ({ ...r.theme, origin: 'custom' as const }))
    : [];

  const communityThemes = Array.isArray(src.communityThemes)
    ? src.communityThemes
        .map((t) => validateThemeDefinition(t))
        .filter((r): r is { valid: true; theme: GlobalSettings['communityThemes'][number] } => r.valid)
        .map((r) => ({ ...r.theme, origin: 'community' as const }))
    : [];

  const validSections: ActivitySectionId[] = [
    'explorer',
    'search',
    'widgets',
    'problems',
    'git',
    'ai',
    'settings',
  ];
  const activeActivitySection: ActivitySectionId =
    typeof src.activeActivitySection === 'string' &&
    validSections.includes(src.activeActivitySection as ActivitySectionId)
      ? (src.activeActivitySection as ActivitySectionId)
      : DEFAULT_GLOBAL_SETTINGS.activeActivitySection;

  const validAiModels: AiModelId[] = [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemma-4-31b-it',
    'gemma-4-26b-a4b-it',
  ];
  const aiModel: AiModelId =
    typeof src.aiModel === 'string' && validAiModels.includes(src.aiModel as AiModelId)
      ? (src.aiModel as AiModelId)
      : DEFAULT_GLOBAL_SETTINGS.aiModel;

  const rawAppearance =
    src.appearance && typeof src.appearance === 'object' && !Array.isArray(src.appearance)
      ? src.appearance
      : {};
  const safeAppearance = { ...DEFAULT_APPEARANCE_OVERRIDES };
  for (const key of Object.keys(DEFAULT_APPEARANCE_OVERRIDES) as Array<keyof typeof DEFAULT_APPEARANCE_OVERRIDES>) {
    const val = (rawAppearance as Record<string, unknown>)[key];
    if (typeof val === typeof DEFAULT_APPEARANCE_OVERRIDES[key]) {
      (safeAppearance as Record<string, unknown>)[key] = val;
    }
  }

  const rawShortcuts =
    src.shortcuts && typeof src.shortcuts === 'object' && !Array.isArray(src.shortcuts)
      ? src.shortcuts
      : {};
  const safeShortcuts = { ...DEFAULT_SHORTCUTS };
  for (const key of Object.keys(DEFAULT_SHORTCUTS) as Array<keyof typeof DEFAULT_SHORTCUTS>) {
    const val = (rawShortcuts as Record<string, unknown>)[key];
    if (typeof val === 'string' && val.trim()) {
      safeShortcuts[key] = val.trim().slice(0, 32);
    }
  }

  const safeUsageCounts: Record<string, number> = {};
  if (src.widgetUsageCounts && typeof src.widgetUsageCounts === 'object' && !Array.isArray(src.widgetUsageCounts)) {
    for (const [k, v] of Object.entries(src.widgetUsageCounts)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        safeUsageCounts[k] = v;
      }
    }
  }

  const num = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.min(max, val)) : fallback;
  const bool = (val: unknown, fallback: boolean) => (typeof val === 'boolean' ? val : fallback);
  const str = (val: unknown, fallback: string, maxLen = 200) =>
    typeof val === 'string' && val.trim() ? val.slice(0, maxLen) : fallback;

  return {
    theme: str(src.theme, DEFAULT_GLOBAL_SETTINGS.theme, 100),
    installedThemeIds: Array.from(installedSet),
    favoriteThemeIds: Array.isArray(src.favoriteThemeIds)
      ? src.favoriteThemeIds.filter((id): id is string => typeof id === 'string')
      : [...DEFAULT_GLOBAL_SETTINGS.favoriteThemeIds],
    customThemes,
    communityThemes,
    appearance: safeAppearance,
    fileExplorerMode:
      src.fileExplorerMode === 'fixed' || src.fileExplorerMode === 'widget'
        ? src.fileExplorerMode
        : DEFAULT_GLOBAL_SETTINGS.fileExplorerMode,
    editorFontFamily: str(src.editorFontFamily, DEFAULT_GLOBAL_SETTINGS.editorFontFamily, 160),
    editorFontSize: num(src.editorFontSize, DEFAULT_GLOBAL_SETTINGS.editorFontSize, 10, 32),
    editorLineHeight: num(src.editorLineHeight, DEFAULT_GLOBAL_SETTINGS.editorLineHeight, 1.0, 2.5),
    editorMinimap: bool(src.editorMinimap, DEFAULT_GLOBAL_SETTINGS.editorMinimap),
    editorWordWrap: bool(src.editorWordWrap, DEFAULT_GLOBAL_SETTINGS.editorWordWrap),
    editorTabSize: num(src.editorTabSize, DEFAULT_GLOBAL_SETTINGS.editorTabSize, 2, 8),
    editorLineNumbers: bool(src.editorLineNumbers, DEFAULT_GLOBAL_SETTINGS.editorLineNumbers),
    editorHighlightActiveLine: bool(
      src.editorHighlightActiveLine,
      DEFAULT_GLOBAL_SETTINGS.editorHighlightActiveLine
    ),
    editorAutoIndent: bool(src.editorAutoIndent, DEFAULT_GLOBAL_SETTINGS.editorAutoIndent),
    editorBracketMatching: bool(
      src.editorBracketMatching,
      DEFAULT_GLOBAL_SETTINGS.editorBracketMatching
    ),
    defaultLayoutPreset:
      src.defaultLayoutPreset === 'blank' ||
      src.defaultLayoutPreset === 'standard-cpp' ||
      src.defaultLayoutPreset === 'competitive'
        ? src.defaultLayoutPreset
        : DEFAULT_GLOBAL_SETTINGS.defaultLayoutPreset,
    defaultLayoutId: str(
      src.defaultLayoutId,
      DEFAULT_GLOBAL_SETTINGS.defaultLayoutId ?? 'layout-default',
      100
    ),
    defaultWidgetRowHeight: num(
      src.defaultWidgetRowHeight,
      DEFAULT_GLOBAL_SETTINGS.defaultWidgetRowHeight,
      36,
      160
    ),
    sidebarDefaultExpanded: bool(
      src.sidebarDefaultExpanded,
      DEFAULT_GLOBAL_SETTINGS.sidebarDefaultExpanded
    ),
    activityBarVisible: bool(src.activityBarVisible, DEFAULT_GLOBAL_SETTINGS.activityBarVisible),
    statusBarVisible: bool(src.statusBarVisible, DEFAULT_GLOBAL_SETTINGS.statusBarVisible),
    sidePanelOpen: bool(src.sidePanelOpen, DEFAULT_GLOBAL_SETTINGS.sidePanelOpen),
    sidePanelPinned: bool(src.sidePanelPinned, DEFAULT_GLOBAL_SETTINGS.sidePanelPinned),
    sidePanelAutoHide: bool(src.sidePanelAutoHide, DEFAULT_GLOBAL_SETTINGS.sidePanelAutoHide),
    sidePanelWidth: num(src.sidePanelWidth, DEFAULT_GLOBAL_SETTINGS.sidePanelWidth, 180, 600),
    activeActivitySection,
    defaultPanelHeaderMode:
      src.defaultPanelHeaderMode === 'standard' ||
      src.defaultPanelHeaderMode === 'compact' ||
      src.defaultPanelHeaderMode === 'minimal'
        ? src.defaultPanelHeaderMode
        : DEFAULT_GLOBAL_SETTINGS.defaultPanelHeaderMode,
    widgetHeadersVisible: bool(src.widgetHeadersVisible, DEFAULT_GLOBAL_SETTINGS.widgetHeadersVisible),
    collapsibleWidgetHeaders: bool(
      src.collapsibleWidgetHeaders,
      DEFAULT_GLOBAL_SETTINGS.collapsibleWidgetHeaders
    ),
    workspaceEditMode: bool(src.workspaceEditMode, DEFAULT_GLOBAL_SETTINGS.workspaceEditMode),
    customLayouts: Array.isArray(src.customLayouts) ? src.customLayouts : [],
    favoriteLayoutIds: Array.isArray(src.favoriteLayoutIds)
      ? src.favoriteLayoutIds.filter((id): id is string => typeof id === 'string')
      : [...DEFAULT_GLOBAL_SETTINGS.favoriteLayoutIds],
    recentLayoutIds: Array.isArray(src.recentLayoutIds)
      ? src.recentLayoutIds.filter((id): id is string => typeof id === 'string')
      : [...DEFAULT_GLOBAL_SETTINGS.recentLayoutIds],
    widgetUsageCounts: safeUsageCounts,
    customWidgetDefs: Array.isArray(src.customWidgetDefs) ? src.customWidgetDefs : [],
    aiModel,
    aiIncludeSurroundingContext: bool(
      src.aiIncludeSurroundingContext,
      DEFAULT_GLOBAL_SETTINGS.aiIncludeSurroundingContext
    ),
    aiRequireReviewConfirm: bool(
      src.aiRequireReviewConfirm,
      DEFAULT_GLOBAL_SETTINGS.aiRequireReviewConfirm
    ),
    startupScreen: normalizeStartupScreen(src.startupScreen) as StartupScreen,
    lastActiveProjectId:
      typeof src.lastActiveProjectId === 'string' ? src.lastActiveProjectId.slice(0, 128) : null,
    autoSaveLayout: bool(src.autoSaveLayout, DEFAULT_GLOBAL_SETTINGS.autoSaveLayout),
    defaultCppStandard:
      src.defaultCppStandard === 'cpp17' ||
      src.defaultCppStandard === 'cpp20' ||
      src.defaultCppStandard === 'cpp23'
        ? src.defaultCppStandard
        : DEFAULT_GLOBAL_SETTINGS.defaultCppStandard,
    defaultCompilerOptions:
      typeof src.defaultCompilerOptions === 'string'
        ? src.defaultCompilerOptions.slice(0, 200)
        : DEFAULT_GLOBAL_SETTINGS.defaultCompilerOptions,
    defaultExecutionTimeoutSec: num(
      src.defaultExecutionTimeoutSec,
      DEFAULT_GLOBAL_SETTINGS.defaultExecutionTimeoutSec,
      0.5,
      10
    ),
    defaultStdin: typeof src.defaultStdin === 'string' ? src.defaultStdin.slice(0, 10000) : '',
    autoSaveEnabled: bool(src.autoSaveEnabled, DEFAULT_GLOBAL_SETTINGS.autoSaveEnabled),
    autoSaveIntervalSec: num(src.autoSaveIntervalSec, DEFAULT_GLOBAL_SETTINGS.autoSaveIntervalSec, 1, 120),
    shortcuts: safeShortcuts,
    favoriteWidgetIds: Array.isArray(src.favoriteWidgetIds)
      ? src.favoriteWidgetIds
      : [...DEFAULT_GLOBAL_SETTINGS.favoriteWidgetIds],
    favoriteExtensionIds: Array.isArray(src.favoriteExtensionIds)
      ? Array.from(new Set(src.favoriteExtensionIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).map((id) => id.slice(0, 128)))).slice(0, 200)
      : [],
    recentlyViewedStoreIds: Array.isArray(src.recentlyViewedStoreIds)
      ? Array.from(new Set(src.recentlyViewedStoreIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).map((id) => id.slice(0, 128)))).slice(0, 40)
      : [],
    recentCommands: Array.isArray(src.recentCommands)
      ? src.recentCommands.filter((id): id is string => typeof id === 'string')
      : [],
    widgetAddOrder: Array.isArray(src.widgetAddOrder) ? src.widgetAddOrder : [],
    connectionTemplates: mergeConnectionTemplates(src.connectionTemplates),
  };
}

function mergeConnectionTemplates(raw: unknown): ConnectionTemplate[] {
  const customOrEdited = Array.isArray(raw)
    ? raw.filter(
        (t): t is ConnectionTemplate =>
          Boolean(t) &&
          typeof t === 'object' &&
          typeof (t as ConnectionTemplate).id === 'string' &&
          typeof (t as ConnectionTemplate).name === 'string' &&
          Array.isArray((t as ConnectionTemplate).nodes) &&
          Array.isArray((t as ConnectionTemplate).connections)
      )
    : [];

  if (customOrEdited.length === 0) {
    return INITIAL_CONNECTION_TEMPLATES.map((t) => ({ ...t }));
  }

  const byId = new Map(customOrEdited.map((t) => [t.id, t]));
  for (const builtin of INITIAL_CONNECTION_TEMPLATES) {
    if (!byId.has(builtin.id)) {
      byId.set(builtin.id, { ...builtin });
    }
  }
  return Array.from(byId.values());
}

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const CPP_HELLO_TEMPLATE = `#include <iostream>
using namespace std;

int main() {
    cout << "Hello from YuzuCode 3.0!" << endl;
    return 0;
}
`;

const CPP_COMPETITIVE_TEMPLATE = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    if (cin >> n) {
        cout << n << "\\n";
    }
    return 0;
}
`;

export function createEmptyProject(params: {
  name: string;
  description: string;
  type: ProjectType;
  icon: string;
  color: string;
  tags: string[];
  template?: ProjectTemplateKind;
  compilerDefaults?: {
    standard?: CppStandard;
    options?: string;
    cpuTimeLimitSec?: number;
    stdin?: string;
  };
  defaultRowHeight?: number;
}): ProjectData {
  const now = Date.now();
  const tpl = params.template || 'hello-world';
  const starterCode =
    tpl === 'competitive'
      ? CPP_COMPETITIVE_TEMPLATE
      : tpl === 'hello-world'
      ? CPP_HELLO_TEMPLATE
      : '';

  const initialFiles =
    params.type === 'single-file' || tpl !== 'empty'
      ? [
          {
            id: createId('file'),
            name: 'main.cpp',
            content: starterCode,
            order: 0,
            updatedAt: now,
          },
        ]
      : [];

  return {
    id: createId('proj'),
    name: params.name.trim(),
    description: params.description.trim(),
    type: params.type,
    icon: params.icon || 'FolderCode',
    color: params.color || '#D97706',
    tags: params.tags.filter(Boolean),
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    isFavorite: false,
    trashedAt: null,
    files: initialFiles,
    activeFileId: initialFiles[0]?.id ?? null,
    lineEnding: 'LF',
    workspace: {
      panels: [],
      widgets: {},
      gridGap: 0,
      rowHeight: params.defaultRowHeight || 72,
      gridCols: WORKSPACE_GRID_COLS,
      tightLayoutMigrated: true,
    },
    stdin: params.compilerDefaults?.stdin ?? '',
    compiler: {
      standard: params.compilerDefaults?.standard ?? 'cpp20',
      options: params.compilerDefaults?.options ?? '-O2 -Wall',
      cpuTimeLimitSec: params.compilerDefaults?.cpuTimeLimitSec ?? 2,
      memoryLimitKb: 262144,
    },
    testCases: [],
    lastTestResults: [],
    lastExecution: null,
    executionHistory: [],
    snippets: [...DEFAULT_SNIPPETS],
    problems: [],
    activeProblemId: null,
    sharedMarkdown: '',
    todos: [],
    studyNotes: [],
    workHistory: [{ id: createId('hist'), timestamp: now, action: 'Project Created', detail: params.name.trim() }],
    connectionGraph: createDefaultConnectionGraph(),
  };
}

let cachedDbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (cachedDbPromise) {
    return cachedDbPromise;
  }
  const promise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedDbPromise = null;
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        if (cachedDbPromise === promise) cachedDbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        if (cachedDbPromise === promise) cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      if (cachedDbPromise === promise) cachedDbPromise = null;
      reject(req.error || new Error('Failed to open IndexedDB.'));
    };
    req.onblocked = () => {
      if (cachedDbPromise === promise) cachedDbPromise = null;
      reject(new Error('IndexedDB open request was blocked.'));
    };
  });
  cachedDbPromise = promise;
  return promise;
}

export async function loadAllProjects(): Promise<ProjectData[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.getAll();
    req.onsuccess = () => {
      const rows = Array.isArray(req.result) ? (req.result as ProjectData[]) : [];
      const migrated = rows.map((p) => {
        const sanitizedGraph = p.connectionGraph
          ? sanitizeConnectionGraph(p.connectionGraph, p.workspace?.widgets)
          : createDefaultConnectionGraph();
        return {
          ...p,
          workspace: migrateWorkspaceToFineGrid(p.workspace),
          connectionGraph: sanitizedGraph,
        };
      });
      resolve(migrated);
    };
    req.onerror = () => {
      reject(req.error || new Error('Failed to read projects from IndexedDB.'));
    };
  });
}

export async function saveProjectToDb(project: ProjectData): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    store.put(project);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save project to IndexedDB.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
  });
}

export async function deleteProjectFromDb(projectId: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(projectId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete project from IndexedDB.'));
  });
}

export async function loadGlobalSettings(): Promise<GlobalSettings> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const req = tx.objectStore(STORE_SETTINGS).get(SETTINGS_KEY);
    req.onsuccess = () => {
      const raw = req.result as { id: string; value?: Partial<GlobalSettings> } | undefined;
      resolve(mergeGlobalSettings(raw?.value));
    };
    req.onerror = () => reject(req.error || new Error('Failed to load settings from IndexedDB.'));
  });
}

export async function saveGlobalSettings(settings: GlobalSettings): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put({ id: SETTINGS_KEY, value: settings });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save settings to IndexedDB.'));
  });
}

export async function replaceAllBackupData(payload: BackupPayload): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_SETTINGS], 'readwrite');
    const projStore = tx.objectStore(STORE_PROJECTS);
    projStore.clear();
    for (const p of payload.projects) {
      projStore.put(p);
    }
    tx.objectStore(STORE_SETTINGS).put({
      id: SETTINGS_KEY,
      value: mergeGlobalSettings(payload.settings),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to import backup into IndexedDB.'));
  });
}

export async function clearAllIndexedDbData(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_SETTINGS], 'readwrite');
    tx.objectStore(STORE_PROJECTS).clear();
    tx.objectStore(STORE_SETTINGS).put({ id: SETTINGS_KEY, value: DEFAULT_GLOBAL_SETTINGS });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to reset IndexedDB storage.'));
  });
}

export async function estimateStorageFootprint(
  projects: ProjectData[],
  settings: GlobalSettings
): Promise<{ jsonBytes: number; browserUsageBytes: number | null; browserQuotaBytes: number | null }> {
  const jsonBytes = new Blob([JSON.stringify({ projects, settings })]).size;
  let browserUsageBytes: number | null = null;
  let browserQuotaBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
    try {
      const est = await navigator.storage.estimate();
      browserUsageBytes = typeof est.usage === 'number' ? est.usage : null;
      browserQuotaBytes = typeof est.quota === 'number' ? est.quota : null;
    } catch {
      // ignore unsupported storage estimation
    }
  }
  return { jsonBytes, browserUsageBytes, browserQuotaBytes };
}

export function validateBackupPayload(raw: unknown): { valid: true; data: BackupPayload } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Backup file must be a valid JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'YuzuCode' || !Array.isArray(obj.projects)) {
    return { valid: false, error: 'Invalid YuzuCode backup format: missing app identifier or projects array.' };
  }
  if (obj.projects.length > 200) {
    return { valid: false, error: 'Backup contains too many projects (maximum 200).' };
  }
  for (const p of obj.projects) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) {
      return { valid: false, error: 'Backup contains malformed project entries.' };
    }
    const proj = p as Record<string, unknown>;
    if (
      typeof proj.id !== 'string' ||
      !proj.id.trim() ||
      typeof proj.name !== 'string' ||
      !Array.isArray(proj.files)
    ) {
      return { valid: false, error: 'Backup project entries must include valid id, name, and files array.' };
    }
    for (const f of proj.files) {
      if (
        !f ||
        typeof f !== 'object' ||
        Array.isArray(f) ||
        typeof (f as Record<string, unknown>).id !== 'string' ||
        typeof (f as Record<string, unknown>).name !== 'string' ||
        typeof (f as Record<string, unknown>).content !== 'string'
      ) {
        return { valid: false, error: `Project "${proj.name}" contains malformed file entries.` };
      }
    }
    if (
      proj.workspace !== undefined &&
      (!proj.workspace ||
        typeof proj.workspace !== 'object' ||
        Array.isArray(proj.workspace) ||
        !Array.isArray((proj.workspace as Record<string, unknown>).panels) ||
        typeof (proj.workspace as Record<string, unknown>).widgets !== 'object' ||
        (proj.workspace as Record<string, unknown>).widgets === null)
    ) {
      return { valid: false, error: `Project "${proj.name}" contains an invalid workspace layout.` };
    }
    if (
      proj.compiler !== undefined &&
      (!proj.compiler || typeof proj.compiler !== 'object' || Array.isArray(proj.compiler))
    ) {
      return { valid: false, error: `Project "${proj.name}" contains invalid compiler settings.` };
    }
    if (proj.testCases !== undefined && !Array.isArray(proj.testCases)) {
      return { valid: false, error: `Project "${proj.name}" contains invalid testCases.` };
    }
  }
  const settingsObj =
    obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)
      ? (obj.settings as Partial<GlobalSettings>)
      : {};
  const sanitizedProjects = (obj.projects as ProjectData[]).map((p) => ({
    ...p,
    workspace: migrateWorkspaceToFineGrid(p.workspace),
    connectionGraph: p.connectionGraph
      ? sanitizeConnectionGraph(p.connectionGraph, p.workspace?.widgets)
      : createDefaultConnectionGraph(),
  }));
  return {
    valid: true,
    data: {
      app: 'YuzuCode',
      version: 3,
      exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
      settings: mergeGlobalSettings(settingsObj),
      projects: sanitizedProjects,
    },
  };
}
