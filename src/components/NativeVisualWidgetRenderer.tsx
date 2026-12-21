import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExtensionHostBridge } from '../extensions/runtimeHost';
import type { SandboxThemeSnapshot } from '../extensions/sandboxFrame';
import type {
  BehaviorNode,
  DataTransformStep,
  InstalledExtensionRecord,
  VisualNode,
  VisualNodeStyle,
  WidgetBreakpointId,
} from '../extensions/types';
import { normalizeVisualDocument } from '../extensions/widgetStudioModel';
import { ExtensionIcon } from './IconResolver';

export interface NativeVisualWidgetRendererProps {
  extension: InstalledExtensionRecord;
  theme: SandboxThemeSnapshot;
  initialState?: Record<string, unknown>;
  allowNetwork?: boolean;
  forcedBreakpoint?: WidgetBreakpointId;
  bridge?: ExtensionHostBridge;
  onStateTelemetry?: (snapshot: {
    state: Record<string, unknown>;
    variables: {
      local: Record<string, unknown>;
      widget: Record<string, unknown>;
      global: Record<string, unknown>;
    };
    dataSources: Record<string, unknown>;
  }) => void;
}

function getPath(obj: unknown, path?: string): unknown {
  if (!path) return obj;
  const parts = String(path).split('.').filter(Boolean);
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function applyTransforms(input: unknown, steps?: DataTransformStep[]): unknown {
  if (!Array.isArray(steps) || steps.length === 0) return input;
  let cur: unknown = input;
  for (const st of steps) {
    if (st.enabled === false) continue;
    const c = st.config || {};
    if (st.op === 'get-property') {
      cur = getPath(cur, typeof c.path === 'string' ? c.path : undefined);
    } else if (st.op === 'filter' && Array.isArray(cur)) {
      const field = typeof c.field === 'string' ? c.field : '';
      const op = typeof c.operator === 'string' ? c.operator : '';
      const value = c.value;
      cur = cur.filter((it) => {
        const val = field ? getPath(it, field) : it;
        if (op === 'equals') return String(val) === String(value);
        if (op === 'contains') {
          return String(val || '').toLowerCase().includes(String(value || '').toLowerCase());
        }
        return Boolean(val);
      });
    } else if (st.op === 'sort' && Array.isArray(cur)) {
      const dir = c.direction === 'desc' ? -1 : 1;
      const field = typeof c.field === 'string' ? c.field : '';
      cur = [...cur].sort((a, b) => {
        const va = field ? getPath(a, field) : a;
        const vb = field ? getPath(b, field) : b;
        return String(va ?? '').localeCompare(String(vb ?? '')) * dir;
      });
    } else if (st.op === 'map' && Array.isArray(cur)) {
      const field = typeof c.field === 'string' ? c.field : '';
      const prefix = typeof c.prefix === 'string' ? c.prefix : '';
      cur = cur.map((it) => `${prefix}${String(field ? getPath(it, field) : it)}`);
    } else if (st.op === 'array-length') {
      cur = Array.isArray(cur) ? cur.length : 0;
    } else if (st.op === 'cast-string') {
      cur = cur == null ? '' : String(cur);
    } else if (st.op === 'cast-number') {
      cur = Number(cur) || 0;
    } else if (st.op === 'cast-boolean') {
      cur = Boolean(cur);
    } else if (st.op === 'join' && Array.isArray(cur)) {
      cur = cur.join(typeof c.separator === 'string' ? c.separator : ', ');
    }
  }
  return cur;
}

function toSafeCssStyle(style?: VisualNodeStyle): React.CSSProperties {
  if (!style) return {};
  if (style.hidden) return { display: 'none' };
  const out: React.CSSProperties = {};
  if (style.backgroundColor) out.backgroundColor = style.backgroundColor;
  if (style.color) out.color = style.color;
  if (style.borderColor) out.borderColor = style.borderColor;
  if (style.borderWidth) out.borderWidth = style.borderWidth;
  if (style.borderStyle) out.borderStyle = style.borderStyle;
  if (style.borderRadius) out.borderRadius = style.borderRadius;
  if (style.padding) out.padding = style.padding;
  if (style.margin) out.margin = style.margin;
  if (style.gap) out.gap = style.gap;
  if (style.fontSize) out.fontSize = style.fontSize;
  if (style.fontWeight) out.fontWeight = style.fontWeight;
  if (style.textAlign) out.textAlign = style.textAlign;
  if (style.opacity !== undefined) out.opacity = style.opacity;
  if (style.width) out.width = style.width;
  if (style.height) out.height = style.height;
  if (style.maxHeight) out.maxHeight = style.maxHeight;
  if (style.overflow) out.overflow = style.overflow;
  if (style.columns) out.gridTemplateColumns = `repeat(${style.columns}, minmax(0, 1fr))`;
  if (style.direction) out.flexDirection = style.direction;
  if (style.align) out.alignItems = style.align;
  if (style.justify) {
    out.justifyContent =
      style.justify === 'between'
        ? 'space-between'
        : style.justify === 'around'
        ? 'space-around'
        : style.justify;
  }
  if (style.order !== undefined) out.order = style.order;
  return out;
}

function isSafeMediaSrc(src: unknown, mediaType: 'image' | 'video', allowNetwork: boolean): string | null {
  if (typeof src !== 'string' || !src) return null;
  const isRelative = src.startsWith('/') && !src.startsWith('//');
  const isLocalData =
    mediaType === 'image'
      ? /^data:image\//i.test(src) || /^blob:/i.test(src)
      : /^data:video\//i.test(src) || /^blob:/i.test(src);
  const isRemoteHttps = /^https:/i.test(src);
  if (isLocalData || isRelative || (allowNetwork && isRemoteHttps)) {
    return src;
  }
  return null;
}

/**
 * Pure React renderer matching sandboxFrame.ts layout, CSS tokens, and behavior semantics.
 * Runs entirely without iframes, inline scripts, or eval, so adblockers and strict CSP
 * never turn community widget previews blank.
 */
export function NativeVisualWidgetRenderer({
  extension,
  theme,
  initialState,
  allowNetwork = false,
  forcedBreakpoint,
  bridge,
  onStateTelemetry,
}: NativeVisualWidgetRendererProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState(640);

  const normDoc = useMemo(
    () => normalizeVisualDocument(extension.visualWidget),
    [extension.visualWidget]
  );

  const initialData = useMemo(() => {
    const state: Record<string, unknown> = {
      ...(normDoc.initialState || {}),
      ...(initialState || {}),
    };
    for (const st of normDoc.states || []) {
      if (!(st.key in state) && st.initialValue !== undefined) {
        state[st.key] = st.initialValue;
      }
    }
    const localVars: Record<string, unknown> = {};
    const widgetVars: Record<string, unknown> = {};
    const globalVars: Record<string, unknown> = {};
    for (const v of normDoc.variables || []) {
      if (v.scope === 'local') localVars[v.name] = v.initialValue;
      else if (v.scope === 'widget') widgetVars[v.name] = v.initialValue;
      else globalVars[v.name] = v.initialValue;
    }
    const dataSources: Record<string, unknown> = {};
    for (const ds of normDoc.dataSources || []) {
      if (ds.kind === 'json' && ds.config?.jsonText) {
        try {
          dataSources[ds.name] = applyTransforms(JSON.parse(ds.config.jsonText), ds.transforms);
        } catch {
          // ignore malformed sample JSON
        }
      } else if (ds.config?.fallbackValue !== undefined) {
        dataSources[ds.name] = ds.config.fallbackValue;
      }
    }
    return { state, localVars, widgetVars, globalVars, dataSources };
  }, [normDoc, initialState]);

  const [state, setState] = useState<Record<string, unknown>>(initialData.state);
  const [localVars, setLocalVars] = useState<Record<string, unknown>>(initialData.localVars);
  const [widgetVars, setWidgetVars] = useState<Record<string, unknown>>(initialData.widgetVars);
  const [globalVars, setGlobalVars] = useState<Record<string, unknown>>(initialData.globalVars);
  const [dataSources] = useState<Record<string, unknown>>(initialData.dataSources);
  const [uiOverrides, setUiOverrides] = useState<
    Record<string, { hidden?: boolean; text?: string; value?: unknown; stylePatch?: Record<string, unknown> }>
  >({});
  const [accordionOpenMap, setAccordionOpenMap] = useState<Record<string, boolean>>({});
  const [popoverOpenMap, setPopoverOpenMap] = useState<Record<string, boolean>>({});
  const [contextMenuOpenMap, setContextMenuOpenMap] = useState<Record<string, boolean>>({});
  const [openModalId, setOpenModalId] = useState<string | null>(null);

  useEffect(() => {
    setState(initialData.state);
    setLocalVars(initialData.localVars);
    setWidgetVars(initialData.widgetVars);
    setGlobalVars(initialData.globalVars);
    setUiOverrides({});
    setOpenModalId(null);
  }, [extension.id, initialData]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    setMeasuredWidth(el.clientWidth || 640);
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (typeof w === 'number' && w > 0) setMeasuredWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const stateRef = useRef(state);
  stateRef.current = state;
  const varsRef = useRef({ local: localVars, widget: widgetVars, global: globalVars });
  varsRef.current = { local: localVars, widget: widgetVars, global: globalVars };

  useEffect(() => {
    onStateTelemetry?.({
      state,
      variables: { local: localVars, widget: widgetVars, global: globalVars },
      dataSources,
    });
  }, [state, localVars, widgetVars, globalVars, dataSources, onStateTelemetry]);

  const activeBp: WidgetBreakpointId = useMemo(() => {
    if (forcedBreakpoint) return forcedBreakpoint;
    const rc = normDoc.responsiveConfig || {};
    if (measuredWidth <= (rc.mobileMaxPx || 480)) return 'mobile';
    if (measuredWidth <= (rc.tabletMaxPx || 768)) return 'tablet';
    return 'desktop';
  }, [forcedBreakpoint, measuredWidth, normDoc.responsiveConfig]);

  const readVar = useCallback((name: string): unknown => {
    if (name in varsRef.current.local) return varsRef.current.local[name];
    if (name in varsRef.current.widget) return varsRef.current.widget[name];
    if (name in varsRef.current.global) return varsRef.current.global[name];
    return undefined;
  }, []);

  const writeVar = useCallback(
    (name: string, val: unknown) => {
      const def = (normDoc.variables || []).find((v) => v.name === name);
      if (def?.readOnly) return;
      if (def?.scope === 'widget') setWidgetVars((prev) => ({ ...prev, [name]: val }));
      else if (def?.scope === 'global') setGlobalVars((prev) => ({ ...prev, [name]: val }));
      else setLocalVars((prev) => ({ ...prev, [name]: val }));
    },
    [normDoc.variables]
  );

  const renderInterp = useCallback(
    (str: unknown): string => {
      if (typeof str !== 'string') return '';
      return str.replace(/\{\{([^}]+)\}\}/g, (_, rawKey: string) => {
        const k = rawKey.trim();
        if (k.startsWith('state.')) {
          const v = getPath(stateRef.current, k.slice(6));
          return v !== undefined ? String(v) : '';
        }
        if (k.startsWith('var.')) {
          const v = readVar(k.slice(4));
          return v !== undefined ? String(v) : '';
        }
        if (k.startsWith('ds.')) {
          const v = getPath(dataSources, k.slice(3));
          return v !== undefined ? String(v) : '';
        }
        if (stateRef.current[k] !== undefined) return String(stateRef.current[k]);
        const rv = readVar(k);
        if (rv !== undefined) return String(rv);
        if (dataSources[k] !== undefined) return String(dataSources[k]);
        return '';
      });
    },
    [dataSources, readVar]
  );

  const resolveBoundValue = useCallback(
    (node: VisualNode, propPath: string): unknown => {
      const b = node.bindings?.[propPath];
      if (!b) return undefined;
      let raw: unknown;
      if (b.sourceKind === 'state') raw = state[b.refName];
      else if (b.sourceKind === 'variable') raw = readVar(b.refName);
      else if (b.sourceKind === 'dataSource') raw = dataSources[b.refName];
      else if (b.sourceKind === 'expression') raw = renderInterp(b.refName);
      if (b.path) raw = getPath(raw, b.path);
      return raw === undefined || raw === null ? b.fallback : raw;
    },
    [state, dataSources, readVar, renderInterp]
  );

  const behaviorGraph = normDoc.behavior || { nodes: [], edges: [] };
  const behaviorNodeMap = useMemo(
    () => new Map<string, BehaviorNode>((behaviorGraph.nodes || []).map((n) => [n.id, n])),
    [behaviorGraph.nodes]
  );

  const runBehaviorNode = useCallback(
    async (nodeId: string, payload: unknown, stepState: { count: number; outputs: Record<string, unknown> }) => {
      if (stepState.count++ > 120) return;
      const bNode = behaviorNodeMap.get(nodeId);
      if (!bNode) return;
      const cfg = (bNode.config || {}) as Record<string, unknown>;
      const outEdges = (behaviorGraph.edges || []).filter((e) => e.sourceNodeId === nodeId);
      const inEdges = (behaviorGraph.edges || []).filter((e) => e.targetNodeId === nodeId);

      const evalPure = (pn: BehaviorNode): Record<string, unknown> => {
        const pc = (pn.config || {}) as Record<string, unknown>;
        const res: Record<string, unknown> = {};
        if (pn.kind === 'data.getVariable') res.value = readVar(String(pc.variableName || ''));
        else if (pn.kind === 'data.getState') res.value = stateRef.current[String(pc.stateKey || '')];
        else if (pn.kind === 'math.add') res.result = Number(pc.literalA || 0) + Number(pc.literalB || 0);
        else if (pn.kind === 'math.subtract') res.result = Number(pc.literalA || 0) - Number(pc.literalB || 0);
        else if (pn.kind === 'math.multiply') res.result = Number(pc.literalA || 1) * Number(pc.literalB || 1);
        else if (pn.kind === 'logic.isEmpty') res.result = !pc.value;
        else if (pn.kind === 'logic.isNull') res.result = pc.value == null;
        return res;
      };

      const readInVal = (portId: string, fallback: unknown): unknown => {
        const edge = inEdges.find((e) => e.targetPort === portId);
        if (!edge) return fallback;
        const cached = stepState.outputs[`${edge.sourceNodeId}:${edge.sourcePort}`];
        if (cached !== undefined) return cached;
        const srcNode = behaviorNodeMap.get(edge.sourceNodeId);
        if (!srcNode) return fallback;
        return evalPure(srcNode)[edge.sourcePort] ?? fallback;
      };

      const targetId = typeof cfg.targetComponentId === 'string' ? cfg.targetComponentId : '';
      let nextPort = 'out';

      if (bNode.kind.startsWith('event.')) {
        stepState.outputs[`${bNode.id}:event`] = payload;
        stepState.outputs[`${bNode.id}:value`] = payload;
        stepState.outputs[`${bNode.id}:payload`] = payload;
      } else if (bNode.kind === 'action.show' && targetId) {
        setUiOverrides((p) => ({ ...p, [targetId]: { ...p[targetId], hidden: false } }));
      } else if (bNode.kind === 'action.hide' && targetId) {
        setUiOverrides((p) => ({ ...p, [targetId]: { ...p[targetId], hidden: true } }));
      } else if (bNode.kind === 'action.toggleVisibility' && targetId) {
        setUiOverrides((p) => ({
          ...p,
          [targetId]: { ...p[targetId], hidden: !Boolean(p[targetId]?.hidden) },
        }));
      } else if (bNode.kind === 'action.updateText' && targetId) {
        const txt = renderInterp(String(readInVal('text', cfg.text || '')));
        setUiOverrides((p) => ({ ...p, [targetId]: { ...p[targetId], text: txt } }));
      } else if (bNode.kind === 'action.updateValue') {
        const val = readInVal('value', cfg.value);
        if (typeof cfg.stateKey === 'string' && cfg.stateKey) {
          setState((p) => ({ ...p, [cfg.stateKey as string]: val }));
        }
        if (targetId) {
          setUiOverrides((p) => ({ ...p, [targetId]: { ...p[targetId], value: val } }));
        }
      } else if (bNode.kind === 'action.changeStyle' && targetId) {
        const prop = typeof cfg.property === 'string' ? cfg.property : 'backgroundColor';
        const val = readInVal('value', cfg.value);
        setUiOverrides((p) => ({
          ...p,
          [targetId]: {
            ...p[targetId],
            stylePatch: { ...(p[targetId]?.stylePatch || {}), [prop]: val },
          },
        }));
      } else if (bNode.kind === 'action.navigate' && targetId && typeof cfg.tabName === 'string') {
        setState((p) => ({ ...p, [`__tab_${targetId}`]: cfg.tabName }));
      } else if (bNode.kind === 'action.showNotification') {
        const kind = cfg.kind === 'err' || cfg.kind === 'warn' ? cfg.kind : 'ok';
        bridge?.notify?.(kind, renderInterp(String(readInVal('message', cfg.message || 'Done'))));
      } else if (bNode.kind === 'data.setVariable' && typeof cfg.variableName === 'string') {
        writeVar(cfg.variableName, readInVal('value', cfg.value));
      } else if (bNode.kind === 'data.setState' && typeof cfg.stateKey === 'string') {
        const val = readInVal('value', cfg.value);
        setState((p) => ({ ...p, [cfg.stateKey as string]: val }));
      } else if (bNode.kind === 'logic.compare') {
        const lv = readInVal('a', cfg.literalA);
        const rv = readInVal('b', cfg.literalB);
        const op = String(cfg.operator || '==');
        const ln = Number(lv);
        const rn = Number(rv);
        const matched =
          op === '!=' ? String(lv ?? '') !== String(rv ?? '')
          : op === '>' ? ln > rn
          : op === '>=' ? ln >= rn
          : op === '<' ? ln < rn
          : op === '<=' ? ln <= rn
          : op === 'contains' ? String(lv ?? '').includes(String(rv ?? ''))
          : String(lv ?? '') === String(rv ?? '');
        stepState.outputs[`${bNode.id}:result`] = matched;
        nextPort = matched ? 'true' : 'false';
      } else if (bNode.kind === 'flow.delay') {
        await new Promise((r) => setTimeout(r, Math.min(2000, Number(cfg.ms || 200))));
      } else if (bNode.kind === 'flow.sequence') {
        for (const p of ['step1', 'step2', 'step3']) {
          for (const e of outEdges.filter((x) => x.sourcePort === p)) {
            await runBehaviorNode(e.targetNodeId, payload, stepState);
          }
        }
        return;
      }

      for (const e of outEdges.filter((x) => x.sourcePort === nextPort)) {
        await runBehaviorNode(e.targetNodeId, payload, stepState);
      }
    },
    [behaviorNodeMap, behaviorGraph.edges, bridge, readVar, renderInterp, writeVar]
  );

  const fireBehaviorKind = useCallback(
    (kind: string, predicate: ((n: BehaviorNode) => boolean) | null, payload: unknown) => {
      for (const bn of behaviorGraph.nodes || []) {
        if (bn.kind === kind && (!predicate || predicate(bn))) {
          void runBehaviorNode(bn.id, payload, { count: 0, outputs: {} });
        }
      }
    },
    [behaviorGraph.nodes, runBehaviorNode]
  );

  const handleNodeClick = useCallback(
    (node: VisualNode) => {
      const ev = node.events || {};
      if (ev.behaviorTriggers?.onClick) {
        void runBehaviorNode(ev.behaviorTriggers.onClick, { nodeId: node.id }, { count: 0, outputs: {} });
      }
      fireBehaviorKind(
        'event.onClick',
        (bn) => !bn.config || !bn.config.targetComponentId || bn.config.targetComponentId === node.id,
        { nodeId: node.id }
      );
      if (ev.onClickAction === 'notify') {
        bridge?.notify?.('ok', renderInterp(ev.actionParam || `Clicked ${node.label}`));
      } else if (ev.onClickAction === 'increment-state') {
        const key = ev.actionParam || 'count';
        setState((prev) => ({ ...prev, [key]: (Number(prev[key]) || 0) + 1 }));
      } else if (ev.onClickAction === 'open-modal') {
        setOpenModalId(ev.actionParam || '__modal');
      } else if (ev.onClickAction === 'emit-port') {
        bridge?.emitWidgetPort?.(extension.id, ev.actionParam || 'output', stateRef.current);
      } else if (ev.onClickAction === 'run-code') {
        bridge?.notify?.('ok', 'Full code execution requires the isolated sandbox runtime.');
      }
    },
    [bridge, extension.id, fireBehaviorKind, renderInterp, runBehaviorNode]
  );

  const resolveStyle = useCallback(
    (node: VisualNode): VisualNodeStyle => {
      const base: VisualNodeStyle = { ...(node.style || {}) };
      if (activeBp === 'tablet' && node.responsive?.tablet) {
        Object.assign(base, node.responsive.tablet);
      } else if (activeBp === 'mobile') {
        if (node.responsive?.tablet) Object.assign(base, node.responsive.tablet);
        if (node.responsive?.mobile) Object.assign(base, node.responsive.mobile);
      } else if (activeBp === 'custom' && node.responsive?.custom) {
        Object.assign(base, node.responsive.custom);
      }
      const ov = uiOverrides[node.id];
      if (ov?.stylePatch) Object.assign(base, ov.stylePatch);
      if (ov?.hidden !== undefined) base.hidden = ov.hidden;
      return base;
    },
    [activeBp, uiOverrides]
  );

  const themeVars = useMemo(
    () =>
      ({
        '--yuzu-bg': theme.background,
        '--yuzu-surface': theme.surface,
        '--yuzu-surface-alt': theme.surfaceAlt,
        '--yuzu-header-bg': theme.headerBg || theme.surfaceAlt,
        '--yuzu-border': theme.border,
        '--yuzu-border-strong': theme.borderStrong || theme.border,
        '--yuzu-text': theme.text,
        '--yuzu-text-muted': theme.textMuted,
        '--yuzu-text-subtle': theme.textSubtle || theme.textMuted,
        '--yuzu-accent': theme.accent,
        '--yuzu-accent-soft': theme.accentSoft || 'rgba(217, 119, 6, 0.14)',
        '--yuzu-accent-text': theme.accentText,
        '--yuzu-green': theme.green,
        '--yuzu-red': theme.red,
        '--yuzu-warning': theme.warning || theme.accent,
        '--yuzu-editor-bg': theme.editorBg || theme.surface,
        '--yuzu-terminal-bg': theme.terminalBg || '#141413',
        '--yuzu-terminal-text': theme.terminalText || '#e7e5e4',
        '--yuzu-control-radius': theme.controlRadius || '0px',
        '--yuzu-card-radius': theme.cardRadius || '0px',
        '--yuzu-font-sans': theme.fontSans || "'DM Sans', system-ui, -apple-system, sans-serif",
        '--yuzu-font-mono': theme.fontMono || "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
        color: theme.text,
        fontFamily: theme.fontSans || "'DM Sans', system-ui, -apple-system, sans-serif",
        fontSize: '12px',
        lineHeight: '1.45',
      }) as React.CSSProperties,
    [theme]
  );

  const renderNode = (node: VisualNode): React.ReactNode => {
    const p = node.props || {};
    const stateKey = p.stateKey || node.events?.onChangeStateKey || '';
    const ov = uiOverrides[node.id] || {};
    const boundText = resolveBoundValue(node, 'props.text');
    const resolvedText =
      ov.text !== undefined
        ? ov.text
        : boundText !== undefined
        ? String(boundText)
        : renderInterp(p.text || node.label);
    const css = toSafeCssStyle(resolveStyle(node));
    const controlRadius = 'var(--yuzu-control-radius)';

    const btnBaseStyle: React.CSSProperties = {
      padding: '6px 10px',
      border: '1px solid var(--yuzu-border)',
      borderRadius: controlRadius,
      backgroundColor: 'var(--yuzu-surface-alt)',
      color: 'var(--yuzu-text)',
      fontSize: '12px',
      fontWeight: 600,
      cursor: 'pointer',
    };
    const btnAccentStyle: React.CSSProperties = {
      ...btnBaseStyle,
      backgroundColor: 'var(--yuzu-accent)',
      borderColor: 'var(--yuzu-accent)',
      color: 'var(--yuzu-accent-text)',
    };
    const inputStyle: React.CSSProperties = {
      width: '100%',
      padding: '6px 8px',
      border: '1px solid var(--yuzu-border)',
      borderRadius: controlRadius,
      backgroundColor: 'var(--yuzu-bg)',
      color: 'var(--yuzu-text)',
      fontSize: '12px',
      outline: 'none',
    };
    const cardStyle: React.CSSProperties = {
      border: '1px solid var(--yuzu-border)',
      backgroundColor: 'var(--yuzu-surface-alt)',
      borderRadius: controlRadius,
      padding: '8px',
    };

    switch (node.type) {
      case 'text':
        return (
          <div key={node.id} style={css}>
            {resolvedText}
          </div>
        );

      case 'badge': {
        const badgeStyle: React.CSSProperties = {
          display: 'inline-block',
          padding: '2px 6px',
          border: '1px solid var(--yuzu-border)',
          borderRadius: controlRadius,
          backgroundColor: 'var(--yuzu-surface-alt)',
          fontSize: '10px',
          fontWeight: 600,
          ...(p.tone === 'accent'
            ? { borderColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent)' }
            : p.tone === 'green'
            ? { borderColor: 'var(--yuzu-green)', color: 'var(--yuzu-green)' }
            : p.tone === 'red'
            ? { borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }
            : {}),
          ...css,
        };
        return (
          <span key={node.id} style={badgeStyle}>
            {resolvedText}
          </span>
        );
      }

      case 'divider':
        return (
          <hr
            key={node.id}
            style={{
              border: 'none',
              borderTop: '1px solid var(--yuzu-border)',
              margin: '4px 0',
              ...css,
            }}
          />
        );

      case 'spacer':
        return <div key={node.id} style={{ height: p.spacerSize || '12px', ...css }} />;

      case 'icon':
        return (
          <span
            key={node.id}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 6px',
              border: '1px solid var(--yuzu-border)',
              borderRadius: controlRadius,
              backgroundColor: 'var(--yuzu-surface-alt)',
              fontSize: '10px',
              fontWeight: 600,
              ...css,
            }}
          >
            <ExtensionIcon name={p.iconName || 'Sparkles'} className="w-3 h-3" />
            <span>{p.iconName || 'Sparkles'}</span>
          </span>
        );

      case 'button':
        return (
          <button
            key={node.id}
            type="button"
            onClick={() => handleNodeClick(node)}
            style={{ ...(p.tone === 'accent' ? btnAccentStyle : btnBaseStyle), ...css }}
          >
            {resolvedText}
          </button>
        );

      case 'input':
      case 'number-input':
      case 'date-input': {
        const inputVal =
          stateKey && state[stateKey] !== undefined
            ? String(state[stateKey])
            : String(p.defaultValue ?? p.dateValue ?? '');
        return (
          <input
            key={node.id}
            type={node.type === 'number-input' ? 'number' : node.type === 'date-input' ? 'date' : 'text'}
            placeholder={p.placeholder || ''}
            min={node.type === 'number-input' ? p.min : undefined}
            max={node.type === 'number-input' ? p.max : undefined}
            step={node.type === 'number-input' ? p.step : undefined}
            value={inputVal}
            onChange={(e) => {
              const val = node.type === 'number-input' ? Number(e.target.value) : e.target.value;
              if (stateKey) setState((prev) => ({ ...prev, [stateKey]: val }));
              fireBehaviorKind(
                'event.onInputChange',
                (bn) => !bn.config || !bn.config.targetComponentId || bn.config.targetComponentId === node.id,
                val
              );
            }}
            style={{ ...inputStyle, ...css }}
          />
        );
      }

      case 'textarea': {
        const textVal =
          stateKey && state[stateKey] !== undefined
            ? String(state[stateKey])
            : String(p.defaultValue || '');
        return (
          <textarea
            key={node.id}
            rows={3}
            placeholder={p.placeholder || ''}
            value={textVal}
            onChange={(e) => {
              const val = e.target.value;
              if (stateKey) setState((prev) => ({ ...prev, [stateKey]: val }));
            }}
            style={{ ...inputStyle, ...css }}
          />
        );
      }

      case 'checkbox': {
        const checked = Boolean(
          stateKey && state[stateKey] !== undefined ? state[stateKey] : p.defaultValue
        );
        return (
          <label
            key={node.id}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', ...css }}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => {
                if (stateKey) setState((prev) => ({ ...prev, [stateKey]: e.target.checked }));
              }}
            />
            <span>{p.text || node.label}</span>
          </label>
        );
      }

      case 'toggle': {
        const isOn = Boolean(
          stateKey && state[stateKey] !== undefined ? state[stateKey] : p.defaultValue
        );
        return (
          <button
            key={node.id}
            type="button"
            onClick={() => {
              if (stateKey) setState((prev) => ({ ...prev, [stateKey]: !isOn }));
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              cursor: 'pointer',
              background: 'transparent',
              border: 'none',
              padding: 0,
              color: 'inherit',
              fontSize: '12px',
              ...css,
            }}
          >
            <span
              style={{
                width: '32px',
                height: '18px',
                borderRadius: '999px',
                backgroundColor: isOn ? 'var(--yuzu-accent)' : 'var(--yuzu-border)',
                position: 'relative',
                display: 'inline-block',
                transition: 'background 150ms ease',
              }}
            >
              <span
                style={{
                  width: '14px',
                  height: '14px',
                  borderRadius: '50%',
                  backgroundColor: '#FFFFFF',
                  position: 'absolute',
                  top: '2px',
                  left: isOn ? '16px' : '2px',
                  transition: 'left 150ms ease',
                }}
              />
            </span>
            <span>{p.text || node.label}</span>
          </button>
        );
      }

      case 'radio':
        return (
          <div key={node.id} style={{ display: 'flex', flexDirection: 'column', gap: '6px', ...css }}>
            {(p.options || ['Option A', 'Option B']).map((opt) => (
              <label
                key={opt}
                style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <input
                  type="radio"
                  name={`native_${extension.id}_${node.id}`}
                  checked={stateKey ? state[stateKey] === opt : false}
                  onChange={() => {
                    if (stateKey) setState((prev) => ({ ...prev, [stateKey]: opt }));
                  }}
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
        );

      case 'select':
      case 'dropdown': {
        const opts = p.options || ['Default'];
        const selVal =
          stateKey && state[stateKey] !== undefined ? String(state[stateKey]) : opts[0] || '';
        return (
          <select
            key={node.id}
            value={selVal}
            onChange={(e) => {
              if (stateKey) setState((prev) => ({ ...prev, [stateKey]: e.target.value }));
            }}
            style={{ ...inputStyle, ...css }}
          >
            {opts.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        );
      }

      case 'slider': {
        const val =
          stateKey && state[stateKey] !== undefined
            ? Number(state[stateKey])
            : Number(p.defaultValue ?? 50);
        return (
          <input
            key={node.id}
            type="range"
            min={p.min ?? 0}
            max={p.max ?? 100}
            step={p.step ?? 1}
            value={val}
            onChange={(e) => {
              const num = Number(e.target.value);
              if (stateKey) setState((prev) => ({ ...prev, [stateKey]: num }));
            }}
            style={{ width: '100%', ...css }}
          />
        );
      }

      case 'progress': {
        const boundProg = resolveBoundValue(node, 'props.progressValue');
        const rawVal =
          boundProg !== undefined
            ? Number(boundProg)
            : stateKey && typeof state[stateKey] === 'number'
            ? Number(state[stateKey])
            : Number(p.progressValue ?? 50);
        const maxVal = Number(p.max || 100);
        const pct = Math.max(0, Math.min(100, Math.round((rawVal / (maxVal || 100)) * 100)));
        return (
          <div key={node.id} style={css}>
            <div
              style={{
                width: '100%',
                height: '8px',
                backgroundColor: 'var(--yuzu-surface-alt)',
                border: '1px solid var(--yuzu-border)',
                borderRadius: controlRadius,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  backgroundColor: 'var(--yuzu-accent)',
                  transition: 'width 150ms ease',
                }}
              />
            </div>
          </div>
        );
      }

      case 'statistic': {
        const bVal = resolveBoundValue(node, 'props.statValue');
        return (
          <div key={node.id} style={{ ...cardStyle, ...css }}>
            <div style={{ fontSize: '10px', color: 'var(--yuzu-text-muted)' }}>
              {renderInterp(p.statLabel || node.label)}
            </div>
            <div style={{ fontSize: '18px', fontWeight: 700 }}>
              {bVal !== undefined ? String(bVal) : renderInterp(p.statValue || '0')}
            </div>
            {p.statDelta && (
              <div style={{ fontSize: '10px', color: 'var(--yuzu-green)' }}>
                {renderInterp(p.statDelta)}
              </div>
            )}
          </div>
        );
      }

      case 'key-value':
        return (
          <div
            key={node.id}
            style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '6px', ...css }}
          >
            {(p.pairs || [{ key: 'Key', value: 'Value' }]).map((pair, idx) => (
              <div
                key={`${pair.key}_${idx}`}
                style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}
              >
                <span style={{ color: 'var(--yuzu-text-muted)' }}>{pair.key}</span>
                <span style={{ fontWeight: 600 }}>{renderInterp(pair.value)}</span>
              </div>
            ))}
          </div>
        );

      case 'table': {
        const boundRows = resolveBoundValue(node, 'props.rows');
        const rowsData = Array.isArray(boundRows) ? boundRows : p.rows || [['Item', 'Value']];
        return (
          <table
            key={node.id}
            style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', ...css }}
          >
            <thead>
              <tr>
                {(p.headers || ['Col 1', 'Col 2']).map((h, i) => (
                  <th
                    key={`${h}_${i}`}
                    style={{
                      backgroundColor: 'var(--yuzu-surface-alt)',
                      color: 'var(--yuzu-text-muted)',
                      fontWeight: 600,
                      border: '1px solid var(--yuzu-border)',
                      padding: '4px 6px',
                      textAlign: 'left',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rowsData.map((row, ri) => (
                <tr key={ri}>
                  {(Array.isArray(row) ? row : [row]).map((cell, ci) => (
                    <td
                      key={ci}
                      style={{
                        border: '1px solid var(--yuzu-border)',
                        padding: '4px 6px',
                        textAlign: 'left',
                      }}
                    >
                      {renderInterp(String(cell))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        );
      }

      case 'chart': {
        const boundChart = resolveBoundValue(node, 'props.chartValues');
        const vals = Array.isArray(boundChart)
          ? boundChart.map(Number)
          : p.chartValues || [30, 60, 45, 85];
        const maxV = Math.max(...vals, 1);
        return (
          <div
            key={node.id}
            style={{
              ...cardStyle,
              display: 'flex',
              alignItems: 'flex-end',
              gap: '6px',
              height: '76px',
              ...css,
            }}
          >
            {vals.map((v, i) => (
              <div
                key={i}
                style={{
                  flex: 1,
                  height: `${Math.max(8, Math.round((v / maxV) * 52))}px`,
                  backgroundColor: 'var(--yuzu-accent)',
                  borderRadius: '2px',
                }}
              />
            ))}
          </div>
        );
      }

      case 'list': {
        const boundItems = resolveBoundValue(node, 'props.items');
        const itemsList = Array.isArray(boundItems)
          ? boundItems
          : p.items || ['First item', 'Second item'];
        return (
          <ul key={node.id} style={{ margin: 0, paddingLeft: '16px', ...css }}>
            {itemsList.map((item, i) => (
              <li key={i}>{renderInterp(String(item))}</li>
            ))}
          </ul>
        );
      }

      case 'container':
      case 'vstack':
      case 'hstack':
      case 'stack':
      case 'grid':
      case 'flex':
      case 'scroll-area':
      case 'overlay': {
        const layoutStyle: React.CSSProperties =
          node.type === 'grid'
            ? { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }
            : node.type === 'flex'
            ? { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }
            : node.type === 'hstack'
            ? { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }
            : node.type === 'scroll-area'
            ? {
                overflow: 'auto',
                maxHeight: '220px',
                border: '1px solid var(--yuzu-border)',
                borderRadius: controlRadius,
                padding: '8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }
            : node.type === 'overlay'
            ? {
                position: 'relative',
                border: '1px solid var(--yuzu-border)',
                borderRadius: controlRadius,
                padding: '8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }
            : { ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' };
        return (
          <div key={node.id} style={{ ...layoutStyle, ...css }}>
            {(node.children || []).map(renderNode)}
          </div>
        );
      }

      case 'tabs': {
        const activeKey = `__tab_${node.id}`;
        const tabs = p.tabsList || ['Tab 1', 'Tab 2'];
        const curTab = String(state[activeKey] || tabs[0]);
        return (
          <div
            key={node.id}
            style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px', ...css }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              {tabs.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, [activeKey]: t }))}
                  style={curTab === t ? btnAccentStyle : btnBaseStyle}
                >
                  {t}
                </button>
              ))}
            </div>
            {(node.children || []).map(renderNode)}
          </div>
        );
      }

      case 'accordion':
        return (
          <div key={node.id} style={{ display: 'flex', flexDirection: 'column', gap: '8px', ...css }}>
            {(p.accordionItems || [{ title: 'Section 1', body: 'Details...', open: true }]).map(
              (sec, idx) => {
                const k = `${node.id}_${idx}`;
                const isOpen = k in accordionOpenMap ? accordionOpenMap[k] : Boolean(sec.open);
                return (
                  <div key={k} style={cardStyle}>
                    <button
                      type="button"
                      onClick={() => setAccordionOpenMap((prev) => ({ ...prev, [k]: !isOpen }))}
                      style={{ ...btnBaseStyle, width: '100%', textAlign: 'left' }}
                    >
                      {isOpen ? '▾ ' : '▸ '}
                      {sec.title}
                    </button>
                    {isOpen && (
                      <div style={{ marginTop: '6px' }}>{renderInterp(sec.body)}</div>
                    )}
                  </div>
                );
              }
            )}
          </div>
        );

      case 'modal':
        return (
          <div key={node.id} style={css}>
            <button type="button" onClick={() => setOpenModalId(node.id)} style={btnBaseStyle}>
              {p.text || 'Open Dialog'}
            </button>
            {(openModalId === node.id || openModalId === '__modal') && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '12px',
                  zIndex: 30,
                }}
              >
                <div
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    border: '1px solid var(--yuzu-border-strong)',
                    borderRadius: 'var(--yuzu-card-radius)',
                    padding: '12px',
                    width: '100%',
                    maxWidth: '320px',
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: '6px' }}>
                    {p.modalTitle || node.label}
                  </div>
                  <div style={{ marginBottom: '10px' }}>
                    {renderInterp(p.modalBody || 'Modal content')}
                  </div>
                  <button type="button" onClick={() => setOpenModalId(null)} style={btnAccentStyle}>
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        );

      case 'popover':
      case 'tooltip':
      case 'context-menu':
        return (
          <div key={node.id} style={{ ...cardStyle, ...css }} title={p.tooltipText || p.text || ''}>
            <div
              onClick={() => {
                if (node.type === 'popover') {
                  setPopoverOpenMap((prev) => ({ ...prev, [node.id]: !prev[node.id] }));
                }
                if (node.type === 'context-menu') {
                  setContextMenuOpenMap((prev) => ({ ...prev, [node.id]: !prev[node.id] }));
                }
              }}
              style={{ cursor: 'pointer' }}
            >
              {renderInterp(p.text || p.tooltipText || node.label)}
            </div>
            {node.type === 'popover' && popoverOpenMap[node.id] && (
              <div
                style={{
                  marginTop: '6px',
                  padding: '6px',
                  border: '1px solid var(--yuzu-border)',
                }}
              >
                {renderInterp(p.tooltipText || 'Popover detail')}
              </div>
            )}
            {node.type === 'context-menu' && contextMenuOpenMap[node.id] && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  marginTop: '6px',
                }}
              >
                {(p.menuItems || ['Action 1', 'Action 2']).map((mi) => (
                  <button
                    key={mi}
                    type="button"
                    onClick={() => {
                      bridge?.notify?.('ok', `Menu: ${mi}`);
                      setContextMenuOpenMap((prev) => ({ ...prev, [node.id]: false }));
                    }}
                    style={btnBaseStyle}
                  >
                    {mi}
                  </button>
                ))}
              </div>
            )}
          </div>
        );

      case 'code-display':
        return (
          <pre
            key={node.id}
            style={{
              fontFamily: 'var(--yuzu-font-mono)',
              fontSize: '11px',
              padding: '8px',
              borderRadius: controlRadius,
              border: '1px solid var(--yuzu-border)',
              backgroundColor: 'var(--yuzu-editor-bg)',
              color: 'var(--yuzu-text)',
              whiteSpace: 'pre-wrap',
              overflowX: 'auto',
              margin: 0,
              ...css,
            }}
          >
            {p.codeContent || '// Code snippet'}
          </pre>
        );

      case 'markdown':
        return (
          <div key={node.id} style={{ ...cardStyle, whiteSpace: 'pre-wrap', ...css }}>
            {renderInterp(p.markdownContent || 'Markdown content')}
          </div>
        );

      case 'terminal':
        return (
          <pre
            key={node.id}
            style={{
              fontFamily: 'var(--yuzu-font-mono)',
              fontSize: '11px',
              padding: '8px',
              borderRadius: controlRadius,
              border: '1px solid var(--yuzu-border)',
              backgroundColor: 'var(--yuzu-terminal-bg)',
              color: 'var(--yuzu-terminal-text)',
              whiteSpace: 'pre-wrap',
              overflowX: 'auto',
              margin: 0,
              ...css,
            }}
          >
            {(p.terminalLines || ['$ ready']).map(renderInterp).join('\n')}
          </pre>
        );

      case 'file-explorer': {
        const files = p.explorerFiles || [{ name: 'main.cpp', kind: 'file', depth: 0 }];
        return (
          <div
            key={node.id}
            style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '4px', ...css }}
          >
            {files.map((f, i) => (
              <div
                key={`${f.name}_${i}`}
                style={{
                  fontFamily: 'var(--yuzu-font-mono)',
                  fontSize: '11px',
                  paddingLeft: `${(f.depth || 0) * 12}px`,
                  color: f.kind === 'folder' ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                }}
              >
                {f.kind === 'folder' ? '▸ ' : '• '}
                {f.name}
              </div>
            ))}
          </div>
        );
      }

      case 'image': {
        const safeSrc = isSafeMediaSrc(p.src, 'image', allowNetwork);
        if (!safeSrc) return null;
        return (
          <img
            key={node.id}
            src={safeSrc}
            alt={p.alt || node.label}
            style={{ maxWidth: '100%', borderRadius: '4px', ...css }}
          />
        );
      }

      case 'video': {
        const safeSrc = isSafeMediaSrc(p.src, 'video', allowNetwork);
        if (!safeSrc) return null;
        return (
          <video
            key={node.id}
            src={safeSrc}
            controls
            style={{ maxWidth: '100%', ...css }}
          />
        );
      }

      default:
        return (
          <div key={node.id} style={css}>
            {resolvedText}
          </div>
        );
    }
  };

  const rootOv = normDoc.responsiveConfig?.rootOverrides?.[activeBp] || {};
  const layout = rootOv.layout || normDoc.rootLayout;
  const rootStyle: React.CSSProperties =
    layout === 'grid'
      ? {
          display: 'grid',
          gridTemplateColumns: `repeat(${rootOv.columns || 2}, minmax(0, 1fr))`,
          gap: rootOv.gap || '8px',
        }
      : layout === 'flex'
      ? { display: 'flex', flexWrap: 'wrap', gap: rootOv.gap || '8px', alignItems: 'center' }
      : layout === 'hstack'
      ? {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: rootOv.gap || '8px',
          flexWrap: 'wrap',
        }
      : { display: 'flex', flexDirection: 'column', gap: rootOv.gap || '8px' };

  if ((normDoc.nodes || []).length === 0) {
    return (
      <div
        ref={containerRef}
        className="relative h-full w-full overflow-auto p-3 flex flex-col justify-center items-center text-center gap-2"
        style={themeVars}
      >
        <div
          className="w-9 h-9 border flex items-center justify-center"
          style={{
            backgroundColor: 'var(--yuzu-surface-alt)',
            borderColor: 'var(--yuzu-border)',
            borderRadius: 'var(--yuzu-control-radius)',
            color: 'var(--yuzu-accent)',
          }}
        >
          <ExtensionIcon
            name={extension.manifest.icon}
            iconUrl={extension.manifest.iconUrl}
            className="w-5 h-5"
          />
        </div>
        <div className="text-xs font-semibold" style={{ color: 'var(--yuzu-text)' }}>
          {extension.manifest.displayName}
        </div>
        <p className="text-[11px] max-w-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
          {extension.manifest.description || 'Code-only widget package.'}
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-auto"
      style={{ ...themeVars, padding: '10px' }}
    >
      <div style={rootStyle}>{(normDoc.nodes || []).map(renderNode)}</div>
    </div>
  );
}
