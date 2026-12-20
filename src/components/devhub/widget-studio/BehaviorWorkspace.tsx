import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bug,
  Circle,
  Compass,
  FolderPlus,
  GitBranch,
  Layers,
  Map as MapIcon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  SkipForward,
  Square,
  StickyNote,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ExtensionHostBridge } from '../../../extensions/runtimeHost';
import type {
  BehaviorAnnotation,
  BehaviorEdge,
  BehaviorGroup,
  BehaviorNode,
  BehaviorNodeCategory,
  BehaviorNodeKind,
  BehaviorPortType,
  ExtensionDevProject,
  VisualBuilderDocument,
} from '../../../extensions/types';
import {
  areBehaviorPortsCompatible,
  autoLayoutBehaviorGraph,
  BEHAVIOR_NODE_CATALOG,
  BehaviorDebugSnapshot,
  BehaviorExecutionSession,
  createBehaviorNode,
  getBehaviorCatalogItem,
} from '../../../extensions/widgetBehaviorEngine';
import { normalizeVisualDocument } from '../../../extensions/widgetStudioModel';
import { flattenVisualHierarchy } from '../visualTreeUtils';

const CATEGORIES: Array<{ id: 'all' | BehaviorNodeCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'event', label: 'Events' },
  { id: 'action', label: 'Actions' },
  { id: 'logic', label: 'Logic' },
  { id: 'data', label: 'Data' },
  { id: 'math', label: 'Math' },
  { id: 'flow', label: 'Flow' },
];

const NODE_WIDTH = 204;

interface BehaviorWorkspaceProps {
  project: ExtensionDevProject;
  visualDoc: VisualBuilderDocument;
  bridge: ExtensionHostBridge;
  initialDebuggerOpen?: boolean;
  onCommitVisualDoc: (nextDoc: VisualBuilderDocument, recordUndo?: boolean) => void;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
}

export function BehaviorWorkspace({
  project,
  visualDoc,
  bridge,
  initialDebuggerOpen = false,
  onCommitVisualDoc,
  onNotice,
}: BehaviorWorkspaceProps) {
  const normDoc = useMemo(() => normalizeVisualDocument(visualDoc), [visualDoc]);
  const graph = normDoc.behavior;
  const flatComponents = useMemo(() => flattenVisualHierarchy(normDoc.nodes), [normDoc.nodes]);

  const [nodeSearch, setNodeSearch] = useState('');
  const [nodeCat, setNodeCat] = useState<'all' | BehaviorNodeCategory>('all');
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>(graph.nodes[0]?.id ? [graph.nodes[0].id] : []);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  // Canvas navigation
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showMinimap, setShowMinimap] = useState(true);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  // Wiring drag state
  const [wiringFrom, setWiringFrom] = useState<{
    nodeId: string;
    portId: string;
    portType: BehaviorPortType;
    x: number;
    y: number;
  } | null>(null);
  const [wireCursor, setWireCursor] = useState<{ x: number; y: number } | null>(null);

  // Debugger state
  const [debuggerOpen, setDebuggerOpen] = useState(initialDebuggerOpen);
  useEffect(() => {
    if (initialDebuggerOpen) setDebuggerOpen(true);
  }, [initialDebuggerOpen]);
  const [debuggerTab, setDebuggerTab] = useState<'variables' | 'history' | 'breakpoints' | 'errors'>('variables');
  const [triggerNodeId, setTriggerNodeId] = useState<string>(
    graph.nodes.find((n) => n.category === 'event')?.id || graph.nodes[0]?.id || ''
  );
  const sessionRef = useRef<BehaviorExecutionSession | null>(null);
  const [debugSnap, setDebugSnap] = useState<BehaviorDebugSnapshot>({
    status: 'idle',
    activeNodeId: null,
    activeEdgeId: null,
    variables: { local: {}, widget: {}, global: {}, state: {} },
    history: [],
    error: null,
    uiOverrides: {},
    openModalId: null,
  });

  const commitGraph = (nextGraph: typeof graph, recordUndo = true) => {
    onCommitVisualDoc({ ...normDoc, behavior: nextGraph }, recordUndo);
  };

  const ensureSession = (fresh = false): BehaviorExecutionSession => {
    const bpSet = new Set(graph.nodes.filter((n) => n.breakpoint).map((n) => n.id));
    if (!sessionRef.current || fresh) {
      sessionRef.current = new BehaviorExecutionSession({
        extensionId: project.id,
        doc: normDoc,
        bridge,
        grantedPermissions: project.manifest.permissions,
        breakpoints: bpSet,
        onSnapshot: (snap) => setDebugSnap(snap),
      });
    } else {
      sessionRef.current.breakpoints = bpSet;
    }
    return sessionRef.current;
  };

  const handleRunDebug = async (stepOnly = false) => {
    const targetTrigger = triggerNodeId || graph.nodes.find((n) => n.category === 'event')?.id || graph.nodes[0]?.id;
    if (!targetTrigger) {
      onNotice('err', 'Add at least one Event node to run the Behavior Debugger.');
      return;
    }
    setTriggerNodeId(targetTrigger);
    setDebuggerOpen(true);
    const session = ensureSession(true);
    const snap = await session.runFromTrigger(targetTrigger, { source: 'debugger' }, stepOnly);
    if (snap.error) {
      setDebuggerTab('errors');
      onNotice('err', `Behavior error at ${snap.error.nodeTitle}: ${snap.error.cause}`);
    }
  };

  const handleStep = async () => {
    setDebuggerOpen(true);
    if (!sessionRef.current || sessionRef.current.status === 'idle' || sessionRef.current.status === 'completed') {
      await handleRunDebug(true);
      return;
    }
    const snap = await sessionRef.current.stepNext();
    if (snap.error) setDebuggerTab('errors');
  };

  const handleContinue = async () => {
    if (!sessionRef.current || sessionRef.current.status === 'idle') {
      await handleRunDebug(false);
      return;
    }
    const snap = await sessionRef.current.continue();
    if (snap.error) setDebuggerTab('errors');
  };

  const filteredCatalog = useMemo(() => {
    const q = nodeSearch.trim().toLowerCase();
    return BEHAVIOR_NODE_CATALOG.filter((n) => {
      if (nodeCat !== 'all' && n.category !== nodeCat) return false;
      if (!q) return true;
      return n.label.toLowerCase().includes(q) || n.kind.toLowerCase().includes(q) || n.description.toLowerCase().includes(q);
    });
  }, [nodeSearch, nodeCat]);

  const primaryNode = useMemo(
    () => (selectedNodeIds[0] ? graph.nodes.find((n) => n.id === selectedNodeIds[0]) || null : null),
    [graph.nodes, selectedNodeIds]
  );

  const addNodeAt = (kind: BehaviorNodeKind, x?: number, y?: number) => {
    const offset = graph.nodes.length * 24;
    const bn = createBehaviorNode(kind, x ?? 60 + (offset % 240), y ?? 60 + (offset % 180));
    commitGraph({ ...graph, nodes: [...graph.nodes, bn] });
    setSelectedNodeIds([bn.id]);
    if (bn.category === 'event' && !triggerNodeId) setTriggerNodeId(bn.id);
  };

  const toggleBreakpoint = (nodeId: string) => {
    commitGraph({
      ...graph,
      nodes: graph.nodes.map((n) => (n.id === nodeId ? { ...n, breakpoint: !n.breakpoint } : n)),
    });
    if (sessionRef.current) {
      if (sessionRef.current.breakpoints.has(nodeId)) sessionRef.current.breakpoints.delete(nodeId);
      else sessionRef.current.breakpoints.add(nodeId);
    }
  };

  const getPortCoords = (node: BehaviorNode, portId: string, side: 'in' | 'out') => {
    const meta = getBehaviorCatalogItem(node.kind);
    const list = side === 'in' ? meta.inputs : meta.outputs;
    const idx = Math.max(0, list.findIndex((p) => p.id === portId));
    return {
      x: node.x + (side === 'in' ? 0 : NODE_WIDTH),
      y: node.y + 42 + idx * 22,
    };
  };

  const startDragNode = (e: React.MouseEvent, node: BehaviorNode) => {
    e.stopPropagation();
    setSelectedEdgeId(null);
    const isMulti = e.shiftKey || e.metaKey || e.ctrlKey;
    let activeSel = selectedNodeIds;
    if (isMulti) {
      activeSel = selectedNodeIds.includes(node.id)
        ? selectedNodeIds.filter((id) => id !== node.id)
        : [...selectedNodeIds, node.id];
      setSelectedNodeIds(activeSel);
    } else if (!selectedNodeIds.includes(node.id)) {
      activeSel = [node.id];
      setSelectedNodeIds(activeSel);
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const initialPositions = new Map(
      graph.nodes.filter((n) => activeSel.includes(n.id)).map((n) => [n.id, { x: n.x, y: n.y }])
    );

    const onMove = (mv: MouseEvent) => {
      const dx = Math.round((mv.clientX - startX) / zoom);
      const dy = Math.round((mv.clientY - startY) / zoom);
      commitGraph(
        {
          ...graph,
          nodes: graph.nodes.map((n) => {
            const init = initialPositions.get(n.id);
            if (!init) return n;
            return { ...n, x: Math.max(0, init.x + dx), y: Math.max(0, init.y + dy) };
          }),
        },
        false
      );
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const completeWireToInput = (targetNodeId: string, targetPortId: string, targetType: BehaviorPortType) => {
    if (!wiringFrom) return;
    if (wiringFrom.nodeId === targetNodeId) {
      setWiringFrom(null);
      setWireCursor(null);
      return;
    }
    const compat = areBehaviorPortsCompatible(wiringFrom.portType, targetType);
    if (!compat.compatible) {
      onNotice('err', compat.reason || 'Incompatible port types.');
      setWiringFrom(null);
      setWireCursor(null);
      return;
    }
    const dup = graph.edges.some(
      (e) =>
        e.sourceNodeId === wiringFrom.nodeId &&
        e.sourcePort === wiringFrom.portId &&
        e.targetNodeId === targetNodeId &&
        e.targetPort === targetPortId
    );
    if (!dup) {
      const edge: BehaviorEdge = {
        id: `be_${Math.random().toString(36).slice(2, 8)}`,
        sourceNodeId: wiringFrom.nodeId,
        sourcePort: wiringFrom.portId,
        targetNodeId,
        targetPort: targetPortId,
        autoConvert: compat.needsConversion,
      };
      // Replace existing single-value input edge if non-flow
      const nextEdges =
        targetType === 'flow'
          ? [...graph.edges, edge]
          : [...graph.edges.filter((e) => !(e.targetNodeId === targetNodeId && e.targetPort === targetPortId)), edge];
      commitGraph({ ...graph, edges: nextEdges });
      if (compat.needsConversion) {
        onNotice('ok', compat.reason || 'Connected with automatic type conversion.');
      }
    }
    setWiringFrom(null);
    setWireCursor(null);
  };

  const handleGroupSelected = () => {
    const selNodes = graph.nodes.filter((n) => selectedNodeIds.includes(n.id));
    if (selNodes.length === 0) {
      onNotice('err', 'Select one or more behavior nodes first.');
      return;
    }
    const minX = Math.min(...selNodes.map((n) => n.x)) - 20;
    const minY = Math.min(...selNodes.map((n) => n.y)) - 34;
    const maxX = Math.max(...selNodes.map((n) => n.x + NODE_WIDTH)) + 20;
    const maxY = Math.max(...selNodes.map((n) => n.y + 110)) + 20;
    const grp: BehaviorGroup = {
      id: `bg_${Math.random().toString(36).slice(2, 7)}`,
      title: `Group ${graph.groups.length + 1}`,
      x: Math.max(0, minX),
      y: Math.max(0, minY),
      width: Math.max(240, maxX - minX),
      height: Math.max(150, maxY - minY),
    };
    commitGraph({ ...graph, groups: [...graph.groups, grp] });
  };

  const handleAddAnnotation = () => {
    const note: BehaviorAnnotation = {
      id: `ba_${Math.random().toString(36).slice(2, 7)}`,
      text: 'Comment: describe this flow branch...',
      x: 60 - pan.x,
      y: 60 - pan.y,
      width: 220,
    };
    commitGraph({ ...graph, annotations: [...graph.annotations, note] });
  };

  const eventNodes = graph.nodes.filter((n) => n.category === 'event');
  const breakpointNodes = graph.nodes.filter((n) => n.breakpoint);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Main Top Section: Node Library + Canvas + Inspector */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Node Library */}
        <aside
          className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r flex flex-col shrink-0 overflow-hidden max-h-56 lg:max-h-none"
          style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="p-2.5 border-b space-y-2 shrink-0" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <div className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
              Behavior Nodes ({BEHAVIOR_NODE_CATALOG.length})
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true" />
              <input
                type="text"
                value={nodeSearch}
                onChange={(e) => setNodeSearch(e.target.value)}
                placeholder="Search nodes..."
                className="w-full pl-7 pr-2 py-1 border text-[11px] rounded-[var(--yuzu-control-radius)] outline-none"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setNodeCat(c.id)}
                  className="px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap shrink-0 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: nodeCat === c.id ? 'var(--yuzu-active-tint)' : 'transparent',
                    color: nodeCat === c.id ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                  }}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
            {filteredCatalog.map((item) => (
              <button
                key={item.kind}
                type="button"
                draggable
                onDragStart={(e) => e.dataTransfer.setData('application/x-yuzu-behavior-kind', item.kind)}
                onClick={() => addNodeAt(item.kind)}
                title={item.description}
                className="w-full px-2 py-1.5 border text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-medium text-[11px] truncate">{item.label}</span>
                  <span className="text-[9px] font-mono uppercase shrink-0" style={{ color: 'var(--yuzu-accent)' }}>
                    {item.category}
                  </span>
                </div>
                <div className="text-[10px] truncate" style={{ color: 'var(--yuzu-text-subtle)' }}>
                  {item.description}
                </div>
              </button>
            ))}
          </div>
        </aside>

        {/* Center: Free-Form Node Canvas */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {/* Canvas & Debugger Toolbar */}
          <div
            className="px-2.5 py-1.5 border-b flex items-center justify-between gap-2 overflow-x-auto shrink-0"
            style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => commitGraph(autoLayoutBehaviorGraph(graph))}
                title="Auto-arrange nodes left-to-right"
                className="px-2 py-1 border text-[11px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              >
                <Compass className="w-3 h-3" aria-hidden="true" />
                <span>Auto-Layout</span>
              </button>
              <button
                type="button"
                onClick={handleGroupSelected}
                title="Group selected nodes"
                className="px-2 py-1 border text-[11px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              >
                <FolderPlus className="w-3 h-3" aria-hidden="true" />
                <span>Group</span>
              </button>
              <button
                type="button"
                onClick={handleAddAnnotation}
                title="Add sticky comment note"
                className="px-2 py-1 border text-[11px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              >
                <StickyNote className="w-3 h-3" aria-hidden="true" />
                <span>Note</span>
              </button>

              {graph.nodes.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    const target = graph.nodes.find((n) => n.id === e.target.value);
                    if (target) {
                      setSelectedNodeIds([target.id]);
                      setPan({ x: Math.max(-600, 120 - target.x), y: Math.max(-400, 80 - target.y) });
                    }
                  }}
                  className="px-1.5 py-1 border text-[11px] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                  style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
                >
                  <option value="">Jump to node...</option>
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
                className="p-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              >
                <ZoomOut className="w-3 h-3" aria-hidden="true" />
              </button>
              <span className="font-mono text-[10px] tabular-nums px-1">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
                className="p-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              >
                <ZoomIn className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setShowMinimap((m) => !m)}
                title="Toggle Minimap"
                className="p-1 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{
                  borderColor: showMinimap ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  backgroundColor: showMinimap ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                }}
              >
                <MapIcon className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>

            {/* Debugger Controls */}
            <div className="flex items-center gap-1 shrink-0">
              <select
                value={triggerNodeId}
                onChange={(e) => setTriggerNodeId(e.target.value)}
                aria-label="Trigger event node"
                className="px-1.5 py-1 border text-[11px] max-w-[140px] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              >
                {eventNodes.length === 0 ? (
                  <option value="">(No trigger)</option>
                ) : (
                  eventNodes.map((en) => (
                    <option key={en.id} value={en.id}>
                      {en.title}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={() => void handleRunDebug(false)}
                className="px-2 py-1 font-semibold text-[11px] flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
              >
                <Play className="w-3 h-3" aria-hidden="true" />
                <span>Run</span>
              </button>
              <button
                type="button"
                onClick={() => void handleStep()}
                title="Step Over next node"
                className="px-2 py-1 border text-[11px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              >
                <SkipForward className="w-3 h-3" aria-hidden="true" />
                <span>Step</span>
              </button>
              {debugSnap.status === 'paused' && (
                <button
                  type="button"
                  onClick={() => void handleContinue()}
                  title="Continue execution"
                  className="px-2 py-1 border text-[11px] flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                  style={{ borderColor: 'var(--yuzu-green)', color: 'var(--yuzu-green)' }}
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>Continue</span>
                </button>
              )}
              {debugSnap.status === 'running' && (
                <button
                  type="button"
                  onClick={() => sessionRef.current?.pause()}
                  title="Pause execution"
                  className="p-1 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: 'var(--yuzu-hairline)' }}
                >
                  <Pause className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {(debugSnap.status === 'paused' || debugSnap.status === 'running') && (
                <button
                  type="button"
                  onClick={() => sessionRef.current?.stop()}
                  title="Stop debugger"
                  className="p-1 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-red)' }}
                >
                  <Square className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  sessionRef.current = null;
                  ensureSession(true);
                }}
                title="Reset Variables & State"
                className="p-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setDebuggerOpen((d) => !d)}
                className="px-2 py-1 border text-[11px] flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{
                  borderColor: debuggerOpen ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  backgroundColor: debuggerOpen ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                  color: debuggerOpen ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                }}
              >
                <Bug className="w-3 h-3" aria-hidden="true" />
                <span>Debugger</span>
              </button>
            </div>
          </div>

          {/* Graph Viewport */}
          <div
            ref={canvasRef}
            className="flex-1 min-h-0 relative overflow-hidden select-none"
            style={{
              backgroundColor: 'var(--yuzu-bg)',
              backgroundImage: 'radial-gradient(circle, var(--yuzu-hairline) 1px, transparent 1px)',
              backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
            }}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('application/x-yuzu-behavior-kind')) e.preventDefault();
            }}
            onDrop={(e) => {
              const kind = e.dataTransfer.getData('application/x-yuzu-behavior-kind') as BehaviorNodeKind;
              if (!kind || !canvasRef.current) return;
              e.preventDefault();
              const rect = canvasRef.current.getBoundingClientRect();
              const x = Math.max(10, Math.round((e.clientX - rect.left - pan.x) / zoom - 90));
              const y = Math.max(10, Math.round((e.clientY - rect.top - pan.y) / zoom - 20));
              addNodeAt(kind, x, y);
            }}
            onMouseDown={(e) => {
              if (e.target !== e.currentTarget) return;
              setSelectedNodeIds([]);
              setSelectedEdgeId(null);
              const sx = e.clientX - pan.x;
              const sy = e.clientY - pan.y;
              const mv = (me: MouseEvent) => setPan({ x: me.clientX - sx, y: me.clientY - sy });
              const up = () => {
                window.removeEventListener('mousemove', mv);
                window.removeEventListener('mouseup', up);
              };
              window.addEventListener('mousemove', mv);
              window.addEventListener('mouseup', up);
            }}
            onMouseMove={(e) => {
              if (!wiringFrom || !canvasRef.current) return;
              const rect = canvasRef.current.getBoundingClientRect();
              setWireCursor({
                x: (e.clientX - rect.left - pan.x) / zoom,
                y: (e.clientY - rect.top - pan.y) / zoom,
              });
            }}
            onMouseUp={() => {
              if (wiringFrom) {
                setWiringFrom(null);
                setWireCursor(null);
              }
            }}
          >
            {graph.nodes.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center p-6 pointer-events-none">
                <div
                  className="border border-dashed p-6 max-w-md text-center space-y-2 pointer-events-auto"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border-strong)' }}
                >
                  <GitBranch className="w-6 h-6 mx-auto" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                  <div className="font-display font-semibold text-sm">Empty Behavior Graph</div>
                  <p className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Add an Event trigger (such as On Click or On Load) from the left Node Library, then wire Action, Logic, Data, and Math nodes together.
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => addNodeAt('event.onClick', 60, 80)}
                      className="px-2.5 py-1 border font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                      style={{ borderColor: 'var(--yuzu-hairline)' }}
                    >
                      + On Click
                    </button>
                    <button
                      type="button"
                      onClick={() => addNodeAt('action.showNotification', 320, 80)}
                      className="px-2.5 py-1 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                    >
                      + Show Notification
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Transformed World Layer */}
            <div
              className="absolute inset-0 origin-top-left"
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
            >
              {/* Groups */}
              {graph.groups.map((grp) => (
                <div
                  key={grp.id}
                  className="absolute border border-dashed rounded-[var(--yuzu-card-radius)] p-2 flex items-start justify-between"
                  style={{
                    left: grp.x,
                    top: grp.y,
                    width: grp.width,
                    height: grp.height,
                    borderColor: 'var(--yuzu-border-strong)',
                    backgroundColor: 'var(--yuzu-accent-soft)',
                  }}
                >
                  <input
                    type="text"
                    value={grp.title}
                    onChange={(e) =>
                      commitGraph({
                        ...graph,
                        groups: graph.groups.map((g) => (g.id === grp.id ? { ...g, title: e.target.value } : g)),
                      })
                    }
                    className="bg-transparent font-semibold text-[11px] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => commitGraph({ ...graph, groups: graph.groups.filter((g) => g.id !== grp.id) })}
                    className="text-[10px] cursor-pointer"
                    style={{ color: 'var(--yuzu-red)' }}
                  >
                    ×
                  </button>
                </div>
              ))}

              {/* Annotations */}
              {graph.annotations.map((ann) => (
                <div
                  key={ann.id}
                  className="absolute border p-2 rounded-[var(--yuzu-control-radius)]"
                  style={{
                    left: ann.x,
                    top: ann.y,
                    width: ann.width || 220,
                    backgroundColor: 'var(--yuzu-surface-alt)',
                    borderColor: 'var(--yuzu-warning)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-[9px] font-mono uppercase" style={{ color: 'var(--yuzu-warning)' }}>Note</span>
                    <button
                      type="button"
                      onClick={() => commitGraph({ ...graph, annotations: graph.annotations.filter((a) => a.id !== ann.id) })}
                      className="text-[10px] cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={ann.text}
                    onChange={(e) =>
                      commitGraph({
                        ...graph,
                        annotations: graph.annotations.map((a) => (a.id === ann.id ? { ...a, text: e.target.value } : a)),
                      })
                    }
                    className="w-full bg-transparent text-[11px] outline-none resize-none"
                  />
                </div>
              ))}

              {/* SVG Wires */}
              <svg className="absolute inset-0 overflow-visible pointer-events-none" style={{ width: '4000px', height: '4000px' }}>
                {graph.edges.map((edge) => {
                  const sNode = graph.nodes.find((n) => n.id === edge.sourceNodeId);
                  const tNode = graph.nodes.find((n) => n.id === edge.targetNodeId);
                  if (!sNode || !tNode) return null;
                  const p1 = getPortCoords(sNode, edge.sourcePort, 'out');
                  const p2 = getPortCoords(tNode, edge.targetPort, 'in');
                  const dx = Math.max(48, Math.abs(p2.x - p1.x) * 0.5);
                  const d = `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;
                  const isActive = debugSnap.activeEdgeId === edge.id;
                  const isSel = selectedEdgeId === edge.id;
                  return (
                    <g key={edge.id} className="pointer-events-auto cursor-pointer" onClick={() => setSelectedEdgeId(edge.id)}>
                      <path d={d} stroke="transparent" strokeWidth={12} fill="none" />
                      <path
                        d={d}
                        stroke={isActive ? 'var(--yuzu-green)' : isSel ? 'var(--yuzu-red)' : 'var(--yuzu-accent)'}
                        strokeWidth={isActive || isSel ? 3 : 2}
                        strokeDasharray={edge.autoConvert ? '4 3' : undefined}
                        fill="none"
                      />
                    </g>
                  );
                })}
                {wiringFrom && wireCursor && (
                  <path
                    d={`M ${wiringFrom.x} ${wiringFrom.y} C ${wiringFrom.x + 60} ${wiringFrom.y}, ${wireCursor.x - 60} ${wireCursor.y}, ${wireCursor.x} ${wireCursor.y}`}
                    stroke="var(--yuzu-accent)"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    fill="none"
                  />
                )}
              </svg>

              {/* Behavior Nodes */}
              {graph.nodes.map((node) => {
                const meta = getBehaviorCatalogItem(node.kind);
                const isSel = selectedNodeIds.includes(node.id);
                const isActive = debugSnap.activeNodeId === node.id;
                const hasErr = debugSnap.error?.nodeId === node.id;
                const rowCount = Math.max(meta.inputs.length, meta.outputs.length, 1);

                return (
                  <div
                    key={node.id}
                    onMouseDown={(e) => startDragNode(e, node)}
                    style={{
                      left: node.x,
                      top: node.y,
                      width: NODE_WIDTH,
                      backgroundColor: 'var(--yuzu-surface)',
                      borderColor: hasErr
                        ? 'var(--yuzu-red)'
                        : isActive
                        ? 'var(--yuzu-green)'
                        : isSel
                        ? 'var(--yuzu-accent)'
                        : 'var(--yuzu-hairline)',
                      boxShadow: isActive ? '0 0 0 2px var(--yuzu-green)' : undefined,
                    }}
                    className="absolute border rounded-[var(--yuzu-control-radius)] shadow-sm"
                  >
                    {/* Header */}
                    <div
                      className="px-2 py-1 border-b flex items-center justify-between gap-1 cursor-grab"
                      style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <div className="flex items-center gap-1 min-w-0">
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleBreakpoint(node.id);
                          }}
                          title="Toggle Breakpoint"
                          className="cursor-pointer shrink-0"
                        >
                          <Circle
                            className="w-2.5 h-2.5"
                            style={{
                              color: node.breakpoint ? 'var(--yuzu-red)' : 'var(--yuzu-text-subtle)',
                              fill: node.breakpoint ? 'var(--yuzu-red)' : 'transparent',
                            }}
                          />
                        </button>
                        <span className="font-semibold text-[11px] truncate">{node.title}</span>
                      </div>
                      <span className="font-mono text-[9px] uppercase shrink-0" style={{ color: 'var(--yuzu-accent)' }}>
                        {node.category}
                      </span>
                    </div>

                    {/* Ports Body */}
                    <div className="py-1.5 relative" style={{ minHeight: `${rowCount * 22 + 8}px` }}>
                      <div className="flex justify-between gap-2">
                        <div className="space-y-1">
                          {meta.inputs.map((port) => {
                            const compat = wiringFrom
                              ? areBehaviorPortsCompatible(wiringFrom.portType, port.type)
                              : null;
                            return (
                              <div
                                key={port.id}
                                onMouseUp={(e) => {
                                  e.stopPropagation();
                                  completeWireToInput(node.id, port.id, port.type);
                                }}
                                title={`${port.label} (${port.type})${compat && !compat.compatible ? ` — ${compat.reason}` : ''}`}
                                className="flex items-center gap-1.5 pl-0 pr-1 h-[18px] cursor-pointer"
                              >
                                <span
                                  className="-ml-1.5 w-3 h-3 rounded-full border shrink-0"
                                  style={{
                                    backgroundColor:
                                      compat?.compatible
                                        ? 'var(--yuzu-green)'
                                        : compat && !compat.compatible
                                        ? 'var(--yuzu-red)'
                                        : port.type === 'flow'
                                        ? 'var(--yuzu-accent)'
                                        : 'var(--yuzu-surface-alt)',
                                    borderColor: 'var(--yuzu-border-strong)',
                                  }}
                                />
                                <span className="text-[10px] whitespace-nowrap">{port.label}</span>
                              </div>
                            );
                          })}
                        </div>

                        <div className="space-y-1 ml-auto text-right">
                          {meta.outputs.map((port) => (
                            <div
                              key={port.id}
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                const coords = getPortCoords(node, port.id, 'out');
                                setWiringFrom({
                                  nodeId: node.id,
                                  portId: port.id,
                                  portType: port.type,
                                  x: coords.x,
                                  y: coords.y,
                                });
                                setWireCursor(coords);
                              }}
                              title={`Drag to connect ${port.label} (${port.type})`}
                              className="flex items-center justify-end gap-1.5 pl-1 pr-0 h-[18px] cursor-crosshair"
                            >
                              <span className="text-[10px] whitespace-nowrap">{port.label}</span>
                              <span
                                className="-mr-1.5 w-3 h-3 rounded-full border shrink-0"
                                style={{
                                  backgroundColor: port.type === 'flow' ? 'var(--yuzu-accent)' : 'var(--yuzu-surface-alt)',
                                  borderColor: 'var(--yuzu-border-strong)',
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Minimap */}
            {showMinimap && graph.nodes.length > 0 && (
              <div
                className="absolute right-3 bottom-3 w-36 h-24 border p-1 pointer-events-none rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', opacity: 0.9 }}
              >
                <div className="relative w-full h-full overflow-hidden">
                  {graph.nodes.map((n) => (
                    <div
                      key={n.id}
                      className="absolute rounded-[1px]"
                      style={{
                        left: `${Math.max(0, Math.min(88, n.x / 14))}%`,
                        top: `${Math.max(0, Math.min(88, n.y / 9))}%`,
                        width: '12px',
                        height: '6px',
                        backgroundColor:
                          debugSnap.activeNodeId === n.id
                            ? 'var(--yuzu-green)'
                            : selectedNodeIds.includes(n.id)
                            ? 'var(--yuzu-accent)'
                            : 'var(--yuzu-text-subtle)',
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Node Inspector */}
        <aside
          className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l flex flex-col shrink-0 overflow-hidden max-h-72 lg:max-h-none"
          style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="px-3 py-2 border-b font-semibold text-[11px] uppercase tracking-wider flex items-center justify-between" style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
            <span>Node Inspector</span>
            {selectedEdgeId && (
              <button
                type="button"
                onClick={() => {
                  commitGraph({ ...graph, edges: graph.edges.filter((e) => e.id !== selectedEdgeId) });
                  setSelectedEdgeId(null);
                }}
                className="text-[10px] underline cursor-pointer"
                style={{ color: 'var(--yuzu-red)' }}
              >
                Delete Selected Wire
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            {!primaryNode ? (
              <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                Select a Behavior Node on the canvas to configure parameters, component targets, and breakpoints.
              </div>
            ) : (
              (() => {
                const meta = getBehaviorCatalogItem(primaryNode.kind);
                const updateCfg = (patch: Record<string, unknown>) =>
                  commitGraph({
                    ...graph,
                    nodes: graph.nodes.map((n) =>
                      n.id === primaryNode.id ? { ...n, config: { ...n.config, ...patch } } : n
                    ),
                  });

                return (
                  <>
                    <div>
                      <div className="font-mono text-[10px] uppercase" style={{ color: 'var(--yuzu-accent)' }}>
                        {primaryNode.kind}
                      </div>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                        {meta.description}
                      </p>
                      {meta.requiredPermission && !project.manifest.permissions.includes(meta.requiredPermission) && (
                        <div className="mt-1.5 p-1.5 border text-[10px]" style={{ borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-red-soft)' }}>
                          Requires permission: <strong>{meta.requiredPermission}</strong>
                        </div>
                      )}
                    </div>

                    <label className="block space-y-1">
                      <span className="font-medium">Node Title</span>
                      <input
                        type="text"
                        value={primaryNode.title}
                        onChange={(e) =>
                          commitGraph({
                            ...graph,
                            nodes: graph.nodes.map((n) => (n.id === primaryNode.id ? { ...n, title: e.target.value } : n)),
                          })
                        }
                        className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(primaryNode.breakpoint)}
                        onChange={() => toggleBreakpoint(primaryNode.id)}
                      />
                      <span className="font-medium">Pause at Breakpoint</span>
                    </label>

                    {/* Target UI Component Selector */}
                    {'targetComponentId' in primaryNode.config && (
                      <label className="block space-y-1">
                        <span className="font-medium">Target UI Component</span>
                        <select
                          value={String(primaryNode.config.targetComponentId || '')}
                          onChange={(e) => updateCfg({ targetComponentId: e.target.value })}
                          className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <option value="">(Any / Select Component)</option>
                          {flatComponents.map(({ node }) => (
                            <option key={node.id} value={node.id}>
                              {node.label} ({node.type})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {/* Variable / State Selectors */}
                    {'variableName' in primaryNode.config && (
                      <label className="block space-y-1">
                        <span className="font-medium">Variable Name</span>
                        <select
                          value={String(primaryNode.config.variableName || '')}
                          onChange={(e) => updateCfg({ variableName: e.target.value })}
                          className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <option value="">(Select Variable)</option>
                          {normDoc.variables.map((v) => (
                            <option key={v.id} value={v.name}>
                              {v.name} ({v.scope}:{v.type})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {'stateKey' in primaryNode.config && (
                      <label className="block space-y-1">
                        <span className="font-medium">State Key</span>
                        <input
                          type="text"
                          list="yuzu-state-keys"
                          value={String(primaryNode.config.stateKey || '')}
                          onChange={(e) => updateCfg({ stateKey: e.target.value })}
                          className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                        <datalist id="yuzu-state-keys">
                          {normDoc.states.map((s) => (
                            <option key={s.id} value={s.key} />
                          ))}
                        </datalist>
                      </label>
                    )}

                    {/* Generic JSON/Field Config inputs */}
                    {Object.entries(primaryNode.config)
                      .filter(([k]) => !['targetComponentId', 'variableName', 'stateKey'].includes(k))
                      .map(([k, val]) => (
                        <label key={k} className="block space-y-1">
                          <span className="font-medium font-mono text-[10px]">{k}</span>
                          <input
                            type="text"
                            value={typeof val === 'object' ? JSON.stringify(val) : String(val ?? '')}
                            onChange={(e) => updateCfg({ [k]: e.target.value })}
                            className="w-full px-2 py-1 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      ))}

                    <div className="pt-2 border-t flex items-center gap-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                      <button
                        type="button"
                        onClick={() => {
                          const keep = new Set([primaryNode.id]);
                          commitGraph({
                            ...graph,
                            nodes: graph.nodes.filter((n) => !keep.has(n.id)),
                            edges: graph.edges.filter((e) => !keep.has(e.sourceNodeId) && !keep.has(e.targetNodeId)),
                          });
                          setSelectedNodeIds([]);
                        }}
                        className="w-full px-2.5 py-1.5 border flex items-center justify-center gap-1 cursor-pointer hover:bg-[var(--yuzu-red-soft)] rounded-[var(--yuzu-control-radius)]"
                        style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-red)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete Node</span>
                      </button>
                    </div>
                  </>
                );
              })()
            )}
          </div>
        </aside>
      </div>

      {/* Bottom Integrated Debugger Drawer */}
      {debuggerOpen && (
        <div
          className="h-60 border-t flex flex-col shrink-0"
          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div
            className="px-3 py-1 border-b flex items-center justify-between gap-2 shrink-0"
            style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'variables', label: 'Live Variables' },
                  { id: 'history', label: `Execution History (${debugSnap.history.length})` },
                  { id: 'breakpoints', label: `Breakpoints (${breakpointNodes.length})` },
                  { id: 'errors', label: `Errors (${debugSnap.error ? 1 : 0})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDebuggerTab(tab.id)}
                  className="px-2 py-0.5 font-medium cursor-pointer rounded-[var(--yuzu-control-radius)] tabular-nums"
                  style={{
                    backgroundColor: debuggerTab === tab.id ? 'var(--yuzu-active-tint)' : 'transparent',
                    color:
                      tab.id === 'errors' && debugSnap.error
                        ? 'var(--yuzu-red)'
                        : debuggerTab === tab.id
                        ? 'var(--yuzu-accent)'
                        : 'var(--yuzu-text-muted)',
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono">
              <span style={{ color: debugSnap.status === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-text-muted)' }}>
                State: {debugSnap.status.toUpperCase()}
              </span>
              <button type="button" onClick={() => setDebuggerOpen(false)} className="cursor-pointer px-1">
                ×
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto p-3">
            {debuggerTab === 'variables' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 font-mono text-[11px]">
                {(
                  [
                    { label: 'Local Scope', data: debugSnap.variables.local },
                    { label: 'Widget Scope', data: debugSnap.variables.widget },
                    { label: 'Global Scope', data: debugSnap.variables.global },
                    { label: 'Widget State', data: debugSnap.variables.state },
                  ] as const
                ).map((bucket) => (
                  <div key={bucket.label} className="border p-2 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                    <div className="font-sans font-semibold text-[10px] uppercase mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                      {bucket.label}
                    </div>
                    {Object.keys(bucket.data).length === 0 ? (
                      <div className="opacity-50">(empty)</div>
                    ) : (
                      Object.entries(bucket.data).map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between gap-2 py-0.5 border-b last:border-b-0" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                          <span className="truncate">{k}</span>
                          <span className="truncate" style={{ color: 'var(--yuzu-accent)' }}>
                            {JSON.stringify(v)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                ))}
              </div>
            )}

            {debuggerTab === 'history' && (
              <div className="space-y-1 font-mono text-[11px]">
                {debugSnap.history.length === 0 ? (
                  <div style={{ color: 'var(--yuzu-text-subtle)' }}>Click Run or Step to inspect node execution timing.</div>
                ) : (
                  debugSnap.history.map((h) => (
                    <div
                      key={h.stepIndex}
                      onClick={() => setSelectedNodeIds([h.nodeId])}
                      className="px-2 py-1 border flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                      style={{
                        backgroundColor: 'var(--yuzu-bg)',
                        borderColor: h.status === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-hairline)',
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="tabular-nums opacity-60">#{h.stepIndex}</span>
                        <span className="font-semibold">{h.nodeTitle}</span>
                        <span className="truncate" style={{ color: h.status === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-text-muted)' }}>
                          {h.message}
                        </span>
                      </div>
                      <span className="tabular-nums shrink-0 opacity-70">{h.durationMs}ms</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {debuggerTab === 'breakpoints' && (
              <div className="space-y-1.5">
                {breakpointNodes.length === 0 ? (
                  <div style={{ color: 'var(--yuzu-text-muted)' }}>Click the circle icon on any node header to toggle a breakpoint.</div>
                ) : (
                  breakpointNodes.map((bn) => (
                    <div
                      key={bn.id}
                      className="px-2.5 py-1.5 border flex items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedNodeIds([bn.id])}
                        className="font-medium cursor-pointer"
                      >
                        {bn.title} <span className="font-mono text-[10px] opacity-60">({bn.kind})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBreakpoint(bn.id)}
                        className="text-[11px] underline cursor-pointer"
                        style={{ color: 'var(--yuzu-red)' }}
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {debuggerTab === 'errors' && (
              <div>
                {!debugSnap.error ? (
                  <div style={{ color: 'var(--yuzu-text-muted)' }}>No runtime errors encountered in the latest Debugger run.</div>
                ) : (
                  <div className="border p-3 space-y-2 rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-red-soft)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--yuzu-red)' }}>
                        <AlertCircle className="w-4 h-4" aria-hidden="true" />
                        <span>Failed Node: {debugSnap.error.nodeTitle}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedNodeIds([debugSnap.error!.nodeId])}
                        className="px-2 py-0.5 border text-[11px] cursor-pointer rounded-[var(--yuzu-control-radius)]"
                        style={{ borderColor: 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-surface)' }}
                      >
                        Jump to Node
                      </button>
                    </div>
                    <div className="font-mono text-[11px]">{debugSnap.error.cause}</div>
                    <div className="text-[11px]">
                      <strong>Suggested Fix:</strong> {debugSnap.error.suggestedFix}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
