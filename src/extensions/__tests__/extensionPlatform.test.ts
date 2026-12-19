import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultVisualNode,
  flattenVisualHierarchy,
  groupVisualNodeIntoContainer,
  insertVisualNodeIntoTree,
  moveVisualNodeInList,
  removeVisualNodeFromTree,
  VISUAL_COMPONENT_LIBRARY,
} from '../../components/devhub/visualTreeUtils';
import {
  extStorageGet,
  extStorageKeys,
  extStorageSet,
  installExtensionPackage,
  listExtensionVersions,
  rollbackInstalledExtension,
  setExtensionEnabled,
  setExtensionPermissions,
  uninstallExtension,
} from '../extensionDb';
import {
  executeExtensionRpcMethod,
  ExtensionHostBridge,
  isAllowedExtensionHttpsUrl,
  runPluginWorkflow,
} from '../runtimeHost';
import { buildWidgetSandboxSrcdoc } from '../sandboxFrame';
import { compareSemver, resolveExtensionDependencies } from '../semver';
import {
  evaluateConditionConfig,
  graphToSteps,
  stepsToGraph,
  syncWorkflowWithSteps,
  validatePluginStep,
  validateWidgetBindingCompatibility,
} from '../studioConverters';
import { PLUGIN_TEMPLATE_PRESETS, WIDGET_TEMPLATE_PRESETS } from '../studioTemplates';
import {
  EXTENSION_STARTER_TEMPLATES,
  generateWidgetSourceFromVisual,
  parseVisualCodeSync,
} from '../templates';
import {
  ExtensionManifest,
  PluginWorkflowDocument,
  VisualComponentType,
  YUZU_ATELIER_VERSION,
  YUZU_SDK_VERSION,
} from '../types';
import { validateExtensionProject } from '../validator';
import {
  buildExtensionZipPackage,
  encodeZipArchive,
  importExtensionZipPackage,
  isSafeArchivePath,
} from '../zipPackage';

function createMockBridge(): { bridge: ExtensionHostBridge; notices: string[]; commands: string[] } {
  let activeCode = '#include <iostream>\nint main(){ std::cout << "hi"; }';
  const notices: string[] = [];
  const commands: string[] = [];
  const files = new Map<string, string>([['main.cpp', activeCode]]);

  const bridge: ExtensionHostBridge = {
    getCode: () => activeCode,
    setCode: (c) => {
      activeCode = c;
      files.set('main.cpp', c);
    },
    getSelection: () => ({ from: 0, to: 0, text: '' }),
    insertText: (txt) => {
      activeCode += txt;
    },
    listFiles: () => Array.from(files.keys()).map((name) => ({ id: name, name, updatedAt: Date.now() })),
    getActiveFile: () => ({ id: 'main.cpp', name: 'main.cpp', content: activeCode, updatedAt: Date.now() }),
    readFile: (id) => files.get(id) ?? null,
    writeFile: (id, content) => {
      files.set(id, content);
    },
    createFile: (name, content = '') => {
      files.set(name, content);
      return name;
    },
    runActive: async () => ({ statusDescription: 'Accepted', stdout: 'hi', executionTimeMs: 4 }),
    compileOnly: async () => ({ statusDescription: 'Compiled', errorType: 'none' }),
    runTests: async () => ({ passed: 2, total: 2 }),
    getLastExecution: () => ({ statusDescription: 'Accepted', stdout: 'hi' }),
    getThemeTokens: () => ({
      themeId: 'yuzu-light',
      name: 'Yuzu Light',
      tone: 'light',
      colors: { background: '#FFFDF7', accent: '#D97706' },
    }),
    notify: (kind, message) => {
      notices.push(`${kind}:${message}`);
    },
    registerCommand: (_extId, _cmdId, title) => {
      commands.push(title);
    },
    unregisterExtensionCommands: () => {},
    emitWidgetPort: () => {},
  };

  return { bridge, notices, commands };
}

test('Visual Builder catalog exposes all 33 component types (26 legacy + 7 new) and AST tree operations preserve hierarchy', () => {
  const expectedTypes: VisualComponentType[] = [
    'text',
    'heading',
    'button',
    'icon',
    'divider',
    'badge',
    'input',
    'textarea',
    'checkbox',
    'radio',
    'select',
    'slider',
    'toggle',
    'container',
    'row',
    'column',
    'grid',
    'flex',
    'stack',
    'tabs',
    'card',
    'table',
    'chart',
    'progress',
    'list',
    'data-display',
    'dropdown',
    'modal',
    'popover',
    'tooltip',
    'accordion',
    'image',
    'video',
  ];
  assert.equal(VISUAL_COMPONENT_LIBRARY.length, 33);
  for (const t of expectedTypes) {
    const node = createDefaultVisualNode(t);
    assert.equal(node.type, t);
  }

  const a = createDefaultVisualNode('text');
  const b = createDefaultVisualNode('button');
  let tree = insertVisualNodeIntoTree([], a);
  tree = insertVisualNodeIntoTree(tree, b);
  tree = moveVisualNodeInList(tree, b.id, -1);
  assert.equal(tree[0].id, b.id);

  tree = groupVisualNodeIntoContainer(tree, a.id);
  const flat = flattenVisualHierarchy(tree);
  assert.ok(flat.some((item) => item.node.type === 'container' && item.depth === 0));
  assert.ok(flat.some((item) => item.node.id === a.id && item.depth === 1));

  tree = removeVisualNodeFromTree(tree, b.id);
  assert.equal(tree.length, 1);
});

test('Code/Visual roundtrip sync preserves @yuzu-code-only blocks', () => {
  const template = EXTENSION_STARTER_TEMPLATES[0];
  const proj = template.build('nqb', 'nqb');
  assert.ok(proj.visualWidget);

  const modifiedDoc = {
    ...proj.visualWidget!,
    codeOnlyBody: "yuzu.onMount(() => { yuzu.log('custom-preserved'); });",
  };
  const generated = generateWidgetSourceFromVisual(modifiedDoc, proj.manifest);
  assert.ok(generated.includes('// @yuzu-code-only:start'));
  assert.ok(generated.includes('custom-preserved'));

  const { nextDoc, syncedNodes } = parseVisualCodeSync(generated, modifiedDoc);
  assert.equal(syncedNodes, true);
  assert.ok(nextDoc.codeOnlyBody.includes('custom-preserved'));
});

test('Widget sandbox srcdoc enforces strict CSP and Permission Guard blocks ungranted RPC calls', async () => {
  const template = EXTENSION_STARTER_TEMPLATES[0];
  const proj = template.build('nqb', 'nqb');
  const html = buildWidgetSandboxSrcdoc({
    extensionId: proj.id,
    instanceToken: 'tok_123',
    manifest: proj.manifest,
    visualDoc: proj.visualWidget,
    entryJs: proj.files[proj.manifest.entry]?.content || '',
    theme: {
      background: '#FFFDF7',
      surface: '#FFFFFF',
      surfaceAlt: '#F5F0E6',
      border: '#E6DEC8',
      text: '#1C1917',
      textMuted: '#78716C',
      accent: '#D97706',
      accentText: '#FFFFFF',
      green: '#16A34A',
      red: '#DC2626',
    },
  });

  assert.ok(html.includes("default-src 'none'"));
  assert.ok(!html.includes('allow-same-origin'));
  assert.ok(html.includes('tok_123'));

  const { bridge } = createMockBridge();
  await assert.rejects(
    () =>
      executeExtensionRpcMethod({
        extensionId: proj.id,
        method: 'editor.setCode',
        args: ['// mutated'],
        grantedOverride: ['editor.read'],
        bridge,
      }),
    /PERMISSION_DENIED/
  );

  const code = await executeExtensionRpcMethod({
    extensionId: proj.id,
    method: 'editor.getCode',
    args: [],
    grantedOverride: ['editor.read'],
    bridge,
  });
  assert.match(String(code), /iostream/);
});

test('Plugin node workflow executes branching logic, storage KV isolation, and blocks SSRF URLs', async () => {
  assert.equal(isAllowedExtensionHttpsUrl('http://api.github.com/zen').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://localhost:3000/api').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://127.0.0.1/secret').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://192.168.1.50/admin').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://user:pass@example.com/').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://api.github.com/zen').ok, true);

  const wf: PluginWorkflowDocument = {
    version: 1,
    mode: 'hybrid',
    nodes: [
      { id: 't1', category: 'trigger', kind: 'trigger.manual', title: 'Manual Trigger', x: 0, y: 0, config: { commandId: 'check', title: 'Check' } },
      { id: 'e1', category: 'ide-api', kind: 'api.get-editor-content', title: 'Get Code', x: 100, y: 0, config: { outputVar: 'code' } },
      {
        id: 'c1',
        category: 'logic',
        kind: 'logic.if-else',
        title: 'Has iostream?',
        x: 200,
        y: 0,
        config: { field: 'code', operator: 'contains', value: 'iostream' },
      },
      { id: 'n_yes', category: 'output', kind: 'output.notification', title: 'Yes', x: 300, y: 0, config: { kind: 'ok', message: 'Matched iostream' } },
      { id: 'n_no', category: 'output', kind: 'output.notification', title: 'No', x: 300, y: 120, config: { kind: 'err', message: 'No iostream' } },
    ],
    edges: [
      { id: 'edge1', sourceNodeId: 't1', sourcePort: 'next', targetNodeId: 'e1', targetPort: 'in' },
      { id: 'edge2', sourceNodeId: 'e1', sourcePort: 'next', targetNodeId: 'c1', targetPort: 'in' },
      { id: 'edge3', sourceNodeId: 'c1', sourcePort: 'true', targetNodeId: 'n_yes', targetPort: 'in' },
      { id: 'edge4', sourceNodeId: 'c1', sourcePort: 'false', targetNodeId: 'n_no', targetPort: 'in' },
    ],
    codeOnlyBody: '',
  };

  const { bridge, notices } = createMockBridge();
  const res = await runPluginWorkflow('ext_plugin_test', wf, bridge, ['editor.read', 'notification.show']);
  assert.equal(res.ok, true);
  assert.ok(notices.includes('ok:Matched iostream'));
  assert.ok(!notices.includes('err:No iostream'));

  await extStorageSet('ext_plugin_test', 'counter', 42);
  await extStorageSet('ext_other', 'counter', 99);
  assert.equal(await extStorageGet('ext_plugin_test', 'counter'), 42);
  assert.equal(await extStorageGet('ext_other', 'counter'), 99);
  assert.deepEqual(await extStorageKeys('ext_plugin_test'), ['counter']);
});

test('ZIP package builder and importer roundtrips safely and blocks path traversal', async () => {
  assert.equal(isSafeArchivePath('../etc/passwd'), false);
  assert.equal(isSafeArchivePath('/abs/path.js'), false);
  assert.equal(isSafeArchivePath('manifest.json'), true);

  const proj = EXTENSION_STARTER_TEMPLATES[0].build('nqb', 'nqb');
  const zipBytes = buildExtensionZipPackage(proj);
  const imported = await importExtensionZipPackage(zipBytes);
  assert.equal(imported.manifest.id, proj.manifest.id);
  assert.ok(imported.files[proj.manifest.entry]);
  assert.ok(imported.visualWidget);

  assert.throws(() => encodeZipArchive([{ path: '../../evil.js', content: 'bad' }]), /Unsafe archive path/);
});

test('Semver dependency solver, circular dependency detector, validation, and extension rollback work cleanly', async () => {
  assert.equal(compareSemver('1.2.0', '1.1.9') > 0, true);

  const depManifest: ExtensionManifest = {
    id: 'ext.consumer.test',
    name: 'consumer',
    displayName: 'Consumer',
    version: '1.0.0',
    sdkVersion: YUZU_SDK_VERSION,
    yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
    description: 'Depends on core ext',
    author: 'nqb',
    icon: 'Blocks',
    category: 'Widgets',
    tags: ['test'],
    kind: 'widget',
    entry: 'index.js',
    permissions: ['storage.read'],
    dependencies: { 'ext.core.test': '^1.0.0' },
  };

  const installedMap = new Map<string, { version: string; enabled: boolean; dependencies?: Record<string, string> }>([
    ['ext.core.test', { version: '1.2.3', enabled: true, dependencies: { 'ext.consumer.test': '^1.0.0' } }],
  ]);
  const depCheck = resolveExtensionDependencies(depManifest, installedMap);
  assert.equal(depCheck.ok, false);
  assert.ok(depCheck.cycles.length > 0);

  // Clean install, upgrade, and rollback flow
  const baseProj = EXTENSION_STARTER_TEMPLATES[0].build('nqb', 'nqb');
  const extId = baseProj.manifest.id;
  await installExtensionPackage({
    manifest: { ...baseProj.manifest, version: '1.0.0' },
    files: baseProj.files,
    visualWidget: baseProj.visualWidget,
    source: 'local-dev',
  });
  await installExtensionPackage({
    manifest: { ...baseProj.manifest, version: '1.1.0' },
    files: baseProj.files,
    visualWidget: baseProj.visualWidget,
    source: 'local-dev',
  });
  const versions = await listExtensionVersions(extId);
  assert.ok(versions.some((v) => v.version === '1.0.0'));
  assert.ok(versions.some((v) => v.version === '1.1.0'));

  const rolled = await rollbackInstalledExtension(extId, '1.0.0');
  assert.equal(rolled.installedVersion, '1.0.0');

  await setExtensionPermissions(extId, ['storage.read'], ['network.request']);
  const disabled = await setExtensionEnabled(extId, false);
  assert.equal(disabled?.enabled, false);

  const report = validateExtensionProject({
    manifest: { ...baseProj.manifest, version: 'bad' },
    files: baseProj.files,
  });
  assert.equal(report.canInstall, false);

  await uninstallExtension(extId);
});

test('Step-based workflow converter, compound conditions, dry-run mode, validators, and templates work cleanly', async () => {
  assert.equal(WIDGET_TEMPLATE_PRESETS.length, 9);
  assert.equal(PLUGIN_TEMPLATE_PRESETS.length, 4);

  const auditWorkflow = PLUGIN_TEMPLATE_PRESETS[1].buildWorkflow();
  assert.ok(auditWorkflow.steps && auditWorkflow.steps.length === 3);

  const { nodes, edges } = stepsToGraph(auditWorkflow.steps!);
  assert.ok(nodes.length >= 5);
  assert.ok(edges.length >= 4);

  const roundtrippedSteps = graphToSteps(nodes, edges);
  assert.equal(roundtrippedSteps.length, 3);
  const condStep = roundtrippedSteps.find((s) => s.kind === 'logic.if-else');
  assert.ok(condStep && condStep.trueBranch?.length === 1 && condStep.falseBranch?.length === 1);

  // Compound AND / OR conditions
  const orMatch = evaluateConditionConfig(
    {
      field: 'code',
      operator: 'contains',
      value: 'DEBUG',
      logicMode: 'OR',
      rules: [{ id: 'r1', field: 'code', operator: 'contains', value: 'cerr' }],
    },
    { code: 'int main(){ cerr << 1; }' }
  );
  assert.equal(orMatch.matched, true);

  const andMiss = evaluateConditionConfig(
    {
      field: 'count',
      operator: 'greater-than',
      value: '5',
      logicMode: 'AND',
      rules: [{ id: 'r2', field: 'status', operator: 'equals', value: 'AC' }],
    },
    { count: 10, status: 'WA' }
  );
  assert.equal(andMiss.matched, false);

  // Dry-run mode avoids mutating files or editor code
  const { bridge } = createMockBridge();
  const dryWf = syncWorkflowWithSteps(
    { version: 1, mode: 'visual', nodes: [], edges: [], codeOnlyBody: '' },
    [
      { id: 't1', category: 'trigger', kind: 'trigger.manual', title: 'Manual', enabled: true, config: {} },
      { id: 'i1', category: 'ide-api', kind: 'api.insert-text', title: 'Insert', enabled: true, config: { text: '// dry' } },
      { id: 'd1', category: 'ide-api', kind: 'api.get-execution-status', title: 'Status', enabled: true, config: {} },
    ]
  );
  const dryRes = await runPluginWorkflow(
    'ext_dry_test',
    dryWf,
    bridge,
    ['editor.write', 'execution.run'],
    undefined,
    { dryRun: true, sampleInput: { executionStatus: 'Accepted' } }
  );
  assert.equal(dryRes.ok, true);
  assert.ok(!bridge.getCode().includes('// dry'));
  assert.equal(dryRes.outputs.executionStatus, 'Accepted');

  // Binding mismatch warning & step validation
  const prog = createDefaultVisualNode('progress');
  prog.events.binding = { source: 'active-file', key: 'name', expectedType: 'string', format: 'raw' };
  const mismatch = validateWidgetBindingCompatibility(prog);
  assert.ok(mismatch && mismatch.severity === 'warning');

  const badHttpStepNotes = validatePluginStep({
    id: 'h1',
    category: 'network',
    kind: 'network.http-request',
    title: 'Bad HTTP',
    enabled: true,
    config: { url: 'http://insecure.example.com' },
  });
  assert.ok(badHttpStepNotes.some((n) => n.severity === 'error'));
});

