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
    if (style.borderColor) el.style.borderColor = style.borderColor;
    if (style.borderRadius) el.style.borderRadius = style.borderRadius;
    if (style.padding) el.style.padding = style.padding;
    if (style.fontSize) el.style.fontSize = style.fontSize;
    if (style.fontWeight) el.style.fontWeight = style.fontWeight;
    if (style.width) el.style.width = style.width;
  }

  function handleNodeClick(node) {
    const ev = node.events || {};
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
    let el;

    switch (node.type) {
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
        el.textContent = '[' + (p.iconName || 'Sparkles') + ']';
        break;
      }
      case 'button': {
        el = document.createElement('button');
        el.type = 'button';
        el.className = 'yuzu-btn' + (p.tone === 'accent' ? ' accent' : '');
        el.textContent = renderInterp(p.text || node.label);
        el.addEventListener('click', function() { handleNodeClick(node); });
        break;
      }
      case 'input': {
        el = document.createElement('input');
        el.type = 'text';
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
        cb.checked = Boolean(stateKey ? state[stateKey] : p.defaultValue);
        cb.addEventListener('change', function(e) {
          if (stateKey) { state[stateKey] = e.target.checked; render(); }
        });
        el.appendChild(cb);
        el.appendChild(document.createTextNode(p.text || node.label));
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
        el.min = String(p.min ?? 0);
        el.max = String(p.max ?? 100);
        el.step = String(p.step ?? 1);
        el.value = String(stateKey && state[stateKey] !== undefined ? state[stateKey] : (p.defaultValue ?? 50));
        el.addEventListener('input', function(e) { if (stateKey) state[stateKey] = Number(e.target.value); });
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
        el.style.height = '76px';
        const vals = p.chartValues || [30, 60, 45, 85];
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
        (p.items || ['First item', 'Second item']).forEach(function(item) {
          const li = document.createElement('li');
          li.textContent = renderInterp(item);
          el.appendChild(li);
        });
        break;
      }
      case 'container':
      case 'grid':
      case 'flex':
      case 'stack': {
        el = document.createElement('div');
        el.className = node.type === 'grid' ? 'yuzu-grid' : node.type === 'flex' ? 'yuzu-flex' : 'yuzu-card yuzu-stack';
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
      case 'modal': {
        el = document.createElement('div');
        const btn = document.createElement('button');
        btn.type = 'button';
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
        if (p.src && /^https:|^data:image\//.test(p.src)) el.src = p.src;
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
