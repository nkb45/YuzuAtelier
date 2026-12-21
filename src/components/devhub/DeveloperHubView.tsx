import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Boxes,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileArchive,
  FolderGit2,
  HelpCircle,
  LayoutDashboard,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  Workflow,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  clearRuntimeLogs,
  deleteDevProject,
  installExtensionPackage,
  listDevProjects,
  listExtensionPermissions,
  listExtensionVersions,
  listInstalledExtensions,
  listRuntimeLogs,
  loadDeveloperSettings,
  rollbackInstalledExtension,
  saveDeveloperSettings,
  saveDevProject,
  setExtensionEnabled,
  uninstallExtension,
} from '../../extensions/extensionDb';
import { getPermissionDescriptor } from '../../extensions/permissions';
import type { ExtensionHostBridge } from '../../extensions/runtimeHost';
import type { SandboxThemeSnapshot } from '../../extensions/sandboxFrame';
import { DEVELOPER_DOCS, YUZU_SDK_DTS } from '../../extensions/sdkDocs';
import { bumpSemver, resolveExtensionDependencies } from '../../extensions/semver';
import { EXTENSION_STARTER_TEMPLATES } from '../../extensions/templates';
import {
  DEFAULT_DEVELOPER_SETTINGS,
  DeveloperHubSettings,
  ExtensionDevProject,
  ExtensionKind,
  ExtensionRuntimeLog,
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
  PublishedExtensionVersionSnapshot,
  publishExtensionProjectToStore,
  setPublishedExtensionStatus,
} from '../../services/extensionStoreService';
import { fetchPublicProfileByUid } from '../../services/publicProfileService';
import type { PublicProfile, ThemeDefinition } from '../../types';
import { AccountMenu, CloudSyncState } from '../AccountMenu';
import { ExtensionIcon, normalizeSafeIconUrl, SELECTABLE_ICONS } from '../IconResolver';
import { EditPublishedExtensionModal } from '../marketplace/EditPublishedExtensionModal';
import {
  DeveloperGuideTabId,
  DeveloperStudioHelpModal,
} from './DeveloperStudioHelpModal';
import { PluginStudio } from './PluginStudio';
import { ThemeStudioPanel } from './ThemeStudioPanel';
import { WidgetVisualBuilder } from './WidgetVisualBuilder';

export type DeveloperHubSection =
  | 'overview'
  | 'my-extensions'
  | 'widget-studio'
  | 'plugin-studio'
  | 'theme-studio'
  | 'sdk-api'
  | 'docs'
  | 'validator'
  | 'package-manager'
  | 'publishing'
  | 'settings';

interface DeveloperHubViewProps {
  initialSection?: DeveloperHubSection;
  initialProjectId?: string | null;
  bridge: ExtensionHostBridge;
  themeSnapshot: SandboxThemeSnapshot;
  publishedExtensions: HydratedPublishedExtension[];
  onRefreshPublished: () => void;
  onApplyThemeNow: (theme: ThemeDefinition) => void;
  onOpenMarketplace: () => void;
  onBackToIde: () => void;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
  cloudSyncState?: CloudSyncState;
  lastSyncedAt?: number | null;
  onSyncNow?: () => void;
  onOpenProfile?: () => void;
  onOpenCreators?: () => void;
}

const NAV_ITEMS: Array<{ id: DeveloperHubSection; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'my-extensions', label: 'My Extensions', icon: <FolderGit2 className="w-4 h-4" /> },
  { id: 'widget-studio', label: 'Widget Studio', icon: <Boxes className="w-4 h-4" /> },
  { id: 'plugin-studio', label: 'Plugin Studio', icon: <Workflow className="w-4 h-4" /> },
  { id: 'theme-studio', label: 'Theme Studio', icon: <Palette className="w-4 h-4" /> },
  { id: 'sdk-api', label: 'SDK & API', icon: <Code2 className="w-4 h-4" /> },
  { id: 'docs', label: 'Documentation', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'validator', label: 'Validator', icon: <ShieldCheck className="w-4 h-4" /> },
  { id: 'package-manager', label: 'Package Manager', icon: <Package className="w-4 h-4" /> },
  { id: 'publishing', label: 'Publishing', icon: <Rocket className="w-4 h-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
];

export function DeveloperHubView({
  initialSection = 'overview',
  initialProjectId = null,
  bridge,
  themeSnapshot,
  publishedExtensions,
  onRefreshPublished,
  onApplyThemeNow,
  onOpenMarketplace,
  onBackToIde,
  onNotice,
  cloudSyncState,
  lastSyncedAt,
  onSyncNow,
  onOpenProfile,
  onOpenCreators,
}: DeveloperHubViewProps) {
  const { user, openAuthModal } = useAuth();
  const [section, setSection] = useState<DeveloperHubSection>(initialSection);
  const [projects, setProjects] = useState<ExtensionDevProject[]>([]);
  const [installed, setInstalled] = useState<InstalledExtensionRecord[]>([]);
  const [versions, setVersions] = useState<ExtensionVersionRecord[]>([]);
  const [logs, setLogs] = useState<ExtensionRuntimeLog[]>([]);
  const [devSettings, setDevSettings] = useState<DeveloperHubSettings>(DEFAULT_DEVELOPER_SETTINGS);

  const [activeProjectId, setActiveProjectId] = useState<string | null>(initialProjectId);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (initialProjectId) setActiveProjectId(initialProjectId);
  }, [initialProjectId]);
  const [filterKind, setFilterKind] = useState<'all' | ExtensionKind>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'name'>('updated');
  const [selectedDocId, setSelectedDocId] = useState(DEVELOPER_DOCS[0].id);
  const [docSearch, setDocSearch] = useState('');

  // Publishing form state
  const [changelogDraft, setChangelogDraft] = useState('');
  const [iconUrlDraft, setIconUrlDraft] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [editingPublished, setEditingPublished] = useState<HydratedPublishedExtension | null>(null);
  const [confirmDeletePubId, setConfirmDeletePubId] = useState<string | null>(null);
  const [remoteVersions, setRemoteVersions] = useState<PublishedExtensionVersionSnapshot[]>([]);
  const [myProfile, setMyProfile] = useState<PublicProfile | null>(null);

  // SDK interactive tester
  const [sdkTestResult, setSdkTestResult] = useState<string>('');
  const [showVisualGuide, setShowVisualGuide] = useState(false);
  const [visualGuideTab, setVisualGuideTab] = useState<DeveloperGuideTabId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('yuzucode_devhub_sidebar_open');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const zipInputRef = useRef<HTMLInputElement | null>(null);

  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('yuzucode_devhub_sidebar_open', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const openVisualGuideForSection = (overrideTab?: DeveloperGuideTabId) => {
    const inferred: DeveloperGuideTabId =
      overrideTab ||
      (section === 'widget-studio'
        ? 'widget'
        : section === 'plugin-studio'
        ? 'plugin'
        : section === 'theme-studio'
        ? 'theme'
        : 'overview');
    setVisualGuideTab(inferred);
    setShowVisualGuide(true);
  };

  const reloadAll = async () => {
    const [p, inst, v, l, s] = await Promise.all([
      listDevProjects(),
      listInstalledExtensions(),
      listExtensionVersions(),
      listRuntimeLogs(),
      loadDeveloperSettings(),
    ]);
    setProjects(p);
    setInstalled(inst);
    setVersions(v);
    setLogs(l);
    setDevSettings(s);
    setActiveProjectId((prev) => (prev && p.some((x) => x.id === prev) ? prev : p[0]?.id || null));
  };

  useEffect(() => {
    void reloadAll();
    const onChanged = () => void reloadAll();
    window.addEventListener('yuzu-extensions-changed', onChanged);
    return () => window.removeEventListener('yuzu-extensions-changed', onChanged);
  }, []);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  // Sync URL query param
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'devhub');
    url.searchParams.set('section', section);
    window.history.replaceState({}, '', url.toString());
  }, [section]);

  useEffect(() => {
    if (!user?.uid) {
      setMyProfile(null);
      return;
    }
    let active = true;
    void fetchPublicProfileByUid(user.uid)
      .then((profile) => {
        if (active) setMyProfile(profile);
      })
      .catch(() => {
        if (active) setMyProfile(null);
      });
    const onProfileUpdated = (event: Event) => {
      const next = (event as CustomEvent<PublicProfile>).detail;
      if (next && next.uid === user.uid) {
        setMyProfile(next);
      }
    };
    window.addEventListener('yuzu-public-profile-updated', onProfileUpdated);
    return () => {
      active = false;
      window.removeEventListener('yuzu-public-profile-updated', onProfileUpdated);
    };
  }, [user?.uid]);

  const creatorAuthorName = useMemo(() => {
    return (
      myProfile?.displayName?.trim() ||
      myProfile?.handle?.trim() ||
      user?.displayName?.trim() ||
      user?.email?.split('@')[0]?.trim() ||
      'Creator'
    );
  }, [myProfile, user]);

  const creatorAuthorHandle = myProfile?.handle?.trim() || undefined;

  useEffect(() => {
    setIconUrlDraft(activeProject?.manifest.iconUrl || '');
  }, [activeProject?.id, activeProject?.manifest.iconUrl]);

  useEffect(() => {
    if (section === 'publishing' && activeProject?.publishedExtensionId) {
      void fetchPublishedExtensionVersions(activeProject.publishedExtensionId)
        .then(setRemoteVersions)
        .catch(() => setRemoteVersions([]));
    } else if (section === 'publishing') {
      setRemoteVersions([]);
    }
  }, [section, activeProject?.publishedExtensionId]);

  const handleCreateFromTemplate = async (templateId: string) => {
    const tpl = EXTENSION_STARTER_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const created = tpl.build(
      creatorAuthorName,
      creatorAuthorHandle,
      user?.uid
    );
    await saveDevProject(created);
    await reloadAll();
    setActiveProjectId(created.id);
    setSection(
      created.kind === 'widget'
        ? 'widget-studio'
        : created.kind === 'plugin'
        ? 'plugin-studio'
        : 'theme-studio'
    );
    onNotice('ok', `Created ${created.kind} project "${created.manifest.displayName}"`);
  };

  const handleProjectLocalChange = (next: ExtensionDevProject) => {
    setProjects((prev) => prev.map((p) => (p.id === next.id ? next : p)));
  };

  const handleSaveProject = async (target: ExtensionDevProject, options?: { silent?: boolean }) => {
    await saveDevProject(target);
    if (!options?.silent) {
      onNotice('ok', `Saved "${target.manifest.displayName}" to yuzucode_extensions_db.`);
    }
  };

  const handleDeleteProjectById = async (projectId: string) => {
    const target = projects.find((p) => p.id === projectId);
    await deleteDevProject(projectId);
    await reloadAll();
    if (target) {
      onNotice('ok', `Deleted draft "${target.manifest.displayName}".`);
    }
  };

  const handleInstallLocal = async (target: ExtensionDevProject) => {
    try {
      await saveDevProject(target);
      await installExtensionPackage({
        manifest: target.manifest,
        files: target.files,
        visualWidget: target.visualWidget,
        pluginWorkflow: target.pluginWorkflow,
        themeDoc: target.themeDoc,
        source: 'local-dev',
        sourcePublishedId: target.publishedExtensionId,
      });
      await reloadAll();
      onNotice('ok', `Installed "${target.manifest.displayName}" v${target.manifest.version} into IDE!`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to install extension.');
    }
  };

  const handleDuplicateProject = async (proj: ExtensionDevProject) => {
    const suffix = Math.random().toString(36).slice(2, 6);
    const nextId = `${proj.manifest.id.slice(0, 48)}-${suffix}`;
    const copy: ExtensionDevProject = {
      ...structuredClone(proj),
      id: nextId,
      manifest: {
        ...structuredClone(proj.manifest),
        id: nextId,
        displayName: `${proj.manifest.displayName} Copy`,
      },
      publishStatus: 'draft',
      publishedExtensionId: undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    copy.files['manifest.json'] = {
      path: 'manifest.json',
      content: JSON.stringify(copy.manifest, null, 2),
      language: 'json',
      updatedAt: Date.now(),
    };
    await saveDevProject(copy);
    await reloadAll();
    onNotice('ok', `Duplicated as "${copy.manifest.displayName}"`);
  };

  const handleExportZip = (proj: ExtensionDevProject) => {
    try {
      const zipBytes = buildExtensionZipPackage(proj);
      const ab = zipBytes.buffer.slice(zipBytes.byteOffset, zipBytes.byteOffset + zipBytes.byteLength) as ArrayBuffer;
      const blob = new Blob([ab], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${proj.manifest.id}-${proj.manifest.version}.yuzuext.zip`;
      a.click();
      URL.revokeObjectURL(url);
      onNotice('ok', `Exported ${proj.manifest.id}-${proj.manifest.version}.yuzuext.zip`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ZIP export failed.');
    }
  };

  const handleImportZipFile = async (file: File) => {
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const imported = await importExtensionZipPackage(buf);
      const existingProj = projects.find(
        (p) => p.id === imported.manifest.id || p.manifest.id === imported.manifest.id
      );
      const ownPublished =
        user && existingProj?.publishedExtensionId
          ? publishedExtensions.find(
              (pe) => pe.id === existingProj.publishedExtensionId && pe.authorUid === user.uid
            )
          : undefined;
      const devProj: ExtensionDevProject = {
        id: imported.manifest.id,
        kind: imported.manifest.kind,
        manifest: imported.manifest,
        files: imported.files,
        visualWidget: imported.visualWidget,
        pluginWorkflow: imported.pluginWorkflow,
        themeDoc: imported.themeDoc,
        publishStatus: ownPublished ? 'published' : 'draft',
        ...(ownPublished
          ? { publishedExtensionId: ownPublished.id, publishedVersion: ownPublished.version }
          : {}),
        createdAt: existingProj?.createdAt || Date.now(),
        updatedAt: Date.now(),
      };
      await saveDevProject(devProj);
      await installExtensionPackage({
        manifest: imported.manifest,
        files: imported.files,
        visualWidget: imported.visualWidget,
        pluginWorkflow: imported.pluginWorkflow,
        themeDoc: imported.themeDoc,
        source: 'zip-import',
      });
      await reloadAll();
      setActiveProjectId(devProj.id);
      onNotice(
        'ok',
        `Imported and installed "${imported.manifest.displayName}" v${imported.manifest.version}! Open the Publishing tab to publish it.`
      );
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ZIP import failed.');
    }
  };

  const handleUpdateActiveManifest = (
    updater: (m: ExtensionDevProject['manifest']) => ExtensionDevProject['manifest']
  ) => {
    if (!activeProject) return;
    const nextManifest = updater(activeProject.manifest);
    const nextProj: ExtensionDevProject = {
      ...activeProject,
      manifest: nextManifest,
      files: {
        ...activeProject.files,
        'manifest.json': {
          path: 'manifest.json',
          content: JSON.stringify(nextManifest, null, 2),
          language: 'json',
          updatedAt: Date.now(),
        },
      },
      updatedAt: Date.now(),
    };
    handleProjectLocalChange(nextProj);
    void saveDevProject(nextProj);
  };

  const handlePublish = async () => {
    if (!activeProject) return;
    if (!user) {
      openAuthModal('signin');
      return;
    }
    if (!user.emailVerified) {
      openAuthModal('verify');
      return;
    }
    const trimmedIconUrl = iconUrlDraft.trim();
    if (trimmedIconUrl && !normalizeSafeIconUrl(trimmedIconUrl)) {
      onNotice('err', 'Icon URL must start with https:// and be 500 characters or fewer (no spaces).');
      return;
    }
    setIsPublishing(true);
    try {
      const preparedManifest = {
        ...activeProject.manifest,
        author: creatorAuthorName,
        authorUid: user.uid,
        iconUrl: trimmedIconUrl || undefined,
      };
      if (creatorAuthorHandle) {
        preparedManifest.authorHandle = creatorAuthorHandle;
      } else {
        delete preparedManifest.authorHandle;
      }
      const preparedProj: ExtensionDevProject = {
        ...activeProject,
        manifest: preparedManifest,
        files: {
          ...activeProject.files,
          'manifest.json': {
            path: 'manifest.json',
            content: JSON.stringify(preparedManifest, null, 2),
            language: 'json',
            updatedAt: Date.now(),
          },
        },
      };
      await saveDevProject(preparedProj);

      const published = await publishExtensionProjectToStore(preparedProj, user, {
        changelog: changelogDraft.trim() || `Release v${preparedProj.manifest.version}`,
        authorName: creatorAuthorName,
        iconUrl: trimmedIconUrl,
      });
      const updatedProj: ExtensionDevProject = {
        ...preparedProj,
        publishStatus: 'published',
        publishedExtensionId: published.id,
        publishedVersion: published.version,
      };
      await saveDevProject(updatedProj);
      setChangelogDraft('');
      onRefreshPublished();
      await reloadAll();
      onNotice('ok', `Published "${published.displayName}" v${published.version} as ${published.author}!`);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Publishing failed.';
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
      onNotice('err', msg);
    } finally {
      setIsPublishing(false);
    }
  };

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects
      .filter((p) => (filterKind === 'all' ? true : p.kind === filterKind))
      .filter(
        (p) =>
          !q ||
          p.manifest.displayName.toLowerCase().includes(q) ||
          p.manifest.id.toLowerCase().includes(q) ||
          p.manifest.category.toLowerCase().includes(q)
      )
      .sort((a, b) =>
        sortBy === 'name'
          ? a.manifest.displayName.localeCompare(b.manifest.displayName)
          : b.updatedAt - a.updatedAt
      );
  }, [projects, filterKind, searchQuery, sortBy]);

  const installedDepMap = useMemo(
    () =>
      new Map(
        installed.map((i) => [
          i.id,
          { version: i.installedVersion, enabled: i.enabled, dependencies: i.manifest.dependencies },
        ])
      ),
    [installed]
  );

  const activeValidation = useMemo(
    () => (activeProject ? validateExtensionProject(activeProject, installedDepMap) : null),
    [activeProject, installedDepMap]
  );

  const studioProjectFor = (kind: ExtensionKind): ExtensionDevProject | null => {
    if (activeProject && activeProject.kind === kind) return activeProject;
    return projects.find((p) => p.kind === kind) || null;
  };

  const recentErrors = useMemo(() => logs.filter((l) => l.level === 'error').slice(0, 6), [logs]);

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    if (!q) return DEVELOPER_DOCS;
    return DEVELOPER_DOCS.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.summary.toLowerCase().includes(q) ||
        d.sections.some((s) => s.heading.toLowerCase().includes(q) || s.body.toLowerCase().includes(q))
    );
  }, [docSearch]);

  const activeDoc = DEVELOPER_DOCS.find((d) => d.id === selectedDocId) || filteredDocs[0] || DEVELOPER_DOCS[0];

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden text-xs"
      style={{ backgroundColor: 'var(--yuzu-bg)', color: 'var(--yuzu-text)' }}
    >
      {/* Shared hidden ZIP import input */}
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip,.yuzu-ext.zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportZipFile(f);
          e.target.value = '';
        }}
      />

      {/* Top Bar */}
      <header
        className="h-12 px-3 sm:px-4 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-expanded={sidebarOpen}
            aria-controls="yuzu-devhub-sidebar"
            aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
            title={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
            className="p-1.5 border flex items-center justify-center cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] shrink-0"
            style={{
              backgroundColor: sidebarOpen ? 'var(--yuzu-surface)' : 'var(--yuzu-active-tint)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
            }}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <PanelLeftOpen className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onBackToIde}
            className="px-2.5 py-1 border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] shrink-0"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to IDE</span>
          </button>

          <span className="font-display font-bold text-sm truncate">YuzuCode Developer Hub</span>
          {activeProject && (
            <span className="hidden md:inline font-mono text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
              / {activeProject.manifest.displayName} ({activeProject.kind})
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openVisualGuideForSection()}
            className="px-2.5 py-1 border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-accent)',
              color: 'var(--yuzu-text)',
            }}
            title="Open visual how-to guide"
          >
            <HelpCircle className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span>How-to Guide</span>
          </button>

          <button
            type="button"
            onClick={onOpenMarketplace}
            className="px-2.5 py-1 border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <Store className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span className="hidden sm:inline">Marketplace</span>
          </button>

          <AccountMenu
            compact
            cloudSyncState={cloudSyncState}
            lastSyncedAt={lastSyncedAt}
            onSyncNow={onSyncNow}
            onOpenProfile={onOpenProfile}
            onOpenCreators={onOpenCreators}
            onNotice={onNotice}
          />
        </div>
      </header>

      {/* Body with Collapsible Dedicated Developer Sidebar */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        <aside
          id="yuzu-devhub-sidebar"
          aria-hidden={!sidebarOpen}
          className={
            sidebarOpen
              ? 'w-full md:w-56 max-h-40 md:max-h-none border-b md:border-b-0 md:border-r flex md:flex-col overflow-x-auto md:overflow-y-auto shrink-0 p-2 gap-0.5 transition-[width,max-height,opacity,padding] duration-200 ease-out opacity-100'
              : 'w-full md:w-0 max-h-0 md:max-h-none border-b-0 md:border-r-0 flex md:flex-col overflow-hidden shrink-0 p-0 gap-0.5 transition-[width,max-height,opacity,padding] duration-200 ease-out opacity-0 pointer-events-none'
          }
          style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          {NAV_ITEMS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                tabIndex={sidebarOpen ? 0 : -1}
                onClick={() => setSection(item.id)}
                className="px-2.5 py-2 text-left font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)]"
                style={{
                  backgroundColor: active ? 'var(--yuzu-active-tint)' : 'transparent',
                  color: active ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Workspace Area */}
        <main className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col">
          {/* 1. OVERVIEW */}
          {section === 'overview' && (
            <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6 max-w-6xl">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display font-bold text-xl">Extension Developer Overview</h1>
                  <p style={{ color: 'var(--yuzu-text-muted)' }}>
                    Build custom Widgets, IDE Automation Plugins, and Design-Token Themes in complete isolation.
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => void handleCreateFromTemplate('widget-visual-counter')}
                    className="px-3 py-1.5 font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    New Widget
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateFromTemplate('plugin-workflow-autorun')}
                    className="px-3 py-1.5 border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    New Plugin
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateFromTemplate('theme-studio-amber')}
                    className="px-3 py-1.5 border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    New Theme
                  </button>
                </div>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                {[
                  { label: 'Total Projects', value: projects.length, sub: `${projects.filter((p) => p.publishStatus === 'draft').length} drafts` },
                  { label: 'Widgets / Plugins / Themes', value: `${projects.filter((p) => p.kind === 'widget').length} / ${projects.filter((p) => p.kind === 'plugin').length} / ${projects.filter((p) => p.kind === 'theme').length}`, sub: 'By extension kind' },
                  { label: 'Published', value: projects.filter((p) => p.publishStatus === 'published').length, sub: `${installed.length} active installed` },
                  { label: 'Recent Runtime Errors', value: recentErrors.length, sub: `${logs.length} total log events` },
                ].map((stat, idx) => (
                  <div
                    key={idx}
                    className="border p-4 space-y-1 rounded-[var(--yuzu-card-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                      {stat.label}
                    </div>
                    <div className="font-display font-bold text-xl">{stat.value}</div>
                    <div className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      {stat.sub}
                    </div>
                  </div>
                ))}
              </div>

              {/* Starter Templates */}
              <section className="space-y-2.5">
                <h2 className="font-display font-semibold text-sm">Quick Start Blueprints</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {EXTENSION_STARTER_TEMPLATES.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="border p-4 flex flex-col justify-between gap-3 rounded-[var(--yuzu-card-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-semibold text-sm">{tpl.title}</span>
                          <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--yuzu-accent)' }}>
                            {tpl.kind}
                          </span>
                        </div>
                        <p style={{ color: 'var(--yuzu-text-muted)' }}>{tpl.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCreateFromTemplate(tpl.id)}
                        className="self-start px-3 py-1 border font-semibold cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                        style={{ borderColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent)' }}
                      >
                        Create from Template
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              {/* Recent Edits & Recent Errors */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section
                  className="border p-4 space-y-2.5 rounded-[var(--yuzu-card-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  <h2 className="font-display font-semibold text-sm">Recent Developer Projects</h2>
                  {projects.length === 0 ? (
                    <div style={{ color: 'var(--yuzu-text-muted)' }}>No local projects yet — pick a blueprint above!</div>
                  ) : (
                    projects.slice(0, 5).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setActiveProjectId(p.id);
                          setSection(
                            p.kind === 'widget'
                              ? 'widget-studio'
                              : p.kind === 'plugin'
                              ? 'plugin-studio'
                              : 'theme-studio'
                          );
                        }}
                        className="w-full px-3 py-2 border text-left flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{p.manifest.displayName}</div>
                          <div className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                            {p.kind} · v{p.manifest.version} · {new Date(p.updatedAt).toLocaleDateString()}
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold" style={{ color: 'var(--yuzu-accent)' }}>
                          Open Studio &rarr;
                        </span>
                      </button>
                    ))
                  )}
                </section>

                <section
                  className="border p-4 space-y-2.5 rounded-[var(--yuzu-card-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  <h2 className="font-display font-semibold text-sm">Recent Sandbox Errors</h2>
                  {recentErrors.length === 0 ? (
                    <div style={{ color: 'var(--yuzu-text-muted)' }}>Clean runtime — zero recent errors recorded.</div>
                  ) : (
                    recentErrors.map((err) => (
                      <div
                        key={err.id}
                        className="p-2 border text-[11px] font-mono rounded-[var(--yuzu-control-radius)]"
                        style={{ borderColor: 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-red-soft)', color: 'var(--yuzu-red)' }}
                      >
                        <div>[{err.extensionId}] {err.message}</div>
                      </div>
                    ))
                  )}
                </section>
              </div>
            </div>
          )}

          {/* 2. MY EXTENSIONS */}
          {section === 'my-extensions' && (
            <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-4 max-w-6xl">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display font-bold text-xl">My Extensions ({filteredProjects.length})</h1>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search extensions..."
                      className="pl-8 pr-3 py-1.5 border rounded-[var(--yuzu-control-radius)] outline-none"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </div>
                  <select
                    value={filterKind}
                    onChange={(e) => setFilterKind(e.target.value as 'all' | ExtensionKind)}
                    className="px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <option value="all">All Types</option>
                    <option value="widget">Widgets</option>
                    <option value="plugin">Plugins</option>
                    <option value="theme">Themes</option>
                  </select>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'updated' | 'name')}
                    className="px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <option value="updated">Sort: Last Updated</option>
                    <option value="name">Sort: Name</option>
                  </select>
                </div>
              </div>

              {filteredProjects.length === 0 ? (
                <div className="border p-10 text-center space-y-2" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="font-semibold">No Extensions Found</div>
                  <p style={{ color: 'var(--yuzu-text-muted)' }}>Create a Widget, Plugin, or Theme from Overview.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredProjects.map((p) => (
                    <div
                      key={p.id}
                      className="border p-4 flex flex-col justify-between gap-3 rounded-[var(--yuzu-card-radius)]"
                      style={{
                        backgroundColor: 'var(--yuzu-surface)',
                        borderColor: activeProjectId === p.id ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                      }}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-semibold text-sm">{p.manifest.displayName}</span>
                          <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--yuzu-accent)' }}>
                            {p.kind} · v{p.manifest.version} · {p.publishStatus}
                          </span>
                        </div>
                        <div className="font-mono text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                          {p.manifest.id}
                        </div>
                        <p style={{ color: 'var(--yuzu-text-muted)' }}>{p.manifest.description}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProjectId(p.id);
                            setSection(
                              p.kind === 'widget'
                                ? 'widget-studio'
                                : p.kind === 'plugin'
                                ? 'plugin-studio'
                                : 'theme-studio'
                            );
                          }}
                          className="px-2.5 py-1 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                        >
                          Open Studio
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleInstallLocal(p)}
                          className="px-2 py-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                          style={{ borderColor: 'var(--yuzu-hairline)' }}
                        >
                          Install
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDuplicateProject(p)}
                          className="px-2 py-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                          style={{ borderColor: 'var(--yuzu-hairline)' }}
                        >
                          Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportZip(p)}
                          className="px-2 py-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                          style={{ borderColor: 'var(--yuzu-hairline)' }}
                        >
                          ZIP
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void deleteDevProject(p.id).then(reloadAll);
                            onNotice('ok', `Deleted draft "${p.manifest.displayName}".`);
                          }}
                          className="px-2 py-1 border ml-auto cursor-pointer hover:bg-[var(--yuzu-red-soft)] rounded-[var(--yuzu-control-radius)]"
                          style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-red)' }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. WIDGET STUDIO */}
          {section === 'widget-studio' && (() => {
            const wp = studioProjectFor('widget');
            const widgetProjects = projects.filter((p) => p.kind === 'widget');
            if (!wp) {
              return (
                <div className="p-8 text-center space-y-3">
                  <div className="font-display font-semibold text-base">No Widget Project Selected</div>
                  <p style={{ color: 'var(--yuzu-text-muted)' }}>Create a blank or starter widget project to open YuzuCode Widget Studio 3.0.</p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCreateFromTemplate('widget-blank')}
                      className="px-4 py-2 border font-semibold cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      New Blank Widget
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateFromTemplate('widget-visual-counter')}
                      className="px-4 py-2 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                    >
                      Create Starter Widget
                    </button>
                  </div>
                </div>
              );
            }
            return (
              <WidgetVisualBuilder
                project={wp}
                allWidgetProjects={widgetProjects}
                bridge={bridge}
                theme={themeSnapshot}
                hotReload={devSettings.hotReloadEnabled}
                onChangeProject={handleProjectLocalChange}
                onSaveProject={handleSaveProject}
                onInstallLocal={handleInstallLocal}
                onSelectProject={setActiveProjectId}
                onCreateFromTemplate={handleCreateFromTemplate}
                onDeleteProject={handleDeleteProjectById}
                onOpenPublishing={() => {
                  setActiveProjectId(wp.id);
                  setSection('publishing');
                }}
                onOpenVisualGuide={() => openVisualGuideForSection('widget')}
                onNotice={onNotice}
              />
            );
          })()}

          {/* 4. PLUGIN STUDIO */}
          {section === 'plugin-studio' && (() => {
            const pp = studioProjectFor('plugin');
            if (!pp) {
              return (
                <div className="p-8 text-center space-y-3">
                  <div className="font-display font-semibold text-base">No Plugin Project Selected</div>
                  <p style={{ color: 'var(--yuzu-text-muted)' }}>Create a starter plugin project to open Plugin Studio.</p>
                  <button
                    type="button"
                    onClick={() => void handleCreateFromTemplate('plugin-workflow-autorun')}
                    className="px-4 py-2 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                  >
                    Create Plugin Project
                  </button>
                </div>
              );
            }
            return (
              <PluginStudio
                project={pp}
                bridge={bridge}
                onChangeProject={handleProjectLocalChange}
                onSaveProject={handleSaveProject}
                onInstallLocal={handleInstallLocal}
                onOpenPublishing={() => {
                  setActiveProjectId(pp.id);
                  setSection('publishing');
                }}
                onOpenVisualGuide={() => openVisualGuideForSection('plugin')}
                onNotice={onNotice}
              />
            );
          })()}

          {/* 5. THEME STUDIO */}
          {section === 'theme-studio' && (() => {
            const tp = studioProjectFor('theme');
            if (!tp) {
              return (
                <div className="p-8 text-center space-y-3">
                  <div className="font-display font-semibold text-base">No Theme Project Selected</div>
                  <p style={{ color: 'var(--yuzu-text-muted)' }}>Create a starter theme project to open Theme Studio.</p>
                  <button
                    type="button"
                    onClick={() => void handleCreateFromTemplate('theme-studio-amber')}
                    className="px-4 py-2 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                  >
                    Create Theme Project
                  </button>
                </div>
              );
            }
            return (
              <ThemeStudioPanel
                project={tp}
                onChangeProject={handleProjectLocalChange}
                onSaveProject={handleSaveProject}
                onInstallLocal={handleInstallLocal}
                onApplyThemeNow={onApplyThemeNow}
                onOpenPublishing={() => {
                  setActiveProjectId(tp.id);
                  setSection('publishing');
                }}
                onOpenVisualGuide={() => openVisualGuideForSection('theme')}
                onNotice={onNotice}
              />
            );
          })()}

          {/* 6. SDK & API */}
          {section === 'sdk-api' && (
            <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-4 max-w-5xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="font-display font-bold text-xl">YuzuCode SDK &amp; Type Definitions</h1>
                  <p style={{ color: 'var(--yuzu-text-muted)' }}>
                    Download yuzu-sdk.d.ts or test live host bridge calls directly.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(YUZU_SDK_DTS).then(
                        () => onNotice('ok', 'Copied yuzu-sdk.d.ts to clipboard!'),
                        () => onNotice('err', 'Clipboard unavailable.')
                      );
                    }}
                    className="px-3 py-1.5 border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy .d.ts
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([YUZU_SDK_DTS], { type: 'text/plain' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'yuzu-sdk.d.ts';
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-3 py-1.5 font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download yuzu-sdk.d.ts
                  </button>
                </div>
              </div>

              <div className="border p-3 space-y-2 rounded-[var(--yuzu-card-radius)]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                <div className="font-semibold">Live Bridge Smoke Probe</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSdkTestResult(JSON.stringify(bridge.getActiveFile(), null, 2))}
                    className="px-2.5 py-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-hairline)' }}
                  >
                    yuzu.file.getActiveFile()
                  </button>
                  <button
                    type="button"
                    onClick={() => setSdkTestResult(JSON.stringify(bridge.getThemeTokens(), null, 2))}
                    className="px-2.5 py-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-hairline)' }}
                  >
                    yuzu.theme.getCurrentTokens()
                  </button>
                  <button
                    type="button"
                    onClick={() => setSdkTestResult(JSON.stringify(bridge.listFiles(), null, 2))}
                    className="px-2.5 py-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-hairline)' }}
                  >
                    yuzu.file.listFiles()
                  </button>
                </div>
                {sdkTestResult && (
                  <pre className="p-2.5 border font-mono text-[11px] overflow-x-auto" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                    {sdkTestResult}
                  </pre>
                )}
              </div>

              <pre
                className="p-4 border font-mono text-[11px] overflow-x-auto rounded-[var(--yuzu-card-radius)]"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
              >
                {YUZU_SDK_DTS}
              </pre>
            </div>
          )}

          {/* 7. DOCUMENTATION */}
          {section === 'docs' && (
            <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
              <div
                className="w-full md:w-64 border-b md:border-b-0 md:border-r p-3 space-y-2 overflow-y-auto shrink-0 max-h-56 md:max-h-none"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Filter 13 guides..."
                  className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)] outline-none"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                />
                <div className="space-y-0.5">
                  {filteredDocs.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDocId(doc.id)}
                      className="w-full px-2.5 py-1.5 text-left cursor-pointer rounded-[var(--yuzu-control-radius)] truncate"
                      style={{
                        backgroundColor: activeDoc.id === doc.id ? 'var(--yuzu-active-tint)' : 'transparent',
                        color: activeDoc.id === doc.id ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                      }}
                    >
                      {doc.title}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-5 max-w-4xl">
                <div>
                  <h1 className="font-display font-bold text-xl">{activeDoc.title}</h1>
                  <p className="mt-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                    {activeDoc.summary}
                  </p>
                </div>
                {activeDoc.sections.map((sec, idx) => (
                  <div
                    key={idx}
                    className="border p-4 space-y-2 rounded-[var(--yuzu-card-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <h2 className="font-display font-semibold text-sm">{sec.heading}</h2>
                    <p className="leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
                      {sec.body}
                    </p>
                    {sec.code && (
                      <pre className="p-3 border font-mono text-[11px] overflow-x-auto" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                        {sec.code}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. VALIDATOR & DEV TOOLS */}
          {section === 'validator' && (
            <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5 max-w-5xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="font-display font-bold text-xl">Validator, Runtime Logs &amp; Inspector</h1>
                  <p style={{ color: 'var(--yuzu-text-muted)' }}>
                    Verify manifest schema, permissions, dependencies, package size, and live sandbox telemetry.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void clearRuntimeLogs().then(reloadAll)}
                  className="px-3 py-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  Clear Runtime Logs
                </button>
              </div>

              {activeProject && activeValidation ? (
                <div className="border p-4 space-y-3 rounded-[var(--yuzu-card-radius)]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-display font-semibold text-sm">
                      Target: {activeProject.manifest.displayName} ({(activeValidation.packageSizeBytes / 1024).toFixed(1)} KB)
                    </div>
                    <span
                      className="px-2 py-0.5 border font-mono text-[11px] uppercase font-bold"
                      style={{
                        borderColor:
                          activeValidation.overallStatus === 'critical' || activeValidation.overallStatus === 'error'
                            ? 'var(--yuzu-red)'
                            : activeValidation.overallStatus === 'warning'
                            ? 'var(--yuzu-warning)'
                            : 'var(--yuzu-green)',
                        color:
                          activeValidation.overallStatus === 'critical' || activeValidation.overallStatus === 'error'
                            ? 'var(--yuzu-red)'
                            : activeValidation.overallStatus === 'warning'
                            ? 'var(--yuzu-warning)'
                            : 'var(--yuzu-green)',
                      }}
                    >
                      {activeValidation.overallStatus}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {activeValidation.issues.map((iss) => (
                      <div
                        key={iss.id}
                        className="p-2.5 border flex items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <div>
                          <div className="font-medium">{iss.message}</div>
                          {iss.file && (
                            <div className="font-mono text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                              {iss.file} · {iss.code}
                            </div>
                          )}
                        </div>
                        <span className="uppercase font-mono text-[10px] font-semibold shrink-0">{iss.severity}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ color: 'var(--yuzu-text-muted)' }}>Create or select a project to run Validator checks.</div>
              )}

              {/* Runtime Logs & Performance */}
              <div className="border p-4 space-y-2.5 rounded-[var(--yuzu-card-radius)]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                <div className="flex items-center justify-between">
                  <div className="font-display font-semibold text-sm flex items-center gap-1.5">
                    <Activity className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                    Runtime Logs &amp; Performance Monitor ({logs.length})
                  </div>
                </div>
                {logs.length === 0 ? (
                  <div style={{ color: 'var(--yuzu-text-muted)' }}>No runtime telemetry captured yet.</div>
                ) : (
                  <div className="max-h-72 overflow-y-auto space-y-1 font-mono text-[11px] tabular-nums">
                    {logs.map((l) => (
                      <div
                        key={l.id}
                        className="px-2 py-1 border flex items-center justify-between gap-2"
                        style={{
                          borderColor: 'var(--yuzu-hairline)',
                          backgroundColor: 'var(--yuzu-bg)',
                          color: l.level === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-text)',
                        }}
                      >
                        <span className="truncate">
                          [{l.level.toUpperCase()}] [{l.extensionId}] {l.message}
                        </span>
                        <span className="shrink-0 opacity-60">
                          {l.durationMs !== undefined ? `${l.durationMs}ms · ` : ''}
                          {new Date(l.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 9. PACKAGE MANAGER */}
          {section === 'package-manager' && (
            <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5 max-w-5xl">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display font-bold text-xl">Extension Package Manager (.yuzuext.zip)</h1>
                  <p style={{ color: 'var(--yuzu-text-muted)' }}>
                    Import/export ZIP bundles, inspect dependency graphs, manage enablement, rollback versions, or uninstall cleanly.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => zipInputRef.current?.click()}
                    className="px-3.5 py-1.5 font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    Import Extension ZIP
                  </button>
                </div>
              </div>

              {/* Drop zone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleImportZipFile(f);
                }}
                className="border border-dashed p-5 text-center rounded-[var(--yuzu-card-radius)]"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border-strong)' }}
              >
                <FileArchive className="w-6 h-6 mx-auto mb-1" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                <div className="font-medium">Drag &amp; drop a .yuzuext.zip package here to validate and install</div>
              </div>

              {/* Installed Packages List */}
              <div className="space-y-2.5">
                <h2 className="font-display font-semibold text-sm">Installed Packages ({installed.length})</h2>
                {installed.length === 0 ? (
                  <div style={{ color: 'var(--yuzu-text-muted)' }}>No extensions installed locally yet.</div>
                ) : (
                  installed.map((inst) => {
                    const extVers = versions.filter((v) => v.extensionId === inst.id);
                    const depResult = resolveExtensionDependencies(inst.manifest, installedDepMap);
                    return (
                      <div
                        key={inst.id}
                        className="border p-3.5 space-y-2 rounded-[var(--yuzu-card-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-display font-semibold text-sm">
                              {inst.manifest.displayName} <span className="font-mono text-xs">v{inst.installedVersion}</span>
                            </div>
                            <div className="font-mono text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                              {inst.id} · {inst.kind} · source: {inst.source} · {inst.enabled ? 'ENABLED' : 'DISABLED'}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(inst.source === 'zip-import' || inst.source === 'local-dev') && (
                              <button
                                type="button"
                                onClick={() => {
                                  const existingProj = projects.find(
                                    (p) => p.id === inst.id || p.manifest.id === inst.id
                                  );
                                  const openPublish = async () => {
                                    if (!existingProj) {
                                      const devProj: ExtensionDevProject = {
                                        id: inst.id,
                                        kind: inst.kind,
                                        manifest: structuredClone(inst.manifest),
                                        files: structuredClone(inst.files),
                                        visualWidget: inst.visualWidget
                                          ? structuredClone(inst.visualWidget)
                                          : undefined,
                                        pluginWorkflow: inst.pluginWorkflow
                                          ? structuredClone(inst.pluginWorkflow)
                                          : undefined,
                                        themeDoc: inst.themeDoc
                                          ? structuredClone(inst.themeDoc)
                                          : undefined,
                                        publishStatus: 'draft',
                                        createdAt: inst.installedAt || Date.now(),
                                        updatedAt: Date.now(),
                                      };
                                      await saveDevProject(devProj);
                                      await reloadAll();
                                      setActiveProjectId(devProj.id);
                                    } else {
                                      setActiveProjectId(existingProj.id);
                                    }
                                    setSection('publishing');
                                  };
                                  void openPublish().catch((err) =>
                                    onNotice('err', err instanceof Error ? err.message : 'Failed to open Publishing.')
                                  );
                                }}
                                className="px-2.5 py-1 border font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  backgroundColor: 'var(--yuzu-accent-soft)',
                                  borderColor: 'var(--yuzu-accent)',
                                  color: 'var(--yuzu-accent-text)',
                                }}
                              >
                                <Rocket className="w-3 h-3" aria-hidden="true" />
                                Publish
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void setExtensionEnabled(inst.id, !inst.enabled).then(reloadAll)}
                              className="px-2.5 py-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                              style={{ borderColor: 'var(--yuzu-hairline)' }}
                            >
                              {inst.enabled ? 'Disable' : 'Enable'}
                            </button>
                            {extVers.length > 1 && (
                              <select
                                aria-label={`Rollback ${inst.manifest.displayName}`}
                                defaultValue=""
                                onChange={(e) => {
                                  if (!e.target.value) return;
                                  void rollbackInstalledExtension(inst.id, e.target.value)
                                    .then(() => {
                                      onNotice('ok', `Rolled back ${inst.manifest.displayName} to v${e.target.value}`);
                                      return reloadAll();
                                    })
                                    .catch((err) => onNotice('err', String(err)));
                                }}
                                className="px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                              >
                                <option value="">Rollback to...</option>
                                {extVers.map((v) => (
                                  <option key={v.id} value={v.version}>
                                    v{v.version}
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                void uninstallExtension(inst.id).then(() => {
                                  onNotice('ok', `Uninstalled "${inst.manifest.displayName}".`);
                                  return reloadAll();
                                })
                              }
                              className="px-2.5 py-1 border cursor-pointer hover:bg-[var(--yuzu-red-soft)] rounded-[var(--yuzu-control-radius)]"
                              style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-red)' }}
                            >
                              Uninstall
                            </button>
                          </div>
                        </div>

                        {!depResult.ok && (
                          <div className="text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
                            Dependency issue detected ({depResult.missing.length} missing, {depResult.incompatible.length} incompatible).
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 10. PUBLISHING DASHBOARD */}
          {section === 'publishing' && (
            <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5 max-w-5xl">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="font-display font-bold text-xl">Publishing &amp; Release Management</h1>
                  <p style={{ color: 'var(--yuzu-text-muted)' }}>
                    Publish your widgets, plugins, and themes directly to the YuzuCode Marketplace under your username with a custom HTTPS icon URL.
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  {projects.length > 0 && (
                    <label className="space-y-1 min-w-[240px]">
                      <span className="text-[10px] uppercase tracking-wider font-semibold block" style={{ color: 'var(--yuzu-text-muted)' }}>
                        Project to Publish
                      </span>
                      <select
                        aria-label="Project to publish"
                        value={activeProject?.id || ''}
                        onChange={(e) => setActiveProjectId(e.target.value || null)}
                        className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.manifest.displayName} ({p.kind} · v{p.manifest.version})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => zipInputRef.current?.click()}
                    className="px-3 py-1.5 border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] shrink-0"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    title="Import a .zip / .yuzuext.zip extension package to publish"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Import ZIP</span>
                  </button>
                </div>
              </div>

              {!user ? (
                <div
                  className="border p-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--yuzu-card-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-accent)' }}
                >
                  <div>
                    <div className="font-semibold">Sign in required to publish</div>
                    <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                      Extensions are published under your YuzuCode username and synced with your account.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAuthModal('signin')}
                    className="px-3.5 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                  >
                    Sign in
                  </button>
                </div>
              ) : !user.emailVerified ? (
                <div
                  className="border p-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--yuzu-card-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-accent)' }}
                >
                  <div>
                    <div className="font-semibold">Verify your email to publish</div>
                    <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                      Email verification is required before publishing to the community Marketplace.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAuthModal('verify')}
                    className="px-3.5 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                  >
                    Verify Email
                  </button>
                </div>
              ) : null}

              {!activeProject ? (
                <div
                  className="border p-6 text-center space-y-3 rounded-[var(--yuzu-card-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  <div className="font-semibold">No extension projects yet</div>
                  <div style={{ color: 'var(--yuzu-text-muted)' }}>
                    Create a widget, plugin, or theme first, then return here to publish it.
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCreateFromTemplate('widget-visual-counter')}
                      className="px-3 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                    >
                      New Widget
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateFromTemplate('plugin-workflow-autorun')}
                      className="px-3 py-1.5 border font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      New Plugin
                    </button>
                    <button
                      type="button"
                      onClick={() => zipInputRef.current?.click()}
                      className="px-3 py-1.5 border font-medium inline-flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Import ZIP</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="border p-4 sm:p-5 space-y-4 rounded-[var(--yuzu-card-radius)]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                  {/* Header + Live Preview */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className="w-12 h-12 border flex items-center justify-center shrink-0 overflow-hidden rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <ExtensionIcon
                          name={activeProject.manifest.icon || (activeProject.kind === 'plugin' ? 'Workflow' : 'Boxes')}
                          iconUrl={iconUrlDraft}
                          alt={activeProject.manifest.displayName}
                          className="w-6 h-6"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display font-bold text-base truncate">
                          {activeProject.manifest.displayName}
                        </div>
                        <div className="font-mono text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {activeProject.manifest.id} · {activeProject.kind} · v{activeProject.manifest.version} · {activeProject.publishStatus}
                        </div>
                        <div className="text-[11px] mt-1 flex flex-wrap items-center gap-1.5">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Published as author:</span>
                          <span className="font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                            {creatorAuthorName}
                          </span>
                          {creatorAuthorHandle && (
                            <span className="font-mono" style={{ color: 'var(--yuzu-accent)' }}>
                              @{creatorAuthorHandle}
                            </span>
                          )}
                          {user && onOpenProfile && (
                            <button
                              type="button"
                              onClick={onOpenProfile}
                              className="underline cursor-pointer ml-1"
                              style={{ color: 'var(--yuzu-accent)' }}
                            >
                              Edit username
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {(['patch', 'minor', 'major'] as const).map((part) => (
                        <button
                          key={part}
                          type="button"
                          onClick={() => {
                            const nextVer = bumpSemver(activeProject.manifest.version, part);
                            handleUpdateActiveManifest((m) => ({ ...m, version: nextVer }));
                          }}
                          className="px-2 py-1 border capitalize cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                          style={{ borderColor: 'var(--yuzu-hairline)' }}
                        >
                          + {part}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Metadata & Icon URL */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="font-medium">Display Name</span>
                      <input
                        type="text"
                        value={activeProject.manifest.displayName}
                        onChange={(e) => handleUpdateActiveManifest((m) => ({ ...m, displayName: e.target.value }))}
                        placeholder="My Awesome Extension"
                        className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="font-medium">Icon URL (HTTPS)</span>
                      <input
                        type="url"
                        value={iconUrlDraft}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setIconUrlDraft(nextVal);
                          const trimmed = nextVal.trim();
                          handleUpdateActiveManifest((m) => ({ ...m, iconUrl: trimmed || undefined }));
                        }}
                        placeholder="https://example.com/icon.png"
                        className="w-full px-2.5 py-1.5 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor:
                            iconUrlDraft.trim() && !normalizeSafeIconUrl(iconUrlDraft)
                              ? 'var(--yuzu-red)'
                              : 'var(--yuzu-hairline)',
                        }}
                      />
                      {iconUrlDraft.trim() && !normalizeSafeIconUrl(iconUrlDraft) && (
                        <span className="text-[10px] block" style={{ color: 'var(--yuzu-red)' }}>
                          Use an https:// image URL (max 500 characters, no spaces).
                        </span>
                      )}
                    </label>

                    <label className="block space-y-1 md:col-span-2">
                      <span className="font-medium">Short Description (required to publish)</span>
                      <input
                        type="text"
                        value={activeProject.manifest.description}
                        onChange={(e) => handleUpdateActiveManifest((m) => ({ ...m, description: e.target.value }))}
                        placeholder="Describe what your widget or plugin does..."
                        className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="font-medium">Fallback Icon</span>
                      <select
                        value={activeProject.manifest.icon || 'Code2'}
                        onChange={(e) => handleUpdateActiveManifest((m) => ({ ...m, icon: e.target.value }))}
                        className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        {SELECTABLE_ICONS.map((iconName) => (
                          <option key={iconName} value={iconName}>
                            {iconName}
                          </option>
                        ))}
                        {!SELECTABLE_ICONS.includes(activeProject.manifest.icon || '') && activeProject.manifest.icon && (
                          <option value={activeProject.manifest.icon}>{activeProject.manifest.icon}</option>
                        )}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="font-medium">Category</span>
                      <input
                        type="text"
                        value={activeProject.manifest.category || ''}
                        onChange={(e) => handleUpdateActiveManifest((m) => ({ ...m, category: e.target.value }))}
                        placeholder="Utilities"
                        className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="font-medium">Release Changelog (v{activeProject.manifest.version})</span>
                    <textarea
                      rows={3}
                      value={changelogDraft}
                      onChange={(e) => setChangelogDraft(e.target.value)}
                      placeholder="Summarize new features, permissions, or bug fixes in this version..."
                      className="w-full px-2.5 py-2 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>

                  {/* Validation Checklist */}
                  {activeValidation && !activeValidation.canPublish && (
                    <div
                      className="border p-3 space-y-1.5 rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-red-soft)', borderColor: 'var(--yuzu-red)' }}
                    >
                      <div className="font-semibold text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
                        Resolve before publishing:
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
                        {!activeProject.manifest.description?.trim() && (
                          <li>Add a short description above.</li>
                        )}
                        {activeValidation.issues
                          .filter((i) => i.severity === 'critical' || i.severity === 'error')
                          .map((issue) => (
                            <li key={issue.id}>{issue.message}</li>
                          ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isPublishing || !activeValidation?.canPublish || (Boolean(iconUrlDraft.trim()) && !normalizeSafeIconUrl(iconUrlDraft))}
                      onClick={() => void handlePublish()}
                      className="px-4 py-1.5 font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                    >
                      <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
                      {isPublishing ? 'Publishing...' : activeProject.publishedExtensionId ? 'Publish Update' : 'Publish to Marketplace'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExportZip(activeProject)}
                      className="px-3 py-1.5 border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                      style={{ borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Export ZIP Package
                    </button>
                  </div>

                  {remoteVersions.length > 0 && (
                    <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                      <div className="font-semibold">Published Version History ({remoteVersions.length})</div>
                      {remoteVersions.map((rv) => (
                        <div key={rv.id} className="px-2.5 py-1.5 border flex items-center justify-between gap-2" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-bg)' }}>
                          <div>
                            <span className="font-mono font-semibold">v{rv.version}</span>
                            <span className="ml-2" style={{ color: 'var(--yuzu-text-muted)' }}>
                              {rv.changelog}
                            </span>
                          </div>
                          <span className="font-mono text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                            {rv.createdAt}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Creator's Published Marketplace Items */}
              {user && (
                <div className="border p-4 space-y-2.5 rounded-[var(--yuzu-card-radius)]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="font-display font-semibold text-sm">
                    My Published Marketplace Extensions
                  </div>
                  {publishedExtensions.filter((e) => e.authorUid === user.uid).length === 0 ? (
                    <div style={{ color: 'var(--yuzu-text-muted)' }}>You have not published any extensions yet.</div>
                  ) : (
                    publishedExtensions
                      .filter((e) => e.authorUid === user.uid)
                      .map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 border flex flex-wrap items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-8 h-8 border flex items-center justify-center shrink-0 overflow-hidden rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                            >
                              <ExtensionIcon
                                name={item.icon || 'Boxes'}
                                iconUrl={item.iconUrl}
                                alt={item.displayName}
                                className="w-4 h-4"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold truncate">
                                {item.displayName} (v{item.version})
                              </div>
                              <div className="font-mono text-[10px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                                by {item.author} · {item.kind} · status: {item.status} · {item.likeCount} likes
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingPublished(item)}
                              className="px-2.5 py-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                              style={{ borderColor: 'var(--yuzu-hairline)' }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void setPublishedExtensionStatus(
                                  item.id,
                                  item.status === 'published' ? 'unpublished' : 'published'
                                )
                                  .then(() => {
                                    onRefreshPublished();
                                    onNotice(
                                      'ok',
                                      item.status === 'published'
                                        ? `「${item.displayName}」の公開を取り消しました。`
                                        : `「${item.displayName}」を再公開しました。`
                                    );
                                  })
                                  .catch((err) => {
                                    onNotice(
                                      'err',
                                      formatPublishedExtensionError(err, '公開状態の更新に失敗しました。')
                                    );
                                  })
                              }
                              className="px-2.5 py-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                              style={{ borderColor: 'var(--yuzu-hairline)' }}
                            >
                              {item.status === 'published' ? 'Unpublish' : 'Re-Publish'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirmDeletePubId !== item.id) {
                                  setConfirmDeletePubId(item.id);
                                  return;
                                }
                                void deletePublishedExtension(item.id)
                                  .then(() => {
                                    setConfirmDeletePubId(null);
                                    onRefreshPublished();
                                    onNotice('ok', `Removed "${item.displayName}" from Marketplace.`);
                                  })
                                  .catch((err) => {
                                    setConfirmDeletePubId(null);
                                    onNotice(
                                      'err',
                                      formatPublishedExtensionError(err, '削除に失敗しました。')
                                    );
                                  });
                              }}
                              className="px-2.5 py-1 border cursor-pointer hover:bg-[var(--yuzu-red-soft)] rounded-[var(--yuzu-control-radius)]"
                              style={{
                                borderColor: 'var(--yuzu-red)',
                                backgroundColor: confirmDeletePubId === item.id ? 'var(--yuzu-red)' : undefined,
                                color: confirmDeletePubId === item.id ? '#ffffff' : 'var(--yuzu-red)',
                              }}
                            >
                              {confirmDeletePubId === item.id ? 'Confirm Delete' : 'Delete'}
                            </button>
                            {confirmDeletePubId === item.id && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePubId(null)}
                                className="px-2 py-1 text-[11px] underline cursor-pointer"
                                style={{ color: 'var(--yuzu-text-muted)' }}
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                  )}
                </div>
              )}
              <EditPublishedExtensionModal
                open={Boolean(editingPublished)}
                extension={editingPublished}
                onClose={() => setEditingPublished(null)}
                onSaved={(msg) => {
                  onRefreshPublished();
                  onNotice('ok', msg);
                }}
                onDeleted={(_id, msg) => {
                  onRefreshPublished();
                  onNotice('ok', msg);
                }}
                onNotice={onNotice}
              />
            </div>
          )}

          {/* 11. DEVELOPER SETTINGS */}
          {section === 'settings' && (
            <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-4 max-w-3xl">
              <h1 className="font-display font-bold text-xl">Developer Hub &amp; Runtime Settings</h1>
              <div className="border p-4 space-y-3 rounded-[var(--yuzu-card-radius)]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="font-semibold">Hot Reload Sandbox Preview</div>
                    <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                      Automatically refresh live iframe previews while editing visual nodes or code.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={devSettings.hotReloadEnabled}
                    onChange={(e) => {
                      const next = { ...devSettings, hotReloadEnabled: e.target.checked };
                      setDevSettings(next);
                      void saveDeveloperSettings(next);
                    }}
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="font-semibold">Auto-Validate on Save</div>
                    <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                      Automatically run manifest and security checks whenever projects are saved.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={devSettings.autoValidateOnSave}
                    onChange={(e) => {
                      const next = { ...devSettings, autoValidateOnSave: e.target.checked };
                      setDevSettings(next);
                      void saveDeveloperSettings(next);
                    }}
                  />
                </label>

                <label className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold">Sandbox RPC Timeout (ms)</div>
                    <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                      Maximum wait time for extension bridge responses.
                    </div>
                  </div>
                  <input
                    type="number"
                    min={1000}
                    max={15000}
                    step={500}
                    value={devSettings.sandboxTimeoutMs}
                    onChange={(e) => {
                      const next = { ...devSettings, sandboxTimeoutMs: Number(e.target.value) || 4000 };
                      setDevSettings(next);
                      void saveDeveloperSettings(next);
                    }}
                    className="w-24 px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>
              </div>
            </div>
          )}
        </main>
      </div>

      <DeveloperStudioHelpModal
        open={showVisualGuide}
        initialTab={visualGuideTab}
        onClose={() => setShowVisualGuide(false)}
        onStartFromGuide={(tab) => {
          if (tab === 'plugin') {
            void handleCreateFromTemplate('plugin-workflow-autorun');
          } else if (tab === 'theme') {
            void handleCreateFromTemplate('theme-studio-amber');
          } else {
            void handleCreateFromTemplate('widget-visual-counter');
          }
        }}
      />
    </div>
  );
}
