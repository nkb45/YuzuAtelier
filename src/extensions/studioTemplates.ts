import { syncWorkflowWithSteps } from './studioConverters';
import type {
  PluginWorkflowDocument,
  VisualBuilderDocument,
} from './types';

export interface WidgetTemplatePreset {
  id: string;
  name: string;
  description: string;
  category: string;
  recommendedSize: { colSpan: number; rowSpan: number };
  buildDocument: () => VisualBuilderDocument;
}

export const WIDGET_TEMPLATE_PRESETS: WidgetTemplatePreset[] = [
  {
    id: 'blank',
    name: 'Blank Widget',
    description: 'Start fresh with an empty visual canvas.',
    category: 'Starter',
    recommendedSize: { colSpan: 6, rowSpan: 5 },
    buildDocument: () => ({
      version: 3,
      mode: 'visual',
      rootLayout: 'stack',
      initialState: {},
      codeOnlyBody: '',
      nodes: [],
    }),
  },
  {
    id: 'clock',
    name: 'Clock Widget',
    description: 'Clean digital clock readout with session label.',
    category: 'Productivity',
    recommendedSize: { colSpan: 5, rowSpan: 4 },
    buildDocument: () => ({
      version: 3,
      mode: 'visual',
      rootLayout: 'stack',
      initialState: { clockTime: '12:00:00', timezoneLabel: 'Local Time' },
      codeOnlyBody: `function updateClock() {\n  const now = new Date();\n  yuzu.widget.setState({ clockTime: now.toLocaleTimeString() });\n}\nyuzu.onMount(function () {\n  updateClock();\n  setInterval(updateClock, 1000);\n});`,
      nodes: [
        {
          id: 'clk_card',
          type: 'container',
          label: 'Clock Card',
          props: { text: 'Live Workspace Clock' },
          style: { padding: '14px', borderRadius: '8px', borderWidth: '1px', borderStyle: 'solid' },
          events: {},
          children: [
            {
              id: 'clk_badge',
              type: 'badge',
              label: 'Zone Badge',
              props: { text: '{{timezoneLabel}}', tone: 'accent' },
              style: {},
              events: {},
            },
            {
              id: 'clk_display',
              type: 'statistic',
              label: 'Current Time',
              props: { statLabel: 'Time', statValue: '{{clockTime}}', stateKey: 'clockTime' },
              style: { fontSize: '26px', fontWeight: '700' },
              events: {},
            },
          ],
        },
      ],
    }),
  },
  {
    id: 'timer',
    name: 'Timer Widget',
    description: 'Contest countdown / focus timer with quick controls.',
    category: 'Competitive Programming',
    recommendedSize: { colSpan: 6, rowSpan: 5 },
    buildDocument: () => ({
      version: 3,
      mode: 'visual',
      rootLayout: 'stack',
      initialState: { secondsLeft: 1800, displayTimer: '30:00', statusLabel: 'Ready' },
      codeOnlyBody: `yuzu.registerHandler('resetTimer', function () {\n  yuzu.widget.setState({ secondsLeft: 1800, displayTimer: '30:00', statusLabel: 'Reset' });\n});`,
      nodes: [
        {
          id: 'tmr_heading',
          type: 'text',
          label: 'Timer Heading',
          props: { text: 'Focus Timer' },
          style: { fontSize: '18px', fontWeight: '700' },
          events: {},
        },
        {
          id: 'tmr_val',
          type: 'statistic',
          label: 'Remaining Time',
          props: { statLabel: 'Remaining', statValue: '{{displayTimer}}', statDelta: 'min' },
          style: { fontSize: '24px', fontWeight: '700' },
          events: {},
        },
        {
          id: 'tmr_prog',
          type: 'progress',
          label: 'Session Progress',
          props: { progressValue: 50, max: 100 },
          style: {},
          events: {},
        },
        {
          id: 'tmr_row',
          type: 'hstack',
          label: 'Timer Controls',
          props: {},
          style: { gap: '8px' },
          events: {},
          children: [
            {
              id: 'tmr_start',
              type: 'button',
              label: 'Start Notice',
              props: { text: 'Start Session', tone: 'accent' },
              style: { flexGrow: 1 },
              events: { onClickAction: 'notify', actionParam: 'Timer session started!' },
            },
            {
              id: 'tmr_reset',
              type: 'button',
              label: 'Reset',
              props: { text: 'Reset', tone: 'default' },
              style: {},
              events: { onClickAction: 'custom-handler', customHandlerName: 'resetTimer' },
            },
          ],
        },
      ],
    }),
  },
  {
    id: 'notes',
    name: 'Notes Widget',
    description: 'Simple scratchpad with quick save confirmation.',
    category: 'Productivity',
    recommendedSize: { colSpan: 6, rowSpan: 6 },
    buildDocument: () => ({
      version: 3,
      mode: 'visual',
      rootLayout: 'stack',
      initialState: { noteText: 'Check boundary cases (N = 0, N = 1).' },
      codeOnlyBody: '',
      nodes: [
        {
          id: 'nt_head',
          type: 'text',
          label: 'Notes Title',
          props: { text: 'Quick Scratchpad' },
          style: { fontSize: '16px', fontWeight: '700' },
          events: {},
        },
        {
          id: 'nt_area',
          type: 'textarea',
          label: 'Notes Field',
          props: { placeholder: 'Write observations, formulas, or edge cases...', stateKey: 'noteText' },
          style: { minHeight: '110px' },
          events: { onChangeStateKey: 'noteText' },
        },
        {
          id: 'nt_save',
          type: 'button',
          label: 'Save Note',
          props: { text: 'Save Note', tone: 'accent' },
          style: {},
          events: { onClickAction: 'notify', actionParam: 'Scratchpad note updated.' },
        },
      ],
    }),
  },
  {
    id: 'counter',
    name: 'Counter Widget',
    description: 'Interactive counter with live value display and progress.',
    category: 'Starter',
    recommendedSize: { colSpan: 5, rowSpan: 5 },
    buildDocument: () => ({
      version: 3,
      mode: 'visual',
      rootLayout: 'stack',
      initialState: { count: 0 },
      codeOnlyBody: '',
      nodes: [
        {
          id: 'cnt_head',
          type: 'text',
          label: 'Title',
          props: { text: 'Accepted Counter' },
          style: { fontSize: '16px', fontWeight: '700' },
          events: {},
        },
        {
          id: 'cnt_val',
          type: 'statistic',
          label: 'Solved Count',
          props: { statLabel: 'Solved Today', statValue: '{{count}}', statDelta: 'problems', stateKey: 'count' },
          style: { fontSize: '28px', fontWeight: '700' },
          events: {},
        },
        {
          id: 'cnt_prog',
          type: 'progress',
          label: 'Goal Bar',
          props: { stateKey: 'count', progressValue: 0, max: 10 },
          style: {},
          events: {},
        },
        {
          id: 'cnt_btn',
          type: 'button',
          label: 'Increment',
          props: { text: '+1 Add Solved', tone: 'accent' },
          style: {},
          events: { onClickAction: 'increment-state', actionParam: 'count' },
        },
      ],
    }),
  },
  {
    id: 'statistics',
    name: 'Statistics Widget',
    description: 'Side-by-side KPI cards for tracking key metrics.',
    category: 'Data',
    recommendedSize: { colSpan: 8, rowSpan: 5 },
    buildDocument: () => ({
      version: 3,
      mode: 'visual',
      rootLayout: 'stack',
      initialState: { solved: 18, streak: 7, accuracy: 92 },
      codeOnlyBody: '',
      nodes: [
        {
          id: 'st_head',
          type: 'text',
          label: 'Header',
          props: { text: 'Practice Overview' },
          style: { fontSize: '16px', fontWeight: '700' },
          events: {},
        },
        {
          id: 'st_grid',
          type: 'grid',
          label: 'Metrics Grid',
          props: {},
          style: { columns: 2, gap: '8px' },
          events: {},
          children: [
            {
              id: 'st_m1',
              type: 'statistic',
              label: 'Solved',
              props: { statLabel: 'Solved', statValue: '{{solved}}', stateKey: 'solved' },
              style: { fontSize: '22px', fontWeight: '700' },
              events: {},
            },
            {
              id: 'st_m2',
              type: 'statistic',
              label: 'Streak',
              props: { statLabel: 'Streak', statValue: '{{streak}}', statDelta: 'days', stateKey: 'streak' },
              style: { fontSize: '22px', fontWeight: '700' },
              events: {},
            },
          ],
        },
        {
          id: 'st_prog',
          type: 'progress',
          label: 'Accuracy Bar',
          props: { progressValue: 92, max: 100 },
          style: {},
          events: {},
        },
      ],
    }),
  },
  {
    id: 'data-table',
    name: 'Data Table Widget',
    description: 'Structured table for test results, complexity, or checklists.',
    category: 'Data',
    recommendedSize: { colSpan: 8, rowSpan: 6 },
    buildDocument: () => ({
      version: 3,
      mode: 'visual',
      rootLayout: 'stack',
      initialState: {},
      codeOnlyBody: '',
      nodes: [
        {
          id: 'dt_head',
          type: 'text',
          label: 'Table Title',
          props: { text: 'Complexity Reference' },
          style: { fontSize: '16px', fontWeight: '700' },
          events: {},
        },
        {
          id: 'dt_table',
          type: 'table',
          label: 'Reference Table',
          props: {
            headers: ['Constraint N', 'Target Complexity', 'Typical Algorithm'],
            rows: [
              ['N ≤ 20', 'O(2^N)', 'Bitmask DP / Backtracking'],
              ['N ≤ 10^5', 'O(N log N)', 'Sort / Segment Tree'],
              ['N ≤ 10^6', 'O(N)', 'Two Pointers / Prefix Sum'],
            ],
          },
          style: {},
          events: {},
        },
      ],
    }),
  },
  {
    id: 'chart',
    name: 'Chart Widget',
    description: 'Visual bar chart with caption and refresh button.',
    category: 'Data',
    recommendedSize: { colSpan: 7, rowSpan: 6 },
    buildDocument: () => ({
      version: 3,
      mode: 'visual',
      rootLayout: 'stack',
      initialState: {},
      codeOnlyBody: '',
      nodes: [
        {
          id: 'ch_head',
          type: 'text',
          label: 'Chart Title',
          props: { text: 'Weekly Practice Activity' },
          style: { fontSize: '16px', fontWeight: '700' },
          events: {},
        },
        {
          id: 'ch_bar',
          type: 'chart',
          label: 'Bar Chart',
          props: {
            chartValues: [3, 5, 2, 7, 6, 4, 8],
            chartLabels: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
          },
          style: {},
          events: {},
        },
        {
          id: 'ch_note',
          type: 'text',
          label: 'Caption',
          props: { text: 'Number of problems solved per day' },
          style: { fontSize: '11px', opacity: 0.75 },
          events: {},
        },
      ],
    }),
  },
  {
    id: 'dashboard',
    name: 'Custom Dashboard Widget',
    description: 'Multi-section layout with tabs, metrics, chart, and checklist.',
    category: 'Layout',
    recommendedSize: { colSpan: 10, rowSpan: 8 },
    buildDocument: () => ({
      version: 3,
      mode: 'visual',
      rootLayout: 'stack',
      initialState: { solved: 4, toggleFocus: true },
      codeOnlyBody: '',
      nodes: [
        {
          id: 'db_row',
          type: 'hstack',
          label: 'Header Row',
          props: {},
          style: { justify: 'between', align: 'center' },
          events: {},
          children: [
            {
              id: 'db_title',
              type: 'text',
              label: 'Dashboard Title',
              props: { text: 'Contest Dashboard' },
              style: { fontSize: '18px', fontWeight: '700' },
              events: {},
            },
            {
              id: 'db_badge',
              type: 'badge',
              label: 'Mode Badge',
              props: { text: 'Active', tone: 'accent' },
              style: {},
              events: {},
            },
          ],
        },
        {
          id: 'db_tabs',
          type: 'tabs',
          label: 'Dashboard Tabs',
          props: { tabsList: ['Overview', 'Checklist'] },
          style: {},
          events: {},
          children: [
            {
              id: 'db_chart',
              type: 'chart',
              label: 'Progress Chart',
              props: { chartValues: [30, 50, 70, 60, 90], chartLabels: ['A', 'B', 'C', 'D', 'E'] },
              style: {},
              events: {},
            },
            {
              id: 'db_toggle',
              type: 'toggle',
              label: 'Focus Mode Toggle',
              props: { text: 'Enable distraction-free mode', stateKey: 'toggleFocus', defaultValue: true },
              style: {},
              events: { onChangeStateKey: 'toggleFocus' },
            },
          ],
        },
        {
          id: 'db_btn',
          type: 'button',
          label: 'Run Quick Check',
          props: { text: 'Run Active C++ Code', tone: 'accent' },
          style: {},
          events: { onClickAction: 'run-code' },
        },
      ],
    }),
  },
];

export interface PluginTemplatePreset {
  id: string;
  name: string;
  description: string;
  buildWorkflow: () => PluginWorkflowDocument;
}

export const PLUGIN_TEMPLATE_PRESETS: PluginTemplatePreset[] = [
  {
    id: 'plugin-blank',
    name: 'Blank Workflow',
    description: 'Start with a manual trigger and build step by step.',
    buildWorkflow: () =>
      syncWorkflowWithSteps(
        {
          version: 1,
          mode: 'visual',
          nodes: [],
          edges: [],
          codeOnlyBody: '',
        },
        [
          {
            id: 'step_trigger',
            category: 'trigger',
            kind: 'trigger.manual',
            title: 'Manual Trigger',
            description: 'Starts when you click Test Run or run the command.',
            enabled: true,
            config: { commandId: 'workflow.run', title: 'Run Workflow' },
          },
        ]
      ),
  },
  {
    id: 'plugin-audit',
    name: 'Pre-Submit Code Audit',
    description: 'Checks active C++ code for debug prints and notifies you.',
    buildWorkflow: () =>
      syncWorkflowWithSteps(
        {
          version: 1,
          mode: 'visual',
          nodes: [],
          edges: [],
          codeOnlyBody: '',
        },
        [
          {
            id: 'step_t1',
            category: 'trigger',
            kind: 'trigger.manual',
            title: 'Manual Trigger',
            description: 'Run on demand before submitting.',
            enabled: true,
            config: { commandId: 'audit.run', title: 'Audit Active Code' },
          },
          {
            id: 'step_get',
            category: 'ide-api',
            kind: 'api.get-editor-content',
            title: 'Get Editor Content',
            description: 'Reads the active C++ file.',
            enabled: true,
            config: { outputVar: 'code' },
          },
          {
            id: 'step_cond',
            category: 'logic',
            kind: 'logic.if-else',
            title: 'Contains DEBUG / cerr?',
            description: 'Checks for leftover debug statements.',
            enabled: true,
            config: {
              field: 'code',
              operator: 'contains',
              value: 'DEBUG',
              logicMode: 'OR',
              rules: [{ id: 'r_cerr', field: 'code', operator: 'contains', value: 'cerr' }],
            },
            trueBranch: [
              {
                id: 'step_warn',
                category: 'output',
                kind: 'output.notification',
                title: 'Warn Leftover Debug',
                enabled: true,
                config: { kind: 'warn', message: 'Debug output detected in your code!' },
              },
            ],
            falseBranch: [
              {
                id: 'step_ok',
                category: 'output',
                kind: 'output.notification',
                title: 'Confirm Clean',
                enabled: true,
                config: { kind: 'ok', message: 'No debug statements found. Ready to submit!' },
              },
            ],
          },
        ]
      ),
  },
  {
    id: 'plugin-autorun',
    name: 'Auto-Run & Report',
    description: 'Runs your C++ code and notifies when execution completes.',
    buildWorkflow: () =>
      syncWorkflowWithSteps(
        {
          version: 1,
          mode: 'visual',
          nodes: [],
          edges: [],
          codeOnlyBody: '',
        },
        [
          {
            id: 'ar_t1',
            category: 'trigger',
            kind: 'trigger.file-opened',
            title: 'File Opened',
            description: 'Starts when a file is opened.',
            enabled: true,
            config: { activationEvent: 'onFileOpen' },
          },
          {
            id: 'ar_run',
            category: 'ide-api',
            kind: 'api.execute-code',
            title: 'Run Code',
            enabled: true,
            config: {},
          },
          {
            id: 'ar_notify',
            category: 'output',
            kind: 'output.notification',
            title: 'Notify Status',
            enabled: true,
            config: { kind: 'ok', message: 'Run finished!' },
          },
        ]
      ),
  },
  {
    id: 'plugin-snippet',
    name: 'Quick Notification Helper',
    description: 'Displays a quick pre-contest reminder notification from a button.',
    buildWorkflow: () =>
      syncWorkflowWithSteps(
        {
          version: 1,
          mode: 'visual',
          nodes: [],
          edges: [],
          codeOnlyBody: '',
        },
        [
          {
            id: 'sn_t1',
            category: 'trigger',
            kind: 'trigger.button-click',
            title: 'Button Clicked',
            enabled: true,
            config: { commandId: 'reminder.fastio', title: 'Fast I/O Reminder' },
          },
          {
            id: 'sn_done',
            category: 'output',
            kind: 'output.notification',
            title: 'Show Reminder',
            enabled: true,
            config: { kind: 'ok', message: 'Tip: Use ios::sync_with_stdio(false); cin.tie(nullptr);' },
          },
        ]
      ),
  },
];
