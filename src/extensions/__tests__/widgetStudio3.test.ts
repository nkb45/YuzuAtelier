import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultVisualNode } from '../../components/devhub/visualTreeUtils';
import type { ExtensionHostBridge } from '../runtimeHost';
import type { VisualBuilderDocument } from '../types';
import {
  areBehaviorPortsCompatible,
  BEHAVIOR_NODE_CATALOG,
  BehaviorExecutionSession,
  collectRequiredPermissionsFromBehavior,
  createBehaviorNode,
} from '../widgetBehaviorEngine';
import {
  applyTransformPipeline,
  canDropNodeIntoContainer,
  checkVariableAccess,
  interpolateWithContext,
  normalizeVisualDocument,
  reparentVisualNode,
  resolveBindingValue,
  resolveNodeStyleForBreakpoint,
} from '../widgetStudioModel';

function makeBridge(): { bridge: ExtensionHostBridge; notices: string[] } {
  const notices: string[] = [];
  const bridge: ExtensionHostBridge = {
    getCode: () => 'int main() { return 0; }',
    setCode: () => {},
    getSelection: () => ({ from: 0, to: 0, text: '' }),
    insertText: () => {},
    listFiles: () => [],
    getActiveFile: () => null,
    readFile: () => null,
    writeFile: () => {},
    createFile: (n) => n,
    runActive: async () => ({ statusDescription: 'Accepted', stdout: 'ok', executionTimeMs: 3 }),
    compileOnly: async () => ({ statusDescription: 'Compiled', errorType: 'none' }),
    runTests: async () => ({ passed: 1, total: 1 }),
    getLastExecution: () => ({ statusDescription: 'Accepted' }),
    getThemeTokens: () => ({ themeId: 'yuzu-light', name: 'Yuzu Light', tone: 'light', colors: {} }),
    notify: (kind, message) => notices.push(`${kind}:${message}`),
    registerCommand: () => {},
    unregisterExtensionCommands: () => {},
    emitWidgetPort: () => {},
  };
  return { bridge, notices };
}

test('normalizeVisualDocument upgrades v1 documents seamlessly', () => {
  const v1: VisualBuilderDocument = {
    version: 1,
    mode: 'hybrid',
    rootLayout: 'stack',
    nodes: [createDefaultVisualNode('text')],
    codeOnlyBody: '// user code',
    initialState: { streak: 5, active: true },
  };
  const norm = normalizeVisualDocument(v1);
  assert.equal(norm.version, 3);
  assert.equal(norm.states.length, 2);
  assert.ok(norm.states.some((s) => s.key === 'streak' && s.type === 'integer' && s.initialValue === 5));
  assert.ok(norm.behavior);
  assert.ok(norm.responsiveConfig);
});

test('Container drop validation prevents non-container nesting and circular drops', () => {
  const textNode = createDefaultVisualNode('text');
  const outer = createDefaultVisualNode('vstack');
  const inner = createDefaultVisualNode('container');
  outer.children = [inner];

  const tree = [outer, textNode];
  assert.equal(canDropNodeIntoContainer(tree, outer.id, textNode.id).ok, false);
  assert.equal(canDropNodeIntoContainer(tree, outer.id, outer.id).ok, false);
  assert.equal(canDropNodeIntoContainer(tree, outer.id, inner.id).ok, false);
  assert.equal(canDropNodeIntoContainer(tree, textNode.id, inner.id).ok, true);

  const reparented = reparentVisualNode(tree, textNode.id, inner.id);
  assert.equal(reparented.error, undefined);
  assert.equal(reparented.nodes.length, 1);
  assert.ok(reparented.nodes[0].children?.[0].children?.some((c) => c.id === textNode.id));
});

test('Data transformation pipeline, bindings, and scoped variable access rules work accurately', () => {
  const items = [
    { name: 'Two Sum', score: 100, solved: true },
    { name: 'Tree DP', score: 40, solved: false },
    { name: 'Max Flow', score: 90, solved: true },
  ];
  const transformed = applyTransformPipeline(items, [
    { id: 's1', op: 'filter', config: { field: 'solved', operator: 'equals', value: 'true' } },
    { id: 's2', op: 'sort', config: { field: 'score', direction: 'desc' } },
    { id: 's3', op: 'map', config: { field: 'name' } },
    { id: 's4', op: 'join', config: { separator: ' -> ' } },
  ]);
  assert.equal(transformed, 'Two Sum -> Max Flow');

  const ctx = {
    state: { count: 7 },
    variables: { user: 'Ada' },
    globalVariables: { themeMode: 'dark' },
    dataSources: { summary: { top: transformed } },
  };
  assert.equal(
    resolveBindingValue({ sourceKind: 'dataSource', refName: 'summary', path: 'top' }, ctx),
    'Two Sum -> Max Flow'
  );
  assert.equal(
    interpolateWithContext('Hi {{var.user}}, solved={{state.count}} ({{themeMode}})', ctx),
    'Hi Ada, solved=7 (dark)'
  );

  assert.equal(
    checkVariableAccess(
      { id: 'v1', name: 'token', type: 'string', scope: 'local', initialValue: 'x', readOnly: true },
      'w1',
      'write',
      'w1'
    ).ok,
    false
  );
  assert.equal(
    checkVariableAccess(
      {
        id: 'v2',
        name: 'sharedScore',
        type: 'number',
        scope: 'global',
        initialValue: 0,
        globalAccess: { readable: true, writable: false, allowedWidgetIds: ['trusted.widget'] },
      },
      'other.widget',
      'read',
      'owner.widget'
    ).ok,
    false
  );
});

test('Responsive overrides resolve non-destructively across breakpoints', () => {
  const card = createDefaultVisualNode('vstack');
  card.style = { padding: '16px', fontSize: '14px', direction: 'row' };
  card.responsive = {
    tablet: { padding: '12px' },
    mobile: { direction: 'column', hidden: true },
  };

  const desk = resolveNodeStyleForBreakpoint(card, 'desktop');
  const tab = resolveNodeStyleForBreakpoint(card, 'tablet');
  const mob = resolveNodeStyleForBreakpoint(card, 'mobile');

  assert.equal(desk.padding, '16px');
  assert.equal(tab.padding, '12px');
  assert.equal(tab.direction, 'row');
  assert.equal(mob.direction, 'column');
  assert.equal(mob.hidden, true);
  assert.equal(card.style.direction, 'row'); // base desktop style untouched
});

test('Behavior Engine supports 57 nodes, port checks, breakpoints, stepping, error diagnostics, and permissions', async () => {
  assert.equal(BEHAVIOR_NODE_CATALOG.length, 57);
  assert.equal(areBehaviorPortsCompatible('flow', 'flow').compatible, true);
  assert.equal(areBehaviorPortsCompatible('number', 'string').compatible, true);
  assert.equal(areBehaviorPortsCompatible('number', 'string').needsConversion, true);
  assert.equal(areBehaviorPortsCompatible('flow', 'number').compatible, false);

  const nEvent = { ...createBehaviorNode('event.onClick', 0, 0), id: 'ev1' };
  const nMath = { ...createBehaviorNode('math.add', 100, 0), id: 'm1', config: { literalA: 5, literalB: 8 } };
  const nSet = {
    ...createBehaviorNode('data.setVariable', 200, 0),
    id: 'sv1',
    breakpoint: true,
    config: { variableName: 'total', literalValue: 13 },
  };
  const nNotify = {
    ...createBehaviorNode('action.showNotification', 300, 0),
    id: 'nt1',
    config: { kind: 'ok', message: 'Total ready!' },
  };

  const doc = normalizeVisualDocument({
    version: 3,
    mode: 'visual',
    rootLayout: 'vstack',
    nodes: [],
    codeOnlyBody: '',
    initialState: {},
    variables: [{ id: 'v1', name: 'total', type: 'number', scope: 'widget', initialValue: 0 }],
    behavior: {
      nodes: [nEvent, nMath, nSet, nNotify],
      edges: [
        { id: 'e1', sourceNodeId: 'ev1', sourcePort: 'out', targetNodeId: 'sv1', targetPort: 'in' },
        { id: 'e2', sourceNodeId: 'sv1', sourcePort: 'out', targetNodeId: 'nt1', targetPort: 'in' },
      ],
      groups: [],
      annotations: [],
    },
  });

  const implied = collectRequiredPermissionsFromBehavior(doc.behavior);
  assert.ok(implied.includes('notification.show'));

  const { bridge, notices } = makeBridge();
  const session = new BehaviorExecutionSession({
    extensionId: 'widget.test.studio3',
    doc,
    bridge,
    grantedPermissions: ['notification.show'],
    breakpoints: new Set(['sv1']),
  });

  // Pause at breakpoint on sv1
  const pausedSnap = await session.runFromTrigger('ev1');
  assert.equal(pausedSnap.status, 'paused');
  assert.equal(pausedSnap.activeNodeId, 'sv1');
  assert.equal(notices.length, 0);

  // Resume execution to completion
  const doneSnap = await session.continue();
  assert.equal(doneSnap.status, 'completed');
  assert.equal(doneSnap.variables.widget.total, 13);
  assert.ok(notices.includes('ok:Total ready!'));

  // Division by zero surfaces structured Error Inspector diagnosis
  const divEv = { ...createBehaviorNode('event.onClick', 0, 0), id: 'ev_div' };
  const divNode = {
    ...createBehaviorNode('math.divide', 120, 0),
    id: 'div0',
    config: { literalA: 10, literalB: 0 },
  };
  const divSet = {
    ...createBehaviorNode('data.setVariable', 240, 0),
    id: 'sv_div',
    config: { variableName: 'total' },
  };
  const errDoc = normalizeVisualDocument({
    ...doc,
    behavior: {
      nodes: [divEv, divNode, divSet],
      edges: [
        { id: 'ediv1', sourceNodeId: 'ev_div', sourcePort: 'out', targetNodeId: 'sv_div', targetPort: 'in' },
        { id: 'ediv2', sourceNodeId: 'div0', sourcePort: 'result', targetNodeId: 'sv_div', targetPort: 'value' },
      ],
      groups: [],
      annotations: [],
    },
  });
  const errSession = new BehaviorExecutionSession({
    extensionId: 'widget.test.studio3',
    doc: errDoc,
    bridge,
    grantedPermissions: [],
  });
  const errSnap = await errSession.runFromTrigger('ev_div');
  assert.equal(errSnap.status, 'error');
  assert.equal(errSnap.error?.nodeId, 'sv_div');
  assert.match(errSnap.error?.cause || '', /Divide by zero|Division by zero/i);
  assert.ok(errSnap.error?.suggestedFix);
});
