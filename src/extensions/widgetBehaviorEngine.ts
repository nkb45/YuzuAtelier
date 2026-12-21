import { executeExtensionRpcMethod, ExtensionHostBridge } from './runtimeHost';
import type {
  BehaviorEdge,
  BehaviorNode,
  BehaviorNodeCategory,
  BehaviorNodeKind,
  BehaviorPortType,
  DataTransformStep,
  ExtensionPermissionId,
  VisualBuilderDocument,
  VisualNode,
  VisualNodeStyle,
  WidgetBehaviorGraph,
} from './types';
import {
  applyTransformPipeline,
  castVariableValue,
  checkVariableAccess,
  getPathValue,
  normalizeVisualDocument,
  setPathValue,
} from './widgetStudioModel';

export interface BehaviorPortDef {
  id: string;
  label: string;
  type: BehaviorPortType;
}

export interface BehaviorNodeCatalogItem {
  kind: BehaviorNodeKind;
  category: BehaviorNodeCategory;
  label: string;
  description: string;
  inputs: BehaviorPortDef[];
  outputs: BehaviorPortDef[];
  defaultConfig: Record<string, unknown>;
  requiredPermission?: ExtensionPermissionId;
}

const FLOW_IN: BehaviorPortDef = { id: 'in', label: 'Exec', type: 'flow' };
const FLOW_OUT: BehaviorPortDef = { id: 'out', label: 'Next', type: 'flow' };

export const BEHAVIOR_NODE_CATALOG: BehaviorNodeCatalogItem[] = [
  // Events (9)
  {
    kind: 'event.onLoad',
    category: 'event',
    label: 'On Widget Load',
    description: 'Fires once when the widget mounts inside the workspace or preview.',
    inputs: [],
    outputs: [FLOW_OUT],
    defaultConfig: {},
  },
  {
    kind: 'event.onUnload',
    category: 'event',
    label: 'On Widget Unload',
    description: 'Fires before the widget is closed or disposed.',
    inputs: [],
    outputs: [FLOW_OUT],
    defaultConfig: {},
  },
  {
    kind: 'event.onClick',
    category: 'event',
    label: 'On Click',
    description: 'Fires when the target UI component is clicked.',
    inputs: [],
    outputs: [FLOW_OUT, { id: 'event', label: 'Event', type: 'event' }],
    defaultConfig: { targetComponentId: '' },
  },
  {
    kind: 'event.onDoubleClick',
    category: 'event',
    label: 'On Double Click',
    description: 'Fires on double-click on the target UI component.',
    inputs: [],
    outputs: [FLOW_OUT, { id: 'event', label: 'Event', type: 'event' }],
    defaultConfig: { targetComponentId: '' },
  },
  {
    kind: 'event.onHover',
    category: 'event',
    label: 'On Hover',
    description: 'Fires when pointer hovers over the target UI component.',
    inputs: [],
    outputs: [FLOW_OUT, { id: 'event', label: 'Event', type: 'event' }],
    defaultConfig: { targetComponentId: '' },
  },
  {
    kind: 'event.onInputChange',
    category: 'event',
    label: 'On Input Changed',
    description: 'Fires immediately as the user types or changes an input control.',
    inputs: [],
    outputs: [FLOW_OUT, { id: 'value', label: 'Value', type: 'any' }],
    defaultConfig: { targetComponentId: '', stateKey: '' },
  },
  {
    kind: 'event.onValueChange',
    category: 'event',
    label: 'On Value Changed',
    description: 'Fires when a bound state key or variable changes value.',
    inputs: [],
    outputs: [FLOW_OUT, { id: 'value', label: 'New Value', type: 'any' }],
    defaultConfig: { stateKey: '' },
  },
  {
    kind: 'event.onTimer',
    category: 'event',
    label: 'On Timer',
    description: 'Fires periodically on a millisecond interval.',
    inputs: [],
    outputs: [FLOW_OUT, { id: 'tick', label: 'Tick #', type: 'number' }],
    defaultConfig: { intervalMs: 1000, enabled: true },
  },
  {
    kind: 'event.onWidgetEvent',
    category: 'event',
    label: 'On Widget Event',
    description: 'Fires when a connected widget emits a custom port or bus event.',
    inputs: [],
    outputs: [FLOW_OUT, { id: 'payload', label: 'Payload', type: 'any' }],
    defaultConfig: { eventName: 'output' },
    requiredPermission: 'widget.connect',
  },

  // Actions (12)
  {
    kind: 'action.show',
    category: 'action',
    label: 'Show Component',
    description: 'Makes the target UI component visible.',
    inputs: [FLOW_IN],
    outputs: [FLOW_OUT],
    defaultConfig: { targetComponentId: '' },
  },
  {
    kind: 'action.hide',
    category: 'action',
    label: 'Hide Component',
    description: 'Hides the target UI component without deleting it.',
    inputs: [FLOW_IN],
    outputs: [FLOW_OUT],
    defaultConfig: { targetComponentId: '' },
  },
  {
    kind: 'action.toggleVisibility',
    category: 'action',
    label: 'Toggle Visibility',
    description: 'Toggles hidden/visible state on the target UI component.',
    inputs: [FLOW_IN],
    outputs: [FLOW_OUT, { id: 'visible', label: 'Visible', type: 'boolean' }],
    defaultConfig: { targetComponentId: '' },
  },
  {
    kind: 'action.updateText',
    category: 'action',
    label: 'Update Text',
    description: 'Updates text content of a component using a value or template.',
    inputs: [FLOW_IN, { id: 'text', label: 'Text', type: 'string' }],
    outputs: [FLOW_OUT],
    defaultConfig: { targetComponentId: '', text: '{{count}}' },
  },
  {
    kind: 'action.updateValue',
    category: 'action',
    label: 'Update Value',
    description: 'Updates bound value or state of an input/display component.',
    inputs: [FLOW_IN, { id: 'value', label: 'Value', type: 'any' }],
    outputs: [FLOW_OUT],
    defaultConfig: { targetComponentId: '', stateKey: '', value: '' },
  },
  {
    kind: 'action.changeStyle',
    category: 'action',
    label: 'Change Style',
    description: 'Dynamically updates a CSS style property on the target component.',
    inputs: [FLOW_IN, { id: 'value', label: 'Style Value', type: 'string' }],
    outputs: [FLOW_OUT],
    defaultConfig: { targetComponentId: '', property: 'backgroundColor', value: '' },
  },
  {
    kind: 'action.navigate',
    category: 'action',
    label: 'Navigate / Switch Tab',
    description: 'Switches active tab or emits safe navigation target.',
    inputs: [FLOW_IN],
    outputs: [FLOW_OUT],
    defaultConfig: { targetComponentId: '', tabName: '', url: '' },
  },
  {
    kind: 'action.showNotification',
    category: 'action',
    label: 'Show Notification',
    description: 'Displays a toast notice in the YuzuCode workspace.',
    inputs: [FLOW_IN, { id: 'message', label: 'Message', type: 'string' }],
    outputs: [FLOW_OUT],
    defaultConfig: { kind: 'ok', message: 'Action completed' },
    requiredPermission: 'notification.show',
  },
  {
    kind: 'action.openModal',
    category: 'action',
    label: 'Open Modal',
    description: 'Opens the specified modal dialog component.',
    inputs: [FLOW_IN],
    outputs: [FLOW_OUT],
    defaultConfig: { targetComponentId: '' },
  },
  {
    kind: 'action.closeModal',
    category: 'action',
    label: 'Close Modal',
    description: 'Closes any currently open modal dialog.',
    inputs: [FLOW_IN],
    outputs: [FLOW_OUT],
    defaultConfig: {},
  },
  {
    kind: 'action.apiRequest',
    category: 'action',
    label: 'API Request',
    description: 'Executes an HTTPS request via YuzuCode sandboxed proxy (requires network.request permission).',
    inputs: [FLOW_IN, { id: 'body', label: 'Body', type: 'any' }],
    outputs: [
      { id: 'success', label: 'Success', type: 'flow' },
      { id: 'error', label: 'Error', type: 'flow' },
      { id: 'response', label: 'Response', type: 'object' },
      { id: 'status', label: 'Status', type: 'number' },
    ],
    defaultConfig: { url: 'https://api.github.com/zen', method: 'GET', outputVar: 'apiResult' },
    requiredPermission: 'network.request',
  },
  {
    kind: 'action.emitEvent',
    category: 'action',
    label: 'Emit Event',
    description: 'Emits a typed payload on a widget connection port.',
    inputs: [FLOW_IN, { id: 'payload', label: 'Payload', type: 'any' }],
    outputs: [FLOW_OUT],
    defaultConfig: { portId: 'output', payload: '' },
    requiredPermission: 'widget.connect',
  },

  // Logic (9)
  {
    kind: 'logic.if',
    category: 'logic',
    label: 'If Condition',
    description: 'Routes execution to True or False based on condition input.',
    inputs: [FLOW_IN, { id: 'condition', label: 'Condition', type: 'boolean' }],
    outputs: [
      { id: 'true', label: 'True', type: 'flow' },
      { id: 'false', label: 'False', type: 'flow' },
    ],
    defaultConfig: { fallbackCondition: true },
  },
  {
    kind: 'logic.branch',
    category: 'logic',
    label: 'Branch (Rule)',
    description: 'Evaluates field/variable comparison inline and branches True or False.',
    inputs: [FLOW_IN, { id: 'left', label: 'Value', type: 'any' }],
    outputs: [
      { id: 'true', label: 'True', type: 'flow' },
      { id: 'false', label: 'False', type: 'flow' },
    ],
    defaultConfig: { variableName: '', operator: 'equals', compareValue: '' },
  },
  {
    kind: 'logic.switch',
    category: 'logic',
    label: 'Switch',
    description: 'Routes execution to matching Case A, Case B, or Default flow.',
    inputs: [FLOW_IN, { id: 'value', label: 'Value', type: 'any' }],
    outputs: [
      { id: 'caseA', label: 'Case A', type: 'flow' },
      { id: 'caseB', label: 'Case B', type: 'flow' },
      { id: 'default', label: 'Default', type: 'flow' },
    ],
    defaultConfig: { variableName: '', caseA: 'AC', caseB: 'WA' },
  },
  {
    kind: 'logic.compare',
    category: 'logic',
    label: 'Compare',
    description: 'Compares two values (==, !=, >, >=, <, <=, contains) returning a boolean.',
    inputs: [
      { id: 'a', label: 'A', type: 'any' },
      { id: 'b', label: 'B', type: 'any' },
    ],
    outputs: [{ id: 'result', label: 'Result', type: 'boolean' }],
    defaultConfig: { operator: '==', literalA: '', literalB: '' },
  },
  {
    kind: 'logic.and',
    category: 'logic',
    label: 'AND',
    description: 'Logical conjunction (A && B).',
    inputs: [
      { id: 'a', label: 'A', type: 'boolean' },
      { id: 'b', label: 'B', type: 'boolean' },
    ],
    outputs: [{ id: 'result', label: 'Result', type: 'boolean' }],
    defaultConfig: {},
  },
  {
    kind: 'logic.or',
    category: 'logic',
    label: 'OR',
    description: 'Logical disjunction (A || B).',
    inputs: [
      { id: 'a', label: 'A', type: 'boolean' },
      { id: 'b', label: 'B', type: 'boolean' },
    ],
    outputs: [{ id: 'result', label: 'Result', type: 'boolean' }],
    defaultConfig: {},
  },
  {
    kind: 'logic.not',
    category: 'logic',
    label: 'NOT',
    description: 'Logical negation (!A).',
    inputs: [{ id: 'a', label: 'Input', type: 'boolean' }],
    outputs: [{ id: 'result', label: 'Result', type: 'boolean' }],
    defaultConfig: {},
  },
  {
    kind: 'logic.isEmpty',
    category: 'logic',
    label: 'Is Empty',
    description: 'Returns true if string, array, or object is empty.',
    inputs: [{ id: 'value', label: 'Value', type: 'any' }],
    outputs: [{ id: 'result', label: 'Empty?', type: 'boolean' }],
    defaultConfig: {},
  },
  {
    kind: 'logic.isNull',
    category: 'logic',
    label: 'Is Null',
    description: 'Returns true if value is null or undefined.',
    inputs: [{ id: 'value', label: 'Value', type: 'any' }],
    outputs: [{ id: 'result', label: 'Null?', type: 'boolean' }],
    defaultConfig: {},
  },

  // Data (12)
  {
    kind: 'data.getVariable',
    category: 'data',
    label: 'Get Variable',
    description: 'Reads a declared Local, Widget, or Global variable.',
    inputs: [],
    outputs: [{ id: 'value', label: 'Value', type: 'any' }],
    defaultConfig: { variableName: '' },
  },
  {
    kind: 'data.setVariable',
    category: 'data',
    label: 'Set Variable',
    description: 'Updates a declared variable respecting scope & read-only rules.',
    inputs: [FLOW_IN, { id: 'value', label: 'Value', type: 'any' }],
    outputs: [FLOW_OUT, { id: 'value', label: 'Value', type: 'any' }],
    defaultConfig: { variableName: '', literalValue: '' },
  },
  {
    kind: 'data.getState',
    category: 'data',
    label: 'Get State',
    description: 'Reads a key from widget persistent/runtime state.',
    inputs: [],
    outputs: [{ id: 'value', label: 'Value', type: 'any' }],
    defaultConfig: { stateKey: '' },
  },
  {
    kind: 'data.setState',
    category: 'data',
    label: 'Set State',
    description: 'Writes a key into widget state and triggers reactive UI update.',
    inputs: [FLOW_IN, { id: 'value', label: 'Value', type: 'any' }],
    outputs: [FLOW_OUT, { id: 'value', label: 'Value', type: 'any' }],
    defaultConfig: { stateKey: '', literalValue: '' },
  },
  {
    kind: 'data.createObject',
    category: 'data',
    label: 'Create Object',
    description: 'Builds a JSON object from key/value configuration or JSON template.',
    inputs: [
      { id: 'v1', label: 'Field 1', type: 'any' },
      { id: 'v2', label: 'Field 2', type: 'any' },
    ],
    outputs: [{ id: 'object', label: 'Object', type: 'object' }],
    defaultConfig: { key1: 'key', key2: 'value', jsonTemplate: '{}' },
  },
  {
    kind: 'data.getProperty',
    category: 'data',
    label: 'Get Property',
    description: 'Extracts a nested dot-path property from an object.',
    inputs: [{ id: 'object', label: 'Object', type: 'object' }],
    outputs: [{ id: 'value', label: 'Value', type: 'any' }],
    defaultConfig: { path: '' },
  },
  {
    kind: 'data.setProperty',
    category: 'data',
    label: 'Set Property',
    description: 'Returns a new object with the dot-path property updated.',
    inputs: [
      { id: 'object', label: 'Object', type: 'object' },
      { id: 'value', label: 'Value', type: 'any' },
    ],
    outputs: [{ id: 'object', label: 'Object', type: 'object' }],
    defaultConfig: { path: '' },
  },
  {
    kind: 'data.arrayGet',
    category: 'data',
    label: 'Array Get',
    description: 'Gets the item at the given zero-based index.',
    inputs: [
      { id: 'array', label: 'Array', type: 'array' },
      { id: 'index', label: 'Index', type: 'number' },
    ],
    outputs: [{ id: 'item', label: 'Item', type: 'any' }],
    defaultConfig: { index: 0 },
  },
  {
    kind: 'data.arraySet',
    category: 'data',
    label: 'Array Set',
    description: 'Returns an updated copy of the array with item set at index.',
    inputs: [
      { id: 'array', label: 'Array', type: 'array' },
      { id: 'index', label: 'Index', type: 'number' },
      { id: 'item', label: 'Item', type: 'any' },
    ],
    outputs: [{ id: 'array', label: 'Array', type: 'array' }],
    defaultConfig: { index: 0 },
  },
  {
    kind: 'data.arrayFilter',
    category: 'data',
    label: 'Array Filter',
    description: 'Filters array elements matching field/operator/value criteria.',
    inputs: [{ id: 'array', label: 'Array', type: 'array' }],
    outputs: [{ id: 'array', label: 'Filtered', type: 'array' }],
    defaultConfig: { field: '', operator: 'truthy', value: '' },
  },
  {
    kind: 'data.arrayMap',
    category: 'data',
    label: 'Array Map',
    description: 'Maps array elements by extracting a field or prefixing values.',
    inputs: [{ id: 'array', label: 'Array', type: 'array' }],
    outputs: [{ id: 'array', label: 'Mapped', type: 'array' }],
    defaultConfig: { field: '', prefix: '' },
  },
  {
    kind: 'data.transform',
    category: 'data',
    label: 'Transform Data',
    description: 'Applies a named Data Source or custom transform op to input data.',
    inputs: [{ id: 'input', label: 'Input', type: 'any' }],
    outputs: [{ id: 'output', label: 'Output', type: 'any' }],
    defaultConfig: { op: 'cast-string', path: '', separator: ', ' },
  },

  // Math (9)
  {
    kind: 'math.add',
    category: 'math',
    label: 'Add',
    description: 'Computes A + B.',
    inputs: [
      { id: 'a', label: 'A', type: 'number' },
      { id: 'b', label: 'B', type: 'number' },
    ],
    outputs: [{ id: 'result', label: 'Sum', type: 'number' }],
    defaultConfig: { literalA: 0, literalB: 1 },
  },
  {
    kind: 'math.subtract',
    category: 'math',
    label: 'Subtract',
    description: 'Computes A - B.',
    inputs: [
      { id: 'a', label: 'A', type: 'number' },
      { id: 'b', label: 'B', type: 'number' },
    ],
    outputs: [{ id: 'result', label: 'Diff', type: 'number' }],
    defaultConfig: { literalA: 0, literalB: 1 },
  },
  {
    kind: 'math.multiply',
    category: 'math',
    label: 'Multiply',
    description: 'Computes A * B.',
    inputs: [
      { id: 'a', label: 'A', type: 'number' },
      { id: 'b', label: 'B', type: 'number' },
    ],
    outputs: [{ id: 'result', label: 'Product', type: 'number' }],
    defaultConfig: { literalA: 1, literalB: 1 },
  },
  {
    kind: 'math.divide',
    category: 'math',
    label: 'Divide',
    description: 'Computes A / B (raises clear runtime error if B === 0).',
    inputs: [
      { id: 'a', label: 'A', type: 'number' },
      { id: 'b', label: 'B', type: 'number' },
    ],
    outputs: [{ id: 'result', label: 'Quotient', type: 'number' }],
    defaultConfig: { literalA: 10, literalB: 2 },
  },
  {
    kind: 'math.modulo',
    category: 'math',
    label: 'Modulo',
    description: 'Computes A % B.',
    inputs: [
      { id: 'a', label: 'A', type: 'number' },
      { id: 'b', label: 'B', type: 'number' },
    ],
    outputs: [{ id: 'result', label: 'Remainder', type: 'number' }],
    defaultConfig: { literalA: 10, literalB: 3 },
  },
  {
    kind: 'math.random',
    category: 'math',
    label: 'Random',
    description: 'Generates a random integer between Min and Max (inclusive).',
    inputs: [
      { id: 'min', label: 'Min', type: 'number' },
      { id: 'max', label: 'Max', type: 'number' },
    ],
    outputs: [{ id: 'result', label: 'Random', type: 'number' }],
    defaultConfig: { min: 1, max: 100 },
  },
  {
    kind: 'math.round',
    category: 'math',
    label: 'Round',
    description: 'Rounds a number to nearest integer, floor, or ceil.',
    inputs: [{ id: 'value', label: 'Value', type: 'number' }],
    outputs: [{ id: 'result', label: 'Rounded', type: 'number' }],
    defaultConfig: { mode: 'round', literalValue: 0 },
  },
  {
    kind: 'math.min',
    category: 'math',
    label: 'Min',
    description: 'Returns smaller of A and B.',
    inputs: [
      { id: 'a', label: 'A', type: 'number' },
      { id: 'b', label: 'B', type: 'number' },
    ],
    outputs: [{ id: 'result', label: 'Min', type: 'number' }],
    defaultConfig: { literalA: 0, literalB: 0 },
  },
  {
    kind: 'math.max',
    category: 'math',
    label: 'Max',
    description: 'Returns larger of A and B.',
    inputs: [
      { id: 'a', label: 'A', type: 'number' },
      { id: 'b', label: 'B', type: 'number' },
    ],
    outputs: [{ id: 'result', label: 'Max', type: 'number' }],
    defaultConfig: { literalA: 0, literalB: 0 },
  },

  // Flow (6)
  {
    kind: 'flow.sequence',
    category: 'flow',
    label: 'Sequence',
    description: 'Executes Step 1, Step 2, then Step 3 in order.',
    inputs: [FLOW_IN],
    outputs: [
      { id: 'step1', label: 'Step 1', type: 'flow' },
      { id: 'step2', label: 'Step 2', type: 'flow' },
      { id: 'step3', label: 'Step 3', type: 'flow' },
    ],
    defaultConfig: {},
  },
  {
    kind: 'flow.forEach',
    category: 'flow',
    label: 'For Each',
    description: 'Iterates over an array, running Body per item then Done.',
    inputs: [FLOW_IN, { id: 'array', label: 'Array', type: 'array' }],
    outputs: [
      { id: 'body', label: 'Loop Body', type: 'flow' },
      { id: 'item', label: 'Item', type: 'any' },
      { id: 'index', label: 'Index', type: 'number' },
      { id: 'done', label: 'Done', type: 'flow' },
    ],
    defaultConfig: { maxIterations: 100 },
  },
  {
    kind: 'flow.while',
    category: 'flow',
    label: 'While Loop',
    description: 'Loops while condition is true (protected by max iteration limit).',
    inputs: [FLOW_IN, { id: 'condition', label: 'Condition', type: 'boolean' }],
    outputs: [
      { id: 'body', label: 'Loop Body', type: 'flow' },
      { id: 'done', label: 'Done', type: 'flow' },
    ],
    defaultConfig: { maxIterations: 50 },
  },
  {
    kind: 'flow.delay',
    category: 'flow',
    label: 'Delay',
    description: 'Waits for the specified milliseconds before continuing.',
    inputs: [FLOW_IN],
    outputs: [FLOW_OUT],
    defaultConfig: { ms: 250 },
  },
  {
    kind: 'flow.break',
    category: 'flow',
    label: 'Break',
    description: 'Exits the current For Each or While loop immediately.',
    inputs: [FLOW_IN],
    outputs: [],
    defaultConfig: {},
  },
  {
    kind: 'flow.return',
    category: 'flow',
    label: 'Return',
    description: 'Terminates the current flow branch and optionally returns a value.',
    inputs: [FLOW_IN, { id: 'value', label: 'Return Val', type: 'any' }],
    outputs: [],
    defaultConfig: {},
  },
];

export function getBehaviorCatalogItem(kind: BehaviorNodeKind): BehaviorNodeCatalogItem {
  return (
    BEHAVIOR_NODE_CATALOG.find((c) => c.kind === kind) || {
      kind,
      category: 'action',
      label: kind,
      description: 'Behavior node',
      inputs: [FLOW_IN],
      outputs: [FLOW_OUT],
      defaultConfig: {},
    }
  );
}

export function createBehaviorNode(kind: BehaviorNodeKind, x = 80, y = 80): BehaviorNode {
  const meta = getBehaviorCatalogItem(kind);
  return {
    id: `bn_${kind.replace(/[^a-z0-9]/g, '_')}_${Math.random().toString(36).slice(2, 7)}`,
    category: meta.category,
    kind,
    title: meta.label,
    x,
    y,
    config: structuredClone(meta.defaultConfig),
  };
}

export function areBehaviorPortsCompatible(
  sourceType: BehaviorPortType,
  targetType: BehaviorPortType
): { compatible: boolean; needsConversion: boolean; reason?: string } {
  if (sourceType === 'flow' || targetType === 'flow') {
    if (sourceType === 'flow' && targetType === 'flow') {
      return { compatible: true, needsConversion: false };
    }
    return { compatible: false, needsConversion: false, reason: 'Execution flow ports can only connect to flow ports.' };
  }
  if (sourceType === targetType || targetType === 'any' || sourceType === 'any') {
    return { compatible: true, needsConversion: false };
  }
  // Safe coercions supported cleanly
  if (
    (targetType === 'string' && ['number', 'boolean', 'object', 'array', 'event'].includes(sourceType)) ||
    (targetType === 'boolean' && ['number', 'string', 'any', 'array', 'object'].includes(sourceType)) ||
    (targetType === 'number' && ['string', 'boolean'].includes(sourceType))
  ) {
    return {
      compatible: true,
      needsConversion: true,
      reason: `Auto-converts ${sourceType} -> ${targetType}`,
    };
  }
  return {
    compatible: false,
    needsConversion: false,
    reason: `Incompatible port types: ${sourceType} cannot connect directly to ${targetType}.`,
  };
}

export function collectRequiredPermissionsFromBehavior(graph?: WidgetBehaviorGraph): ExtensionPermissionId[] {
  const perms = new Set<ExtensionPermissionId>();
  for (const node of graph?.nodes || []) {
    const meta = getBehaviorCatalogItem(node.kind);
    if (meta.requiredPermission) perms.add(meta.requiredPermission);
  }
  return Array.from(perms);
}

export function autoLayoutBehaviorGraph(graph: WidgetBehaviorGraph): WidgetBehaviorGraph {
  if (graph.nodes.length === 0) return graph;
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of graph.nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of graph.edges) {
    if (adj.has(e.sourceNodeId) && inDegree.has(e.targetNodeId)) {
      adj.get(e.sourceNodeId)!.push(e.targetNodeId);
      inDegree.set(e.targetNodeId, (inDegree.get(e.targetNodeId) || 0) + 1);
    }
  }
  const layerMap = new Map<string, number>();
  const queue: string[] = [];
  for (const n of graph.nodes) {
    if ((inDegree.get(n.id) || 0) === 0 || n.category === 'event') {
      layerMap.set(n.id, 0);
      queue.push(n.id);
    }
  }
  const visited = new Set<string>();
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const curLayer = layerMap.get(cur) || 0;
    for (const next of adj.get(cur) || []) {
      layerMap.set(next, Math.max(layerMap.get(next) || 0, curLayer + 1));
      queue.push(next);
    }
  }
  for (const n of graph.nodes) {
    if (!layerMap.has(n.id)) layerMap.set(n.id, 0);
  }
  const colCounters = new Map<number, number>();
  const nextNodes = graph.nodes.map((n) => {
    const col = layerMap.get(n.id) || 0;
    const row = colCounters.get(col) || 0;
    colCounters.set(col, row + 1);
    return {
      ...n,
      x: 60 + col * 320,
      y: 60 + row * 170,
    };
  });
  return { ...graph, nodes: nextNodes };
}

/* ------------------------------------------------------------------ */
/* Live Step-Capable Behavior Execution & Debugger Engine              */
/* ------------------------------------------------------------------ */

export interface BehaviorExecutionHistoryEntry {
  stepIndex: number;
  nodeId: string;
  nodeTitle: string;
  kind: BehaviorNodeKind;
  status: 'ok' | 'paused' | 'error';
  durationMs: number;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
  message: string;
  timestamp: number;
}

export interface BehaviorErrorDetail {
  nodeId: string;
  nodeTitle: string;
  kind: BehaviorNodeKind;
  cause: string;
  relatedData: Record<string, unknown>;
  suggestedFix: string;
}

export type DebuggerRunStatus = 'idle' | 'running' | 'paused' | 'completed' | 'error' | 'stopped';

export interface BehaviorDebugSnapshot {
  status: DebuggerRunStatus;
  activeNodeId: string | null;
  activeEdgeId: string | null;
  variables: {
    local: Record<string, unknown>;
    widget: Record<string, unknown>;
    global: Record<string, unknown>;
    state: Record<string, unknown>;
  };
  history: BehaviorExecutionHistoryEntry[];
  error: BehaviorErrorDetail | null;
  uiOverrides: Record<string, { hidden?: boolean; text?: string; value?: unknown; stylePatch?: Partial<VisualNodeStyle> }>;
  openModalId: string | null;
}

interface ExecFrame {
  nodeId: string;
  viaEdgeId: string | null;
  loopCtx?: {
    kind: 'forEach' | 'while';
    nodeId: string;
    items?: unknown[];
    index: number;
    maxIterations: number;
  };
}

export interface BehaviorSessionOptions {
  extensionId: string;
  doc: VisualBuilderDocument;
  bridge: ExtensionHostBridge;
  grantedPermissions: ExtensionPermissionId[];
  initialGlobalVars?: Record<string, unknown>;
  breakpoints?: Set<string>;
  onSnapshot?: (snap: BehaviorDebugSnapshot) => void;
}

export class BehaviorExecutionSession {
  private readonly extId: string;
  private readonly normalizedDoc;
  private readonly bridge: ExtensionHostBridge;
  private readonly grantedPermissions: ExtensionPermissionId[];
  private readonly nodeMap: Map<string, BehaviorNode>;
  private readonly outgoingEdges: Map<string, BehaviorEdge[]>;
  private readonly incomingEdges: Map<string, BehaviorEdge[]>;
  private readonly onSnapshot?: (snap: BehaviorDebugSnapshot) => void;

  public breakpoints: Set<string>;
  public status: DebuggerRunStatus = 'idle';
  public activeNodeId: string | null = null;
  public activeEdgeId: string | null = null;
  public localVars: Record<string, unknown> = {};
  public widgetVars: Record<string, unknown> = {};
  public globalVars: Record<string, unknown> = {};
  public state: Record<string, unknown> = {};
  public history: BehaviorExecutionHistoryEntry[] = [];
  public error: BehaviorErrorDetail | null = null;
  public uiOverrides: BehaviorDebugSnapshot['uiOverrides'] = {};
  public openModalId: string | null = null;

  private stack: ExecFrame[] = [];
  private nodeOutputs = new Map<string, Record<string, unknown>>();
  private stepCounter = 0;
  private readonly maxSteps = 500;
  private pauseRequested = false;
  private stopRequested = false;
  private triggerEventPayload: unknown = null;

  constructor(opts: BehaviorSessionOptions) {
    this.extId = opts.extensionId;
    this.normalizedDoc = normalizeVisualDocument(opts.doc);
    this.bridge = opts.bridge;
    this.grantedPermissions = opts.grantedPermissions;
    this.breakpoints = new Set(opts.breakpoints || []);
    this.onSnapshot = opts.onSnapshot;

    this.nodeMap = new Map(this.normalizedDoc.behavior.nodes.map((n) => [n.id, n]));
    this.outgoingEdges = new Map();
    this.incomingEdges = new Map();
    for (const edge of this.normalizedDoc.behavior.edges) {
      if (!this.outgoingEdges.has(edge.sourceNodeId)) this.outgoingEdges.set(edge.sourceNodeId, []);
      this.outgoingEdges.get(edge.sourceNodeId)!.push(edge);
      if (!this.incomingEdges.has(edge.targetNodeId)) this.incomingEdges.set(edge.targetNodeId, []);
      this.incomingEdges.get(edge.targetNodeId)!.push(edge);
    }

    this.resetVariables();
  }

  public resetVariables() {
    this.localVars = {};
    this.widgetVars = {};
    this.globalVars = {};
    for (const v of this.normalizedDoc.variables) {
      const val = castVariableValue(v.initialValue, v.type);
      if (v.scope === 'local') this.localVars[v.name] = val;
      else if (v.scope === 'widget') this.widgetVars[v.name] = val;
      else if (v.scope === 'global') this.globalVars[v.name] = val;
    }
    this.state = { ...this.normalizedDoc.initialState };
    for (const s of this.normalizedDoc.states) {
      if (!(s.key in this.state)) {
        this.state[s.key] = castVariableValue(s.initialValue, s.type);
      }
    }
    this.history = [];
    this.error = null;
    this.uiOverrides = {};
    this.openModalId = null;
    this.activeNodeId = null;
    this.activeEdgeId = null;
    this.stack = [];
    this.nodeOutputs.clear();
    this.stepCounter = 0;
    this.emitSnapshot();
  }

  public getSnapshot(): BehaviorDebugSnapshot {
    return {
      status: this.status,
      activeNodeId: this.activeNodeId,
      activeEdgeId: this.activeEdgeId,
      variables: {
        local: { ...this.localVars },
        widget: { ...this.widgetVars },
        global: { ...this.globalVars },
        state: { ...this.state },
      },
      history: [...this.history],
      error: this.error ? { ...this.error } : null,
      uiOverrides: structuredClone(this.uiOverrides),
      openModalId: this.openModalId,
    };
  }

  private emitSnapshot() {
    this.onSnapshot?.(this.getSnapshot());
  }

  public prepareTrigger(triggerNodeId: string, eventPayload?: unknown) {
    this.error = null;
    this.stopRequested = false;
    this.pauseRequested = false;
    this.triggerEventPayload = eventPayload ?? null;
    this.stepCounter = 0;
    this.stack = [{ nodeId: triggerNodeId, viaEdgeId: null }];
    this.activeNodeId = triggerNodeId;
    this.activeEdgeId = null;
    this.status = 'paused';
    this.emitSnapshot();
  }

  public async runFromTrigger(triggerNodeId: string, eventPayload?: unknown, stepOnly = false): Promise<BehaviorDebugSnapshot> {
    this.prepareTrigger(triggerNodeId, eventPayload);
    if (stepOnly) {
      await this.stepNext();
      return this.getSnapshot();
    }
    return this.continue();
  }

  public pause() {
    this.pauseRequested = true;
    if (this.status === 'running') {
      this.status = 'paused';
      this.emitSnapshot();
    }
  }

  public stop() {
    this.stopRequested = true;
    this.stack = [];
    this.activeNodeId = null;
    this.activeEdgeId = null;
    this.status = 'stopped';
    this.emitSnapshot();
  }

  public async continue(): Promise<BehaviorDebugSnapshot> {
    if (this.stack.length === 0) {
      this.status = this.error ? 'error' : 'completed';
      this.emitSnapshot();
      return this.getSnapshot();
    }
    let skipBreakpointOnce = this.status === 'paused' && this.stepCounter > 0;
    this.status = 'running';
    this.pauseRequested = false;
    this.emitSnapshot();

    while (this.stack.length > 0 && !this.stopRequested && !this.pauseRequested) {
      const nextFrame = this.stack[this.stack.length - 1];
      // Pause right BEFORE executing a node that has a breakpoint (unless resuming from that exact paused node)
      if (!skipBreakpointOnce && this.breakpoints.has(nextFrame.nodeId) && this.status === 'running' && this.stepCounter > 0) {
        this.activeNodeId = nextFrame.nodeId;
        this.activeEdgeId = nextFrame.viaEdgeId;
        this.status = 'paused';
        this.emitSnapshot();
        return this.getSnapshot();
      }
      skipBreakpointOnce = false;
      const res = await this.executeTopFrame();
      if (res === 'error' || res === 'stopped') break;
    }

    if (this.stopRequested) {
      this.status = 'stopped';
    } else if (this.error) {
      this.status = 'error';
    } else if (this.pauseRequested || this.stack.length > 0) {
      this.status = 'paused';
    } else {
      this.status = 'completed';
      this.activeNodeId = null;
      this.activeEdgeId = null;
    }
    this.emitSnapshot();
    return this.getSnapshot();
  }

  public async stepNext(): Promise<BehaviorDebugSnapshot> {
    if (this.stack.length === 0 || this.stopRequested) {
      this.status = this.error ? 'error' : 'completed';
      this.activeNodeId = null;
      this.activeEdgeId = null;
      this.emitSnapshot();
      return this.getSnapshot();
    }
    this.status = 'running';
    const res = await this.executeTopFrame();
    if (res === 'error') {
      this.status = 'error';
    } else if (this.stack.length === 0) {
      this.status = 'completed';
      this.activeNodeId = null;
      this.activeEdgeId = null;
    } else {
      this.status = 'paused';
      this.activeNodeId = this.stack[this.stack.length - 1].nodeId;
      this.activeEdgeId = this.stack[this.stack.length - 1].viaEdgeId;
    }
    this.emitSnapshot();
    return this.getSnapshot();
  }

  private findVariableDef(name: string) {
    return this.normalizedDoc.variables.find((v) => v.name === name);
  }

  private readVariable(name: string): unknown {
    if (!name) return undefined;
    if (name in this.localVars) return this.localVars[name];
    if (name in this.widgetVars) return this.widgetVars[name];
    if (name in this.globalVars) return this.globalVars[name];
    return undefined;
  }

  private writeVariable(name: string, val: unknown): void {
    const def = this.findVariableDef(name);
    if (def) {
      const access = checkVariableAccess(def, this.extId, 'write', this.extId);
      if (!access.ok) {
        throw new Error(access.reason || `Cannot write variable "${name}".`);
      }
      const typed = castVariableValue(val, def.type);
      if (def.scope === 'local') this.localVars[name] = typed;
      else if (def.scope === 'widget') this.widgetVars[name] = typed;
      else this.globalVars[name] = typed;
      return;
    }
    this.localVars[name] = val;
  }

  private interpolate(raw: string): string {
    return raw.replace(/\{\{([^}]+)\}\}/g, (_, key: string) => {
      const clean = key.trim();
      if (clean in this.state) return String(this.state[clean] ?? '');
      const v = this.readVariable(clean);
      if (v !== undefined) return String(v);
      return '';
    });
  }

  private async resolveInputPort(nodeId: string, portId: string, depth = 0): Promise<unknown> {
    if (depth > 25) throw new Error('Circular data-flow dependency detected while evaluating inputs.');
    const edges = this.incomingEdges.get(nodeId) || [];
    const edge = edges.find((e) => e.targetPort === portId);
    if (!edge) return undefined;

    if (!this.nodeOutputs.has(edge.sourceNodeId)) {
      const srcNode = this.nodeMap.get(edge.sourceNodeId);
      if (!srcNode) return undefined;
      await this.evaluatePureOrActionNode(srcNode, depth + 1);
    }
    const outputs = this.nodeOutputs.get(edge.sourceNodeId) || {};
    return outputs[edge.sourcePort];
  }

  private getEdgesFromPort(nodeId: string, portId: string): BehaviorEdge[] {
    return (this.outgoingEdges.get(nodeId) || []).filter((e) => e.sourcePort === portId);
  }

  private pushNextEdges(nodeId: string, portIds: string[]) {
    // Push in reverse so first port executes first on LIFO stack
    for (let i = portIds.length - 1; i >= 0; i--) {
      const edges = this.getEdgesFromPort(nodeId, portIds[i]);
      for (let j = edges.length - 1; j >= 0; j--) {
        this.stack.push({ nodeId: edges[j].targetNodeId, viaEdgeId: edges[j].id });
      }
    }
  }

  private suggestFixForError(node: BehaviorNode, message: string): string {
    if (message.includes('PERMISSION_DENIED')) {
      return 'Open Inspector -> Manifest & Perms and enable the required permission for this node.';
    }
    if (message.includes('Divide by zero')) {
      return 'Ensure divisor port B or literalB is non-zero before executing Math Divide.';
    }
    if (message.includes('read-only')) {
      return 'Uncheck "Read-Only" on this variable in the Data tab, or write to a mutable variable.';
    }
    if (message.includes('Loop iteration limit') || message.includes('Maximum step limit')) {
      return 'Check While/Flow edges for infinite cycles or raise maxIterations carefully.';
    }
    if (node.kind === 'action.apiRequest') {
      return 'Verify the HTTPS URL is valid and public (no localhost/private IP) and network.request permission is granted.';
    }
    return 'Check node configuration and incoming port connections in the Behavior Inspector.';
  }

  private async evaluatePureOrActionNode(
    node: BehaviorNode,
    evalDepth = 0
  ): Promise<{ inputs: Record<string, unknown>; outputs: Record<string, unknown>; nextPorts: string[]; message: string; breakLoop?: boolean; returnFlow?: boolean }> {
    const cfg = node.config || {};
    const inputs: Record<string, unknown> = {};
    const outputs: Record<string, unknown> = {};
    let nextPorts: string[] = ['out'];
    let message = `Executed ${node.title}`;

    const resolveAny = async (portId: string, fallback: unknown) => {
      const connected = await this.resolveInputPort(node.id, portId, evalDepth);
      const val = connected !== undefined ? connected : fallback;
      inputs[portId] = val;
      return val;
    };

    switch (node.kind) {
      case 'event.onLoad':
      case 'event.onUnload':
      case 'event.onClick':
      case 'event.onDoubleClick':
      case 'event.onHover':
        outputs.event = this.triggerEventPayload;
        message = `Triggered ${node.title}`;
        break;
      case 'event.onInputChange':
      case 'event.onValueChange':
        outputs.value = this.triggerEventPayload;
        message = `Value changed: ${JSON.stringify(this.triggerEventPayload)}`;
        break;
      case 'event.onTimer':
        outputs.tick = Number(this.localVars.__tick || 0) + 1;
        this.localVars.__tick = outputs.tick;
        break;
      case 'event.onWidgetEvent':
        outputs.payload = this.triggerEventPayload;
        break;

      case 'action.show': {
        const tid = String(cfg.targetComponentId || '');
        if (tid) this.uiOverrides[tid] = { ...(this.uiOverrides[tid] || {}), hidden: false };
        message = `Shown ${tid || '(no target)'}`;
        break;
      }
      case 'action.hide': {
        const tid = String(cfg.targetComponentId || '');
        if (tid) this.uiOverrides[tid] = { ...(this.uiOverrides[tid] || {}), hidden: true };
        message = `Hidden ${tid || '(no target)'}`;
        break;
      }
      case 'action.toggleVisibility': {
        const tid = String(cfg.targetComponentId || '');
        const curHidden = Boolean(this.uiOverrides[tid]?.hidden);
        if (tid) this.uiOverrides[tid] = { ...(this.uiOverrides[tid] || {}), hidden: !curHidden };
        outputs.visible = curHidden;
        message = `Toggled visibility of ${tid || '(no target)'} -> ${!curHidden ? 'hidden' : 'visible'}`;
        break;
      }
      case 'action.updateText': {
        const tid = String(cfg.targetComponentId || '');
        const rawText = await resolveAny('text', cfg.text ?? '');
        const finalText = this.interpolate(String(rawText ?? ''));
        if (tid) this.uiOverrides[tid] = { ...(this.uiOverrides[tid] || {}), text: finalText };
        message = `Updated text of ${tid || 'component'} to "${finalText}"`;
        break;
      }
      case 'action.updateValue': {
        const tid = String(cfg.targetComponentId || '');
        const sk = String(cfg.stateKey || '');
        const val = await resolveAny('value', cfg.value ?? '');
        if (sk) this.state[sk] = val;
        if (tid) this.uiOverrides[tid] = { ...(this.uiOverrides[tid] || {}), value: val };
        message = `Updated value -> ${JSON.stringify(val)}`;
        break;
      }
      case 'action.changeStyle': {
        const tid = String(cfg.targetComponentId || '');
        const prop = String(cfg.property || 'backgroundColor');
        const val = String(await resolveAny('value', cfg.value ?? ''));
        if (tid) {
          this.uiOverrides[tid] = {
            ...(this.uiOverrides[tid] || {}),
            stylePatch: { ...(this.uiOverrides[tid]?.stylePatch || {}), [prop]: val },
          };
        }
        message = `Styled ${tid || 'component'}.${prop} = ${val}`;
        break;
      }
      case 'action.navigate': {
        const tid = String(cfg.targetComponentId || '');
        const tabName = String(cfg.tabName || '');
        if (tid && tabName) this.state[`__tab_${tid}`] = tabName;
        message = tabName ? `Switched tab to "${tabName}"` : `Navigate ${String(cfg.url || '')}`;
        break;
      }
      case 'action.showNotification': {
        const msg = this.interpolate(String(await resolveAny('message', cfg.message ?? 'Notification')));
        const kind = cfg.kind === 'err' || cfg.kind === 'warn' ? cfg.kind : 'ok';
        await executeExtensionRpcMethod({
          extensionId: this.extId,
          method: 'notification.show',
          args: [kind, msg],
          grantedOverride: this.grantedPermissions,
          bridge: this.bridge,
        });
        message = `Notified (${kind}): ${msg}`;
        break;
      }
      case 'action.openModal': {
        const tid = String(cfg.targetComponentId || '');
        this.openModalId = tid || '__default_modal';
        message = `Opened modal ${this.openModalId}`;
        break;
      }
      case 'action.closeModal':
        this.openModalId = null;
        message = 'Closed modal';
        break;
      case 'action.apiRequest': {
        const url = String(cfg.url || '');
        const method = String(cfg.method || 'GET');
        const bodyVal = await resolveAny('body', cfg.body);
        try {
          const res = (await executeExtensionRpcMethod({
            extensionId: this.extId,
            method: 'network.fetch',
            args: [
              url,
              {
                method,
                headers: (cfg.headers as Record<string, string>) || {},
                body: bodyVal !== undefined ? (typeof bodyVal === 'string' ? bodyVal : JSON.stringify(bodyVal)) : undefined,
              },
            ],
            grantedOverride: this.grantedPermissions,
            bridge: this.bridge,
          })) as { status: number; ok: boolean; body: string };
          let parsedBody: unknown = res.body;
          try {
            parsedBody = JSON.parse(res.body);
          } catch {
            // Keep string response
          }
          outputs.response = parsedBody;
          outputs.status = res.status;
          if (cfg.outputVar) this.writeVariable(String(cfg.outputVar), parsedBody);
          nextPorts = res.ok ? ['success'] : ['error'];
          message = `API ${method} ${url} -> ${res.status}`;
        } catch (err) {
          outputs.status = 0;
          outputs.response = { error: err instanceof Error ? err.message : String(err) };
          nextPorts = ['error'];
          throw err;
        }
        break;
      }
      case 'action.emitEvent': {
        const portId = String(cfg.portId || 'output');
        const payload = await resolveAny('payload', cfg.payload ?? this.state);
        await executeExtensionRpcMethod({
          extensionId: this.extId,
          method: 'widget.emitPort',
          args: [portId, payload],
          widgetInstanceId: this.extId,
          grantedOverride: this.grantedPermissions,
          bridge: this.bridge,
        });
        message = `Emitted port "${portId}"`;
        break;
      }

      // Logic
      case 'logic.if': {
        const cond = Boolean(await resolveAny('condition', cfg.fallbackCondition ?? false));
        nextPorts = [cond ? 'true' : 'false'];
        message = `If -> ${cond ? 'true' : 'false'}`;
        break;
      }
      case 'logic.branch': {
        const varName = String(cfg.variableName || '');
        const left = await resolveAny('left', varName ? this.readVariable(varName) ?? this.state[varName] : '');
        const right = cfg.compareValue ?? '';
        const op = String(cfg.operator || 'equals');
        const matched = compareValues(left, right, op);
        nextPorts = [matched ? 'true' : 'false'];
        message = `Branch (${String(left)} ${op} ${String(right)}) -> ${matched}`;
        break;
      }
      case 'logic.switch': {
        const varName = String(cfg.variableName || '');
        const val = String(await resolveAny('value', varName ? this.readVariable(varName) ?? this.state[varName] : '') ?? '');
        if (val === String(cfg.caseA ?? '')) nextPorts = ['caseA'];
        else if (val === String(cfg.caseB ?? '')) nextPorts = ['caseB'];
        else nextPorts = ['default'];
        message = `Switch("${val}") -> ${nextPorts[0]}`;
        break;
      }
      case 'logic.compare': {
        const a = await resolveAny('a', cfg.literalA ?? '');
        const b = await resolveAny('b', cfg.literalB ?? '');
        const op = String(cfg.operator || '==');
        outputs.result = compareValues(a, b, op);
        nextPorts = [];
        message = `${String(a)} ${op} ${String(b)} => ${outputs.result}`;
        break;
      }
      case 'logic.and': {
        const a = Boolean(await resolveAny('a', false));
        const b = Boolean(await resolveAny('b', false));
        outputs.result = a && b;
        nextPorts = [];
        break;
      }
      case 'logic.or': {
        const a = Boolean(await resolveAny('a', false));
        const b = Boolean(await resolveAny('b', false));
        outputs.result = a || b;
        nextPorts = [];
        break;
      }
      case 'logic.not': {
        const a = Boolean(await resolveAny('a', false));
        outputs.result = !a;
        nextPorts = [];
        break;
      }
      case 'logic.isEmpty': {
        const v = await resolveAny('value', '');
        outputs.result =
          v === null ||
          v === undefined ||
          (typeof v === 'string' && v.trim().length === 0) ||
          (Array.isArray(v) && v.length === 0) ||
          (typeof v === 'object' && Object.keys(v).length === 0);
        nextPorts = [];
        break;
      }
      case 'logic.isNull': {
        const v = await resolveAny('value', null);
        outputs.result = v === null || v === undefined;
        nextPorts = [];
        break;
      }

      // Data
      case 'data.getVariable': {
        const name = String(cfg.variableName || '');
        outputs.value = this.readVariable(name);
        nextPorts = [];
        message = `Read var "${name}" = ${JSON.stringify(outputs.value)}`;
        break;
      }
      case 'data.setVariable': {
        const name = String(cfg.variableName || '');
        const val = await resolveAny('value', cfg.literalValue);
        if (!name) throw new Error('Variable name is not specified.');
        this.writeVariable(name, val);
        outputs.value = this.readVariable(name);
        message = `Set var "${name}" = ${JSON.stringify(outputs.value)}`;
        break;
      }
      case 'data.getState': {
        const key = String(cfg.stateKey || '');
        outputs.value = this.state[key];
        nextPorts = [];
        message = `Read state["${key}"] = ${JSON.stringify(outputs.value)}`;
        break;
      }
      case 'data.setState': {
        const key = String(cfg.stateKey || '');
        const val = await resolveAny('value', cfg.literalValue);
        if (!key) throw new Error('State key is not specified.');
        this.state[key] = val;
        outputs.value = val;
        message = `Set state["${key}"] = ${JSON.stringify(val)}`;
        break;
      }
      case 'data.createObject': {
        const v1 = await resolveAny('v1', undefined);
        const v2 = await resolveAny('v2', undefined);
        let base: Record<string, unknown> = {};
        if (typeof cfg.jsonTemplate === 'string' && cfg.jsonTemplate.trim()) {
          try {
            const p = JSON.parse(cfg.jsonTemplate);
            if (p && typeof p === 'object') base = p;
          } catch {
            // Keep empty
          }
        }
        if (v1 !== undefined && cfg.key1) base[String(cfg.key1)] = v1;
        if (v2 !== undefined && cfg.key2) base[String(cfg.key2)] = v2;
        outputs.object = base;
        nextPorts = [];
        break;
      }
      case 'data.getProperty': {
        const obj = await resolveAny('object', {});
        outputs.value = getPathValue(obj, String(cfg.path || ''));
        nextPorts = [];
        break;
      }
      case 'data.setProperty': {
        const obj = await resolveAny('object', {});
        const val = await resolveAny('value', null);
        outputs.object = setPathValue(obj, String(cfg.path || ''), val);
        nextPorts = [];
        break;
      }
      case 'data.arrayGet': {
        const arr = (await resolveAny('array', [])) as unknown[];
        const idx = Number(await resolveAny('index', cfg.index ?? 0));
        outputs.item = Array.isArray(arr) ? arr[idx] : undefined;
        nextPorts = [];
        break;
      }
      case 'data.arraySet': {
        const arr = (await resolveAny('array', [])) as unknown[];
        const idx = Number(await resolveAny('index', cfg.index ?? 0));
        const item = await resolveAny('item', null);
        const copy = Array.isArray(arr) ? [...arr] : [];
        if (idx >= 0) copy[idx] = item;
        outputs.array = copy;
        nextPorts = [];
        break;
      }
      case 'data.arrayFilter': {
        const arr = await resolveAny('array', []);
        const step: DataTransformStep = { id: 'f', op: 'filter', config: cfg };
        outputs.array = applyTransformPipeline(arr, [step]);
        nextPorts = [];
        break;
      }
      case 'data.arrayMap': {
        const arr = await resolveAny('array', []);
        const step: DataTransformStep = { id: 'm', op: 'map', config: cfg };
        outputs.array = applyTransformPipeline(arr, [step]);
        nextPorts = [];
        break;
      }
      case 'data.transform': {
        const input = await resolveAny('input', '');
        const step: DataTransformStep = {
          id: 't',
          op: (cfg.op as DataTransformStep['op']) || 'cast-string',
          config: cfg,
        };
        outputs.output = applyTransformPipeline(input, [step]);
        nextPorts = [];
        break;
      }

      // Math
      case 'math.add': {
        const a = Number(await resolveAny('a', cfg.literalA ?? 0));
        const b = Number(await resolveAny('b', cfg.literalB ?? 0));
        outputs.result = a + b;
        nextPorts = [];
        message = `${a} + ${b} = ${outputs.result}`;
        break;
      }
      case 'math.subtract': {
        const a = Number(await resolveAny('a', cfg.literalA ?? 0));
        const b = Number(await resolveAny('b', cfg.literalB ?? 0));
        outputs.result = a - b;
        nextPorts = [];
        break;
      }
      case 'math.multiply': {
        const a = Number(await resolveAny('a', cfg.literalA ?? 1));
        const b = Number(await resolveAny('b', cfg.literalB ?? 1));
        outputs.result = a * b;
        nextPorts = [];
        break;
      }
      case 'math.divide': {
        const a = Number(await resolveAny('a', cfg.literalA ?? 0));
        const b = Number(await resolveAny('b', cfg.literalB ?? 1));
        if (b === 0) throw new Error('Divide by zero error in Math Divide node.');
        outputs.result = a / b;
        nextPorts = [];
        break;
      }
      case 'math.modulo': {
        const a = Number(await resolveAny('a', cfg.literalA ?? 0));
        const b = Number(await resolveAny('b', cfg.literalB ?? 1));
        if (b === 0) throw new Error('Divide by zero error in Math Modulo node.');
        outputs.result = a % b;
        nextPorts = [];
        break;
      }
      case 'math.random': {
        const min = Number(await resolveAny('min', cfg.min ?? 1));
        const max = Number(await resolveAny('max', cfg.max ?? 100));
        outputs.result = Math.floor(Math.random() * (max - min + 1)) + min;
        nextPorts = [];
        break;
      }
      case 'math.round': {
        const v = Number(await resolveAny('value', cfg.literalValue ?? 0));
        outputs.result = cfg.mode === 'floor' ? Math.floor(v) : cfg.mode === 'ceil' ? Math.ceil(v) : Math.round(v);
        nextPorts = [];
        break;
      }
      case 'math.min': {
        const a = Number(await resolveAny('a', cfg.literalA ?? 0));
        const b = Number(await resolveAny('b', cfg.literalB ?? 0));
        outputs.result = Math.min(a, b);
        nextPorts = [];
        break;
      }
      case 'math.max': {
        const a = Number(await resolveAny('a', cfg.literalA ?? 0));
        const b = Number(await resolveAny('b', cfg.literalB ?? 0));
        outputs.result = Math.max(a, b);
        nextPorts = [];
        break;
      }

      // Flow
      case 'flow.sequence':
        nextPorts = ['step1', 'step2', 'step3'];
        message = 'Sequence dispatch (step1 -> step2 -> step3)';
        break;
      case 'flow.delay': {
        const ms = Math.max(0, Math.min(5000, Number(cfg.ms ?? 200)));
        await new Promise((r) => setTimeout(r, ms));
        message = `Delayed ${ms}ms`;
        break;
      }
      case 'flow.break':
        nextPorts = [];
        return { inputs, outputs, nextPorts, message: 'Loop Break', breakLoop: true };
      case 'flow.return':
        outputs.value = await resolveAny('value', undefined);
        nextPorts = [];
        return { inputs, outputs, nextPorts, message: 'Flow Return', returnFlow: true };
      default:
        break;
    }

    this.nodeOutputs.set(node.id, outputs);
    return { inputs, outputs, nextPorts, message };
  }

  private async executeTopFrame(): Promise<'ok' | 'error' | 'stopped'> {
    if (this.stopRequested) return 'stopped';
    const frame = this.stack.pop();
    if (!frame) return 'ok';

    const node = this.nodeMap.get(frame.nodeId);
    if (!node) return 'ok';

    this.stepCounter += 1;
    if (this.stepCounter > this.maxSteps) {
      this.error = {
        nodeId: node.id,
        nodeTitle: node.title,
        kind: node.kind,
        cause: `Maximum step limit (${this.maxSteps}) exceeded — possible infinite loop or cyclic flow.`,
        relatedData: { stepCounter: this.stepCounter },
        suggestedFix: this.suggestFixForError(node, 'Maximum step limit'),
      };
      return 'error';
    }

    this.activeNodeId = node.id;
    this.activeEdgeId = frame.viaEdgeId;
    const t0 = performance.now ? performance.now() : Date.now();

    try {
      // Handle ForEach and While loop frames specially
      if (node.kind === 'flow.forEach') {
        const ctx = frame.loopCtx || {
          kind: 'forEach' as const,
          nodeId: node.id,
          items: Array.isArray(await this.resolveInputPort(node.id, 'array', 0))
            ? ((await this.resolveInputPort(node.id, 'array', 0)) as unknown[])
            : [],
          index: 0,
          maxIterations: Math.max(1, Math.min(500, Number(node.config?.maxIterations ?? 100))),
        };
        const items = ctx.items || [];
        if (ctx.index < items.length && ctx.index < ctx.maxIterations) {
          this.nodeOutputs.set(node.id, { item: items[ctx.index], index: ctx.index });
          // Re-push next iteration frame BEFORE pushing body
          this.stack.push({
            nodeId: node.id,
            viaEdgeId: null,
            loopCtx: { ...ctx, index: ctx.index + 1 },
          });
          this.pushNextEdges(node.id, ['body']);
        } else {
          this.pushNextEdges(node.id, ['done']);
        }
        const dur = (performance.now ? performance.now() : Date.now()) - t0;
        this.history.push({
          stepIndex: this.stepCounter,
          nodeId: node.id,
          nodeTitle: node.title,
          kind: node.kind,
          status: 'ok',
          durationMs: Math.round(dur * 100) / 100,
          inputs: { index: ctx.index, total: items.length },
          outputs: this.nodeOutputs.get(node.id) || {},
          message: ctx.index < items.length ? `ForEach item #${ctx.index}` : 'ForEach completed',
          timestamp: Date.now(),
        });
        return 'ok';
      }

      if (node.kind === 'flow.while') {
        const ctx = frame.loopCtx || {
          kind: 'while' as const,
          nodeId: node.id,
          index: 0,
          maxIterations: Math.max(1, Math.min(200, Number(node.config?.maxIterations ?? 50))),
        };
        if (ctx.index >= ctx.maxIterations) {
          throw new Error(`Loop iteration limit (${ctx.maxIterations}) exceeded in While Loop.`);
        }
        // Clear cached upstream pure outputs so while condition re-evaluates fresh each turn
        this.nodeOutputs.clear();
        const cond = Boolean(await this.resolveInputPort(node.id, 'condition', 0));
        if (cond) {
          this.stack.push({
            nodeId: node.id,
            viaEdgeId: null,
            loopCtx: { ...ctx, index: ctx.index + 1 },
          });
          this.pushNextEdges(node.id, ['body']);
        } else {
          this.pushNextEdges(node.id, ['done']);
        }
        const dur = (performance.now ? performance.now() : Date.now()) - t0;
        this.history.push({
          stepIndex: this.stepCounter,
          nodeId: node.id,
          nodeTitle: node.title,
          kind: node.kind,
          status: 'ok',
          durationMs: Math.round(dur * 100) / 100,
          inputs: { condition: cond, iteration: ctx.index },
          outputs: {},
          message: cond ? `While iteration #${ctx.index}` : 'While condition false -> Done',
          timestamp: Date.now(),
        });
        return 'ok';
      }

      const res = await this.evaluatePureOrActionNode(node, 0);
      const dur = (performance.now ? performance.now() : Date.now()) - t0;
      this.history.push({
        stepIndex: this.stepCounter,
        nodeId: node.id,
        nodeTitle: node.title,
        kind: node.kind,
        status: 'ok',
        durationMs: Math.round(dur * 100) / 100,
        inputs: res.inputs,
        outputs: res.outputs,
        message: res.message,
        timestamp: Date.now(),
      });

      if (res.returnFlow) {
        this.stack = [];
        return 'ok';
      }
      if (res.breakLoop) {
        // Pop until we exit nearest loopCtx frame, then dispatch its 'done' edge
        while (this.stack.length > 0) {
          const top = this.stack.pop()!;
          if (top.loopCtx) {
            this.pushNextEdges(top.nodeId, ['done']);
            break;
          }
        }
        return 'ok';
      }

      this.pushNextEdges(node.id, res.nextPorts);
      return 'ok';
    } catch (err) {
      const dur = (performance.now ? performance.now() : Date.now()) - t0;
      const cause = err instanceof Error ? err.message : String(err);
      this.error = {
        nodeId: node.id,
        nodeTitle: node.title,
        kind: node.kind,
        cause,
        relatedData: { config: node.config, state: this.state },
        suggestedFix: this.suggestFixForError(node, cause),
      };
      this.history.push({
        stepIndex: this.stepCounter,
        nodeId: node.id,
        nodeTitle: node.title,
        kind: node.kind,
        status: 'error',
        durationMs: Math.round(dur * 100) / 100,
        inputs: {},
        outputs: {},
        message: cause,
        timestamp: Date.now(),
      });
      return 'error';
    }
  }
}

export function compareValues(a: unknown, b: unknown, op: string): boolean {
  const sa = a === null || a === undefined ? '' : String(a);
  const sb = b === null || b === undefined ? '' : String(b);
  const na = Number(a);
  const nb = Number(b);
  switch (op) {
    case '==':
    case 'equals':
      return sa === sb;
    case '!=':
    case 'not-equals':
      return sa !== sb;
    case '>':
    case 'gt':
      return na > nb;
    case '>=':
    case 'gte':
      return na >= nb;
    case '<':
    case 'lt':
      return na < nb;
    case '<=':
    case 'lte':
      return na <= nb;
    case 'contains':
      return sa.toLowerCase().includes(sb.toLowerCase());
    default:
      return Boolean(a);
  }
}
