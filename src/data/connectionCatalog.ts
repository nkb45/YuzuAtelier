import {
  BuiltInPortDataType,
  ConnectionTemplate,
  LogicNodeKind,
  PortDataType,
  PortDefinition,
  TransformNodeKind,
  UiLanguage,
  UtilityNodeKind,
  WidgetTypeId,
} from '../types';
import { localizeWidgetTitle } from './catalog';

export interface PortTypeVisualMeta {
  type: BuiltInPortDataType;
  label: string;
  shortTag: string;
  color: string;
  description: string;
}

export const PORT_TYPE_META: Record<BuiltInPortDataType, PortTypeVisualMeta> = {
  any: {
    type: 'any',
    label: 'Any',
    shortTag: 'ANY',
    color: '#6B7280',
    description: 'Universal wildcard type compatible with all port types.',
  },
  string: {
    type: 'string',
    label: 'String',
    shortTag: 'STR',
    color: '#0369A1',
    description: 'UTF-8 text string payload.',
  },
  number: {
    type: 'number',
    label: 'Number',
    shortTag: 'NUM',
    color: '#7C3AED',
    description: 'Numeric scalar value.',
  },
  boolean: {
    type: 'boolean',
    label: 'Boolean',
    shortTag: 'BOOL',
    color: '#0D9488',
    description: 'True / false condition flag.',
  },
  object: {
    type: 'object',
    label: 'Object',
    shortTag: 'OBJ',
    color: '#B45309',
    description: 'Structured JSON key-value record.',
  },
  array: {
    type: 'array',
    label: 'Array',
    shortTag: 'ARR',
    color: '#C2410C',
    description: 'Ordered list of items (e.g. test results or symbols).',
  },
  code: {
    type: 'code',
    label: 'Code',
    shortTag: 'CODE',
    color: '#D97706',
    description: 'C++ or source code buffer.',
  },
  file: {
    type: 'file',
    label: 'File',
    shortTag: 'FILE',
    color: '#2563EB',
    description: 'Project file descriptor ({ id, name, content }).',
  },
  'execution-result': {
    type: 'execution-result',
    label: 'Execution Result',
    shortTag: 'EXEC',
    color: '#15803D',
    description: 'Compiler / runtime execution output record.',
  },
  event: {
    type: 'event',
    label: 'Event',
    shortTag: 'EVT',
    color: '#DC2626',
    description: 'Discrete IDE lifecycle or user action trigger.',
  },
};

export function getPortTypeMeta(dataType: PortDataType): {
  label: string;
  shortTag: string;
  color: string;
  description: string;
} {
  if (dataType.startsWith('custom:')) {
    const customName = dataType.slice('custom:'.length) || 'Custom';
    return {
      label: customName,
      shortTag: customName.slice(0, 4).toUpperCase(),
      color: '#9333EA',
      description: `User-defined custom data type "${customName}".`,
    };
  }
  const meta = PORT_TYPE_META[dataType as BuiltInPortDataType];
  return meta || PORT_TYPE_META.any;
}

function makePort(
  portId: string,
  name: string,
  direction: 'input' | 'output',
  dataType: PortDataType,
  description: string,
  opts?: { required?: boolean; multipleConnections?: boolean; enabled?: boolean }
): PortDefinition {
  return {
    portId,
    name,
    description,
    direction,
    dataType,
    required: opts?.required ?? false,
    multipleConnections: opts?.multipleConnections ?? true,
    enabled: opts?.enabled ?? true,
  };
}

export function getDefaultPortsForWidgetType(type: WidgetTypeId): PortDefinition[] {
  switch (type) {
    case 'code-editor':
      return [
        makePort('open-file', 'Open File', 'input', 'file', 'Open the received project file in this Code Editor.', {
          multipleConnections: true,
        }),
        makePort('set-code', 'Set Code', 'input', 'code', 'Update or insert C++ source code in the active tab.'),
        makePort('trigger-format', 'Format Trigger', 'input', 'event', 'Format active C++ file when triggered.'),
        makePort('code', 'Code Output', 'output', 'code', 'Current source code content of the active editor file.'),
        makePort('selection', 'Selected Text', 'output', 'string', 'Currently selected code text.'),
        makePort('on-content-changed', 'Content Changed', 'output', 'event', 'Fires on editor.contentChanged.'),
        makePort('on-selection-changed', 'Selection Changed', 'output', 'event', 'Fires on editor.selectionChanged.'),
        makePort('on-file-saved', 'File Saved', 'output', 'event', 'Fires on file.saved.'),
      ];

    case 'file-explorer':
      return [
        makePort('select-file', 'Select File', 'input', 'file', 'Select and focus a file in File Explorer.'),
        makePort('selected-file', 'Selected File', 'output', 'file', 'Currently selected project file descriptor.'),
        makePort('on-file-changed', 'File Changed', 'output', 'event', 'Fires on file.changed when file changes or selection switches.'),
      ];

    case 'compiler-settings':
      return [
        makePort('code', 'Code Input', 'input', 'code', 'Source code input for compilation or execution.'),
        makePort('stdin', 'Stdin Override', 'input', 'string', 'Standard input text passed when running.'),
        makePort('compile-trigger', 'Compile Trigger', 'input', 'event', 'Run compile-only check via OnlineCompiler.io backend.'),
        makePort('run-trigger', 'Run Trigger', 'input', 'event', 'Compile and execute active code via OnlineCompiler.io backend.'),
        makePort('execution-result', 'Execution Result', 'output', 'execution-result', 'Full compiler/runtime execution record.'),
        makePort('stdout', 'Stdout', 'output', 'string', 'Program standard output string.'),
        makePort('stderr', 'Stderr / Compile Error', 'output', 'string', 'Compiler diagnostics or runtime stderr text.'),
        makePort('on-execution-started', 'Execution Started', 'output', 'event', 'Fires on execution.started.'),
        makePort('on-execution-completed', 'Execution Completed', 'output', 'event', 'Fires on execution.completed.'),
        makePort('on-execution-failed', 'Execution Failed', 'output', 'event', 'Fires on execution.failed.'),
      ];

    case 'stdin-input':
      return [
        makePort('set-stdin', 'Set Stdin', 'input', 'string', 'Replace project standard input buffer.'),
        makePort('stdin', 'Stdin Text', 'output', 'string', 'Current standard input string.'),
      ];

    case 'stdout-output':
      return [
        makePort('stdout', 'Stdout Input', 'input', 'string', 'Display text in Stdout Output.'),
        makePort('execution-result', 'Execution Result', 'input', 'execution-result', 'Update display from execution record.'),
        makePort('stdout', 'Stdout Text', 'output', 'string', 'Latest captured standard output.'),
      ];

    case 'terminal':
      return [
        makePort('run-trigger', 'Run Trigger', 'input', 'event', 'Run active C++ file from Terminal workflow.'),
        makePort('log', 'Log Entry', 'input', 'any', 'Append any value or event message into terminal buffer.'),
        makePort('command', 'Command', 'input', 'string', 'Execute a yuzu CLI command string.'),
        makePort('execution-result', 'Execution Result', 'output', 'execution-result', 'Execution record from terminal run.'),
        makePort('stdout', 'Stdout', 'output', 'string', 'Latest terminal execution stdout.'),
        makePort('on-execution-completed', 'Execution Completed', 'output', 'event', 'Fires after terminal execution completes.'),
      ];

    case 'test-case-manager':
      return [
        makePort('run-tests-trigger', 'Run All Tests', 'input', 'event', 'Execute all project test cases automatically.'),
        makePort('execution-result', 'Execution Input', 'input', 'execution-result', 'Trigger test run when prior build/run succeeds.'),
        makePort('test-results', 'Test Results', 'output', 'array', 'Array of per-test-case execution results.'),
        makePort('verdict-summary', 'Verdict Summary', 'output', 'object', 'Summary object ({ overallVerdict, passed, total, maxTimeMs }).'),
        makePort('on-test-completed', 'Test Completed', 'output', 'event', 'Fires on test.completed.'),
        makePort('on-test-failed', 'Test Failed', 'output', 'event', 'Fires on test.failed.'),
      ];

    case 'test-results':
      return [
        makePort('test-results', 'Test Results Input', 'input', 'array', 'Receive test case results array.'),
        makePort('test-results', 'Test Results', 'output', 'array', 'Current project test results array.'),
        makePort('overall-verdict', 'Overall Verdict', 'output', 'string', 'Aggregated verdict string (AC, WA, TLE, RE, CE).'),
        makePort('failed-count', 'Failed Count', 'output', 'number', 'Number of non-AC test cases.'),
      ];

    case 'verdict':
      return [
        makePort('test-results', 'Test Results Input', 'input', 'array', 'Update verdict widget from test results array.'),
        makePort('verdict-data', 'Verdict Input', 'input', 'any', 'Receive verdict status string or summary object.'),
        makePort('overall-verdict', 'Overall Verdict', 'output', 'string', 'Aggregated verdict string (AC / WA / TLE / RE / CE).'),
        makePort('is-ac', 'Is Accepted', 'output', 'boolean', 'True when all test cases are AC.'),
      ];

    case 'output-diff':
      return [
        makePort('test-results', 'Test Results Input', 'input', 'array', 'Inspect diff for failed test cases.'),
        makePort('execution-result', 'Execution Result', 'input', 'execution-result', 'Inspect output from execution record.'),
        makePort('diff-summary', 'Diff Summary', 'output', 'string', 'Formatted mismatch summary text.'),
      ];

    case 'debug-information':
      return [
        makePort('execution-result', 'Execution Result', 'input', 'execution-result', 'Inspect diagnostics and compiler errors.'),
        makePort('error-text', 'Error Text', 'input', 'string', 'Display incoming error text.'),
        makePort('error-text', 'Diagnostics Output', 'output', 'string', 'Combined compile output and stderr diagnostics.'),
        makePort('has-error', 'Has Error', 'output', 'boolean', 'True when compilation or runtime error occurred.'),
        makePort('on-execution-failed', 'Execution Failed', 'output', 'event', 'Fires when compilation or runtime fails.'),
      ];

    case 'runtime-memory':
      return [
        makePort('execution-result', 'Execution Result', 'input', 'execution-result', 'Update runtime and memory telemetry.'),
        makePort('time-ms', 'Execution Time (ms)', 'output', 'number', 'Execution duration in milliseconds.'),
        makePort('memory-kb', 'Memory (KB)', 'output', 'number', 'Peak memory footprint in KB.'),
      ];

    case 'execution-history':
      return [
        makePort('execution-result', 'Record Execution', 'input', 'execution-result', 'Execution record input.'),
        makePort('latest-execution', 'Latest Execution', 'output', 'execution-result', 'Most recent execution record.'),
        makePort('history', 'History Array', 'output', 'array', 'Array of historical execution records.'),
      ];

    case 'ai-assistant':
      return [
        makePort('prompt', 'Prompt Input', 'input', 'string', 'Send a question or analysis prompt to AI Assistant.'),
        makePort('code', 'Code Context', 'input', 'code', 'Provide C++ source code context to AI Assistant.'),
        makePort('execution-result', 'Error / Execution Input', 'input', 'execution-result', 'Analyze compiler/runtime error automatically with Gemini AI.'),
        makePort('trigger-debug', 'Trigger Debug Analysis', 'input', 'event', 'Trigger AI debugging analysis on active code and latest error.'),
        makePort('ai-response', 'AI Response', 'output', 'string', 'Latest response text produced by AI Assistant.'),
        makePort('proposed-code', 'Proposed Code', 'output', 'code', 'Latest C++ code block proposed by AI.'),
      ];

    case 'code-outline':
      return [
        makePort('code', 'Code Input', 'input', 'code', 'Parse C++ symbols from incoming code.'),
        makePort('file', 'File Input', 'input', 'file', 'Update outline from incoming file.'),
        makePort('symbols', 'Symbols Array', 'output', 'array', 'Detected functions, structs, and namespaces.'),
        makePort('symbol-count', 'Symbol Count', 'output', 'number', 'Number of symbols in current file.'),
      ];

    case 'char-line-counter':
      return [
        makePort('text', 'Text Input', 'input', 'string', 'Compute character and line metrics for incoming text.'),
        makePort('code', 'Code Input', 'input', 'code', 'Compute metrics for incoming source code.'),
        makePort('char-count', 'Character Count', 'output', 'number', 'Total characters in inspected text.'),
        makePort('line-count', 'Line Count', 'output', 'number', 'Total lines in inspected text.'),
        makePort('metrics', 'Metrics Object', 'output', 'object', 'Full { chars, words, lines, bytes } summary object.'),
      ];

    case 'diff-viewer':
      return [
        makePort('left-file', 'File Input', 'input', 'file', 'Select primary file for diff comparison.'),
        makePort('right-text', 'Compare Text', 'input', 'string', 'Set right-hand text buffer to compare.'),
        makePort('code', 'Compare Code', 'input', 'code', 'Set right-hand code buffer to compare.'),
        makePort('diff-stats', 'Diff Stats', 'output', 'object', 'Comparison diff statistics.'),
      ];

    case 'notepad':
    case 'markdown-editor':
    case 'study-notes':
      return [
        makePort('text', 'Append / Set Text', 'input', 'string', 'Write or append incoming text into this note widget.'),
        makePort('any-log', 'Log Any Payload', 'input', 'any', 'Format any incoming value into this note widget.'),
        makePort('text', 'Note Content', 'output', 'string', 'Current text inside this widget.'),
      ];

    case 'markdown-preview':
      return [
        makePort('text', 'Markdown Input', 'input', 'string', 'Render incoming Markdown text in live preview.'),
        makePort('text', 'Markdown Text', 'output', 'string', 'Current shared Markdown document text.'),
      ];

    case 'todo-list':
      return [
        makePort('add-todo', 'Add TODO Text', 'input', 'string', 'Create a new TODO item from incoming text.'),
        makePort('todos', 'TODO Items', 'output', 'array', 'List of current project TODO items.'),
      ];

    case 'code-snippets':
    case 'algorithm-templates':
      return [
        makePort('insert-trigger', 'Filter / Query', 'input', 'string', 'Filter snippets or templates.'),
        makePort('code', 'Selected Snippet Code', 'output', 'code', 'C++ code of selected snippet or template.'),
      ];

    case 'random-test':
      return [
        makePort('generate-trigger', 'Generate Trigger', 'input', 'event', 'Generate a fresh random test input.'),
        makePort('generated-input', 'Generated Input', 'output', 'string', 'Generated random stdin text.'),
      ];

    case 'stress-test':
      return [
        makePort('run-trigger', 'Run Stress Test', 'input', 'event', 'Start stress test comparison.'),
        makePort('counterexample', 'Counterexample Input', 'output', 'string', 'Failing counterexample input if found.'),
        makePort('status', 'Status', 'output', 'string', 'Latest stress test status message.'),
      ];

    case 'calculator':
      return [
        makePort('expression', 'Expression', 'input', 'string', 'Evaluate math expression string.'),
        makePort('result', 'Result Number', 'output', 'number', 'Evaluated numeric result.'),
        makePort('result-text', 'Result Text', 'output', 'string', 'Formatted calculation result.'),
      ];

    case 'problem-manager':
      return [
        makePort('select-problem', 'Problem ID', 'input', 'string', 'Switch active problem.'),
        makePort('active-problem', 'Active Problem', 'output', 'object', 'Active competitive problem definition.'),
        makePort('code-file', 'Problem Code File', 'output', 'file', 'Linked source file of active problem.'),
      ];

    case 'git-client':
      return [
        makePort('refresh-trigger', 'Refresh Status', 'input', 'event', 'Refresh Git repository status.'),
        makePort('changed-files', 'Changed Files', 'output', 'array', 'Modified files tracked in workspace.'),
      ];

    case 'global-search':
      return [
        makePort('query', 'Search Query', 'input', 'string', 'Run global project search with incoming query.'),
        makePort('matches', 'Search Matches', 'output', 'array', 'Matching file & line results.'),
      ];

    default:
      return [
        makePort('input', 'Data Input', 'input', 'any', 'Accepts any incoming payload.'),
        makePort('trigger', 'Event Trigger', 'input', 'event', 'Accepts any lifecycle event.'),
        makePort('output', 'Data Output', 'output', 'any', 'Emits widget payload.'),
      ];
  }
}

export interface TransformCatalogEntry {
  kind: TransformNodeKind;
  name: string;
  description: string;
  defaultConfig: Record<string, unknown>;
}

export const TRANSFORM_NODE_CATALOG: TransformCatalogEntry[] = [
  {
    kind: 'string-to-number',
    name: 'String to Number',
    description: 'Parse a string (or trimmed numeric substring) into a finite number.',
    defaultConfig: { fallback: 0, trim: true },
  },
  {
    kind: 'number-to-string',
    name: 'Number to String',
    description: 'Format a numeric value as a string with optional prefix/suffix/precision.',
    defaultConfig: { precision: -1, prefix: '', suffix: '' },
  },
  {
    kind: 'object-to-json',
    name: 'Object to JSON',
    description: 'Serialize an object, array, or execution result into formatted JSON text.',
    defaultConfig: { pretty: true },
  },
  {
    kind: 'json-to-object',
    name: 'JSON to Object',
    description: 'Safely parse a JSON string into an object.',
    defaultConfig: { fallbackObject: {} },
  },
  {
    kind: 'array-filter',
    name: 'Array Filter',
    description: 'Filter array items by field comparison (e.g., verdict != AC).',
    defaultConfig: { field: 'verdict', operator: '!=', value: 'AC' },
  },
  {
    kind: 'array-map',
    name: 'Array Map',
    description: 'Extract a field or format each item in an array.',
    defaultConfig: { field: 'testCaseName', template: '{{item}}' },
  },
  {
    kind: 'boolean-condition',
    name: 'Boolean Condition',
    description: 'Evaluate truthiness, non-empty, contains, or regex check to boolean.',
    defaultConfig: { mode: 'truthy', pattern: '' },
  },
  {
    kind: 'custom-transformer',
    name: 'Custom Transformer',
    description: 'Safe declarative transform pipeline (get:path, template:{{input}}, trim, upper, lower, length, math:expr).',
    defaultConfig: { expression: 'template:{{input}}' },
  },
];

export function getDefaultPortsForTransform(kind: TransformNodeKind): PortDefinition[] {
  switch (kind) {
    case 'string-to-number':
      return [
        makePort('in', 'String Input', 'input', 'string', 'String to parse as number.', { required: true }),
        makePort('out', 'Number Output', 'output', 'number', 'Parsed finite number.'),
        makePort('valid', 'Is Valid Number', 'output', 'boolean', 'True if parsing succeeded.'),
      ];
    case 'number-to-string':
      return [
        makePort('in', 'Number Input', 'input', 'number', 'Number to convert into string.', { required: true }),
        makePort('out', 'String Output', 'output', 'string', 'Formatted string.'),
      ];
    case 'object-to-json':
      return [
        makePort('in', 'Object / Data', 'input', 'any', 'Object, array, or record to serialize as JSON.', { required: true }),
        makePort('out', 'JSON String', 'output', 'string', 'Serialized JSON text.'),
      ];
    case 'json-to-object':
      return [
        makePort('in', 'JSON String', 'input', 'string', 'JSON string to parse.', { required: true }),
        makePort('out', 'Object Output', 'output', 'object', 'Parsed JSON object.'),
        makePort('valid', 'Valid JSON', 'output', 'boolean', 'True when JSON parsed without errors.'),
      ];
    case 'array-filter':
      return [
        makePort('in', 'Array Input', 'input', 'array', 'Array of records or primitives to filter.', { required: true }),
        makePort('out', 'Filtered Array', 'output', 'array', 'Items matching filter criteria.'),
        makePort('count', 'Match Count', 'output', 'number', 'Number of matching items.'),
      ];
    case 'array-map':
      return [
        makePort('in', 'Array Input', 'input', 'array', 'Array to transform element-by-element.', { required: true }),
        makePort('out', 'Mapped Array', 'output', 'array', 'Transformed array items.'),
        makePort('joined', 'Joined Text', 'output', 'string', 'Newline-joined string representation.'),
      ];
    case 'boolean-condition':
      return [
        makePort('in', 'Value Input', 'input', 'any', 'Incoming value to evaluate.', { required: true }),
        makePort('out', 'Boolean Result', 'output', 'boolean', 'Evaluated true/false boolean.'),
      ];
    case 'custom-transformer':
      return [
        makePort('in', 'Input', 'input', 'any', 'Input value available as {{input}} or field paths.', { required: true }),
        makePort('out', 'Transformed Output', 'output', 'any', 'Result produced by safe custom transformer.'),
      ];
  }
}

export interface LogicCatalogEntry {
  kind: LogicNodeKind;
  name: string;
  description: string;
  defaultConfig: Record<string, unknown>;
}

export const LOGIC_NODE_CATALOG: LogicCatalogEntry[] = [
  {
    kind: 'if',
    name: 'IF',
    description: 'Branch payload to True Branch or False Branch depending on condition.',
    defaultConfig: { conditionSource: 'input' },
  },
  {
    kind: 'else',
    name: 'ELSE',
    description: 'Forwards payload when condition is false (fallback branch).',
    defaultConfig: {},
  },
  {
    kind: 'switch',
    name: 'Switch',
    description: 'Route incoming payload to Case A, Case B, or Default based on field/value match.',
    defaultConfig: { field: '', caseA: 'AC', caseB: 'WA' },
  },
  {
    kind: 'and',
    name: 'AND',
    description: 'Outputs true only when both Input A and Input B evaluate to true.',
    defaultConfig: {},
  },
  {
    kind: 'or',
    name: 'OR',
    description: 'Outputs true when either Input A or Input B evaluates to true.',
    defaultConfig: {},
  },
  {
    kind: 'not',
    name: 'NOT',
    description: 'Inverts an incoming boolean condition.',
    defaultConfig: {},
  },
  {
    kind: 'compare',
    name: 'Compare',
    description: 'Compare incoming value (or object field) against target value (==, !=, >, <, contains, regex).',
    defaultConfig: { field: '', operator: '==', targetValue: 'AC' },
  },
  {
    kind: 'filter',
    name: 'Filter',
    description: 'Allow payload through only when predicate evaluates to true.',
    defaultConfig: { field: '', operator: '!=', targetValue: '' },
  },
];

export function getDefaultPortsForLogic(kind: LogicNodeKind): PortDefinition[] {
  switch (kind) {
    case 'if':
      return [
        makePort('condition', 'Condition', 'input', 'boolean', 'Boolean test deciding which branch fires.'),
        makePort('payload', 'Payload', 'input', 'any', 'Optional data forwarded onto the chosen branch.'),
        makePort('true', 'True Branch', 'output', 'any', 'Emits payload (or true) when condition is true.'),
        makePort('false', 'False Branch', 'output', 'any', 'Emits payload (or false) when condition is false.'),
        makePort('event-true', 'On True (Event)', 'output', 'event', 'Discrete event emitted on true branch.'),
        makePort('event-false', 'On False (Event)', 'output', 'event', 'Discrete event emitted on false branch.'),
      ];
    case 'else':
      return [
        makePort('condition', 'Condition', 'input', 'boolean', 'Emits only when false.'),
        makePort('payload', 'Payload', 'input', 'any', 'Fallback data to forward when condition is false.'),
        makePort('out', 'Else Output', 'output', 'any', 'Forwarded payload when condition is false.'),
      ];
    case 'switch':
      return [
        makePort('in', 'Value / Object', 'input', 'any', 'Value or object to route by case.', { required: true }),
        makePort('case-a', 'Case A Match', 'output', 'any', 'Emits when value matches Case A.'),
        makePort('case-b', 'Case B Match', 'output', 'any', 'Emits when value matches Case B.'),
        makePort('default', 'Default', 'output', 'any', 'Emits when neither Case A nor Case B matches.'),
      ];
    case 'and':
    case 'or':
      return [
        makePort('a', 'Input A', 'input', 'boolean', 'First boolean input.', { required: true }),
        makePort('b', 'Input B', 'input', 'boolean', 'Second boolean input.', { required: true }),
        makePort('result', 'Boolean Result', 'output', 'boolean', `Logical ${kind.toUpperCase()} result.`),
      ];
    case 'not':
      return [
        makePort('in', 'Boolean Input', 'input', 'boolean', 'Boolean input to negate.', { required: true }),
        makePort('out', 'Negated Output', 'output', 'boolean', 'Negated boolean value.'),
      ];
    case 'compare':
      return [
        makePort('a', 'Value A', 'input', 'any', 'Incoming value or object to compare.', { required: true }),
        makePort('b', 'Value B (Optional)', 'input', 'any', 'Optional dynamic comparison value overriding configured target.'),
        makePort('result', 'Match (Boolean)', 'output', 'boolean', 'True if comparison passes.'),
        makePort('payload', 'Pass-Through Value', 'output', 'any', 'Original Value A forwarded along with comparison.'),
      ];
    case 'filter':
      return [
        makePort('in', 'Payload Input', 'input', 'any', 'Incoming payload to conditionally forward.', { required: true }),
        makePort('out', 'Passed Payload', 'output', 'any', 'Forwarded only if predicate passes.'),
        makePort('passed', 'Passed (Boolean)', 'output', 'boolean', 'True if predicate matched.'),
      ];
  }
}

export interface UtilityCatalogEntry {
  kind: UtilityNodeKind;
  name: string;
  description: string;
  defaultConfig: Record<string, unknown>;
}

export const UTILITY_NODE_CATALOG: UtilityCatalogEntry[] = [
  {
    kind: 'notification',
    name: 'Notification',
    description: 'Display an IDE toast notification (Success, Info, or Error) when triggered.',
    defaultConfig: { tone: 'ok', messageTemplate: 'Workflow succeeded: {{input}}' },
  },
  {
    kind: 'error-viewer',
    name: 'Error Viewer',
    description: 'Capture and surface workflow errors, WA mismatches, or compiler diagnostics.',
    defaultConfig: { title: 'Workflow Error Alert' },
  },
];

export function getDefaultPortsForUtility(kind: UtilityNodeKind): PortDefinition[] {
  switch (kind) {
    case 'notification':
      return [
        makePort('trigger', 'Trigger / Message', 'input', 'any', 'Show notification when triggered with data or event.'),
        makePort('done', 'Notified', 'output', 'event', 'Fires after notification is displayed.'),
      ];
    case 'error-viewer':
      return [
        makePort('error', 'Error Payload', 'input', 'any', 'Record error details in connection error viewer & alert.'),
        makePort('message', 'Error Message', 'output', 'string', 'Formatted error text.'),
      ];
  }
}

/* ------------------------------------------------------------------ */
/* 5 Built-in Connection Templates                                    */
/* ------------------------------------------------------------------ */

export const INITIAL_CONNECTION_TEMPLATES: ConnectionTemplate[] = [
  {
    id: 'tpl-auto-compile',
    name: 'Auto Compile Workflow',
    description: 'Automatically compile C++ code via Compiler Settings when Code Editor content changes, routing output to Stdout & Debug Information.',
    category: 'Build & Execution',
    isBuiltin: true,
    requiredWidgetTypes: ['code-editor', 'compiler-settings', 'stdout-output', 'debug-information'],
    nodes: [
      { key: 'editor', kind: 'widget', widgetType: 'code-editor', title: 'Code Editor', x: 60, y: 80 },
      { key: 'compiler', kind: 'widget', widgetType: 'compiler-settings', title: 'Compiler Settings', x: 400, y: 80 },
      { key: 'stdout', kind: 'widget', widgetType: 'stdout-output', title: 'Stdout Output', x: 740, y: 40 },
      { key: 'debug', kind: 'widget', widgetType: 'debug-information', title: 'Debug Information', x: 740, y: 240 },
    ],
    connections: [
      { sourceKey: 'editor', sourcePortId: 'code', targetKey: 'compiler', targetPortId: 'code', label: 'Code -> Compiler' },
      { sourceKey: 'editor', sourcePortId: 'on-content-changed', targetKey: 'compiler', targetPortId: 'compile-trigger', label: 'Auto Compile' },
      { sourceKey: 'compiler', sourcePortId: 'execution-result', targetKey: 'stdout', targetPortId: 'execution-result', label: 'Result -> Stdout' },
      { sourceKey: 'compiler', sourcePortId: 'execution-result', targetKey: 'debug', targetPortId: 'execution-result', label: 'Result -> Diagnostics' },
    ],
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: 'tpl-auto-test',
    name: 'Auto Test Workflow',
    description: 'Run test cases automatically after execution, compare Verdict against AC, and branch to Success Notification or Error Viewer.',
    category: 'Competitive Programming',
    isBuiltin: true,
    requiredWidgetTypes: ['compiler-settings', 'test-case-manager', 'verdict'],
    nodes: [
      { key: 'compiler', kind: 'widget', widgetType: 'compiler-settings', title: 'Compiler Settings', x: 40, y: 120 },
      { key: 'tests', kind: 'widget', widgetType: 'test-case-manager', title: 'Test Case Manager', x: 350, y: 120 },
      { key: 'verdict', kind: 'widget', widgetType: 'verdict', title: 'Verdict', x: 660, y: 60 },
      {
        key: 'cmp',
        kind: 'logic',
        subKind: 'compare',
        title: 'Compare == AC',
        x: 660,
        y: 230,
        config: { field: '', operator: '==', targetValue: 'AC' },
      },
      { key: 'ifAc', kind: 'logic', subKind: 'if', title: 'IF (AC)', x: 940, y: 180 },
      {
        key: 'okToast',
        kind: 'utility',
        subKind: 'notification',
        title: 'Success Notification',
        x: 1220,
        y: 80,
        config: { tone: 'ok', messageTemplate: 'All test cases passed (AC)!' },
      },
      {
        key: 'errView',
        kind: 'utility',
        subKind: 'error-viewer',
        title: 'Error Viewer',
        x: 1220,
        y: 280,
        config: { title: 'Test Case Mismatch (WA/RE/TLE)' },
      },
    ],
    connections: [
      { sourceKey: 'compiler', sourcePortId: 'execution-result', targetKey: 'tests', targetPortId: 'execution-result', label: 'Run Tests' },
      { sourceKey: 'tests', sourcePortId: 'test-results', targetKey: 'verdict', targetPortId: 'test-results', label: 'Results -> Verdict' },
      { sourceKey: 'verdict', sourcePortId: 'overall-verdict', targetKey: 'cmp', targetPortId: 'a', label: 'Verdict -> Compare' },
      { sourceKey: 'cmp', sourcePortId: 'result', targetKey: 'ifAc', targetPortId: 'condition', label: 'AC Check' },
      { sourceKey: 'tests', sourcePortId: 'verdict-summary', targetKey: 'ifAc', targetPortId: 'payload', label: 'Summary Payload' },
      { sourceKey: 'ifAc', sourcePortId: 'true', targetKey: 'okToast', targetPortId: 'trigger', label: 'If AC -> Notify' },
      { sourceKey: 'ifAc', sourcePortId: 'false', targetKey: 'errView', targetPortId: 'error', label: 'If Not AC -> Error' },
    ],
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: 'tpl-code-monitor',
    name: 'Code Change Monitor',
    description: 'Stream Code Editor changes to Code Outline and Character & Line Counter, notifying when code crosses threshold.',
    category: 'Monitoring',
    isBuiltin: true,
    requiredWidgetTypes: ['code-editor', 'code-outline', 'char-line-counter'],
    nodes: [
      { key: 'editor', kind: 'widget', widgetType: 'code-editor', title: 'Code Editor', x: 60, y: 120 },
      { key: 'outline', kind: 'widget', widgetType: 'code-outline', title: 'Code Outline', x: 400, y: 40 },
      { key: 'counter', kind: 'widget', widgetType: 'char-line-counter', title: 'Character & Line Counter', x: 400, y: 230 },
      {
        key: 'cmpLines',
        kind: 'logic',
        subKind: 'compare',
        title: 'Lines > 100',
        x: 720,
        y: 230,
        config: { field: '', operator: '>', targetValue: '100' },
      },
      { key: 'ifLong', kind: 'logic', subKind: 'if', title: 'IF Long File', x: 980, y: 230 },
      {
        key: 'notify',
        kind: 'utility',
        subKind: 'notification',
        title: 'Size Alert',
        x: 1240,
        y: 230,
        config: { tone: 'info', messageTemplate: 'Source file exceeded 100 lines.' },
      },
    ],
    connections: [
      { sourceKey: 'editor', sourcePortId: 'code', targetKey: 'outline', targetPortId: 'code', label: 'Code -> Outline' },
      { sourceKey: 'editor', sourcePortId: 'code', targetKey: 'counter', targetPortId: 'code', label: 'Code -> Counter' },
      { sourceKey: 'counter', sourcePortId: 'line-count', targetKey: 'cmpLines', targetPortId: 'a', label: 'Line Count' },
      { sourceKey: 'cmpLines', sourcePortId: 'result', targetKey: 'ifLong', targetPortId: 'condition' },
      { sourceKey: 'ifLong', sourcePortId: 'true', targetKey: 'notify', targetPortId: 'trigger' },
    ],
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: 'tpl-ai-error-analysis',
    name: 'AI Error Analysis Workflow',
    description: 'When execution fails in Debug Information, trigger AI Assistant debugging analysis and record notes in Notepad.',
    category: 'AI & Debugging',
    isBuiltin: true,
    requiredWidgetTypes: ['debug-information', 'ai-assistant', 'notepad'],
    nodes: [
      { key: 'debug', kind: 'widget', widgetType: 'debug-information', title: 'Debug Information', x: 60, y: 120 },
      { key: 'ifErr', kind: 'logic', subKind: 'if', title: 'IF Error', x: 370, y: 120 },
      { key: 'ai', kind: 'widget', widgetType: 'ai-assistant', title: 'AI Assistant', x: 680, y: 120 },
      { key: 'notepad', kind: 'widget', widgetType: 'notepad', title: 'Notepad', x: 1000, y: 120 },
    ],
    connections: [
      { sourceKey: 'debug', sourcePortId: 'has-error', targetKey: 'ifErr', targetPortId: 'condition', label: 'Has Error?' },
      { sourceKey: 'debug', sourcePortId: 'error-text', targetKey: 'ifErr', targetPortId: 'payload', label: 'Error Text' },
      { sourceKey: 'ifErr', sourcePortId: 'event-true', targetKey: 'ai', targetPortId: 'trigger-debug', label: 'Trigger AI Debug' },
      { sourceKey: 'ai', sourcePortId: 'ai-response', targetKey: 'notepad', targetPortId: 'text', label: 'Save AI Advice' },
    ],
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: 'tpl-file-sync',
    name: 'File Synchronization Workflow',
    description: 'Synchronize File Explorer selection into Code Editor and Diff Viewer, with toast feedback.',
    category: 'File Management',
    isBuiltin: true,
    requiredWidgetTypes: ['file-explorer', 'code-editor', 'diff-viewer'],
    nodes: [
      { key: 'explorer', kind: 'widget', widgetType: 'file-explorer', title: 'File Explorer', x: 60, y: 120 },
      { key: 'editor', kind: 'widget', widgetType: 'code-editor', title: 'Code Editor', x: 400, y: 60 },
      { key: 'diff', kind: 'widget', widgetType: 'diff-viewer', title: 'Diff Viewer', x: 400, y: 240 },
      {
        key: 'notify',
        kind: 'utility',
        subKind: 'notification',
        title: 'Sync Toast',
        x: 740,
        y: 150,
        config: { tone: 'info', messageTemplate: 'Synced file selection across workspace.' },
      },
    ],
    connections: [
      { sourceKey: 'explorer', sourcePortId: 'selected-file', targetKey: 'editor', targetPortId: 'open-file', label: 'Open Selected File' },
      { sourceKey: 'explorer', sourcePortId: 'selected-file', targetKey: 'diff', targetPortId: 'left-file', label: 'Compare File' },
      { sourceKey: 'explorer', sourcePortId: 'on-file-changed', targetKey: 'notify', targetPortId: 'trigger', label: 'Notify Sync' },
    ],
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
];

const PORT_TYPE_JA: Record<BuiltInPortDataType, { label: string; description: string }> = {
  any: { label: '任意 (Any)', description: 'あらゆるポート型と接続可能なワイルドカード型。' },
  string: { label: '文字列 (String)', description: 'UTF-8 テキスト文字列データ。' },
  number: { label: '数値 (Number)', description: '数値スカラー値。' },
  boolean: { label: '真偽値 (Boolean)', description: 'true / false の条件フラグ。' },
  object: { label: 'オブジェクト (Object)', description: '構造化された JSON キー・値レコード。' },
  array: { label: '配列 (Array)', description: 'テスト結果やシンボルなどの配列データ。' },
  code: { label: 'コード (Code)', description: 'C++ などのソースコードテキスト。' },
  file: { label: 'ファイル (File)', description: 'プロジェクトファイル情報 ({ id, name, content })。' },
  'execution-result': { label: '実行結果 (Exec)', description: 'コンパイルおよび実行結果レコード。' },
  event: { label: 'イベント (Event)', description: 'IDE 操作やライフサイクルの単発トリガー。' },
};

export function getLocalizedPortTypeMeta(dataType: PortDataType, lang: UiLanguage) {
  const base = getPortTypeMeta(dataType);
  if (lang !== 'ja') return base;
  if (dataType.startsWith('custom:')) {
    const customName = dataType.slice('custom:'.length) || 'カスタム';
    return { ...base, description: `ユーザー定義のカスタムデータ型「${customName}」。` };
  }
  const ja = PORT_TYPE_JA[dataType as BuiltInPortDataType];
  return ja ? { ...base, label: ja.label, description: ja.description } : base;
}

const PORT_TEXT_JA: Record<string, { name: string; description?: string }> = {
  'Open File': { name: 'ファイルを開く', description: '受信したファイルをこのコードエディタで開きます。' },
  'Set Code': { name: 'コードを設定', description: 'アクティブタブの C++ コードを更新または設定します。' },
  'Format Trigger': { name: '整形トリガー', description: 'トリガー時に C++ ファイルを整形します。' },
  'Code Output': { name: 'コード出力', description: 'アクティブなエディタの現在のソースコード。' },
  'Selected Text': { name: '選択テキスト', description: '現在選択されているコード文字列。' },
  'Content Changed': { name: '内容変更', description: 'エディタ内容の変更時に発火します。' },
  'Selection Changed': { name: '選択変更', description: '選択範囲の変更時に発火します。' },
  'File Saved': { name: 'ファイル保存', description: 'ファイル保存時に発火します。' },
  'Select File': { name: 'ファイル選択', description: 'エクスプローラーでファイルを選択表示します。' },
  'Selected File': { name: '選択中のファイル', description: '現在選択されているプロジェクトファイル情報。' },
  'File Changed': { name: 'ファイル切替', description: 'ファイル変更・切り替え時に発火します。' },
  'Code Input': { name: 'コード入力', description: 'コンパイル・実行対象のソースコード入力。' },
  'Stdin Override': { name: '標準入力上書き', description: '実行時に渡す標準入力テキスト。' },
  'Compile Trigger': { name: 'コンパイル実行', description: 'コンパイルのみを実行します。' },
  'Run Trigger': { name: '実行トリガー', description: 'コードをコンパイルして実行します。' },
  'Execution Result': { name: '実行結果', description: 'コンパイル・実行結果レコード全体。' },
  Stdout: { name: '標準出力', description: 'プログラムの標準出力文字列。' },
  'Stderr / Compile Error': { name: 'エラー出力', description: 'コンパイルエラーや標準エラー出力。' },
  'Execution Started': { name: '実行開始', description: '実行開始時に発火します。' },
  'Execution Completed': { name: '実行完了', description: '実行完了時に発火します。' },
  'Execution Failed': { name: '実行失敗', description: '実行またはコンパイル失敗時に発火します。' },
  'Set Stdin': { name: '標準入力を設定', description: 'プロジェクトの標準入力バッファを置き換えます。' },
  'Stdin Text': { name: '標準入力テキスト', description: '現在の標準入力文字列。' },
  'Stdout Input': { name: '標準出力入力', description: '標準出力ウィジェットにテキストを表示します。' },
  'Stdout Text': { name: '標準出力テキスト', description: '最新の取得済み標準出力。' },
  'Log Entry': { name: 'ログ出力', description: '任意の値やメッセージをターミナルへ追記します。' },
  Command: { name: 'コマンド', description: 'yuzu CLI コマンドを実行します。' },
  'Run All Tests': { name: '全テスト実行', description: 'すべてのテストケースを自動実行します。' },
  'Execution Input': { name: '実行結果入力', description: '前の実行が成功したときにテストを実行します。' },
  'Test Results': { name: 'テスト結果', description: '各テストケースの実行結果配列。' },
  'Verdict Summary': { name: '判定サマリー', description: '判定結果の概要オブジェクト。' },
  'Test Completed': { name: 'テスト完了', description: 'テスト完了時に発火します。' },
  'Test Failed': { name: 'テスト失敗', description: 'テスト失敗時に発火します。' },
  'Test Results Input': { name: 'テスト結果入力', description: 'テスト結果配列を受信します。' },
  'Overall Verdict': { name: '総合判定', description: '集約された判定結果 (AC, WA, TLE, RE, CE)。' },
  'Failed Count': { name: '失敗数', description: 'AC 以外のテストケース数。' },
  'Verdict Input': { name: '判定入力', description: '判定文字列またはサマリーを受け取ります。' },
  'Is Accepted': { name: 'AC 判定 (真偽)', description: '全ケース AC のとき true になります。' },
  'Diff Summary': { name: '差分サマリー', description: '整形された不一致サマリー文字列。' },
  'Error Text': { name: 'エラー文字列', description: '受信したエラーテキストを表示します。' },
  'Diagnostics Output': { name: '診断出力', description: 'コンパイル出力とエラー出力の結合テキスト。' },
  'Has Error': { name: 'エラー有無', description: 'コンパイル・実行エラーがある場合に true。' },
  'Execution Time (ms)': { name: '実行時間 (ms)', description: 'ミリ秒単位の実行時間。' },
  'Memory (KB)': { name: 'メモリ (KB)', description: '最大使用メモリ (KB)。' },
  'Record Execution': { name: '実行履歴を記録', description: '実行結果レコードを受け取ります。' },
  'Latest Execution': { name: '最新の実行', description: '直近の実行結果レコード。' },
  'History Array': { name: '履歴配列', description: '過去の実行レコード配列。' },
  'Prompt Input': { name: 'プロンプト入力', description: 'AI アシスタントへ質問や指示を送信します。' },
  'Code Context': { name: 'コード文脈', description: 'AI アシスタントへ C++ コード文脈を渡します。' },
  'Error / Execution Input': { name: 'エラー/実行結果入力', description: 'エラー内容を AI で自動解析します。' },
  'Trigger Debug Analysis': { name: 'デバッグ解析実行', description: '最新エラーに対する AI デバッグ解析を開始します。' },
  'AI Response': { name: 'AI 応答', description: 'AI アシスタントが生成した最新テキスト。' },
  'Proposed Code': { name: '提案コード', description: 'AI が提案した最新の C++ コード。' },
  'File Input': { name: 'ファイル入力', description: '受信ファイルから内容を解析します。' },
  'Symbols Array': { name: 'シンボル配列', description: '検出された関数・構造体・名前空間の一覧。' },
  'Symbol Count': { name: 'シンボル数', description: '現在のファイル内のシンボル数。' },
  'Text Input': { name: 'テキスト入力', description: '受信テキストの文字数・行数を計算します。' },
  'Character Count': { name: '文字数', description: 'テキストの総文字数。' },
  'Line Count': { name: '行数', description: 'テキストの総行数。' },
  'Metrics Object': { name: '計測オブジェクト', description: '{ chars, words, lines, bytes } の概要オブジェクト。' },
  'Compare Text': { name: '比較テキスト', description: '右側の比較対象テキストを設定します。' },
  'Compare Code': { name: '比較コード', description: '右側の比較対象コードを設定します。' },
  'Diff Stats': { name: '差分統計', description: '差分比較の統計情報。' },
  'Append / Set Text': { name: 'テキスト追記・設定', description: '受信テキストをノートに書き込みます。' },
  'Log Any Payload': { name: '任意データ記録', description: '受信した任意の値を整形して記録します。' },
  'Note Content': { name: 'ノート内容', description: 'ウィジェット内の現在テキスト。' },
  'Markdown Input': { name: 'Markdown 入力', description: '受信 Markdown をプレビュー表示します。' },
  'Markdown Text': { name: 'Markdown テキスト', description: '共有中の Markdown テキスト。' },
  'Add TODO Text': { name: 'TODO 追加テキスト', description: '受信テキストから新しい TODO を追加します。' },
  'TODO Items': { name: 'TODO 一覧', description: '現在の TODO アイテム配列。' },
  'Filter / Query': { name: '絞り込みクエリ', description: 'スニペットやテンプレートを絞り込みます。' },
  'Selected Snippet Code': { name: '選択コード', description: '選択されたスニペットまたはテンプレートのコード。' },
  'Generate Trigger': { name: '生成トリガー', description: '新しいランダムテスト入力を生成します。' },
  'Generated Input': { name: '生成された入力', description: '生成されたランダム標準入力テキスト。' },
  'Run Stress Test': { name: 'ストレステスト実行', description: 'ストレステスト比較を開始します。' },
  'Counterexample Input': { name: '反例入力', description: '見つかった不一致テスト入力。' },
  Status: { name: 'ステータス', description: '最新のストレステスト状況メッセージ。' },
  Expression: { name: '数式', description: '数式文字列を評価します。' },
  'Result Number': { name: '計算結果 (数値)', description: '評価された数値結果。' },
  'Result Text': { name: '計算結果 (文字列)', description: '整形された計算結果文字列。' },
  'Problem ID': { name: '問題 ID', description: 'アクティブな問題を切り替えます。' },
  'Active Problem': { name: '選択中の問題', description: 'アクティブな競技問題の定義。' },
  'Problem Code File': { name: '問題のコードファイル', description: '問題に紐づくソースファイル。' },
  'Refresh Status': { name: '状態更新', description: 'Git リポジトリ状態を更新します。' },
  'Changed Files': { name: '変更ファイル一覧', description: 'ワークスペース内の変更ファイル配列。' },
  'Search Query': { name: '検索クエリ', description: '受信クエリでプロジェクト内を検索します。' },
  'Search Matches': { name: '検索一致結果', description: '一致したファイルと行の結果。' },
  'Data Input': { name: 'データ入力', description: '任意の受信データを受け取ります。' },
  'Event Trigger': { name: 'イベントトリガー', description: '任意のライフサイクルイベントを受け取ります。' },
  'Data Output': { name: 'データ出力', description: 'ウィジェットのデータを出力します。' },
  'String Input': { name: '文字列入力', description: '数値として解析する文字列。' },
  'Number Output': { name: '数値出力', description: '変換された数値。' },
  'Is Valid Number': { name: '有効な数値か', description: '解析に成功した場合に true。' },
  'Number Input': { name: '数値入力', description: '文字列に変換する数値。' },
  'String Output': { name: '文字列出力', description: 'フォーマット済み文字列。' },
  'Object / Data': { name: 'オブジェクト / データ', description: 'JSON 文字列化する対象データ。' },
  'JSON String': { name: 'JSON 文字列', description: 'シリアライズされた JSON テキスト。' },
  'Object Output': { name: 'オブジェクト出力', description: '解析された JSON オブジェクト。' },
  'Valid JSON': { name: '有効な JSON か', description: 'JSON 解析に成功した場合に true。' },
  'Array Input': { name: '配列入力', description: '処理対象の配列データ。' },
  'Filtered Array': { name: '抽出後の配列', description: '条件に一致した要素配列。' },
  'Match Count': { name: '一致数', description: '一致した要素の数。' },
  'Mapped Array': { name: '変換後の配列', description: '各要素を変換した結果配列。' },
  'Joined Text': { name: '結合テキスト', description: '改行で結合した文字列。' },
  'Value Input': { name: '値入力', description: '条件判定を行う値。' },
  'Boolean Result': { name: '判定結果 (真偽)', description: '評価結果の true / false。' },
  Input: { name: '入力', description: '{{input}} またはフィールド参照可能な入力値。' },
  'Transformed Output': { name: '変換後出力', description: 'カスタム変換パイプラインの出力結果。' },
  Condition: { name: '条件 (Boolean)', description: '分岐先を決定する真偽値。' },
  Payload: { name: 'ペイロード', description: '選択された分岐へ転送する任意データ。' },
  'True Branch': { name: 'True 分岐', description: '条件が真のときにデータを流します。' },
  'False Branch': { name: 'False 分岐', description: '条件が偽のときにデータを流します。' },
  'On True (Event)': { name: '真時イベント', description: '条件が真のときに発火するイベント。' },
  'On False (Event)': { name: '偽時イベント', description: '条件が偽のときに発火するイベント。' },
  'Else Output': { name: 'Else 出力', description: '条件が偽のときに転送される出力。' },
  'Value / Object': { name: '値 / オブジェクト', description: '分岐先判定の対象データ。' },
  'Case A Match': { name: 'Case A 一致', description: 'Case A に一致したときに出力。' },
  'Case B Match': { name: 'Case B 一致', description: 'Case B に一致したときに出力。' },
  Default: { name: 'デフォルト', description: 'どの Case にも一致しないときに出力。' },
  'Input A': { name: '入力 A', description: '1つ目の真偽値入力。' },
  'Input B': { name: '入力 B', description: '2つ目の真偽値入力。' },
  'Boolean Input': { name: '真偽値入力', description: '反転する真偽値入力。' },
  'Negated Output': { name: '反転出力', description: 'NOT 演算された真偽値。' },
  'Value A': { name: '値 A', description: '比較対象の入力値またはオブジェクト。' },
  'Value B (Optional)': { name: '値 B (任意)', description: '設定された比較対象を上書きする動的な値。' },
  'Match (Boolean)': { name: '一致判定 (真偽)', description: '比較条件を満たすとき true。' },
  'Pass-Through Value': { name: '通過値', description: '比較と併せてそのまま転送される値 A。' },
  'Payload Input': { name: 'ペイロード入力', description: '条件付きで通過させるデータ。' },
  'Passed Payload': { name: '通過ペイロード', description: '条件を満たしたときのみ転送されます。' },
  'Passed (Boolean)': { name: '通過フラグ (真偽)', description: '条件を満たした場合に true。' },
  'Trigger / Message': { name: 'トリガー / メッセージ', description: 'データまたはイベント受信時に通知を表示します。' },
  Notified: { name: '通知完了', description: '通知表示後に発火するイベント。' },
  'Error Payload': { name: 'エラーデータ', description: 'エラービューアーに詳細を記録します。' },
  'Error Message': { name: 'エラーメッセージ', description: '整形されたエラー文字列。' },
};

export function localizePortDefinition(port: PortDefinition, lang: UiLanguage): PortDefinition {
  if (lang !== 'ja') return port;
  const ja = PORT_TEXT_JA[port.name];
  if (!ja) return port;
  return {
    ...port,
    name: ja.name,
    description: ja.description || port.description,
  };
}

const TRANSFORM_JA: Record<TransformNodeKind, { name: string; description: string }> = {
  'string-to-number': {
    name: '文字列 → 数値',
    description: '文字列（または前後の数値）を有限な数値へ変換します。',
  },
  'number-to-string': {
    name: '数値 → 文字列',
    description: '数値を接頭辞・接尾辞・小数桁数付きで文字列化します。',
  },
  'object-to-json': {
    name: 'オブジェクト → JSON',
    description: 'オブジェクト、配列、または実行結果を整形済み JSON 文字列に変換します。',
  },
  'json-to-object': {
    name: 'JSON → オブジェクト',
    description: 'JSON 文字列を安全にオブジェクトへパースします。',
  },
  'array-filter': {
    name: '配列フィルタ',
    description: 'フィールド条件（例: verdict != AC）で配列要素を絞り込みます。',
  },
  'array-map': {
    name: '配列マップ',
    description: '配列の各要素からフィールドを抽出・整形します。',
  },
  'boolean-condition': {
    name: '真偽値評価',
    description: '真偽判定、非空、部分一致、正規表現などを true / false に変換します。',
  },
  'custom-transformer': {
    name: 'カスタム変換',
    description: '宣言的な安全変換パイプライン（get:path, template:{{input}}, trim, upper, lower, length, math:expr）。',
  },
};

export function getLocalizedTransformMeta(entry: TransformCatalogEntry, lang: UiLanguage): TransformCatalogEntry {
  if (lang !== 'ja') return entry;
  const ja = TRANSFORM_JA[entry.kind];
  return ja ? { ...entry, name: ja.name, description: ja.description } : entry;
}

const LOGIC_JA: Record<LogicNodeKind, { name: string; description: string }> = {
  if: { name: 'IF 分岐', description: '条件の真偽に応じて True 分岐または False 分岐へデータを流します。' },
  else: { name: 'ELSE 分岐', description: '条件が偽のときのみデータを流すフォールバック分岐。' },
  switch: { name: 'Switch 分岐', description: 'フィールド値の一致に応じて Case A / Case B / Default へ振り分けます。' },
  and: { name: 'AND (論理積)', description: '入力 A と入力 B の両方が true のときのみ true を出力します。' },
  or: { name: 'OR (論理和)', description: '入力 A または入力 B のいずれかが true のときに true を出力します。' },
  not: { name: 'NOT (否定)', description: '入力された真偽値を反転します。' },
  compare: { name: '比較 (Compare)', description: '入力値（または指定フィールド）を目標値と演算子 (==, !=, >, <, contains, regex) で比較します。' },
  filter: { name: '通過フィルタ (Filter)', description: '判定式が true のときのみペイロードを下流へ通します。' },
};

export function getLocalizedLogicMeta(entry: LogicCatalogEntry, lang: UiLanguage): LogicCatalogEntry {
  if (lang !== 'ja') return entry;
  const ja = LOGIC_JA[entry.kind];
  return ja ? { ...entry, name: ja.name, description: ja.description } : entry;
}

const UTILITY_JA: Record<UtilityNodeKind, { name: string; description: string }> = {
  notification: { name: '通知トースト', description: '発火時に IDE 上へトースト通知（成功/情報/エラー）を表示します。' },
  'error-viewer': { name: 'エラービューアー', description: 'ワークフローエラー、WA 不一致、コンパイル診断を記録・警告表示します。' },
};

export function getLocalizedUtilityMeta(entry: UtilityCatalogEntry, lang: UiLanguage): UtilityCatalogEntry {
  if (lang !== 'ja') return entry;
  const ja = UTILITY_JA[entry.kind];
  return ja ? { ...entry, name: ja.name, description: ja.description } : entry;
}

const TEMPLATE_JA: Record<string, { name: string; description: string; category: string }> = {
  'tpl-auto-compile': {
    name: '自動コンパイルワークフロー',
    category: 'ビルド・実行',
    description: 'コードエディタ編集時にコンパイラ設定へ自動でコードとトリガーを送り、標準出力とデバッグ情報へ結果を流します。',
  },
  'tpl-auto-test': {
    name: '自動テスト判定ワークフロー',
    category: '競技プログラミング',
    description: '実行後にテストケースを自動実行し、総合判定が AC か比較して成功通知またはエラービューアーへ分岐します。',
  },
  'tpl-code-monitor': {
    name: 'コード変更モニター',
    category: '監視・計測',
    description: 'コード編集をアウトラインと文字数・行数カウンターへ送り、100行を超えたら通知を出します。',
  },
  'tpl-ai-error-analysis': {
    name: 'AI エラー自動解析',
    category: 'AI・デバッグ',
    description: 'デバッグ情報でエラーを検出したら AI アシスタントのデバッグ解析を自動起動し、結果をメモ帳へ記録します。',
  },
  'tpl-file-sync': {
    name: 'ファイル選択同期ワークフロー',
    category: 'ファイル管理',
    description: 'ファイルエクスプローラーの選択変更をコードエディタと差分ビューアーへ同期し、通知を表示します。',
  },
};

export function getLocalizedConnectionTemplate(tpl: ConnectionTemplate, lang: UiLanguage): ConnectionTemplate {
  if (lang !== 'ja') return tpl;
  const ja = TEMPLATE_JA[tpl.id];
  if (!ja) return tpl;
  return {
    ...tpl,
    name: ja.name,
    category: ja.category,
    description: ja.description,
    nodes: tpl.nodes.map((n) => ({
      ...n,
      title: n.widgetType ? localizeWidgetTitle(n.widgetType, n.title, lang) : n.title,
    })),
  };
}
