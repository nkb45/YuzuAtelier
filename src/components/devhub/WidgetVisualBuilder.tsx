import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Bug,
  CheckCircle2,
  Code2,
  Database,
  Eye,
  HelpCircle,
  MonitorSmartphone,
  Play,
  Plus,
  Redo2,
  Rocket,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  Workflow,
} from 'lucide-react';
import type { ExtensionHostBridge } from '../../extensions/runtimeHost';
import type { SandboxThemeSnapshot } from '../../extensions/sandboxFrame';
import {
  EXTENSION_STARTER_TEMPLATES,
  generateWidgetSourceFromVisual,
  parseVisualCodeSync,
} from '../../extensions/templates';
import type {
  BehaviorEdge,
  BehaviorNode,
  ExtensionDevProject,
  ExtensionFileEntry,
  VisualBuilderDocument,
  VisualNode,
} from '../../extensions/types';
import { validateExtensionProject } from '../../extensions/validator';
import { createBehaviorNode } from '../../extensions/widgetBehaviorEngine';
import { normalizeVisualDocument } from '../../extensions/widgetStudioModel';
import { ConfirmDialog, Modal } from '../ui';
import { removeVisualNodeFromTree, updateVisualNodeInTree } from './visualTreeUtils';
import { BehaviorWorkspace } from './widget-studio/BehaviorWorkspace';
import { CodeWorkspace } from './widget-studio/CodeWorkspace';
import { DataWorkspace } from './widget-studio/DataWorkspace';
import { DesignWorkspace } from './widget-studio/DesignWorkspace';
import { PreviewConsoleLine, PreviewWorkspace } from './widget-studio/PreviewWorkspace';
import { ResponsiveWorkspace } from './widget-studio/ResponsiveWorkspace';

export type WidgetStudioWorkspaceTab =
  | 'design'
  | 'behavior'
  | 'data'
  | 'responsive'
  | 'preview'
  | 'code'
  | 'debugger';

interface WidgetVisualBuilderProps {
  project: ExtensionDevProject;
  allWidgetProjects?: ExtensionDevProject[];
  bridge: ExtensionHostBridge;
  theme: SandboxThemeSnapshot;
  hotReload: boolean;
  onChangeProject: (next: ExtensionDevProject) => void;
  onSaveProject: (next: ExtensionDevProject, options?: { silent?: boolean }) => Promise<void>;
  onInstallLocal: (next: ExtensionDevProject) => Promise<void>;
  onSelectProject?: (projectId: string) => void;
  onCreateFromTemplate?: (templateId: string) => Promise<void>;
  onDeleteProject?: (projectId: string) => Promise<void>;
  onOpenPublishing?: () => void;
  onOpenVisualGuide?: () => void;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
}

const WORKSPACE_TABS: Array<{ id: WidgetStudioWorkspaceTab; label: string; icon: React.ReactNode }> = [
  { id: 'design', label: 'Design', icon: <Boxes className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'behavior', label: 'Behavior', icon: <Workflow className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'data', label: 'Data', icon: <Database className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'responsive', label: 'Responsive', icon: <MonitorSmartphone className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'preview', label: 'Preview', icon: <Eye className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'code', label: 'Code', icon: <Code2 className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'debugger', label: 'Debugger', icon: <Bug className="w-3.5 h-3.5" aria-hidden="true" /> },
];

export function WidgetVisualBuilder({
  project,
  allWidgetProjects,
  bridge,
  theme,
  hotReload,
  onChangeProject,
  onSaveProject,
  onInstallLocal,
  onSelectProject,
  onCreateFromTemplate,
  onDeleteProject,
  onOpenPublishing,
  onOpenVisualGuide,
  onNotice,
}: WidgetVisualBuilderProps) {
  const visualDoc = useMemo(() => normalizeVisualDocument(project.visualWidget), [project.visualWidget]);

  const [activeWorkspace, setActiveWorkspace] = useState<WidgetStudioWorkspaceTab>('design');
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>(
    visualDoc.nodes[0]?.id ? [visualDoc.nodes[0].id] : []
  );
  const [clipboardNode, setClipboardNode] = useState<VisualNode | null>(null);
  const [undoStack, setUndoStack] = useState<VisualBuilderDocument[]>([]);
  const [redoStack, setRedoStack] = useState<VisualBuilderDocument[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [consoleLines, setConsoleLines] = useState<PreviewConsoleLine[]>([]);

  // Studio UI overlays
  const [showNewModal, setShowNewModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showValidationModal, setShowValidationModal] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'dirty' | 'saving' | 'error'>('saved');

  const projectRef = useRef(project);
  projectRef.current = project;
  const lastSavedStampRef = useRef<number>(project.updatedAt);
  const loadedProjectIdRef = useRef<string>(project.id);

  useEffect(() => {
    if (loadedProjectIdRef.current !== project.id) {
      loadedProjectIdRef.current = project.id;
      lastSavedStampRef.current = project.updatedAt;
      setSaveStatus('saved');
      setUndoStack([]);
      setRedoStack([]);
      setSelectedNodeIds(project.visualWidget?.nodes[0]?.id ? [project.visualWidget.nodes[0].id] : []);
      setConsoleLines([]);
    }
  }, [project.id, project.updatedAt, project.visualWidget]);

  // Debounced auto-save when project mutates in memory
  useEffect(() => {
    if (project.updatedAt === lastSavedStampRef.current) return;
    setSaveStatus('dirty');
    const timer = window.setTimeout(() => {
      const latest = projectRef.current;
      if (latest.updatedAt === lastSavedStampRef.current) return;
      setSaveStatus('saving');
      void onSaveProject(latest, { silent: true })
        .then(() => {
          lastSavedStampRef.current = latest.updatedAt;
          setSaveStatus('saved');
        })
        .catch(() => {
          setSaveStatus('error');
        });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [project.updatedAt, onSaveProject]);

  const validationReport = useMemo(() => validateExtensionProject(project), [project]);

  const commitVisualDoc = useCallback(
    (nextDocRaw: VisualBuilderDocument, recordUndo = true, undoSnapshotOverride?: VisualBuilderDocument) => {
      const cur = projectRef.current;
      const prevDoc = normalizeVisualDocument(undoSnapshotOverride ?? cur.visualWidget);
      const nextDoc = normalizeVisualDocument(nextDocRaw);

      if (recordUndo) {
        setUndoStack((u) => [...u.slice(-29), structuredClone(prevDoc)]);
        setRedoStack([]);
      }

      const entryPath = cur.manifest.entry || 'widget.js';
      const prevEntryContent = cur.files[entryPath]?.content || '';
      const nextWidgetJs = generateWidgetSourceFromVisual(nextDoc, cur.manifest, prevEntryContent);
      const now = Date.now();

      const nextFiles: Record<string, ExtensionFileEntry> = {
        ...cur.files,
        [entryPath]: {
          path: entryPath,
          content: nextWidgetJs,
          language: 'javascript',
          updatedAt: now,
        },
        'visual-widget.json': {
          path: 'visual-widget.json',
          content: JSON.stringify(nextDoc, null, 2),
          language: 'json',
          updatedAt: now,
        },
      };

      onChangeProject({
        ...cur,
        visualWidget: nextDoc,
        files: nextFiles,
        updatedAt: now,
      });
      if (hotReload) {
        setReloadKey((k) => k + 1);
      }
    },
    [hotReload, onChangeProject]
  );

  const handleManualSave = useCallback(async () => {
    const latest = projectRef.current;
    setSaveStatus('saving');
    try {
      await onSaveProject(latest);
      lastSavedStampRef.current = latest.updatedAt;
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  }, [onSaveProject]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, structuredClone(visualDoc)]);
    commitVisualDoc(prev, false);
  }, [undoStack, visualDoc, commitVisualDoc]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, structuredClone(visualDoc)]);
    commitVisualDoc(next, false);
  }, [redoStack, visualDoc, commitVisualDoc]);

  // Global keyboard shortcuts inside Widget Studio
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inTextField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          Boolean(target.closest('.cm-editor')));

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleManualSave();
        return;
      }

      if (inTextField) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z') ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y')
      ) {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && activeWorkspace === 'design' && selectedNodeIds.length > 0) {
        e.preventDefault();
        let nextNodes = visualDoc.nodes;
        for (const id of selectedNodeIds) {
          nextNodes = removeVisualNodeFromTree(nextNodes, id);
        }
        commitVisualDoc({ ...visualDoc, nodes: nextNodes });
        setSelectedNodeIds([]);
      } else if (e.key === '?') {
        e.preventDefault();
        setShowHelpModal((v) => !v);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeWorkspace, selectedNodeIds, visualDoc, commitVisualDoc, handleManualSave, handleUndo, handleRedo]);

  const handleUpdateManifest = useCallback(
    (updater: (m: ExtensionDevProject['manifest']) => ExtensionDevProject['manifest']) => {
      const cur = projectRef.current;
      const nextManifest = updater(cur.manifest);
      const now = Date.now();
      onChangeProject({
        ...cur,
        manifest: nextManifest,
        files: {
          ...cur.files,
          'manifest.json': {
            path: 'manifest.json',
            content: JSON.stringify(nextManifest, null, 2),
            language: 'json',
            updatedAt: now,
          },
        },
        updatedAt: now,
      });
    },
    [onChangeProject]
  );

  const handleCodeChange = useCallback(
    (path: string, nextContent: string) => {
      const cur = projectRef.current;
      const now = Date.now();
      const nextFiles: Record<string, ExtensionFileEntry> = {
        ...cur.files,
        [path]: {
          ...(cur.files[path] || { path, language: 'javascript', updatedAt: now }),
          content: nextContent,
          updatedAt: now,
        },
      };

      let nextManifest = cur.manifest;
      let nextVisual = cur.visualWidget;

      if (path === 'manifest.json') {
        try {
          const parsed = JSON.parse(nextContent);
          if (parsed && typeof parsed === 'object' && parsed.id) {
            nextManifest = parsed;
          }
        } catch {
          // Keep current manifest while typing invalid JSON
        }
      } else if (path === (cur.manifest.entry || 'widget.js') && cur.visualWidget) {
        const synced = parseVisualCodeSync(nextContent, cur.visualWidget);
        nextVisual = synced.nextDoc;
      }

      onChangeProject({
        ...cur,
        manifest: nextManifest,
        visualWidget: nextVisual,
        files: nextFiles,
        updatedAt: now,
      });
      if (hotReload) {
        setReloadKey((k) => k + 1);
      }
    },
    [hotReload, onChangeProject]
  );

  const handleAddProjectFile = useCallback(
    (cleanPath: string) => {
      if (!cleanPath || cleanPath.includes('..') || cleanPath.includes('\\')) {
        onNotice('err', 'Invalid relative filename.');
        return;
      }
      const cur = projectRef.current;
      if (cur.files[cleanPath]) return;
      const lang: ExtensionFileEntry['language'] = cleanPath.endsWith('.json')
        ? 'json'
        : cleanPath.endsWith('.css')
        ? 'css'
        : cleanPath.endsWith('.md')
        ? 'markdown'
        : 'javascript';
      const now = Date.now();
      onChangeProject({
        ...cur,
        files: {
          ...cur.files,
          [cleanPath]: { path: cleanPath, content: '', language: lang, updatedAt: now },
        },
        updatedAt: now,
      });
    },
    [onChangeProject, onNotice]
  );

  const handleDeleteProjectFile = useCallback(
    (path: string) => {
      const cur = projectRef.current;
      const nextFiles = { ...cur.files };
      delete nextFiles[path];
      onChangeProject({
        ...cur,
        files: nextFiles,
        updatedAt: Date.now(),
      });
      onNotice('ok', `Removed file ${path}`);
    },
    [onChangeProject, onNotice]
  );

  const handleCreateBehaviorForComponent = useCallback(
    (nodeId: string, triggerKind: 'onClick' | 'onInputChange') => {
      const baseX = 60 + (visualDoc.behavior.nodes.length % 3) * 40;
      const baseY = 60 + visualDoc.behavior.nodes.length * 70;
      const eventNode: BehaviorNode = {
        ...createBehaviorNode(triggerKind === 'onClick' ? 'event.onClick' : 'event.onInputChange', baseX, baseY),
        config: { targetNodeId: nodeId },
      };
      const notifyNode: BehaviorNode = {
        ...createBehaviorNode('action.showNotification', baseX + 280, baseY),
        config: {
          kind: 'ok',
          message: `Triggered ${triggerKind} from ${nodeId}`,
        },
      };
      const edge: BehaviorEdge = {
        id: `bedge_${Math.random().toString(36).slice(2, 8)}`,
        sourceNodeId: eventNode.id,
        sourcePort: 'out',
        targetNodeId: notifyNode.id,
        targetPort: 'in',
      };

      const updatedNodes = updateVisualNodeInTree(visualDoc.nodes, nodeId, (node) => ({
        ...node,
        events: {
          ...node.events,
          behaviorTriggers: {
            ...(node.events.behaviorTriggers || {}),
            [triggerKind]: eventNode.id,
          },
        },
      }));

      commitVisualDoc({
        ...visualDoc,
        nodes: updatedNodes,
        behavior: {
          ...visualDoc.behavior,
          nodes: [...visualDoc.behavior.nodes, eventNode, notifyNode],
          edges: [...visualDoc.behavior.edges, edge],
        },
      });
      setActiveWorkspace('behavior');
      onNotice('ok', `Linked ${triggerKind} behavior flow for component.`);
    },
    [visualDoc, commitVisualDoc, onNotice]
  );

  const handlePreviewLog = useCallback((level: 'info' | 'warn' | 'error', message: string, detail?: string) => {
    setConsoleLines((lines) => [
      {
        level,
        text: detail ? `${message} ${detail}` : message,
        at: new Date().toLocaleTimeString(),
      },
      ...lines.slice(0, 99),
    ]);
  }, []);

  const widgetTemplates = useMemo(
    () => EXTENSION_STARTER_TEMPLATES.filter((t) => t.kind === 'widget'),
    []
  );

  return (
    <div className="h-full w-full flex flex-col overflow-hidden text-xs">
      {/* Studio Global Top Bar */}
      <div
        className="px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
          <span className="font-display font-bold text-xs whitespace-nowrap" style={{ color: 'var(--yuzu-accent)' }}>
            YuzuCode Widget Studio 3.0
          </span>

          {allWidgetProjects && allWidgetProjects.length > 0 && onSelectProject ? (
            <select
              aria-label="Active widget project"
              value={project.id}
              onChange={(e) => onSelectProject(e.target.value)}
              className="px-2 py-1 border font-medium text-xs max-w-[180px] truncate rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
            >
              {allWidgetProjects.map((wp) => (
                <option key={wp.id} value={wp.id}>
                  {wp.manifest.displayName} (v{wp.manifest.version})
                </option>
              ))}
            </select>
          ) : (
            <span className="font-display font-semibold text-sm truncate">{project.manifest.displayName}</span>
          )}

          <input
            type="text"
            aria-label="Widget display name"
            value={project.manifest.displayName}
            onChange={(e) =>
              handleUpdateManifest((m) => ({
                ...m,
                displayName: e.target.value,
              }))
            }
            className="hidden sm:block w-36 px-2 py-0.5 border text-xs rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          />

          <span className="font-mono text-[10px] tabular-nums shrink-0" style={{ color: 'var(--yuzu-text-muted)' }}>
            v{project.manifest.version} ·{' '}
            {saveStatus === 'saving'
              ? 'Saving...'
              : saveStatus === 'dirty'
              ? 'Auto-save pending'
              : saveStatus === 'error'
              ? 'Save error'
              : 'Saved'}
          </span>
        </div>

        {/* Global Studio Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {onCreateFromTemplate && (
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="px-2 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Undo (Ctrl+Z)"
            className="p-1.5 border cursor-pointer disabled:opacity-40 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
          >
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo (Ctrl+Shift+Z)"
            className="p-1.5 border cursor-pointer disabled:opacity-40 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
          >
            <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setShowValidationModal(true)}
            title="Inspect package validation"
            className="px-2 py-1 border flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 tabular-nums rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: validationReport.canInstall ? 'var(--yuzu-hairline)' : 'var(--yuzu-red)',
              color: validationReport.canInstall ? 'var(--yuzu-text)' : 'var(--yuzu-red)',
            }}
          >
            {validationReport.canInstall ? (
              <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-red)' }} aria-hidden="true" />
            )}
            <span>Checks ({validationReport.issues.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            title="Shortcuts & Studio Guide (?)"
            className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
          >
            <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => void handleManualSave()}
            className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={() => void onInstallLocal(project)}
            className="px-2.5 py-1 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Install to IDE</span>
          </button>

          {onOpenPublishing && (
            <button
              type="button"
              onClick={onOpenPublishing}
              className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
              style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
            >
              <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Publish</span>
            </button>
          )}

          {onDeleteProject && (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              title="Delete widget project"
              className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-red-soft)] rounded-[var(--yuzu-control-radius)]"
              style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-red)' }}
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* 7-Workspace Tab Strip */}
      <div
        role="tablist"
        aria-label="Widget Studio Workspaces"
        className="px-3 py-1 border-b flex items-center justify-between gap-2 overflow-x-auto shrink-0"
        style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-1">
          {WORKSPACE_TABS.map((tab) => {
            const active = activeWorkspace === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveWorkspace(tab.id)}
                className="px-2.5 py-1.5 font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: active ? 'var(--yuzu-surface)' : 'transparent',
                  borderColor: active ? 'var(--yuzu-accent)' : 'transparent',
                  color: active ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                }}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden xl:flex items-center gap-2 font-mono text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
          <span>Components: {visualDoc.nodes.length}</span>
          <span>·</span>
          <span>Nodes: {visualDoc.behavior.nodes.length}</span>
          <span>·</span>
          <span>Vars: {visualDoc.variables.length}</span>
          <span>·</span>
          <span>States: {visualDoc.states.length}</span>
          <span>·</span>
          <span>Mode: {visualDoc.mode.toUpperCase()}</span>
        </div>
      </div>

      {/* Active Workspace Viewport */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {activeWorkspace === 'design' && (
          <DesignWorkspace
            project={project}
            visualDoc={visualDoc}
            selectedNodeIds={selectedNodeIds}
            onSelectNodeIds={setSelectedNodeIds}
            clipboardNode={clipboardNode}
            onCopyNode={setClipboardNode}
            bridge={bridge}
            theme={theme}
            reloadKey={reloadKey}
            onCommitVisualDoc={commitVisualDoc}
            onUpdateManifest={handleUpdateManifest}
            onCreateBehaviorForComponent={handleCreateBehaviorForComponent}
            onNotice={onNotice}
          />
        )}

        {(activeWorkspace === 'behavior' || activeWorkspace === 'debugger') && (
          <BehaviorWorkspace
            project={project}
            visualDoc={visualDoc}
            bridge={bridge}
            initialDebuggerOpen={activeWorkspace === 'debugger'}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onCommitVisualDoc={commitVisualDoc}
            onNotice={onNotice}
          />
        )}

        {activeWorkspace === 'data' && (
          <DataWorkspace
            project={project}
            visualDoc={visualDoc}
            bridge={bridge}
            onCommitVisualDoc={commitVisualDoc}
            onUpdateManifest={handleUpdateManifest}
            onNotice={onNotice}
          />
        )}

        {activeWorkspace === 'responsive' && (
          <ResponsiveWorkspace
            project={project}
            visualDoc={visualDoc}
            bridge={bridge}
            theme={theme}
            reloadKey={reloadKey}
            onCommitVisualDoc={commitVisualDoc}
          />
        )}

        {activeWorkspace === 'preview' && (
          <PreviewWorkspace
            project={project}
            visualDoc={visualDoc}
            bridge={bridge}
            theme={theme}
            reloadKey={reloadKey}
            consoleLines={consoleLines}
            onReload={() => setReloadKey((k) => k + 1)}
            onLog={handlePreviewLog}
            onClearLogs={() => setConsoleLines([])}
          />
        )}

        {activeWorkspace === 'code' && (
          <CodeWorkspace
            project={project}
            visualDoc={visualDoc}
            onChangeMode={(mode) => commitVisualDoc({ ...visualDoc, mode }, false)}
            onCodeChange={handleCodeChange}
            onAddFile={handleAddProjectFile}
            onDeleteFile={handleDeleteProjectFile}
          />
        )}
      </div>

      {/* Create Blank / Template Widget Modal */}
      <Modal
        open={showNewModal}
        title="New Widget Project"
        subtitle="Start from a blank canvas or choose a YuzuCode Widget Studio 3.0 starter blueprint."
        onClose={() => setShowNewModal(false)}
      >
        <div className="space-y-2.5 text-xs">
          {widgetTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setShowNewModal(false);
                if (onCreateFromTemplate) void onCreateFromTemplate(tpl.id);
              }}
              className="w-full p-3 border text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer rounded-[var(--yuzu-control-radius)] space-y-1"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <div className="font-display font-semibold text-sm">{tpl.title}</div>
              <div style={{ color: 'var(--yuzu-text-muted)' }}>{tpl.description}</div>
            </button>
          ))}
        </div>
      </Modal>

      {/* Validation Inspector Modal */}
      <Modal
        open={showValidationModal}
        title="Package Validation & Security Checks"
        subtitle={`Extension: ${project.manifest.displayName} (${(validationReport.packageSizeBytes / 1024).toFixed(1)} KB)`}
        onClose={() => setShowValidationModal(false)}
      >
        <div className="space-y-2 text-xs">
          {validationReport.issues.map((issue) => (
            <div
              key={issue.id}
              className="p-2.5 border flex items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: 'var(--yuzu-bg)',
                borderColor:
                  issue.severity === 'critical' || issue.severity === 'error'
                    ? 'var(--yuzu-red)'
                    : issue.severity === 'warning'
                    ? 'var(--yuzu-warning)'
                    : 'var(--yuzu-green)',
              }}
            >
              <div>
                <div className="font-medium">{issue.message}</div>
                {issue.file && (
                  <div className="font-mono text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                    {issue.file} · {issue.code}
                  </div>
                )}
              </div>
              <span className="uppercase font-mono text-[10px] font-bold shrink-0">{issue.severity}</span>
            </div>
          ))}
        </div>
      </Modal>

      {/* Contextual Help & Shortcuts Modal */}
      <Modal
        open={showHelpModal}
        title="YuzuCode Widget Studio 3.0 — Help & Keyboard Shortcuts"
        subtitle="Unified workflow across Design, Behavior, Data, Responsive, Preview, Code, and Debugger."
        onClose={() => setShowHelpModal(false)}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              ['Ctrl / Cmd + S', 'Save project immediately'],
              ['Ctrl / Cmd + Z', 'Undo last visual / behavior / data edit'],
              ['Ctrl / Cmd + Shift + Z / Ctrl + Y', 'Redo undone edit'],
              ['Delete / Backspace (Design)', 'Delete selected component(s)'],
              ['Shift / Ctrl + Click (Design)', 'Multi-select components for Align / Group'],
              ['Double-Click (Canvas)', 'Inline edit text / button label'],
              ['?', 'Toggle this shortcuts & workspace guide'],
            ].map(([keys, desc]) => (
              <div
                key={keys}
                className="p-2 border flex items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <span style={{ color: 'var(--yuzu-text-muted)' }}>{desc}</span>
                <kbd className="px-1.5 py-0.5 border font-mono text-[10px] shrink-0" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  {keys}
                </kbd>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <div className="font-semibold">7 Workspaces Sharing One Widget Project</div>
            <p style={{ color: 'var(--yuzu-text-muted)' }}>
              1. <strong>Design</strong>: 42 UI components, drag-and-drop containers, Layer Tree nesting, resizing, and Inspector.
              <br />
              2. <strong>Behavior</strong>: Visual node programming with typed ports, group frames, annotations, and auto-layout.
              <br />
              3. <strong>Data</strong>: Scoped variables (Local/Widget/Global), reactive state keys, HTTP/JSON data sources, and transformation pipelines.
              <br />
              4. <strong>Responsive</strong>: Non-destructive overrides for Desktop, Tablet, Mobile, and Custom pixel widths.
              <br />
              5. <strong>Preview</strong>: Runs inside the isolated CSP widget iframe with live telemetry and console logs.
              <br />
              6. <strong>Code</strong>: Multi-file CodeMirror 6 workspace preserving <code>@yuzu-code-only</code> blocks and user code below <code>:end</code>.
              <br />
              7. <strong>Debugger</strong>: Breakpoints, step execution, live variable inspection, timing history, and error diagnostics.
            </p>
          </div>

          {onOpenVisualGuide && (
            <div className="pt-2 border-t flex justify-end" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <button
                type="button"
                onClick={() => {
                  setShowHelpModal(false);
                  onOpenVisualGuide();
                }}
                className="px-3 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
              >
                Open visual how-to guide
              </button>
            </div>
          )}
        </div>
      </Modal>

      {/* Delete Project Confirm Dialog */}
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Widget Project?"
        message={`Delete draft "${project.manifest.displayName}" from local storage? Installed IDE copies are unaffected.`}
        confirmLabel="Delete Draft"
        cancelLabel="Cancel"
        danger
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          if (onDeleteProject) void onDeleteProject(project.id);
        }}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
