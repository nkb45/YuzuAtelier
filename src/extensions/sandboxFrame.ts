import type {
  ExtensionManifest,
  ExtensionPermissionId,
  VisualBuilderDocument,
  WidgetBreakpointId,
} from './types';
import { extractCodeOnlyBlock } from './templates';
import { normalizeVisualDocument } from './widgetStudioModel';

export interface SandboxThemeSnapshot {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentText: string;
  green: string;
  red: string;
  accentSoft?: string;
  textSubtle?: string;
  headerBg?: string;
  editorBg?: string;
  terminalBg?: string;
  terminalText?: string;
  controlRadius?: string;
  cardRadius?: string;
  borderStrong?: string;
  warning?: string;
  fontSans?: string;
  fontMono?: string;
}

export function buildSandboxHostUrl(instanceToken: string, allowNetwork: boolean): string {
  const params = new URLSearchParams({
    tok: instanceToken,
    net: allowNetwork ? '1' : '0',
  });
  return `/api/sandbox-frame?${params.toString()}`;
}

export function buildWidgetSandboxSrcdoc(params: {
  extensionId: string;
  instanceToken: string;
  manifest: ExtensionManifest;
  grantedPermissions?: ExtensionPermissionId[];
  visualDoc?: VisualBuilderDocument;
  entryJs?: string;
  customCss?: string;
  initialState?: Record<string, unknown>;
  theme: SandboxThemeSnapshot;
  isPluginSandbox?: boolean;
  forcedBreakpoint?: WidgetBreakpointId;
}): string {
  const {
    extensionId,
    instanceToken,
    manifest,
    grantedPermissions,
    visualDoc,
    entryJs = '',
    customCss = '',
    initialState = {},
    theme,
    isPluginSandbox = false,
    forcedBreakpoint,
  } = params;

  const effectivePermissions: ExtensionPermissionId[] = Array.isArray(grantedPermissions)
    ? grantedPermissions
    : manifest.permissions || [];
  const allowNetwork = effectivePermissions.includes('network.request');

  const userScript = (() => {
    const codeOnly = extractCodeOnlyBlock(entryJs);
    if (codeOnly) return codeOnly;
    return entryJs
      .replace(/export\s+const\s+widgetSchema\s*=\s*\{[\s\S]*?\n\};\s*/g, '')
      .replace(/export\s+const\s+pluginWorkflow\s*=\s*\{[\s\S]*?\n\};\s*/g, '');
  })();

  const normDoc = normalizeVisualDocument(visualDoc);
  const mergedInitialState = {
    ...(normDoc.initialState || {}),
    ...initialState,
  };

  const esc = (raw: string) =>
    raw
      .replace(/<\/script/gi, '<\\/script')
      .replace(/<!--/g, '<\\!--')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');

  const payloadJson = esc(
    JSON.stringify({
      extensionId,
      instanceToken,
      manifestName: manifest.displayName,
      permissions: effectivePermissions,
      allowNetwork,
      customCss: typeof customCss === 'string' ? customCss : '',
      rootLayout: normDoc.rootLayout,
      rootStyle: normDoc.rootStyle,
      nodes: normDoc.nodes,
      initialState: mergedInitialState,
      variables: normDoc.variables,
      states: normDoc.states,
      dataSources: normDoc.dataSources,
      behavior: normDoc.behavior,
      responsiveConfig: normDoc.responsiveConfig,
      forcedBreakpoint: forcedBreakpoint || null,
      isPluginSandbox,
    })
  );

  const cspPolicy = allowNetwork
    ? "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; img-src https: data: blob:; media-src https: data: blob:; font-src data: https://fonts.gstatic.com;"
    : "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:;";
  const fontLinkTag = allowNetwork
    ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" />'
    : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="${cspPolicy}" />
${fontLinkTag}
<style>
:root {
  --yuzu-bg: ${theme.background};
  --yuzu-surface: ${theme.surface};
  --yuzu-surface-alt: ${theme.surfaceAlt};
  --yuzu-header-bg: ${theme.headerBg || theme.surfaceAlt};
  --yuzu-border: ${theme.border};
  --yuzu-border-strong: ${theme.borderStrong || theme.border};
  --yuzu-text: ${theme.text};
  --yuzu-text-muted: ${theme.textMuted};
  --yuzu-text-subtle: ${theme.textSubtle || theme.textMuted};
  --yuzu-accent: ${theme.accent};
  --yuzu-accent-soft: ${theme.accentSoft || 'rgba(217, 119, 6, 0.14)'};
  --yuzu-accent-text: ${theme.accentText};
  --yuzu-green: ${theme.green};
  --yuzu-red: ${theme.red};
  --yuzu-warning: ${theme.warning || theme.accent};
  --yuzu-editor-bg: ${theme.editorBg || theme.surface};
  --yuzu-terminal-bg: ${theme.terminalBg || '#141413'};
  --yuzu-terminal-text: ${theme.terminalText || '#e7e5e4'};
  --yuzu-control-radius: ${theme.controlRadius || '0px'};
  --yuzu-card-radius: ${theme.cardRadius || '0px'};
  --yuzu-font-sans: ${theme.fontSans || "'DM Sans', system-ui, -apple-system, sans-serif"};
  --yuzu-font-mono: ${theme.fontMono || "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace"};
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: transparent;
  color: var(--yuzu-text);
  font-family: var(--yuzu-font-sans);
  font-size: 12px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}
body { padding: 10px; }
.yuzu-stack, .yuzu-vstack { display: flex; flex-direction: column; gap: 8px; }
.yuzu-hstack { display: flex; flex-direction: row; align-items: center; gap: 8px; flex-wrap: wrap; }
.yuzu-flex { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.yuzu-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.yuzu-scroll-area { overflow: auto; max-height: 220px; border: 1px solid var(--yuzu-border); border-radius: var(--yuzu-control-radius); padding: 8px; }
.yuzu-overlay { position: relative; border: 1px solid var(--yuzu-border); border-radius: var(--yuzu-control-radius); padding: 8px; }
.yuzu-btn {
  padding: 6px 10px;
  border: 1px solid var(--yuzu-border);
  border-radius: var(--yuzu-control-radius);
  background: var(--yuzu-surface-alt);
  color: var(--yuzu-text);
  font-family: var(--yuzu-font-sans);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.yuzu-btn:hover { border-color: var(--yuzu-border-strong); }
.yuzu-btn.accent {
  background: var(--yuzu-accent);
  border-color: var(--yuzu-accent);
  color: var(--yuzu-accent-text);
}
.yuzu-input, .yuzu-textarea, .yuzu-select {
  width: 100%;
  padding: 6px 8px;
  border: 1px solid var(--yuzu-border);
  border-radius: var(--yuzu-control-radius);
  background: var(--yuzu-bg);
  color: var(--yuzu-text);
  font-family: var(--yuzu-font-sans);
  font-size: 12px;
  outline: none;
}
.yuzu-input:focus, .yuzu-textarea:focus, .yuzu-select:focus {
  border-color: var(--yuzu-accent);
}
.yuzu-card {
  border: 1px solid var(--yuzu-border);
  background: var(--yuzu-surface-alt);
  border-radius: var(--yuzu-control-radius);
  padding: 8px;
}
.yuzu-badge {
  display: inline-block;
  padding: 2px 6px;
  border: 1px solid var(--yuzu-border);
  border-radius: var(--yuzu-control-radius);
  background: var(--yuzu-surface-alt);
  font-size: 10px;
  font-weight: 600;
}
.yuzu-table { width: 100%; border-collapse: collapse; font-size: 11px; }
.yuzu-table th {
  background: var(--yuzu-surface-alt);
  color: var(--yuzu-text-muted);
  font-weight: 600;
}
.yuzu-table th, .yuzu-table td {
  border: 1px solid var(--yuzu-border);
  padding: 4px 6px;
  text-align: left;
}
.yuzu-progress-track {
  width: 100%;
  height: 8px;
  background: var(--yuzu-surface-alt);
  border: 1px solid var(--yuzu-border);
  border-radius: var(--yuzu-control-radius);
  overflow: hidden;
}
.yuzu-progress-fill {
  height: 100%;
  background: var(--yuzu-accent);
  transition: width 150ms ease;
}
.yuzu-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}
.yuzu-toggle-track {
  width: 32px;
  height: 18px;
  border-radius: 999px;
  background: var(--yuzu-border);
  position: relative;
  transition: background 150ms ease;
}
.yuzu-toggle-track.on { background: var(--yuzu-accent); }
.yuzu-toggle-knob {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  position: absolute;
  top: 2px;
  left: 2px;
  transition: left 150ms ease;
}
.yuzu-toggle-track.on .yuzu-toggle-knob { left: 16px; }
.yuzu-code-block, .yuzu-terminal {
  font-family: var(--yuzu-font-mono);
  font-size: 11px;
  padding: 8px;
  border-radius: var(--yuzu-control-radius);
  border: 1px solid var(--yuzu-border);
  background: var(--yuzu-editor-bg);
  color: var(--yuzu-text);
  white-space: pre-wrap;
  overflow-x: auto;
  margin: 0;
}
.yuzu-terminal {
  background: var(--yuzu-terminal-bg);
  color: var(--yuzu-terminal-text);
}
.yuzu-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  z-index: 30;
}
.yuzu-modal-box {
  background: var(--yuzu-surface);
  border: 1px solid var(--yuzu-border-strong);
  border-radius: var(--yuzu-card-radius);
  padding: 12px;
  width: 100%;
  max-width: 320px;
}
</style>
</head>
<body>
<div id="yuzu-ext-root" class="yuzu-ext-root"></div>
<script>
(function() {
  const BOOT = ${payloadJson};
  if (BOOT.customCss && typeof BOOT.customCss === 'string') {
    const styleEl = document.createElement('style');
    styleEl.textContent = BOOT.customCss;
    document.head.appendChild(styleEl);
  }
  const state = Object.assign({}, BOOT.initialState || {});
  const localVars = {};
  const widgetVars = {};
  const globalVars = {};
  const dataSourceValues = {};
  const uiOverrides = {};
  const accordionOpenMap = {};
  const popoverOpenMap = {};
  const contextMenuOpenMap = {};

  (BOOT.states || []).forEach(function(st) {
    if (!(st.key in state) && st.initialValue !== undefined) state[st.key] = st.initialValue;
  });
  (BOOT.variables || []).forEach(function(v) {
    if (v.scope === 'local') localVars[v.name] = v.initialValue;
    else if (v.scope === 'widget') widgetVars[v.name] = v.initialValue;
    else globalVars[v.name] = v.initialValue;
  });

  const pending = new Map();
  const eventListeners = new Map();
  const commandHandlers = new Map();
  const customHandlers = new Map();
  let mountHandler = null;
  let openModalId = null;

  function makeReqId() {
    return 'rpc_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();
  }

  function emitTelemetry() {
    window.parent.postMessage({
      __yuzuExt: true,
      type: 'state-telemetry',
      instanceToken: BOOT.instanceToken,
      extensionId: BOOT.extensionId,
      state: state,
      variables: { local: localVars, widget: widgetVars, global: globalVars },
      dataSources: dataSourceValues
    }, '*');
  }

  function callHost(method, args) {
    return new Promise(function(resolve, reject) {
      const reqId = makeReqId();
      const timer = setTimeout(function() {
        pending.delete(reqId);
        reject(new Error('RPC timeout calling ' + method));
      }, 6000);
      pending.set(reqId, { resolve: resolve, reject: reject, timer: timer });
      window.parent.postMessage({
        __yuzuExt: true,
        type: 'rpc-call',
        instanceToken: BOOT.instanceToken,
        extensionId: BOOT.extensionId,
        reqId: reqId,
        method: method,
        args: args || []
      }, '*');
    });
  }

  window.addEventListener('message', function(ev) {
    const msg = ev.data;
    if (!msg || !msg.__yuzuHost || msg.instanceToken !== BOOT.instanceToken) return;
    if (msg.type === 'rpc-result') {
      const item = pending.get(msg.reqId);
      if (!item) return;
      clearTimeout(item.timer);
      pending.delete(msg.reqId);
      if (msg.error) item.reject(new Error(msg.error));
      else item.resolve(msg.result);
    } else if (msg.type === 'host-event') {
      const list = eventListeners.get(msg.eventName) || [];
      for (const fn of list) {
        try { fn(msg.payload); } catch (e) { reportError(e); }
      }
      if (msg.eventName && msg.eventName.startsWith('port:')) {
        const portName = msg.eventName.slice(5);
        fireBehaviorKind('event.onWidgetEvent', function(bn) {
          return !bn.config || !bn.config.eventName || bn.config.eventName === portName;
        }, msg.payload);
      }
    } else if (msg.type === 'run-command') {
      const fn = commandHandlers.get(msg.commandId);
      if (fn) {
        Promise.resolve()
          .then(fn)
          .then(function(res) {
            if (msg.reqId) {
              window.parent.postMessage({
                __yuzuExt: true,
                type: 'command-result',
                instanceToken: BOOT.instanceToken,
                extensionId: BOOT.extensionId,
                reqId: msg.reqId,
                result: res
              }, '*');
            }
          })
          .catch(function(err) {
            reportError(err);
            if (msg.reqId) {
              window.parent.postMessage({
                __yuzuExt: true,
                type: 'command-result',
                instanceToken: BOOT.instanceToken,
                extensionId: BOOT.extensionId,
                reqId: msg.reqId,
                error: err && err.message ? err.message : String(err)
              }, '*');
            }
          });
      } else if (msg.reqId) {
        window.parent.postMessage({
          __yuzuExt: true,
          type: 'command-result',
          instanceToken: BOOT.instanceToken,
          extensionId: BOOT.extensionId,
          reqId: msg.reqId,
          error: 'Command handler not found: ' + msg.commandId
        }, '*');
      }
    }
  });

  function reportError(err) {
    window.parent.postMessage({
      __yuzuExt: true,
      type: 'log',
      instanceToken: BOOT.instanceToken,
      extensionId: BOOT.extensionId,
      level: 'error',
      message: err && err.message ? err.message : String(err)
    }, '*');
  }

  function addEvent(name, fn) {
    const list = eventListeners.get(name) || [];
    list.push(fn);
    eventListeners.set(name, list);
    return function() {
      const cur = eventListeners.get(name) || [];
      eventListeners.set(name, cur.filter(function(x) { return x !== fn; }));
    };
  }

  function getPath(obj, path) {
    if (!path) return obj;
    const parts = String(path).split('.').filter(Boolean);
    let cur = obj;
    for (let i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function readVar(name) {
    if (name in localVars) return localVars[name];
    if (name in widgetVars) return widgetVars[name];
    if (name in globalVars) return globalVars[name];
    return undefined;
  }

  function writeVar(name, val) {
    const def = (BOOT.variables || []).find(function(v) { return v.name === name; });
    if (def && def.readOnly) throw new Error('Variable "' + name + '" is read-only');
    if (def && def.scope === 'widget') widgetVars[name] = val;
    else if (def && def.scope === 'global') globalVars[name] = val;
    else localVars[name] = val;
  }

  function applyTransforms(input, steps) {
    if (!Array.isArray(steps) || steps.length === 0) return input;
    let cur = input;
    steps.forEach(function(st) {
      if (st.enabled === false) return;
      const c = st.config || {};
      if (st.op === 'get-property') cur = getPath(cur, c.path);
      else if (st.op === 'filter' && Array.isArray(cur)) {
        cur = cur.filter(function(it) {
          const val = c.field ? getPath(it, c.field) : it;
          if (c.operator === 'equals') return String(val) === String(c.value);
          if (c.operator === 'contains') return String(val || '').toLowerCase().includes(String(c.value || '').toLowerCase());
          return Boolean(val);
        });
      } else if (st.op === 'sort' && Array.isArray(cur)) {
        const dir = c.direction === 'desc' ? -1 : 1;
        cur = cur.slice().sort(function(a, b) {
          const va = c.field ? getPath(a, c.field) : a;
          const vb = c.field ? getPath(b, c.field) : b;
          return String(va ?? '').localeCompare(String(vb ?? '')) * dir;
        });
      } else if (st.op === 'map' && Array.isArray(cur)) {
        cur = cur.map(function(it) { return (c.prefix || '') + (c.field ? getPath(it, c.field) : it); });
      } else if (st.op === 'array-length') cur = Array.isArray(cur) ? cur.length : 0;
      else if (st.op === 'cast-string') cur = cur == null ? '' : String(cur);
      else if (st.op === 'cast-number') cur = Number(cur) || 0;
      else if (st.op === 'cast-boolean') cur = Boolean(cur);
      else if (st.op === 'join' && Array.isArray(cur)) cur = cur.join(c.separator || ', ');
    });
    return cur;
  }

  function renderInterp(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/\\{\\{([^}]+)\\}\\}/g, function(_, rawKey) {
      const k = rawKey.trim();
      if (k.startsWith('state.')) {
        const v = getPath(state, k.slice(6));
        return v !== undefined ? String(v) : '';
      }
      if (k.startsWith('var.')) {
        const v = readVar(k.slice(4));
        return v !== undefined ? String(v) : '';
      }
      if (k.startsWith('ds.')) {
        const v = getPath(dataSourceValues, k.slice(3));
        return v !== undefined ? String(v) : '';
      }
      if (state[k] !== undefined) return String(state[k]);
      const rv = readVar(k);
      if (rv !== undefined) return String(rv);
      if (dataSourceValues[k] !== undefined) return String(dataSourceValues[k]);
      return '';
    });
  }

  function resolveBoundValue(node, propPath) {
    const b = node.bindings && node.bindings[propPath];
    if (!b) return undefined;
    let raw;
    if (b.sourceKind === 'state') raw = state[b.refName];
    else if (b.sourceKind === 'variable') raw = readVar(b.refName);
    else if (b.sourceKind === 'dataSource') raw = dataSourceValues[b.refName];
    else if (b.sourceKind === 'expression') raw = renderInterp(b.refName);
    if (b.path) raw = getPath(raw, b.path);
    if (raw === undefined || raw === null) return b.fallback;
    return raw;
  }

  /* ---- Behavior Execution Engine inside Sandbox ---- */
  const bGraph = BOOT.behavior || { nodes: [], edges: [] };
  const bNodeMap = new Map((bGraph.nodes || []).map(function(n) { return [n.id, n]; }));

  async function runBehaviorNode(nodeId, payload, stepState) {
    if (stepState.count++ > 300) throw new Error('Behavior loop safety limit reached');
    const node = bNodeMap.get(nodeId);
    if (!node) return;
    const cfg = node.config || {};
    const outEdges = (bGraph.edges || []).filter(function(e) { return e.sourceNodeId === nodeId; });
    const inEdges = (bGraph.edges || []).filter(function(e) { return e.targetNodeId === nodeId; });

    function readInVal(portId, fallback) {
      const edge = inEdges.find(function(e) { return e.targetPort === portId; });
      if (!edge) return fallback;
      const srcVal = stepState.outputs[edge.sourceNodeId + ':' + edge.sourcePort];
      if (srcVal !== undefined) return srcVal;
      const srcNode = bNodeMap.get(edge.sourceNodeId);
      if (!srcNode) return fallback;
      return evalPureNode(srcNode, stepState)[edge.sourcePort] ?? fallback;
    }

    function evalPureNode(pn, ss) {
      const pc = pn.config || {};
      const res = {};
      if (pn.kind === 'data.getVariable') res.value = readVar(pc.variableName);
      else if (pn.kind === 'data.getState') res.value = state[pc.stateKey];
      else if (pn.kind === 'math.add') res.result = Number(pc.literalA || 0) + Number(pc.literalB || 0);
      else if (pn.kind === 'math.subtract') res.result = Number(pc.literalA || 0) - Number(pc.literalB || 0);
      else if (pn.kind === 'math.multiply') res.result = Number(pc.literalA || 1) * Number(pc.literalB || 1);
      else if (pn.kind === 'logic.isEmpty') res.result = !pc.value;
      else if (pn.kind === 'logic.isNull') res.result = pc.value == null;
      ss.outputs[pn.id + ':value'] = res.value;
      ss.outputs[pn.id + ':result'] = res.result;
      return res;
    }

    let nextPort = 'out';
    if (node.kind.startsWith('event.')) {
      stepState.outputs[node.id + ':event'] = payload;
      stepState.outputs[node.id + ':value'] = payload;
      stepState.outputs[node.id + ':payload'] = payload;
    } else if (node.kind === 'action.show' && cfg.targetComponentId) {
      uiOverrides[cfg.targetComponentId] = Object.assign({}, uiOverrides[cfg.targetComponentId], { hidden: false });
      render();
    } else if (node.kind === 'action.hide' && cfg.targetComponentId) {
      uiOverrides[cfg.targetComponentId] = Object.assign({}, uiOverrides[cfg.targetComponentId], { hidden: true });
      render();
    } else if (node.kind === 'action.toggleVisibility' && cfg.targetComponentId) {
      const prevH = Boolean((uiOverrides[cfg.targetComponentId] || {}).hidden);
      uiOverrides[cfg.targetComponentId] = Object.assign({}, uiOverrides[cfg.targetComponentId], { hidden: !prevH });
      render();
    } else if (node.kind === 'action.updateText' && cfg.targetComponentId) {
      const txt = renderInterp(String(readInVal('text', cfg.text || '')));
      uiOverrides[cfg.targetComponentId] = Object.assign({}, uiOverrides[cfg.targetComponentId], { text: txt });
      render();
    } else if (node.kind === 'action.updateValue') {
      const val = readInVal('value', cfg.value);
      if (cfg.stateKey) { state[cfg.stateKey] = val; emitTelemetry(); }
      if (cfg.targetComponentId) uiOverrides[cfg.targetComponentId] = Object.assign({}, uiOverrides[cfg.targetComponentId], { value: val });
      render();
    } else if (node.kind === 'action.changeStyle' && cfg.targetComponentId) {
      const patch = {};
      patch[cfg.property || 'backgroundColor'] = readInVal('value', cfg.value);
      uiOverrides[cfg.targetComponentId] = Object.assign({}, uiOverrides[cfg.targetComponentId], { stylePatch: patch });
      render();
    } else if (node.kind === 'action.navigate' && cfg.targetComponentId && cfg.tabName) {
      state['__tab_' + cfg.targetComponentId] = cfg.tabName;
      render();
    } else if (node.kind === 'action.showNotification') {
      await yuzu.notification.show(cfg.kind || 'ok', renderInterp(String(readInVal('message', cfg.message || 'Done'))));
    } else if (node.kind === 'action.openModal') {
      openModalId = cfg.targetComponentId || '__modal';
      render();
    } else if (node.kind === 'action.closeModal') {
      openModalId = null;
      render();
    } else if (node.kind === 'action.emitEvent') {
      await yuzu.widget.emitPort(cfg.portId || 'output', readInVal('payload', Object.assign({}, state)));
    } else if (node.kind === 'action.apiRequest') {
      try {
        const res = await yuzu.network.fetch(cfg.url, { method: cfg.method || 'GET', headers: cfg.headers || {} });
        let body = res.body;
        try { body = JSON.parse(res.body); } catch (_) {}
        if (cfg.outputVar) writeVar(cfg.outputVar, body);
        stepState.outputs[node.id + ':response'] = body;
        stepState.outputs[node.id + ':status'] = res.status;
        nextPort = res.ok ? 'success' : 'error';
      } catch (err) {
        nextPort = 'error';
        reportError(err);
      }
      emitTelemetry();
    } else if (node.kind === 'data.setVariable' && cfg.variableName) {
      writeVar(cfg.variableName, readInVal('value', cfg.literalValue));
      emitTelemetry();
    } else if (node.kind === 'data.setState' && cfg.stateKey) {
      state[cfg.stateKey] = readInVal('value', cfg.literalValue);
      render();
      emitTelemetry();
    } else if (node.kind === 'logic.if') {
      nextPort = readInVal('condition', cfg.fallbackCondition) ? 'true' : 'false';
    } else if (node.kind === 'logic.branch') {
      const lv = cfg.variableName ? (readVar(cfg.variableName) ?? state[cfg.variableName]) : readInVal('left', '');
      const rv = cfg.compareValue ?? '';
      nextPort = String(lv ?? '') === String(rv) ? 'true' : 'false';
    } else if (node.kind === 'flow.delay') {
      await new Promise(function(r) { setTimeout(r, Math.min(3000, Number(cfg.ms || 200))); });
    } else if (node.kind === 'flow.sequence') {
      for (const p of ['step1', 'step2', 'step3']) {
        for (const e of outEdges.filter(function(x) { return x.sourcePort === p; })) {
          await runBehaviorNode(e.targetNodeId, payload, stepState);
        }
      }
      return;
    }

    for (const e of outEdges.filter(function(x) { return x.sourcePort === nextPort; })) {
      await runBehaviorNode(e.targetNodeId, payload, stepState);
    }
  }

  function fireBehaviorNode(nodeId, payload) {
    runBehaviorNode(nodeId, payload, { count: 0, outputs: {} }).catch(reportError);
  }

  function fireBehaviorKind(kind, predicate, payload) {
    (bGraph.nodes || []).forEach(function(bn) {
      if (bn.kind === kind && (!predicate || predicate(bn))) {
        fireBehaviorNode(bn.id, payload);
      }
    });
  }

  const yuzu = {
    extensionId: BOOT.extensionId,
    permissions: BOOT.permissions,
    onMount: function(fn) { mountHandler = fn; },
    registerHandler: function(name, fn) { customHandlers.set(name, fn); },
    log: function(msg, detail) {
      window.parent.postMessage({
        __yuzuExt: true,
        type: 'log',
        instanceToken: BOOT.instanceToken,
        extensionId: BOOT.extensionId,
        level: 'info',
        message: String(msg),
        detail: detail !== undefined ? JSON.stringify(detail) : undefined
      }, '*');
    },
    editor: {
      getCode: function() { return callHost('editor.getCode', []); },
      setCode: function(code) { return callHost('editor.setCode', [code]); },
      getSelection: function() { return callHost('editor.getSelection', []); },
      insertText: function(text) { return callHost('editor.insertText', [text]); },
      onChange: function(fn) { return addEvent('editor.changed', fn); }
    },
    file: {
      listFiles: function() { return callHost('file.listFiles', []); },
      getActiveFile: function() { return callHost('file.getActiveFile', []); },
      readFile: function(idOrName) { return callHost('file.readFile', [idOrName]); },
      writeFile: function(idOrName, content) { return callHost('file.writeFile', [idOrName, content]); },
      createFile: function(name, content) { return callHost('file.createFile', [name, content]); }
    },
    execution: {
      run: function(stdin) { return callHost('execution.run', [stdin]); },
      compile: function() { return callHost('execution.compile', []); },
      runTests: function() { return callHost('execution.runTests', []); },
      getLastResult: function() { return callHost('execution.getLastResult', []); }
    },
    command: {
      register: function(id, title, fn) {
        commandHandlers.set(id, fn);
        return callHost('command.register', [id, title]);
      },
      execute: function(id) { return callHost('command.execute', [id]); }
    },
    widget: {
      setTitle: function(t) { return callHost('widget.setTitle', [t]); },
      setState: function(patch) {
        if (patch && typeof patch === 'object') {
          Object.assign(state, patch);
          render();
          emitTelemetry();
        }
        return callHost('widget.setState', [patch]);
      },
      getState: function() { return Promise.resolve(Object.assign({}, state)); },
      emitPort: function(portId, payload) { return callHost('widget.emitPort', [portId, payload]); },
      onPortInput: function(portId, fn) { return addEvent('port:' + portId, fn); }
    },
    storage: {
      get: function(key) { return callHost('storage.get', [key]); },
      set: function(key, val) { return callHost('storage.set', [key, val]); },
      remove: function(key) { return callHost('storage.remove', [key]); },
      keys: function() { return callHost('storage.keys', []); }
    },
    notification: {
      show: function(kind, msg) { return callHost('notification.show', [kind, msg]); }
    },
    theme: {
      getCurrentTokens: function() { return callHost('theme.getCurrentTokens', []); },
      onThemeChange: function(fn) { return addEvent('theme.changed', fn); }
    },
    network: {
      fetch: function(url, options) { return callHost('network.fetch', [url, options]); }
    },
    event: {
      on: addEvent
    }
  };
  window.yuzu = yuzu;

  function activeBreakpoint() {
    if (BOOT.forcedBreakpoint) return BOOT.forcedBreakpoint;
    const w = window.innerWidth || 640;
    const rc = BOOT.responsiveConfig || {};
    if (w <= (rc.mobileMaxPx || 480)) return 'mobile';
    if (w <= (rc.tabletMaxPx || 768)) return 'tablet';
    return 'desktop';
  }

  function resolveStyle(node) {
    const bp = activeBreakpoint();
    const base = Object.assign({}, node.style || {});
    if (bp === 'tablet' && node.responsive && node.responsive.tablet) {
      Object.assign(base, node.responsive.tablet);
    } else if (bp === 'mobile') {
      if (node.responsive && node.responsive.tablet) Object.assign(base, node.responsive.tablet);
      if (node.responsive && node.responsive.mobile) Object.assign(base, node.responsive.mobile);
    } else if (bp === 'custom' && node.responsive && node.responsive.custom) {
      Object.assign(base, node.responsive.custom);
    }
    const ov = uiOverrides[node.id];
    if (ov && ov.stylePatch) Object.assign(base, ov.stylePatch);
    if (ov && ov.hidden !== undefined) base.hidden = ov.hidden;
    return base;
  }

  function applyNodeStyle(el, style) {
    if (!style) return;
    if (style.hidden) { el.style.display = 'none'; return; }
    if (style.backgroundColor) el.style.backgroundColor = style.backgroundColor;
    if (style.color) el.style.color = style.color;
    if (style.borderColor) el.style.borderColor = style.borderColor;
    if (style.borderWidth) el.style.borderWidth = style.borderWidth;
    if (style.borderStyle) el.style.borderStyle = style.borderStyle;
    if (style.borderRadius) el.style.borderRadius = style.borderRadius;
    if (style.padding) el.style.padding = style.padding;
    if (style.margin) el.style.margin = style.margin;
    if (style.gap) el.style.gap = style.gap;
    if (style.fontSize) el.style.fontSize = style.fontSize;
    if (style.fontWeight) el.style.fontWeight = style.fontWeight;
    if (style.textAlign) el.style.textAlign = style.textAlign;
    if (style.opacity !== undefined) el.style.opacity = String(style.opacity);
    if (style.width) el.style.width = style.width;
    if (style.height) el.style.height = style.height;
    if (style.maxHeight) el.style.maxHeight = style.maxHeight;
    if (style.overflow) el.style.overflow = style.overflow;
    if (style.columns) el.style.gridTemplateColumns = 'repeat(' + style.columns + ', minmax(0, 1fr))';
    if (style.direction) el.style.flexDirection = style.direction;
    if (style.align) el.style.alignItems = style.align;
    if (style.justify) el.style.justifyContent = style.justify === 'between' ? 'space-between' : style.justify === 'around' ? 'space-around' : style.justify;
    if (style.order !== undefined) el.style.order = String(style.order);
  }

  function handleNodeClick(node) {
    const ev = node.events || {};
    if (ev.behaviorTriggers && ev.behaviorTriggers.onClick) {
      fireBehaviorNode(ev.behaviorTriggers.onClick, { nodeId: node.id });
    }
    fireBehaviorKind('event.onClick', function(bn) {
      return bn.config && bn.config.targetComponentId === node.id;
    }, { nodeId: node.id });

    const action = ev.onClickAction || 'none';
    if (action === 'notify') {
      yuzu.notification.show('ok', renderInterp(ev.actionParam || node.props.text || 'Action triggered')).catch(reportError);
    } else if (action === 'increment-state') {
      const key = ev.actionParam || 'count';
      const next = Number(state[key] || 0) + 1;
      yuzu.widget.setState({ [key]: next }).catch(reportError);
      if (BOOT.permissions.includes('storage.write')) {
        yuzu.storage.set(key, next).catch(function(){});
      }
      fireBehaviorKind('event.onValueChange', function(bn) {
        return !bn.config || !bn.config.stateKey || bn.config.stateKey === key;
      }, next);
    } else if (action === 'run-code') {
      yuzu.execution.run().catch(reportError);
    } else if (action === 'insert-snippet') {
      yuzu.editor.insertText(ev.actionParam || '').catch(reportError);
    } else if (action === 'emit-port') {
      yuzu.widget.emitPort(ev.actionParam || 'output', Object.assign({}, state)).catch(reportError);
    } else if (action === 'open-modal') {
      openModalId = node.id;
      render();
    } else if (action === 'custom-handler' && ev.customHandlerName) {
      const fn = customHandlers.get(ev.customHandlerName) || window[ev.customHandlerName];
      if (typeof fn === 'function') Promise.resolve().then(fn).catch(reportError);
    }
  }

  function buildElement(node) {
    const p = node.props || {};
    const stateKey = p.stateKey || (node.events && node.events.onChangeStateKey);
    const ov = uiOverrides[node.id] || {};
    const boundText = resolveBoundValue(node, 'props.text');
    const resolvedText = ov.text !== undefined ? ov.text : (boundText !== undefined ? String(boundText) : renderInterp(p.text || node.label));
    let el;

    switch (node.type) {
      case 'text': {
        el = document.createElement('div');
        el.textContent = resolvedText;
        break;
      }
      case 'badge': {
        el = document.createElement('span');
        el.className = 'yuzu-badge';
        el.textContent = resolvedText;
        if (p.tone === 'accent') { el.style.borderColor = 'var(--yuzu-accent)'; el.style.color = 'var(--yuzu-accent)'; }
        if (p.tone === 'green') { el.style.borderColor = 'var(--yuzu-green)'; el.style.color = 'var(--yuzu-green)'; }
        if (p.tone === 'red') { el.style.borderColor = 'var(--yuzu-red)'; el.style.color = 'var(--yuzu-red)'; }
        break;
      }
      case 'divider': {
        el = document.createElement('hr');
        el.style.border = 'none';
        el.style.borderTop = '1px solid var(--yuzu-border)';
        el.style.margin = '4px 0';
        break;
      }
      case 'spacer': {
        el = document.createElement('div');
        el.style.height = p.spacerSize || '12px';
        break;
      }
      case 'icon': {
        el = document.createElement('span');
        el.className = 'yuzu-badge';
        el.textContent = p.iconName || 'Sparkles';
        break;
      }
      case 'button': {
        el = document.createElement('button');
        el.type = 'button';
        el.className = 'yuzu-btn' + (p.tone === 'accent' ? ' accent' : '');
        el.textContent = resolvedText;
        el.addEventListener('click', function() { handleNodeClick(node); });
        break;
      }
      case 'input':
      case 'number-input':
      case 'date-input': {
        el = document.createElement('input');
        el.type = node.type === 'number-input' ? 'number' : node.type === 'date-input' ? 'date' : 'text';
        el.className = 'yuzu-input';
        el.placeholder = p.placeholder || '';
        if (node.type === 'number-input') {
          if (p.min !== undefined) el.min = String(p.min);
          if (p.max !== undefined) el.max = String(p.max);
          if (p.step !== undefined) el.step = String(p.step);
        }
        el.value = stateKey && state[stateKey] !== undefined ? String(state[stateKey]) : String(p.defaultValue ?? p.dateValue ?? '');
        el.addEventListener('input', function(e) {
          const val = node.type === 'number-input' ? Number(e.target.value) : e.target.value;
          if (stateKey) { state[stateKey] = val; emitTelemetry(); }
          fireBehaviorKind('event.onInputChange', function(bn) {
            return !bn.config || !bn.config.targetComponentId || bn.config.targetComponentId === node.id;
          }, val);
        });
        break;
      }
      case 'textarea': {
        el = document.createElement('textarea');
        el.rows = 3;
        el.className = 'yuzu-textarea';
        el.placeholder = p.placeholder || '';
        el.value = stateKey && state[stateKey] !== undefined ? String(state[stateKey]) : String(p.defaultValue || '');
        el.addEventListener('input', function(e) {
          if (stateKey) { state[stateKey] = e.target.value; emitTelemetry(); }
        });
        break;
      }
      case 'checkbox': {
        el = document.createElement('label');
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.gap = '6px';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = Boolean(stateKey && state[stateKey] !== undefined ? state[stateKey] : p.defaultValue);
        cb.addEventListener('change', function(e) {
          if (stateKey) { state[stateKey] = e.target.checked; emitTelemetry(); render(); }
        });
        el.appendChild(cb);
        el.appendChild(document.createTextNode(p.text || node.label));
        break;
      }
      case 'toggle': {
        el = document.createElement('div');
        el.className = 'yuzu-toggle';
        const isOn = Boolean(stateKey && state[stateKey] !== undefined ? state[stateKey] : p.defaultValue);
        const track = document.createElement('div');
        track.className = 'yuzu-toggle-track' + (isOn ? ' on' : '');
        const knob = document.createElement('div');
        knob.className = 'yuzu-toggle-knob';
        track.appendChild(knob);
        const lbl = document.createElement('span');
        lbl.textContent = p.text || node.label;
        el.appendChild(track);
        el.appendChild(lbl);
        el.addEventListener('click', function() {
          if (stateKey) { state[stateKey] = !isOn; emitTelemetry(); render(); }
        });
        break;
      }
      case 'radio': {
        el = document.createElement('div');
        el.className = 'yuzu-stack';
        (p.options || ['Option A', 'Option B']).forEach(function(opt) {
          const lbl = document.createElement('label');
          lbl.style.display = 'flex';
          lbl.style.alignItems = 'center';
          lbl.style.gap = '6px';
          const r = document.createElement('input');
          r.type = 'radio';
          r.name = node.id;
          r.checked = stateKey ? state[stateKey] === opt : false;
          r.addEventListener('change', function() { if (stateKey) { state[stateKey] = opt; emitTelemetry(); } });
          lbl.appendChild(r);
          lbl.appendChild(document.createTextNode(opt));
          el.appendChild(lbl);
        });
        break;
      }
      case 'select':
      case 'dropdown': {
        el = document.createElement('select');
        el.className = 'yuzu-select';
        (p.options || ['Default']).forEach(function(opt) {
          const o = document.createElement('option');
          o.value = opt;
          o.textContent = opt;
          if (stateKey && state[stateKey] === opt) o.selected = true;
          el.appendChild(o);
        });
        el.addEventListener('change', function(e) {
          if (stateKey) { state[stateKey] = e.target.value; emitTelemetry(); }
        });
        break;
      }
      case 'slider': {
        el = document.createElement('input');
        el.type = 'range';
        el.min = String(p.min ?? 0);
        el.max = String(p.max ?? 100);
        el.step = String(p.step ?? 1);
        el.value = String(stateKey && state[stateKey] !== undefined ? state[stateKey] : (p.defaultValue ?? 50));
        el.addEventListener('input', function(e) { if (stateKey) { state[stateKey] = Number(e.target.value); emitTelemetry(); } });
        break;
      }
      case 'progress': {
        el = document.createElement('div');
        const track = document.createElement('div');
        track.className = 'yuzu-progress-track';
        const fill = document.createElement('div');
        fill.className = 'yuzu-progress-fill';
        const boundProg = resolveBoundValue(node, 'props.progressValue');
        const rawVal = boundProg !== undefined ? Number(boundProg) : (stateKey && typeof state[stateKey] === 'number' ? Number(state[stateKey]) : Number(p.progressValue ?? 50));
        const maxVal = Number(p.max || 100);
        const pct = Math.max(0, Math.min(100, Math.round((rawVal / (maxVal || 100)) * 100)));
        fill.style.width = pct + '%';
        track.appendChild(fill);
        el.appendChild(track);
        break;
      }
      case 'statistic': {
        el = document.createElement('div');
        el.className = 'yuzu-card';
        const l = document.createElement('div');
        l.style.fontSize = '10px';
        l.style.color = 'var(--yuzu-text-muted)';
        l.textContent = renderInterp(p.statLabel || node.label);
        const v = document.createElement('div');
        v.style.fontSize = '18px';
        v.style.fontWeight = '700';
        const bVal = resolveBoundValue(node, 'props.statValue');
        v.textContent = bVal !== undefined ? String(bVal) : renderInterp(p.statValue || '0');
        el.appendChild(l);
        el.appendChild(v);
        if (p.statDelta) {
          const d = document.createElement('div');
          d.style.fontSize = '10px';
          d.style.color = 'var(--yuzu-green)';
          d.textContent = renderInterp(p.statDelta);
          el.appendChild(d);
        }
        break;
      }
      case 'key-value': {
        el = document.createElement('div');
        el.className = 'yuzu-card yuzu-stack';
        (p.pairs || [{ key: 'Key', value: 'Value' }]).forEach(function(pair) {
          const row = document.createElement('div');
          row.style.display = 'flex';
          row.style.justifyContent = 'space-between';
          row.style.gap = '8px';
          const kSpan = document.createElement('span');
          kSpan.style.color = 'var(--yuzu-text-muted)';
          kSpan.textContent = pair.key;
          const vSpan = document.createElement('span');
          vSpan.style.fontWeight = '600';
          vSpan.textContent = renderInterp(pair.value);
          row.appendChild(kSpan);
          row.appendChild(vSpan);
          el.appendChild(row);
        });
        break;
      }
      case 'table': {
        el = document.createElement('table');
        el.className = 'yuzu-table';
        const thead = document.createElement('thead');
        const hr = document.createElement('tr');
        (p.headers || ['Col 1', 'Col 2']).forEach(function(h) {
          const th = document.createElement('th');
          th.textContent = h;
          hr.appendChild(th);
        });
        thead.appendChild(hr);
        el.appendChild(thead);
        const tbody = document.createElement('tbody');
        const boundRows = resolveBoundValue(node, 'props.rows');
        const rowsData = Array.isArray(boundRows) ? boundRows : (p.rows || [['Item', 'Value']]);
        rowsData.forEach(function(row) {
          const tr = document.createElement('tr');
          (Array.isArray(row) ? row : [row]).forEach(function(cell) {
            const td = document.createElement('td');
            td.textContent = renderInterp(String(cell));
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        el.appendChild(tbody);
        break;
      }
      case 'chart': {
        el = document.createElement('div');
        el.className = 'yuzu-card';
        el.style.display = 'flex';
        el.style.alignItems = 'flex-end';
        el.style.gap = '6px';
        el.style.height = '76px';
        const boundChart = resolveBoundValue(node, 'props.chartValues');
        const vals = Array.isArray(boundChart) ? boundChart.map(Number) : (p.chartValues || [30, 60, 45, 85]);
        const maxV = Math.max.apply(null, vals.concat([1]));
        vals.forEach(function(v) {
          const bar = document.createElement('div');
          bar.style.flex = '1';
          bar.style.height = Math.max(8, Math.round((v / maxV) * 52)) + 'px';
          bar.style.background = 'var(--yuzu-accent)';
          bar.style.borderRadius = '2px';
          el.appendChild(bar);
        });
        break;
      }
      case 'list': {
        el = document.createElement('ul');
        el.style.margin = '0';
        el.style.paddingLeft = '16px';
        const boundItems = resolveBoundValue(node, 'props.items');
        const itemsList = Array.isArray(boundItems) ? boundItems : (p.items || ['First item', 'Second item']);
        itemsList.forEach(function(item) {
          const li = document.createElement('li');
          li.textContent = renderInterp(String(item));
          el.appendChild(li);
        });
        break;
      }
      case 'container':
      case 'vstack':
      case 'hstack':
      case 'stack':
      case 'grid':
      case 'flex':
      case 'scroll-area':
      case 'overlay': {
        el = document.createElement('div');
        el.className =
          node.type === 'grid'
            ? 'yuzu-grid'
            : node.type === 'flex'
            ? 'yuzu-flex'
            : node.type === 'hstack'
            ? 'yuzu-hstack'
            : node.type === 'scroll-area'
            ? 'yuzu-scroll-area yuzu-stack'
            : node.type === 'overlay'
            ? 'yuzu-overlay yuzu-stack'
            : 'yuzu-card yuzu-stack';
        (node.children || []).forEach(function(child) {
          el.appendChild(buildElement(child));
        });
        break;
      }
      case 'tabs': {
        el = document.createElement('div');
        el.className = 'yuzu-card yuzu-stack';
        const bar = document.createElement('div');
        bar.className = 'yuzu-flex';
        const activeKey = '__tab_' + node.id;
        const tabs = p.tabsList || ['Tab 1', 'Tab 2'];
        const curTab = state[activeKey] || tabs[0];
        tabs.forEach(function(t) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'yuzu-btn' + (curTab === t ? ' accent' : '');
          b.textContent = t;
          b.addEventListener('click', function() { state[activeKey] = t; render(); });
          bar.appendChild(b);
        });
        el.appendChild(bar);
        (node.children || []).forEach(function(child) {
          el.appendChild(buildElement(child));
        });
        break;
      }
      case 'accordion': {
        el = document.createElement('div');
        el.className = 'yuzu-stack';
        (p.accordionItems || [{ title: 'Section 1', body: 'Details...', open: true }]).forEach(function(sec, idx) {
          const card = document.createElement('div');
          card.className = 'yuzu-card';
          const k = node.id + '_' + idx;
          const isOpen = k in accordionOpenMap ? accordionOpenMap[k] : Boolean(sec.open);
          const hdr = document.createElement('button');
          hdr.type = 'button';
          hdr.className = 'yuzu-btn';
          hdr.style.width = '100%';
          hdr.style.textAlign = 'left';
          hdr.textContent = (isOpen ? '▾ ' : '▸ ') + sec.title;
          hdr.addEventListener('click', function() { accordionOpenMap[k] = !isOpen; render(); });
          card.appendChild(hdr);
          if (isOpen) {
            const body = document.createElement('div');
            body.style.marginTop = '6px';
            body.textContent = renderInterp(sec.body);
            card.appendChild(body);
          }
          el.appendChild(card);
        });
        break;
      }
      case 'modal': {
        el = document.createElement('div');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'yuzu-btn';
        btn.textContent = p.text || 'Open Dialog';
        btn.addEventListener('click', function() { openModalId = node.id; render(); });
        el.appendChild(btn);
        if (openModalId === node.id || openModalId === '__modal') {
          const bd = document.createElement('div');
          bd.className = 'yuzu-modal-backdrop';
          const box = document.createElement('div');
          box.className = 'yuzu-modal-box';
          const h = document.createElement('div');
          h.style.fontWeight = '700';
          h.style.marginBottom = '6px';
          h.textContent = p.modalTitle || node.label;
          const b = document.createElement('div');
          b.style.marginBottom = '10px';
          b.textContent = renderInterp(p.modalBody || 'Modal content');
          const close = document.createElement('button');
          close.type = 'button';
          close.className = 'yuzu-btn accent';
          close.textContent = 'Close';
          close.addEventListener('click', function() { openModalId = null; render(); });
          box.appendChild(h);
          box.appendChild(b);
          box.appendChild(close);
          bd.appendChild(box);
          el.appendChild(bd);
        }
        break;
      }
      case 'popover':
      case 'tooltip':
      case 'context-menu': {
        el = document.createElement('div');
        el.className = 'yuzu-card';
        el.title = p.tooltipText || p.text || '';
        const trig = document.createElement('div');
        trig.style.cursor = 'pointer';
        trig.textContent = renderInterp(p.text || p.tooltipText || node.label);
        trig.addEventListener('click', function() {
          if (node.type === 'popover') popoverOpenMap[node.id] = !popoverOpenMap[node.id];
          if (node.type === 'context-menu') contextMenuOpenMap[node.id] = !contextMenuOpenMap[node.id];
          render();
        });
        el.appendChild(trig);
        if (node.type === 'popover' && popoverOpenMap[node.id]) {
          const pop = document.createElement('div');
          pop.style.marginTop = '6px';
          pop.style.padding = '6px';
          pop.style.border = '1px solid var(--yuzu-border)';
          pop.textContent = renderInterp(p.tooltipText || 'Popover detail');
          el.appendChild(pop);
        }
        if (node.type === 'context-menu' && contextMenuOpenMap[node.id]) {
          const menu = document.createElement('div');
          menu.className = 'yuzu-stack';
          menu.style.marginTop = '6px';
          (p.menuItems || ['Action 1', 'Action 2']).forEach(function(mi) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'yuzu-btn';
            b.textContent = mi;
            b.addEventListener('click', function() {
              yuzu.notification.show('ok', 'Menu: ' + mi).catch(reportError);
              contextMenuOpenMap[node.id] = false;
              render();
            });
            menu.appendChild(b);
          });
          el.appendChild(menu);
        }
        break;
      }
      case 'code-display': {
        el = document.createElement('pre');
        el.className = 'yuzu-code-block';
        el.textContent = p.codeContent || '// Code snippet';
        break;
      }
      case 'markdown': {
        el = document.createElement('div');
        el.className = 'yuzu-card';
        el.style.whiteSpace = 'pre-wrap';
        el.textContent = renderInterp(p.markdownContent || 'Markdown content');
        break;
      }
      case 'terminal': {
        el = document.createElement('pre');
        el.className = 'yuzu-terminal';
        el.textContent = (p.terminalLines || ['$ ready']).map(renderInterp).join('\\n');
        break;
      }
      case 'file-explorer': {
        el = document.createElement('div');
        el.className = 'yuzu-card yuzu-stack';
        (p.explorerFiles || [{ name: 'main.cpp', kind: 'file', depth: 0 }]).forEach(function(f) {
          const row = document.createElement('div');
          row.style.paddingLeft = ((f.depth || 0) * 12) + 'px';
          row.style.fontFamily = 'monospace';
          row.textContent = (f.kind === 'folder' ? '[dir] ' : '      ') + f.name;
          el.appendChild(row);
        });
        break;
      }
      case 'image': {
        el = document.createElement('img');
        el.alt = p.alt || node.label;
        if (typeof p.src === 'string' && p.src) {
          const isRelative = p.src.startsWith('/') && !p.src.startsWith('//');
          const isLocalData = /^data:image\\//i.test(p.src) || /^blob:/i.test(p.src);
          const isRemoteHttps = /^https:/i.test(p.src);
          if (isLocalData || isRelative || (BOOT.allowNetwork && isRemoteHttps)) {
            el.src = p.src;
          }
        }
        el.style.maxWidth = '100%';
        el.style.borderRadius = '4px';
        break;
      }
      case 'video': {
        el = document.createElement('video');
        el.controls = true;
        if (typeof p.src === 'string' && p.src) {
          const isRelative = p.src.startsWith('/') && !p.src.startsWith('//');
          const isLocalData = /^data:video\\//i.test(p.src) || /^blob:/i.test(p.src);
          const isRemoteHttps = /^https:/i.test(p.src);
          if (isLocalData || isRelative || (BOOT.allowNetwork && isRemoteHttps)) {
            el.src = p.src;
          }
        }
        el.style.maxWidth = '100%';
        break;
      }
      default: {
        el = document.createElement('div');
        el.textContent = resolvedText;
      }
    }

    const finalStyle = resolveStyle(node);
    applyNodeStyle(el, finalStyle);
    return el;
  }

  function render() {
    const root = document.getElementById('yuzu-ext-root');
    if (!root) return;
    root.innerHTML = '';
    if (BOOT.isPluginSandbox) return;
    const container = document.createElement('div');
    const bp = activeBreakpoint();
    const rootOv = (BOOT.responsiveConfig && BOOT.responsiveConfig.rootOverrides && BOOT.responsiveConfig.rootOverrides[bp]) || {};
    const layout = rootOv.layout || BOOT.rootLayout;
    container.className =
      layout === 'grid'
        ? 'yuzu-grid'
        : layout === 'flex'
        ? 'yuzu-flex'
        : layout === 'hstack'
        ? 'yuzu-hstack'
        : 'yuzu-stack';
    if (rootOv.columns && layout === 'grid') {
      container.style.gridTemplateColumns = 'repeat(' + rootOv.columns + ', minmax(0, 1fr))';
    }
    if (rootOv.gap) container.style.gap = rootOv.gap;
    (BOOT.nodes || []).forEach(function(node) {
      container.appendChild(buildElement(node));
    });
    root.appendChild(container);
  }

  // Hydrate initial Data Sources (JSON & HTTP)
  (BOOT.dataSources || []).forEach(function(ds) {
    if (ds.kind === 'json' && ds.config && ds.config.jsonText) {
      try {
        const parsed = JSON.parse(ds.config.jsonText);
        dataSourceValues[ds.name] = applyTransforms(parsed, ds.transforms);
      } catch (_) {}
    } else if (ds.kind === 'http' && ds.autoLoad && ds.config && ds.config.url) {
      yuzu.network.fetch(ds.config.url, { method: ds.config.method || 'GET', headers: ds.config.headers || {} })
        .then(function(res) {
          let val = res.body;
          try { val = JSON.parse(res.body); } catch (_) {}
          dataSourceValues[ds.name] = applyTransforms(val, ds.transforms);
          render();
          emitTelemetry();
        })
        .catch(function(err) {
          if (ds.config.fallbackValue !== undefined) dataSourceValues[ds.name] = ds.config.fallbackValue;
          reportError(err);
        });
    }
  });

  window.addEventListener('error', function(ev) {
    var msg = (ev && ev.message) ? ev.message : 'Script error inside sandbox';
    if (ev && ev.error && ev.error.message) msg = ev.error.message;
    reportError({ message: msg });
  });
  window.addEventListener('unhandledrejection', function(ev) {
    var reason = ev && ev.reason;
    reportError(reason || { message: 'Unhandled promise rejection in sandbox' });
  });

  function emitReady(settled) {
    var root = document.getElementById('yuzu-ext-root');
    var nodeCount = Array.isArray(BOOT.nodes) ? BOOT.nodes.length : 0;
    var hasDomContent = Boolean(root && (root.textContent.trim().length > 0 || root.querySelector('input,textarea,select,button,img,video,canvas,svg,table,iframe,hr,[role],.yuzu-card,.yuzu-divider')));
    window.parent.postMessage({
      __yuzuExt: true,
      type: 'ready',
      instanceToken: BOOT.instanceToken,
      extensionId: BOOT.extensionId,
      nodeCount: nodeCount,
      hasDomContent: hasDomContent,
      settled: Boolean(settled)
    }, '*');
  }

  window.__yuzuExtRuntime = {
    reportError: reportError,
    registerCustomHandler: function(name, fn) { customHandlers.set(name, fn); },
    fireBehaviorKind: fireBehaviorKind,
    getMountHandler: function() { return mountHandler; },
    emitReady: emitReady
  };

  window.addEventListener('resize', render);
  render();
  emitTelemetry();
  emitReady(false);
})();
</script>
${
  userScript.trim().length > 0
    ? `<script>
(function() {
  var rt = window.__yuzuExtRuntime;
  try {
    ${esc(userScript)}
    if (typeof analyzeActiveEditor === 'function' && rt) {
      rt.registerCustomHandler('analyzeActiveEditor', analyzeActiveEditor);
    }
    if (rt) {
      rt.fireBehaviorKind('event.onLoad', null, {});
      var mh = rt.getMountHandler();
      if (typeof mh === 'function') {
        Promise.resolve()
          .then(mh)
          .catch(function(err) { rt.reportError(err); })
          .finally(function() { rt.emitReady(true); });
      } else {
        rt.emitReady(true);
      }
    }
  } catch (err) {
    if (rt) {
      rt.reportError(err);
      rt.emitReady(true);
    }
  }
})();
</script>`
    : `<script>if (window.__yuzuExtRuntime) window.__yuzuExtRuntime.emitReady(true);</script>`
}
</body>
</html>`;
}
