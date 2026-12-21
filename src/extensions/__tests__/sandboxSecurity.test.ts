import assert from 'node:assert/strict';
import test from 'node:test';
import { OFFICIAL_EXTENSION_PACKAGES } from '../officialCatalog.ts';
import {
  extractPluginCommandIds,
  extractRunnablePluginScript,
  hasRunnablePluginCode,
} from '../pluginRunnerUtils.ts';
import { executeExtensionRpcMethod, ExtensionHostBridge } from '../runtimeHost.ts';
import { buildSandboxHostUrl, buildWidgetSandboxSrcdoc, SandboxThemeSnapshot } from '../sandboxFrame.ts';
import { ExtensionManifest, ExtensionPermissionId, YUZU_ATELIER_VERSION, YUZU_SDK_VERSION } from '../types.ts';
import { validateExtensionProject } from '../validator.ts';

const TEST_THEME: SandboxThemeSnapshot = {
  background: '#111111',
  surface: '#1b1b1b',
  surfaceAlt: '#242424',
  border: '#333333',
  text: '#f5f5f5',
  textMuted: '#aaaaaa',
  accent: '#eab308',
  accentText: '#111111',
  green: '#22c55e',
  red: '#ef4444',
};

function makeManifest(permissions: ExtensionPermissionId[]): ExtensionManifest {
  return {
    id: 'widget.test.sandbox',
    name: 'sandbox-test',
    displayName: 'Sandbox Test',
    version: '1.0.0',
    kind: 'widget',
    author: 'Tester',
    description: 'Security test extension',
    entry: 'widget.js',
    sdkVersion: YUZU_SDK_VERSION,
    yuzuVersion: YUZU_ATELIER_VERSION,
    icon: 'Box',
    category: 'utility',
    permissions,
    dependencies: {},
    license: 'MIT',
    tags: [],
  };
}

function makeTestBridge() {
  const commands = new Map<string, { title: string; handler: () => void | Promise<void> }>();
  const bridge: ExtensionHostBridge = {
    getCode: () => 'int main() {}',
    setCode: () => undefined,
    getSelection: () => ({ from: 0, to: 3, text: 'int' }),
    insertText: () => undefined,
    listFiles: () => [{ id: 'f1', name: 'main.cpp', updatedAt: 1 }],
    getActiveFile: () => ({ id: 'f1', name: 'main.cpp', content: 'int main() {}', updatedAt: 1 }),
    readFile: () => 'int main() {}',
    writeFile: () => undefined,
    createFile: (name: string) => {
      if (!name.trim()) throw new Error('File name cannot be empty.');
      return 'f-new';
    },
    runActive: async () => ({}),
    compileOnly: async () => ({}),
    runTests: async () => ({ passed: 0, total: 0 }),
    getLastExecution: () => null,
    getThemeTokens: () => ({ themeId: 'dark', name: 'Dark', tone: 'dark', colors: {} }),
    notify: () => undefined,
    registerCommand: (extensionId, commandId, title, handler) => {
      commands.set(`${extensionId}:${commandId}`, { title, handler });
    },
    unregisterCommand: (extensionId, commandId) => {
      commands.delete(`${extensionId}:${commandId}`);
    },
    unregisterExtensionCommands: (extensionId) => {
      for (const key of Array.from(commands.keys())) {
        if (key.startsWith(`${extensionId}:`)) commands.delete(key);
      }
    },
    executeCommand: async (extensionId, commandId) => {
      const entry = commands.get(`${extensionId}:${commandId}`);
      if (!entry) return false;
      await entry.handler();
      return true;
    },
    emitWidgetPort: () => undefined,
  };
  return { bridge, commands };
}

test('buildWidgetSandboxSrcdoc strips https: and Google Fonts when network.request is not granted', () => {
  const manifest = makeManifest(['network.request']);
  const srcdocDenied = buildWidgetSandboxSrcdoc({
    extensionId: manifest.id,
    instanceToken: 'tok-1',
    manifest,
    grantedPermissions: [],
    theme: TEST_THEME,
  });

  const cspMatchDenied = srcdocDenied.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
  assert.ok(cspMatchDenied, 'Expected CSP meta tag in srcdoc');
  assert.equal(cspMatchDenied[1].includes('https:'), false, 'CSP must not allow https: without network.request grant');
  assert.equal(srcdocDenied.includes('fonts.googleapis.com'), false, 'Google Fonts link must be omitted without network.request');

  const srcdocGranted = buildWidgetSandboxSrcdoc({
    extensionId: manifest.id,
    instanceToken: 'tok-2',
    manifest,
    grantedPermissions: ['network.request'],
    theme: TEST_THEME,
  });
  const cspMatchGranted = srcdocGranted.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
  assert.ok(cspMatchGranted, 'Expected CSP meta tag when granted');
  assert.equal(cspMatchGranted[1].includes('https:'), true, 'CSP should allow https: when network.request is granted');
  assert.equal(srcdocGranted.includes('fonts.googleapis.com'), true, 'Google Fonts link should be allowed when network.request is granted');
});

test('buildWidgetSandboxSrcdoc injects customCss safely via BOOT.customCss and styleEl.textContent', () => {
  const manifest = makeManifest([]);
  const hostileCss = 'body { color: red; } </style><script>alert(1)</script><!--comment-->';
  const srcdoc = buildWidgetSandboxSrcdoc({
    extensionId: manifest.id,
    instanceToken: 'tok-css',
    manifest,
    grantedPermissions: [],
    customCss: hostileCss,
    theme: TEST_THEME,
  });

  assert.equal(srcdoc.includes('</style><script>alert(1)</script>'), false, 'Hostile CSS must not break out of tags');
  assert.equal(srcdoc.includes("styleEl.textContent = BOOT.customCss"), true, 'Expected textContent-based customCss injection');
  assert.equal(srcdoc.includes('<\\/script'), true, 'Expected escaped script closer inside JSON payload');
  assert.equal(srcdoc.includes('<\\!--'), true, 'Expected escaped HTML comment inside JSON payload');
  assert.equal(srcdoc.includes('BOOT.allowNetwork'), true, 'Expected runtime network gate for media elements');
});

test('validator flags undeclared external network URLs in CSS and JS when network.request is omitted', () => {
  const report = validateExtensionProject({
    manifest: makeManifest([]),
    files: {
      'widget.js': {
        path: 'widget.js',
        language: 'javascript',
        content: 'const img = "https://cdn.example.com/banner.png";',
        updatedAt: 1,
      },
      'widget.css': {
        path: 'widget.css',
        language: 'css',
        content: '.box { background-image: url("https://evil.example.com/track.png"); }',
        updatedAt: 1,
      },
    },
  });

  const networkIssues = report.issues.filter((i) => i.code === 'PERM_UNDECLARED_NETWORK_RESOURCE');
  assert.ok(networkIssues.length >= 1, 'Expected PERM_UNDECLARED_NETWORK_RESOURCE issue for undeclared external URLs');
  assert.ok(networkIssues.every((i) => i.severity === 'error'));
});

test('executeExtensionRpcMethod supports command.register and command.execute with permission checks', async () => {
  const { bridge, commands } = makeTestBridge();
  const localRegistered: Array<{ id: string; title: string }> = [];
  const executedLocal: string[] = [];

  await executeExtensionRpcMethod({
    extensionId: 'plugin.test.cmd',
    method: 'command.register',
    args: ['say-hi', 'Say Hi'],
    grantedOverride: ['command.register'],
    bridge,
    onRegisterLocalCommand: (id, title) => {
      localRegistered.push({ id, title });
    },
  });

  assert.deepEqual(localRegistered, [{ id: 'say-hi', title: 'Say Hi' }]);
  assert.equal(commands.has('plugin.test.cmd:say-hi'), false);

  await executeExtensionRpcMethod({
    extensionId: 'plugin.test.cmd',
    method: 'command.register',
    args: ['bridge-cmd', 'Bridge Cmd'],
    grantedOverride: ['command.register'],
    bridge,
  });
  assert.equal(commands.has('plugin.test.cmd:bridge-cmd'), true);
  assert.equal(
    await executeExtensionRpcMethod({
      extensionId: 'plugin.test.cmd',
      method: 'command.execute',
      args: ['bridge-cmd'],
      grantedOverride: ['command.register'],
      bridge,
    }),
    true
  );

  const execRes = await executeExtensionRpcMethod({
    extensionId: 'plugin.test.cmd',
    method: 'command.execute',
    args: ['say-hi'],
    grantedOverride: ['command.register'],
    bridge,
    onExecuteCommand: async (id) => {
      executedLocal.push(id);
      return { ok: true, id };
    },
  });

  assert.deepEqual(executedLocal, ['say-hi']);
  assert.deepEqual(execRes, { ok: true, id: 'say-hi' });

  await assert.rejects(
    () =>
      executeExtensionRpcMethod({
        extensionId: 'plugin.test.cmd',
        method: 'command.execute',
        args: ['missing-cmd'],
        grantedOverride: ['command.register'],
        bridge,
      }),
    /not registered/i
  );

  await assert.rejects(
    () =>
      executeExtensionRpcMethod({
        extensionId: 'plugin.test.cmd',
        method: 'command.execute',
        args: ['say-hi'],
        grantedOverride: [],
        bridge,
      }),
    /PERMISSION_DENIED/
  );

  await assert.rejects(
    () =>
      executeExtensionRpcMethod({
        extensionId: 'plugin.test.cmd',
        method: 'command.execute',
        args: [''],
        grantedOverride: ['command.register'],
        bridge,
      }),
    /non-empty/i
  );
});

test('pluginRunnerUtils detects runnable plugin.js scripts and command registrations', () => {
  const sample = `
export const pluginWorkflow = {
  id: 'wf',
  name: 'Workflow',
};
/* @yuzu-code-only:start */
yuzu.command.register('hello.world', 'Hello World', () => {});
/* @yuzu-code-only:end */
`;
  const script = extractRunnablePluginScript(sample);
  assert.equal(script.includes('yuzu.command.register'), true);
  assert.deepEqual(extractPluginCommandIds(sample), ['hello.world']);

  const officialPlugin = OFFICIAL_EXTENSION_PACKAGES.find((e) => e.kind === 'plugin' && hasRunnablePluginCode(e));
  assert.ok(officialPlugin, 'Expected at least one official plugin with runnable script');
});

test('buildWidgetSandboxSrcdoc isolates user script syntax errors from host runtime and buildSandboxHostUrl encodes params', () => {
  const urlNoNet = buildSandboxHostUrl('tok_a&b=1', false);
  assert.equal(urlNoNet, '/api/sandbox-frame?tok=tok_a%26b%3D1&net=0');
  const urlNet = buildSandboxHostUrl('tok_net', true);
  assert.equal(urlNet, '/api/sandbox-frame?tok=tok_net&net=1');

  const manifest = makeManifest([]);
  const srcdoc = buildWidgetSandboxSrcdoc({
    extensionId: manifest.id,
    instanceToken: 'tok_broken',
    manifest,
    grantedPermissions: [],
    entryJs: 'export default function Broken() { {{{',
    theme: TEST_THEME,
  });

  const scripts = [...srcdoc.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 2, 'Expected separate runtime and user script tags');
  assert.doesNotThrow(() => new Function(scripts[0][1]), 'Host runtime script must remain valid JS');
  assert.throws(() => new Function(scripts[1][1]), 'Invalid user script should fail only in the isolated script tag');
  assert.ok(scripts[0][1].includes("window.addEventListener('error'"), 'Runtime must listen for script errors');
  assert.ok(scripts[0][1].includes("type: 'ready'"), 'Runtime must emit ready telemetry');
});

