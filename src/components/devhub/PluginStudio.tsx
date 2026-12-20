import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  GitCommitHorizontal,
  HelpCircle,
  Play,
  Plus,
  Rocket,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Workflow,
} from 'lucide-react';
import { ExtensionIcon, normalizeSafeIconUrl, SELECTABLE_ICONS } from '../IconResolver';
import { ALL_EXTENSION_PERMISSION_IDS, getPermissionDescriptor } from '../../extensions/permissions';
import {
  ExtensionHostBridge,
  runPluginWorkflow,
  WorkflowRunResult,
} from '../../extensions/runtimeHost';
import { generatePluginSourceFromWorkflow } from '../../extensions/templates';
import type {
  ExtensionDevProject,
  ExtensionFileEntry,
  ExtensionPermissionId,
  PluginFlowEdge,
  PluginFlowNode,
  PluginFlowNodeKind,
  PluginNodeCategory,
  PluginWorkflowDocument,
} from '../../extensions/types';
import { validateExtensionProject } from '../../extensions/validator';
import { ExtCodeEditor } from './ExtCodeEditor';

interface PluginStudioProps {
  project: ExtensionDevProject;
  bridge: ExtensionHostBridge;
  onChangeProject: (next: ExtensionDevProject) => void;
  onSaveProject: (next: ExtensionDevProject) => Promise<void>;
  onInstallLocal: (next: ExtensionDevProject) => Promise<void>;
  onOpenPublishing?: () => void;
  onOpenVisualGuide?: () => void;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
}

const NODE_CATALOG: Array<{ category: PluginNodeCategory; kind: PluginFlowNodeKind; title: string }> = [
  // Trigger
  { category: 'trigger', kind: 'trigger.button-click', title: 'Button Click' },
  { category: 'trigger', kind: 'trigger.editor-changed', title: 'Editor Changed' },
  { category: 'trigger', kind: 'trigger.file-opened', title: 'File Opened' },
  { category: 'trigger', kind: 'trigger.code-executed', title: 'Code Executed' },
  { category: 'trigger', kind: 'trigger.widget-event', title: 'Widget Event' },
  { category: 'trigger', kind: 'trigger.manual', title: 'Manual Trigger' },
  // IDE API
  { category: 'ide-api', kind: 'api.get-editor-content', title: 'Get Editor Content' },
  { category: 'ide-api', kind: 'api.get-active-file', title: 'Get Active File' },
  { category: 'ide-api', kind: 'api.get-project-info', title: 'Get Project Info' },
  { category: 'ide-api', kind: 'api.execute-code', title: 'Execute Code' },
  { category: 'ide-api', kind: 'api.read-file', title: 'Read File' },
  { category: 'ide-api', kind: 'api.write-file', title: 'Write File' },
  { category: 'ide-api', kind: 'api.show-notification', title: 'Show Notification' },
  // Logic
  { category: 'logic', kind: 'logic.condition', title: 'Condition' },
  { category: 'logic', kind: 'logic.if-else', title: 'If / Else' },
  { category: 'logic', kind: 'logic.switch', title: 'Switch' },
  { category: 'logic', kind: 'logic.loop', title: 'Loop' },
  { category: 'logic', kind: 'logic.delay', title: 'Delay' },
  // Data
  { category: 'data', kind: 'data.string', title: 'String' },
  { category: 'data', kind: 'data.number', title: 'Number' },
  { category: 'data', kind: 'data.boolean', title: 'Boolean' },
  { category: 'data', kind: 'data.object', title: 'Object' },
  { category: 'data', kind: 'data.array', title: 'Array' },
  { category: 'data', kind: 'data.transform', title: 'Transform' },
  // Network
  { category: 'network', kind: 'network.http-request', title: 'HTTP Request' },
  // Output
  { category: 'output', kind: 'output.notification', title: 'Notification' },
  { category: 'output', kind: 'output.result-display', title: 'Result Display' },
  { category: 'output', kind: 'output.widget-update', title: 'Widget Update' },
];

const CATEGORIES: Array<{ id: PluginNodeCategory; label: string }> = [
  { id: 'trigger', label: 'Trigger' },
  { id: 'ide-api', label: 'IDE API' },
  { id: 'logic', label: 'Logic' },
  { id: 'data', label: 'Data' },
  { id: 'network', label: 'Network' },
  { id: 'output', label: 'Output' },
];

export function PluginStudio({
  project,
  bridge,
  onChangeProject,
  onSaveProject,
  onInstallLocal,
  onOpenPublishing,
  onOpenVisualGuide,
  onNotice,
}: PluginStudioProps) {
  const workflow: PluginWorkflowDocument = useMemo(
    () =>
      project.pluginWorkflow || {
        version: 1,
        mode: 'hybrid',
        nodes: [],
        edges: [],
        codeOnlyBody: '',
      },
    [project.pluginWorkflow]
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(workflow.nodes[0]?.id || null);
  const [connectFromNodeId, setConnectFromNodeId] = useState<string | null>(null);
  const [connectFromPort, setConnectFromPort] = useState<string>('next');
  const [activeFilePath, setActiveFilePath] = useState<string>(project.manifest.entry || 'plugin.js');
  const [runHistory, setRunHistory] = useState<Array<{ at: string; result: WorkflowRunResult }>>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'node' | 'permissions'>('node');

  const draggingRef = useRef<{ nodeId: string; offsetX: number; offsetY: number } | null>(null);

  const commitWorkflow = (nextWf: PluginWorkflowDocument) => {
    const nextPluginJs = generatePluginSourceFromWorkflow(nextWf, project.manifest);
    const nextFiles: Record<string, ExtensionFileEntry> = {
      ...project.files,
      [project.manifest.entry || 'plugin.js']: {
        path: project.manifest.entry || 'plugin.js',
        content: nextPluginJs,
        language: 'javascript',
        updatedAt: Date.now(),
      },
      'plugin-workflow.json': {
        path: 'plugin-workflow.json',
        content: JSON.stringify(nextWf, null, 2),
        language: 'json',
        updatedAt: Date.now(),
      },
    };
    onChangeProject({
      ...project,
      pluginWorkflow: nextWf,
      files: nextFiles,
      updatedAt: Date.now(),
    });
  };

  const handleAddNode = (entry: (typeof NODE_CATALOG)[number]) => {
    const id = `n_${Math.random().toString(36).slice(2, 7)}`;
    const count = workflow.nodes.length;
    const node: PluginFlowNode = {
      id,
      category: entry.category,
      kind: entry.kind,
      title: entry.title,
      x: 60 + (count % 4) * 230,
      y: 60 + Math.floor(count / 4) * 140,
      config: {},
    };
    commitWorkflow({ ...workflow, nodes: [...workflow.nodes, node] });
    setSelectedNodeId(id);
  };

  const handleConnectToNode = (targetId: string) => {
    if (!connectFromNodeId || connectFromNodeId === targetId) {
      setConnectFromNodeId(null);
      return;
    }
    const exists = workflow.edges.some(
      (e) =>
        e.sourceNodeId === connectFromNodeId &&
        e.sourcePort === connectFromPort &&
        e.targetNodeId === targetId
    );
    if (!exists) {
      const edge: PluginFlowEdge = {
        id: `e_${Math.random().toString(36).slice(2, 7)}`,
        sourceNodeId: connectFromNodeId,
        sourcePort: connectFromPort,
        targetNodeId: targetId,
        targetPort: 'in',
      };
      commitWorkflow({ ...workflow, edges: [...workflow.edges, edge] });
    }
    setConnectFromNodeId(null);
  };

  const handleRunWorkflow = async () => {
    setIsRunning(true);
    try {
      const res = await runPluginWorkflow(
        project.manifest.id,
        workflow,
        bridge,
        project.manifest.permissions
      );
      setRunHistory((prev) => [{ at: new Date().toLocaleTimeString(), result: res }, ...prev.slice(0, 14)]);
      if (res.ok) {
        onNotice('ok', `Workflow executed (${res.steps.length} step(s), ${res.totalDurationMs}ms).`);
      } else {
        onNotice('err', res.error || 'Workflow stopped with error.');
      }
    } finally {
      setIsRunning(false);
    }
  };

  const selectedNode = workflow.nodes.find((n) => n.id === selectedNodeId) || null;
  const validationReport = useMemo(() => validateExtensionProject(project), [project]);

  const updateSelectedNode = (updater: (n: PluginFlowNode) => PluginFlowNode) => {
    if (!selectedNodeId) return;
    commitWorkflow({
      ...workflow,
      nodes: workflow.nodes.map((n) => (n.id === selectedNodeId ? updater(n) : n)),
    });
  };

  const updateManifest = (updater: (m: ExtensionDevProject['manifest']) => ExtensionDevProject['manifest']) => {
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
      updatedAt: Date.now(),
    });
  };

  const updateManifestPermissions = (perms: ExtensionPermissionId[]) => {
    updateManifest((m) => ({ ...m, permissions: perms }));
  };

  const handleCodeChange = (path: string, content: string) => {
    onChangeProject({
      ...project,
      files: {
        ...project.files,
        [path]: {
          ...(project.files[path] || { path, language: 'javascript', updatedAt: Date.now() }),
          content,
          updatedAt: Date.now(),
        },
      },
    });
  };

  return (
    <div className="h-full w-full flex flex-col overflow-hidden text-xs">
      {/* Toolbar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Workflow className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
          <span className="font-display font-semibold text-sm truncate">{project.manifest.displayName}</span>
          <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
            v{project.manifest.version}
          </span>
        </div>

        <div
          className="flex items-center p-0.5 border rounded-[var(--yuzu-control-radius)]"
          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          {(['visual', 'hybrid', 'code'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => commitWorkflow({ ...workflow, mode: m })}
              className="px-2.5 py-1 capitalize font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: workflow.mode === m ? 'var(--yuzu-accent)' : 'transparent',
                color: workflow.mode === m ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text-muted)',
              }}
            >
              {m === 'visual' ? 'Node Canvas' : m === 'hybrid' ? 'Hybrid' : 'Code'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {onOpenVisualGuide && (
            <button
              type="button"
              onClick={onOpenVisualGuide}
              className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
              style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              title="Open visual plugin guide"
            >
              <HelpCircle className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
              <span>Guide</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleRunWorkflow()}
            disabled={isRunning}
            className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
          >
            <Play className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
            <span>{isRunning ? 'Running...' : 'Run & Debug'}</span>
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
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Install & Activate</span>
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
        </div>
      </div>

      {/* Main 3-Column Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Node Palette */}
        <aside
          className="w-full lg:w-60 border-b lg:border-b-0 lg:border-r overflow-y-auto p-2.5 space-y-2.5 shrink-0 max-h-52 lg:max-h-none"
          style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
            Workflow Nodes
          </div>
          {CATEGORIES.map((cat) => (
            <div key={cat.id} className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--yuzu-text-subtle)' }}>
                {cat.label}
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-1">
                {NODE_CATALOG.filter((n) => n.category === cat.id).map((n) => (
                  <button
                    key={n.kind}
                    type="button"
                    onClick={() => handleAddNode(n)}
                    className="px-2 py-1 border text-left text-[11px] truncate cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    + {n.title}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </aside>

        {/* Center Node Canvas / Code Editor + Bottom Trace */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
            {workflow.mode !== 'code' && (
              <div
                className="flex-1 min-w-0 min-h-0 relative overflow-auto"
                style={{ backgroundColor: 'var(--yuzu-bg)' }}
                onMouseMove={(e) => {
                  if (!draggingRef.current) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(12, Math.round(e.clientX - rect.left + e.currentTarget.scrollLeft - draggingRef.current.offsetX));
                  const y = Math.max(12, Math.round(e.clientY - rect.top + e.currentTarget.scrollTop - draggingRef.current.offsetY));
                  const targetId = draggingRef.current.nodeId;
                  commitWorkflow({
                    ...workflow,
                    nodes: workflow.nodes.map((n) => (n.id === targetId ? { ...n, x, y } : n)),
                  });
                }}
                onMouseUp={() => {
                  draggingRef.current = null;
                }}
              >
                {connectFromNodeId && (
                  <div
                    className="sticky top-2 left-2 z-20 mx-3 px-2.5 py-1 border inline-flex items-center gap-2 text-[11px]"
                    style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent)' }}
                  >
                    <span>Click a target node&apos;s Input (&ldquo;In&rdquo;) button to connect ({connectFromPort}).</span>
                    <button type="button" onClick={() => setConnectFromNodeId(null)} className="underline cursor-pointer">
                      Cancel
                    </button>
                  </div>
                )}

                <div className="relative min-w-[1000px] min-h-[520px]">
                  <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
                    {workflow.edges.map((edge) => {
                      const src = workflow.nodes.find((n) => n.id === edge.sourceNodeId);
                      const dst = workflow.nodes.find((n) => n.id === edge.targetNodeId);
                      if (!src || !dst) return null;
                      const x1 = src.x + 200;
                      const y1 = src.y + 42;
                      const x2 = dst.x;
                      const y2 = dst.y + 42;
                      const mx = (x1 + x2) / 2;
                      const pathD = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
                      return (
                        <g key={edge.id} className="pointer-events-auto cursor-pointer" onClick={() => {
                          commitWorkflow({ ...workflow, edges: workflow.edges.filter((e) => e.id !== edge.id) });
                        }}>
                          <path d={pathD} fill="none" stroke="var(--yuzu-accent)" strokeWidth="2" />
                          <circle cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} r="4" fill="var(--yuzu-accent)" />
                        </g>
                      );
                    })}
                  </svg>

                  {workflow.nodes.map((node) => {
                    const isSel = selectedNodeId === node.id;
                    const isBranch = node.kind === 'logic.if-else' || node.kind === 'logic.condition';
                    return (
                      <div
                        key={node.id}
                        style={{
                          left: node.x,
                          top: node.y,
                          width: 204,
                          backgroundColor: 'var(--yuzu-surface)',
                          borderColor: isSel ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                        }}
                        onClick={() => setSelectedNodeId(node.id)}
                        className="absolute border shadow-sm rounded-[var(--yuzu-control-radius)] select-none"
                      >
                        <div
                          onMouseDown={(e) => {
                            const rect = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
                            draggingRef.current = {
                              nodeId: node.id,
                              offsetX: e.clientX - rect.left,
                              offsetY: e.clientY - rect.top,
                            };
                          }}
                          className="px-2.5 py-1.5 border-b flex items-center justify-between gap-1 cursor-grab"
                          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--yuzu-accent)' }}>
                            {node.category}
                          </span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const copy: PluginFlowNode = {
                                  ...structuredClone(node),
                                  id: `n_${Math.random().toString(36).slice(2, 7)}`,
                                  x: node.x + 28,
                                  y: node.y + 28,
                                };
                                commitWorkflow({ ...workflow, nodes: [...workflow.nodes, copy] });
                                setSelectedNodeId(copy.id);
                              }}
                              title="Duplicate node"
                              className="p-0.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                            >
                              <Copy className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                commitWorkflow({
                                  ...workflow,
                                  nodes: workflow.nodes.filter((n) => n.id !== node.id),
                                  edges: workflow.edges.filter(
                                    (ed) => ed.sourceNodeId !== node.id && ed.targetNodeId !== node.id
                                  ),
                                });
                              }}
                              title="Delete node"
                              className="p-0.5 hover:bg-[var(--yuzu-red-soft)] cursor-pointer"
                              style={{ color: 'var(--yuzu-red)' }}
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="p-2.5 space-y-2">
                          <div className="font-semibold text-[11px] truncate">{node.title}</div>
                          <div className="flex items-center justify-between gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleConnectToNode(node.id);
                              }}
                              className="px-1.5 py-0.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                              style={{ borderColor: 'var(--yuzu-hairline)' }}
                            >
                              In
                            </button>

                            <div className="flex items-center gap-1">
                              {isBranch ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConnectFromNodeId(node.id);
                                      setConnectFromPort('true');
                                    }}
                                    className="px-1.5 py-0.5 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                    style={{ borderColor: 'var(--yuzu-green)', color: 'var(--yuzu-green)' }}
                                  >
                                    True →
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConnectFromNodeId(node.id);
                                      setConnectFromPort('false');
                                    }}
                                    className="px-1.5 py-0.5 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                    style={{ borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }}
                                  >
                                    False →
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConnectFromNodeId(node.id);
                                    setConnectFromPort('next');
                                  }}
                                  className="px-1.5 py-0.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                                  style={{ borderColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent)' }}
                                >
                                  Out →
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {workflow.mode !== 'visual' && (
              <div
                className={`${workflow.mode === 'hybrid' ? 'w-full md:w-5/12 border-t md:border-t-0 md:border-l' : 'flex-1'} min-w-0 min-h-0 flex flex-col`}
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                <div
                  className="px-2.5 py-1.5 border-b flex items-center gap-1 overflow-x-auto shrink-0"
                  style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  {Object.keys(project.files).map((fp) => (
                    <button
                      key={fp}
                      type="button"
                      onClick={() => setActiveFilePath(fp)}
                      className="px-2 py-0.5 font-mono text-[11px] cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{
                        backgroundColor: activeFilePath === fp ? 'var(--yuzu-active-tint)' : 'transparent',
                        color: activeFilePath === fp ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                      }}
                    >
                      {fp}
                    </button>
                  ))}
                </div>
                <div className="flex-1 min-h-0">
                  <ExtCodeEditor
                    value={(project.files[activeFilePath] || project.files[project.manifest.entry])?.content || ''}
                    language={(project.files[activeFilePath] || project.files[project.manifest.entry])?.language || 'javascript'}
                    onChange={(val) => handleCodeChange(activeFilePath, val)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bottom Execution Trace & Validation */}
          <div
            className="h-44 border-t overflow-y-auto p-3 space-y-2 shrink-0"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
                Workflow Execution History & Step Trace
              </div>
              <span className="text-[11px] font-mono tabular-nums" style={{ color: validationReport.canInstall ? 'var(--yuzu-green)' : 'var(--yuzu-red)' }}>
                Validator: {validationReport.overallStatus.toUpperCase()}
              </span>
            </div>

            {runHistory.length === 0 ? (
              <div className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                Click &ldquo;Run &amp; Debug&rdquo; to trace node execution against your live IDE workspace.
              </div>
            ) : (
              runHistory.slice(0, 3).map((entry, idx) => (
                <div
                  key={idx}
                  className="p-2 border space-y-1 rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: entry.result.ok ? 'var(--yuzu-hairline)' : 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-bg)' }}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="font-semibold flex items-center gap-1">
                      <GitCommitHorizontal className="w-3.5 h-3.5" style={{ color: entry.result.ok ? 'var(--yuzu-green)' : 'var(--yuzu-red)' }} aria-hidden="true" />
                      {entry.at} · {entry.result.steps.length} step(s) · {entry.result.totalDurationMs}ms
                    </span>
                    <span style={{ color: entry.result.ok ? 'var(--yuzu-green)' : 'var(--yuzu-red)' }}>
                      {entry.result.ok ? 'OK' : 'ERROR'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[10px] font-mono" style={{ color: 'var(--yuzu-text-muted)' }}>
                    {entry.result.steps.map((s) => (
                      <span key={s.nodeId}>
                        [{s.title}: {s.outputSummary}]
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Node Inspector & Permissions */}
        <aside
          className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l flex flex-col shrink-0 overflow-hidden max-h-64 lg:max-h-none"
          style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div
            className="px-2.5 py-1.5 border-b flex items-center gap-1 shrink-0"
            style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <button
              type="button"
              onClick={() => setInspectorTab('node')}
              className="px-2 py-1 font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: inspectorTab === 'node' ? 'var(--yuzu-active-tint)' : 'transparent',
                color: inspectorTab === 'node' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
              }}
            >
              Node Inspector
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('permissions')}
              className="px-2 py-1 font-medium flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: inspectorTab === 'permissions' ? 'var(--yuzu-active-tint)' : 'transparent',
                color: inspectorTab === 'permissions' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
              }}
            >
              <Shield className="w-3 h-3" aria-hidden="true" />
              <span>Meta &amp; Perms</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            {inspectorTab === 'node' ? (
              !selectedNode ? (
                <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Select a node on the canvas to configure parameters.
                </div>
              ) : (
                <>
                  <label className="block space-y-1">
                    <span className="font-medium">Node Title</span>
                    <input
                      type="text"
                      value={selectedNode.title}
                      onChange={(e) => updateSelectedNode((n) => ({ ...n, title: e.target.value }))}
                      className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>

                  {(selectedNode.kind === 'output.notification' || selectedNode.kind === 'api.show-notification') && (
                    <>
                      <label className="block space-y-1">
                        <span className="font-medium">Notification Kind</span>
                        <select
                          value={String(selectedNode.config.kind || 'ok')}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({ ...n, config: { ...n.config, kind: e.target.value } }))
                          }
                          className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <option value="ok">Success (ok)</option>
                          <option value="warn">Warning</option>
                          <option value="err">Error</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="font-medium">Message (supports {'{{var}}'})</span>
                        <input
                          type="text"
                          value={String(selectedNode.config.message || '')}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({ ...n, config: { ...n.config, message: e.target.value } }))
                          }
                          className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                    </>
                  )}

                  {(selectedNode.kind === 'logic.if-else' || selectedNode.kind === 'logic.condition') && (
                    <>
                      <label className="block space-y-1">
                        <span className="font-medium">Variable Name</span>
                        <input
                          type="text"
                          value={String(selectedNode.config.field || 'code')}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({ ...n, config: { ...n.config, field: e.target.value } }))
                          }
                          className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-medium">Operator</span>
                        <select
                          value={String(selectedNode.config.operator || 'contains')}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({ ...n, config: { ...n.config, operator: e.target.value } }))
                          }
                          className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <option value="contains">Contains</option>
                          <option value="equals">Equals</option>
                          <option value="non-empty">Non-empty</option>
                          <option value="regex">Regex Match</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="font-medium">Match Value</span>
                        <input
                          type="text"
                          value={String(selectedNode.config.value || '')}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({ ...n, config: { ...n.config, value: e.target.value } }))
                          }
                          className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                    </>
                  )}

                  {selectedNode.kind === 'network.http-request' && (
                    <label className="block space-y-1">
                      <span className="font-medium">HTTPS Endpoint URL</span>
                      <input
                        type="url"
                        placeholder="https://api.example.com/data"
                        value={String(selectedNode.config.url || '')}
                        onChange={(e) =>
                          updateSelectedNode((n) => ({ ...n, config: { ...n.config, url: e.target.value } }))
                        }
                        className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </label>
                  )}

                  {(selectedNode.kind === 'api.read-file' || selectedNode.kind === 'api.write-file') && (
                    <label className="block space-y-1">
                      <span className="font-medium">Target File Name</span>
                      <input
                        type="text"
                        placeholder="main.cpp"
                        value={String(selectedNode.config.fileName || '')}
                        onChange={(e) =>
                          updateSelectedNode((n) => ({ ...n, config: { ...n.config, fileName: e.target.value } }))
                        }
                        className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </label>
                  )}
                </>
              )
            ) : (
              <div className="space-y-3">
                <div className="space-y-2 pb-2.5 border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <label className="block space-y-1">
                    <span className="font-medium">Display Name</span>
                    <input
                      type="text"
                      value={project.manifest.displayName}
                      onChange={(e) => updateManifest((m) => ({ ...m, displayName: e.target.value }))}
                      className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium">Description</span>
                    <textarea
                      rows={2}
                      value={project.manifest.description}
                      onChange={(e) => updateManifest((m) => ({ ...m, description: e.target.value }))}
                      className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    <div
                      className="w-8 h-8 border flex items-center justify-center shrink-0 overflow-hidden rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <ExtensionIcon
                        name={project.manifest.icon || 'Workflow'}
                        iconUrl={project.manifest.iconUrl}
                        alt={project.manifest.displayName}
                        className="w-4 h-4"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-[11px]">Icon URL (HTTPS)</div>
                      <div className="text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        Optional custom icon image
                      </div>
                    </div>
                  </div>
                  <input
                    type="url"
                    value={project.manifest.iconUrl || ''}
                    placeholder="https://example.com/plugin-icon.png"
                    onChange={(e) => updateManifest((m) => ({ ...m, iconUrl: e.target.value.trim() || undefined }))}
                    className="w-full px-2 py-1 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: 'var(--yuzu-surface)',
                      borderColor:
                        project.manifest.iconUrl && !normalizeSafeIconUrl(project.manifest.iconUrl)
                          ? 'var(--yuzu-red)'
                          : 'var(--yuzu-hairline)',
                    }}
                  />
                  {project.manifest.iconUrl && !normalizeSafeIconUrl(project.manifest.iconUrl) && (
                    <div className="text-[10px]" style={{ color: 'var(--yuzu-red)' }}>
                      Must start with https:// (max 500 chars, no spaces).
                    </div>
                  )}
                  <label className="block space-y-1">
                    <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                      Fallback Icon
                    </span>
                    <select
                      value={project.manifest.icon || 'Workflow'}
                      onChange={(e) => updateManifest((m) => ({ ...m, icon: e.target.value }))}
                      className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      {SELECTABLE_ICONS.map((iconName) => (
                        <option key={iconName} value={iconName}>
                          {iconName}
                        </option>
                      ))}
                      {!SELECTABLE_ICONS.includes(project.manifest.icon || '') && project.manifest.icon && (
                        <option value={project.manifest.icon}>{project.manifest.icon}</option>
                      )}
                    </select>
                  </label>
                </div>
                {validationReport.detectedPermissions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const merged = Array.from(
                        new Set([...project.manifest.permissions, ...validationReport.detectedPermissions])
                      );
                      updateManifestPermissions(merged);
                      onNotice('ok', 'Synced detected permissions into manifest.json');
                    }}
                    className="w-full px-2.5 py-1.5 border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent)', backgroundColor: 'var(--yuzu-accent-soft)' }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Auto-Sync Detected Permissions</span>
                  </button>
                )}
                {ALL_EXTENSION_PERMISSION_IDS.map((perm) => {
                  const desc = getPermissionDescriptor(perm);
                  const checked = project.manifest.permissions.includes(perm);
                  return (
                    <label key={perm} className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...project.manifest.permissions, perm]
                            : project.manifest.permissions.filter((p) => p !== perm);
                          updateManifestPermissions(next);
                        }}
                        className="mt-0.5"
                      />
                      <div>
                        <div className="font-mono text-[10px]">{perm}</div>
                        <div className="text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                          {desc.label}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
