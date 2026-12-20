import { generatePluginSourceFromWorkflow, generateWidgetSourceFromVisual } from './templates';
import {
  ExtensionDevProject,
  ExtensionFileEntry,
  ExtensionKind,
  ExtensionManifest,
  PluginWorkflowDocument,
  ThemeStudioDocument,
  VisualBuilderDocument,
  YUZU_ATELIER_VERSION,
  YUZU_SDK_VERSION,
} from './types';

export interface OfficialExtensionPackage {
  extensionId: string;
  kind: ExtensionKind;
  manifest: ExtensionManifest;
  files: Record<string, ExtensionFileEntry>;
  visualWidget?: VisualBuilderDocument;
  pluginWorkflow?: PluginWorkflowDocument;
  themeDoc?: ThemeStudioDocument;
  featured?: boolean;
  createdAt: string;
  updatedAt: string;
  changelog: string;
}

const BASE_TS = Date.parse('2026-03-10T00:00:00.000Z');

function makeFile(
  path: string,
  content: string,
  language: ExtensionFileEntry['language']
): ExtensionFileEntry {
  return { path, content, language, updatedAt: BASE_TS };
}

function buildOfficialWidget(params: {
  id: string;
  name: string;
  displayName: string;
  description: string;
  longDescription: string;
  icon: string;
  category: string;
  tags: string[];
  permissions: ExtensionManifest['permissions'];
  defaultColSpan: number;
  defaultRowSpan: number;
  visualWidget: VisualBuilderDocument;
  featured?: boolean;
  readme: string;
  changelog: string;
  ports?: NonNullable<ExtensionManifest['widget']>['ports'];
}): OfficialExtensionPackage {
  const manifest: ExtensionManifest = {
    id: params.id,
    name: params.name,
    displayName: params.displayName,
    kind: 'widget',
    version: '1.0.0',
    sdkVersion: YUZU_SDK_VERSION,
    yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
    description: params.description,
    longDescription: params.longDescription,
    author: 'YuzuCode',
    icon: params.icon,
    category: params.category,
    tags: params.tags,
    license: 'MIT',
    entry: 'widget.js',
    permissions: params.permissions,
    dependencies: {},
    changelog: params.changelog,
    widget: {
      defaultColSpan: params.defaultColSpan,
      defaultRowSpan: params.defaultRowSpan,
      minColSpan: 4,
      minRowSpan: 4,
      resizable: true,
      supportsTabs: true,
      ports: params.ports || [],
    },
  };

  const widgetJs = generateWidgetSourceFromVisual(params.visualWidget, manifest);

  return {
    extensionId: manifest.id,
    kind: 'widget',
    manifest,
    visualWidget: params.visualWidget,
    featured: params.featured,
    createdAt: '2026-03-10',
    updatedAt: '2026-03-15',
    changelog: params.changelog,
    files: {
      'manifest.json': makeFile('manifest.json', JSON.stringify(manifest, null, 2), 'json'),
      'widget.js': makeFile('widget.js', widgetJs, 'javascript'),
      'visual-widget.json': makeFile(
        'visual-widget.json',
        JSON.stringify(params.visualWidget, null, 2),
        'json'
      ),
      'styles.css': makeFile(
        'styles.css',
        '/* Official YuzuCode widget stylesheet */\n.yuzu-ext-root { font-family: inherit; }\n',
        'css'
      ),
      'README.md': makeFile('README.md', params.readme, 'markdown'),
    },
  };
}

function buildOfficialPlugin(params: {
  id: string;
  name: string;
  displayName: string;
  description: string;
  longDescription: string;
  icon: string;
  category: string;
  tags: string[];
  permissions: ExtensionManifest['permissions'];
  commands: NonNullable<ExtensionManifest['plugin']>['commands'];
  activationEvents: NonNullable<ExtensionManifest['plugin']>['activationEvents'];
  pluginWorkflow: PluginWorkflowDocument;
  featured?: boolean;
  readme: string;
  changelog: string;
}): OfficialExtensionPackage {
  const manifest: ExtensionManifest = {
    id: params.id,
    name: params.name,
    displayName: params.displayName,
    kind: 'plugin',
    version: '1.0.0',
    sdkVersion: YUZU_SDK_VERSION,
    yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
    description: params.description,
    longDescription: params.longDescription,
    author: 'YuzuCode',
    icon: params.icon,
    category: params.category,
    tags: params.tags,
    license: 'MIT',
    entry: 'plugin.js',
    permissions: params.permissions,
    dependencies: {},
    changelog: params.changelog,
    plugin: {
      activationEvents: params.activationEvents,
      commands: params.commands,
    },
  };

  const pluginJs = generatePluginSourceFromWorkflow(params.pluginWorkflow, manifest);

  return {
    extensionId: manifest.id,
    kind: 'plugin',
    manifest,
    pluginWorkflow: params.pluginWorkflow,
    featured: params.featured,
    createdAt: '2026-03-10',
    updatedAt: '2026-03-15',
    changelog: params.changelog,
    files: {
      'manifest.json': makeFile('manifest.json', JSON.stringify(manifest, null, 2), 'json'),
      'plugin.js': makeFile('plugin.js', pluginJs, 'javascript'),
      'plugin-workflow.json': makeFile(
        'plugin-workflow.json',
        JSON.stringify(params.pluginWorkflow, null, 2),
        'json'
      ),
      'README.md': makeFile('README.md', params.readme, 'markdown'),
    },
  };
}

export const OFFICIAL_EXTENSION_PACKAGES: OfficialExtensionPackage[] = [
  /* ---------------------------------------------------------------- */
  /* Official Extension Widgets (3)                                    */
  /* ---------------------------------------------------------------- */
  buildOfficialWidget({
    id: 'widget.yuzu.pomodoro-timer',
    name: 'pomodoro-timer',
    displayName: 'Pomodoro Focus Timer',
    description:
      'A 25/5 Pomodoro focus timer for competitive programming and study, with persisted session counts and completion notifications.',
    longDescription:
      'An official YuzuCode focus timer widget.\n\n- Switch between 25-minute Focus and 5-minute Break modes in one click\n- Built-in Start / Pause / Reset controls and progress bar\n- Automatically saves completed sessions in extension storage\n- Sends an IDE notification when a session ends\n\nFork it into Developer Hub to customize the durations to your workflow.',
    icon: 'Timer',
    category: 'Utilities',
    tags: ['official', 'timer', 'focus', 'pomodoro', 'productivity'],
    permissions: ['widget.register', 'storage.read', 'storage.write', 'notification.show', 'theme.read'],
    defaultColSpan: 6,
    defaultRowSpan: 6,
    featured: true,
    changelog: 'v1.0.0 — Initial release (25/5 mode toggle, session counter persistence, completion notifications)',
    readme: '# Pomodoro Focus Timer\n\n25-minute focus / 5-minute break countdown timer with persisted session counter and IDE completion notifications.\n',
    visualWidget: {
      version: 3,
      mode: 'hybrid',
      rootLayout: 'vstack',
      initialState: {
        modeLabel: 'Focus (25 min)',
        timeText: '25:00',
        remainingSec: 1500,
        totalSec: 1500,
        progressPct: 100,
        runningLabel: 'Idle',
        completedSessions: 0,
      },
      variables: [],
      states: [
        {
          id: 'st_pomodoro_sessions',
          key: 'completedSessions',
          type: 'integer',
          initialValue: 0,
          persisted: true,
          emitChangeEvent: false,
          description: 'Total completed focus sessions',
        },
      ],
      dataSources: [],
      behavior: { nodes: [], edges: [], groups: [], annotations: [] },
      codeOnlyBody: `var timerHandle = null;
var isRunning = false;
var isFocusMode = true;
var remainingSec = 1500;
var totalSec = 1500;
var completedSessions = 0;

function formatClock(sec) {
  var m = Math.floor(sec / 60);
  var s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

function pushTimerState() {
  var pct = totalSec > 0 ? Math.round((remainingSec / totalSec) * 100) : 0;
  yuzu.widget.setState({
    modeLabel: isFocusMode ? 'Focus (25 min)' : 'Break (5 min)',
    timeText: formatClock(remainingSec),
    remainingSec: remainingSec,
    totalSec: totalSec,
    progressPct: Math.max(0, Math.min(100, pct)),
    runningLabel: isRunning ? 'Running' : (remainingSec === 0 ? 'Done' : 'Paused'),
    completedSessions: completedSessions
  });
}

function stopInterval() {
  if (timerHandle !== null) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
  isRunning = false;
}

yuzu.registerHandler('togglePomodoro', function () {
  if (isRunning) {
    stopInterval();
    pushTimerState();
    return;
  }
  if (remainingSec <= 0) {
    remainingSec = totalSec;
  }
  isRunning = true;
  pushTimerState();
  timerHandle = setInterval(function () {
    remainingSec = Math.max(0, remainingSec - 1);
    if (remainingSec === 0) {
      stopInterval();
      if (isFocusMode) {
        completedSessions += 1;
        yuzu.storage.set('completedSessions', completedSessions).catch(function () {});
        yuzu.notification.show('ok', 'Pomodoro focus session finished! Take a 5-minute break.').catch(function () {});
      } else {
        yuzu.notification.show('ok', 'Break finished! Ready for the next focus block.').catch(function () {});
      }
    }
    pushTimerState();
  }, 1000);
});

yuzu.registerHandler('resetPomodoro', function () {
  stopInterval();
  remainingSec = totalSec;
  pushTimerState();
});

yuzu.registerHandler('switchPomodoroMode', function () {
  stopInterval();
  isFocusMode = !isFocusMode;
  totalSec = isFocusMode ? 1500 : 300;
  remainingSec = totalSec;
  pushTimerState();
});

yuzu.onMount(async function () {
  try {
    var saved = await yuzu.storage.get('completedSessions');
    if (typeof saved === 'number' && saved >= 0) {
      completedSessions = saved;
    }
  } catch (e) {}
  pushTimerState();
});`,
      nodes: [
        {
          id: 'pm_title',
          type: 'text',
          label: 'Mode Title',
          props: { text: '{{modeLabel}}' },
          style: { fontSize: '12px', fontWeight: '600', color: 'var(--yuzu-text-muted)' },
          events: {},
        },
        {
          id: 'pm_clock',
          type: 'statistic',
          label: 'Countdown',
          props: {
            statLabel: '{{runningLabel}}',
            statValue: '{{timeText}}',
            statDelta: 'Completed sessions: {{completedSessions}}',
          },
          style: { textAlign: 'center' },
          events: {},
        },
        {
          id: 'pm_prog',
          type: 'progress',
          label: 'Remaining Progress',
          props: { stateKey: 'progressPct', progressValue: 100, max: 100 },
          style: {},
          events: {},
        },
        {
          id: 'pm_btn_start',
          type: 'button',
          label: 'Start / Pause',
          props: { text: 'Start / Pause', tone: 'accent' },
          style: {},
          events: { onClickAction: 'custom-handler', customHandlerName: 'togglePomodoro' },
        },
        {
          id: 'pm_btn_reset',
          type: 'button',
          label: 'Reset',
          props: { text: 'Reset Timer' },
          style: {},
          events: { onClickAction: 'custom-handler', customHandlerName: 'resetPomodoro' },
        },
        {
          id: 'pm_btn_switch',
          type: 'button',
          label: 'Switch Mode',
          props: { text: 'Switch Focus / Break' },
          style: {},
          events: { onClickAction: 'custom-handler', customHandlerName: 'switchPomodoroMode' },
        },
      ],
    },
  }),

  buildOfficialWidget({
    id: 'widget.yuzu.complexity-guide',
    name: 'complexity-guide',
    displayName: 'Big-O Complexity Guide',
    description:
      'Enter constraint N to instantly estimate safe time complexity bounds (~10⁸ ops/sec) with a built-in cheat sheet.',
    longDescription:
      'An official reference widget for estimating viable algorithms from AtCoder or Codeforces constraints.\n\n- Enter N and click Estimate to see the recommended complexity bound and common algorithms\n- Always-visible reference table covering N ≤ 10 through N ≤ 10⁷\n- Zero external requests; works instantly offline',
    icon: 'Gauge',
    category: 'Competitive Programming',
    tags: ['official', 'complexity', 'big-o', 'atcoder', 'algorithm'],
    permissions: ['widget.register', 'theme.read'],
    defaultColSpan: 7,
    defaultRowSpan: 7,
    featured: true,
    changelog: 'v1.0.0 — Initial release (N constraint estimator & standard Big-O table)',
    readme: '# Big-O Complexity Guide\n\nEstimate safe time complexity bounds from constraint size `N` (~10^8 ops/sec) during contests.\n',
    visualWidget: {
      version: 3,
      mode: 'hybrid',
      rootLayout: 'vstack',
      initialState: {
        inputN: '200000',
        recommendation: 'O(N log N)',
        examples: 'Sort, Dijkstra, Segment Tree, Binary Search',
      },
      variables: [],
      states: [],
      dataSources: [],
      behavior: { nodes: [], edges: [], groups: [], annotations: [] },
      codeOnlyBody: `function computeComplexity(raw) {
  var n = Number(String(raw || '').replace(/[^0-9.eE+]/g, ''));
  if (!isFinite(n) || n <= 0) {
    return { rec: 'Enter N > 0', ex: 'Example: 100, 5000, 200000, 1e9' };
  }
  if (n <= 10) return { rec: 'O(N!) or O(2^N * N)', ex: 'next_permutation, Bitmask DP' };
  if (n <= 20) return { rec: 'O(2^N * N)', ex: 'Bitmask DP, Meet-in-the-middle' };
  if (n <= 500) return { rec: 'O(N^3)', ex: 'Floyd-Warshall, Interval DP, Matrix Mul' };
  if (n <= 5000) return { rec: 'O(N^2)', ex: '2D DP, All-pairs check, BFS per node' };
  if (n <= 300000) return { rec: 'O(N log N)', ex: 'Sort, SegTree, Fenwick, Dijkstra' };
  if (n <= 10000000) return { rec: 'O(N)', ex: 'Two pointers, Linear Sieve, Prefix Sum' };
  return { rec: 'O(log N) or O(1)', ex: 'Binary Search, ModPow, Math formula' };
}

yuzu.registerHandler('estimateComplexity', async function () {
  var st = await yuzu.widget.getState();
  var out = computeComplexity(st.inputN);
  yuzu.widget.setState({ recommendation: out.rec, examples: out.ex });
});`,
      nodes: [
        {
          id: 'bo_title',
          type: 'text',
          label: 'Heading',
          props: { text: 'Constraint to Time Complexity (~10^8 ops/s)' },
          style: { fontSize: '12px', fontWeight: '700' },
          events: {},
        },
        {
          id: 'bo_input',
          type: 'input',
          label: 'Constraint N',
          props: { stateKey: 'inputN', placeholder: 'Enter N (e.g., 200000 or 1e9)' },
          style: {},
          events: { onChangeStateKey: 'inputN' },
        },
        {
          id: 'bo_btn',
          type: 'button',
          label: 'Estimate Button',
          props: { text: 'Estimate Safe Complexity', tone: 'accent' },
          style: {},
          events: { onClickAction: 'custom-handler', customHandlerName: 'estimateComplexity' },
        },
        {
          id: 'bo_stat',
          type: 'statistic',
          label: 'Recommended',
          props: {
            statLabel: 'Recommended Upper Bound',
            statValue: '{{recommendation}}',
            statDelta: '{{examples}}',
          },
          style: {},
          events: {},
        },
        {
          id: 'bo_table',
          type: 'table',
          label: 'Cheat Sheet',
          props: {
            headers: ['Max N', 'Safe Big-O', 'Typical Approach'],
            rows: [
              ['10', 'O(N!)', 'Permutations'],
              ['20', 'O(2^N)', 'Bitmask / DFS'],
              ['500', 'O(N^3)', 'Floyd-Warshall'],
              ['5,000', 'O(N^2)', '2D DP / Loops'],
              ['2e5', 'O(N log N)', 'Sort / SegTree'],
              ['1e7', 'O(N)', 'Two Pointers'],
              ['1e9+', 'O(log N)', 'Math / BinSearch'],
            ],
          },
          style: {},
          events: {},
        },
      ],
    },
  }),

  buildOfficialWidget({
    id: 'widget.yuzu.cpp-code-metrics',
    name: 'cpp-code-metrics',
    displayName: 'C++ Live Code Metrics',
    description:
      'Measures lines, loop counts, #includes, long long usage, and fast I/O setup for the active C++ file in real time.',
    longDescription:
      'Automatically analyzes the active C++ buffer and displays key metrics at a glance.\n\n- Total lines and non-empty code lines\n- Count of for / while loops\n- #include count and Fast I/O (`sync_with_stdio` / `tie(nullptr)`) detection\n- `long long` usage check',
    icon: 'Activity',
    category: 'Editor & Code',
    tags: ['official', 'cpp', 'metrics', 'analyzer', 'code'],
    permissions: ['widget.register', 'editor.read', 'theme.read'],
    defaultColSpan: 6,
    defaultRowSpan: 6,
    changelog: 'v1.0.0 — Initial release (live C++ metrics analysis)',
    readme: '# C++ Live Code Metrics\n\nSummarizes lines, loops, includes, fast I/O, and 64-bit integer usage in the active editor buffer.\n',
    visualWidget: {
      version: 3,
      mode: 'hybrid',
      rootLayout: 'vstack',
      initialState: {
        totalLines: 0,
        codeLines: 0,
        loops: 0,
        includes: 0,
        fastIo: 'No',
        hasLongLong: 'No',
      },
      variables: [],
      states: [],
      dataSources: [],
      behavior: { nodes: [], edges: [], groups: [], annotations: [] },
      codeOnlyBody: `async function analyzeActiveCpp() {
  var code = await yuzu.editor.getCode();
  var text = typeof code === 'string' ? code : '';
  var rows = text ? text.split(/\\r?\\n/) : [];
  var nonEmpty = rows.filter(function (r) { return r.trim().length > 0; }).length;
  var loops = (text.match(/\\b(for|while)\\s*\\(/g) || []).length;
  var includes = (text.match(/^\\s*#include\\b/gm) || []).length;
  var fastIo = /sync_with_stdio|tie\\s*\\(\\s*(nullptr|0|NULL)\\s*\\)/.test(text) ? 'Enabled' : 'Not detected';
  var hasLongLong = /\\blong\\s+long\\b|\\bll\\b|\\bint64_t\\b/.test(text) ? 'Yes' : 'No';
  yuzu.widget.setState({
    totalLines: rows.length,
    codeLines: nonEmpty,
    loops: loops,
    includes: includes,
    fastIo: fastIo,
    hasLongLong: hasLongLong
  });
}

yuzu.registerHandler('refreshMetrics', analyzeActiveCpp);
yuzu.onMount(analyzeActiveCpp);
yuzu.editor.onChange(analyzeActiveCpp);`,
      nodes: [
        {
          id: 'cm_title',
          type: 'text',
          label: 'Heading',
          props: { text: 'Active C++ File Inspector' },
          style: { fontSize: '12px', fontWeight: '700' },
          events: {},
        },
        {
          id: 'cm_table',
          type: 'table',
          label: 'Metrics Summary',
          props: {
            headers: ['Metric', 'Value'],
            rows: [
              ['Total Lines', '{{totalLines}}'],
              ['Non-empty Lines', '{{codeLines}}'],
              ['for / while Loops', '{{loops}}'],
              ['#include Directives', '{{includes}}'],
              ['Fast I/O', '{{fastIo}}'],
              ['64-bit (long long)', '{{hasLongLong}}'],
            ],
          },
          style: {},
          events: {},
        },
        {
          id: 'cm_btn',
          type: 'button',
          label: 'Refresh Metrics',
          props: { text: 'Analyze Active Code', tone: 'accent' },
          style: {},
          events: { onClickAction: 'custom-handler', customHandlerName: 'refreshMetrics' },
        },
      ],
    },
  }),

  /* ---------------------------------------------------------------- */
  /* Official Extension Plugins (3)                                    */
  /* ---------------------------------------------------------------- */
  buildOfficialPlugin({
    id: 'plugin.yuzu.debug-guard',
    name: 'debug-guard',
    displayName: 'Pre-Submit Debug Guard',
    description:
      'Checks the active C++ file for leftover cerr debug output before submission and notifies you with the result.',
    longDescription:
      'An official workflow plugin that catches accidental `cerr` debug statements before submitting.\n\n- Run immediately from the Command Palette or the Marketplace Run button\n- Fork into Plugin Studio to add extra checks like `TODO` or `std::endl`',
    icon: 'ShieldAlert',
    category: 'Automation',
    tags: ['official', 'plugin', 'debug', 'cerr', 'competitive-programming'],
    permissions: ['editor.read', 'command.register', 'notification.show'],
    activationEvents: ['onStartup', 'onCommand'],
    featured: true,
    commands: [
      {
        id: 'plugin.yuzu.debug-guard.check',
        title: 'Check Active C++ for cerr Debug Output',
        description: 'Warn if cerr debug output remains in the active file.',
      },
    ],
    changelog: 'v1.0.0 — Initial release (pre-submit cerr detection workflow)',
    readme: '# Pre-Submit Debug Guard\n\nChecks the active C++ editor file for leftover `cerr` debug statements before submission.\n',
    pluginWorkflow: {
      version: 1,
      mode: 'hybrid',
      nodes: [
        {
          id: 'dg_t1',
          category: 'trigger',
          kind: 'trigger.manual',
          title: 'Run Debug Guard',
          x: 60,
          y: 120,
          config: { commandId: 'plugin.yuzu.debug-guard.check', title: 'Check for cerr' },
        },
        {
          id: 'dg_a1',
          category: 'ide-api',
          kind: 'api.get-editor-content',
          title: 'Read Active Code',
          x: 310,
          y: 120,
          config: { outputVar: 'code' },
        },
        {
          id: 'dg_l1',
          category: 'logic',
          kind: 'logic.if-else',
          title: 'Contains cerr?',
          x: 560,
          y: 120,
          config: { field: 'code', operator: 'contains', value: 'cerr' },
        },
        {
          id: 'dg_o_warn',
          category: 'output',
          kind: 'output.notification',
          title: 'Warn Leftover Debug',
          x: 840,
          y: 50,
          config: {
            kind: 'warn',
            message: 'Debug Guard: "cerr" was found in active file. Remove debug logs before submitting!',
          },
        },
        {
          id: 'dg_o_ok',
          category: 'output',
          kind: 'output.notification',
          title: 'Notify Clean',
          x: 840,
          y: 190,
          config: {
            kind: 'ok',
            message: 'Debug Guard: No "cerr" debug output detected. Ready to submit!',
          },
        },
      ],
      edges: [
        { id: 'dg_e1', sourceNodeId: 'dg_t1', sourcePort: 'next', targetNodeId: 'dg_a1', targetPort: 'in' },
        { id: 'dg_e2', sourceNodeId: 'dg_a1', sourcePort: 'next', targetNodeId: 'dg_l1', targetPort: 'in' },
        { id: 'dg_e3', sourceNodeId: 'dg_l1', sourcePort: 'true', targetNodeId: 'dg_o_warn', targetPort: 'in' },
        { id: 'dg_e4', sourceNodeId: 'dg_l1', sourcePort: 'false', targetNodeId: 'dg_o_ok', targetPort: 'in' },
      ],
      codeOnlyBody: `yuzu.command.register('plugin.yuzu.debug-guard.check', 'Check Active C++ for cerr Debug Output', async function () {
  var code = await yuzu.editor.getCode();
  if (/\\bcerr\\b/.test(code || '')) {
    await yuzu.notification.show('warn', 'Debug Guard: "cerr" found in active file.');
  } else {
    await yuzu.notification.show('ok', 'Debug Guard: Clean — no "cerr" found!');
  }
});`,
    },
  }),

  buildOfficialPlugin({
    id: 'plugin.yuzu.fast-io-check',
    name: 'fast-io-check',
    displayName: 'Fast I/O Auditor',
    description:
      'Automatically verifies whether the active C++ file configures fast I/O (sync_with_stdio).',
    longDescription:
      'Helps prevent TLE on large-input problems (such as N ≥ 2×10⁵) with a one-click fast I/O check.\n\n- Detects `sync_with_stdio` using workflow nodes\n- Reminds you with a warning notification when missing',
    icon: 'Zap',
    category: 'Competitive Programming',
    tags: ['official', 'plugin', 'fast-io', 'performance', 'cpp'],
    permissions: ['editor.read', 'command.register', 'notification.show'],
    activationEvents: ['onStartup', 'onCommand'],
    commands: [
      {
        id: 'plugin.yuzu.fast-io-check.audit',
        title: 'Audit C++ Fast I/O Setup',
        description: 'Check if sync_with_stdio is configured in the active file.',
      },
    ],
    changelog: 'v1.0.0 — Initial release (Fast I/O detection workflow)',
    readme: '# Fast I/O Auditor\n\nVerifies whether the active C++ file configures fast standard I/O (`sync_with_stdio`).\n',
    pluginWorkflow: {
      version: 1,
      mode: 'hybrid',
      nodes: [
        {
          id: 'fio_t1',
          category: 'trigger',
          kind: 'trigger.manual',
          title: 'Run Fast I/O Audit',
          x: 60,
          y: 120,
          config: { commandId: 'plugin.yuzu.fast-io-check.audit', title: 'Audit Fast I/O' },
        },
        {
          id: 'fio_a1',
          category: 'ide-api',
          kind: 'api.get-editor-content',
          title: 'Get Editor Code',
          x: 310,
          y: 120,
          config: { outputVar: 'code' },
        },
        {
          id: 'fio_l1',
          category: 'logic',
          kind: 'logic.if-else',
          title: 'Has sync_with_stdio?',
          x: 560,
          y: 120,
          config: { field: 'code', operator: 'contains', value: 'sync_with_stdio' },
        },
        {
          id: 'fio_o_ok',
          category: 'output',
          kind: 'output.notification',
          title: 'Fast I/O OK',
          x: 840,
          y: 50,
          config: {
            kind: 'ok',
            message: 'Fast I/O Auditor: sync_with_stdio is configured!',
          },
        },
        {
          id: 'fio_o_warn',
          category: 'output',
          kind: 'output.notification',
          title: 'Fast I/O Missing',
          x: 840,
          y: 190,
          config: {
            kind: 'warn',
            message: 'Fast I/O Auditor: sync_with_stdio not found. Add ios::sync_with_stdio(false); cin.tie(nullptr); for large input.',
          },
        },
      ],
      edges: [
        { id: 'fio_e1', sourceNodeId: 'fio_t1', sourcePort: 'next', targetNodeId: 'fio_a1', targetPort: 'in' },
        { id: 'fio_e2', sourceNodeId: 'fio_a1', sourcePort: 'next', targetNodeId: 'fio_l1', targetPort: 'in' },
        { id: 'fio_e3', sourceNodeId: 'fio_l1', sourcePort: 'true', targetNodeId: 'fio_o_ok', targetPort: 'in' },
        { id: 'fio_e4', sourceNodeId: 'fio_l1', sourcePort: 'false', targetNodeId: 'fio_o_warn', targetPort: 'in' },
      ],
      codeOnlyBody: `yuzu.command.register('plugin.yuzu.fast-io-check.audit', 'Audit C++ Fast I/O Setup', async function () {
  var code = await yuzu.editor.getCode();
  if ((code || '').includes('sync_with_stdio')) {
    await yuzu.notification.show('ok', 'Fast I/O is enabled in this file.');
  } else {
    await yuzu.notification.show('warn', 'Tip: Add ios::sync_with_stdio(false); cin.tie(nullptr);');
  }
});`,
    },
  }),

  buildOfficialPlugin({
    id: 'plugin.yuzu.run-and-notify',
    name: 'run-and-notify',
    displayName: 'Run & Notify Pipeline',
    description:
      'A simple automation plugin combining active C++ execution and a completion notification in one command.',
    longDescription:
      'An official starter plugin showcasing the core Plugin Studio flow (Trigger → Execute Code → Notification).\n\n- Execute the active file from the Run button or Command Palette and display a completion notification\n- Fork it to add file saving, branching, or custom steps for your own pipeline',
    icon: 'PlayCircle',
    category: 'Execution & Development',
    tags: ['official', 'plugin', 'execution', 'automation', 'starter'],
    permissions: ['execution.run', 'command.register', 'notification.show'],
    activationEvents: ['onStartup', 'onCommand'],
    commands: [
      {
        id: 'plugin.yuzu.run-and-notify.exec',
        title: 'Run Active File & Notify',
        description: 'Execute the active C++ file and show a completion notification.',
      },
    ],
    changelog: 'v1.0.0 — Initial release (run-and-notify automation pipeline)',
    readme: '# Run & Notify Pipeline\n\nRuns the active C++ file and triggers an IDE notification upon completion.\n',
    pluginWorkflow: {
      version: 1,
      mode: 'hybrid',
      nodes: [
        {
          id: 'rn_t1',
          category: 'trigger',
          kind: 'trigger.manual',
          title: 'Manual / Palette Run',
          x: 80,
          y: 120,
          config: { commandId: 'plugin.yuzu.run-and-notify.exec', title: 'Run & Notify' },
        },
        {
          id: 'rn_a1',
          category: 'ide-api',
          kind: 'api.execute-code',
          title: 'Execute Active C++',
          x: 360,
          y: 120,
          config: {},
        },
        {
          id: 'rn_o1',
          category: 'output',
          kind: 'output.notification',
          title: 'Completion Notice',
          x: 640,
          y: 120,
          config: {
            kind: 'ok',
            message: 'Run & Notify: Execution finished.',
          },
        },
      ],
      edges: [
        { id: 'rn_e1', sourceNodeId: 'rn_t1', sourcePort: 'next', targetNodeId: 'rn_a1', targetPort: 'in' },
        { id: 'rn_e2', sourceNodeId: 'rn_a1', sourcePort: 'next', targetNodeId: 'rn_o1', targetPort: 'in' },
      ],
      codeOnlyBody: `yuzu.command.register('plugin.yuzu.run-and-notify.exec', 'Run Active File & Notify', async function () {
  await yuzu.execution.run();
  await yuzu.notification.show('ok', 'Run & Notify: Execution finished.');
});`,
    },
  }),
];

export function buildDevProjectFromOfficialPackage(
  pkg: OfficialExtensionPackage,
  author: { displayName?: string | null; uid?: string; handle?: string }
): ExtensionDevProject {
  const suffix = Date.now().toString(36).slice(-5);
  const newId = `${pkg.kind}.fork.${suffix}`.slice(0, 60);
  const now = Date.now();
  return {
    id: newId,
    kind: pkg.kind,
    manifest: {
      ...structuredClone(pkg.manifest),
      id: newId,
      name: `${pkg.manifest.name}-remix-${suffix}`,
      displayName: `${pkg.manifest.displayName} (Remix)`.slice(0, 48),
      author: author.displayName || 'Creator',
      authorUid: author.uid,
      authorHandle: author.handle,
    },
    files: structuredClone(pkg.files),
    visualWidget: pkg.visualWidget ? structuredClone(pkg.visualWidget) : undefined,
    pluginWorkflow: pkg.pluginWorkflow ? structuredClone(pkg.pluginWorkflow) : undefined,
    themeDoc: pkg.themeDoc ? structuredClone(pkg.themeDoc) : undefined,
    publishStatus: 'draft',
    createdAt: now,
    updatedAt: now,
  };
}
