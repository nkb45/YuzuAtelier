import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bug,
  Circle,
  Copy,
  Database,
  FolderPlus,
  GitBranch,
  Map as MapIcon,
  Maximize2,
  Minus,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  Sigma,
  SkipForward,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Undo2,
  Workflow,
  Zap,
} from 'lucide-react';
import { Button, IconButton, SearchInput, StatusIndicator } from '../../ui';
import {
  BEHAVIOR_NODE_BODY_TOP_PAD,
  BEHAVIOR_NODE_BOTTOM_PAD,
  BEHAVIOR_NODE_HEADER_HEIGHT,
  BEHAVIOR_NODE_WIDTH,
  BEHAVIOR_PORT_ROW_HEIGHT,
  computeBehaviorNodeHeight,
  computeCursorAnchoredZoomViewport,
  getBehaviorCategoryMeta,
  getBehaviorPortAnchorOffset,
  getBehaviorPortTypeMeta,
  projectBehaviorNodesForMinimap,
} from '../../../extensions/behaviorCanvasUtils';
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
  BehaviorPortDef,
  createBehaviorNode,
  getBehaviorCatalogItem,
} from '../../../extensions/widgetBehaviorEngine';
import { normalizeVisualDocument } from '../../../extensions/widgetStudioModel';
import {
  computeConnectionMinimapMetrics,
  minimapPointToCanvasViewport,
} from '../../../utils/minimap';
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

const BRANCH_LABEL_PORTS = new Set([
  'true',
  'false',
  'success',
  'error',
  'caseA',
  'caseB',
  'default',
  'body',
  'done',
  'step1',
  'step2',
  'step3',
]);

interface PendingWireState {
  sourceNodeId: string;
  sourcePortId: string;
  sourcePortLabel: string;
  sourceType: BehaviorPortType;
  sourceColor: string;
  startX: number;
  startY: number;
  currX: number;
  currY: number;
  dragMoved: boolean;
}

interface HoveredPortInfo {
  nodeId: string;
  port: BehaviorPortDef;
  direction: 'input' | 'output';
  x: number;
  y: number;
}

interface BehaviorWorkspaceProps {
  project: ExtensionDevProject;
  visualDoc: VisualBuilderDocument;
  bridge: ExtensionHostBridge;
  initialDebuggerOpen?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onCommitVisualDoc: (
    nextDoc: VisualBuilderDocument,
    recordUndo?: boolean,
    undoSnapshotOverride?: VisualBuilderDocument
  ) => void;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
}

function renderCategoryIcon(category: BehaviorNodeCategory, color: string) {
  const props = { className: 'w-3.5 h-3.5 shrink-0', style: { color }, 'aria-hidden': true as const };
  switch (category) {
    case 'event':
      return <Zap {...props} />;
    case 'action':
      return <Play {...props} />;
    case 'logic':
      return <GitBranch {...props} />;
    case 'data':
      return <Database {...props} />;
    case 'math':
      return <Sigma {...props} />;
    case 'flow':
    default:
      return <Workflow {...props} />;
  }
}

export function BehaviorWorkspace({
  project,
  visualDoc,
  bridge,
  initialDebuggerOpen = false,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onCommitVisualDoc,
  onNotice,
}: BehaviorWorkspaceProps) {
  const normDoc = useMemo(() => normalizeVisualDocument(visualDoc), [visualDoc]);
  const graph = normDoc.behavior;
  const flatComponents = useMemo(() => flattenVisualHierarchy(normDoc.nodes), [normDoc.nodes]);

  const [paletteSearch, setPaletteSearch] = useState('');
  const [canvasSearch, setCanvasSearch] = useState('');
  const [nodeCat, setNodeCat] = useState<'all' | BehaviorNodeCategory>('all');
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>(
    graph.nodes[0]?.id ? [graph.nodes[0].id] : []
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [showLeftLib, setShowLeftLib] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [showMinimap, setShowMinimap] = useState(true);
  const [wireErrorBanner, setWireErrorBanner] = useState<string | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);

  // Unified Viewport state matching ConnectionEditorView & PluginStudio
  const [viewport, setViewport] = useState<{ x: number; y: number; zoom: number }>({
    x: 0,
    y: 0,
    zoom: 1,
  });
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 900, height: 600 });
  const minimapDragRef = useRef(false);

  const dragNodeRef = useRef<{
    positions: Map<string, { x: number; y: number }>;
    startMouseX: number;
    startMouseY: number;
    snapshotBeforeDrag: VisualBuilderDocument;
    moved: boolean;
  } | null>(null);

  const dragAuxRef = useRef<{
    kind: 'group' | 'annotation';
    id: string;
    origX: number;
    origY: number;
    startMouseX: number;
    startMouseY: number;
    snapshotBeforeDrag: VisualBuilderDocument;
    moved: boolean;
  } | null>(null);

  const panDragRef = useRef<{
    startMouseX: number;
    startMouseY: number;
    origVpX: number;
    origVpY: number;
  } | null>(null);

  const [pendingWire, setPendingWire] = useState<PendingWireState | null>(null);
  const pendingWireRef = useRef<PendingWireState | null>(null);
  pendingWireRef.current = pendingWire;
  const [hoveredPort, setHoveredPort] = useState<HoveredPortInfo | null>(null);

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

  const normDocRef = useRef(normDoc);
  normDocRef.current = normDoc;

  const commitGraph = useCallback(
    (
      nextGraph: typeof graph,
      recordUndo = true,
      undoSnapshotOverride?: VisualBuilderDocument
    ) => {
      onCommitVisualDoc({ ...normDocRef.current, behavior: nextGraph }, recordUndo, undoSnapshotOverride);
    },
    [onCommitVisualDoc]
  );

  const nodeById = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);

  const matchedCanvasNodeIds = useMemo(() => {
    const q = canvasSearch.trim().toLowerCase();
    if (!q) return null;
    return new Set(
      graph.nodes
        .filter((n) => {
          const meta = getBehaviorCatalogItem(n.kind);
          return (
            n.title.toLowerCase().includes(q) ||
            n.kind.toLowerCase().includes(q) ||
            n.category.toLowerCase().includes(q) ||
            meta.inputs.some((p) => p.label.toLowerCase().includes(q) || p.type.toLowerCase().includes(q)) ||
            meta.outputs.some((p) => p.label.toLowerCase().includes(q) || p.type.toLowerCase().includes(q))
          );
        })
        .map((n) => n.id)
    );
  }, [canvasSearch, graph.nodes]);

  const toWorldCoords = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const zoom = viewport.zoom || 1;
      return {
        x: (clientX - rect.left - viewport.x) / zoom,
        y: (clientY - rect.top - viewport.y) / zoom,
      };
    },
    [viewport]
  );

  const setZoom = useCallback((nextZoomRaw: number, anchorClientX?: number, anchorClientY?: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    setViewport((prev) =>
      computeCursorAnchoredZoomViewport({
        prevViewport: prev,
        nextZoomRaw,
        anchorLocalX: rect && anchorClientX !== undefined ? anchorClientX - rect.left : undefined,
        anchorLocalY: rect && anchorClientY !== undefined ? anchorClientY - rect.top : undefined,
      })
    );
  }, []);

  const setZoomRef = useRef(setZoom);
  setZoomRef.current = setZoom;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  // Non-passive wheel zoom anchored to cursor (matches ConnectionEditorView & PluginStudio)
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoomRef.current((viewportRef.current.zoom || 1) + delta, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Observe canvas dimensions so minimap viewport indicator stays accurate
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const syncSize = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setCanvasSize({ width: Math.round(r.width), height: Math.round(r.height) });
      }
    };
    syncSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showLeftLib, showRightPanel, debuggerOpen]);

  // Minimap metrics
  const minimapNodes = useMemo(() => projectBehaviorNodesForMinimap(graph.nodes), [graph.nodes]);
  const getMinimapNodeHeight = useCallback(
    (cn: { nodeId: string }) => {
      const orig = nodeById.get(cn.nodeId);
      return orig ? computeBehaviorNodeHeight(orig) : 76;
    },
    [nodeById]
  );

  const minimapMetrics = useMemo(
    () =>
      computeConnectionMinimapMetrics({
        nodes: minimapNodes,
        getNodeHeight: getMinimapNodeHeight,
        canvasWidth: canvasSize.width,
        canvasHeight: canvasSize.height,
        viewport,
        minimapWidth: 204,
        minimapHeight: 136,
      }),
    [canvasSize.height, canvasSize.width, getMinimapNodeHeight, minimapNodes, viewport]
  );

  // Global mouse move & up handlers for dragging nodes, groups/notes, panning, minimap drag, and wiring
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (dragNodeRef.current) {
        const drag = dragNodeRef.current;
        const zoom = viewportRef.current.zoom || 1;
        const dx = (e.clientX - drag.startMouseX) / zoom;
        const dy = (e.clientY - drag.startMouseY) / zoom;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) drag.moved = true;
        const curGraph = normDocRef.current.behavior;
        commitGraph(
          {
            ...curGraph,
            nodes: curGraph.nodes.map((n) => {
              const init = drag.positions.get(n.id);
              if (!init) return n;
              return { ...n, x: Math.round(init.x + dx), y: Math.round(init.y + dy) };
            }),
          },
          false
        );
        return;
      }

      if (dragAuxRef.current) {
        const aux = dragAuxRef.current;
        const zoom = viewportRef.current.zoom || 1;
        const dx = (e.clientX - aux.startMouseX) / zoom;
        const dy = (e.clientY - aux.startMouseY) / zoom;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) aux.moved = true;
        const curGraph = normDocRef.current.behavior;
        if (aux.kind === 'group') {
          commitGraph(
            {
              ...curGraph,
              groups: curGraph.groups.map((g) =>
                g.id === aux.id ? { ...g, x: Math.round(aux.origX + dx), y: Math.round(aux.origY + dy) } : g
              ),
            },
            false
          );
        } else {
          commitGraph(
            {
              ...curGraph,
              annotations: curGraph.annotations.map((a) =>
                a.id === aux.id ? { ...a, x: Math.round(aux.origX + dx), y: Math.round(aux.origY + dy) } : a
              ),
            },
            false
          );
        }
        return;
      }

      if (panDragRef.current) {
        const pan = panDragRef.current;
        const dx = e.clientX - pan.startMouseX;
        const dy = e.clientY - pan.startMouseY;
        setViewport((prev) => ({
          ...prev,
          x: Math.round(pan.origVpX + dx),
          y: Math.round(pan.origVpY + dy),
        }));
        return;
      }

      if (minimapDragRef.current && minimapRef.current) {
        const rect = minimapRef.current.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
        const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
        const nextVp = minimapPointToCanvasViewport({
          relX,
          relY,
          metrics: minimapMetrics,
          canvasWidth: canvasSize.width,
          canvasHeight: canvasSize.height,
          zoom: viewportRef.current.zoom || 1,
        });
        setViewport((prev) => ({ ...prev, x: nextVp.x, y: nextVp.y }));
        return;
      }

      if (pendingWire) {
        const world = toWorldCoords(e.clientX, e.clientY);
        setPendingWire((prev) =>
          prev
            ? {
                ...prev,
                currX: world.x,
                currY: world.y,
                dragMoved:
                  prev.dragMoved ||
                  Math.abs(world.x - prev.startX) > 8 ||
                  Math.abs(world.y - prev.startY) > 8,
              }
            : null
        );
      }
    };

    const onMouseUp = () => {
      if (dragNodeRef.current) {
        const drag = dragNodeRef.current;
        dragNodeRef.current = null;
        if (drag.moved) {
          commitGraph(normDocRef.current.behavior, true, drag.snapshotBeforeDrag);
        }
      }
      if (dragAuxRef.current) {
        const aux = dragAuxRef.current;
        dragAuxRef.current = null;
        if (aux.moved) {
          commitGraph(normDocRef.current.behavior, true, aux.snapshotBeforeDrag);
        }
      }
      if (panDragRef.current) {
        panDragRef.current = null;
      }
      if (minimapDragRef.current) {
        minimapDragRef.current = false;
      }
      if (pendingWire && pendingWire.dragMoved) {
        setPendingWire(null);
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [canvasSize.height, canvasSize.width, commitGraph, minimapMetrics, pendingWire, toWorldCoords]);

  // Scoped keyboard shortcuts (Space pan, Esc cancel, Ctrl+A select all, Delete/Backspace)
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable ||
        Boolean(target.closest('.cm-editor'))
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTypingTarget(e.target)) {
        if (
          document.activeElement === document.body ||
          canvasRef.current?.contains(document.activeElement)
        ) {
          e.preventDefault();
        }
        setSpacePressed(true);
      }

      if (e.key === 'Escape') {
        if (pendingWire) {
          setPendingWire(null);
          return;
        }
        setSelectedNodeIds([]);
        setSelectedEdgeId(null);
        setWireErrorBanner(null);
        return;
      }

      if (isTypingTarget(e.target)) return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedNodeIds(normDocRef.current.behavior.nodes.map((n) => n.id));
        setSelectedEdgeId(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        const curGraph = normDocRef.current.behavior;
        if (selectedEdgeId) {
          e.preventDefault();
          commitGraph({
            ...curGraph,
            edges: curGraph.edges.filter((ed) => ed.id !== selectedEdgeId),
          });
          setSelectedEdgeId(null);
        } else if (selectedNodeIds.length > 0) {
          e.preventDefault();
          const dropSet = new Set(selectedNodeIds);
          commitGraph({
            ...curGraph,
            nodes: curGraph.nodes.filter((n) => !dropSet.has(n.id)),
            edges: curGraph.edges.filter(
              (ed) => !dropSet.has(ed.sourceNodeId) && !dropSet.has(ed.targetNodeId)
            ),
          });
          setSelectedNodeIds([]);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [commitGraph, pendingWire, selectedEdgeId, selectedNodeIds]);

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
    const targetTrigger =
      triggerNodeId || graph.nodes.find((n) => n.category === 'event')?.id || graph.nodes[0]?.id;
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
    const q = paletteSearch.trim().toLowerCase();
    return BEHAVIOR_NODE_CATALOG.filter((n) => {
      if (nodeCat !== 'all' && n.category !== nodeCat) return false;
      if (!q) return true;
      return (
        n.label.toLowerCase().includes(q) ||
        n.kind.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q)
      );
    });
  }, [paletteSearch, nodeCat]);

  const primaryNode = useMemo(
    () => (selectedNodeIds[0] ? graph.nodes.find((n) => n.id === selectedNodeIds[0]) || null : null),
    [graph.nodes, selectedNodeIds]
  );

  const nextSpawnCoords = () => {
    const count = graph.nodes.length;
    const zoom = viewport.zoom || 1;
    return {
      x: Math.round((120 + (count % 4) * 260 - viewport.x) / zoom),
      y: Math.round((80 + Math.floor(count / 4) * 160 - viewport.y) / zoom),
    };
  };

  const addNodeAt = (kind: BehaviorNodeKind, x?: number, y?: number) => {
    const fallback = nextSpawnCoords();
    const bn = createBehaviorNode(kind, x ?? fallback.x, y ?? fallback.y);
    commitGraph({ ...graph, nodes: [...graph.nodes, bn] });
    setSelectedNodeIds([bn.id]);
    setSelectedEdgeId(null);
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

  const handleCompleteWire = (
    targetNode: BehaviorNode,
    targetPort: BehaviorPortDef
  ) => {
    const activeWire = pendingWireRef.current;
    if (!activeWire) return;
    pendingWireRef.current = null;
    if (activeWire.sourceNodeId === targetNode.id) {
      const msg = 'A node cannot wire directly to itself.';
      setWireErrorBanner(msg);
      onNotice('err', msg);
      setPendingWire(null);
      return;
    }
    const compat = areBehaviorPortsCompatible(activeWire.sourceType, targetPort.type);
    if (!compat.compatible) {
      const msg = compat.reason || 'Incompatible port types.';
      setWireErrorBanner(msg);
      onNotice('err', msg);
      setPendingWire(null);
      return;
    }

    const dup = graph.edges.some(
      (e) =>
        e.sourceNodeId === activeWire.sourceNodeId &&
        e.sourcePort === activeWire.sourcePortId &&
        e.targetNodeId === targetNode.id &&
        e.targetPort === targetPort.id
    );
    setWireErrorBanner(null);
    if (!dup) {
      const edge: BehaviorEdge = {
        id: `be_${Math.random().toString(36).slice(2, 8)}`,
        sourceNodeId: activeWire.sourceNodeId,
        sourcePort: activeWire.sourcePortId,
        targetNodeId: targetNode.id,
        targetPort: targetPort.id,
        autoConvert: compat.needsConversion,
      };
      // Replace existing single-value input edge if non-flow
      const nextEdges =
        targetPort.type === 'flow'
          ? [...graph.edges, edge]
          : [
              ...graph.edges.filter(
                (e) => !(e.targetNodeId === targetNode.id && e.targetPort === targetPort.id)
              ),
              edge,
            ];
      commitGraph({ ...graph, edges: nextEdges });
      setSelectedEdgeId(edge.id);
      setSelectedNodeIds([]);
      if (compat.needsConversion) {
        onNotice('ok', compat.reason || 'Connected with automatic type conversion.');
      }
    }
    setPendingWire(null);
  };

  const handleGroupSelected = () => {
    const selNodes = graph.nodes.filter((n) => selectedNodeIds.includes(n.id));
    if (selNodes.length === 0) {
      onNotice('err', 'Select one or more behavior nodes first.');
      return;
    }
    const minX = Math.min(...selNodes.map((n) => n.x)) - 20;
    const minY = Math.min(...selNodes.map((n) => n.y)) - 36;
    const maxX = Math.max(...selNodes.map((n) => n.x + BEHAVIOR_NODE_WIDTH)) + 20;
    const maxY = Math.max(...selNodes.map((n) => n.y + computeBehaviorNodeHeight(n))) + 20;
    const grp: BehaviorGroup = {
      id: `bg_${Math.random().toString(36).slice(2, 7)}`,
      title: `Group ${graph.groups.length + 1}`,
      x: minX,
      y: minY,
      width: Math.max(260, maxX - minX),
      height: Math.max(150, maxY - minY),
    };
    commitGraph({ ...graph, groups: [...graph.groups, grp] });
  };

  const handleAddAnnotation = () => {
    const zoom = viewport.zoom || 1;
    const note: BehaviorAnnotation = {
      id: `ba_${Math.random().toString(36).slice(2, 7)}`,
      text: 'Comment: describe this flow branch...',
      x: Math.round((80 - viewport.x) / zoom),
      y: Math.round((80 - viewport.y) / zoom),
      width: 220,
    };
    commitGraph({ ...graph, annotations: [...graph.annotations, note] });
  };

  const eventNodes = graph.nodes.filter((n) => n.category === 'event');
  const breakpointNodes = graph.nodes.filter((n) => n.breakpoint);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden select-none">
      {/* Main Top Section: Node Library + Canvas + Inspector */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Node Library */}
        {showLeftLib && (
          <aside
            aria-label="Behavior Nodes Library"
            className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r flex flex-col shrink-0 overflow-hidden max-h-56 lg:max-h-none"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div className="p-2.5 border-b space-y-2 shrink-0" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Behavior Nodes ({BEHAVIOR_NODE_CATALOG.length})
                </span>
                <StatusIndicator tone="neutral" label={`${graph.nodes.length}n · ${graph.edges.length}w`} />
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true" />
                <input
                  type="text"
                  value={paletteSearch}
                  onChange={(e) => setPaletteSearch(e.target.value)}
                  placeholder="Filter catalog..."
                  className="w-full pl-7 pr-2 py-1 border text-[11px] rounded-[var(--yuzu-control-radius)] outline-none"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {CATEGORIES.map((c) => {
                  const catColor = c.id === 'all' ? 'var(--yuzu-accent)' : getBehaviorCategoryMeta(c.id).color;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setNodeCat(c.id)}
                      className="px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{
                        backgroundColor: nodeCat === c.id ? 'var(--yuzu-active-tint)' : 'transparent',
                        color: nodeCat === c.id ? catColor : 'var(--yuzu-text-muted)',
                      }}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
              {filteredCatalog.map((item) => {
                const catMeta = getBehaviorCategoryMeta(item.category);
                return (
                  <button
                    key={item.kind}
                    type="button"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('application/x-yuzu-behavior-kind', item.kind)}
                    onClick={() => addNodeAt(item.kind)}
                    title={item.description}
                    className="w-full px-2.5 py-1.5 border text-left hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-medium text-[11px] truncate flex items-center gap-1.5 min-w-0">
                        {renderCategoryIcon(item.category, catMeta.color)}
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span
                        className="text-[9px] font-mono font-bold uppercase shrink-0 px-1 py-0.5 rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface-alt)', color: catMeta.color }}
                      >
                        {catMeta.label}
                      </span>
                    </div>
                    <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      {item.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Center: Unified Node Canvas */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {/* Unified Canvas & Debugger Toolbar */}
          <div
            className="min-h-11 px-2.5 py-1.5 border-b flex flex-wrap items-center justify-between gap-1.5 shrink-0"
            style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <SearchInput
                value={canvasSearch}
                onChange={setCanvasSearch}
                placeholder="Find node..."
                ariaLabel="Search nodes and ports"
                className="w-32"
              />

              <IconButton
                size="xs"
                label="Undo (Ctrl+Z)"
                disabled={!canUndo || !onUndo}
                onClick={() => onUndo?.()}
              >
                <Undo2 className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                size="xs"
                label="Redo (Ctrl+Shift+Z)"
                disabled={!canRedo || !onRedo}
                onClick={() => onRedo?.()}
              >
                <Redo2 className="w-3.5 h-3.5" />
              </IconButton>

              <Button
                size="xs"
                variant="secondary"
                onClick={() => commitGraph(autoLayoutBehaviorGraph(graph), true)}
                title="Auto-arrange nodes topologically"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Auto Layout</span>
              </Button>

              <div
                className="flex items-center border rounded-[var(--yuzu-control-radius)] overflow-hidden"
                style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-surface)' }}
              >
                <IconButton size="xs" label="Zoom Out" onClick={() => setZoom(viewport.zoom - 0.15)}>
                  <Minus className="w-3 h-3" />
                </IconButton>
                <span className="px-1.5 font-mono text-[11px] tabular-nums">
                  {Math.round(viewport.zoom * 100)}%
                </span>
                <IconButton size="xs" label="Zoom In" onClick={() => setZoom(viewport.zoom + 0.15)}>
                  <Plus className="w-3 h-3" />
                </IconButton>
                <IconButton
                  size="xs"
                  label="Reset Viewport"
                  onClick={() => setViewport({ x: 0, y: 0, zoom: 1 })}
                >
                  <Maximize2 className="w-3 h-3" />
                </IconButton>
              </div>

              <IconButton
                size="xs"
                active={showMinimap}
                label="Toggle Minimap"
                onClick={() => setShowMinimap((m) => !m)}
              >
                <MapIcon className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                size="xs"
                active={showLeftLib}
                label="Toggle Node Library"
                onClick={() => setShowLeftLib((v) => !v)}
              >
                <PanelLeft className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                size="xs"
                active={showRightPanel}
                label="Toggle Inspector Panel"
                onClick={() => setShowRightPanel((v) => !v)}
              >
                <PanelRight className="w-3.5 h-3.5" />
              </IconButton>

              <Button
                size="xs"
                variant="secondary"
                onClick={handleGroupSelected}
                title="Group selected nodes"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline">Group</span>
              </Button>
              <Button
                size="xs"
                variant="secondary"
                onClick={handleAddAnnotation}
                title="Add sticky comment note"
              >
                <StickyNote className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline">Note</span>
              </Button>

              {graph.nodes.length > 0 && (
                <select
                  aria-label="Jump to behavior node"
                  value=""
                  onChange={(e) => {
                    const target = graph.nodes.find((n) => n.id === e.target.value);
                    if (target) {
                      setSelectedNodeIds([target.id]);
                      setSelectedEdgeId(null);
                      const cw = canvasSize.width || 800;
                      const ch = canvasSize.height || 500;
                      const zoom = viewport.zoom || 1;
                      setViewport((prev) => ({
                        ...prev,
                        x: Math.round(cw / 2 - (target.x + BEHAVIOR_NODE_WIDTH / 2) * zoom),
                        y: Math.round(ch / 2 - (target.y + computeBehaviorNodeHeight(target) / 2) * zoom),
                      }));
                    }
                  }}
                  className="px-1.5 py-1 border text-[11px] max-w-[125px] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                  style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-surface)' }}
                >
                  <option value="">Jump to node...</option>
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Debugger Controls */}
            <div className="flex items-center gap-1 shrink-0">
              <select
                value={triggerNodeId}
                onChange={(e) => setTriggerNodeId(e.target.value)}
                aria-label="Trigger event node"
                className="px-1.5 py-1 border text-[11px] max-w-[130px] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-surface)' }}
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
                style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-surface)' }}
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
                  style={{ borderColor: 'var(--yuzu-border)' }}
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
                  style={{ borderColor: 'var(--yuzu-border)', color: 'var(--yuzu-red)' }}
                >
                  <Square className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              <IconButton
                size="xs"
                label="Reset Variables & State"
                onClick={() => {
                  sessionRef.current = null;
                  ensureSession(true);
                }}
              >
                <RotateCcw className="w-3 h-3" />
              </IconButton>
              <button
                type="button"
                onClick={() => setDebuggerOpen((d) => !d)}
                className="px-2 py-1 border text-[11px] flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{
                  borderColor: debuggerOpen ? 'var(--yuzu-accent)' : 'var(--yuzu-border)',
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
            data-testid="behavior-canvas"
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('application/x-yuzu-behavior-kind')) e.preventDefault();
            }}
            onDrop={(e) => {
              const kind = e.dataTransfer.getData('application/x-yuzu-behavior-kind') as BehaviorNodeKind;
              if (!kind || !canvasRef.current) return;
              e.preventDefault();
              const world = toWorldCoords(e.clientX, e.clientY);
              addNodeAt(kind, Math.round(world.x - BEHAVIOR_NODE_WIDTH / 2), Math.round(world.y - 20));
            }}
            onMouseDown={(e) => {
              const target = e.target as HTMLElement;
              const isBlankCanvas =
                target === canvasRef.current ||
                target.dataset.canvasBg === 'true' ||
                spacePressed;
              if (!isBlankCanvas) return;

              if (pendingWire) {
                setPendingWire(null);
              }
              if (!spacePressed) {
                setSelectedNodeIds([]);
                setSelectedEdgeId(null);
              }
              panDragRef.current = {
                startMouseX: e.clientX,
                startMouseY: e.clientY,
                origVpX: viewport.x,
                origVpY: viewport.y,
              };
            }}
            className="flex-1 min-w-0 min-h-0 relative overflow-hidden"
            style={{
              cursor: panDragRef.current || spacePressed ? 'grabbing' : pendingWire ? 'crosshair' : 'default',
              backgroundColor: 'var(--yuzu-bg)',
              backgroundImage: 'radial-gradient(circle, var(--yuzu-border) 1px, transparent 1px)',
              backgroundSize: `${Math.round(24 * viewport.zoom)}px ${Math.round(24 * viewport.zoom)}px`,
              backgroundPosition: `${viewport.x}px ${viewport.y}px`,
            }}
          >
            {/* Top-Center Wire Rejection Banner */}
            {wireErrorBanner && (
              <div
                role="alert"
                className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3 py-1.5 border flex items-center gap-2 text-xs shadow-lg rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: 'var(--yuzu-red-soft)',
                  borderColor: 'var(--yuzu-red)',
                  color: 'var(--yuzu-red)',
                }}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{wireErrorBanner}</span>
                <button
                  type="button"
                  onClick={() => setWireErrorBanner(null)}
                  className="underline ml-2 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Top-Left Pending Wire Helper Banner */}
            {pendingWire && (
              <div
                className="absolute top-3 left-3 z-20 px-2.5 py-1 border text-[11px] font-medium shadow-sm rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: 'var(--yuzu-accent-soft)',
                  borderColor: 'var(--yuzu-accent)',
                  color: 'var(--yuzu-text)',
                }}
              >
                Connecting <strong>{pendingWire.sourcePortLabel}</strong> ({pendingWire.sourceType}) output — click or drop on a highlighted input port (Esc to cancel)
              </div>
            )}

            {/* Bottom-Right Selected Wire Quick Actions */}
            {selectedEdgeId && (
              <div
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute bottom-3 right-3 z-20 px-2.5 py-1 border text-[11px] flex items-center gap-2 shadow-sm rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-border-strong)',
                  color: 'var(--yuzu-text)',
                }}
              >
                <span>Wire selected</span>
                <button
                  type="button"
                  onClick={() => {
                    commitGraph({
                      ...graph,
                      edges: graph.edges.filter((ed) => ed.id !== selectedEdgeId),
                    });
                    setSelectedEdgeId(null);
                  }}
                  className="px-1.5 py-0.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-red-soft)', color: 'var(--yuzu-red)' }}
                >
                  Delete Wire
                </button>
              </div>
            )}

            {/* Empty State Helper */}
            {graph.nodes.length === 0 && (
              <div
                data-canvas-bg="true"
                className="absolute inset-0 z-10 flex items-center justify-center p-6 pointer-events-none"
              >
                <div
                  onMouseDown={(e) => e.stopPropagation()}
                  className="border p-6 max-w-md text-center space-y-2.5 pointer-events-auto shadow-lg rounded-[var(--yuzu-modal-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border)' }}
                >
                  <div
                    className="w-11 h-11 mx-auto border flex items-center justify-center rounded-[var(--yuzu-card-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-border)' }}
                  >
                    <Workflow className="w-5 h-5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                  </div>
                  <div className="font-display font-bold text-sm">Empty Behavior Graph</div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Add an Event trigger from the left Node Library, drag output ports to highlighted inputs to connect wires, and drag the background (or hold Space) to pan.
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <Button size="xs" variant="secondary" onClick={() => addNodeAt('event.onClick', 80, 90)}>
                      + On Click
                    </Button>
                    <Button size="xs" variant="primary" onClick={() => addNodeAt('action.showNotification', 380, 90)}>
                      + Show Notification
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Transformed World Layer */}
            <div
              data-canvas-bg="true"
              className={`absolute inset-0 z-0 origin-top-left ${graph.nodes.length === 0 ? 'pointer-events-none' : ''}`}
              style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` }}
            >
              {/* Groups */}
              {graph.groups.map((grp) => (
                <div
                  key={grp.id}
                  onMouseDown={(e) => e.stopPropagation()}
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
                  <div
                    onMouseDown={(e) => {
                      if (e.button !== 0 || spacePressed) return;
                      if ((e.target as HTMLElement).tagName === 'INPUT') return;
                      e.stopPropagation();
                      dragAuxRef.current = {
                        kind: 'group',
                        id: grp.id,
                        origX: grp.x,
                        origY: grp.y,
                        startMouseX: e.clientX,
                        startMouseY: e.clientY,
                        snapshotBeforeDrag: normDoc,
                        moved: false,
                      };
                    }}
                    className="flex items-center justify-between w-full gap-2 cursor-grab active:cursor-grabbing"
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
                      className="bg-transparent font-semibold text-[11px] outline-none flex-1 min-w-0"
                    />
                    <button
                      type="button"
                      onClick={() => commitGraph({ ...graph, groups: graph.groups.filter((g) => g.id !== grp.id) })}
                      className="text-xs leading-none px-1 cursor-pointer"
                      style={{ color: 'var(--yuzu-red)' }}
                      title="Delete group"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}

              {/* Annotations */}
              {graph.annotations.map((ann) => (
                <div
                  key={ann.id}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="absolute border p-2 rounded-[var(--yuzu-control-radius)] shadow-sm"
                  style={{
                    left: ann.x,
                    top: ann.y,
                    width: ann.width || 220,
                    backgroundColor: 'var(--yuzu-surface-alt)',
                    borderColor: 'var(--yuzu-warning)',
                  }}
                >
                  <div
                    onMouseDown={(e) => {
                      if (e.button !== 0 || spacePressed) return;
                      e.stopPropagation();
                      dragAuxRef.current = {
                        kind: 'annotation',
                        id: ann.id,
                        origX: ann.x,
                        origY: ann.y,
                        startMouseX: e.clientX,
                        startMouseY: e.clientY,
                        snapshotBeforeDrag: normDoc,
                        moved: false,
                      };
                    }}
                    className="flex items-center justify-between gap-1 mb-1 cursor-grab active:cursor-grabbing"
                  >
                    <span className="text-[9px] font-mono uppercase font-bold" style={{ color: 'var(--yuzu-warning)' }}>
                      Note
                    </span>
                    <button
                      type="button"
                      onClick={() => commitGraph({ ...graph, annotations: graph.annotations.filter((a) => a.id !== ann.id) })}
                      className="text-xs leading-none px-1 cursor-pointer"
                      title="Delete note"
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

              {/* SVG Edges Layer (matches ConnectionEditorView & PluginStudio) */}
              <svg
                className="overflow-visible pointer-events-none"
                style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1 }}
              >
                {graph.edges.map((edge) => {
                  const sNode = nodeById.get(edge.sourceNodeId);
                  const tNode = nodeById.get(edge.targetNodeId);
                  if (!sNode || !tNode) return null;
                  const srcAnchor = getBehaviorPortAnchorOffset(sNode, edge.sourcePort, 'output');
                  const tgtAnchor = getBehaviorPortAnchorOffset(tNode, edge.targetPort, 'input');
                  const x1 = sNode.x + srcAnchor.dx;
                  const y1 = sNode.y + srcAnchor.dy;
                  const x2 = tNode.x + tgtAnchor.dx;
                  const y2 = tNode.y + tgtAnchor.dy;
                  const dist = Math.max(50, Math.abs(x2 - x1) * 0.5);
                  const d = `M ${x1} ${y1} C ${x1 + dist} ${y1}, ${x2 - dist} ${y2}, ${x2} ${y2}`;

                  const srcMeta = getBehaviorCatalogItem(sNode.kind);
                  const srcPort = srcMeta.outputs.find((p) => p.id === edge.sourcePort);
                  const portColor = getBehaviorPortTypeMeta(srcPort?.type || 'any').color;
                  const isActive = debugSnap.activeEdgeId === edge.id;
                  const isSel = selectedEdgeId === edge.id;
                  const strokeColor = isActive
                    ? 'var(--yuzu-green)'
                    : isSel
                    ? 'var(--yuzu-accent)'
                    : portColor;
                  const midX = (x1 + x2) / 2;
                  const midY = (y1 + y2) / 2;
                  const showLabel = isSel || BRANCH_LABEL_PORTS.has(edge.sourcePort);
                  const labelText = (srcPort?.label || edge.sourcePort).slice(0, 14).toUpperCase();

                  return (
                    <g key={edge.id} className="pointer-events-auto">
                      <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14}
                        className="cursor-pointer"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEdgeId(edge.id);
                          setSelectedNodeIds([]);
                        }}
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={isActive || isSel ? 3.5 : 2.25}
                        strokeDasharray={edge.autoConvert ? '6 4' : undefined}
                        className="pointer-events-none"
                      />
                      {showLabel && (
                        <g transform={`translate(${midX}, ${midY})`} className="pointer-events-none">
                          <rect
                            x={-44}
                            y={-10}
                            width={88}
                            height={20}
                            rx={5}
                            ry={5}
                            fill="var(--yuzu-surface)"
                            stroke={isSel ? 'var(--yuzu-accent)' : 'var(--yuzu-border)'}
                            strokeWidth={1}
                          />
                          <text
                            x={0}
                            y={3.5}
                            textAnchor="middle"
                            fontSize={9.5}
                            fill="var(--yuzu-text)"
                            className="font-mono"
                          >
                            {labelText}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Active Pending Wire Preview */}
                {pendingWire && (
                  <path
                    d={`M ${pendingWire.startX} ${pendingWire.startY} C ${
                      pendingWire.startX + Math.max(45, Math.abs(pendingWire.currX - pendingWire.startX) * 0.45)
                    } ${pendingWire.startY}, ${
                      pendingWire.currX - Math.max(45, Math.abs(pendingWire.currX - pendingWire.startX) * 0.45)
                    } ${pendingWire.currY}, ${pendingWire.currX} ${pendingWire.currY}`}
                    fill="none"
                    stroke={pendingWire.sourceColor}
                    strokeWidth={2.5}
                    strokeDasharray="5 4"
                  />
                )}
              </svg>

              {/* Behavior Node Cards */}
              {graph.nodes.map((node) => {
                const meta = getBehaviorCatalogItem(node.kind);
                const catMeta = getBehaviorCategoryMeta(node.category);
                const rowsCount = Math.max(1, meta.inputs.length, meta.outputs.length);
                const renderedHeight = computeBehaviorNodeHeight(node);
                const isSel = selectedNodeIds.includes(node.id);
                const isActive = debugSnap.activeNodeId === node.id;
                const hasErr = debugSnap.error?.nodeId === node.id;
                const dimmedBySearch = matchedCanvasNodeIds !== null && !matchedCanvasNodeIds.has(node.id);

                return (
                  <div
                    key={node.id}
                    data-testid={`behavior-node-${node.id}`}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setSelectedEdgeId(null);
                      const isMulti = e.shiftKey || e.metaKey || e.ctrlKey;
                      if (isMulti) {
                        setSelectedNodeIds((prev) =>
                          prev.includes(node.id) ? prev.filter((id) => id !== node.id) : [...prev, node.id]
                        );
                      } else if (!selectedNodeIds.includes(node.id)) {
                        setSelectedNodeIds([node.id]);
                      }
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setSelectedNodeIds([node.id]);
                      setSelectedEdgeId(null);
                      setShowRightPanel(true);
                    }}
                    style={{
                      position: 'absolute',
                      left: node.x,
                      top: node.y,
                      width: BEHAVIOR_NODE_WIDTH,
                      minHeight: renderedHeight,
                      backgroundColor: 'var(--yuzu-surface)',
                      borderColor: hasErr
                        ? 'var(--yuzu-red)'
                        : isActive
                        ? 'var(--yuzu-green)'
                        : isSel
                        ? 'var(--yuzu-accent)'
                        : 'var(--yuzu-border-strong)',
                      borderRadius: 'var(--yuzu-card-radius)',
                      opacity: dimmedBySearch ? 0.35 : 1,
                      boxShadow: hasErr
                        ? '0 0 0 2px var(--yuzu-red), var(--yuzu-shadow-elevated)'
                        : isActive
                        ? '0 0 0 2px var(--yuzu-green), var(--yuzu-shadow-elevated)'
                        : isSel
                        ? '0 0 0 2px var(--yuzu-accent-soft), var(--yuzu-shadow-elevated)'
                        : 'var(--yuzu-shadow-card)',
                    }}
                    className="border text-xs transition-shadow"
                  >
                    {/* Draggable Node Header */}
                    <div
                      onMouseDown={(e) => {
                        if (e.button !== 0 || spacePressed) return;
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
                        const dragSet = activeSel.includes(node.id) ? activeSel : [node.id];
                        const positions = new Map(
                          graph.nodes
                            .filter((n) => dragSet.includes(n.id))
                            .map((n) => [n.id, { x: n.x, y: n.y }])
                        );
                        dragNodeRef.current = {
                          positions,
                          startMouseX: e.clientX,
                          startMouseY: e.clientY,
                          snapshotBeforeDrag: normDoc,
                          moved: false,
                        };
                      }}
                      style={{
                        height: BEHAVIOR_NODE_HEADER_HEIGHT,
                        backgroundColor: 'var(--yuzu-header-bg)',
                        borderColor: 'var(--yuzu-hairline)',
                        borderTop: `2.5px solid ${catMeta.color}`,
                        borderTopLeftRadius: 'max(0px, calc(var(--yuzu-card-radius) - 1px))',
                        borderTopRightRadius: 'max(0px, calc(var(--yuzu-card-radius) - 1px))',
                      }}
                      className="px-2.5 border-b flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleBreakpoint(node.id);
                          }}
                          title="Toggle Breakpoint"
                          aria-label={`Toggle breakpoint on ${node.title}`}
                          className="cursor-pointer shrink-0 flex items-center justify-center"
                        >
                          <Circle
                            className="w-2.5 h-2.5"
                            style={{
                              color: node.breakpoint ? 'var(--yuzu-red)' : 'var(--yuzu-text-subtle)',
                              fill: node.breakpoint ? 'var(--yuzu-red)' : 'transparent',
                            }}
                          />
                        </button>
                        {renderCategoryIcon(node.category, catMeta.color)}
                        <span className="font-semibold truncate">{node.title}</span>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <span
                          className="px-1.5 py-0.5 font-mono text-[9px] font-bold rounded-[var(--yuzu-control-radius)]"
                          style={{
                            backgroundColor: 'var(--yuzu-surface-alt)',
                            color: catMeta.color,
                          }}
                        >
                          {catMeta.label}
                        </span>
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            const copy: BehaviorNode = {
                              ...structuredClone(node),
                              id: `bn_${node.kind.replace(/[^a-z0-9]/g, '_')}_${Math.random().toString(36).slice(2, 7)}`,
                              x: node.x + 28,
                              y: node.y + 28,
                            };
                            commitGraph({ ...graph, nodes: [...graph.nodes, copy] });
                            setSelectedNodeIds([copy.id]);
                            setSelectedEdgeId(null);
                          }}
                          title="Duplicate node"
                          aria-label={`Duplicate node ${node.title}`}
                          className="p-0.5 hover:opacity-100 opacity-65 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            commitGraph({
                              ...graph,
                              nodes: graph.nodes.filter((n) => n.id !== node.id),
                              edges: graph.edges.filter(
                                (ed) => ed.sourceNodeId !== node.id && ed.targetNodeId !== node.id
                              ),
                            });
                            setSelectedNodeIds((ids) => ids.filter((id) => id !== node.id));
                          }}
                          title="Delete node"
                          aria-label={`Remove node ${node.title}`}
                          className="p-0.5 hover:opacity-100 opacity-65 cursor-pointer"
                          style={{ color: 'var(--yuzu-red)' }}
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Node Ports Grid (Inputs left, Outputs right) */}
                    <div
                      style={{
                        paddingTop: BEHAVIOR_NODE_BODY_TOP_PAD,
                        paddingBottom: BEHAVIOR_NODE_BOTTOM_PAD,
                      }}
                    >
                      {Array.from({ length: rowsCount }).map((_, rowIdx) => {
                        const inPort = meta.inputs[rowIdx];
                        const outPort = meta.outputs[rowIdx];
                        const inMeta = inPort ? getBehaviorPortTypeMeta(inPort.type) : null;
                        const outMeta = outPort ? getBehaviorPortTypeMeta(outPort.type) : null;

                        const compat =
                          pendingWire && inPort
                            ? pendingWire.sourceNodeId === node.id
                              ? { compatible: false, needsConversion: false }
                              : areBehaviorPortsCompatible(pendingWire.sourceType, inPort.type)
                            : null;
                        const isInCompatible = Boolean(compat?.compatible);
                        const isInIncompatible = Boolean(compat && !compat.compatible);

                        return (
                          <div
                            key={rowIdx}
                            style={{ height: BEHAVIOR_PORT_ROW_HEIGHT }}
                            className="flex items-center justify-between gap-2 relative"
                          >
                            {/* Input Port (Left) */}
                            {inPort && inMeta ? (
                              <button
                                type="button"
                                aria-label={`Input port ${inPort.label} (${inPort.type}) on ${node.title}`}
                                onMouseUp={(e) => {
                                  if (!pendingWire) return;
                                  e.stopPropagation();
                                  handleCompleteWire(node, inPort);
                                }}
                                onClick={(e) => {
                                  if (!pendingWire) return;
                                  e.stopPropagation();
                                  handleCompleteWire(node, inPort);
                                }}
                                onMouseEnter={() => {
                                  const anchor = getBehaviorPortAnchorOffset(node, inPort.id, 'input');
                                  setHoveredPort({
                                    nodeId: node.id,
                                    port: inPort,
                                    direction: 'input',
                                    x: node.x + anchor.dx,
                                    y: node.y + anchor.dy,
                                  });
                                }}
                                onMouseLeave={() => setHoveredPort(null)}
                                className="flex items-center gap-1 min-w-0 text-left pr-1 cursor-pointer group"
                                style={{
                                  opacity: isInIncompatible ? 0.35 : 1,
                                  backgroundColor: isInCompatible ? 'var(--yuzu-green-soft)' : 'transparent',
                                }}
                              >
                                <span
                                  className="w-3 h-3 -ml-1.5 rounded-full border-2 shrink-0 transition-transform group-hover:scale-125"
                                  style={{
                                    backgroundColor: isInCompatible ? '#16A34A' : inMeta.color,
                                    borderColor: isInCompatible ? '#FFFFFF' : 'var(--yuzu-surface)',
                                    boxShadow: isInCompatible ? '0 0 0 2px #16A34A' : undefined,
                                  }}
                                />
                                <span
                                  className="px-1 font-mono text-[9px] font-bold shrink-0 rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: inMeta.color, color: '#fff' }}
                                >
                                  {inMeta.shortTag}
                                </span>
                                <span className="truncate text-[11px]">{inPort.label}</span>
                              </button>
                            ) : (
                              <span />
                            )}

                            {/* Output Port (Right) */}
                            {outPort && outMeta ? (
                              <button
                                type="button"
                                aria-label={`Output port ${outPort.label} (${outPort.type}) on ${node.title}`}
                                onMouseDown={(e) => {
                                  if (e.button !== 0) return;
                                  e.stopPropagation();
                                  const anchor = getBehaviorPortAnchorOffset(node, outPort.id, 'output');
                                  const sx = node.x + anchor.dx;
                                  const sy = node.y + anchor.dy;
                                  setWireErrorBanner(null);
                                  setPendingWire({
                                    sourceNodeId: node.id,
                                    sourcePortId: outPort.id,
                                    sourcePortLabel: `${node.title} (${outPort.label})`,
                                    sourceType: outPort.type,
                                    sourceColor: outMeta.color,
                                    startX: sx,
                                    startY: sy,
                                    currX: sx,
                                    currY: sy,
                                    dragMoved: false,
                                  });
                                }}
                                onMouseEnter={() => {
                                  const anchor = getBehaviorPortAnchorOffset(node, outPort.id, 'output');
                                  setHoveredPort({
                                    nodeId: node.id,
                                    port: outPort,
                                    direction: 'output',
                                    x: node.x + anchor.dx,
                                    y: node.y + anchor.dy,
                                  });
                                }}
                                onMouseLeave={() => setHoveredPort(null)}
                                className="flex items-center gap-1 min-w-0 text-right pl-1 cursor-crosshair group ml-auto"
                              >
                                <span className="truncate text-[11px]">{outPort.label}</span>
                                <span
                                  className="px-1 font-mono text-[9px] font-bold shrink-0 rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: outMeta.color, color: '#fff' }}
                                >
                                  {outMeta.shortTag}
                                </span>
                                <span
                                  className="w-3 h-3 -mr-1.5 rounded-full border-2 shrink-0 transition-transform group-hover:scale-125"
                                  style={{
                                    backgroundColor: outMeta.color,
                                    borderColor: 'var(--yuzu-surface)',
                                  }}
                                />
                              </button>
                            ) : (
                              <span />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Hover Port Tooltip */}
              {hoveredPort && (
                <div
                  className="pointer-events-none absolute z-30 p-2.5 border shadow-lg text-[11px] max-w-xs rounded-[var(--yuzu-control-radius)]"
                  style={{
                    left: hoveredPort.x + 12,
                    top: hoveredPort.y + 12,
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: 'var(--yuzu-border-strong)',
                    color: 'var(--yuzu-text)',
                  }}
                >
                  <div className="font-semibold">
                    {hoveredPort.port.label} ({hoveredPort.direction.toUpperCase()})
                  </div>
                  <div className="font-mono text-[10px]" style={{ color: 'var(--yuzu-accent)' }}>
                    Type: {hoveredPort.port.type}
                  </div>
                  {pendingWire && hoveredPort.direction === 'input' && (() => {
                    const compat =
                      pendingWire.sourceNodeId === hoveredPort.nodeId
                        ? { compatible: false, reason: 'Cannot connect a node to itself.' }
                        : areBehaviorPortsCompatible(pendingWire.sourceType, hoveredPort.port.type);
                    return (
                      <div
                        className="text-[10px] mt-0.5"
                        style={{ color: compat.compatible ? 'var(--yuzu-green)' : 'var(--yuzu-red)' }}
                      >
                        {compat.compatible
                          ? compat.reason || 'Compatible input port — click or drop to link'
                          : compat.reason || 'Incompatible port types'}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Interactive Detailed Minimap */}
            {showMinimap && (
              <div
                ref={minimapRef}
                className="absolute bottom-3 left-3 z-20 border shadow-lg overflow-hidden cursor-crosshair select-none rounded-[var(--yuzu-card-radius)]"
                style={{
                  width: minimapMetrics.minimapWidth,
                  height: minimapMetrics.minimapHeight,
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-border-strong)',
                }}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  minimapDragRef.current = true;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nextVp = minimapPointToCanvasViewport({
                    relX: (e.clientX - rect.left) / Math.max(1, rect.width),
                    relY: (e.clientY - rect.top) / Math.max(1, rect.height),
                    metrics: minimapMetrics,
                    canvasWidth: canvasSize.width,
                    canvasHeight: canvasSize.height,
                    zoom: viewport.zoom || 1,
                  });
                  setViewport((prev) => ({ ...prev, x: nextVp.x, y: nextVp.y }));
                }}
                title="Minimap (click or drag to navigate)"
                aria-label="Minimap (click or drag to navigate)"
              >
                <svg width={minimapMetrics.minimapWidth} height={minimapMetrics.minimapHeight} className="block">
                  <defs>
                    <pattern id="behavior-minimap-grid-dots" width="12" height="12" patternUnits="userSpaceOnUse">
                      <circle cx="1.5" cy="1.5" r="0.8" fill="var(--yuzu-border-strong)" opacity="0.45" />
                    </pattern>
                  </defs>
                  <rect
                    x={0}
                    y={0}
                    width={minimapMetrics.minimapWidth}
                    height={minimapMetrics.minimapHeight}
                    fill="url(#behavior-minimap-grid-dots)"
                  />

                  {/* Mini Edges */}
                  {graph.edges.map((edge) => {
                    const src = nodeById.get(edge.sourceNodeId);
                    const tgt = nodeById.get(edge.targetNodeId);
                    if (!src || !tgt) return null;
                    const srcOff = getBehaviorPortAnchorOffset(src, edge.sourcePort, 'output');
                    const tgtOff = getBehaviorPortAnchorOffset(tgt, edge.targetPort, 'input');
                    const sx =
                      ((src.x + srcOff.dx - minimapMetrics.minX) / minimapMetrics.width) *
                      minimapMetrics.minimapWidth;
                    const sy =
                      ((src.y + srcOff.dy - minimapMetrics.minY) / minimapMetrics.height) *
                      minimapMetrics.minimapHeight;
                    const tx =
                      ((tgt.x + tgtOff.dx - minimapMetrics.minX) / minimapMetrics.width) *
                      minimapMetrics.minimapWidth;
                    const ty =
                      ((tgt.y + tgtOff.dy - minimapMetrics.minY) / minimapMetrics.height) *
                      minimapMetrics.minimapHeight;
                    const ctrl = Math.max(8, Math.abs(tx - sx) * 0.4);
                    const srcPort = getBehaviorCatalogItem(src.kind).outputs.find((p) => p.id === edge.sourcePort);
                    const portColor = getBehaviorPortTypeMeta(srcPort?.type || 'any').color;
                    const isSelected = selectedEdgeId === edge.id;
                    return (
                      <path
                        key={`behavior-mini-edge-${edge.id}`}
                        d={`M ${sx} ${sy} C ${sx + ctrl} ${sy}, ${tx - ctrl} ${ty}, ${tx} ${ty}`}
                        fill="none"
                        stroke={isSelected ? 'var(--yuzu-accent)' : portColor}
                        strokeWidth={isSelected ? 2 : 1.15}
                        opacity={isSelected ? 1 : 0.8}
                      />
                    );
                  })}

                  {/* Mini Node Cards */}
                  {graph.nodes.map((n) => {
                    const nx =
                      ((n.x - minimapMetrics.minX) / minimapMetrics.width) * minimapMetrics.minimapWidth;
                    const ny =
                      ((n.y - minimapMetrics.minY) / minimapMetrics.height) * minimapMetrics.minimapHeight;
                    const nw = Math.max(12, (BEHAVIOR_NODE_WIDTH / minimapMetrics.width) * minimapMetrics.minimapWidth);
                    const nh = Math.max(
                      10,
                      (computeBehaviorNodeHeight(n) / minimapMetrics.height) * minimapMetrics.minimapHeight
                    );
                    const isSelected = selectedNodeIds.includes(n.id);
                    const isActive = debugSnap.activeNodeId === n.id;
                    const hasErr = debugSnap.error?.nodeId === n.id;
                    const catMeta = getBehaviorCategoryMeta(n.category);
                    const meta = getBehaviorCatalogItem(n.kind);

                    return (
                      <g key={`behavior-mini-node-${n.id}`}>
                        <rect
                          x={nx}
                          y={ny}
                          width={nw}
                          height={nh}
                          fill="var(--yuzu-bg)"
                          stroke={
                            hasErr
                              ? 'var(--yuzu-red)'
                              : isActive
                              ? 'var(--yuzu-green)'
                              : isSelected
                              ? 'var(--yuzu-accent)'
                              : 'var(--yuzu-border-strong)'
                          }
                          strokeWidth={isSelected || isActive || hasErr ? 1.5 : 0.75}
                        />
                        <rect x={nx} y={ny} width={nw} height={Math.min(4, nh * 0.28)} fill={catMeta.color} />
                        {nw >= 20 && nh >= 12 && (
                          <text
                            x={nx + 2.5}
                            y={ny + Math.min(11, nh * 0.65)}
                            fontSize={6.5}
                            fontWeight={600}
                            fill="var(--yuzu-text)"
                            style={{ pointerEvents: 'none' }}
                          >
                            {n.title.length > Math.max(3, Math.floor(nw / 4.2))
                              ? `${n.title.slice(0, Math.max(2, Math.floor(nw / 4.2) - 1))}…`
                              : n.title}
                          </text>
                        )}
                        {meta.inputs.slice(0, 4).map((p, idx) => (
                          <circle
                            key={`mini-in-${p.id}`}
                            cx={nx}
                            cy={ny + 5 + ((idx + 1) / (Math.min(4, meta.inputs.length) + 1)) * Math.max(4, nh - 6)}
                            r={1.3}
                            fill={getBehaviorPortTypeMeta(p.type).color}
                          />
                        ))}
                        {meta.outputs.slice(0, 4).map((p, idx) => (
                          <circle
                            key={`mini-out-${p.id}`}
                            cx={nx + nw}
                            cy={ny + 5 + ((idx + 1) / (Math.min(4, meta.outputs.length) + 1)) * Math.max(4, nh - 6)}
                            r={1.3}
                            fill={getBehaviorPortTypeMeta(p.type).color}
                          />
                        ))}
                      </g>
                    );
                  })}

                  {/* Current Viewport Frame */}
                  <rect
                    x={minimapMetrics.viewportRect.x}
                    y={minimapMetrics.viewportRect.y}
                    width={minimapMetrics.viewportRect.width}
                    height={minimapMetrics.viewportRect.height}
                    fill="var(--yuzu-accent)"
                    fillOpacity={0.09}
                    stroke="var(--yuzu-accent)"
                    strokeWidth={1.35}
                  />
                </svg>
                <div
                  className="pointer-events-none absolute bottom-0.5 right-1 px-1 text-[9px] font-mono font-semibold"
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    color: 'var(--yuzu-text-muted)',
                  }}
                >
                  {Math.round((viewport.zoom || 1) * 100)}%
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Node Inspector */}
        {showRightPanel && (
          <aside
            aria-label="Behavior Node Inspector"
            className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l flex flex-col shrink-0 overflow-hidden max-h-72 lg:max-h-none"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div
              className="px-3 py-2 border-b font-semibold text-[11px] uppercase tracking-wider flex items-center justify-between gap-2"
              style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
            >
              <span className="truncate">Node Inspector</span>
              {selectedEdgeId && (
                <button
                  type="button"
                  onClick={() => {
                    commitGraph({ ...graph, edges: graph.edges.filter((e) => e.id !== selectedEdgeId) });
                    setSelectedEdgeId(null);
                  }}
                  className="text-[10px] underline cursor-pointer whitespace-nowrap shrink-0"
                  style={{ color: 'var(--yuzu-red)' }}
                >
                  Delete Wire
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
                          <div
                            className="mt-1.5 p-1.5 border text-[10px] rounded-[var(--yuzu-control-radius)]"
                            style={{ borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-red-soft)' }}
                          >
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
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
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
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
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
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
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
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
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
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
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
        )}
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
                  <div
                    key={bucket.label}
                    className="border p-2 rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <div
                      className="font-sans font-semibold text-[10px] uppercase mb-1.5"
                      style={{ color: 'var(--yuzu-text-muted)' }}
                    >
                      {bucket.label}
                    </div>
                    {Object.keys(bucket.data).length === 0 ? (
                      <div className="opacity-50">(empty)</div>
                    ) : (
                      Object.entries(bucket.data).map(([k, v]) => (
                        <div
                          key={k}
                          className="flex items-center justify-between gap-2 py-0.5 border-b last:border-b-0"
                          style={{ borderColor: 'var(--yuzu-hairline)' }}
                        >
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
                  <div style={{ color: 'var(--yuzu-text-subtle)' }}>
                    Click Run or Step to inspect node execution timing.
                  </div>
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
                        <span
                          className="truncate"
                          style={{ color: h.status === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-text-muted)' }}
                        >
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
                  <div style={{ color: 'var(--yuzu-text-muted)' }}>
                    Click the circle icon on any node header to toggle a breakpoint.
                  </div>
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
                  <div style={{ color: 'var(--yuzu-text-muted)' }}>
                    No runtime errors encountered in the latest Debugger run.
                  </div>
                ) : (
                  <div
                    className="border p-3 space-y-2 rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-red-soft)' }}
                  >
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
