import type { ConnectionNode } from '../types';
import type {
  BehaviorNode,
  BehaviorNodeCategory,
  BehaviorPortType,
} from './types';
import { getBehaviorCatalogItem } from './widgetBehaviorEngine';

export const BEHAVIOR_NODE_WIDTH = 224;
export const BEHAVIOR_NODE_HEADER_HEIGHT = 34;
export const BEHAVIOR_NODE_BODY_TOP_PAD = 8;
export const BEHAVIOR_PORT_ROW_HEIGHT = 24;
export const BEHAVIOR_NODE_BOTTOM_PAD = 10;

export const BEHAVIOR_ZOOM_MIN = 0.3;
export const BEHAVIOR_ZOOM_MAX = 2.2;

export interface BehaviorCategoryVisualMeta {
  category: BehaviorNodeCategory;
  label: string;
  color: string;
}

export interface BehaviorPortTypeVisualMeta {
  type: BehaviorPortType;
  label: string;
  shortTag: string;
  color: string;
}

export const BEHAVIOR_CATEGORY_META: Record<BehaviorNodeCategory, BehaviorCategoryVisualMeta> = {
  event: { category: 'event', label: 'EVENT', color: 'var(--yuzu-accent)' },
  action: { category: 'action', label: 'ACTION', color: '#0369A1' },
  logic: { category: 'logic', label: 'LOGIC', color: '#7C3AED' },
  data: { category: 'data', label: 'DATA', color: '#0891B2' },
  math: { category: 'math', label: 'MATH', color: '#D97706' },
  flow: { category: 'flow', label: 'FLOW', color: '#16A34A' },
};

export const BEHAVIOR_PORT_TYPE_META: Record<BehaviorPortType, BehaviorPortTypeVisualMeta> = {
  flow: { type: 'flow', label: 'Flow', shortTag: 'FLOW', color: '#E11D48' },
  event: { type: 'event', label: 'Event', shortTag: 'EVT', color: '#DC2626' },
  string: { type: 'string', label: 'String', shortTag: 'STR', color: '#0369A1' },
  number: { type: 'number', label: 'Number', shortTag: 'NUM', color: '#7C3AED' },
  boolean: { type: 'boolean', label: 'Boolean', shortTag: 'BOOL', color: '#0D9488' },
  object: { type: 'object', label: 'Object', shortTag: 'OBJ', color: '#B45309' },
  array: { type: 'array', label: 'Array', shortTag: 'ARR', color: '#C2410C' },
  any: { type: 'any', label: 'Any', shortTag: 'ANY', color: '#6B7280' },
};

export function getBehaviorCategoryMeta(category: BehaviorNodeCategory): BehaviorCategoryVisualMeta {
  return BEHAVIOR_CATEGORY_META[category] || BEHAVIOR_CATEGORY_META.action;
}

export function getBehaviorPortTypeMeta(portType: BehaviorPortType): BehaviorPortTypeVisualMeta {
  return BEHAVIOR_PORT_TYPE_META[portType] || BEHAVIOR_PORT_TYPE_META.any;
}

export function computeBehaviorNodeHeight(node: Pick<BehaviorNode, 'kind'>): number {
  const meta = getBehaviorCatalogItem(node.kind);
  const rows = Math.max(1, meta.inputs.length, meta.outputs.length);
  return (
    BEHAVIOR_NODE_HEADER_HEIGHT +
    BEHAVIOR_NODE_BODY_TOP_PAD +
    rows * BEHAVIOR_PORT_ROW_HEIGHT +
    BEHAVIOR_NODE_BOTTOM_PAD
  );
}

export function getBehaviorPortAnchorOffset(
  node: Pick<BehaviorNode, 'kind'>,
  portId: string,
  direction: 'input' | 'output'
): { dx: number; dy: number } {
  const meta = getBehaviorCatalogItem(node.kind);
  const list = direction === 'input' ? meta.inputs : meta.outputs;
  const idx = Math.max(0, list.findIndex((p) => p.id === portId));
  return {
    dx: direction === 'input' ? 0 : BEHAVIOR_NODE_WIDTH,
    dy:
      BEHAVIOR_NODE_HEADER_HEIGHT +
      BEHAVIOR_NODE_BODY_TOP_PAD +
      idx * BEHAVIOR_PORT_ROW_HEIGHT +
      BEHAVIOR_PORT_ROW_HEIGHT / 2,
  };
}

export function clampBehaviorZoom(zoom: number): number {
  return Math.max(BEHAVIOR_ZOOM_MIN, Math.min(BEHAVIOR_ZOOM_MAX, Number(zoom.toFixed(2))));
}

export function computeCursorAnchoredZoomViewport(params: {
  prevViewport: { x: number; y: number; zoom: number };
  nextZoomRaw: number;
  anchorLocalX?: number;
  anchorLocalY?: number;
}): { x: number; y: number; zoom: number } {
  const nextZoom = clampBehaviorZoom(params.nextZoomRaw);
  const { prevViewport, anchorLocalX, anchorLocalY } = params;
  if (anchorLocalX === undefined || anchorLocalY === undefined) {
    return { ...prevViewport, zoom: nextZoom };
  }
  const prevZoom = prevViewport.zoom || 1;
  const worldX = (anchorLocalX - prevViewport.x) / prevZoom;
  const worldY = (anchorLocalY - prevViewport.y) / prevZoom;
  return {
    zoom: nextZoom,
    x: Math.round(anchorLocalX - worldX * nextZoom),
    y: Math.round(anchorLocalY - worldY * nextZoom),
  };
}

export function projectBehaviorNodesForMinimap(nodes: BehaviorNode[]): ConnectionNode[] {
  return nodes.map((n) => ({
    nodeId: n.id,
    kind:
      n.category === 'logic'
        ? 'logic'
        : n.category === 'data' || n.category === 'math'
        ? 'transform'
        : n.category === 'event'
        ? 'widget'
        : 'utility',
    title: n.title,
    x: n.x,
    y: n.y,
    width: BEHAVIOR_NODE_WIDTH,
    height: computeBehaviorNodeHeight(n),
    visible: true,
    ports: [],
    config: {},
  }));
}
