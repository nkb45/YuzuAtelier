import type {
  DataBindingSpec,
  DataTransformStep,
  VisualBuilderDocument,
  VisualComponentType,
  VisualNode,
  VisualNodeResponsiveOverride,
  VisualNodeStyle,
  WidgetBehaviorGraph,
  WidgetBreakpointId,
  WidgetDataSourceDef,
  WidgetResponsiveConfig,
  WidgetStateDef,
  WidgetVariableDef,
  WidgetVariableType,
} from './types';

export const CONTAINER_COMPONENT_TYPES: ReadonlySet<VisualComponentType> = new Set<VisualComponentType>([
  'container',
  'vstack',
  'hstack',
  'stack',
  'grid',
  'flex',
  'scroll-area',
  'overlay',
  'tabs',
]);

export function isContainerComponentType(type: VisualComponentType): boolean {
  return CONTAINER_COMPONENT_TYPES.has(type);
}

export interface NormalizedVisualBuilderDocument extends VisualBuilderDocument {
  version: 3;
  rootStyle: VisualNodeStyle;
  variables: WidgetVariableDef[];
  states: WidgetStateDef[];
  dataSources: WidgetDataSourceDef[];
  behavior: WidgetBehaviorGraph;
  responsiveConfig: WidgetResponsiveConfig;
}

export function normalizeVisualDocument(
  doc?: Partial<VisualBuilderDocument> | null
): NormalizedVisualBuilderDocument {
  const baseInitialState = doc?.initialState && typeof doc.initialState === 'object' ? { ...doc.initialState } : {};
  const existingStates: WidgetStateDef[] = Array.isArray(doc?.states) ? structuredClone(doc.states) : [];
  const stateKeySet = new Set(existingStates.map((s) => s.key));

  // Hydrate initialState entries into structured WidgetStateDef list for v1 backward compatibility
  for (const [key, value] of Object.entries(baseInitialState)) {
    if (!stateKeySet.has(key)) {
      const inferredType: WidgetVariableType =
        typeof value === 'boolean'
          ? 'boolean'
          : typeof value === 'number'
          ? Number.isInteger(value)
            ? 'integer'
            : 'number'
          : Array.isArray(value)
          ? 'array'
          : value === null
          ? 'null'
          : typeof value === 'object'
          ? 'object'
          : 'string';
      existingStates.push({
        id: `state_${key}`,
        key,
        type: inferredType,
        initialValue: value,
        persisted: false,
        emitChangeEvent: true,
        description: 'Migrated from initialState',
      });
      stateKeySet.add(key);
    }
  }

  return {
    version: 3,
    mode: doc?.mode || 'hybrid',
    rootLayout: doc?.rootLayout || 'vstack',
    nodes: Array.isArray(doc?.nodes) ? doc.nodes : [],
    codeOnlyBody: typeof doc?.codeOnlyBody === 'string' ? doc.codeOnlyBody : '',
    initialState: baseInitialState,
    rootStyle: doc?.rootStyle ? { ...doc.rootStyle } : { padding: '12px', gap: '8px' },
    variables: Array.isArray(doc?.variables) ? doc.variables : [],
    states: existingStates,
    dataSources: Array.isArray(doc?.dataSources) ? doc.dataSources : [],
    behavior: {
      nodes: Array.isArray(doc?.behavior?.nodes) ? doc.behavior.nodes : [],
      edges: Array.isArray(doc?.behavior?.edges) ? doc.behavior.edges : [],
      groups: Array.isArray(doc?.behavior?.groups) ? doc.behavior.groups : [],
      annotations: Array.isArray(doc?.behavior?.annotations) ? doc.behavior.annotations : [],
    },
    responsiveConfig: {
      activeBreakpoint: doc?.responsiveConfig?.activeBreakpoint || 'desktop',
      customWidthPx: doc?.responsiveConfig?.customWidthPx || 420,
      tabletMaxPx: doc?.responsiveConfig?.tabletMaxPx || 768,
      mobileMaxPx: doc?.responsiveConfig?.mobileMaxPx || 480,
      rootOverrides: doc?.responsiveConfig?.rootOverrides || {},
    },
  };
}

export function isNodeDescendant(nodes: VisualNode[], potentialAncestorId: string, targetId: string): boolean {
  const findInChildren = (list: VisualNode[]): boolean => {
    for (const item of list) {
      if (item.id === targetId) return true;
      if (item.children && findInChildren(item.children)) return true;
    }
    return false;
  };
  const locateAncestor = (list: VisualNode[]): VisualNode | null => {
    for (const item of list) {
      if (item.id === potentialAncestorId) return item;
      if (item.children) {
        const res = locateAncestor(item.children);
        if (res) return res;
      }
    }
    return null;
  };
  const anc = locateAncestor(nodes);
  if (!anc || !anc.children) return false;
  return findInChildren(anc.children);
}

export function canDropNodeIntoContainer(
  nodes: VisualNode[],
  draggedNodeId: string | null,
  targetContainerId: string | null
): { ok: boolean; reason?: string } {
  if (!targetContainerId) return { ok: true };
  if (draggedNodeId && draggedNodeId === targetContainerId) {
    return { ok: false, reason: 'Cannot drop a container inside itself.' };
  }
  const findNode = (list: VisualNode[]): VisualNode | null => {
    for (const n of list) {
      if (n.id === targetContainerId) return n;
      if (n.children) {
        const f = findNode(n.children);
        if (f) return f;
      }
    }
    return null;
  };
  const target = findNode(nodes);
  if (!target) {
    return { ok: false, reason: 'Target container was not found.' };
  }
  if (!isContainerComponentType(target.type)) {
    return { ok: false, reason: `"${target.label}" (${target.type}) is not a container component.` };
  }
  if (draggedNodeId && isNodeDescendant(nodes, draggedNodeId, targetContainerId)) {
    return { ok: false, reason: 'Cannot move a container into one of its own descendants.' };
  }
  return { ok: true };
}

export function findNodeParent(
  nodes: VisualNode[],
  targetId: string,
  parent: VisualNode | null = null
): { parent: VisualNode | null; index: number } | null {
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].id === targetId) {
      return { parent, index: i };
    }
    if (nodes[i].children) {
      const found = findNodeParent(nodes[i].children!, targetId, nodes[i]);
      if (found) return found;
    }
  }
  return null;
}

export function reparentVisualNode(
  nodes: VisualNode[],
  nodeId: string,
  targetParentId: string | null,
  targetIndex?: number
): { nodes: VisualNode[]; error?: string } {
  const check = canDropNodeIntoContainer(nodes, nodeId, targetParentId);
  if (!check.ok) {
    return { nodes, error: check.reason };
  }

  let extracted: VisualNode | null = null;
  const extract = (list: VisualNode[]): VisualNode[] => {
    const out: VisualNode[] = [];
    for (const n of list) {
      if (n.id === nodeId) {
        extracted = n;
        continue;
      }
      if (n.children) {
        out.push({ ...n, children: extract(n.children) });
      } else {
        out.push(n);
      }
    }
    return out;
  };

  const withoutNode = extract(nodes);
  if (!extracted) return { nodes, error: 'Source node not found.' };

  if (!targetParentId) {
    const next = [...withoutNode];
    const idx = targetIndex !== undefined ? Math.max(0, Math.min(next.length, targetIndex)) : next.length;
    next.splice(idx, 0, extracted);
    return { nodes: next };
  }

  const insertInto = (list: VisualNode[]): VisualNode[] =>
    list.map((n) => {
      if (n.id === targetParentId) {
        const ch = [...(n.children || [])];
        const idx = targetIndex !== undefined ? Math.max(0, Math.min(ch.length, targetIndex)) : ch.length;
        ch.splice(idx, 0, extracted!);
        return { ...n, children: ch };
      }
      if (n.children) {
        return { ...n, children: insertInto(n.children) };
      }
      return n;
    });

  return { nodes: insertInto(withoutNode) };
}

export function groupMultipleNodesIntoContainer(
  nodes: VisualNode[],
  selectedIds: string[],
  containerType: 'container' | 'vstack' | 'hstack' | 'grid' = 'vstack'
): VisualNode[] {
  const idSet = new Set(selectedIds);
  if (idSet.size === 0) return nodes;

  const collected: VisualNode[] = [];
  let insertAtRootIdx = -1;

  const stripSelected = (list: VisualNode[], isRoot: boolean): VisualNode[] => {
    const next: VisualNode[] = [];
    list.forEach((n, idx) => {
      if (idSet.has(n.id)) {
        if (isRoot && insertAtRootIdx < 0) insertAtRootIdx = next.length;
        collected.push(n);
      } else if (n.children) {
        next.push({ ...n, children: stripSelected(n.children, false) });
      } else {
        next.push(n);
      }
      void idx;
    });
    return next;
  };

  const remaining = stripSelected(nodes, true);
  if (collected.length === 0) return nodes;

  const groupNode: VisualNode = {
    id: `node_${containerType}_${Math.random().toString(36).slice(2, 7)}`,
    type: containerType,
    label: containerType === 'hstack' ? 'Horizontal Group' : containerType === 'grid' ? 'Grid Group' : 'Grouped Stack',
    props: {},
    style: {
      padding: '8px',
      gap: '8px',
      direction: containerType === 'hstack' ? 'row' : 'column',
    },
    events: {},
    children: collected,
  };

  const idx = insertAtRootIdx >= 0 ? Math.min(remaining.length, insertAtRootIdx) : remaining.length;
  remaining.splice(idx, 0, groupNode);
  return remaining;
}

export function ungroupContainerNode(nodes: VisualNode[], containerId: string): VisualNode[] {
  const out: VisualNode[] = [];
  for (const n of nodes) {
    if (n.id === containerId && isContainerComponentType(n.type)) {
      if (n.children && n.children.length > 0) {
        out.push(...n.children);
      }
    } else if (n.children) {
      out.push({ ...n, children: ungroupContainerNode(n.children, containerId) });
    } else {
      out.push(n);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Data Variables, Scopes, Transforms & Bindings                      */
/* ------------------------------------------------------------------ */

export function castVariableValue(value: unknown, type: WidgetVariableType): unknown {
  switch (type) {
    case 'string':
      return value === null || value === undefined ? '' : String(value);
    case 'number': {
      const n = Number(value);
      return Number.isFinite(n) ? n : 0;
    }
    case 'integer': {
      const n = parseInt(String(value ?? 0), 10);
      return Number.isFinite(n) ? n : 0;
    }
    case 'boolean':
      if (typeof value === 'string') {
        if (value.toLowerCase() === 'false' || value === '0' || value === '') return false;
      }
      return Boolean(value);
    case 'array':
      if (Array.isArray(value)) return value;
      if (typeof value === 'string') {
        try {
          const parsed = JSON.parse(value);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          return value ? value.split(',').map((s) => s.trim()) : [];
        }
      }
      return value === undefined || value === null ? [] : [value];
    case 'object':
      if (value && typeof value === 'object' && !Array.isArray(value)) return value;
      if (typeof value === 'string') {
        try {
          const parsed = JSON.parse(value);
          if (parsed && typeof parsed === 'object') return parsed;
        } catch {
          return { value };
        }
      }
      return {};
    case 'date':
      if (value instanceof Date) return value.toISOString();
      return typeof value === 'string' && value ? value : new Date().toISOString();
    case 'null':
      return null;
    case 'any':
    default:
      return value;
  }
}

export function checkVariableAccess(
  varDef: WidgetVariableDef,
  actorWidgetId: string,
  operation: 'read' | 'write',
  ownerWidgetId?: string
): { ok: boolean; reason?: string } {
  if (operation === 'write' && varDef.readOnly) {
    return { ok: false, reason: `Variable "${varDef.name}" is read-only.` };
  }
  if (varDef.scope === 'global') {
    const access = varDef.globalAccess || { readable: true, writable: false };
    const isSameWidget = ownerWidgetId && actorWidgetId === ownerWidgetId;
    if (!isSameWidget) {
      if (access.allowedWidgetIds && access.allowedWidgetIds.length > 0) {
        if (!access.allowedWidgetIds.includes(actorWidgetId)) {
          return {
            ok: false,
            reason: `Global variable "${varDef.name}" denies access to widget "${actorWidgetId}".`,
          };
        }
      }
      if (operation === 'read' && !access.readable) {
        return { ok: false, reason: `Global variable "${varDef.name}" is not publicly readable.` };
      }
      if (operation === 'write' && !access.writable) {
        return { ok: false, reason: `Global variable "${varDef.name}" is not writable across widgets.` };
      }
    }
  }
  return { ok: true };
}

export function getPathValue(obj: unknown, path?: string): unknown {
  if (!path || !path.trim()) return obj;
  const segments = path.split('.').map((s) => s.trim()).filter(Boolean);
  let cur: unknown = obj;
  for (const seg of segments) {
    if (cur === null || cur === undefined) return undefined;
    if (Array.isArray(cur)) {
      const idx = Number(seg);
      cur = Number.isInteger(idx) ? cur[idx] : undefined;
    } else if (typeof cur === 'object') {
      cur = (cur as Record<string, unknown>)[seg];
    } else {
      return undefined;
    }
  }
  return cur;
}

export function setPathValue(obj: unknown, path: string, nextValue: unknown): unknown {
  const segments = path.split('.').map((s) => s.trim()).filter(Boolean);
  if (segments.length === 0) return nextValue;
  const root: Record<string, unknown> =
    obj && typeof obj === 'object' && !Array.isArray(obj) ? { ...(obj as Record<string, unknown>) } : {};
  let cur: Record<string, unknown> = root;
  for (let i = 0; i < segments.length - 1; i++) {
    const seg = segments[i];
    const child = cur[seg];
    cur[seg] = child && typeof child === 'object' && !Array.isArray(child) ? { ...(child as Record<string, unknown>) } : {};
    cur = cur[seg] as Record<string, unknown>;
  }
  cur[segments[segments.length - 1]] = nextValue;
  return root;
}

export function applyTransformStep(input: unknown, step: DataTransformStep): unknown {
  if (step.enabled === false) return input;
  const cfg = step.config || {};
  switch (step.op) {
    case 'get-property':
      return getPathValue(input, String(cfg.path || ''));
    case 'filter': {
      if (!Array.isArray(input)) return input;
      const field = String(cfg.field || '');
      const op = String(cfg.operator || 'equals');
      const target = String(cfg.value ?? '');
      return input.filter((item) => {
        const raw = field ? getPathValue(item, field) : item;
        const s = raw === null || raw === undefined ? '' : String(raw);
        if (op === 'equals') return s === target;
        if (op === 'not-equals') return s !== target;
        if (op === 'contains') return s.toLowerCase().includes(target.toLowerCase());
        if (op === 'gt') return Number(raw) > Number(target);
        if (op === 'lt') return Number(raw) < Number(target);
        if (op === 'truthy') return Boolean(raw);
        return true;
      });
    }
    case 'sort': {
      if (!Array.isArray(input)) return input;
      const field = String(cfg.field || '');
      const dir = cfg.direction === 'desc' ? -1 : 1;
      return [...input].sort((a, b) => {
        const va = field ? getPathValue(a, field) : a;
        const vb = field ? getPathValue(b, field) : b;
        if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
        return String(va ?? '').localeCompare(String(vb ?? '')) * dir;
      });
    }
    case 'map': {
      if (!Array.isArray(input)) return input;
      const field = String(cfg.field || '');
      const prefix = cfg.prefix ? String(cfg.prefix) : '';
      return input.map((item) => {
        const v = field ? getPathValue(item, field) : item;
        return prefix ? `${prefix}${String(v ?? '')}` : v;
      });
    }
    case 'array-slice': {
      if (!Array.isArray(input)) return input;
      const start = Number(cfg.start ?? 0);
      const end = cfg.end !== undefined && cfg.end !== '' ? Number(cfg.end) : undefined;
      return input.slice(start, end);
    }
    case 'array-length':
      return Array.isArray(input) ? input.length : typeof input === 'string' ? input.length : 0;
    case 'cast-string':
      return input === null || input === undefined ? '' : String(input);
    case 'cast-number':
      return Number(input) || 0;
    case 'cast-boolean':
      return Boolean(input);
    case 'json-parse':
      if (typeof input === 'string') {
        try {
          return JSON.parse(input);
        } catch {
          return input;
        }
      }
      return input;
    case 'json-stringify':
      try {
        return JSON.stringify(input, null, 2);
      } catch {
        return String(input);
      }
    case 'join':
      return Array.isArray(input) ? input.map((x) => String(x)).join(String(cfg.separator ?? ', ')) : String(input ?? '');
    default:
      return input;
  }
}

export function applyTransformPipeline(input: unknown, steps?: DataTransformStep[]): unknown {
  if (!steps || steps.length === 0) return input;
  let cur = input;
  for (const step of steps) {
    cur = applyTransformStep(cur, step);
  }
  return cur;
}

export interface WidgetRuntimeDataContext {
  state: Record<string, unknown>;
  variables: Record<string, unknown>;
  globalVariables: Record<string, unknown>;
  dataSources: Record<string, unknown>;
}

export function resolveBindingValue(
  spec: DataBindingSpec,
  ctx: WidgetRuntimeDataContext
): unknown {
  let raw: unknown;
  if (spec.sourceKind === 'state') {
    raw = ctx.state[spec.refName];
  } else if (spec.sourceKind === 'variable') {
    raw =
      spec.refName in ctx.variables
        ? ctx.variables[spec.refName]
        : ctx.globalVariables[spec.refName];
  } else if (spec.sourceKind === 'dataSource') {
    raw = ctx.dataSources[spec.refName];
  } else if (spec.sourceKind === 'expression') {
    raw = interpolateWithContext(spec.refName, ctx);
  }
  if (spec.path) {
    raw = getPathValue(raw, spec.path);
  }
  if (raw === undefined || raw === null) {
    return spec.fallback !== undefined ? spec.fallback : raw;
  }
  return raw;
}

export function interpolateWithContext(template: string, ctx: WidgetRuntimeDataContext): string {
  if (typeof template !== 'string') return '';
  return template.replace(/\{\{([^}]+)\}\}/g, (_, expr: string) => {
    const clean = expr.trim();
    if (clean.startsWith('state.')) {
      const v = getPathValue(ctx.state, clean.slice(6));
      return v !== undefined && v !== null ? String(v) : '';
    }
    if (clean.startsWith('var.')) {
      const v = getPathValue({ ...ctx.globalVariables, ...ctx.variables }, clean.slice(4));
      return v !== undefined && v !== null ? String(v) : '';
    }
    if (clean.startsWith('ds.')) {
      const v = getPathValue(ctx.dataSources, clean.slice(3));
      return v !== undefined && v !== null ? String(v) : '';
    }
    if (clean in ctx.state) return String(ctx.state[clean] ?? '');
    if (clean in ctx.variables) return String(ctx.variables[clean] ?? '');
    if (clean in ctx.globalVariables) return String(ctx.globalVariables[clean] ?? '');
    if (clean in ctx.dataSources) return String(ctx.dataSources[clean] ?? '');
    const nestedState = getPathValue(ctx.state, clean);
    if (nestedState !== undefined) return String(nestedState);
    const nestedVar = getPathValue(ctx.variables, clean);
    if (nestedVar !== undefined) return String(nestedVar);
    return '';
  });
}

/* ------------------------------------------------------------------ */
/* Responsive Resolution                                              */
/* ------------------------------------------------------------------ */

export function resolveEffectiveBreakpoint(
  containerWidthPx: number,
  config?: WidgetResponsiveConfig
): WidgetBreakpointId {
  const mobileMax = config?.mobileMaxPx || 480;
  const tabletMax = config?.tabletMaxPx || 768;
  if (containerWidthPx <= mobileMax) return 'mobile';
  if (containerWidthPx <= tabletMax) return 'tablet';
  return 'desktop';
}

export function resolveNodeStyleForBreakpoint(
  node: VisualNode,
  breakpoint: WidgetBreakpointId
): VisualNodeResponsiveOverride {
  const base: VisualNodeResponsiveOverride = { ...node.style };
  if (breakpoint === 'desktop') {
    const desk = node.responsive?.desktop;
    return desk ? { ...base, ...desk } : base;
  }
  const tablet = node.responsive?.tablet || {};
  if (breakpoint === 'tablet') {
    return { ...base, ...tablet };
  }
  const mobile = node.responsive?.mobile || {};
  if (breakpoint === 'mobile') {
    return { ...base, ...tablet, ...mobile };
  }
  const custom = node.responsive?.custom || {};
  return { ...base, ...custom };
}

export function resolveRootLayoutForBreakpoint(
  doc: VisualBuilderDocument,
  breakpoint: WidgetBreakpointId
): {
  layout: VisualBuilderDocument['rootLayout'];
  columns?: number;
  gap?: string;
  padding?: string;
} {
  const ov = doc.responsiveConfig?.rootOverrides?.[breakpoint];
  return {
    layout: ov?.layout || doc.rootLayout,
    columns: ov?.columns,
    gap: ov?.gap || doc.rootStyle?.gap || '8px',
    padding: ov?.padding || doc.rootStyle?.padding || '10px',
  };
}
