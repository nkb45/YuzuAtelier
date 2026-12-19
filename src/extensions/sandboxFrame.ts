import type {
  ExtensionManifest,
  VisualBuilderDocument,
  VisualNode,
} from './types';
import { extractCodeOnlyBlock } from './templates';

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
}

export function buildWidgetSandboxSrcdoc(params: {
  extensionId: string;
  instanceToken: string;
  manifest: ExtensionManifest;
  visualDoc?: VisualBuilderDocument;
  entryJs?: string;
  customCss?: string;
  initialState?: Record<string, unknown>;
  theme: SandboxThemeSnapshot;
  isPluginSandbox?: boolean;
}): string {
  const {
    extensionId,
    instanceToken,
    manifest,
    visualDoc,
    entryJs = '',
    customCss = '',
    initialState = {},
    theme,
    isPluginSandbox = false,
  } = params;

  const userScript = (() => {
    const codeOnly = extractCodeOnlyBlock(entryJs);
    if (codeOnly) return codeOnly;
    // Strip export statements if developer wrote raw ES module syntax
    return entryJs
      .replace(/export\s+const\s+widgetSchema\s*=\s*\{[\s\S]*?\n\};\s*/g, '')
      .replace(/export\s+const\s+pluginWorkflow\s*=\s*\{[\s\S]*?\n\};\s*/g, '');
  })();

  const safeNodes: VisualNode[] = visualDoc?.nodes || [];
  const mergedInitialState = {
    ...(visualDoc?.initialState || {}),
    ...initialState,
  };

  // Escape closing script tags inside JSON or CSS payloads
  const esc = (raw: string) => raw.replace(/<\/script/gi, '<\\/script');

  const payloadJson = esc(
    JSON.stringify({
      extensionId,
      instanceToken,
      manifestName: manifest.displayName,
      permissions: manifest.permissions || [],
      rootLayout: visualDoc?.rootLayout || 'stack',
      nodes: safeNodes,
      initialState: mergedInitialState,
      isPluginSandbox,
    })
  );

  const safeCss = customCss.replace(/<\/style/gi, '');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https: data: blob:; media-src https: data: blob:; font-src data:;" />
<style>
:root {
  --yuzu-bg: ${theme.background};
  --yuzu-surface: ${theme.surface};
  --yuzu-surface-alt: ${theme.surfaceAlt};
  --yuzu-border: ${theme.border};
  --yuzu-text: ${theme.text};
  --yuzu-text-muted: ${theme.textMuted};
  --yuzu-accent: ${theme.accent};
  --yuzu-accent-text: ${theme.accentText};
  --yuzu-green: ${theme.green};
  --yuzu-red: ${theme.red};
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: transparent;
  color: var(--yuzu-text);
  font-family: 'DM Sans', system-ui, -apple-system, sans-serif;
  font-size: 12px;
  line-height: 1.45;
}
body { padding: 10px; }
.yuzu-stack { display: flex; flex-direction: column; gap: 8px; }
.yuzu-flex { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.yuzu-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.yuzu-btn {
  padding: 6px 10px;
  border: 1px solid var(--yuzu-border);
  border-radius: 4px;
  background: var(--yuzu-surface-alt);
  color: var(--yuzu-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.yuzu-btn.accent {
  background: var(--yuzu-accent);
  border-color: var(--yuzu-accent);
  color: var(--yuzu-accent-text);
}
.yuzu-input, .yuzu-textarea, .yuzu-select {
  width: 100%;
  padding: 6px 8px;
  border: 1px solid var(--yuzu-border);
  border-radius: 4px;
  background: var(--yuzu-surface);
  color: var(--yuzu-text);
  font-size: 12px;
}
.yuzu-card {
  border: 1px solid var(--yuzu-border);
  background: var(--yuzu-surface-alt);
  border-radius: 4px;
  padding: 8px;
}
.yuzu-badge {
  display: inline-block;
  padding: 2px 6px;
  border: 1px solid var(--yuzu-border);
  border-radius: 3px;
  font-size: 10px;
  font-weight: 600;
}
.yuzu-table { width: 100%; border-collapse: collapse; font-size: 11px; }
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
  border-radius: 2px;
  overflow: hidden;
}
.yuzu-progress-fill {
  height: 100%;
  background: var(--yuzu-accent);
  transition: width 150ms ease;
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
  border: 1px solid var(--yuzu-border);
  border-radius: 6px;
  padding: 12px;
  width: 100%;
  max-width: 320px;
}
${safeCss}
</style>
</head>
<body>
<div id="yuzu-ext-root" class="yuzu-ext-root"></div>
<script>
(function() {
  const BOOT = ${payloadJson};
  const state = Object.assign({}, BOOT.initialState || {});
  const pending = new Map();
  const eventListeners = new Map();
  const commandHandlers = new Map();
  const customHandlers = new Map();
  let mountHandler = null;
  let openModalId = null;

  function makeReqId() {
    return 'rpc_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();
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
    } else if (msg.type === 'run-command') {
      const fn = commandHandlers.get(msg.commandId);
      if (fn) {
        Promise.resolve().then(fn).catch(reportError);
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

  function renderInterp(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/\\{\\{(\\w+)\\}\\}/g, function(_, key) {
      return state[key] !== undefined ? String(state[key]) : '';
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

  function applyNodeStyle(el, style) {
    if (!style) return;
    if (style.backgroundColor) el.style.backgroundColor = style.backgroundColor;
    if (style.color) el.style.color = style.color;
    if (style.borderColor) {
      el.style.borderColor = style.borderColor;
      if (!el.style.borderStyle) el.style.borderStyle = 'solid';
      if (!el.style.borderWidth) el.style.borderWidth = style.borderWidth || '1px';
    } else if (style.borderWidth) {
      el.style.borderWidth = style.borderWidth;
      el.style.borderStyle = 'solid';
    }
    if (style.borderRadius) el.style.borderRadius = style.borderRadius;
    if (style.padding) el.style.padding = style.padding;
    if (style.margin) el.style.margin = style.margin;
    if (style.gap) el.style.gap = style.gap;
    if (style.fontFamily) el.style.fontFamily = style.fontFamily;
    if (style.fontSize) el.style.fontSize = style.fontSize;
    if (style.fontWeight) el.style.fontWeight = style.fontWeight;
    if (style.width) el.style.width = style.width;
    if (style.height) el.style.height = style.height;
    if (style.minHeight) el.style.minHeight = style.minHeight;
    if (style.opacity) el.style.opacity = style.opacity;
    if (style.flex) el.style.flex = style.flex;
    if (style.boxShadow && style.boxShadow !== 'none') {
      el.style.boxShadow =
        style.boxShadow === 'sm' ? '0 1px 3px rgba(0,0,0,0.12)' :
        style.boxShadow === 'md' ? '0 4px 12px rgba(0,0,0,0.16)' :
        style.boxShadow === 'lg' ? '0 10px 24px rgba(0,0,0,0.22)' : style.boxShadow;
    }
    if (style.align) {
      el.style.alignItems = style.align === 'start' ? 'flex-start' : style.align === 'end' ? 'flex-end' : style.align;
    }
    if (style.justify) {
      el.style.justifyContent =
        style.justify === 'start' ? 'flex-start' :
        style.justify === 'end' ? 'flex-end' :
        style.justify === 'between' ? 'space-between' :
        style.justify === 'around' ? 'space-around' : style.justify;
    }
  }

  function handleNodeClick(node) {
    if (node.disabled) return;
    const ev = node.events || {};
    const action = ev.onClickAction || 'none';
    if (action === 'notify') {
      yuzu.notification.show(ev.notificationKind || 'ok', renderInterp(ev.actionParam || node.props.text || 'Action triggered')).catch(reportError);
    } else if (action === 'increment-state') {
      const key = ev.actionParam || 'count';
      const next = Number(state[key] || 0) + 1;
      yuzu.widget.setState({ [key]: next }).catch(reportError);
      if (BOOT.permissions.includes('storage.write')) {
        yuzu.storage.set(key, next).catch(function(){});
      }
    } else if (action === 'save-data') {
      const key = ev.storageKey || ev.actionParam || (node.props && node.props.stateKey) || 'savedValue';
      const val = state[key] !== undefined ? state[key] : (ev.targetValue || '');
      yuzu.storage.set(key, val)
        .then(function() {
          if (BOOT.permissions.includes('notification.show')) {
            yuzu.notification.show('ok', 'Saved "' + key + '".').catch(function(){});
          }
        })
        .catch(reportError);
    } else if (action === 'update-widget' || action === 'update-component') {
      const key = ev.targetStateKey || ev.actionParam || 'value';
      const val = renderInterp(ev.targetValue || ev.actionParam || 'Updated');
      yuzu.widget.setState({ [key]: val }).catch(reportError);
    } else if (action === 'switch-tab') {
      const tabName = ev.actionParam || '';
      if (ev.targetNodeId) {
        state['__tab_' + ev.targetNodeId] = tabName;
      } else {
        Object.keys(BOOT.nodes || []).forEach(function() {});
        const tabsNode = (BOOT.nodes || []).find(function(n) { return n.type === 'tabs'; });
        if (tabsNode) state['__tab_' + tabsNode.id] = tabName;
      }
      render();
    } else if (action === 'open-panel') {
      yuzu.notification.show('ok', 'Requested panel: ' + (ev.panelId || ev.actionParam || 'Output')).catch(reportError);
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
    if (node.hidden) {
      const empty = document.createElement('span');
      empty.style.display = 'none';
      return empty;
    }
    const p = node.props || {};
    const stateKey = p.stateKey || (node.events && node.events.onChangeStateKey);
    let el;

    switch (node.type) {
      case 'heading': {
        const lvl = p.headingLevel === 1 ? 'h1' : p.headingLevel === 2 ? 'h2' : p.headingLevel === 4 ? 'h4' : 'h3';
        el = document.createElement(lvl);
        el.style.margin = '0';
        el.style.lineHeight = '1.25';
        el.style.fontWeight = '700';
        el.style.fontSize = p.headingLevel === 1 ? '20px' : p.headingLevel === 2 ? '16px' : p.headingLevel === 4 ? '13px' : '14.5px';
        el.textContent = renderInterp(p.text || node.label);
        break;
      }
      case 'text': {
        el = document.createElement('div');
        el.textContent = renderInterp(p.text || node.label);
        break;
      }
      case 'badge': {
        el = document.createElement('span');
        el.className = 'yuzu-badge';
        el.textContent = renderInterp(p.text || node.label);
        if (p.tone === 'accent') {
          el.style.borderColor = 'var(--yuzu-accent)';
          el.style.color = 'var(--yuzu-accent)';
        } else if (p.tone === 'green') {
          el.style.borderColor = 'var(--yuzu-green)';
          el.style.color = 'var(--yuzu-green)';
        } else if (p.tone === 'red') {
          el.style.borderColor = 'var(--yuzu-red)';
          el.style.color = 'var(--yuzu-red)';
        }
        break;
      }
      case 'divider': {
        el = document.createElement('hr');
        el.style.border = 'none';
        el.style.borderTop = '1px solid var(--yuzu-border)';
        el.style.margin = '4px 0';
        break;
      }
      case 'icon': {
        el = document.createElement('span');
        el.className = 'yuzu-badge';
        el.textContent = p.iconName || 'Icon';
        break;
      }
      case 'button': {
        el = document.createElement('button');
        el.type = 'button';
        el.disabled = Boolean(node.disabled);
        el.className = 'yuzu-btn' + (p.tone === 'accent' ? ' accent' : '');
        if (p.tone === 'green') { el.style.background = 'var(--yuzu-green)'; el.style.color = '#fff'; el.style.borderColor = 'var(--yuzu-green)'; }
        if (p.tone === 'red') { el.style.background = 'var(--yuzu-red)'; el.style.color = '#fff'; el.style.borderColor = 'var(--yuzu-red)'; }
        el.textContent = renderInterp(p.text || node.label);
        el.addEventListener('click', function() { handleNodeClick(node); });
        break;
      }
      case 'input': {
        el = document.createElement('input');
        el.type = 'text';
        el.disabled = Boolean(node.disabled);
        el.className = 'yuzu-input';
        el.placeholder = p.placeholder || '';
        el.value = stateKey && state[stateKey] !== undefined ? String(state[stateKey]) : String(p.defaultValue || '');
        el.addEventListener('input', function(e) {
          if (stateKey) state[stateKey] = e.target.value;
        });
        break;
      }
      case 'textarea': {
        el = document.createElement('textarea');
        el.rows = 3;
        el.disabled = Boolean(node.disabled);
        el.className = 'yuzu-textarea';
        el.placeholder = p.placeholder || '';
        el.value = stateKey && state[stateKey] !== undefined ? String(state[stateKey]) : String(p.defaultValue || '');
        el.addEventListener('input', function(e) {
          if (stateKey) state[stateKey] = e.target.value;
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
        cb.disabled = Boolean(node.disabled);
        cb.checked = Boolean(stateKey ? state[stateKey] : p.defaultValue);
        cb.addEventListener('change', function(e) {
          if (stateKey) { state[stateKey] = e.target.checked; render(); }
        });
        el.appendChild(cb);
        el.appendChild(document.createTextNode(p.text || node.label));
        break;
      }
      case 'toggle': {
        const checked = Boolean(stateKey ? state[stateKey] : p.defaultValue);
        el = document.createElement('label');
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.justifyContent = 'space-between';
        el.style.gap = '8px';
        el.style.cursor = node.disabled ? 'not-allowed' : 'pointer';
        const txt = document.createElement('span');
        txt.textContent = p.text || node.label;
        const track = document.createElement('button');
        track.type = 'button';
        track.disabled = Boolean(node.disabled);
        track.style.width = '36px';
        track.style.height = '20px';
        track.style.borderRadius = '999px';
        track.style.border = '1px solid var(--yuzu-border)';
        track.style.background = checked ? 'var(--yuzu-accent)' : 'var(--yuzu-surface-alt)';
        track.style.position = 'relative';
        track.style.padding = '0';
        track.style.cursor = 'pointer';
        const knob = document.createElement('span');
        knob.style.position = 'absolute';
        knob.style.top = '2px';
        knob.style.left = checked ? '17px' : '2px';
        knob.style.width = '14px';
        knob.style.height = '14px';
        knob.style.borderRadius = '999px';
        knob.style.background = '#FFFFFF';
        knob.style.transition = 'left 150ms ease';
        track.appendChild(knob);
        track.addEventListener('click', function() {
          if (stateKey) { state[stateKey] = !checked; render(); }
        });
        el.appendChild(txt);
        el.appendChild(track);
        break;
      }
      case 'radio': {
        el = document.createElement('div');
        el.className = 'yuzu-stack';
        const opts = p.options || ['Option A', 'Option B'];
        opts.forEach(function(opt) {
          const lbl = document.createElement('label');
          lbl.style.display = 'flex';
          lbl.style.alignItems = 'center';
          lbl.style.gap = '6px';
          const r = document.createElement('input');
          r.type = 'radio';
          r.name = node.id;
          r.disabled = Boolean(node.disabled);
          r.checked = stateKey ? state[stateKey] === opt : false;
          r.addEventListener('change', function() { if (stateKey) state[stateKey] = opt; });
          lbl.appendChild(r);
          lbl.appendChild(document.createTextNode(opt));
          el.appendChild(lbl);
        });
        break;
      }
      case 'select':
      case 'dropdown': {
        el = document.createElement('select');
        el.disabled = Boolean(node.disabled);
        el.className = 'yuzu-select';
        (p.options || ['Default']).forEach(function(opt) {
          const o = document.createElement('option');
          o.value = opt;
          o.textContent = opt;
          if (stateKey && state[stateKey] === opt) o.selected = true;
          el.appendChild(o);
        });
        el.addEventListener('change', function(e) { if (stateKey) state[stateKey] = e.target.value; });
        break;
      }
      case 'slider': {
        el = document.createElement('input');
        el.type = 'range';
        el.disabled = Boolean(node.disabled);
        el.min = String(p.min ?? 0);
        el.max = String(p.max ?? 100);
        el.step = String(p.step ?? 1);
        el.value = String(stateKey && state[stateKey] !== undefined ? state[stateKey] : (p.defaultValue ?? 50));
        el.addEventListener('input', function(e) { if (stateKey) state[stateKey] = Number(e.target.value); });
        break;
      }
      case 'data-display': {
        el = document.createElement('div');
        el.className = 'yuzu-card';
        const lbl = document.createElement('div');
        lbl.style.fontSize = '10px';
        lbl.style.color = 'var(--yuzu-text-muted)';
        lbl.textContent = p.label || node.label;
        const valRow = document.createElement('div');
        valRow.style.fontVariantNumeric = 'tabular-nums';
        valRow.style.fontWeight = '700';
        const displayRaw = stateKey && state[stateKey] !== undefined ? String(state[stateKey]) : renderInterp(String(p.value ?? p.text ?? '0'));
        valRow.textContent = displayRaw + (p.unit ? ' ' + p.unit : '');
        el.appendChild(lbl);
        el.appendChild(valRow);
        break;
      }
      case 'progress': {
        el = document.createElement('div');
        const track = document.createElement('div');
        track.className = 'yuzu-progress-track';
        const fill = document.createElement('div');
        fill.className = 'yuzu-progress-fill';
        const rawVal = stateKey && typeof state[stateKey] === 'number' ? Number(state[stateKey]) : Number(p.progressValue ?? 50);
        const maxVal = Number(p.max || 100);
        const pct = Math.max(0, Math.min(100, Math.round((rawVal / (maxVal || 100)) * 100)));
        fill.style.width = pct + '%';
        track.appendChild(fill);
        el.appendChild(track);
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
        (p.rows || [['Item', 'Value']]).forEach(function(row) {
          const tr = document.createElement('tr');
          row.forEach(function(cell) {
            const td = document.createElement('td');
            td.textContent = renderInterp(cell);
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
        el.style.height = '88px';
        const vals = p.chartValues || [30, 60, 45, 85];
        const lbls = p.chartLabels || [];
        const maxV = Math.max.apply(null, vals.concat([1]));
        vals.forEach(function(v, idx) {
          const col = document.createElement('div');
          col.style.flex = '1';
          col.style.display = 'flex';
          col.style.flexDirection = 'column';
          col.style.alignItems = 'center';
          col.style.gap = '3px';
          const bar = document.createElement('div');
          bar.style.width = '100%';
          bar.style.height = Math.max(8, Math.round((v / maxV) * 52)) + 'px';
          bar.style.background = 'var(--yuzu-accent)';
          bar.style.borderRadius = '2px';
          col.appendChild(bar);
          if (lbls[idx]) {
            const cap = document.createElement('span');
            cap.style.fontSize = '9px';
            cap.style.color = 'var(--yuzu-text-muted)';
            cap.textContent = lbls[idx];
            col.appendChild(cap);
          }
          el.appendChild(col);
        });
        break;
      }
      case 'list': {
        el = document.createElement('ul');
        el.style.margin = '0';
        el.style.paddingLeft = '16px';
        (p.items || ['First item', 'Second item']).forEach(function(item) {
          const li = document.createElement('li');
          li.textContent = renderInterp(item);
          el.appendChild(li);
        });
        break;
      }
      case 'row': {
        el = document.createElement('div');
        el.style.display = 'flex';
        el.style.flexDirection = 'row';
        el.style.flexWrap = 'wrap';
        el.style.gap = (node.style && node.style.gap) || '8px';
        (node.children || []).forEach(function(child) { el.appendChild(buildElement(child)); });
        break;
      }
      case 'column':
      case 'container':
      case 'grid':
      case 'flex':
      case 'stack':
      case 'card': {
        el = document.createElement('div');
        if (node.type === 'grid') {
          el.className = 'yuzu-grid';
          if (node.style && node.style.columns) {
            el.style.gridTemplateColumns = 'repeat(' + node.style.columns + ', minmax(0, 1fr))';
          }
        } else if (node.type === 'flex') {
          el.className = 'yuzu-flex';
        } else if (node.type === 'card' || node.type === 'container') {
          el.className = 'yuzu-card yuzu-stack';
        } else {
          el.className = 'yuzu-stack';
        }
        if (p.caption) {
          const cap = document.createElement('div');
          cap.style.fontSize = '10px';
          cap.style.color = 'var(--yuzu-text-muted)';
          cap.textContent = renderInterp(p.caption);
          el.appendChild(cap);
        }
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
        el = document.createElement('details');
        el.className = 'yuzu-card';
        const sum = document.createElement('summary');
        sum.style.fontWeight = '600';
        sum.style.cursor = 'pointer';
        sum.textContent = renderInterp(p.accordionTitle || node.label);
        const body = document.createElement('div');
        body.style.marginTop = '6px';
        body.style.color = 'var(--yuzu-text-muted)';
        body.textContent = renderInterp(p.accordionBody || 'Details content');
        el.appendChild(sum);
        el.appendChild(body);
        break;
      }
      case 'modal': {
        el = document.createElement('div');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = Boolean(node.disabled);
        btn.className = 'yuzu-btn';
        btn.textContent = p.text || 'Open Dialog';
        btn.addEventListener('click', function() { openModalId = node.id; render(); });
        el.appendChild(btn);
        if (openModalId === node.id) {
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
      case 'tooltip': {
        el = document.createElement('div');
        el.className = 'yuzu-card';
        el.title = p.tooltipText || p.text || '';
        el.textContent = renderInterp(p.text || p.tooltipText || node.label);
        break;
      }
      case 'image': {
        el = document.createElement('img');
        el.alt = p.alt || node.label;
        if (p.src && /^https:|^data:image\/|^\//.test(p.src)) el.src = p.src;
        el.style.maxWidth = '100%';
        el.style.borderRadius = '4px';
        break;
      }
      case 'video': {
        el = document.createElement('video');
        el.controls = true;
        if (p.src && /^https:/.test(p.src)) el.src = p.src;
        el.style.maxWidth = '100%';
        break;
      }
      default: {
        el = document.createElement('div');
        el.textContent = renderInterp(p.text || node.label);
      }
    }

    applyNodeStyle(el, node.style);
    return el;
  }

  function render() {
    const root = document.getElementById('yuzu-ext-root');
    if (!root) return;
    root.innerHTML = '';
    if (BOOT.isPluginSandbox) return;
    const container = document.createElement('div');
    container.className = BOOT.rootLayout === 'grid' ? 'yuzu-grid' : BOOT.rootLayout === 'flex' ? 'yuzu-flex' : 'yuzu-stack';
    (BOOT.nodes || []).forEach(function(node) {
      container.appendChild(buildElement(node));
    });
    root.appendChild(container);
  }

  render();

  try {
    ${esc(userScript)}
    if (typeof analyzeActiveEditor === 'function') {
      customHandlers.set('analyzeActiveEditor', analyzeActiveEditor);
    }
    if (typeof mountHandler === 'function') {
      Promise.resolve().then(mountHandler).catch(reportError);
    }
  } catch (err) {
    reportError(err);
  }
})();
</script>
</body>
</html>`;
}
