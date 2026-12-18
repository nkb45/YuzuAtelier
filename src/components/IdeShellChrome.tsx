import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Bot,
  Boxes,
  ChevronDown,
  Command,
  Download,
  FileSearch,
  FolderTree,
  GitBranch,
  Home,
  LayoutGrid,
  Lock,
  MoreHorizontal,
  Palette,
  PanelBottom,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Play,
  Plus,
  Save,
  Settings,
  Square,
  Store,
  Unlock,
  Users,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { getCatalogItem, WIDGET_CATALOG } from '../data/catalog';
import { STANDARD_LAYOUT_PRESETS } from '../data/layouts';
import {
  ActivitySectionId,
  CppStandard,
  GlobalSettings,
  ProjectData,
  SavedLayoutDefinition,
  ThemeDefinition,
  WidgetTypeId,
} from '../types';
import { parseCppDiagnostics } from '../utils/cppDiagnostics';
import { packPanelsTightly } from '../utils/cppUtils';
import { FileExplorerView } from './FileExplorerView';

const AiAssistantWidget = lazy(() =>
  import('./AdvancedWidgets').then((m) => ({ default: m.AiAssistantWidget }))
);
const GitClientWidget = lazy(() =>
  import('./AdvancedWidgets').then((m) => ({ default: m.GitClientWidget }))
);
const GlobalSearchWidget = lazy(() =>
  import('./AdvancedWidgets').then((m) => ({ default: m.GlobalSearchWidget }))
);
import { IconResolver } from './IconResolver';
import { AccountMenu, CloudSyncState } from './AccountMenu';
import { PWAInstallButton } from './PWAInstallButton';
import {
  Button,
  Dropdown,
  IconButton,
  Tooltip,
} from './ui';
import type { IdeActionsContext } from './WidgetsContent';

/* ------------------------------------------------------------------ */
/* 1. IDE Top Header Bar                                              */
/* ------------------------------------------------------------------ */

export interface IdeTopBarProps {
  project: ProjectData;
  allProjects: ProjectData[];
  settings: GlobalSettings;
  isExecuting: boolean;
  executionPhase: 'idle' | 'compiling' | 'running';
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  showConnectionEditor?: boolean;
  bottomPanelOpen?: boolean;
  onGoHome: () => void;
  onSwitchProject: (projectId: string) => void;
  onSaveProject: () => void;
  onRunActive: () => void;
  onCompileOnly: () => void;
  onStopExecution: () => void;
  onApplyLayout: (layout: SavedLayoutDefinition) => void;
  onOpenSaveLayoutPreset?: () => void;
  onToggleEditMode: () => void;
  onOpenWidgetStore: () => void;
  onOpenConnectionEditor: () => void;
  onToggleBottomPanel?: () => void;
  onOpenSettings: () => void;
  onOpenThemeStore: () => void;
  onOpenMarketplace?: () => void;
  onOpenDeveloperHub?: () => void;
  onOpenProfile?: () => void;
  onOpenCreators?: () => void;
  onOpenAiAdmin?: () => void;
  onOpenCommandPalette: () => void;
  onExportProjectJson: () => void;
  onExportBackupJson: () => void;
  onUpdateSettings: (updater: (prev: GlobalSettings) => GlobalSettings) => void;
  onNotice?: (kind: 'ok' | 'err', text: string) => void;
  cloudSyncState?: CloudSyncState;
  lastCloudSyncedAt?: number | null;
  onSyncNow?: () => void;
}

export function IdeTopBar({
  project,
  allProjects,
  settings,
  isExecuting,
  executionPhase,
  saveStatus,
  showConnectionEditor = false,
  bottomPanelOpen = false,
  onGoHome,
  onSwitchProject,
  onSaveProject,
  onRunActive,
  onCompileOnly,
  onStopExecution,
  onApplyLayout,
  onOpenSaveLayoutPreset,
  onToggleEditMode,
  onOpenWidgetStore,
  onOpenConnectionEditor,
  onToggleBottomPanel,
  onOpenSettings,
  onOpenThemeStore,
  onOpenMarketplace,
  onOpenDeveloperHub,
  onOpenProfile,
  onOpenCreators,
  onOpenAiAdmin,
  onOpenCommandPalette,
  onExportProjectJson,
  onExportBackupJson,
  onUpdateSettings,
  onNotice,
  cloudSyncState = 'idle',
  lastCloudSyncedAt = null,
  onSyncNow,
}: IdeTopBarProps) {
  const activeFile = project.files.find((f) => f.id === project.activeFileId) || project.files[0] || null;
  const availableLayouts = useMemo(
    () => [...STANDARD_LAYOUT_PRESETS, ...settings.customLayouts],
    [settings.customLayouts]
  );
  const currentLayout =
    availableLayouts.find((l) => l.id === project.activeLayoutId) ||
    (project.workspace.panels.length === 0
      ? availableLayouts.find((l) => l.id === 'layout-blank') || STANDARD_LAYOUT_PRESETS[0]
      : STANDARD_LAYOUT_PRESETS[0]);

  const activeProjects = useMemo(
    () => allProjects.filter((p) => p.trashedAt === null),
    [allProjects]
  );

  return (
    <header
      className="yuzu-wco-header relative z-30 h-12 px-2 sm:px-3 border-b flex items-center justify-between gap-1.5 sm:gap-3 shrink-0 select-none backdrop-blur-md"
      style={{
        backgroundColor: 'var(--yuzu-glass-header)',
        borderColor: 'var(--yuzu-hairline)',
        color: 'var(--yuzu-text)',
      }}
    >
      {/* Left Zone: Brand, Project Switcher & Active File Breadcrumb */}
      <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
        <div className="inline-flex items-center shrink-0">
          <img
            src="/assets/aistudio/yuzucode-logo__1__20246843.png"
            alt="YuzuCode"
            className="h-5 sm:h-7 w-auto object-contain block dark:hidden"
          />
          <img
            src="/assets/aistudio/yuzucode-logo-dark.png"
            alt="YuzuCode"
            className="h-5 sm:h-7 w-auto object-contain hidden dark:block"
          />
        </div>

        <span className="hidden sm:inline-block mx-0.5 text-xs shrink-0" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true">/</span>

        <Dropdown
          align="left"
          widthClass="w-60"
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="px-1.5 sm:px-2 py-1 flex items-center gap-1 sm:gap-1.5 text-xs font-medium max-w-[92px] sm:max-w-[200px] min-w-0 cursor-pointer hover:bg-[var(--yuzu-hover-tint)]"
              style={{ color: 'var(--yuzu-text)' }}
            >
              <IconResolver name={project.icon} className="w-3.5 h-3.5 shrink-0" style={{ color: project.color }} />
              <span className="truncate">{project.name}</span>
              <ChevronDown className="w-3 h-3 shrink-0 opacity-50" aria-hidden="true" />
            </button>
          )}
          items={activeProjects.map((p) => ({
            id: p.id,
            label: p.name,
            description: `${p.files.length} file(s) · ${p.type}`,
          }))}
          onSelect={(pid) => {
            if (pid !== project.id) onSwitchProject(pid);
          }}
        />

        {activeFile && (
          <span
            className="hidden lg:inline-flex items-center gap-1.5 font-mono text-[11px] truncate max-w-[160px]"
            style={{ color: 'var(--yuzu-text-muted)' }}
          >
            <span style={{ color: 'var(--yuzu-text-subtle)' }}>/</span>
            <span className="truncate">{activeFile.name}</span>
          </span>
        )}

        <span
          className="hidden md:inline-block text-[11px] tabular-nums whitespace-nowrap ml-2"
          style={{
            color:
              saveStatus === 'error'
                ? 'var(--yuzu-red)'
                : saveStatus === 'saving'
                ? 'var(--yuzu-accent)'
                : 'var(--yuzu-text-subtle)',
          }}
        >
          {saveStatus === 'saving'
            ? 'Saving…'
            : saveStatus === 'error'
            ? 'Save Error'
            : saveStatus === 'saved'
            ? 'Saved locally'
            : ''}
        </span>
      </div>

      {/* Center Zone: Seamless Execution Cluster */}
      <div className="flex items-center gap-1 shrink-0">
        <div
          className="inline-flex items-center gap-0.5 p-0.5"
          style={{
            backgroundColor: 'var(--yuzu-hover-tint)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          <Button
            size="xs"
            variant="ghost"
            onClick={onSaveProject}
            title={`Save (${settings.shortcuts['save-project']})`}
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Save</span>
          </Button>

          {isExecuting ? (
            <Button
              size="xs"
              variant="danger"
              onClick={onStopExecution}
              title="Stop"
            >
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>Stop ({executionPhase})</span>
            </Button>
          ) : (
            <>
              <span className="hidden md:inline-flex">
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={onCompileOnly}
                  title={`Build (${settings.shortcuts['compile-active']})`}
                >
                  <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden lg:inline">Build</span>
                </Button>
              </span>
              <Button
                size="xs"
                variant="primary"
                onClick={onRunActive}
                title={`Run (${settings.shortcuts['run-active']})`}
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Run</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Right Zone: Minimal Ghost Studio Controls */}
      <div className="flex items-center gap-0.5 shrink-0">
        <div className="hidden md:flex items-center gap-0.5">
          <Dropdown
            align="right"
            widthClass="w-72"
            trigger={({ toggle }) => (
              <button
                type="button"
                onClick={toggle}
                aria-label="Switch workspace layout"
                title="Quick Switch Workspace Layout & Save Presets"
                className="px-2 py-1 flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)]"
                style={{ color: 'var(--yuzu-text-muted)' }}
              >
                <LayoutGrid className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                <span className="hidden md:inline truncate max-w-[110px]" style={{ color: 'var(--yuzu-text)' }}>{currentLayout.name}</span>
                <ChevronDown className="w-3 h-3 opacity-50" aria-hidden="true" />
              </button>
            )}
            items={[
              ...(onOpenSaveLayoutPreset
                ? [
                    {
                      id: '__action__:save-preset',
                      label: 'Save / Manage Presets...',
                      description: 'Save current workspace & restore custom presets',
                      icon: <BookmarkPlus className="w-3.5 h-3.5" />,
                    },
                  ]
                : []),
              ...availableLayouts.map((l) => ({
                id: l.id,
                label: l.name,
                description: l.isBuiltin ? l.description : `Custom · ${l.slots.length} panels`,
              })),
            ]}
            onSelect={(lid) => {
              if (lid === '__action__:save-preset') {
                onOpenSaveLayoutPreset?.();
                return;
              }
              const found = availableLayouts.find((l) => l.id === lid);
              if (found) onApplyLayout(found);
            }}
          />

          <Button
            size="xs"
            variant="ghost"
            active={settings.workspaceEditMode}
            onClick={onToggleEditMode}
            title={settings.workspaceEditMode ? 'Lock Workspace Layout' : 'Enable Workspace Edit Mode (Drag, Resize & 5-Zone Dock)'}
          >
            {settings.workspaceEditMode ? (
              <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden lg:inline">{settings.workspaceEditMode ? 'Editing' : 'Edit Layout'}</span>
          </Button>

          <Button
            size="xs"
            variant="ghost"
            onClick={onOpenWidgetStore}
            title={`Widgets (${settings.shortcuts['open-widget-store']})`}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Widgets</span>
          </Button>

          <Button
            size="xs"
            variant="ghost"
            active={showConnectionEditor}
            onClick={onOpenConnectionEditor}
            title="Widget Connection Studio"
          >
            <Workflow className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span className="hidden sm:inline">Connections</span>
          </Button>

          {onToggleBottomPanel && (
            <IconButton
              label={bottomPanelOpen ? 'Hide Bottom Panel' : 'Show Bottom Panel'}
              title={`${bottomPanelOpen ? 'Hide Bottom Panel' : 'Show Bottom Panel'} (Ctrl+J)`}
              active={bottomPanelOpen}
              onClick={onToggleBottomPanel}
            >
              <PanelBottom className="w-3.5 h-3.5" aria-hidden="true" />
            </IconButton>
          )}

          <span className="h-4 w-px mx-0.5 shrink-0" style={{ backgroundColor: 'var(--yuzu-border)' }} aria-hidden="true" />
        </div>

        <PWAInstallButton variant="compact" />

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

        <span className="hidden sm:inline-flex">
          <IconButton
            label="Command Palette"
            title={`Command Palette (${settings.shortcuts['command-palette']})`}
            onClick={onOpenCommandPalette}
          >
            <Command className="w-3.5 h-3.5" aria-hidden="true" />
          </IconButton>
        </span>

        <IconButton
          label="Settings"
          title={`Settings (${settings.shortcuts['toggle-settings']})`}
          onClick={onOpenSettings}
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </IconButton>

        <Dropdown
          align="right"
          widthClass="w-56"
          trigger={({ toggle }) => (
            <IconButton label="More workspace actions" onClick={toggle}>
              <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
            </IconButton>
          )}
          items={[
            {
              id: 'build-only',
              label: 'Build (Compile Only)',
              description: settings.shortcuts['compile-active'],
              icon: <Wrench className="w-3.5 h-3.5" />,
            },
            {
              id: 'widget-store',
              label: 'Widget Store',
              description: settings.shortcuts['open-widget-store'],
              icon: <Plus className="w-3.5 h-3.5" />,
            },
            {
              id: 'toggle-edit-mode',
              label: settings.workspaceEditMode ? 'Lock Workspace Layout' : 'Edit Workspace Layout',
              description: 'Drag, resize & dock panels',
              icon: settings.workspaceEditMode ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />,
            },
            {
              id: 'cmd-palette',
              label: 'Command Palette',
              description: settings.shortcuts['command-palette'],
              icon: <Command className="w-3.5 h-3.5" />,
            },
            {
              id: 'connection-editor',
              label: showConnectionEditor ? 'Return to Workspace Grid' : 'Widget Connection Studio',
              description: 'Visual node wiring & workflows',
              icon: <Workflow className="w-3.5 h-3.5" />,
            },
            {
              id: 'theme-store',
              label: 'Themes',
              description: 'Browse, preview & customize themes',
              icon: <Palette className="w-3.5 h-3.5" />,
            },
            ...(onOpenMarketplace
              ? [
                  {
                    id: 'marketplace',
                    label: 'Marketplace',
                    description: 'Widgets, Plugins & Themes store',
                    icon: <Store className="w-3.5 h-3.5" />,
                  },
                ]
              : []),
            ...(onOpenDeveloperHub
              ? [
                  {
                    id: 'developer-hub',
                    label: 'Developer Hub',
                    description: 'Build & publish extensions',
                    icon: <Wrench className="w-3.5 h-3.5" />,
                  },
                ]
              : []),
            ...(onOpenCreators
              ? [
                  {
                    id: 'creators-directory',
                    label: 'Creators Directory',
                    description: 'Public creator profiles & themes',
                    icon: <Users className="w-3.5 h-3.5" />,
                  },
                ]
              : []),
            ...(onToggleBottomPanel
              ? [
                  {
                    id: 'toggle-bottom-panel',
                    label: bottomPanelOpen ? 'Hide Bottom Panel' : 'Show Bottom Panel',
                    description: 'Ctrl+J',
                    icon: <PanelBottom className="w-3.5 h-3.5" />,
                  },
                ]
              : []),
            {
              id: 'toggle-activity',
              label: settings.activityBarVisible ? 'Hide Activity Bar' : 'Show Activity Bar',
            },
            {
              id: 'toggle-status',
              label: settings.statusBarVisible ? 'Hide Status Bar' : 'Show Status Bar',
            },
            {
              id: 'export-project',
              label: 'Export Project JSON',
              icon: <Download className="w-3.5 h-3.5" />,
            },
            {
              id: 'export-backup',
              label: 'Export Full Backup JSON',
              icon: <Download className="w-3.5 h-3.5" />,
            },
            {
              id: 'go-home',
              label: 'Back to Home',
              icon: <Home className="w-3.5 h-3.5" />,
            },
          ]}
          onSelect={(actId) => {
            if (actId === 'build-only') onCompileOnly();
            else if (actId === 'widget-store') onOpenWidgetStore();
            else if (actId === 'toggle-edit-mode') onToggleEditMode();
            else if (actId === 'cmd-palette') onOpenCommandPalette();
            else if (actId === 'connection-editor') onOpenConnectionEditor();
            else if (actId === 'theme-store') onOpenThemeStore();
            else if (actId === 'marketplace') onOpenMarketplace?.();
            else if (actId === 'developer-hub') onOpenDeveloperHub?.();
            else if (actId === 'creators-directory') onOpenCreators?.();
            else if (actId === 'toggle-bottom-panel') onToggleBottomPanel?.();
            else if (actId === 'toggle-activity')
              onUpdateSettings((s) => ({ ...s, activityBarVisible: !s.activityBarVisible }));
            else if (actId === 'toggle-status')
              onUpdateSettings((s) => ({ ...s, statusBarVisible: !s.statusBarVisible }));
            else if (actId === 'export-project') onExportProjectJson();
            else if (actId === 'export-backup') onExportBackupJson();
            else if (actId === 'go-home') onGoHome();
          }}
        />
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Activity Bar & Resizable / Pinnable Side Panel                  */
/* ------------------------------------------------------------------ */

const ACTIVITY_ITEMS: Array<{
  id: ActivitySectionId | 'home' | 'connections' | 'theme-store' | 'marketplace' | 'devhub';
  label: string;
  icon: React.ReactNode;
  isAction?: boolean;
}> = [
  { id: 'home', label: 'Project Hub (Home)', icon: <Home className="w-4 h-4" />, isAction: true },
  { id: 'explorer', label: 'File Explorer', icon: <FolderTree className="w-4 h-4" /> },
  { id: 'search', label: 'Global Search', icon: <FileSearch className="w-4 h-4" /> },
  { id: 'widgets', label: 'Widgets', icon: <Boxes className="w-4 h-4" /> },
  { id: 'connections', label: 'Connection Studio', icon: <Workflow className="w-4 h-4" />, isAction: true },
  { id: 'problems', label: 'Problems & Diagnostics', icon: <AlertTriangle className="w-4 h-4" /> },
  { id: 'marketplace', label: 'Extension Marketplace', icon: <Store className="w-4 h-4" />, isAction: true },
  { id: 'devhub', label: 'Developer Hub', icon: <Wrench className="w-4 h-4" />, isAction: true },
  { id: 'theme-store', label: 'Themes', icon: <Palette className="w-4 h-4" />, isAction: true },
  { id: 'git', label: 'Git Source Control', icon: <GitBranch className="w-4 h-4" /> },
  { id: 'ai', label: 'AI Assistant', icon: <Bot className="w-4 h-4" /> },
  { id: 'settings', label: 'Quick Settings', icon: <Settings className="w-4 h-4" /> },
];

export function ActivityBarAndSidePanel({
  ctx,
  showConnectionEditor = false,
  onGoHome,
  onAddWidget,
  onOpenWidgetStore,
  onOpenFullSettings,
}: {
  ctx: IdeActionsContext;
  showConnectionEditor?: boolean;
  onGoHome?: () => void;
  onAddWidget: (type: WidgetTypeId) => void;
  onOpenWidgetStore: () => void;
  onOpenFullSettings: () => void;
}) {
  const { settings, project } = ctx;
  const [resizingWidth, setResizingWidth] = useState(false);

  // Drag-resize Side Panel width
  useEffect(() => {
    if (!resizingWidth) return;
    const onMove = (e: MouseEvent) => {
      const offset = settings.activityBarVisible ? 48 : 0;
      const nextW = Math.max(220, Math.min(520, e.clientX - offset));
      ctx.updateGlobalSettings((s) => ({ ...s, sidePanelWidth: nextW }));
    };
    const onUp = () => setResizingWidth(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizingWidth, settings.activityBarVisible, ctx]);

  const handleSelectActivity = (
    id: ActivitySectionId | 'home' | 'connections' | 'theme-store' | 'marketplace' | 'devhub'
  ) => {
    if (id === 'home') {
      onGoHome?.();
      return;
    }
    if (id === 'connections') {
      ctx.openConnectionEditor();
      return;
    }
    if (id === 'theme-store') {
      ctx.openThemeStore();
      return;
    }
    if (id === 'marketplace') {
      ctx.openMarketplace?.('discover');
      return;
    }
    if (id === 'devhub') {
      ctx.openDeveloperHub?.('overview');
      return;
    }
    if (settings.sidePanelOpen && settings.activeActivitySection === id) {
      ctx.updateGlobalSettings((s) => ({ ...s, sidePanelOpen: false }));
    } else {
      ctx.updateGlobalSettings((s) => ({
        ...s,
        sidePanelOpen: true,
        activeActivitySection: id,
      }));
    }
  };

  const activeMeta = ACTIVITY_ITEMS.find((a) => a.id === settings.activeActivitySection) || ACTIVITY_ITEMS[1];
  const hasLatestError = Boolean(project.lastExecution && project.lastExecution.errorType !== 'none');

  if (!settings.activityBarVisible && !settings.sidePanelOpen) {
    return null;
  }

  return (
    <div className="flex h-full shrink-0 relative z-20">
      {/* Narrow 48px Activity Rail */}
      {settings.activityBarVisible && (
        <nav
          aria-label="Workspace Activity Bar"
          className="w-12 h-full border-r flex flex-col items-center py-2 gap-1 shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-sidebar-bg)',
            borderColor: 'var(--yuzu-hairline)',
          }}
        >
          <div className="flex flex-col items-center gap-1 w-full px-1.5">
            {ACTIVITY_ITEMS.filter((item) => item.id !== 'theme-store' && item.id !== 'settings').map((item) => {
              const itemLabel = item.label;
              const isActive =
                item.id === 'connections'
                  ? showConnectionEditor
                  : !item.isAction && settings.sidePanelOpen && settings.activeActivitySection === item.id;
              return (
                <Tooltip key={item.id} content={itemLabel} side="right">
                  <button
                    type="button"
                    aria-label={itemLabel}
                    aria-pressed={item.id === 'connections' || !item.isAction ? isActive : undefined}
                    onClick={() => handleSelectActivity(item.id)}
                    className="w-9 h-9 flex items-center justify-center relative cursor-pointer hover:bg-[var(--yuzu-hover-tint)]"
                    style={{
                      color: isActive ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                      backgroundColor: isActive ? 'var(--yuzu-active-tint)' : 'transparent',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    {isActive && (
                      <span
                        className="absolute -left-1.5 top-2 bottom-2 w-[2.5px]"
                        style={{ backgroundColor: 'var(--yuzu-accent)' }}
                        aria-hidden="true"
                      />
                    )}
                    {item.icon}
                    {item.id === 'problems' && hasLatestError && (
                      <span
                        className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: 'var(--yuzu-red)' }}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </Tooltip>
              );
            })}
          </div>

          <div className="mt-auto flex flex-col items-center gap-1 w-full px-1.5 pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            {ACTIVITY_ITEMS.filter((item) => item.id === 'theme-store' || item.id === 'settings').map((item) => {
              const itemLabel = item.label;
              const isActive = !item.isAction && settings.sidePanelOpen && settings.activeActivitySection === item.id;
              return (
                <Tooltip key={item.id} content={itemLabel} side="right">
                  <button
                    type="button"
                    aria-label={itemLabel}
                    aria-pressed={item.isAction ? undefined : isActive}
                    onClick={() => handleSelectActivity(item.id)}
                    className="w-9 h-9 flex items-center justify-center relative cursor-pointer hover:bg-[var(--yuzu-hover-tint)]"
                    style={{
                      color: isActive ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                      backgroundColor: isActive ? 'var(--yuzu-active-tint)' : 'transparent',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    {isActive && (
                      <span
                        className="absolute -left-1.5 top-2 bottom-2 w-[2.5px]"
                        style={{ backgroundColor: 'var(--yuzu-accent)' }}
                        aria-hidden="true"
                      />
                    )}
                    {item.icon}
                  </button>
                </Tooltip>
              );
            })}
          </div>
        </nav>
      )}

      {/* Resizable Side Panel */}
      {settings.sidePanelOpen && (
          <aside
            aria-label={activeMeta.label}
            className={`h-full border-r flex flex-col shrink-0 relative ${
              !settings.sidePanelPinned
                ? 'yuzu-glass absolute left-12 top-0 bottom-0 z-30 shadow-2xl'
                : 'max-md:yuzu-glass max-md:absolute max-md:left-12 max-md:top-0 max-md:bottom-0 max-md:z-30 max-md:shadow-2xl'
            }`}
            style={{
              width: `${Math.max(220, Math.min(520, settings.sidePanelWidth || 280))}px`,
              maxWidth: 'calc(100vw - 48px)',
              backgroundColor: settings.sidePanelPinned ? 'var(--yuzu-surface)' : 'var(--yuzu-glass-bg)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
            }}
          >
          {/* Side Panel Header */}
          <div
            className="h-9 px-3 border-b flex items-center justify-between gap-2 shrink-0"
            style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span style={{ color: 'var(--yuzu-accent)' }}>{activeMeta.icon}</span>
              <h2 className="font-display font-semibold text-xs truncate">{activeMeta.label}</h2>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <IconButton
                size="xs"
                active={settings.sidePanelPinned}
                label={settings.sidePanelPinned ? 'Unpin Side Panel (Overlay Mode)' : 'Pin Side Panel (Dock Mode)'}
                onClick={() =>
                  ctx.updateGlobalSettings((s) => ({ ...s, sidePanelPinned: !s.sidePanelPinned }))
                }
              >
                {settings.sidePanelPinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
              </IconButton>
              <IconButton
                size="xs"
                active={settings.sidePanelAutoHide}
                label={settings.sidePanelAutoHide ? 'Disable Auto-Hide' : 'Enable Auto-Hide on Canvas Click'}
                onClick={() =>
                  ctx.updateGlobalSettings((s) => ({ ...s, sidePanelAutoHide: !s.sidePanelAutoHide }))
                }
              >
                <PanelLeftOpen className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                size="xs"
                label="Close Side Panel"
                onClick={() => ctx.updateGlobalSettings((s) => ({ ...s, sidePanelOpen: false }))}
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </IconButton>
            </div>
          </div>

          {/* Side Panel Body */}
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {settings.activeActivitySection === 'explorer' && (
              <FileExplorerView
                files={project.files}
                activeFileId={project.activeFileId}
                projectType={project.type}
                onSelectFile={(fileId) => ctx.jumpToFileLine(fileId, 1)}
                onOpenInNewEditor={ctx.openInNewEditorWidget}
                onCreateFile={ctx.createNewFile}
                onRenameFile={ctx.renameFile}
                onDeleteFile={ctx.deleteFile}
                onMoveFileOrder={ctx.moveFileOrder}
              />
            )}

            <Suspense
              fallback={
                <div
                  className="h-full w-full flex items-center justify-center text-xs"
                  style={{ color: 'var(--yuzu-text-muted)' }}
                >
                  Loading panel...
                </div>
              }
            >
              {settings.activeActivitySection === 'search' && <GlobalSearchWidget ctx={ctx} />}
              {settings.activeActivitySection === 'git' && <GitClientWidget ctx={ctx} />}
              {settings.activeActivitySection === 'ai' && <AiAssistantWidget ctx={ctx} />}
            </Suspense>

            {settings.activeActivitySection === 'widgets' && (
              <div className="h-full overflow-y-auto p-3 space-y-4 text-xs">
                <Button variant="primary" className="w-full" onClick={onOpenWidgetStore}>
                  <Plus className="w-3.5 h-3.5" />
                  Open Full Widget Store
                </Button>

                <div>
                  <div className="font-medium text-[11px] mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Active Widgets ({Object.keys(project.workspace.widgets).length})
                  </div>
                  <div className="space-y-0.5">
                    {Object.values(project.workspace.widgets).map((w) => (
                      <div
                        key={w.id}
                        className="px-2 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--yuzu-hover-tint)] group"
                        style={{ borderRadius: 'var(--yuzu-control-radius)' }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <IconResolver name={w.appearance.icon} className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yuzu-accent)' }} />
                          <span className="truncate font-medium">{w.appearance.title}</span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <IconButton size="xs" label={`Settings for ${w.appearance.title}`} onClick={() => ctx.openWidgetSettings(w.id)}>
                            <Settings className="w-3 h-3" />
                          </IconButton>
                          <IconButton size="xs" tone="danger" label={`Close ${w.appearance.title}`} onClick={() => ctx.closeWidget(w.id)}>
                            <X className="w-3 h-3" />
                          </IconButton>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="font-medium text-[11px] mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Quick Add Widgets
                  </div>
                  <div className="grid grid-cols-1 gap-0.5">
                    {WIDGET_CATALOG.slice(0, 12).map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => onAddWidget(item.type)}
                        className="px-2 py-1.5 text-left flex items-center justify-between gap-2 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer group"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <IconResolver name={item.icon} className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <Plus className="w-3 h-3 shrink-0 opacity-40 group-hover:opacity-100" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {settings.activeActivitySection === 'problems' && (() => {
              const rec = project.lastExecution;
              const sideDiags = rec
                ? parseCppDiagnostics([rec.compileOutput, rec.stderr].filter(Boolean).join('\n'), {
                    fallbackFileName: rec.fileName,
                    entryFileName: rec.fileName,
                    files: project.files,
                    compilerOptions: rec.compilerOptions || project.compiler.options,
                  })
                : [];
              return (
                <div className="h-full overflow-y-auto p-3 space-y-3 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                      Last Compiler / Runtime Diagnostics
                    </div>
                    {!rec || (rec.errorType === 'none' && sideDiags.length === 0) ? (
                      <div
                        className="p-2.5 border text-[11px]"
                        style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}
                      >
                        No compiler or runtime errors recorded in latest execution.
                      </div>
                    ) : sideDiags.length > 0 ? (
                      <div className="space-y-1.5">
                        {sideDiags.map((d) => {
                          const target =
                            (d.fileId && project.files.find((f) => f.id === d.fileId)) ||
                            project.files.find((f) => f.name.toLowerCase() === d.fileName.toLowerCase()) ||
                            project.files[0];
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => target && ctx.jumpToFileLine(target.id, d.line, d.col)}
                              className="w-full p-2 border text-left space-y-0.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                              style={{
                                borderColor: d.severity === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-border)',
                                backgroundColor: d.severity === 'error' ? 'var(--yuzu-red-soft)' : 'var(--yuzu-bg)',
                              }}
                            >
                              <div className="font-semibold text-[11px] break-words" style={{ color: d.severity === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-text)' }}>
                                {d.message}
                              </div>
                              <div className="font-mono text-[10px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {d.fileName}:{d.line}:{d.col}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div
                        className="p-2.5 border space-y-1"
                        style={{ borderColor: 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-red-soft)' }}
                      >
                        <div className="font-semibold" style={{ color: 'var(--yuzu-red)' }}>
                          {rec.statusDescription}
                        </div>
                        <pre className="font-mono text-[11px] whitespace-pre-wrap break-words">
                          {rec.compileOutput || rec.stderr}
                        </pre>
                      </div>
                    )}
                  </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Project Problems ({project.problems.length})
                  </div>
                  {project.problems.length === 0 ? (
                    <Button size="xs" variant="secondary" onClick={() => onAddWidget('problem-manager')}>
                      <Plus className="w-3 h-3" />
                      Add Problem Manager Widget
                    </Button>
                  ) : (
                    project.problems.map((prob) => (
                      <button
                        key={prob.id}
                        type="button"
                        onClick={() => ctx.jumpToFileLine(prob.codeFileId, 1)}
                        className="w-full p-2 border text-left hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        style={{
                          borderColor:
                            project.activeProblemId === prob.id ? 'var(--yuzu-accent)' : 'var(--yuzu-border)',
                          backgroundColor: 'var(--yuzu-bg)',
                        }}
                      >
                        <div className="font-semibold truncate">{prob.title}</div>
                        <div className="text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                          TL {prob.timeLimitMs}ms · ML {Math.round(prob.memoryLimitKb / 1024)}MB
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
              );
            })()}

            {settings.activeActivitySection === 'settings' && (
              <div className="h-full overflow-y-auto p-3 space-y-3 text-xs">
                <Button variant="primary" className="w-full" onClick={onOpenFullSettings}>
                  <Settings className="w-3.5 h-3.5" />
                  Open Full Settings Drawer
                </Button>

                <div className="border p-2.5 space-y-2" style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}>
                  <div className="font-semibold text-[11px]">Quick Workspace Controls</div>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Workspace Edit Mode</span>
                    <input
                      type="checkbox"
                      checked={settings.workspaceEditMode}
                      onChange={(e) =>
                        ctx.updateGlobalSettings((s) => ({ ...s, workspaceEditMode: e.target.checked }))
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Show Status Bar</span>
                    <input
                      type="checkbox"
                      checked={settings.statusBarVisible}
                      onChange={(e) =>
                        ctx.updateGlobalSettings((s) => ({ ...s, statusBarVisible: e.target.checked }))
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Editor Minimap</span>
                    <input
                      type="checkbox"
                      checked={settings.editorMinimap}
                      onChange={(e) =>
                        ctx.updateGlobalSettings((s) => ({ ...s, editorMinimap: e.target.checked }))
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Word Wrap</span>
                    <input
                      type="checkbox"
                      checked={settings.editorWordWrap}
                      onChange={(e) =>
                        ctx.updateGlobalSettings((s) => ({ ...s, editorWordWrap: e.target.checked }))
                      }
                    />
                  </label>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full"
                  onClick={() =>
                    ctx.updateProject((p) => ({
                      ...p,
                      workspace: {
                        ...p.workspace,
                        gridGap: 0,
                        tightLayoutMigrated: true,
                        panels: packPanelsTightly(
                          p.workspace.panels,
                          (wId) => {
                            const w = p.workspace.widgets[wId];
                            const cat = getCatalogItem(w?.type || 'notepad');
                            return {
                              widgetType: w?.type || 'notepad',
                              defaultColSpan: cat.defaultColSpan,
                              defaultRowSpan: cat.defaultRowSpan,
                            };
                          },
                          p.workspace.gridCols || 24
                        ),
                      },
                    }))
                  }
                >
                  Pack All Panels Tightly
                </Button>
              </div>
            )}
          </div>

          {/* Right Resize Border */}
          <div
            role="separator"
            aria-label="Resize Side Panel"
            onMouseDown={(e) => {
              e.preventDefault();
              setResizingWidth(true);
            }}
            className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-[var(--yuzu-accent)]"
          />
        </aside>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. IDE Bottom Status Bar                                           */
/* ------------------------------------------------------------------ */

function CursorPositionBadge({
  subscribe,
}: {
  subscribe?: (listener: (pos: { line: number; col: number }) => void) => () => void;
}) {
  const [pos, setPos] = React.useState({ line: 1, col: 1 });
  React.useEffect(() => {
    if (!subscribe) return;
    return subscribe(setPos);
  }, [subscribe]);
  return (
    <span className="px-1">
      Ln {pos.line}, Col {pos.col}
    </span>
  );
}

export function IdeStatusBar({
  project,
  settings,
  activeTheme,
  subscribeCursorPosition,
  executionPhase,
  saveStatus,
  cloudSyncState = 'idle',
  onSyncNow,
  bottomPanelOpen = false,
  onToggleBottomPanel,
  onCycleCppStandard,
  onCycleTabSize,
  onToggleLineEnding,
  onOpenThemeStore,
  onOpenWidgetsPanel,
}: {
  project: ProjectData;
  settings: GlobalSettings;
  activeTheme: ThemeDefinition;
  subscribeCursorPosition?: (listener: (pos: { line: number; col: number }) => void) => () => void;
  executionPhase: 'idle' | 'compiling' | 'running';
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  cloudSyncState?: CloudSyncState;
  onSyncNow?: () => void;
  bottomPanelOpen?: boolean;
  onToggleBottomPanel?: () => void;
  onCycleCppStandard: (next: CppStandard) => void;
  onCycleTabSize: (next: number) => void;
  onToggleLineEnding: () => void;
  onOpenThemeStore: () => void;
  onOpenWidgetsPanel: () => void;
}) {
  if (!settings.statusBarVisible) return null;

  const activeFile = project.files.find((f) => f.id === project.activeFileId) || project.files[0] || null;
  const lineEnding = project.lineEnding || 'LF';
  const lastExec = project.lastExecution;

  const nextStd: Record<CppStandard, CppStandard> = {
    cpp17: 'cpp20',
    cpp20: 'cpp23',
    cpp23: 'cpp17',
  };

  return (
    <footer
      aria-label="IDE Status Bar"
      className="h-[26px] px-3 border-t flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums shrink-0 select-none overflow-x-auto"
      style={{
        backgroundColor: 'var(--yuzu-header-bg)',
        borderColor: 'var(--yuzu-hairline)',
        color: 'var(--yuzu-text-muted)',
      }}
    >
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        <span className="font-semibold truncate max-w-[160px]" style={{ color: 'var(--yuzu-text)' }}>
          {activeFile ? activeFile.name : 'No file open'}
        </span>
        <span aria-hidden="true" style={{ color: 'var(--yuzu-border-strong)' }}>·</span>
        <button
          type="button"
          onClick={onOpenWidgetsPanel}
          className="px-1.5 py-0.5 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer"
          title="Widgets"
        >
          {Object.keys(project.workspace.widgets).length} widget(s)
        </button>
        <span aria-hidden="true" style={{ color: 'var(--yuzu-border-strong)' }}>·</span>
        <span>
          {executionPhase !== 'idle'
            ? `${executionPhase}…`
            : lastExec
            ? `${lastExec.errorType === 'none' ? 'OK' : lastExec.errorType} · ${lastExec.executionTimeMs}ms`
            : 'Ready'}
        </span>
        {onToggleBottomPanel && (
          <>
            <span aria-hidden="true" style={{ color: 'var(--yuzu-border-strong)' }}>·</span>
            <button
              type="button"
              onClick={onToggleBottomPanel}
              className="px-1.5 py-0.5 inline-flex items-center gap-1 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer"
              style={{ color: bottomPanelOpen ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)' }}
              title="Toggle Integrated Bottom Panel (Ctrl+J)"
            >
              <PanelBottom className="w-3 h-3" aria-hidden="true" />
              <span>Panel</span>
            </button>
          </>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <CursorPositionBadge subscribe={subscribeCursorPosition} />
        <button
          type="button"
          onClick={() => onCycleTabSize(settings.editorTabSize === 4 ? 2 : 4)}
          className="px-1.5 py-0.5 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer"
          title="Click to toggle tab width (2 / 4)"
        >
          Spaces: {settings.editorTabSize}
        </button>
        <span className="px-1">UTF-8</span>
        <button
          type="button"
          onClick={onToggleLineEnding}
          className="px-1.5 py-0.5 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer"
          title="Click to toggle line ending (LF / CRLF)"
        >
          {lineEnding}
        </button>
        <button
          type="button"
          onClick={() => onCycleCppStandard(nextStd[project.compiler.standard])}
          className="px-1.5 py-0.5 font-semibold hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer"
          style={{ color: 'var(--yuzu-accent)' }}
          title="Click to cycle C++ standard (C++17 / C++20 / C++23)"
        >
          {project.compiler.standard.toUpperCase()}
        </button>
        <button
          type="button"
          onClick={onOpenThemeStore}
          className="px-1.5 py-0.5 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer"
          title="Theme Store"
        >
          {activeTheme.name}
        </button>
        <span
          className="pl-1"
          style={{
            color: saveStatus === 'error' ? 'var(--yuzu-red)' : undefined,
          }}
          title="Local browser IndexedDB persistence"
        >
          {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'error' ? 'Save Error' : 'Saved'}
        </span>
        {cloudSyncState !== 'idle' && (
          <button
            type="button"
            disabled={!onSyncNow || cloudSyncState === 'syncing' || cloudSyncState === 'offline'}
            onClick={() => onSyncNow?.()}
            className="px-1.5 py-0.5 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] disabled:cursor-default cursor-pointer"
            style={{
              color:
                cloudSyncState === 'error'
                  ? 'var(--yuzu-red)'
                  : cloudSyncState === 'offline'
                  ? 'var(--yuzu-warning)'
                  : cloudSyncState === 'syncing'
                  ? 'var(--yuzu-accent)'
                  : 'var(--yuzu-green)',
            }}
            title={
              cloudSyncState === 'error'
                ? 'Cloud sync failed — click to retry'
                : cloudSyncState === 'offline'
                ? 'Offline — changes queued locally for cloud sync'
                : cloudSyncState === 'syncing'
                ? 'Syncing workspace with your account...'
                : 'Workspace synced to your account (click to sync now)'
            }
          >
            {cloudSyncState === 'syncing'
              ? 'Cloud: Syncing…'
              : cloudSyncState === 'offline'
              ? 'Cloud: Offline'
              : cloudSyncState === 'error'
              ? 'Cloud: Retry'
              : 'Cloud: Synced'}
          </button>
        )}
      </div>
    </footer>
  );
}
