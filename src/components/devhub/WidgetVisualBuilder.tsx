import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clipboard,
  Code2,
  Copy,
  Eye,
  FilePlus2,
  FolderPlus,
  Layers,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  Undo2,
} from 'lucide-react';
import { ALL_EXTENSION_PERMISSION_IDS, getPermissionDescriptor } from '../../extensions/permissions';
import type { ExtensionHostBridge } from '../../extensions/runtimeHost';
import type { SandboxThemeSnapshot } from '../../extensions/sandboxFrame';
import {
  generateWidgetSourceFromVisual,
  parseVisualCodeSync,
} from '../../extensions/templates';
import type {
  ExtensionDevProject,
  ExtensionFileEntry,
  ExtensionPermissionId,
  InstalledExtensionRecord,
  VisualBuilderDocument,
  VisualComponentGroup,
  VisualComponentType,
  VisualNode,
} from '../../extensions/types';
import { validateExtensionProject } from '../../extensions/validator';
import { ExtensionSandboxWidget } from '../ExtensionSandboxWidget';
import { ExtCodeEditor } from './ExtCodeEditor';
import {
  cloneVisualNodeWithNewIds,
  createDefaultVisualNode,
  findVisualNode,
  flattenVisualHierarchy,
  groupVisualNodeIntoContainer,
  insertVisualNodeIntoTree,
  moveVisualNodeInList,
  removeVisualNodeFromTree,
  updateVisualNodeInTree,
  VISUAL_COMPONENT_LIBRARY,
} from './visualTreeUtils';

interface WidgetVisualBuilderProps {
  project: ExtensionDevProject;
  bridge: ExtensionHostBridge;
  theme: SandboxThemeSnapshot;
  hotReload: boolean;
  onChangeProject: (next: ExtensionDevProject) => void;
  onSaveProject: (next: ExtensionDevProject) => Promise<void>;
  onInstallLocal: (next: ExtensionDevProject) => Promise<void>;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
}

const GROUPS: VisualComponentGroup[] = ['Basic', 'Input', 'Layout', 'Data', 'Interactive', 'Media'];

export function WidgetVisualBuilder({
  project,
  bridge,
  theme,
  hotReload,
  onChangeProject,
  onSaveProject,
  onInstallLocal,
  onNotice,
}: WidgetVisualBuilderProps) {
  const initialVisual: VisualBuilderDocument = useMemo(
    () =>
      project.visualWidget || {
        version: 1,
        mode: 'hybrid',
        rootLayout: 'stack',
        nodes: [],
        codeOnlyBody: '',
        initialState: {},
      },
    [project.visualWidget]
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    initialVisual.nodes[0]?.id || null
  );
  const [clipboardNode, setClipboardNode] = useState<VisualNode | null>(null);
  const [undoStack, setUndoStack] = useState<VisualBuilderDocument[]>([]);
  const [redoStack, setRedoStack] = useState<VisualBuilderDocument[]>([]);
  const [activeFilePath, setActiveFilePath] = useState<string>(project.manifest.entry || 'widget.js');
  const [newFileName, setNewFileName] = useState('');
  const [bottomTab, setBottomTab] = useState<'preview' | 'console' | 'validation'>('preview');
  const [consoleLines, setConsoleLines] = useState<Array<{ level: string; text: string; at: string }>>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [inspectorTab, setInspectorTab] = useState<'component' | 'manifest'>('component');

  const projectRef = useRef(project);
  projectRef.current = project;

  useEffect(() => {
    setUndoStack([]);
    setRedoStack([]);
    setActiveFilePath(project.manifest.entry || 'widget.js');
    setSelectedNodeId(project.visualWidget?.nodes[0]?.id || null);
  }, [project.id]);

  const visualDoc = project.visualWidget || initialVisual;
  const mode = visualDoc.mode;

  const commitVisualDoc = useCallback(
    (nextDoc: VisualBuilderDocument, recordUndo = true) => {
      const cur = projectRef.current;
      const prevDoc = cur.visualWidget || initialVisual;
      if (recordUndo) {
        setUndoStack((u) => [...u.slice(-29), structuredClone(prevDoc)]);
        setRedoStack([]);
      }
      const nextWidgetJs = generateWidgetSourceFromVisual(nextDoc, cur.manifest);
      const nextFiles: Record<string, ExtensionFileEntry> = {
        ...cur.files,
        [cur.manifest.entry || 'widget.js']: {
          path: cur.manifest.entry || 'widget.js',
          content: nextWidgetJs,
          language: 'javascript',
          updatedAt: Date.now(),
        },
        'visual-widget.json': {
          path: 'visual-widget.json',
          content: JSON.stringify(nextDoc, null, 2),
          language: 'json',
          updatedAt: Date.now(),
        },
      };
      onChangeProject({
        ...cur,
        visualWidget: nextDoc,
        files: nextFiles,
        updatedAt: Date.now(),
      });
      if (hotReload) {
        setReloadKey((k) => k + 1);
      }
    },
    [initialVisual, hotReload, onChangeProject]
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, structuredClone(visualDoc)]);
    commitVisualDoc(prev, false);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, structuredClone(visualDoc)]);
    commitVisualDoc(next, false);
  };

  const handleAddComponent = (type: VisualComponentType, parentContainerId?: string | null) => {
    const newNode = createDefaultVisualNode(type);
    const nextNodes = insertVisualNodeIntoTree(visualDoc.nodes, newNode, parentContainerId);
    commitVisualDoc({ ...visualDoc, nodes: nextNodes });
    setSelectedNodeId(newNode.id);
  };

  const selectedNode = useMemo(
    () => (selectedNodeId ? findVisualNode(visualDoc.nodes, selectedNodeId) : null),
    [visualDoc.nodes, selectedNodeId]
  );

  const hierarchyItems = useMemo(() => flattenVisualHierarchy(visualDoc.nodes), [visualDoc.nodes]);

  const validationReport = useMemo(() => validateExtensionProject(project), [project]);

  const previewInstalledRecord: InstalledExtensionRecord = useMemo(
    () => ({
      id: project.manifest.id,
      kind: 'widget',
      manifest: project.manifest,
      files: project.files,
      visualWidget: visualDoc,
      enabled: true,
      source: 'local-dev',
      installedVersion: project.manifest.version,
      installedAt: project.createdAt,
      updatedAt: project.updatedAt,
    }),
    [project, visualDoc]
  );

  const handleCodeChange = (path: string, nextContent: string) => {
    const cur = projectRef.current;
    const nextFiles: Record<string, ExtensionFileEntry> = {
      ...cur.files,
      [path]: {
        ...(cur.files[path] || { path, language: 'javascript', updatedAt: Date.now() }),
        content: nextContent,
        updatedAt: Date.now(),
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
      updatedAt: Date.now(),
    });
    if (hotReload) setReloadKey((k) => k + 1);
  };

  const handleAddProjectFile = () => {
    const clean = newFileName.trim().replace(/^\/+/, '');
    if (!clean || clean.includes('..') || clean.includes('\\')) {
      onNotice('err', 'Invalid relative filename.');
      return;
    }
    if (project.files[clean]) {
      setActiveFilePath(clean);
      setNewFileName('');
      return;
    }
    const lang: ExtensionFileEntry['language'] = clean.endsWith('.json')
      ? 'json'
      : clean.endsWith('.css')
      ? 'css'
      : clean.endsWith('.md')
      ? 'markdown'
      : 'javascript';
    onChangeProject({
      ...project,
      files: {
        ...project.files,
        [clean]: { path: clean, content: '', language: lang, updatedAt: Date.now() },
      },
    });
    setActiveFilePath(clean);
    setNewFileName('');
  };

  const updateSelectedNode = (updater: (n: VisualNode) => VisualNode) => {
    if (!selectedNodeId) return;
    commitVisualDoc({
      ...visualDoc,
      nodes: updateVisualNodeInTree(visualDoc.nodes, selectedNodeId, updater),
    });
  };

  const updateManifestField = (updater: (m: ExtensionDevProject['manifest']) => ExtensionDevProject['manifest']) => {
    const nextManifest = updater(project.manifest);
    onChangeProject({
      ...project,
      manifest: nextManifest,
      files: {
        ...project.files,
        'manifest.json': {
          path: 'manifest.json',
          content: JSON.stringify(nextManifest, null, 2),
          language: 'json',
          updatedAt: Date.now(),
        },
      },
    });
  };

  const selectedIsContainer =
    selectedNode && ['container', 'grid', 'flex', 'stack', 'tabs'].includes(selectedNode.type);

  const fileList = Object.keys(project.files);
  const currentFile = project.files[activeFilePath] || project.files[project.manifest.entry];

  return (
    <div className="h-full w-full flex flex-col overflow-hidden text-xs">
      {/* Studio Toolbar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
          <span className="font-display font-semibold text-sm truncate">{project.manifest.displayName}</span>
          <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
            v{project.manifest.version}
          </span>
        </div>

        {/* Mode Switcher */}
        <div
          className="flex items-center p-0.5 border rounded-[var(--yuzu-control-radius)]"
          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          {(['visual', 'hybrid', 'code'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => commitVisualDoc({ ...visualDoc, mode: m }, false)}
              className="px-2.5 py-1 capitalize font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: mode === m ? 'var(--yuzu-accent)' : 'transparent',
                color: mode === m ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text-muted)',
              }}
            >
              {m === 'visual' ? 'Visual Mode' : m === 'hybrid' ? 'Hybrid Mode' : 'Code Mode'}
            </button>
          ))}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Undo visual edit"
            className="p-1.5 border cursor-pointer disabled:opacity-40 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
          >
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo visual edit"
            className="p-1.5 border cursor-pointer disabled:opacity-40 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
          >
            <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          {selectedNode && (
            <button
              type="button"
              onClick={() => {
                setClipboardNode(cloneVisualNodeWithNewIds(selectedNode));
                onNotice('ok', `Copied ${selectedNode.label}`);
              }}
              title="Copy selected component"
              className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {clipboardNode && (
            <button
              type="button"
              onClick={() => {
                const cloned = cloneVisualNodeWithNewIds(clipboardNode);
                commitVisualDoc({
                  ...visualDoc,
                  nodes: insertVisualNodeIntoTree(
                    visualDoc.nodes,
                    cloned,
                    selectedIsContainer ? selectedNode?.id : null
                  ),
                });
                setSelectedNodeId(cloned.id);
              }}
              title="Paste copied component"
              className="px-2 py-1 border flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
            >
              <Clipboard className="w-3 h-3" aria-hidden="true" />
              <span>Paste</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="px-2.5 py-1 border flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span>Run Preview</span>
          </button>
          <button
            type="button"
            onClick={() => void onSaveProject(project)}
            className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save</span>
          </button>
          <button
            type="button"
            onClick={() => void onInstallLocal(project)}
            className="px-3 py-1 font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Install to IDE</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column Studio Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Component Library & Layer Hierarchy OR File Tree in Code Mode */}
        <aside
          className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r flex flex-col shrink-0 overflow-hidden max-h-56 lg:max-h-none"
          style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          {mode !== 'code' ? (
            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-3">
              <div>
                <div className="font-semibold text-[11px] uppercase tracking-wider mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Component Library (26)
                </div>
                {selectedIsContainer && (
                  <div className="text-[10px] mb-2 px-2 py-1 border" style={{ borderColor: 'var(--yuzu-accent)', backgroundColor: 'var(--yuzu-accent-soft)', color: 'var(--yuzu-accent)' }}>
                    Adding into: {selectedNode.label}
                  </div>
                )}
                <div className="space-y-2.5">
                  {GROUPS.map((grp) => (
                    <div key={grp}>
                      <div className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        {grp}
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {VISUAL_COMPONENT_LIBRARY.filter((c) => c.group === grp).map((item) => (
                          <button
                            key={item.type}
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('application/x-yuzu-visual-comp', item.type);
                            }}
                            onClick={() =>
                              handleAddComponent(item.type, selectedIsContainer ? selectedNode?.id : null)
                            }
                            className="px-2 py-1 border text-left text-[11px] truncate cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                            style={{
                              backgroundColor: 'var(--yuzu-surface)',
                              borderColor: 'var(--yuzu-hairline)',
                              color: 'var(--yuzu-text)',
                            }}
                            title={`Click or drag to add ${item.label}`}
                          >
                            + {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                <div className="font-semibold text-[11px] uppercase tracking-wider mb-1.5 flex items-center gap-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Layer Tree ({hierarchyItems.length})</span>
                </div>
                <div className="space-y-0.5">
                  {hierarchyItems.map(({ node, depth }) => (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelectedNodeId(node.id)}
                      className="w-full px-2 py-1 text-left text-[11px] truncate cursor-pointer rounded-[var(--yuzu-control-radius)] flex items-center justify-between gap-1"
                      style={{
                        paddingLeft: `${8 + depth * 12}px`,
                        backgroundColor: selectedNodeId === node.id ? 'var(--yuzu-active-tint)' : 'transparent',
                        color: selectedNodeId === node.id ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                      }}
                    >
                      <span className="truncate">{node.label}</span>
                      <span className="text-[10px] font-mono opacity-60">{node.type}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
              <div className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
                Extension Files
              </div>
              <div className="space-y-0.5">
                {fileList.map((fp) => (
                  <button
                    key={fp}
                    type="button"
                    onClick={() => setActiveFilePath(fp)}
                    className="w-full px-2 py-1.5 text-left font-mono text-[11px] truncate cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: activeFilePath === fp ? 'var(--yuzu-active-tint)' : 'transparent',
                      color: activeFilePath === fp ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                    }}
                  >
                    {fp}
                  </button>
                ))}
              </div>
              <div className="pt-2 border-t flex items-center gap-1" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                <input
                  type="text"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="helper.js"
                  className="flex-1 min-w-0 px-2 py-1 border text-[11px] font-mono outline-none rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                />
                <button
                  type="button"
                  onClick={handleAddProjectFile}
                  title="Add file"
                  className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
                >
                  <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </aside>

        {/* Center: Visual Canvas and/or Code Editor + Bottom Console/Preview */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
            {/* Visual Canvas */}
            {mode !== 'code' && (
              <div
                className="flex-1 min-w-0 min-h-0 overflow-y-auto p-4 space-y-3"
                style={{ backgroundColor: 'var(--yuzu-bg)' }}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('application/x-yuzu-visual-comp')) {
                    e.preventDefault();
                  }
                }}
                onDrop={(e) => {
                  const type = e.dataTransfer.getData('application/x-yuzu-visual-comp') as VisualComponentType;
                  if (type) {
                    e.preventDefault();
                    handleAddComponent(type, null);
                  }
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Visual Canvas · Root Layout: {visualDoc.rootLayout}
                  </div>
                  <select
                    value={visualDoc.rootLayout}
                    onChange={(e) =>
                      commitVisualDoc({
                        ...visualDoc,
                        rootLayout: e.target.value as VisualBuilderDocument['rootLayout'],
                      })
                    }
                    className="px-2 py-1 border text-[11px] rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <option value="stack">Stack (Vertical)</option>
                    <option value="grid">2-Column Grid</option>
                    <option value="flex">Flex Wrap</option>
                  </select>
                </div>

                {visualDoc.nodes.length === 0 ? (
                  <div
                    className="border border-dashed p-10 text-center space-y-1.5"
                    style={{ borderColor: 'var(--yuzu-border-strong)', backgroundColor: 'var(--yuzu-surface)' }}
                  >
                    <div className="font-semibold">Empty Widget Canvas</div>
                    <div style={{ color: 'var(--yuzu-text-muted)' }}>
                      Click or drag any component from the left library to start designing.
                    </div>
                  </div>
                ) : (
                  <div
                    className={
                      visualDoc.rootLayout === 'grid'
                        ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                        : visualDoc.rootLayout === 'flex'
                        ? 'flex flex-wrap gap-2.5'
                        : 'space-y-2'
                    }
                  >
                    {visualDoc.nodes.map((node) => {
                      const isSel = selectedNodeId === node.id;
                      return (
                        <div
                          key={node.id}
                          onClick={() => setSelectedNodeId(node.id)}
                          className="border p-2.5 cursor-pointer flex flex-col gap-1.5 rounded-[var(--yuzu-control-radius)]"
                          style={{
                            backgroundColor: 'var(--yuzu-surface)',
                            borderColor: isSel ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--yuzu-accent)' }}>
                                {node.type}
                              </span>
                              <span className="font-medium truncate">{node.label}</span>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  commitVisualDoc({
                                    ...visualDoc,
                                    nodes: moveVisualNodeInList(visualDoc.nodes, node.id, -1),
                                  });
                                }}
                                title="Move Up"
                                className="p-1 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  commitVisualDoc({
                                    ...visualDoc,
                                    nodes: moveVisualNodeInList(visualDoc.nodes, node.id, 1),
                                  });
                                }}
                                title="Move Down"
                                className="p-1 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  commitVisualDoc({
                                    ...visualDoc,
                                    nodes: groupVisualNodeIntoContainer(visualDoc.nodes, node.id),
                                  });
                                }}
                                title="Group into Container"
                                className="p-1 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                              >
                                <FolderPlus className="w-3 h-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const dup = cloneVisualNodeWithNewIds(node);
                                  commitVisualDoc({
                                    ...visualDoc,
                                    nodes: insertVisualNodeIntoTree(visualDoc.nodes, dup, null),
                                  });
                                  setSelectedNodeId(dup.id);
                                }}
                                title="Duplicate"
                                className="p-1 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                              >
                                <Copy className="w-3 h-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  commitVisualDoc({
                                    ...visualDoc,
                                    nodes: removeVisualNodeFromTree(visualDoc.nodes, node.id),
                                  });
                                  if (selectedNodeId === node.id) setSelectedNodeId(null);
                                }}
                                title="Delete"
                                className="p-1 hover:bg-[var(--yuzu-red-soft)] cursor-pointer"
                                style={{ color: 'var(--yuzu-red)' }}
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          <div className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                            {node.props.text || node.props.placeholder || (node.children ? `${node.children.length} nested child(ren)` : 'Configured component')}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Code Editor (Code Mode or Hybrid Side-by-Side) */}
            {mode !== 'visual' && currentFile && (
              <div
                className={`${mode === 'hybrid' ? 'w-full md:w-1/2 border-t md:border-t-0 md:border-l' : 'flex-1'} min-w-0 min-h-0 flex flex-col`}
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                <div
                  className="px-2.5 py-1.5 border-b flex items-center justify-between gap-2 shrink-0"
                  style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {fileList.map((fp) => (
                      <button
                        key={fp}
                        type="button"
                        onClick={() => setActiveFilePath(fp)}
                        className="px-2 py-0.5 font-mono text-[11px] cursor-pointer rounded-[var(--yuzu-control-radius)] shrink-0"
                        style={{
                          backgroundColor: activeFilePath === fp ? 'var(--yuzu-active-tint)' : 'transparent',
                          color: activeFilePath === fp ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                        }}
                      >
                        {fp}
                      </button>
                    ))}
                  </div>
                  {mode === 'hybrid' && (
                    <span className="text-[10px] whitespace-nowrap" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      @yuzu-code-only preserved
                    </span>
                  )}
                </div>
                <div className="flex-1 min-h-0">
                  <ExtCodeEditor
                    value={currentFile.content}
                    language={currentFile.language}
                    onChange={(val) => handleCodeChange(currentFile.path, val)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bottom Console / Live Sandbox Preview / Validation Drawer */}
          <div
            className="h-56 border-t flex flex-col shrink-0"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div
              className="px-3 py-1 border-b flex items-center justify-between gap-2 shrink-0"
              style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setBottomTab('preview')}
                  className="px-2 py-0.5 font-medium flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: bottomTab === 'preview' ? 'var(--yuzu-active-tint)' : 'transparent',
                    color: bottomTab === 'preview' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                  }}
                >
                  <Eye className="w-3 h-3" aria-hidden="true" />
                  <span>Live Sandbox Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBottomTab('console')}
                  className="px-2 py-0.5 font-medium flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)] tabular-nums"
                  style={{
                    backgroundColor: bottomTab === 'console' ? 'var(--yuzu-active-tint)' : 'transparent',
                    color: bottomTab === 'console' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                  }}
                >
                  <Terminal className="w-3 h-3" aria-hidden="true" />
                  <span>Console ({consoleLines.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBottomTab('validation')}
                  className="px-2 py-0.5 font-medium flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)] tabular-nums"
                  style={{
                    backgroundColor: bottomTab === 'validation' ? 'var(--yuzu-active-tint)' : 'transparent',
                    color:
                      validationReport.overallStatus === 'error' || validationReport.overallStatus === 'critical'
                        ? 'var(--yuzu-red)'
                        : bottomTab === 'validation'
                        ? 'var(--yuzu-accent)'
                        : 'var(--yuzu-text-muted)',
                  }}
                >
                  {validationReport.canInstall ? (
                    <CheckCircle2 className="w-3 h-3" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" style={{ color: 'var(--yuzu-red)' }} aria-hidden="true" />
                  )}
                  <span>Validation ({validationReport.issues.length})</span>
                </button>
              </div>
              <span className="text-[10px] font-mono" style={{ color: 'var(--yuzu-text-subtle)' }}>
                Hot Reload: {hotReload ? 'ON' : 'OFF'}
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-auto">
              {bottomTab === 'preview' && (
                <ExtensionSandboxWidget
                  extension={previewInstalledRecord}
                  grantedPermissions={project.manifest.permissions}
                  bridge={bridge}
                  theme={theme}
                  reloadKey={reloadKey}
                  onLog={(level, message, detail) =>
                    setConsoleLines((lines) => [
                      {
                        level,
                        text: detail ? `${message} ${detail}` : message,
                        at: new Date().toLocaleTimeString(),
                      },
                      ...lines.slice(0, 49),
                    ])
                  }
                />
              )}
              {bottomTab === 'console' && (
                <div className="p-2.5 font-mono text-[11px] space-y-1">
                  {consoleLines.length === 0 ? (
                    <div style={{ color: 'var(--yuzu-text-subtle)' }}>No sandbox console output yet.</div>
                  ) : (
                    consoleLines.map((line, i) => (
                      <div
                        key={i}
                        style={{
                          color:
                            line.level === 'error'
                              ? 'var(--yuzu-red)'
                              : line.level === 'warn'
                              ? 'var(--yuzu-warning)'
                              : 'var(--yuzu-text)',
                        }}
                      >
                        <span className="opacity-50 mr-2">[{line.at}]</span>
                        <span>{line.text}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
              {bottomTab === 'validation' && (
                <div className="p-2.5 space-y-1.5">
                  {validationReport.issues.map((issue) => (
                    <div
                      key={issue.id}
                      className="px-2.5 py-1.5 border text-[11px] flex items-center justify-between gap-2"
                      style={{
                        borderColor:
                          issue.severity === 'critical' || issue.severity === 'error'
                            ? 'var(--yuzu-red)'
                            : issue.severity === 'warning'
                            ? 'var(--yuzu-warning)'
                            : 'var(--yuzu-green)',
                        backgroundColor: 'var(--yuzu-bg)',
                      }}
                    >
                      <span>{issue.message}</span>
                      <span className="uppercase font-mono text-[10px] font-semibold shrink-0">{issue.severity}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Properties & Style Inspector + Manifest Permissions */}
        <aside
          className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l flex flex-col shrink-0 overflow-hidden max-h-72 lg:max-h-none"
          style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div
            className="px-2.5 py-1.5 border-b flex items-center gap-1 shrink-0"
            style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <button
              type="button"
              onClick={() => setInspectorTab('component')}
              className="px-2 py-1 font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: inspectorTab === 'component' ? 'var(--yuzu-active-tint)' : 'transparent',
                color: inspectorTab === 'component' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
              }}
            >
              Properties
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('manifest')}
              className="px-2 py-1 font-medium flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: inspectorTab === 'manifest' ? 'var(--yuzu-active-tint)' : 'transparent',
                color: inspectorTab === 'manifest' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
              }}
            >
              <Shield className="w-3 h-3" aria-hidden="true" />
              <span>Manifest & Perms</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            {inspectorTab === 'component' ? (
              !selectedNode ? (
                <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Select a component on the canvas or Layer Tree to edit properties, styles, and event actions.
                </div>
              ) : (
                <>
                  <label className="block space-y-1">
                    <span className="font-medium">Label</span>
                    <input
                      type="text"
                      value={selectedNode.label}
                      onChange={(e) => updateSelectedNode((n) => ({ ...n, label: e.target.value }))}
                      className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium">Text / Content</span>
                    <input
                      type="text"
                      value={selectedNode.props.text || ''}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({ ...n, props: { ...n.props, text: e.target.value } }))
                      }
                      className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium">Bound State Key</span>
                    <input
                      type="text"
                      value={selectedNode.props.stateKey || ''}
                      placeholder="e.g. solvedCount"
                      onChange={(e) =>
                        updateSelectedNode((n) => ({ ...n, props: { ...n.props, stateKey: e.target.value } }))
                      }
                      className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>

                  {(selectedNode.type === 'select' ||
                    selectedNode.type === 'dropdown' ||
                    selectedNode.type === 'radio') && (
                    <label className="block space-y-1">
                      <span className="font-medium">Options (comma-separated)</span>
                      <input
                        type="text"
                        value={(selectedNode.props.options || []).join(', ')}
                        onChange={(e) =>
                          updateSelectedNode((n) => ({
                            ...n,
                            props: {
                              ...n.props,
                              options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                            },
                          }))
                        }
                        className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </label>
                  )}

                  {selectedNode.type === 'button' && (
                    <>
                      <label className="block space-y-1">
                        <span className="font-medium">On Click Action</span>
                        <select
                          value={selectedNode.events.onClickAction || 'none'}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              events: {
                                ...n.events,
                                onClickAction: e.target.value as VisualNode['events']['onClickAction'],
                              },
                            }))
                          }
                          className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <option value="none">None</option>
                          <option value="notify">Show IDE Notification</option>
                          <option value="increment-state">Increment State Key</option>
                          <option value="run-code">Run Active C++ Code</option>
                          <option value="insert-snippet">Insert Snippet to Editor</option>
                          <option value="emit-port">Emit Connection Port</option>
                          <option value="open-modal">Open Modal</option>
                          <option value="custom-handler">Call Custom JS Handler</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="font-medium">Action Parameter / Handler</span>
                        <input
                          type="text"
                          value={
                            selectedNode.events.onClickAction === 'custom-handler'
                              ? selectedNode.events.customHandlerName || ''
                              : selectedNode.events.actionParam || ''
                          }
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              events:
                                n.events.onClickAction === 'custom-handler'
                                  ? { ...n.events, customHandlerName: e.target.value }
                                  : { ...n.events, actionParam: e.target.value },
                            }))
                          }
                          className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                    </>
                  )}

                  <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                    <div className="font-semibold text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                      Style Overrides
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <span className="text-[11px]">Font Size</span>
                        <input
                          type="text"
                          placeholder="13px"
                          value={selectedNode.style.fontSize || ''}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              style: { ...n.style, fontSize: e.target.value },
                            }))
                          }
                          className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[11px]">Padding</span>
                        <input
                          type="text"
                          placeholder="8px"
                          value={selectedNode.style.padding || ''}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              style: { ...n.style, padding: e.target.value },
                            }))
                          }
                          className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                    </div>
                  </div>
                </>
              )
            ) : (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="font-medium">Display Name</span>
                  <input
                    type="text"
                    value={project.manifest.displayName}
                    onChange={(e) =>
                      updateManifestField((m) => ({ ...m, displayName: e.target.value }))
                    }
                    className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Description</span>
                  <textarea
                    rows={2}
                    value={project.manifest.description}
                    onChange={(e) =>
                      updateManifestField((m) => ({ ...m, description: e.target.value }))
                    }
                    className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="font-medium">Cols (24-grid)</span>
                    <input
                      type="number"
                      min={2}
                      max={24}
                      value={project.manifest.widget?.defaultColSpan ?? 6}
                      onChange={(e) =>
                        updateManifestField((m) => ({
                          ...m,
                          widget: {
                            ...(m.widget || { defaultColSpan: 6, defaultRowSpan: 6 }),
                            defaultColSpan: Math.max(2, Math.min(24, Number(e.target.value) || 6)),
                          },
                        }))
                      }
                      className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium">Rows</span>
                    <input
                      type="number"
                      min={2}
                      max={24}
                      value={project.manifest.widget?.defaultRowSpan ?? 6}
                      onChange={(e) =>
                        updateManifestField((m) => ({
                          ...m,
                          widget: {
                            ...(m.widget || { defaultColSpan: 6, defaultRowSpan: 6 }),
                            defaultRowSpan: Math.max(2, Math.min(24, Number(e.target.value) || 6)),
                          },
                        }))
                      }
                      className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>
                </div>

                <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="font-semibold text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Declared Permissions
                  </div>
                  {ALL_EXTENSION_PERMISSION_IDS.map((perm) => {
                    const desc = getPermissionDescriptor(perm);
                    const checked = project.manifest.permissions.includes(perm);
                    return (
                      <label key={perm} className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextPerms: ExtensionPermissionId[] = e.target.checked
                              ? [...project.manifest.permissions, perm]
                              : project.manifest.permissions.filter((p) => p !== perm);
                            updateManifestField((m) => ({ ...m, permissions: nextPerms }));
                          }}
                          className="mt-0.5"
                        />
                        <div className="min-w-0">
                          <div className="font-mono text-[10px]">{perm}</div>
                          <div className="text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                            {desc.label}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
