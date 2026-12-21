import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  GitCommitHorizontal,
  HelpCircle,
  Maximize2,
  Minus,
  Play,
  Plus,
  Redo2,
  Rocket,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Undo2,
  Workflow,
} from 'lucide-react';
import { ExtensionIcon, normalizeSafeIconUrl, SELECTABLE_ICONS } from '../IconResolver';
import { Button, IconButton } from '../ui';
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
import type { ConnectionNode } from '../../types';
import {
  computeConnectionMinimapMetrics,
  minimapPointToCanvasViewport,
} from '../../utils/minimap';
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

const PLUGIN_NODE_WIDTH = 216;
const NODE_HEADER_HEIGHT = 34;
const NODE_BODY_TOP_PAD = 8;
const PORT_ROW_HEIGHT = 24;
const NODE_BOTTOM_PAD = 10;

interface PluginPortSpec {
  portId: string;
  name: string;
  direction: 'input' | 'output';
  color: string;
  shortTag: string;
}

interface PendingPluginWireState {
  sourceNodeId: string;
  sourcePort: string;
  sourceColor: string;
  sourceLabel: string;
  startX: number;
  startY: number;
  currX: number;
  currY: number;
  dragMoved: boolean;
}

interface PluginViewport {
  x: number;
  y: number;
  zoom: number;
}

interface PluginHistoryStack {
  past: PluginWorkflowDocument[];
  present: PluginWorkflowDocument;
  future: PluginWorkflowDocument[];
}

function getCategoryMeta(cat: PluginNodeCategory): { label: string; color: string } {
  switch (cat) {
    case 'trigger':
      return { label: 'TRIGGER', color: 'var(--yuzu-accent)' };
    case 'ide-api':
      return { label: 'IDE API', color: '#0891B2' };
    case 'logic':
      return { label: 'LOGIC', color: '#7C3AED' };
    case 'data':
      return { label: 'DATA', color: '#0284C7' };
    case 'network':
      return { label: 'NETWORK', color: '#D97706' };
    case 'output':
      return { label: 'OUTPUT', color: '#16A34A' };
  }
}

function getPluginNodePorts(node: PluginFlowNode): PluginPortSpec[] {
  const ports: PluginPortSpec[] = [];
  if (node.category !== 'trigger') {
    ports.push({
      portId: 'in',
      name: 'In',
      direction: 'input',
      color: '#64748B',
      shortTag: 'IN',
    });
  }
  if (node.kind === 'logic.if-else' || node.kind === 'logic.condition') {
    ports.push(
      {
        portId: 'true',
        name: 'True',
        direction: 'output',
        color: '#16A34A',
        shortTag: 'BOOL',
      },
      {
        portId: 'false',
        name: 'False',
        direction: 'output',
        color: '#DC2626',
        shortTag: 'BOOL',
      }
    );
  } else {
    ports.push({
      portId: 'next',
      name: 'Next',
      direction: 'output',
      color: node.category === 'trigger' ? '#E11D48' : '#0284C7',
      shortTag: node.category === 'trigger' ? 'EV' : 'OUT',
    });
  }
  return ports;
}

function getPluginPortAnchorOffset(
  node: PluginFlowNode,
  portId: string,
  direction: 'input' | 'output'
): { dx: number; dy: number } {
  const ports = getPluginNodePorts(node);
  const list = ports.filter((p) => p.direction === direction);
  const idx = Math.max(0, list.findIndex((p) => p.portId === portId));
  return {
    dx: direction === 'input' ? 0 : PLUGIN_NODE_WIDTH,
    dy: NODE_HEADER_HEIGHT + NODE_BODY_TOP_PAD + idx * PORT_ROW_HEIGHT + PORT_ROW_HEIGHT / 2,
  };
}

function computePluginNodeHeight(node: PluginFlowNode): number {
  const ports = getPluginNodePorts(node);
  const inCount = ports.filter((p) => p.direction === 'input').length;
  const outCount = ports.filter((p) => p.direction === 'output').length;
  const rows = Math.max(1, inCount, outCount);
  return NODE_HEADER_HEIGHT + NODE_BODY_TOP_PAD + rows * PORT_ROW_HEIGHT + NODE_BOTTOM_PAD;
}

function autoLayoutPluginWorkflow(workflow: PluginWorkflowDocument): PluginWorkflowDocument {
  if (workflow.nodes.length === 0) return workflow;
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  const layer = new Map<string, number>();

  for (const n of workflow.nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
    layer.set(n.id, n.category === 'trigger' ? 0 : 0);
  }
  for (const e of workflow.edges) {
    if (!inDegree.has(e.targetNodeId) || !adj.has(e.sourceNodeId)) continue;
    inDegree.set(e.targetNodeId, (inDegree.get(e.targetNodeId) || 0) + 1);
    adj.get(e.sourceNodeId)!.push(e.targetNodeId);
  }

  const queue: string[] = [];
  for (const n of workflow.nodes) {
    if ((inDegree.get(n.id) || 0) === 0) queue.push(n.id);
  }
  const visited = new Set<string>();
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    visited.add(cur);
    const curLayer = layer.get(cur) || 0;
    for (const nxt of adj.get(cur) || []) {
      layer.set(nxt, Math.max(layer.get(nxt) || 0, curLayer + 1));
      const rem = (inDegree.get(nxt) || 1) - 1;
      inDegree.set(nxt, rem);
      if (rem <= 0 && !visited.has(nxt)) {
        queue.push(nxt);
      }
    }
  }

  // Handle cyclic leftovers
  for (const n of workflow.nodes) {
    if (!visited.has(n.id)) {
      layer.set(n.id, Math.max(1, layer.get(n.id) || 1));
    }
  }

  const buckets = new Map<number, PluginFlowNode[]>();
  for (const n of workflow.nodes) {
    const l = layer.get(n.id) || 0;
    if (!buckets.has(l)) buckets.set(l, []);
    buckets.get(l)!.push(n);
  }

  const positioned = new Map<string, { x: number; y: number }>();
  const sortedLayers = Array.from(buckets.keys()).sort((a, b) => a - b);
  for (const l of sortedLayers) {
    const col = buckets.get(l)!;
    col.sort((a, b) => a.y - b.y);
    col.forEach((n, idx) => {
      positioned.set(n.id, {
        x: 70 + l * 280,
        y: 65 + idx * 148,
      });
    });
  }

  return {
    ...workflow,
    nodes: workflow.nodes.map((n) => {
      const p = positioned.get(n.id);
      return p ? { ...n, x: p.x, y: p.y } : n;
    }),
  };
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
  const propWorkflow: PluginWorkflowDocument = useMemo(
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

  const [history, setHistory] = useState<PluginHistoryStack>(() => ({
    past: [],
    present: propWorkflow,
    future: [],
  }));
  const lastProjectIdRef = useRef(project.id);

  useEffect(() => {
    if (lastProjectIdRef.current !== project.id) {
      lastProjectIdRef.current = project.id;
      setHistory({ past: [], present: propWorkflow, future: [] });
      setViewport({ x: 0, y: 0, zoom: 1 });
      setSelectedNodeId(propWorkflow.nodes[0]?.id || null);
      setSelectedEdgeId(null);
      setPendingWire(null);
    } else {
      setHistory((prev) => (prev.present === propWorkflow ? prev : { ...prev, present: propWorkflow }));
    }
  }, [project.id, propWorkflow]);

  const workflow = history.present;

  const [viewport, setViewport] = useState<PluginViewport>({ x: 0, y: 0, zoom: 1 });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(propWorkflow.nodes[0]?.id || null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [pendingWire, setPendingWire] = useState<PendingPluginWireState | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [activeFilePath, setActiveFilePath] = useState<string>(project.manifest.entry || 'plugin.js');
  const [runHistory, setRunHistory] = useState<Array<{ at: string; result: WorkflowRunResult }>>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'node' | 'permissions'>('node');

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 900, height: 520 });
  const minimapDragRef = useRef(false);
  const dragNodeRef = useRef<{
    nodeId: string;
    startMouseX: number;
    startMouseY: number;
    origX: number;
    origY: number;
    snapshotBeforeDrag: PluginWorkflowDocument;
    moved: boolean;
  } | null>(null);
  const panDragRef = useRef<{
    startMouseX: number;
    startMouseY: number;
    origVpX: number;
    origVpY: number;
  } | null>(null);

  const projectRef = useRef(project);
  projectRef.current = project;

  const emitProjectWithWorkflow = useCallback(
    (nextWf: PluginWorkflowDocument) => {
      const curProj = projectRef.current;
      const nextPluginJs = generatePluginSourceFromWorkflow(nextWf, curProj.manifest);
      const nextFiles: Record<string, ExtensionFileEntry> = {
        ...curProj.files,
        [curProj.manifest.entry || 'plugin.js']: {
          path: curProj.manifest.entry || 'plugin.js',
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
        ...curProj,
        pluginWorkflow: nextWf,
        files: nextFiles,
        updatedAt: Date.now(),
      });
    },
    [onChangeProject]
  );

  const commitWorkflow = useCallback(
    (nextWf: PluginWorkflowDocument, recordHistory = true) => {
      if (recordHistory) {
        setHistory((prev) => ({
          past: [...prev.past.slice(-49), prev.present],
          present: nextWf,
          future: [],
        }));
      } else {
        setHistory((prev) => ({ ...prev, present: nextWf }));
      }
      emitProjectWithWorkflow(nextWf);
    },
    [emitProjectWithWorkflow]
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      emitProjectWithWorkflow(previous);
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future.slice(0, 49)],
      };
    });
  }, [emitProjectWithWorkflow]);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      emitProjectWithWorkflow(next);
      return {
        past: [...prev.past.slice(-49), prev.present],
        present: next,
        future: prev.future.slice(1),
      };
    });
  }, [emitProjectWithWorkflow]);

  const toWorldCoords = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - viewport.x) / (viewport.zoom || 1),
        y: (clientY - rect.top - viewport.y) / (viewport.zoom || 1),
      };
    },
    [viewport]
  );

  const setZoom = useCallback((nextZoomRaw: number, anchorClientX?: number, anchorClientY?: number) => {
    const nextZoom = Math.max(0.3, Math.min(2.2, Number(nextZoomRaw.toFixed(2))));
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || anchorClientX === undefined || anchorClientY === undefined) {
      setViewport((prev) => ({ ...prev, zoom: nextZoom }));
      return;
    }
    setViewport((prev) => {
      const prevZoom = prev.zoom || 1;
      const mouseX = anchorClientX - rect.left;
      const mouseY = anchorClientY - rect.top;
      const worldX = (mouseX - prev.x) / prevZoom;
      const worldY = (mouseY - prev.y) / prevZoom;
      return {
        zoom: nextZoom,
        x: Math.round(mouseX - worldX * nextZoom),
        y: Math.round(mouseY - worldY * nextZoom),
      };
    });
  }, []);

  const setZoomRef = useRef(setZoom);
  setZoomRef.current = setZoom;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  // Non-passive wheel zoom anchored to cursor (matches ConnectionEditorView)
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
  }, [workflow.mode]);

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
  }, [workflow.mode]);

  const minimapNodes = useMemo<ConnectionNode[]>(
    () =>
      workflow.nodes.map((n) => ({
        nodeId: n.id,
        kind: n.category === 'logic' ? 'logic' : n.category === 'data' ? 'transform' : n.category === 'trigger' ? 'widget' : 'utility',
        title: n.title,
        x: n.x,
        y: n.y,
        width: PLUGIN_NODE_WIDTH,
        height: computePluginNodeHeight(n),
        visible: true,
        ports: [],
        config: {},
      })),
    [workflow.nodes]
  );

  const nodeById = useMemo(() => new Map(workflow.nodes.map((n) => [n.id, n])), [workflow.nodes]);

  const getMinimapNodeHeight = useCallback(
    (cn: ConnectionNode) => {
      const orig = nodeById.get(cn.nodeId);
      return orig ? computePluginNodeHeight(orig) : 76;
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

  // Global mouse move & up handlers for dragging nodes, panning canvas, minimap drag, and wiring ports
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (dragNodeRef.current) {
        const drag = dragNodeRef.current;
        const zoom = viewport.zoom || 1;
        const dx = (e.clientX - drag.startMouseX) / zoom;
        const dy = (e.clientY - drag.startMouseY) / zoom;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) drag.moved = true;
        const nextWf: PluginWorkflowDocument = {
          ...workflow,
          nodes: workflow.nodes.map((n) =>
            n.id === drag.nodeId
              ? { ...n, x: Math.round(drag.origX + dx), y: Math.round(drag.origY + dy) }
              : n
          ),
        };
        commitWorkflow(nextWf, false);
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
          zoom: viewport.zoom || 1,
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
          setHistory((prev) => ({
            past: [...prev.past.slice(-49), drag.snapshotBeforeDrag],
            present: workflow,
            future: [],
          }));
          emitProjectWithWorkflow(workflow);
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
  }, [
    canvasSize.height,
    canvasSize.width,
    commitWorkflow,
    emitProjectWithWorkflow,
    minimapMetrics,
    pendingWire,
    toWorldCoords,
    viewport.zoom,
    workflow,
  ]);

  // Scoped keyboard shortcuts (Space pan, Esc cancel, Delete/Backspace, Ctrl/Cmd+Z/Y)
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
        setSpacePressed(true);
      }
      if (e.key === 'Escape') {
        if (pendingWire) {
          setPendingWire(null);
          return;
        }
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
        return;
      }
      if (isTypingTarget(e.target)) return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        handleUndo();
      } else if (mod && ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        e.stopPropagation();
        handleRedo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedEdgeId) {
          e.preventDefault();
          commitWorkflow({
            ...workflow,
            edges: workflow.edges.filter((ed) => ed.id !== selectedEdgeId),
          });
          setSelectedEdgeId(null);
        } else if (selectedNodeId) {
          e.preventDefault();
          commitWorkflow({
            ...workflow,
            nodes: workflow.nodes.filter((n) => n.id !== selectedNodeId),
            edges: workflow.edges.filter(
              (ed) => ed.sourceNodeId !== selectedNodeId && ed.targetNodeId !== selectedNodeId
            ),
          });
          setSelectedNodeId(null);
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
  }, [commitWorkflow, handleRedo, handleUndo, pendingWire, selectedEdgeId, selectedNodeId, workflow]);

  const handleAddNode = (entry: (typeof NODE_CATALOG)[number]) => {
    const id = `n_${Math.random().toString(36).slice(2, 7)}`;
    const count = workflow.nodes.length;
    const zoom = viewport.zoom || 1;
    const node: PluginFlowNode = {
      id,
      category: entry.category,
      kind: entry.kind,
      title: entry.title,
      x: Math.round((120 + (count % 4) * 250 - viewport.x) / zoom),
      y: Math.round((80 + Math.floor(count / 4) * 150 - viewport.y) / zoom),
      config: {},
    };
    commitWorkflow({ ...workflow, nodes: [...workflow.nodes, node] });
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
  };

  const handleCompleteWire = (targetNode: PluginFlowNode) => {
    if (!pendingWire) return;
    if (pendingWire.sourceNodeId === targetNode.id) {
      setPendingWire(null);
      return;
    }
    const exists = workflow.edges.some(
      (e) =>
        e.sourceNodeId === pendingWire.sourceNodeId &&
        e.sourcePort === pendingWire.sourcePort &&
        e.targetNodeId === targetNode.id
    );
    if (!exists) {
      const edge: PluginFlowEdge = {
        id: `e_${Math.random().toString(36).slice(2, 7)}`,
        sourceNodeId: pendingWire.sourceNodeId,
        sourcePort: pendingWire.sourcePort,
        targetNodeId: targetNode.id,
        targetPort: 'in',
      };
      commitWorkflow({ ...workflow, edges: [...workflow.edges, edge] });
      setSelectedEdgeId(edge.id);
      setSelectedNodeId(null);
    }
    setPendingWire(null);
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
    <div className="h-full w-full flex flex-col overflow-hidden text-xs select-none">
      {/* Toolbar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Workflow className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
          <span className="font-display font-semibold text-sm truncate">{project.manifest.displayName}</span>
          <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
            v{project.manifest.version} · {workflow.nodes.length} nodes · {workflow.edges.length} links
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
          {workflow.mode !== 'code' && (
            <>
              <IconButton
                size="xs"
                label="Undo (Ctrl+Z)"
                disabled={history.past.length === 0}
                onClick={handleUndo}
              >
                <Undo2 className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                size="xs"
                label="Redo (Ctrl+Shift+Z)"
                disabled={history.future.length === 0}
                onClick={handleRedo}
              >
                <Redo2 className="w-3.5 h-3.5" />
              </IconButton>

              <Button
                size="xs"
                variant="secondary"
                onClick={() => commitWorkflow(autoLayoutPluginWorkflow(workflow), true)}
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
            </>
          )}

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
          className="w-full lg:w-60 border-b lg:border-b-0 lg:border-r overflow-y-auto p-2.5 space-y-3 shrink-0 max-h-52 lg:max-h-none"
          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
            Workflow Nodes
          </div>
          {CATEGORIES.map((cat) => {
            const catMeta = getCategoryMeta(cat.id);
            const catNodes = NODE_CATALOG.filter((n) => n.category === cat.id);
            return (
              <div key={cat.id} className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: catMeta.color }}>
                  {cat.label} ({catNodes.length})
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-1 gap-1">
                  {catNodes.map((n) => (
                    <button
                      key={n.kind}
                      type="button"
                      onClick={() => handleAddNode(n)}
                      className="w-full px-2.5 py-1.5 border text-left text-[11px] flex items-center justify-between gap-1 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
                    >
                      <span className="truncate">{n.title}</span>
                      <Plus className="w-3 h-3 opacity-60 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </aside>

        {/* Center Node Canvas / Code Editor + Bottom Trace */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
            {workflow.mode !== 'code' && (
              <div
                ref={canvasRef}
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
                    setSelectedNodeId(null);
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
                {pendingWire && (
                  <div
                    className="absolute top-3 left-3 z-20 px-2.5 py-1 border text-[11px] font-medium shadow-sm rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: 'var(--yuzu-accent-soft)',
                      borderColor: 'var(--yuzu-accent)',
                      color: 'var(--yuzu-text)',
                    }}
                  >
                    Connecting <strong>{pendingWire.sourceLabel}</strong> output — click or drop on a highlighted input port (Esc to cancel)
                  </div>
                )}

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
                        commitWorkflow({
                          ...workflow,
                          edges: workflow.edges.filter((ed) => ed.id !== selectedEdgeId),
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

                {workflow.nodes.length === 0 && (
                  <div
                    data-canvas-bg="true"
                    className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center pointer-events-none"
                  >
                    <div
                      onMouseDown={(e) => e.stopPropagation()}
                      className="p-5 border max-w-sm space-y-2 pointer-events-auto shadow-lg rounded-[var(--yuzu-card-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border)' }}
                    >
                      <div className="font-display font-bold text-sm">Build Plugin Workflow</div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
                        Pick a Trigger, IDE API, Logic, or Output node from the left palette, drag ports to connect wires, and drag the background (or hold Space) to pan.
                      </p>
                    </div>
                  </div>
                )}

                {/* Transformed World Layer */}
                <div
                  data-canvas-bg="true"
                  className={`absolute inset-0 z-0 origin-top-left ${workflow.nodes.length === 0 ? 'pointer-events-none' : ''}`}
                  style={{
                    transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
                  }}
                >
                  {/* SVG Edges Layer */}
                  <svg
                    className="overflow-visible pointer-events-none"
                    style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1 }}
                  >
                    {workflow.edges.map((edge) => {
                      const src = nodeById.get(edge.sourceNodeId);
                      const dst = nodeById.get(edge.targetNodeId);
                      if (!src || !dst) return null;
                      const srcAnchor = getPluginPortAnchorOffset(src, edge.sourcePort || 'next', 'output');
                      const dstAnchor = getPluginPortAnchorOffset(dst, edge.targetPort || 'in', 'input');
                      const x1 = src.x + srcAnchor.dx;
                      const y1 = src.y + srcAnchor.dy;
                      const x2 = dst.x + dstAnchor.dx;
                      const y2 = dst.y + dstAnchor.dy;
                      const dist = Math.max(50, Math.abs(x2 - x1) * 0.5);
                      const pathD = `M ${x1} ${y1} C ${x1 + dist} ${y1}, ${x2 - dist} ${y2}, ${x2} ${y2}`;

                      const srcPorts = getPluginNodePorts(src);
                      const srcPortSpec = srcPorts.find((p) => p.portId === (edge.sourcePort || 'next'));
                      const isSelected = selectedEdgeId === edge.id;
                      const strokeColor = isSelected
                        ? 'var(--yuzu-accent)'
                        : srcPortSpec?.color || 'var(--yuzu-accent)';
                      const midX = (x1 + x2) / 2;
                      const midY = (y1 + y2) / 2;
                      const showLabel = isSelected || edge.sourcePort === 'true' || edge.sourcePort === 'false';

                      return (
                        <g key={edge.id} className="pointer-events-auto">
                          <path
                            d={pathD}
                            fill="none"
                            stroke="transparent"
                            strokeWidth={14}
                            className="cursor-pointer"
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedEdgeId(edge.id);
                              setSelectedNodeId(null);
                            }}
                          />
                          <path
                            d={pathD}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={isSelected ? 3.5 : 2.25}
                            className="pointer-events-none"
                          />
                          {showLabel && (
                            <g transform={`translate(${midX}, ${midY})`} className="pointer-events-none">
                              <rect
                                x={-32}
                                y={-10}
                                width={64}
                                height={20}
                                rx={5}
                                ry={5}
                                fill="var(--yuzu-surface)"
                                stroke={isSelected ? 'var(--yuzu-accent)' : 'var(--yuzu-border)'}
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
                                {(edge.sourcePort || 'next').toUpperCase()}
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

                  {/* Node Cards */}
                  {workflow.nodes.map((node) => {
                    const ports = getPluginNodePorts(node);
                    const inputs = ports.filter((p) => p.direction === 'input');
                    const outputs = ports.filter((p) => p.direction === 'output');
                    const rowsCount = Math.max(1, inputs.length, outputs.length);
                    const renderedHeight = computePluginNodeHeight(node);
                    const isSel = selectedNodeId === node.id;
                    const catMeta = getCategoryMeta(node.category);

                    return (
                      <div
                        key={node.id}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          setSelectedNodeId(node.id);
                          setSelectedEdgeId(null);
                        }}
                        style={{
                          position: 'absolute',
                          left: node.x,
                          top: node.y,
                          width: PLUGIN_NODE_WIDTH,
                          minHeight: renderedHeight,
                          backgroundColor: 'var(--yuzu-surface)',
                          borderColor: isSel ? 'var(--yuzu-accent)' : 'var(--yuzu-border-strong)',
                          borderRadius: 'var(--yuzu-card-radius)',
                          boxShadow: isSel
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
                            setSelectedNodeId(node.id);
                            setSelectedEdgeId(null);
                            dragNodeRef.current = {
                              nodeId: node.id,
                              startMouseX: e.clientX,
                              startMouseY: e.clientY,
                              origX: node.x,
                              origY: node.y,
                              snapshotBeforeDrag: workflow,
                              moved: false,
                            };
                          }}
                          style={{
                            height: NODE_HEADER_HEIGHT,
                            backgroundColor: 'var(--yuzu-header-bg)',
                            borderColor: 'var(--yuzu-hairline)',
                            borderTop: `2.5px solid ${catMeta.color}`,
                            borderTopLeftRadius: 'max(0px, calc(var(--yuzu-card-radius) - 1px))',
                            borderTopRightRadius: 'max(0px, calc(var(--yuzu-card-radius) - 1px))',
                          }}
                          className="px-2.5 border-b flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Workflow className="w-3.5 h-3.5 shrink-0" style={{ color: catMeta.color }} aria-hidden="true" />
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
                                setSelectedEdgeId(null);
                              }}
                              title="Duplicate node"
                              className="p-0.5 hover:opacity-100 opacity-65 cursor-pointer"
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
                                if (selectedNodeId === node.id) setSelectedNodeId(null);
                              }}
                              title="Delete node"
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
                            paddingTop: NODE_BODY_TOP_PAD,
                            paddingBottom: NODE_BOTTOM_PAD,
                          }}
                        >
                          {Array.from({ length: rowsCount }).map((_, rowIdx) => {
                            const inPort = inputs[rowIdx];
                            const outPort = outputs[rowIdx];
                            const isInCompatible =
                              Boolean(pendingWire && inPort) && pendingWire!.sourceNodeId !== node.id;
                            const isInIncompatible =
                              Boolean(pendingWire && inPort) && pendingWire!.sourceNodeId === node.id;

                            return (
                              <div
                                key={rowIdx}
                                style={{ height: PORT_ROW_HEIGHT }}
                                className="flex items-center justify-between gap-2 relative"
                              >
                                {inPort ? (
                                  <button
                                    type="button"
                                    aria-label={`Input port ${inPort.name} on ${node.title}`}
                                    onMouseUp={(e) => {
                                      if (!pendingWire) return;
                                      e.stopPropagation();
                                      handleCompleteWire(node);
                                    }}
                                    onClick={(e) => {
                                      if (!pendingWire) return;
                                      e.stopPropagation();
                                      handleCompleteWire(node);
                                    }}
                                    className="flex items-center gap-1 min-w-0 text-left pr-1 cursor-pointer group"
                                    style={{
                                      opacity: isInIncompatible ? 0.35 : 1,
                                      backgroundColor: isInCompatible ? 'var(--yuzu-green-soft)' : 'transparent',
                                    }}
                                  >
                                    <span
                                      className="w-3 h-3 -ml-1.5 rounded-full border-2 shrink-0 transition-transform group-hover:scale-125"
                                      style={{
                                        backgroundColor: isInCompatible ? '#16A34A' : inPort.color,
                                        borderColor: isInCompatible ? '#FFFFFF' : 'var(--yuzu-surface)',
                                        boxShadow: isInCompatible ? '0 0 0 2px #16A34A' : undefined,
                                      }}
                                    />
                                    <span
                                      className="px-1 font-mono text-[9px] font-bold shrink-0 rounded-[var(--yuzu-control-radius)]"
                                      style={{ backgroundColor: inPort.color, color: '#fff' }}
                                    >
                                      {inPort.shortTag}
                                    </span>
                                    <span className="truncate text-[11px]">{inPort.name}</span>
                                  </button>
                                ) : (
                                  <span />
                                )}

                                {outPort ? (
                                  <button
                                    type="button"
                                    aria-label={`Output port ${outPort.name} on ${node.title}`}
                                    onMouseDown={(e) => {
                                      if (e.button !== 0) return;
                                      e.stopPropagation();
                                      const anchor = getPluginPortAnchorOffset(node, outPort.portId, 'output');
                                      const sx = node.x + anchor.dx;
                                      const sy = node.y + anchor.dy;
                                      setPendingWire({
                                        sourceNodeId: node.id,
                                        sourcePort: outPort.portId,
                                        sourceColor: outPort.color,
                                        sourceLabel: `${node.title} (${outPort.name})`,
                                        startX: sx,
                                        startY: sy,
                                        currX: sx,
                                        currY: sy,
                                        dragMoved: false,
                                      });
                                    }}
                                    className="flex items-center gap-1 min-w-0 text-right pl-1 cursor-crosshair group ml-auto"
                                  >
                                    <span className="truncate text-[11px]">{outPort.name}</span>
                                    <span
                                      className="px-1 font-mono text-[9px] font-bold shrink-0 rounded-[var(--yuzu-control-radius)]"
                                      style={{ backgroundColor: outPort.color, color: '#fff' }}
                                    >
                                      {outPort.shortTag}
                                    </span>
                                    <span
                                      className="w-3 h-3 -mr-1.5 rounded-full border-2 shrink-0 transition-transform group-hover:scale-125"
                                      style={{
                                        backgroundColor: outPort.color,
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
                </div>

                {/* Interactive Detailed Minimap */}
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
                      <pattern id="plugin-minimap-grid-dots" width="12" height="12" patternUnits="userSpaceOnUse">
                        <circle cx="1.5" cy="1.5" r="0.8" fill="var(--yuzu-border-strong)" opacity="0.45" />
                      </pattern>
                    </defs>
                    <rect
                      x={0}
                      y={0}
                      width={minimapMetrics.minimapWidth}
                      height={minimapMetrics.minimapHeight}
                      fill="url(#plugin-minimap-grid-dots)"
                    />

                    {/* Mini Edges */}
                    {workflow.edges.map((edge) => {
                      const src = nodeById.get(edge.sourceNodeId);
                      const tgt = nodeById.get(edge.targetNodeId);
                      if (!src || !tgt) return null;
                      const srcOff = getPluginPortAnchorOffset(src, edge.sourcePort || 'next', 'output');
                      const tgtOff = getPluginPortAnchorOffset(tgt, edge.targetPort || 'in', 'input');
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
                      const srcPortSpec = getPluginNodePorts(src).find((p) => p.portId === (edge.sourcePort || 'next'));
                      const isSelected = selectedEdgeId === edge.id;
                      return (
                        <path
                          key={`plugin-mini-edge-${edge.id}`}
                          d={`M ${sx} ${sy} C ${sx + ctrl} ${sy}, ${tx - ctrl} ${ty}, ${tx} ${ty}`}
                          fill="none"
                          stroke={isSelected ? 'var(--yuzu-accent)' : srcPortSpec?.color || 'var(--yuzu-accent)'}
                          strokeWidth={isSelected ? 2 : 1.15}
                          opacity={isSelected ? 1 : 0.8}
                        />
                      );
                    })}

                    {/* Mini Node Cards */}
                    {workflow.nodes.map((n) => {
                      const nx =
                        ((n.x - minimapMetrics.minX) / minimapMetrics.width) * minimapMetrics.minimapWidth;
                      const ny =
                        ((n.y - minimapMetrics.minY) / minimapMetrics.height) * minimapMetrics.minimapHeight;
                      const nw = Math.max(12, (PLUGIN_NODE_WIDTH / minimapMetrics.width) * minimapMetrics.minimapWidth);
                      const nh = Math.max(
                        10,
                        (computePluginNodeHeight(n) / minimapMetrics.height) * minimapMetrics.minimapHeight
                      );
                      const isSelected = selectedNodeId === n.id;
                      const catMeta = getCategoryMeta(n.category);
                      const ports = getPluginNodePorts(n);
                      const inPorts = ports.filter((p) => p.direction === 'input');
                      const outPorts = ports.filter((p) => p.direction === 'output');

                      return (
                        <g key={`plugin-mini-node-${n.id}`}>
                          <rect
                            x={nx}
                            y={ny}
                            width={nw}
                            height={nh}
                            fill="var(--yuzu-bg)"
                            stroke={isSelected ? 'var(--yuzu-accent)' : 'var(--yuzu-border-strong)'}
                            strokeWidth={isSelected ? 1.5 : 0.75}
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
                          {inPorts.map((p, idx) => (
                            <circle
                              key={`mini-in-${p.portId}`}
                              cx={nx}
                              cy={ny + 5 + ((idx + 1) / (inPorts.length + 1)) * Math.max(4, nh - 6)}
                              r={1.3}
                              fill={p.color}
                            />
                          ))}
                          {outPorts.map((p, idx) => (
                            <circle
                              key={`mini-out-${p.portId}`}
                              cx={nx + nw}
                              cy={ny + 5 + ((idx + 1) / (outPorts.length + 1)) * Math.max(4, nh - 6)}
                              r={1.3}
                              fill={p.color}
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
