import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Clock,
  Copy,
  Download,
  FolderOpen,
  LayoutGrid,
  List,
  MoreHorizontal,
  Palette,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Star,
  Store,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { STANDARD_LAYOUT_PRESETS } from '../data/layouts';
import {
  GlobalSettings,
  ProjectData,
  ProjectTemplateKind,
  ProjectType,
} from '../types';
import { IconResolver, SELECTABLE_ICONS, YUZU_PROJECT_COLORS } from './IconResolver';
import { AccountMenu, CloudSyncState } from './AccountMenu';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  projects: ProjectData[];
  settings: GlobalSettings;
  onCreateProject: (data: {
    name: string;
    description: string;
    type: ProjectType;
    icon: string;
    color: string;
    tags: string[];
    template: ProjectTemplateKind;
    initialLayoutId: string;
  }) => void;
  onOpenProject: (projectId: string, layoutId?: string) => void;
  onRenameProject: (projectId: string, name: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onToggleFavoriteProject: (projectId: string) => void;
  onExportProjectJson: (projectId: string) => void;
  onMoveToTrash: (projectId: string) => void;
  onRestoreProject: (projectId: string) => void;
  onDeletePermanently: (projectId: string) => void;
  onEmptyTrash: () => void;
  onOpenThemeStore: () => void;
  onOpenMarketplace?: () => void;
  onOpenDeveloperHub?: () => void;
  onOpenSettings: () => void;
  onOpenProfile?: () => void;
  onOpenCreators?: () => void;
  onOpenAiAdmin?: () => void;
  onNotice?: (kind: 'ok' | 'err', text: string) => void;
  cloudSyncState?: CloudSyncState;
  lastCloudSyncedAt?: number | null;
  onSyncNow?: () => void;
}

type HomeTab = 'projects' | 'favorites' | 'trash';
type ViewMode = 'card' | 'list';
type SortBy = 'updated' | 'name';
type QuickJumpTab = 'recent' | 'layouts';

export function HomeView({
  projects,
  settings,
  onCreateProject,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onToggleFavoriteProject,
  onExportProjectJson,
  onMoveToTrash,
  onRestoreProject,
  onDeletePermanently,
  onEmptyTrash,
  onOpenThemeStore,
  onOpenMarketplace,
  onOpenDeveloperHub,
  onOpenSettings,
  onOpenProfile,
  onOpenCreators,
  onOpenAiAdmin,
  onNotice,
  cloudSyncState = 'idle',
  lastCloudSyncedAt = null,
  onSyncNow,
}: HomeViewProps) {
  const [activeTab, setActiveTab] = useState<HomeTab>('projects');
  const [viewMode, setViewMode] = useState<ViewMode>('card');
  const [sortBy, setSortBy] = useState<SortBy>('updated');
  const [quickJumpTab, setQuickJumpTab] = useState<QuickJumpTab>('recent');
  const [keyword, setKeyword] = useState('');
  const [tagFilter, setTagFilter] = useState('');

  // Context menu state
  const [menuState, setMenuState] = useState<{ projectId: string; x: number; y: number } | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ project: ProjectData; name: string } | null>(null);

  // Create Project Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newType, setNewType] = useState<ProjectType>('multi-file');
  const [newTemplate, setNewTemplate] = useState<ProjectTemplateKind>('hello-world');
  const [newLayoutId, setNewLayoutId] = useState<string>(settings.defaultLayoutId || 'layout-default');
  const [newIcon, setNewIcon] = useState('FolderCode');
  const [newColor, setNewColor] = useState('#D97706');
  const [newTagsText, setNewTagsText] = useState('');
  const [createError, setCreateError] = useState('');

  // Confirmation modal for permanent deletion
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'delete-one'; project: ProjectData }
    | { kind: 'empty-trash'; count: number }
    | null
  >(null);

  useEffect(() => {
    const closeMenu = () => setMenuState(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const activeProjects = useMemo(() => projects.filter((p) => p.trashedAt === null), [projects]);
  const favoriteProjects = useMemo(() => activeProjects.filter((p) => p.isFavorite), [activeProjects]);
  const trashedProjects = useMemo(() => projects.filter((p) => p.trashedAt !== null), [projects]);

  const allLayouts = useMemo(
    () => [...STANDARD_LAYOUT_PRESETS, ...settings.customLayouts],
    [settings.customLayouts]
  );

  const recentProjects = useMemo(
    () =>
      [...activeProjects]
        .sort((a, b) => (b.lastOpenedAt || b.updatedAt) - (a.lastOpenedAt || a.updatedAt))
        .slice(0, 4),
    [activeProjects]
  );

  const lastOpenedProject = recentProjects[0] || null;

  const recentLayouts = useMemo(() => {
    const ids =
      settings.recentLayoutIds.length > 0
        ? settings.recentLayoutIds
        : ['layout-default', 'layout-competitive', 'layout-blank'];
    return ids
      .map((id) => allLayouts.find((l) => l.id === id))
      .filter((l): l is NonNullable<typeof l> => Boolean(l))
      .slice(0, 4);
  }, [allLayouts, settings.recentLayoutIds]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const p of activeProjects) {
      for (const t of p.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [activeProjects]);

  const displayedProjects = useMemo(() => {
    const base =
      activeTab === 'projects'
        ? activeProjects
        : activeTab === 'favorites'
        ? favoriteProjects
        : trashedProjects;
    const kw = keyword.trim().toLowerCase();
    const tf = tagFilter.trim().toLowerCase();

    return base
      .filter((p) => {
        const matchesKeyword =
          !kw ||
          p.name.toLowerCase().includes(kw) ||
          p.description.toLowerCase().includes(kw);
        const matchesTag =
          !tf || p.tags.some((t) => t.toLowerCase().includes(tf));
        return matchesKeyword && matchesTag;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        return b.updatedAt - a.updatedAt;
      });
  }, [activeTab, activeProjects, favoriteProjects, trashedProjects, keyword, tagFilter, sortBy]);

  const handleOpenCreate = () => {
    setNewName('');
    setNewDesc('');
    setNewType('multi-file');
    setNewTemplate('hello-world');
    setNewLayoutId(settings.defaultLayoutId || 'layout-default');
    setNewIcon('FolderCode');
    setNewColor('#D97706');
    setNewTagsText('');
    setCreateError('');
    setShowCreateModal(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setCreateError('Project name is required.');
      return;
    }
    const tags = newTagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onCreateProject({
      name: newName.trim(),
      description: newDesc.trim(),
      type: newType,
      icon: newIcon,
      color: newColor,
      tags,
      template: newTemplate,
      initialLayoutId: newLayoutId,
    });
    setShowCreateModal(false);
  };

  const formatDate = (ts: number) =>
    new Date(ts).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const menuProject = menuState ? projects.find((p) => p.id === menuState.projectId) || null : null;

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--yuzu-bg)', color: 'var(--yuzu-text)' }}
    >
      {/* Top Bar — Ultra-Slim 3-Zone Focus Studio Header */}
      <header
        className="yuzu-wco-header relative z-30 h-14 px-3 sm:px-4 md:px-10 border-b flex items-center justify-between gap-2 sm:gap-6 shrink-0 backdrop-blur-md"
        style={{
          backgroundColor: 'var(--yuzu-glass-header)',
          borderColor: 'var(--yuzu-hairline)',
        }}
      >
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center shrink-0">
          <img
            src="/assets/aistudio/yuzucode-logo__1__20246843.png"
            alt="YuzuCode"
            className="h-7 sm:h-10 w-auto object-contain block dark:hidden"
          />
          <img
            src="/assets/aistudio/yuzucode-logo-dark.png"
            alt="YuzuCode"
            className="h-7 sm:h-10 w-auto object-contain hidden dark:block"
          />
        </div>

        {/* Zone 2: Minimal Ghost Navigation Links (Desktop) */}
        <nav
          className="hidden md:flex items-center gap-1 md:gap-2 text-xs font-medium overflow-x-auto min-w-0"
          aria-label="Home navigation"
        >
          {(
            [
              { id: 'projects', label: 'Projects', count: activeProjects.length },
              { id: 'favorites', label: 'Favorites', count: favoriteProjects.length },
              { id: 'trash', label: 'Trash', count: trashedProjects.length },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="px-2.5 py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 tabular-nums hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: isActive ? 'var(--yuzu-active-tint)' : 'transparent',
                  color: isActive ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                }}
              >
                <span>{tab.label}</span>
                <span
                  className="text-[11px]"
                  style={{ color: isActive ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)' }}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}

          <span
            className="hidden sm:inline-block h-3.5 w-px mx-1.5 shrink-0"
            style={{ backgroundColor: 'var(--yuzu-hairline)' }}
            aria-hidden="true"
          />

          {onOpenMarketplace && (
            <button
              type="button"
              onClick={onOpenMarketplace}
              className="px-2.5 py-1.5 hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 rounded-[var(--yuzu-control-radius)]"
              style={{ color: 'var(--yuzu-text-muted)' }}
            >
              <Store className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
              <span>Marketplace</span>
            </button>
          )}
          {onOpenDeveloperHub && (
            <button
              type="button"
              onClick={onOpenDeveloperHub}
              className="px-2.5 py-1.5 hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 rounded-[var(--yuzu-control-radius)]"
              style={{ color: 'var(--yuzu-text-muted)' }}
            >
              <Wrench className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
              <span>Developer Hub</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenThemeStore}
            className="px-2.5 py-1.5 hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 rounded-[var(--yuzu-control-radius)]"
            style={{ color: 'var(--yuzu-text-muted)' }}
          >
            <Palette className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span>Themes</span>
          </button>
          {onOpenCreators && (
            <button
              type="button"
              onClick={onOpenCreators}
              className="px-2.5 py-1.5 hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 rounded-[var(--yuzu-control-radius)]"
              style={{ color: 'var(--yuzu-text-muted)' }}
            >
              <Users className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
              <span>Creators</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-2.5 py-1.5 hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 rounded-[var(--yuzu-control-radius)]"
            style={{ color: 'var(--yuzu-text-muted)' }}
          >
            <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Settings</span>
          </button>
        </nav>

        {/* Zone 3: Account, Install & Primary Action */}
        <div className="shrink-0 flex items-center gap-1.5 sm:gap-2">
          <AccountMenu
            compact
            cloudSyncState={cloudSyncState}
            lastSyncedAt={lastCloudSyncedAt}
            onSyncNow={onSyncNow}
            onOpenProfile={onOpenProfile}
            onOpenCreators={onOpenCreators}
            onOpenThemeStore={onOpenThemeStore}
            onOpenMarketplace={onOpenMarketplace}
            onOpenDeveloperHub={onOpenDeveloperHub}
            onOpenAiAdmin={onOpenAiAdmin}
            onNotice={onNotice}
          />
          <PWAInstallButton variant="header" />
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 shadow-xs hover:brightness-95 whitespace-nowrap shrink-0 cursor-pointer rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Project</span>
          </button>
        </div>
      </header>

      {/* Mobile Secondary Navigation Strip */}
      <nav
        className="md:hidden px-3 py-1.5 border-b flex items-center gap-1 text-xs font-medium overflow-x-auto shrink-0"
        style={{
          backgroundColor: 'var(--yuzu-header-bg)',
          borderColor: 'var(--yuzu-hairline)',
        }}
        aria-label="Home navigation"
      >
        {(
          [
            { id: 'projects', label: 'Projects', count: activeProjects.length },
            { id: 'favorites', label: 'Favorites', count: favoriteProjects.length },
            { id: 'trash', label: 'Trash', count: trashedProjects.length },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="px-2.5 py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 tabular-nums hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: isActive ? 'var(--yuzu-active-tint)' : 'transparent',
                color: isActive ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
              }}
            >
              <span>{tab.label}</span>
              <span
                className="text-[11px]"
                style={{ color: isActive ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)' }}
              >
                {tab.count}
              </span>
            </button>
          );
        })}

        <span
          className="h-3.5 w-px mx-1 shrink-0"
          style={{ backgroundColor: 'var(--yuzu-hairline)' }}
          aria-hidden="true"
        />

        {onOpenMarketplace && (
          <button
            type="button"
            onClick={onOpenMarketplace}
            className="px-2.5 py-1.5 hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 rounded-[var(--yuzu-control-radius)]"
            style={{ color: 'var(--yuzu-text-muted)' }}
          >
            <Store className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span>Marketplace</span>
          </button>
        )}
        {onOpenDeveloperHub && (
          <button
            type="button"
            onClick={onOpenDeveloperHub}
            className="px-2.5 py-1.5 hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 rounded-[var(--yuzu-control-radius)]"
            style={{ color: 'var(--yuzu-text-muted)' }}
          >
            <Wrench className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span>Developer Hub</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenThemeStore}
          className="px-2.5 py-1.5 hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 rounded-[var(--yuzu-control-radius)]"
          style={{ color: 'var(--yuzu-text-muted)' }}
        >
          <Palette className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
          <span>Themes</span>
        </button>
        {onOpenCreators && (
          <button
            type="button"
            onClick={onOpenCreators}
            className="px-2.5 py-1.5 hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 rounded-[var(--yuzu-control-radius)]"
            style={{ color: 'var(--yuzu-text-muted)' }}
          >
            <Users className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span>Creators</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          className="px-2.5 py-1.5 hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 rounded-[var(--yuzu-control-radius)]"
          style={{ color: 'var(--yuzu-text-muted)' }}
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Settings</span>
        </button>
      </nav>

      {/* Main Content */}
      <main className="flex-1 overflow-auto px-4 md:px-10 py-8 md:py-10">
        <div className="max-w-6xl mx-auto flex flex-col gap-10">
          {/* Focus Studio Borderless Launcher Section */}
          {activeTab !== 'trash' && (
            <section
              className="pb-8 border-b grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
              style={{ borderColor: 'var(--yuzu-hairline)' }}
            >
              {/* Left: Editorial Launcher & Focal Action */}
              <div className="lg:col-span-7 flex flex-col justify-between gap-5">
                <h1
                  className="font-display text-2xl md:text-[32px] font-bold tracking-tight leading-[1.15] max-w-xl"
                  style={{ textWrap: 'balance' }}
                >
                  Workspaces
                </h1>

                <div className="flex flex-wrap items-center gap-2.5">
                  {lastOpenedProject ? (
                    <button
                      type="button"
                      onClick={() => onOpenProject(lastOpenedProject.id)}
                      className="px-4 py-2 text-xs font-semibold flex items-center gap-2 shadow-xs hover:brightness-95 cursor-pointer whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>Continue {lastOpenedProject.name}</span>
                      <span className="font-normal opacity-80 tabular-nums">
                        · {lastOpenedProject.files.length} file(s)
                      </span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={handleOpenCreate}
                    className={`px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)] ${
                      lastOpenedProject ? 'border hover:bg-[var(--yuzu-hover-tint)]' : 'shadow-xs hover:brightness-95'
                    }`}
                    style={
                      lastOpenedProject
                        ? { backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border)', color: 'var(--yuzu-text)' }
                        : { backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }
                    }
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>New Project</span>
                  </button>
                </div>
              </div>

              {/* Right: Clean Borderless Quick Jump List */}
              <div className="lg:col-span-5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <span className="text-[11px] font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Quick Launch
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setQuickJumpTab('recent')}
                      className="px-2 py-1 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap rounded-[var(--yuzu-control-radius)]"
                      style={{
                        backgroundColor: quickJumpTab === 'recent' ? 'var(--yuzu-active-tint)' : 'transparent',
                        color: quickJumpTab === 'recent' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                      }}
                    >
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      <span>Recent</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickJumpTab('layouts')}
                      className="px-2 py-1 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap rounded-[var(--yuzu-control-radius)]"
                      style={{
                        backgroundColor: quickJumpTab === 'layouts' ? 'var(--yuzu-active-tint)' : 'transparent',
                        color: quickJumpTab === 'layouts' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                      }}
                    >
                      <LayoutGrid className="w-3 h-3" aria-hidden="true" />
                      <span>Presets</span>
                    </button>
                  </div>
                </div>

                {quickJumpTab === 'recent' ? (
                  recentProjects.length === 0 ? (
                    <div className="py-5 text-xs text-center" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      No recent projects
                    </div>
                  ) : (
                    <div className="flex flex-col gap-0.5">
                      {recentProjects.map((rp) => {
                        const latestAction = rp.workHistory?.[0];
                        return (
                          <button
                            key={rp.id}
                            type="button"
                            onClick={() => onOpenProject(rp.id)}
                            className="w-full py-2 px-2.5 text-left flex items-center justify-between gap-3 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer group rounded-[var(--yuzu-control-radius)]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: rp.color }}
                                aria-hidden="true"
                              />
                              <span className="truncate text-xs font-medium">{rp.name}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[11px] truncate max-w-[140px] tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                                {latestAction ? latestAction.action : `${rp.files.length} files`}
                              </span>
                              <ArrowRight
                                className="w-3 h-3 opacity-0 group-hover:opacity-80"
                                style={{ color: 'var(--yuzu-accent)' }}
                                aria-hidden="true"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="flex flex-col gap-0.5">
                    {recentLayouts.map((ly) => (
                      <button
                        key={ly.id}
                        type="button"
                        disabled={!lastOpenedProject}
                        onClick={() => {
                          if (lastOpenedProject) onOpenProject(lastOpenedProject.id, ly.id);
                        }}
                        className="w-full py-2 px-2.5 text-left flex items-center justify-between gap-3 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer disabled:opacity-45 group rounded-[var(--yuzu-control-radius)]"
                      >
                        <span className="truncate text-xs font-medium">{ly.name}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                            {ly.slots.length} panels
                          </span>
                          <ArrowRight
                            className="w-3 h-3 opacity-0 group-hover:opacity-80"
                            style={{ color: 'var(--yuzu-accent)' }}
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Directory Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold tracking-tight">
                {activeTab === 'projects'
                  ? 'Project Workspaces'
                  : activeTab === 'favorites'
                  ? 'Favorite Workspaces'
                  : 'Trash Bin'}
              </h2>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--yuzu-text-subtle)' }}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Search projects..."
                  aria-label="Search projects..."
                  className="pl-8 pr-3 py-1.5 text-xs border outline-none w-48 md:w-56 rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: 'var(--yuzu-hairline)',
                    color: 'var(--yuzu-text)',
                  }}
                />
              </div>

              <input
                type="text"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                list="yuzu-tag-suggestions"
                placeholder="Filter tag..."
                aria-label="Filter tag..."
                className="px-2.5 py-1.5 text-xs border outline-none w-28 md:w-32 rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                }}
              />
              <datalist id="yuzu-tag-suggestions">
                {allTags.map((tItem) => (
                  <option key={tItem} value={tItem} />
                ))}
              </datalist>

              <button
                type="button"
                onClick={() => setSortBy((s) => (s === 'updated' ? 'name' : 'updated'))}
                className="px-2.5 py-1.5 text-xs border flex items-center gap-1.5 cursor-pointer whitespace-nowrap hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text-muted)',
                }}
                aria-label={`Sort projects, currently ${sortBy === 'updated' ? 'Last Updated' : 'Name'}`}
              >
                <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{sortBy === 'updated' ? 'Updated' : 'Name'}</span>
              </button>

              <div
                className="flex items-center border p-0.5"
                style={{
                  backgroundColor: 'var(--yuzu-surface-alt)',
                  borderColor: 'var(--yuzu-hairline)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setViewMode('card')}
                  aria-label="Card View"
                  aria-pressed={viewMode === 'card'}
                  className={`p-1 cursor-pointer rounded-[var(--yuzu-control-radius)] ${viewMode === 'card' ? 'shadow-xs' : ''}`}
                  style={{
                    backgroundColor: viewMode === 'card' ? 'var(--yuzu-surface)' : 'transparent',
                    color: viewMode === 'card' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                  }}
                >
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List View"
                  aria-pressed={viewMode === 'list'}
                  className={`p-1 cursor-pointer rounded-[var(--yuzu-control-radius)] ${viewMode === 'list' ? 'shadow-xs' : ''}`}
                  style={{
                    backgroundColor: viewMode === 'list' ? 'var(--yuzu-surface)' : 'transparent',
                    color: viewMode === 'list' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                  }}
                >
                  <List className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              {activeTab === 'trash' && trashedProjects.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmAction({ kind: 'empty-trash', count: trashedProjects.length })}
                  className="px-3 py-1.5 text-xs font-semibold border cursor-pointer whitespace-nowrap rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-red-soft)',
                    borderColor: 'var(--yuzu-red)',
                    color: 'var(--yuzu-red)',
                  }}
                >
                  Empty Trash
                </button>
              )}
            </div>
          </div>

          {/* Empty State */}
          {displayedProjects.length === 0 ? (
            <div
              className="yuzu-card border p-12 flex flex-col items-center justify-center text-center gap-3"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
              }}
            >
              <div
                className="w-11 h-11 flex items-center justify-center border"
                style={{
                  backgroundColor: 'var(--yuzu-surface-alt)',
                  borderColor: 'var(--yuzu-hairline)',
                  borderRadius: 'var(--yuzu-card-radius)',
                  color: 'var(--yuzu-accent)',
                }}
              >
                <FolderOpen className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="font-display font-semibold text-base">
                {activeTab === 'trash'
                  ? 'Trash is Empty'
                  : activeTab === 'favorites'
                  ? 'No Favorite Projects Yet'
                  : activeProjects.length === 0
                  ? 'No Projects Yet'
                  : 'No Matching Projects'}
              </div>
              {activeTab === 'projects' && (
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="mt-1 px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Create First Project</span>
                </button>
              )}
            </div>
          ) : viewMode === 'card' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayedProjects.map((project) => (
                <article
                  key={project.id}
                  onContextMenu={(e) => {
                    if (activeTab === 'trash') return;
                    e.preventDefault();
                    setMenuState({ projectId: project.id, x: e.clientX, y: e.clientY });
                  }}
                  onClick={() => {
                    if (activeTab !== 'trash') onOpenProject(project.id);
                  }}
                  className={`yuzu-card border p-5 flex flex-col justify-between gap-4 group ${
                    activeTab !== 'trash' ? 'yuzu-card-interactive cursor-pointer' : ''
                  }`}
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: 'var(--yuzu-hairline)',
                    boxShadow: 'var(--yuzu-shadow)',
                  }}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 flex items-center justify-center shrink-0 text-white shadow-xs"
                          style={{
                            backgroundColor: project.color,
                            borderRadius: 'var(--yuzu-control-radius)',
                          }}
                        >
                          <IconResolver name={project.icon} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display font-semibold text-sm truncate group-hover:text-[var(--yuzu-accent)] transition-colors">
                            {project.name}
                          </h3>
                          <div className="text-[11px] flex items-center gap-1.5 tabular-nums mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                            <span>{project.type === 'single-file' ? 'Single-file' : 'Multi-file'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.files.length} {project.files.length === 1 ? 'file' : 'files'}</span>
                          </div>
                        </div>
                      </div>

                      {activeTab !== 'trash' && (
                        <div
                          className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100 transition-opacity"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onToggleFavoriteProject(project.id)}
                            aria-label={project.isFavorite ? `Unfavorite ${project.name}` : `Favorite ${project.name}`}
                            className="p-1.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          >
                            <Star
                              className="w-3.5 h-3.5"
                              fill={project.isFavorite ? 'var(--yuzu-yellow)' : 'none'}
                              style={{ color: project.isFavorite ? 'var(--yuzu-yellow)' : 'var(--yuzu-text-subtle)' }}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setMenuState({ projectId: project.id, x: rect.left, y: rect.bottom + 4 });
                            }}
                            aria-label={`Project actions for ${project.name}`}
                            className="p-1.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer rounded-[var(--yuzu-control-radius)]"
                            style={{ color: 'var(--yuzu-text-muted)' }}
                          >
                            <MoreHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    {project.description && (
                      <p
                        className="text-xs line-clamp-2 leading-relaxed"
                        style={{ color: 'var(--yuzu-text-muted)' }}
                      >
                        {project.description}
                      </p>
                    )}
                  </div>

                  {activeTab !== 'trash' ? (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="text-[11px] flex items-center gap-1.5 min-w-0 truncate tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        <span>{formatDate(project.updatedAt)}</span>
                        {project.tags.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{project.tags.join(' · ')}</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => onMoveToTrash(project.id)}
                          aria-label={`Move ${project.name} to Trash`}
                          className="p-1.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity rounded-[var(--yuzu-control-radius)]"
                          style={{ color: 'var(--yuzu-text-muted)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProject(project.id)}
                          className="px-2.5 py-1 text-xs font-medium flex items-center gap-1 cursor-pointer group-hover:bg-[var(--yuzu-accent-soft)] group-hover:text-[var(--yuzu-accent)] transition-colors rounded-[var(--yuzu-control-radius)]"
                          style={{ color: 'var(--yuzu-text-muted)' }}
                        >
                          <span>Open</span>
                          <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="pt-3 border-t flex items-center justify-between gap-2"
                      style={{ borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <button
                        type="button"
                        onClick={() => onRestoreProject(project.id)}
                        className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{
                          backgroundColor: 'var(--yuzu-green-soft)',
                          color: 'var(--yuzu-green)',
                        }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Restore</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ kind: 'delete-one', project })}
                        className="px-3 py-1.5 text-xs font-medium border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{
                          borderColor: 'var(--yuzu-red)',
                          color: 'var(--yuzu-red)',
                        }}
                      >
                        Delete Permanently
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div
              className="yuzu-card border overflow-x-auto"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                boxShadow: 'var(--yuzu-shadow)',
              }}
            >
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      backgroundColor: 'var(--yuzu-header-bg)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: 'var(--yuzu-text-muted)',
                    }}
                  >
                    <th className="py-2.5 px-4 font-medium">Project</th>
                    <th className="py-2.5 px-4 font-medium">Type</th>
                    <th className="py-2.5 px-4 font-medium">Tags</th>
                    <th className="py-2.5 px-4 font-medium">Updated</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedProjects.map((project) => (
                    <tr
                      key={project.id}
                      onClick={() => {
                        if (activeTab !== 'trash') onOpenProject(project.id);
                      }}
                      className={`border-b last:border-b-0 hover:bg-[var(--yuzu-hover-tint)] group ${
                        activeTab !== 'trash' ? 'cursor-pointer' : ''
                      }`}
                      style={{ borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-7 h-7 flex items-center justify-center shrink-0 text-white"
                            style={{
                              backgroundColor: project.color,
                              borderRadius: 'var(--yuzu-control-radius)',
                            }}
                          >
                            <IconResolver name={project.icon} className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <div className="font-semibold flex items-center gap-1.5">
                              <span>{project.name}</span>
                              {project.isFavorite && (
                                <Star className="w-3 h-3" fill="var(--yuzu-yellow)" style={{ color: 'var(--yuzu-yellow)' }} aria-hidden="true" />
                              )}
                            </div>
                            {project.description && (
                              <div className="text-[11px] truncate max-w-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {project.description}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                        {project.type === 'single-file' ? 'Single-file' : 'Multi-file'} · {project.files.length}
                      </td>
                      <td className="py-2.5 px-4" style={{ color: 'var(--yuzu-text-muted)' }}>
                        {project.tags.length > 0 ? project.tags.join(' · ') : '—'}
                      </td>
                      <td className="py-2.5 px-4 tabular-nums whitespace-nowrap" style={{ color: 'var(--yuzu-text-muted)' }}>
                        {formatDate(project.updatedAt)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {activeTab !== 'trash' ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setRenameTarget({ project, name: project.name })}
                              aria-label={`Rename ${project.name}`}
                              className="p-1.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity rounded-[var(--yuzu-control-radius)]"
                              style={{ color: 'var(--yuzu-text-muted)' }}
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicateProject(project.id)}
                              aria-label={`Duplicate ${project.name}`}
                              className="p-1.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity rounded-[var(--yuzu-control-radius)]"
                              style={{ color: 'var(--yuzu-text-muted)' }}
                            >
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onMoveToTrash(project.id)}
                              aria-label={`Move ${project.name} to Trash`}
                              className="p-1.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity rounded-[var(--yuzu-control-radius)]"
                              style={{ color: 'var(--yuzu-text-muted)' }}
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenProject(project.id)}
                              className="px-2.5 py-1 text-xs font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                              style={{
                                backgroundColor: 'var(--yuzu-accent-soft)',
                                color: 'var(--yuzu-accent)',
                              }}
                            >
                              Open
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onRestoreProject(project.id)}
                              className="px-2.5 py-1 text-xs font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                              style={{
                                backgroundColor: 'var(--yuzu-green-soft)',
                                color: 'var(--yuzu-green)',
                              }}
                            >
                              Restore
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ kind: 'delete-one', project })}
                              className="px-2.5 py-1 text-xs font-medium border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                              style={{
                                borderColor: 'var(--yuzu-red)',
                                color: 'var(--yuzu-red)',
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Project Card Context Menu */}
      {menuState && menuProject && (
        <div
          className="yuzu-glass fixed z-50 w-48 border shadow-2xl p-1 text-xs"
          style={{
            left: Math.min(window.innerWidth - 200, menuState.x),
            top: Math.min(window.innerHeight - 240, menuState.y),
            borderColor: 'var(--yuzu-hairline)',
            color: 'var(--yuzu-text)',
            borderRadius: 'var(--yuzu-card-radius)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              onOpenProject(menuProject.id);
              setMenuState(null);
            }}
            className="w-full px-2.5 py-1.5 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer flex items-center gap-2 rounded-[var(--yuzu-control-radius)]"
          >
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open Workspace</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleFavoriteProject(menuProject.id);
              setMenuState(null);
            }}
            className="w-full px-2.5 py-1.5 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer flex items-center gap-2 rounded-[var(--yuzu-control-radius)]"
          >
            <Star className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{menuProject.isFavorite ? 'Remove Favorite' : 'Add to Favorites'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRenameTarget({ project: menuProject, name: menuProject.name });
              setMenuState(null);
            }}
            className="w-full px-2.5 py-1.5 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer flex items-center gap-2 rounded-[var(--yuzu-control-radius)]"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Rename Project</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onDuplicateProject(menuProject.id);
              setMenuState(null);
            }}
            className="w-full px-2.5 py-1.5 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer flex items-center gap-2 rounded-[var(--yuzu-control-radius)]"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Duplicate Project</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onExportProjectJson(menuProject.id);
              setMenuState(null);
            }}
            className="w-full px-2.5 py-1.5 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer flex items-center gap-2 rounded-[var(--yuzu-control-radius)]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Project JSON</span>
          </button>
          <div className="my-1 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }} />
          <button
            type="button"
            onClick={() => {
              onMoveToTrash(menuProject.id);
              setMenuState(null);
            }}
            className="w-full px-2.5 py-1.5 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer flex items-center gap-2 rounded-[var(--yuzu-control-radius)]"
            style={{ color: 'var(--yuzu-red)' }}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Move to Trash</span>
          </button>
        </div>
      )}

      {/* Rename Project Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-proj-title"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!renameTarget.name.trim()) return;
              onRenameProject(renameTarget.project.id, renameTarget.name.trim());
              setRenameTarget(null);
            }}
            className="w-full max-w-sm border p-5 flex flex-col gap-3.5 text-xs yuzu-modal"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
            }}
          >
            <h2 id="rename-proj-title" className="font-display font-semibold text-base tracking-tight">
              Rename Project
            </h2>
            <input
              type="text"
              value={renameTarget.name}
              onChange={(e) => setRenameTarget({ ...renameTarget, name: e.target.value })}
              autoFocus
              aria-label="New project name"
              className="w-full px-3 py-2 border outline-none rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-3.5 py-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Project Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-project-title"
        >
          <div
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto border p-6 flex flex-col gap-4 yuzu-modal"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
            }}
          >
            <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <h2 id="new-project-title" className="font-display font-semibold text-base tracking-tight">
                Create C++ Workspace
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close"
                className="p-1.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ color: 'var(--yuzu-text-muted)' }}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="flex flex-col gap-4 text-xs">
              <div>
                <label htmlFor="proj-name" className="block font-semibold mb-1.5">
                  Project Name
                </label>
                <input
                  id="proj-name"
                  type="text"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setCreateError('');
                  }}
                  placeholder="e.g. AtCoder ABC 350"
                  autoFocus
                  className="w-full px-3 py-2 border outline-none rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-bg)',
                    borderColor: createError ? 'var(--yuzu-red)' : 'var(--yuzu-hairline)',
                  }}
                />
                {createError && (
                  <p className="mt-1 text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
                    {createError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="proj-desc" className="block font-semibold mb-1.5">
                  Description
                </label>
                <textarea
                  id="proj-desc"
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Optional summary of this C++ project..."
                  className="w-full px-3 py-2 border outline-none resize-none rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-bg)',
                    borderColor: 'var(--yuzu-hairline)',
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <span className="block font-semibold mb-1.5">Project Type</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewType('single-file')}
                      className="p-2.5 border text-left cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{
                        borderColor: newType === 'single-file' ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                        backgroundColor: newType === 'single-file' ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-bg)',
                      }}
                    >
                      <div className="font-semibold">Single-file Scratchpad</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewType('multi-file')}
                      className="p-2.5 border text-left cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{
                        borderColor: newType === 'multi-file' ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                        backgroundColor: newType === 'multi-file' ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-bg)',
                      }}
                    >
                      <div className="font-semibold">Multi-file Project</div>
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="proj-template" className="block font-semibold mb-1.5">
                    Starter Template
                  </label>
                  <select
                    id="proj-template"
                    value={newTemplate}
                    onChange={(e) => setNewTemplate(e.target.value as ProjectTemplateKind)}
                    className="w-full px-3 py-2 border outline-none cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <option value="hello-world">Hello World C++ (main.cpp)</option>
                    <option value="competitive">Competitive Programming Template</option>
                    <option value="empty">Blank Project (No Starter Code)</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="proj-layout" className="block font-semibold mb-1.5">
                  Initial Workspace Layout
                </label>
                <select
                  id="proj-layout"
                  value={newLayoutId}
                  onChange={(e) => setNewLayoutId(e.target.value)}
                  className="w-full px-3 py-2 border outline-none cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  {allLayouts.map((ly) => (
                    <option key={ly.id} value={ly.id}>
                      {ly.name} — {ly.description}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <span className="block font-semibold mb-1.5">Icon</span>
                  <div className="flex flex-wrap gap-1.5">
                    {SELECTABLE_ICONS.slice(0, 8).map((iconName) => (
                      <button
                        key={iconName}
                        type="button"
                        onClick={() => setNewIcon(iconName)}
                        aria-label={`Select icon ${iconName}`}
                        className="p-2 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{
                          borderColor: newIcon === iconName ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                          backgroundColor: newIcon === iconName ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-bg)',
                        }}
                      >
                        <IconResolver name={iconName} className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block font-semibold mb-1.5">Accent Color</span>
                  <div className="flex flex-wrap gap-1.5">
                    {YUZU_PROJECT_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => setNewColor(c.value)}
                        aria-label={`Select color ${c.label}`}
                        className="w-7 h-7 border-2 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{
                          backgroundColor: c.value,
                          borderColor: newColor === c.value ? 'var(--yuzu-text)' : 'transparent',
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="proj-tags" className="block font-semibold mb-1.5">
                  Tags (comma-separated)
                </label>
                <input
                  id="proj-tags"
                  type="text"
                  value={newTagsText}
                  onChange={(e) => setNewTagsText(e.target.value)}
                  placeholder="e.g. graphs, contest, cpp20"
                  className="w-full px-3 py-2 border outline-none rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-bg)',
                    borderColor: 'var(--yuzu-hairline)',
                  }}
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: 'var(--yuzu-hairline)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-semibold cursor-pointer shadow-xs rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                >
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete / Empty Trash Confirmation Modal */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-title"
        >
          <div
            className="w-full max-w-sm border p-5 flex flex-col gap-4 yuzu-modal"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
            }}
          >
            <h2 id="confirm-delete-title" className="font-display font-bold text-base">
              {confirmAction.kind === 'empty-trash' ? 'Empty Trash?' : 'Delete Project Permanently?'}
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
              {confirmAction.kind === 'empty-trash'
                ? `This will permanently delete all ${confirmAction.count} project(s) in Trash. This action cannot be undone.`
                : `"${confirmAction.project.name}" and all its files, test cases, and workspace configuration will be permanently deleted.`}
            </p>
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-3.5 py-1.5 border font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction.kind === 'empty-trash') {
                    onEmptyTrash();
                  } else {
                    onDeletePermanently(confirmAction.project.id);
                  }
                  setConfirmAction(null);
                }}
                className="px-3.5 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-red)', color: '#FFFFFF' }}
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
