import { OFFICIAL_THEMES } from '../data/themes';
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

export const YUZU_CODE_ONLY_START = '// @yuzu-code-only:start';
export const YUZU_CODE_ONLY_END = '// @yuzu-code-only:end';

export function extractCodeOnlyBlock(source: string): string {
  const startIdx = source.indexOf(YUZU_CODE_ONLY_START);
  const endIdx = source.indexOf(YUZU_CODE_ONLY_END);
  if (startIdx >= 0 && endIdx > startIdx) {
    return source
      .slice(startIdx + YUZU_CODE_ONLY_START.length, endIdx)
      .replace(/^\r?\n/, '')
      .replace(/\r?\n$/, '');
  }
  return '';
}

export function generateWidgetSourceFromVisual(
  doc: VisualBuilderDocument,
  manifest: ExtensionManifest,
  prevFileContent?: string
): string {
  const nodesJson = JSON.stringify(doc.nodes, null, 2);
  const initialStateJson = JSON.stringify(doc.initialState || {}, null, 2);
  const customBlock =
    (doc.codeOnlyBody || '').trim() ||
    `// Custom widget logic preserved cleanly between @yuzu-code-only markers\nyuzu.onMount(function () {\n  yuzu.log('Mounted ${manifest.displayName}');\n});`;

  // Preserve any user-authored code placed below @yuzu-code-only:end
  let trailingCustomCode = '';
  if (prevFileContent) {
    const endIdx = prevFileContent.indexOf(YUZU_CODE_ONLY_END);
    if (endIdx >= 0) {
      const afterEnd = prevFileContent.slice(endIdx + YUZU_CODE_ONLY_END.length).trim();
      if (afterEnd) {
        trailingCustomCode = `\n\n${afterEnd}`;
      }
    }
  }

  return `/**
 * YuzuCode Widget Extension: ${manifest.displayName} (${manifest.id})
 * Mode: ${doc.mode}
 */
export const widgetSchema = {
  rootLayout: ${JSON.stringify(doc.rootLayout)},
  initialState: ${initialStateJson},
  nodes: ${nodesJson}
};

${YUZU_CODE_ONLY_START}
${customBlock}
${YUZU_CODE_ONLY_END}${trailingCustomCode}
`;
}

export function parseVisualCodeSync(
  source: string,
  prevDoc: VisualBuilderDocument
): { nextDoc: VisualBuilderDocument; syncedNodes: boolean } {
  const extractedBlock = extractCodeOnlyBlock(source);
  const nextCodeOnly = extractedBlock !== '' || source.includes(YUZU_CODE_ONLY_START) ? extractedBlock : prevDoc.codeOnlyBody;
  let nextNodes = prevDoc.nodes;
  let nextRootLayout = prevDoc.rootLayout;
  let nextInitialState = prevDoc.initialState;
  let syncedNodes = false;

  const nodesMatch = source.match(/nodes\s*:\s*(\[[\s\S]*?\])\s*\n\};/);
  if (nodesMatch) {
    try {
      const parsed = JSON.parse(nodesMatch[1]);
      if (Array.isArray(parsed)) {
        nextNodes = parsed;
        syncedNodes = true;
      }
    } catch {
      // Preserve previous visual AST when user edits code arbitrarily
    }
  }

  const layoutMatch = source.match(/rootLayout\s*:\s*"(stack|vstack|hstack|grid|flex)"/);
  if (layoutMatch) {
    nextRootLayout = layoutMatch[1] as VisualBuilderDocument['rootLayout'];
  }

  const stateMatch = source.match(/initialState\s*:\s*(\{[\s\S]*?\}),\s*\n\s*nodes\s*:/);
  if (stateMatch) {
    try {
      const parsedState = JSON.parse(stateMatch[1]);
      if (parsedState && typeof parsedState === 'object') {
        nextInitialState = parsedState;
      }
    } catch {
      // Preserve previous initialState
    }
  }

  return {
    nextDoc: {
      ...prevDoc,
      nodes: nextNodes,
      rootLayout: nextRootLayout,
      initialState: nextInitialState,
      codeOnlyBody: nextCodeOnly,
    },
    syncedNodes,
  };
}

export function generatePluginSourceFromWorkflow(doc: PluginWorkflowDocument, manifest: ExtensionManifest): string {
  const workflowJson = JSON.stringify({ nodes: doc.nodes, edges: doc.edges }, null, 2);
  const customBody =
    (doc.codeOnlyBody || '').trim() ||
    `// Custom plugin handlers preserved cleanly between @yuzu-code-only markers\nyuzu.command.register('${manifest.id}.hello', 'Run ${manifest.displayName}', async function () {\n  await yuzu.notification.show('ok', '${manifest.displayName} executed!');\n});`;

  return `/**
 * YuzuCode Plugin Extension: ${manifest.displayName} (${manifest.id})
 */
export const pluginWorkflow = ${workflowJson};

${YUZU_CODE_ONLY_START}
${customBody}
${YUZU_CODE_ONLY_END}
`;
}

export function createThemeStudioDocFromBase(tone: 'light' | 'dark' | 'colorful' = 'light'): ThemeStudioDocument {
  const base =
    tone === 'dark'
      ? OFFICIAL_THEMES[1]
      : tone === 'colorful'
      ? OFFICIAL_THEMES[2]
      : OFFICIAL_THEMES[0];

  return {
    baseTone: tone,
    colors: { ...base.colors },
    typography: {
      uiFontFamily: "'DM Sans', system-ui, sans-serif",
      monoFontFamily: "'JetBrains Mono', monospace",
      uiFontSize: 13,
      codeFontSize: 13,
      lineHeight: 1.5,
    },
    spacing: {
      panelGap: 0,
      contentPadding: 12,
      controlHeight: 30,
    },
    borders: {
      radius: 4,
      controlRadius: 4,
      borderWidth: 1,
    },
    shadows: {
      level: 'sm',
      panelShadow: '0 1px 2px rgba(0, 0, 0, 0.06)',
      elevatedShadow: '0 10px 24px rgba(0, 0, 0, 0.16)',
    },
    components: {
      buttonBg: base.colors.accent,
      buttonText: base.colors.accentText,
      inputBg: base.colors.background,
      inputBorder: base.colors.border,
      menuBg: base.colors.surface,
      modalBg: base.colors.surface,
      widgetHeaderBg: base.colors.headerBg,
      widgetCardBg: base.colors.surface,
    },
    customTokens: {},
  };
}

export interface StarterTemplateOption {
  id: string;
  kind: ExtensionKind;
  title: string;
  description: string;
  build: (authorName: string, authorHandle?: string, authorUid?: string) => ExtensionDevProject;
}

function makeSlugSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
}

export const EXTENSION_STARTER_TEMPLATES: StarterTemplateOption[] = [
  {
    id: 'widget-visual-counter',
    kind: 'widget',
    title: 'Interactive Counter & Problem Checklist',
    description: 'Visual + Hybrid widget with counter, state storage, and IDE notifications.',
    build: (authorName, authorHandle, authorUid) => {
      const suffix = makeSlugSuffix();
      const id = `widget.yuzu.practice-tracker-${suffix}`;
      const manifest: ExtensionManifest = {
        id,
        name: `practice-tracker-${suffix}`,
        displayName: 'Practice Tracker Widget',
        kind: 'widget',
        version: '1.0.0',
        sdkVersion: YUZU_SDK_VERSION,
        yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
        description: 'Tracks solved test iterations and quick contest reminders inside any workspace panel.',
        author: authorName || 'Yuzu Developer',
        authorHandle,
        authorUid,
        icon: 'CheckSquare',
        category: 'Competitive Programming',
        tags: ['widget', 'tracker', 'visual'],
        license: 'MIT',
        entry: 'widget.js',
        permissions: ['widget.register', 'storage.read', 'storage.write', 'notification.show', 'theme.read'],
        dependencies: {},
        widget: {
          defaultColSpan: 6,
          defaultRowSpan: 6,
          minColSpan: 4,
          minRowSpan: 4,
          resizable: true,
          supportsTabs: true,
          ports: [
            { portId: 'on-solve', name: 'Solve Event Out', direction: 'output', dataType: 'event', description: 'Emits when solved counter increments' },
          ],
          settingsSchema: [
            { key: 'goal', label: 'Daily Goal', type: 'number', defaultValue: 5 },
          ],
        },
      };

      const visualWidget: VisualBuilderDocument = {
        version: 3,
        mode: 'hybrid',
        rootLayout: 'vstack',
        initialState: { solvedCount: 0, note: 'Check edge cases (n = 1)' },
        codeOnlyBody: `yuzu.onMount(async function () {\n  const saved = await yuzu.storage.get('solvedCount');\n  if (typeof saved === 'number') {\n    yuzu.widget.setState({ solvedCount: saved });\n  }\n});`,
        variables: [
          {
            id: 'var_goal',
            name: 'dailyGoal',
            type: 'integer',
            initialValue: 10,
            description: 'Target accepted problems per practice session',
            scope: 'widget',
          },
          {
            id: 'var_last_msg',
            name: 'lastNotice',
            type: 'string',
            initialValue: 'Session active',
            description: 'Local helper message',
            scope: 'local',
          },
        ],
        states: [
          { id: 'st_solved', key: 'solvedCount', type: 'integer', initialValue: 0, persisted: true, emitChangeEvent: true, description: 'Solved counter' },
          { id: 'st_note', key: 'note', type: 'string', initialValue: 'Check edge cases (n = 1)', persisted: true, emitChangeEvent: false, description: 'Practice memo' },
        ],
        dataSources: [
          {
            id: 'ds_sample_checklist',
            name: 'checklistItems',
            kind: 'json',
            autoLoad: true,
            description: 'Default competitive programming checklist',
            config: {
              jsonText: '["Read constraints carefully", "Test n=1 and max bounds", "Verify integer overflow (long long)"]',
            },
            transforms: [],
          },
        ],
        behavior: {
          nodes: [
            {
              id: 'bn_evt_click',
              category: 'event',
              kind: 'event.onClick',
              title: 'On Mark AC Click',
              x: 40,
              y: 60,
              config: { targetComponentId: 'node_btn_inc' },
            },
            {
              id: 'bn_act_notify',
              category: 'action',
              kind: 'action.showNotification',
              title: 'Notify Progress',
              x: 310,
              y: 60,
              config: { kind: 'ok', message: 'Solved updated: {{solvedCount}}' },
            },
          ],
          edges: [
            { id: 'be_1', sourceNodeId: 'bn_evt_click', sourcePort: 'out', targetNodeId: 'bn_act_notify', targetPort: 'in' },
          ],
          groups: [],
          annotations: [
            { id: 'ba_1', text: 'Click "+1 Accepted Problem" in Preview or trigger from Debugger', x: 40, y: 170, width: 320 },
          ],
        },
        nodes: [
          {
            id: 'node_header',
            type: 'text',
            label: 'Header Title',
            props: { text: 'Contest Practice Tracker', tone: 'default' },
            style: { fontSize: '14px', fontWeight: '700' },
            events: {},
          },
          {
            id: 'node_badge',
            type: 'badge',
            label: 'Status Badge',
            props: { text: 'Live Session', tone: 'accent' },
            style: {},
            events: {},
          },
          {
            id: 'node_progress',
            type: 'progress',
            label: 'Session Progress',
            props: { progressValue: 40, stateKey: 'solvedCount', max: 10 },
            style: {},
            events: {},
          },
          {
            id: 'node_btn_inc',
            type: 'button',
            label: 'Mark AC Button',
            props: { text: '+1 Accepted Problem', tone: 'accent' },
            style: {},
            events: {
              onClickAction: 'increment-state',
              actionParam: 'solvedCount',
              behaviorTriggers: { onClick: 'bn_evt_click' },
            },
          },
          {
            id: 'node_note',
            type: 'textarea',
            label: 'Quick Reminder',
            props: { placeholder: 'Corner cases, time complexity notes...', stateKey: 'note' },
            style: {},
            events: { onChangeStateKey: 'note' },
          },
        ],
      };

      const files: Record<string, ExtensionFileEntry> = {
        'manifest.json': { path: 'manifest.json', content: JSON.stringify(manifest, null, 2), language: 'json', updatedAt: Date.now() },
        'widget.js': { path: 'widget.js', content: generateWidgetSourceFromVisual(visualWidget, manifest), language: 'javascript', updatedAt: Date.now() },
        'visual-widget.json': { path: 'visual-widget.json', content: JSON.stringify(visualWidget, null, 2), language: 'json', updatedAt: Date.now() },
        'styles.css': { path: 'styles.css', content: '/* Custom widget stylesheet */\n.yuzu-ext-root { font-family: inherit; }\n', language: 'css', updatedAt: Date.now() },
        'README.md': { path: 'README.md', content: `# ${manifest.displayName}\n\nBuilt with YuzuCode Widget Studio.\n`, language: 'markdown', updatedAt: Date.now() },
      };

      return {
        id: manifest.id,
        kind: 'widget',
        manifest,
        files,
        visualWidget,
        publishStatus: 'draft',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    },
  },
  {
    id: 'widget-blank',
    kind: 'widget',
    title: 'Blank Widget (Start from Scratch)',
    description: 'Clean empty canvas ready for custom components, data bindings, and behavior flows.',
    build: (authorName, authorHandle, authorUid) => {
      const suffix = makeSlugSuffix();
      const id = `widget.yuzu.custom-${suffix}`;
      const manifest: ExtensionManifest = {
        id,
        name: `custom-widget-${suffix}`,
        displayName: 'Untitled Widget',
        kind: 'widget',
        version: '1.0.0',
        sdkVersion: YUZU_SDK_VERSION,
        yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
        description: 'Custom YuzuCode widget built with Widget Studio 3.0.',
        author: authorName || 'Yuzu Developer',
        authorHandle,
        authorUid,
        icon: 'Boxes',
        category: 'Utilities',
        tags: ['widget', 'custom'],
        license: 'MIT',
        entry: 'widget.js',
        permissions: ['widget.register', 'notification.show', 'theme.read'],
        dependencies: {},
        widget: {
          defaultColSpan: 6,
          defaultRowSpan: 6,
          minColSpan: 3,
          minRowSpan: 3,
          resizable: true,
          supportsTabs: true,
          ports: [],
        },
      };
      const visualWidget: VisualBuilderDocument = {
        version: 3,
        mode: 'hybrid',
        rootLayout: 'vstack',
        initialState: {},
        codeOnlyBody: `yuzu.onMount(function () {\n  yuzu.log('Widget ready');\n});`,
        nodes: [],
        variables: [],
        states: [],
        dataSources: [],
        behavior: { nodes: [], edges: [], groups: [], annotations: [] },
      };
      const files: Record<string, ExtensionFileEntry> = {
        'manifest.json': { path: 'manifest.json', content: JSON.stringify(manifest, null, 2), language: 'json', updatedAt: Date.now() },
        'widget.js': { path: 'widget.js', content: generateWidgetSourceFromVisual(visualWidget, manifest), language: 'javascript', updatedAt: Date.now() },
        'visual-widget.json': { path: 'visual-widget.json', content: JSON.stringify(visualWidget, null, 2), language: 'json', updatedAt: Date.now() },
        'styles.css': { path: 'styles.css', content: '/* Custom widget stylesheet */\n', language: 'css', updatedAt: Date.now() },
        'README.md': { path: 'README.md', content: `# ${manifest.displayName}\n\nBuilt with YuzuCode Widget Studio.\n`, language: 'markdown', updatedAt: Date.now() },
      };
      return {
        id: manifest.id,
        kind: 'widget',
        manifest,
        files,
        visualWidget,
        publishStatus: 'draft',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    },
  },
  {
    id: 'widget-code-analyzer',
    kind: 'widget',
    title: 'C++ Line & Complexity Telemetry (Code Mode)',
    description: 'Reads active C++ editor code in real time and summarizes loops, includes, and line metrics.',
    build: (authorName, authorHandle, authorUid) => {
      const suffix = makeSlugSuffix();
      const id = `widget.yuzu.cpp-metrics-${suffix}`;
      const manifest: ExtensionManifest = {
        id,
        name: `cpp-metrics-${suffix}`,
        displayName: 'C++ Metrics Inspector',
        kind: 'widget',
        version: '1.0.0',
        sdkVersion: YUZU_SDK_VERSION,
        yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
        description: 'Inspects active editor source lines, loop nesting hints, and fast I/O usage.',
        author: authorName || 'Yuzu Developer',
        authorHandle,
        authorUid,
        icon: 'Activity',
        category: 'Editor & Code',
        tags: ['cpp', 'metrics', 'inspector'],
        license: 'MIT',
        entry: 'widget.js',
        permissions: ['editor.read', 'notification.show', 'widget.register', 'theme.read'],
        dependencies: {},
        widget: {
          defaultColSpan: 6,
          defaultRowSpan: 6,
          minColSpan: 4,
          minRowSpan: 4,
          resizable: true,
          supportsTabs: true,
        },
      };

      const visualWidget: VisualBuilderDocument = {
        version: 1,
        mode: 'code',
        rootLayout: 'stack',
        initialState: { lines: 0, loops: 0, fastIo: false },
        codeOnlyBody: `async function analyzeActiveEditor() {\n  const code = await yuzu.editor.getCode();\n  const lines = code ? code.split('\\n').length : 0;\n  const loops = (code.match(/\\b(for|while)\\s*\\(/g) || []).length;\n  const fastIo = code.includes('tie(nullptr)') || code.includes('ios::sync_with_stdio');\n  yuzu.widget.setState({ lines, loops, fastIo });\n}\n\nyuzu.onMount(analyzeActiveEditor);\nyuzu.editor.onChange(analyzeActiveEditor);`,
        nodes: [
          {
            id: 'node_title',
            type: 'text',
            label: 'Title',
            props: { text: 'C++ Live Code Metrics' },
            style: { fontSize: '13px', fontWeight: '700' },
            events: {},
          },
          {
            id: 'node_table',
            type: 'table',
            label: 'Metrics Table',
            props: {
              headers: ['Metric', 'Key'],
              rows: [
                ['Source Lines', '{{lines}}'],
                ['Loops Detected', '{{loops}}'],
                ['Fast I/O Enabled', '{{fastIo}}'],
              ],
            },
            style: {},
            events: {},
          },
          {
            id: 'node_refresh',
            type: 'button',
            label: 'Refresh Analysis',
            props: { text: 'Analyze Active Editor', tone: 'accent' },
            style: {},
            events: { onClickAction: 'custom-handler', customHandlerName: 'analyzeActiveEditor' },
          },
        ],
      };

      const files: Record<string, ExtensionFileEntry> = {
        'manifest.json': { path: 'manifest.json', content: JSON.stringify(manifest, null, 2), language: 'json', updatedAt: Date.now() },
        'widget.js': { path: 'widget.js', content: generateWidgetSourceFromVisual(visualWidget, manifest), language: 'javascript', updatedAt: Date.now() },
        'README.md': { path: 'README.md', content: `# ${manifest.displayName}\n\nLive C++ metrics inspector.\n`, language: 'markdown', updatedAt: Date.now() },
      };

      return {
        id: manifest.id,
        kind: 'widget',
        manifest,
        files,
        visualWidget,
        publishStatus: 'draft',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    },
  },
  {
    id: 'plugin-workflow-autorun',
    kind: 'plugin',
    title: 'Pre-Submit Audit & Auto-Run Workflow',
    description: 'Node workflow checking active C++ code, notifying warnings, and registering a Command Palette action.',
    build: (authorName, authorHandle, authorUid) => {
      const suffix = makeSlugSuffix();
      const id = `plugin.yuzu.presubmit-audit-${suffix}`;
      const manifest: ExtensionManifest = {
        id,
        name: `presubmit-audit-${suffix}`,
        displayName: 'Pre-Submit C++ Audit',
        kind: 'plugin',
        version: '1.0.0',
        sdkVersion: YUZU_SDK_VERSION,
        yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
        description: 'Audits active C++ code for debug leftovers and adds a quick Command Palette verification run.',
        author: authorName || 'Yuzu Developer',
        authorHandle,
        authorUid,
        icon: 'Zap',
        category: 'Automation',
        tags: ['plugin', 'workflow', 'linter'],
        license: 'MIT',
        entry: 'plugin.js',
        permissions: ['editor.read', 'file.read', 'execution.run', 'command.register', 'notification.show'],
        dependencies: {},
        plugin: {
          activationEvents: ['onStartup', 'onCommand'],
          commands: [
            { id: `${id}.audit`, title: 'Run Pre-Submit C++ Audit', description: 'Check code and notify status' },
          ],
        },
      };

      const pluginWorkflow: PluginWorkflowDocument = {
        version: 1,
        mode: 'hybrid',
        nodes: [
          { id: 't1', category: 'trigger', kind: 'trigger.manual', title: 'Manual / Command Trigger', x: 60, y: 80, config: { commandId: `${id}.audit` } },
          { id: 'a1', category: 'ide-api', kind: 'api.get-editor-content', title: 'Get Editor Content', x: 310, y: 80, config: { outputVar: 'code' } },
          { id: 'l1', category: 'logic', kind: 'logic.if-else', title: 'Check std::endl / Debug', x: 560, y: 80, config: { field: 'code', operator: 'contains', value: 'bits/stdc++.h' } },
          { id: 'o1', category: 'output', kind: 'output.notification', title: 'Show Audit Result', x: 820, y: 80, config: { kind: 'ok', message: 'Pre-submit audit completed cleanly!' } },
        ],
        edges: [
          { id: 'e1', sourceNodeId: 't1', sourcePort: 'next', targetNodeId: 'a1', targetPort: 'in' },
          { id: 'e2', sourceNodeId: 'a1', sourcePort: 'next', targetNodeId: 'l1', targetPort: 'in' },
          { id: 'e3', sourceNodeId: 'l1', sourcePort: 'true', targetNodeId: 'o1', targetPort: 'in' },
        ],
        codeOnlyBody: `yuzu.command.register('${id}.audit', 'Run Pre-Submit C++ Audit', async function () {\n  const code = await yuzu.editor.getCode();\n  const hasDebug = /\\bcerr\\b|\\bDEBUG\\b/.test(code || '');\n  if (hasDebug) {\n    await yuzu.notification.show('warn', 'Pre-submit notice: debug cerr/DEBUG found in active file.');\n  } else {\n    await yuzu.notification.show('ok', 'Pre-submit audit clean — ready to test!');\n  }\n});`,
      };

      const files: Record<string, ExtensionFileEntry> = {
        'manifest.json': { path: 'manifest.json', content: JSON.stringify(manifest, null, 2), language: 'json', updatedAt: Date.now() },
        'plugin.js': { path: 'plugin.js', content: generatePluginSourceFromWorkflow(pluginWorkflow, manifest), language: 'javascript', updatedAt: Date.now() },
        'README.md': { path: 'README.md', content: `# ${manifest.displayName}\n\nAutomation plugin built with Plugin Studio.\n`, language: 'markdown', updatedAt: Date.now() },
      };

      return {
        id: manifest.id,
        kind: 'plugin',
        manifest,
        files,
        pluginWorkflow,
        publishStatus: 'draft',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    },
  },
  {
    id: 'theme-studio-amber',
    kind: 'theme',
    title: 'Atelier Editorial Theme',
    description: 'Clean design-token theme editable visually via direct Live Preview element clicking or JSON.',
    build: (authorName, authorHandle, authorUid) => {
      const suffix = makeSlugSuffix();
      const id = `theme.yuzu.atelier-${suffix}`;
      const themeDoc = createThemeStudioDocFromBase('dark');
      const manifest: ExtensionManifest = {
        id,
        name: `atelier-${suffix}`,
        displayName: 'Yuzu Obsidian Amber',
        kind: 'theme',
        version: '1.0.0',
        sdkVersion: YUZU_SDK_VERSION,
        yuzuVersion: `^${YUZU_ATELIER_VERSION}`,
        description: 'Custom YuzuCode theme with balanced contrast, warm amber accents, and crisp syntax colors.',
        author: authorName || 'Yuzu Designer',
        authorHandle,
        authorUid,
        icon: 'Palette',
        category: 'Dark Themes',
        tags: ['theme', 'dark', 'amber'],
        license: 'MIT',
        entry: 'theme.json',
        permissions: ['theme.read'],
        dependencies: {},
        theme: {
          tone: 'dark',
          colors: themeDoc.colors,
          tokens: themeDoc,
        },
      };

      const files: Record<string, ExtensionFileEntry> = {
        'manifest.json': { path: 'manifest.json', content: JSON.stringify(manifest, null, 2), language: 'json', updatedAt: Date.now() },
        'theme.json': { path: 'theme.json', content: JSON.stringify(themeDoc, null, 2), language: 'json', updatedAt: Date.now() },
        'README.md': { path: 'README.md', content: `# ${manifest.displayName}\n\nCreated in Theme Studio.\n`, language: 'markdown', updatedAt: Date.now() },
      };

      return {
        id: manifest.id,
        kind: 'theme',
        manifest,
        files,
        themeDoc,
        publishStatus: 'draft',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    },
  },
];
