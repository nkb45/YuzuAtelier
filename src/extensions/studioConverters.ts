import type {
  ConditionOperator,
  ConditionRule,
  ExtensionPermissionId,
  PluginFlowEdge,
  PluginFlowNode,
  PluginFlowNodeKind,
  PluginNodeCategory,
  PluginWorkflowDocument,
  PluginWorkflowStep,
  VisualBuilderDocument,
  VisualClickActionType,
  VisualDataValueType,
  VisualNode,
} from './types';

/* ------------------------------------------------------------------ */
/* Plugin Action, Trigger & Logic Metadata Catalog (SDK-Backed Only)   */
/* ------------------------------------------------------------------ */

export interface PluginBlockDescriptor {
  kind: PluginFlowNodeKind;
  category: PluginNodeCategory;
  title: string;
  description: string;
  example: string;
  requiredPermission?: ExtensionPermissionId;
  inputs?: Array<{ key: string; label: string; type: VisualDataValueType; required?: boolean; placeholder?: string }>;
  outputs?: Array<{ key: string; label: string; type: VisualDataValueType }>;
  defaultConfig: Record<string, unknown>;
}

export const PLUGIN_BLOCK_CATALOG: PluginBlockDescriptor[] = [
  // Triggers
  {
    kind: 'trigger.startup',
    category: 'trigger',
    title: 'IDE Started',
    description: 'Runs automatically when the workspace finishes loading.',
    example: 'Show a daily goal reminder or initialize saved counters.',
    defaultConfig: { activationEvent: 'onStartup' },
  },
  {
    kind: 'trigger.file-opened',
    category: 'trigger',
    title: 'File Opened',
    description: 'Starts when a user opens a file in the editor.',
    example: 'Read the opened file and check for missing headers.',
    defaultConfig: { activationEvent: 'onFileOpen' },
  },
  {
    kind: 'trigger.file-saved',
    category: 'trigger',
    title: 'File Saved',
    description: 'Runs whenever the active file is saved.',
    example: 'Audit code for debug statements before committing.',
    defaultConfig: { activationEvent: 'onFileSave' },
  },
  {
    kind: 'trigger.editor-changed',
    category: 'trigger',
    title: 'Editor Changed',
    description: 'Runs when the active C++ editor content changes.',
    example: 'Check line count or fast I/O usage while coding.',
    requiredPermission: 'editor.read',
    defaultConfig: { activationEvent: 'onEditorChange' },
  },
  {
    kind: 'trigger.code-executed',
    category: 'trigger',
    title: 'Code Executed',
    description: 'Fires when the user triggers a compile or run.',
    example: 'Notify or record the current file before output arrives.',
    requiredPermission: 'execution.run',
    defaultConfig: { activationEvent: 'onExecutionComplete' },
  },
  {
    kind: 'trigger.execution-completed',
    category: 'trigger',
    title: 'Execution Completed',
    description: 'Runs immediately after C++ execution finishes.',
    example: 'Display a celebratory alert when status is Accepted.',
    requiredPermission: 'execution.run',
    defaultConfig: { activationEvent: 'onExecutionComplete' },
  },
  {
    kind: 'trigger.button-click',
    category: 'trigger',
    title: 'Button Clicked',
    description: 'Starts when a command button is clicked.',
    example: 'Bind to a Command Palette button for one-click checks.',
    requiredPermission: 'command.register',
    inputs: [{ key: 'commandId', label: 'Command ID', type: 'string', placeholder: 'my-plugin.run' }],
    defaultConfig: { commandId: '', title: 'Run Action' },
  },
  {
    kind: 'trigger.widget-event',
    category: 'trigger',
    title: 'Widget Event',
    description: 'Starts when a connected widget emits a port event.',
    example: 'React when a tracker widget emits "on-solve".',
    requiredPermission: 'widget.connect',
    inputs: [{ key: 'portId', label: 'Port ID', type: 'string', placeholder: 'on-solve' }],
    defaultConfig: { portId: 'output' },
  },
  {
    kind: 'trigger.manual',
    category: 'trigger',
    title: 'Manual Trigger',
    description: 'Run on demand from the Command Palette or Test Run.',
    example: 'Great for testing workflows or on-demand utilities.',
    requiredPermission: 'command.register',
    inputs: [{ key: 'commandId', label: 'Command ID', type: 'string', placeholder: 'my-plugin.run' }],
    defaultConfig: { commandId: 'manual.run', title: 'Run Workflow' },
  },

  // IDE API - Editor
  {
    kind: 'api.get-editor-content',
    category: 'ide-api',
    title: 'Get Editor Content',
    description: 'Reads the full source code from the active editor.',
    example: 'Pass the code into a Condition to search for bugs.',
    requiredPermission: 'editor.read',
    inputs: [{ key: 'outputVar', label: 'Save As', type: 'string', required: true, placeholder: 'code' }],
    outputs: [{ key: 'code', label: 'Editor Content', type: 'string' }],
    defaultConfig: { outputVar: 'code' },
  },
  {
    kind: 'api.insert-text',
    category: 'ide-api',
    title: 'Insert Text',
    description: 'Inserts text or a snippet at the cursor in the active editor.',
    example: 'Insert a fast I/O template with one click.',
    requiredPermission: 'editor.write',
    inputs: [{ key: 'text', label: 'Text to Insert', type: 'string', required: true, placeholder: '// comment' }],
    defaultConfig: { text: '' },
  },
  {
    kind: 'api.get-active-file',
    category: 'ide-api',
    title: 'Get Active File',
    description: 'Reads metadata and content of the currently open file.',
    example: 'Check the filename before running a file-specific check.',
    requiredPermission: 'file.read',
    outputs: [{ key: 'activeFile', label: 'Current File', type: 'object' }],
    defaultConfig: {},
  },
  {
    kind: 'api.get-project-info',
    category: 'ide-api',
    title: 'List Project Files',
    description: 'Lists all files in the active workspace project.',
    example: 'Count how many source files exist in the project.',
    requiredPermission: 'file.read',
    outputs: [{ key: 'files', label: 'Project Files', type: 'array' }],
    defaultConfig: {},
  },
  // IDE API - Files
  {
    kind: 'api.read-file',
    category: 'ide-api',
    title: 'Read File',
    description: 'Reads text from a named file inside the active project.',
    example: 'Read input.txt or notes.md to inspect its content.',
    requiredPermission: 'file.read',
    inputs: [{ key: 'fileName', label: 'File Name', type: 'string', required: true, placeholder: 'main.cpp' }],
    outputs: [{ key: 'fileContent', label: 'File Content', type: 'string' }],
    defaultConfig: { fileName: 'main.cpp' },
  },
  {
    kind: 'api.write-file',
    category: 'ide-api',
    title: 'Write File',
    description: 'Writes or overwrites a file in the active project.',
    example: 'Save a generated summary to report.txt.',
    requiredPermission: 'file.write',
    inputs: [
      { key: 'fileName', label: 'File Name', type: 'string', required: true, placeholder: 'output.txt' },
      { key: 'content', label: 'Content', type: 'string', required: true, placeholder: '{{transformed}}' },
    ],
    defaultConfig: { fileName: 'output.txt', content: '' },
  },
  // IDE API - Execution
  {
    kind: 'api.execute-code',
    category: 'ide-api',
    title: 'Run Code',
    description: 'Compiles and executes the active C++ file.',
    example: 'Automatically verify your code after a check passes.',
    requiredPermission: 'execution.run',
    outputs: [{ key: 'executionResult', label: 'Execution Result', type: 'object' }],
    defaultConfig: {},
  },
  {
    kind: 'api.get-execution-result',
    category: 'ide-api',
    title: 'Get Execution Result',
    description: 'Retrieves the last compiler/runtime output object.',
    example: 'Read stdout or error text from the previous run.',
    requiredPermission: 'execution.run',
    outputs: [{ key: 'executionResult', label: 'Execution Result', type: 'object' }],
    defaultConfig: {},
  },
  {
    kind: 'api.get-execution-status',
    category: 'ide-api',
    title: 'Get Execution Status',
    description: 'Extracts the status label (e.g. Accepted, Error) of the last run.',
    example: 'Branch on whether the last run was Accepted.',
    requiredPermission: 'execution.run',
    outputs: [{ key: 'executionStatus', label: 'Execution Status', type: 'string' }],
    defaultConfig: {},
  },
  // IDE API - UI
  {
    kind: 'api.show-notification',
    category: 'ide-api',
    title: 'Show Notification',
    description: 'Shows a toast notification inside the IDE workspace.',
    example: 'Alert the user with "{{executionStatus}}" or a custom tip.',
    requiredPermission: 'notification.show',
    inputs: [
      { key: 'kind', label: 'Style', type: 'string', placeholder: 'ok' },
      { key: 'message', label: 'Message', type: 'string', required: true, placeholder: 'Done!' },
    ],
    defaultConfig: { kind: 'ok', message: 'Workflow step completed!' },
  },
  {
    kind: 'api.open-panel',
    category: 'ide-api',
    title: 'Open Panel',
    description: 'Notifies the workspace to focus a command or panel.',
    example: 'Guide the user to the test runner or output panel.',
    requiredPermission: 'notification.show',
    inputs: [{ key: 'panelName', label: 'Panel Name', type: 'string', required: true, placeholder: 'Output' }],
    defaultConfig: { panelName: 'Output' },
  },
  // IDE API - Widgets
  {
    kind: 'api.send-widget-event',
    category: 'ide-api',
    title: 'Send Widget Event',
    description: 'Emits a typed event payload to connected widgets.',
    example: 'Trigger a dashboard widget refresh after code runs.',
    requiredPermission: 'widget.connect',
    inputs: [
      { key: 'portId', label: 'Port ID', type: 'string', required: true, placeholder: 'output' },
      { key: 'payload', label: 'Payload Value', type: 'string', placeholder: '{{executionStatus}}' },
    ],
    defaultConfig: { portId: 'output', payload: '' },
  },

  // Logic
  {
    kind: 'logic.if-else',
    category: 'logic',
    title: 'Condition (If / Else)',
    description: 'Splits the workflow into True and False paths using rules.',
    example: 'If code contains "DEBUG", show a warning; otherwise OK.',
    inputs: [
      { key: 'field', label: 'Target Data', type: 'string', required: true },
      { key: 'operator', label: 'Comparison', type: 'string', required: true },
      { key: 'value', label: 'Compare Value', type: 'string' },
    ],
    outputs: [{ key: 'conditionResult', label: 'Match Result', type: 'boolean' }],
    defaultConfig: {
      field: 'code',
      operator: 'contains',
      value: '',
      logicMode: 'AND',
      rules: [],
    },
  },
  {
    kind: 'logic.condition',
    category: 'logic',
    title: 'Condition Check',
    description: 'Evaluates a condition rule and routes True / False.',
    example: 'Check whether editor content is not empty.',
    defaultConfig: { field: 'code', operator: 'non-empty', value: '', logicMode: 'AND', rules: [] },
  },
  {
    kind: 'logic.switch',
    category: 'logic',
    title: 'Switch',
    description: 'Routes execution based on a variable value.',
    example: 'Handle multiple execution statuses differently.',
    defaultConfig: { field: 'executionStatus' },
  },
  {
    kind: 'logic.loop',
    category: 'logic',
    title: 'Loop',
    description: 'Repeats a quick counter iteration (up to 10×).',
    example: 'Repeat a summary notification or check.',
    defaultConfig: { iterations: 2 },
  },
  {
    kind: 'logic.delay',
    category: 'logic',
    title: 'Delay',
    description: 'Waits briefly before continuing to the next step.',
    example: 'Pause 300ms before reading an updated result.',
    defaultConfig: { ms: 300 },
  },

  // Data
  {
    kind: 'data.get-value',
    category: 'data',
    title: 'Get Value',
    description: 'Reads a saved value from private extension storage.',
    example: 'Load a user counter or saved preference.',
    requiredPermission: 'storage.read',
    inputs: [{ key: 'key', label: 'Storage Key', type: 'string', required: true, placeholder: 'savedValue' }],
    outputs: [{ key: 'storedValue', label: 'Stored Value', type: 'any' }],
    defaultConfig: { key: 'savedValue', outputVar: 'storedValue' },
  },
  {
    kind: 'data.set-value',
    category: 'data',
    title: 'Set Value',
    description: 'Saves a value into private extension storage.',
    example: 'Persist the last run status across sessions.',
    requiredPermission: 'storage.write',
    inputs: [
      { key: 'key', label: 'Storage Key', type: 'string', required: true, placeholder: 'savedValue' },
      { key: 'value', label: 'Value', type: 'string', required: true, placeholder: '{{executionStatus}}' },
    ],
    defaultConfig: { key: 'savedValue', value: '' },
  },
  {
    kind: 'data.string',
    category: 'data',
    title: 'Text Value',
    description: 'Stores a text value in a named workflow variable.',
    example: 'Define a custom message or label to reuse later.',
    defaultConfig: { varName: 'label', value: 'Hello' },
  },
  {
    kind: 'data.number',
    category: 'data',
    title: 'Number Value',
    description: 'Stores a numeric value in a workflow variable.',
    example: 'Set a threshold like 100 lines.',
    defaultConfig: { varName: 'threshold', value: 10 },
  },
  {
    kind: 'data.boolean',
    category: 'data',
    title: 'Boolean Value',
    description: 'Stores a true/false flag for conditions.',
    example: 'Toggle strict checking on or off.',
    defaultConfig: { varName: 'enabledFlag', value: true },
  },
  {
    kind: 'data.object',
    category: 'data',
    title: 'Object Value',
    description: 'Stores structured key-value data.',
    example: 'Group summary fields together.',
    defaultConfig: { varName: 'payload', value: {} },
  },
  {
    kind: 'data.array',
    category: 'data',
    title: 'List Value',
    description: 'Stores an array of items.',
    example: 'Hold a list of keywords to inspect.',
    defaultConfig: { varName: 'items', value: [] },
  },
  {
    kind: 'data.transform',
    category: 'data',
    title: 'Transform Data',
    description: 'Cleans or converts text (trim, uppercase, lowercase, length).',
    example: 'Measure editor code length or normalize output.',
    inputs: [
      { key: 'inputVar', label: 'Input Data', type: 'string', required: true },
      { key: 'transform', label: 'Operation', type: 'string', required: true },
    ],
    outputs: [{ key: 'transformed', label: 'Transformed Value', type: 'string' }],
    defaultConfig: { inputVar: 'code', transform: 'length' },
  },

  // Network
  {
    kind: 'network.http-request',
    category: 'network',
    title: 'HTTP Request',
    description: 'Sends a sandboxed HTTPS request via the IDE proxy.',
    example: 'Fetch problem metadata from a public HTTPS API.',
    requiredPermission: 'network.request',
    inputs: [
      { key: 'url', label: 'HTTPS URL', type: 'string', required: true, placeholder: 'https://api.example.com/data' },
      { key: 'method', label: 'Method', type: 'string', placeholder: 'GET' },
    ],
    outputs: [{ key: 'httpResponse', label: 'HTTP Response', type: 'object' }],
    defaultConfig: { url: '', method: 'GET' },
  },

  // Output
  {
    kind: 'output.notification',
    category: 'output',
    title: 'Show Notification',
    description: 'Displays a final status notification to the user.',
    example: 'Show "Audit passed!" when finished.',
    requiredPermission: 'notification.show',
    inputs: [
      { key: 'kind', label: 'Style', type: 'string', placeholder: 'ok' },
      { key: 'message', label: 'Message', type: 'string', required: true, placeholder: 'Done!' },
    ],
    defaultConfig: { kind: 'ok', message: 'Workflow completed.' },
  },
  {
    kind: 'output.result-display',
    category: 'output',
    title: 'Display Result',
    description: 'Prepares the final output summary shown in Test Results.',
    example: 'Return the transformed value at the end of a workflow.',
    outputs: [{ key: 'finalResult', label: 'Final Result', type: 'any' }],
    defaultConfig: {},
  },
  {
    kind: 'output.widget-update',
    category: 'output',
    title: 'Update Widget',
    description: 'Emits updated values to connected workspace widgets.',
    example: 'Push latest stats to a custom dashboard widget.',
    requiredPermission: 'widget.connect',
    defaultConfig: { portId: 'output' },
  },
];

export function getPluginBlockDescriptor(kind: PluginFlowNodeKind): PluginBlockDescriptor {
  return (
    PLUGIN_BLOCK_CATALOG.find((b) => b.kind === kind) || {
      kind,
      category: 'ide-api',
      title: kind,
      description: 'Workflow step.',
      example: '',
      defaultConfig: {},
    }
  );
}

/* ------------------------------------------------------------------ */
/* Data Mapping Catalog (Visual Pickers — No Raw Typing Required)      */
/* ------------------------------------------------------------------ */

export interface DataMappingOption {
  key: string;
  label: string;
  type: VisualDataValueType;
  source: 'built-in' | 'previous-step';
  description: string;
}

export const BUILTIN_WORKFLOW_DATA_OPTIONS: DataMappingOption[] = [
  { key: 'code', label: 'Editor Content', type: 'string', source: 'built-in', description: 'Source code from Get Editor Content.' },
  { key: 'activeFile', label: 'Current File', type: 'object', source: 'built-in', description: 'Active file metadata (id, name, content).' },
  { key: 'fileContent', label: 'File Content', type: 'string', source: 'built-in', description: 'Text read from a project file.' },
  { key: 'executionResult', label: 'Execution Result', type: 'object', source: 'built-in', description: 'Output object from the last compile/run.' },
  { key: 'executionStatus', label: 'Execution Status', type: 'string', source: 'built-in', description: 'Status string (e.g. Accepted, Error).' },
  { key: 'transformed', label: 'Transformed Value', type: 'string', source: 'built-in', description: 'Output from Transform Data.' },
  { key: 'storedValue', label: 'Stored Value', type: 'any', source: 'built-in', description: 'Value read by Get Value.' },
  { key: 'httpResponse', label: 'HTTP Response', type: 'object', source: 'built-in', description: 'Response from HTTP Request.' },
  { key: 'conditionResult', label: 'Condition Result', type: 'boolean', source: 'built-in', description: 'Boolean outcome of the last Condition.' },
  { key: 'files', label: 'Project Files', type: 'array', source: 'built-in', description: 'List of files in the project.' },
];

export function collectAvailableWorkflowData(steps: PluginWorkflowStep[]): DataMappingOption[] {
  const map = new Map<string, DataMappingOption>();
  for (const opt of BUILTIN_WORKFLOW_DATA_OPTIONS) {
    map.set(opt.key, opt);
  }
  const visit = (list: PluginWorkflowStep[]) => {
    for (const s of list) {
      if (s.config.outputVar && typeof s.config.outputVar === 'string' && s.config.outputVar.trim()) {
        const key = s.config.outputVar.trim();
        if (!map.has(key)) {
          map.set(key, {
            key,
            label: `${s.title} (${key})`,
            type: 'string',
            source: 'previous-step',
            description: `Output saved by step "${s.title}".`,
          });
        }
      }
      if (s.config.varName && typeof s.config.varName === 'string' && s.config.varName.trim()) {
        const key = s.config.varName.trim();
        const type: VisualDataValueType =
          s.kind === 'data.number'
            ? 'number'
            : s.kind === 'data.boolean'
            ? 'boolean'
            : s.kind === 'data.object'
            ? 'object'
            : s.kind === 'data.array'
            ? 'array'
            : 'string';
        map.set(key, {
          key,
          label: `${s.title} (${key})`,
          type,
          source: 'previous-step',
          description: `User-defined ${type} from "${s.title}".`,
        });
      }
      if (s.trueBranch) visit(s.trueBranch);
      if (s.falseBranch) visit(s.falseBranch);
    }
  };
  visit(steps);
  return Array.from(map.values());
}

/* ------------------------------------------------------------------ */
/* Condition Rule Evaluation (Used by Runtime & Tests)                */
/* ------------------------------------------------------------------ */

export function evaluateSingleCondition(
  actualRaw: unknown,
  operator: ConditionOperator,
  expectedRaw: string
): boolean {
  const actualStr = actualRaw === null || actualRaw === undefined ? '' : typeof actualRaw === 'object' ? JSON.stringify(actualRaw) : String(actualRaw);
  const actualNum = Number(actualRaw);
  const expectedNum = Number(expectedRaw);

  switch (operator) {
    case 'equals':
      return actualStr === expectedRaw;
    case 'not-equals':
      return actualStr !== expectedRaw;
    case 'greater-than':
      return Number.isFinite(actualNum) && Number.isFinite(expectedNum) && actualNum > expectedNum;
    case 'less-than':
      return Number.isFinite(actualNum) && Number.isFinite(expectedNum) && actualNum < expectedNum;
    case 'contains':
      return actualStr.includes(expectedRaw);
    case 'is-empty':
      return actualStr.trim().length === 0;
    case 'non-empty':
      return actualStr.trim().length > 0;
    case 'regex':
      try {
        return new RegExp(expectedRaw).test(actualStr);
      } catch {
        return false;
      }
    default:
      return false;
  }
}

export function evaluateConditionConfig(
  config: Record<string, unknown>,
  contextVars: Record<string, unknown>
): { matched: boolean; summary: string } {
  const primaryField = String(config.field || 'code');
  const primaryOp = (String(config.operator || 'contains') as ConditionOperator) || 'contains';
  const primaryValue = String(config.value ?? '');
  const logicMode = config.logicMode === 'OR' ? 'OR' : 'AND';
  const extraRules = Array.isArray(config.rules) ? (config.rules as ConditionRule[]) : [];

  const allRules: Array<{ field: string; operator: ConditionOperator; value: string }> = [
    { field: primaryField, operator: primaryOp, value: primaryValue },
    ...extraRules.filter((r) => r && typeof r.field === 'string'),
  ];

  const results = allRules.map((r) =>
    evaluateSingleCondition(contextVars[r.field], r.operator, String(r.value ?? ''))
  );
  const matched = logicMode === 'OR' ? results.some(Boolean) : results.every(Boolean);
  const summary =
    allRules.length > 1
      ? `${allRules.length} rules (${logicMode}) -> ${matched ? 'true' : 'false'}`
      : `${primaryField} ${primaryOp} -> ${matched ? 'true' : 'false'}`;

  return { matched, summary };
}

/* ------------------------------------------------------------------ */
/* Step-Based Workflow <-> Legacy Node Graph Converters               */
/* ------------------------------------------------------------------ */

export function stepsToGraph(steps: PluginWorkflowStep[]): {
  nodes: PluginFlowNode[];
  edges: PluginFlowEdge[];
} {
  const nodes: PluginFlowNode[] = [];
  const edges: PluginFlowEdge[] = [];
  let edgeSeq = 1;

  const pushEdge = (sourceNodeId: string, sourcePort: string, targetNodeId: string) => {
    edges.push({
      id: `e_${edgeSeq++}`,
      sourceNodeId,
      sourcePort,
      targetNodeId,
      targetPort: 'in',
    });
  };

  const layoutSequence = (
    seq: PluginWorkflowStep[],
    startX: number,
    startY: number
  ): { firstId: string | null; lastIds: Array<{ id: string; port: string }>; nextY: number } => {
    const active = seq.filter((s) => s.enabled !== false);
    if (active.length === 0) return { firstId: null, lastIds: [], nextY: startY };

    let firstId: string | null = null;
    let prevTails: Array<{ id: string; port: string }> = [];
    let y = startY;

    for (const step of active) {
      const node: PluginFlowNode = {
        id: step.id,
        category: step.category,
        kind: step.kind,
        title: step.title,
        description: step.description,
        enabled: step.enabled,
        x: startX,
        y,
        config: structuredClone(step.config || {}),
      };
      nodes.push(node);
      if (!firstId) firstId = node.id;

      for (const tail of prevTails) {
        pushEdge(tail.id, tail.port, node.id);
      }

      if (step.kind === 'logic.if-else' || step.kind === 'logic.condition') {
        const trueRes = layoutSequence(step.trueBranch || [], startX + 260, y + 120);
        const falseRes = layoutSequence(step.falseBranch || [], startX + 520, y + 120);

        if (trueRes.firstId) pushEdge(node.id, 'true', trueRes.firstId);
        if (falseRes.firstId) pushEdge(node.id, 'false', falseRes.firstId);

        prevTails = [];
        if (trueRes.lastIds.length > 0) prevTails.push(...trueRes.lastIds);
        else prevTails.push({ id: node.id, port: 'true' });
        if (falseRes.lastIds.length > 0) prevTails.push(...falseRes.lastIds);
        else prevTails.push({ id: node.id, port: 'false' });

        y = Math.max(y + 130, trueRes.nextY, falseRes.nextY);
      } else {
        prevTails = [{ id: node.id, port: 'next' }];
        y += 120;
      }
    }

    return { firstId, lastIds: prevTails, nextY: y };
  };

  layoutSequence(steps, 60, 60);
  return { nodes, edges };
}

export function graphToSteps(nodes: PluginFlowNode[], edges: PluginFlowEdge[]): PluginWorkflowStep[] {
  if (!nodes || nodes.length === 0) return [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const outgoing = new Map<string, PluginFlowEdge[]>();
  const incomingCount = new Map<string, number>();
  for (const n of nodes) incomingCount.set(n.id, 0);
  for (const e of edges) {
    const arr = outgoing.get(e.sourceNodeId) || [];
    arr.push(e);
    outgoing.set(e.sourceNodeId, arr);
    incomingCount.set(e.targetNodeId, (incomingCount.get(e.targetNodeId) || 0) + 1);
  }

  const visited = new Set<string>();

  const buildChain = (startId: string | undefined): PluginWorkflowStep[] => {
    const result: PluginWorkflowStep[] = [];
    let curId = startId;
    while (curId && !visited.has(curId)) {
      const node = nodeMap.get(curId);
      if (!node) break;
      visited.add(curId);
      const step: PluginWorkflowStep = {
        id: node.id,
        category: node.category,
        kind: node.kind,
        title: node.title,
        description: node.description,
        enabled: node.enabled !== false,
        config: structuredClone(node.config || {}),
      };
      const outs = outgoing.get(curId) || [];
      if (node.kind === 'logic.if-else' || node.kind === 'logic.condition') {
        const trueEdge = outs.find((e) => e.sourcePort === 'true');
        const falseEdge = outs.find((e) => e.sourcePort === 'false');
        step.trueBranch = trueEdge ? buildChain(trueEdge.targetNodeId) : [];
        step.falseBranch = falseEdge ? buildChain(falseEdge.targetNodeId) : [];
        result.push(step);
        break;
      }
      result.push(step);
      const nextEdge = outs.find((e) => e.sourcePort === 'next') || outs[0];
      curId = nextEdge?.targetNodeId;
    }
    return result;
  };

  const trigger =
    nodes.find((n) => n.category === 'trigger' && (incomingCount.get(n.id) || 0) === 0) ||
    nodes.find((n) => n.category === 'trigger') ||
    nodes[0];

  const mainChain = buildChain(trigger.id);

  // Preserve any disconnected legacy nodes cleanly at the end
  for (const n of nodes) {
    if (!visited.has(n.id)) {
      mainChain.push({
        id: n.id,
        category: n.category,
        kind: n.kind,
        title: n.title,
        description: n.description,
        enabled: n.enabled !== false,
        config: structuredClone(n.config || {}),
      });
    }
  }
  return mainChain;
}

export function getNormalizedWorkflowSteps(workflow: PluginWorkflowDocument): PluginWorkflowStep[] {
  if (Array.isArray(workflow.steps) && workflow.steps.length > 0) {
    return workflow.steps;
  }
  return graphToSteps(workflow.nodes || [], workflow.edges || []);
}

export function syncWorkflowWithSteps(
  workflow: PluginWorkflowDocument,
  steps: PluginWorkflowStep[]
): PluginWorkflowDocument {
  const { nodes, edges } = stepsToGraph(steps);
  return {
    ...workflow,
    schemaVersion: 2,
    steps,
    nodes,
    edges,
  };
}

/* ------------------------------------------------------------------ */
/* Permission & Validation Helpers                                    */
/* ------------------------------------------------------------------ */

export const WIDGET_ACTION_META: Record<
  VisualClickActionType,
  { label: string; description: string; requiredPermission?: ExtensionPermissionId; paramLabel?: string; paramPlaceholder?: string }
> = {
  none: { label: 'None', description: 'No click action configured.' },
  notify: {
    label: 'Show Notification',
    description: 'Display a toast message inside the IDE.',
    requiredPermission: 'notification.show',
    paramLabel: 'Message',
    paramPlaceholder: 'Action completed! Count: {{count}}',
  },
  'increment-state': {
    label: 'Increment Counter',
    description: 'Adds +1 to a saved numeric state value.',
    requiredPermission: 'storage.write',
    paramLabel: 'State Key',
    paramPlaceholder: 'count',
  },
  'save-data': {
    label: 'Save Data',
    description: 'Saves current widget value into private extension storage.',
    requiredPermission: 'storage.write',
    paramLabel: 'Storage Key',
    paramPlaceholder: 'savedNote',
  },
  'update-widget': {
    label: 'Update Widget',
    description: 'Updates a widget state key with a new value.',
    requiredPermission: 'widget.register',
    paramLabel: 'State Key',
    paramPlaceholder: 'status',
  },
  'switch-tab': {
    label: 'Switch Tab',
    description: 'Switches a Tabs component to a selected tab name.',
    paramLabel: 'Tab Name',
    paramPlaceholder: 'Details',
  },
  'open-panel': {
    label: 'Open Panel',
    description: 'Displays a workspace panel notice to guide the user.',
    requiredPermission: 'notification.show',
    paramLabel: 'Panel Name',
    paramPlaceholder: 'Test Runner',
  },
  'update-component': {
    label: 'Update Component',
    description: 'Updates a target component text or state value dynamically.',
    requiredPermission: 'widget.register',
    paramLabel: 'New Value',
    paramPlaceholder: 'Updated!',
  },
  'run-code': {
    label: 'Run Active C++ Code',
    description: 'Triggers compilation and execution of the active editor file.',
    requiredPermission: 'execution.run',
  },
  'insert-snippet': {
    label: 'Insert Snippet to Editor',
    description: 'Inserts C++ code at the cursor in the active editor.',
    requiredPermission: 'editor.write',
    paramLabel: 'Code Snippet',
    paramPlaceholder: 'ios::sync_with_stdio(false);',
  },
  'emit-port': {
    label: 'Send Event',
    description: 'Emits widget state across a Connection Studio output port.',
    requiredPermission: 'widget.connect',
    paramLabel: 'Port ID',
    paramPlaceholder: 'output',
  },
  'open-modal': {
    label: 'Open Modal',
    description: 'Opens this widget modal dialog inside the sandbox.',
  },
  'custom-handler': {
    label: 'Call Custom JS Handler',
    description: 'Advanced: runs a named JavaScript handler from Code Mode.',
    paramLabel: 'Handler Name',
    paramPlaceholder: 'myHandler',
  },
};

export function detectRequiredPermissionsForWidget(doc: VisualBuilderDocument): ExtensionPermissionId[] {
  const perms = new Set<ExtensionPermissionId>(['widget.register']);
  const walk = (nodes: VisualNode[]) => {
    for (const n of nodes) {
      const action = n.events?.onClickAction;
      if (action) {
        const req = WIDGET_ACTION_META[action]?.requiredPermission;
        if (req) perms.add(req);
      }
      const binding = n.events?.binding;
      if (binding?.source === 'editor-code') perms.add('editor.read');
      if (binding?.source === 'active-file') perms.add('file.read');
      if (binding?.source === 'execution-result') perms.add('execution.run');
      if (binding?.source === 'theme-token') perms.add('theme.read');
      if (binding?.source === 'connection-port') perms.add('widget.connect');
      if (n.children) walk(n.children);
    }
  };
  walk(doc.nodes || []);
  return Array.from(perms);
}

export function detectRequiredPermissionsForWorkflow(workflow: PluginWorkflowDocument): ExtensionPermissionId[] {
  const perms = new Set<ExtensionPermissionId>();
  for (const n of workflow.nodes || []) {
    if (n.enabled === false) continue;
    const desc = getPluginBlockDescriptor(n.kind);
    if (desc.requiredPermission) perms.add(desc.requiredPermission);
  }
  const walkSteps = (steps: PluginWorkflowStep[]) => {
    for (const s of steps) {
      if (s.enabled === false) continue;
      const desc = getPluginBlockDescriptor(s.kind);
      if (desc.requiredPermission) perms.add(desc.requiredPermission);
      if (s.trueBranch) walkSteps(s.trueBranch);
      if (s.falseBranch) walkSteps(s.falseBranch);
    }
  };
  if (workflow.steps) walkSteps(workflow.steps);
  return Array.from(perms);
}

export interface StudioValidationNote {
  id: string;
  severity: 'error' | 'warning';
  message: string;
  targetId?: string;
}

export function validateWidgetBindingCompatibility(
  node: VisualNode
): StudioValidationNote | null {
  const b = node.events?.binding;
  if (!b || b.source === 'none') return null;
  if (node.type === 'progress' || node.type === 'slider') {
    if (b.expectedType && b.expectedType !== 'number' && b.expectedType !== 'any' && b.format !== 'length') {
      return {
        id: `bind-mismatch-${node.id}`,
        severity: 'warning',
        targetId: node.id,
        message: `"${node.label}" expects a number value, but binding type is "${b.expectedType}". Choose format "Length" or switch source.`,
      };
    }
  }
  if (node.type === 'checkbox' || node.type === 'toggle') {
    if (b.expectedType && b.expectedType !== 'boolean' && b.expectedType !== 'any') {
      return {
        id: `bind-bool-${node.id}`,
        severity: 'warning',
        targetId: node.id,
        message: `"${node.label}" works best with a true/false value, not "${b.expectedType}".`,
      };
    }
  }
  return null;
}

export function validatePluginStep(step: PluginWorkflowStep): StudioValidationNote[] {
  const notes: StudioValidationNote[] = [];
  if (!step.enabled) return notes;

  if (step.kind === 'network.http-request') {
    const url = String(step.config.url || '').trim();
    if (!url) {
      notes.push({ id: `step-url-${step.id}`, severity: 'error', targetId: step.id, message: `"${step.title}" needs an HTTPS URL.` });
    } else if (!url.startsWith('https://')) {
      notes.push({ id: `step-https-${step.id}`, severity: 'error', targetId: step.id, message: `"${step.title}" must use https://.` });
    }
  }
  if (step.kind === 'api.read-file' || step.kind === 'api.write-file') {
    if (!String(step.config.fileName || '').trim()) {
      notes.push({ id: `step-file-${step.id}`, severity: 'warning', targetId: step.id, message: `"${step.title}" is missing a file name.` });
    }
  }
  if (step.kind === 'output.notification' || step.kind === 'api.show-notification') {
    if (!String(step.config.message || '').trim()) {
      notes.push({ id: `step-msg-${step.id}`, severity: 'warning', targetId: step.id, message: `"${step.title}" has an empty notification message.` });
    }
  }
  if (step.kind === 'api.insert-text') {
    if (!String(step.config.text || '').trim()) {
      notes.push({ id: `step-text-${step.id}`, severity: 'warning', targetId: step.id, message: `"${step.title}" has no text to insert.` });
    }
  }
  if (step.kind === 'logic.if-else' || step.kind === 'logic.condition') {
    const op = String(step.config.operator || 'contains');
    if (op !== 'is-empty' && op !== 'non-empty' && String(step.config.value ?? '').trim() === '') {
      notes.push({ id: `step-cond-${step.id}`, severity: 'warning', targetId: step.id, message: `"${step.title}" has no comparison value set.` });
    }
  }
  return notes;
}
