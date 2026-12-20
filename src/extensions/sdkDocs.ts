export const YUZU_SDK_DTS = `// YuzuCode Extension SDK v1.0.0 Type Definitions

export type ExtensionPermission =
  | 'editor.read'
  | 'editor.write'
  | 'file.read'
  | 'file.write'
  | 'execution.run'
  | 'storage.read'
  | 'storage.write'
  | 'network.request'
  | 'widget.register'
  | 'widget.connect'
  | 'notification.show'
  | 'command.register'
  | 'theme.read';

export interface YuzuProjectFile {
  id: string;
  name: string;
  content: string;
  updatedAt: number;
}

export interface YuzuExecutionResult {
  statusDescription: string;
  stdout: string;
  stderr: string;
  compileOutput: string;
  executionTimeMs: number;
  memoryUsageKb: number;
  exitCode: number | null;
}

export interface YuzuThemeTokens {
  themeId: string;
  name: string;
  tone: 'light' | 'dark' | 'colorful';
  colors: Record<string, string>;
}

export interface YuzuSDK {
  readonly extensionId: string;
  readonly permissions: ReadonlyArray<ExtensionPermission>;

  onMount(handler: () => void | Promise<void>): void;
  log(message: string, detail?: unknown): void;

  editor: {
    getCode(): Promise<string>;
    setCode(nextCode: string): Promise<void>;
    getSelection(): Promise<{ from: number; to: number; text: string }>;
    insertText(text: string): Promise<void>;
    onChange(listener: (code: string) => void): () => void;
  };

  file: {
    listFiles(): Promise<Array<{ id: string; name: string; updatedAt: number }>>;
    getActiveFile(): Promise<YuzuProjectFile | null>;
    readFile(fileIdOrName: string): Promise<string | null>;
    writeFile(fileIdOrName: string, content: string): Promise<void>;
    createFile(name: string, content?: string): Promise<string>;
  };

  execution: {
    run(stdinOverride?: string): Promise<YuzuExecutionResult | null>;
    compile(): Promise<YuzuExecutionResult | null>;
    runTests(): Promise<{ passed: number; total: number }>;
    getLastResult(): Promise<YuzuExecutionResult | null>;
  };

  command: {
    register(id: string, title: string, handler: () => void | Promise<void>): Promise<void>;
    execute(id: string): Promise<void>;
  };

  widget: {
    setTitle(title: string): Promise<void>;
    setState(patch: Record<string, unknown>): Promise<void>;
    getState(): Promise<Record<string, unknown>>;
    emitPort(portId: string, payload: unknown): Promise<void>;
    onPortInput(portId: string, handler: (payload: unknown) => void): () => void;
  };

  storage: {
    get<T = unknown>(key: string): Promise<T | null>;
    set(key: string, value: unknown): Promise<void>;
    remove(key: string): Promise<void>;
    keys(): Promise<string[]>;
  };

  notification: {
    show(kind: 'ok' | 'err' | 'warn', message: string): Promise<void>;
  };

  theme: {
    getCurrentTokens(): Promise<YuzuThemeTokens>;
    onThemeChange(listener: (tokens: YuzuThemeTokens) => void): () => void;
  };

  network: {
    fetch(
      url: string,
      options?: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; headers?: Record<string, string>; body?: string }
    ): Promise<{ status: number; ok: boolean; body: string }>;
  };

  event: {
    on(
      eventName:
        | 'editor.changed'
        | 'file.opened'
        | 'file.saved'
        | 'execution.completed'
        | 'execution.failed'
        | 'theme.changed',
      handler: (payload: unknown) => void
    ): () => void;
  };
}

declare const yuzu: YuzuSDK;
`;

export interface DocArticle {
  id: string;
  title: string;
  summary: string;
  sections: Array<{ heading: string; body: string; code?: string }>;
}

export const DEVELOPER_DOCS: DocArticle[] = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    summary: 'Overview of YuzuCode Extension Platform, project kinds, and workspace workflow.',
    sections: [
      {
        heading: 'Three Extension Types',
        body: 'YuzuCode supports Widgets (dockable panels inside the 24-column grid), Plugins (commands, automation workflows, linters, event hooks), and Themes (full design token palettes). Every extension shares a unified manifest, permission system, validator, and ZIP package format.',
      },
      {
        heading: 'Quick Creation Flow',
        body: 'Create a project from My Extensions or a Studio, build visually or edit code directly, click Validate & Preview with Hot Reload, install locally to test in the live IDE, and export as .yuzuext.zip or publish to the Community Marketplace.',
      },
    ],
  },
  {
    id: 'widget-sdk',
    title: 'Widget SDK Documentation',
    summary: 'Build custom dockable widgets with persistent state, Connection Studio ports, and responsive grid sizes.',
    sections: [
      {
        heading: 'Lifecycle & State',
        body: 'Widgets run inside a strict opaque-origin sandbox iframe. Use yuzu.onMount() to hydrate stored state from yuzu.storage and call yuzu.widget.setState() to update Visual/Hybrid components reactively.',
        code: `yuzu.onMount(async () => {\n  const count = await yuzu.storage.get('count');\n  if (typeof count === 'number') await yuzu.widget.setState({ count });\n});`,
      },
      {
        heading: 'Connection Studio Ports',
        body: 'Declare input and output ports in manifest.widget.ports, then call yuzu.widget.emitPort(portId, payload) or subscribe via yuzu.widget.onPortInput(portId, fn).',
      },
    ],
  },
  {
    id: 'plugin-sdk',
    title: 'Plugin SDK Documentation',
    summary: 'Register Command Palette commands, react to IDE events, run compiler actions, and automate workflows.',
    sections: [
      {
        heading: 'Commands & Events',
        body: 'Plugins activate on startup or declared activation events. Register commands with yuzu.command.register() so users can trigger them via Ctrl+K or the Command Palette.',
        code: `yuzu.command.register('plugin.my.formatHint', 'Check Fast I/O', async () => {\n  const code = await yuzu.editor.getCode();\n  await yuzu.notification.show('ok', \`Checked \${code.length} chars\`);\n});`,
      },
    ],
  },
  {
    id: 'theme-sdk',
    title: 'Theme SDK Documentation',
    summary: 'Design custom light, dark, and colorful themes with full color, typography, spacing, border, and shadow tokens.',
    sections: [
      {
        heading: 'Token Architecture',
        body: 'Themes extend core ThemeColors (background, surface, border, text, accent, editorBg, terminalBg, syntax tokens) plus Studio component tokens. Installing or applying a theme never overrides user layout presets.',
      },
    ],
  },
  {
    id: 'api-reference',
    title: 'API Reference',
    summary: 'Complete namespace guide for yuzu.editor, file, execution, command, widget, storage, notification, theme, network, and event.',
    sections: [
      {
        heading: 'Bridged RPC Methods',
        body: 'All SDK methods are asynchronous Promises routed across a validated postMessage bridge. Every call checks both manifest.permissions and the user\'s active permission grants before reaching the IDE.',
      },
    ],
  },
  {
    id: 'manifest-reference',
    title: 'Manifest Reference',
    summary: 'Schema rules for manifest.json shared across Widgets, Plugins, and Themes.',
    sections: [
      {
        heading: 'Required Fields',
        body: 'Every package requires id (lowercase dot/dash slug), name, displayName, kind ("widget" | "plugin" | "theme"), version (Semver e.g. 1.0.0), sdkVersion, yuzuVersion, author, entry, and permissions array.',
      },
    ],
  },
  {
    id: 'permission-reference',
    title: 'Permission Reference',
    summary: 'Least-privilege permission scopes and user review controls.',
    sections: [
      {
        heading: 'Available Permissions',
        body: 'Declare only the permissions your extension uses: editor.read, editor.write, file.read, file.write, execution.run, storage.read, storage.write, network.request, widget.register, widget.connect, notification.show, command.register, theme.read.',
      },
    ],
  },
  {
    id: 'runtime-docs',
    title: 'Runtime Documentation',
    summary: 'Sandboxed execution model, CSP constraints, timeout protection, and error isolation.',
    sections: [
      {
        heading: 'Sandbox & Isolation',
        body: 'Custom widget code executes inside <iframe sandbox="allow-scripts"> without allow-same-origin, paired with Content-Security-Policy default-src \'none\'. Extensions cannot read parent cookies, IndexedDB, localStorage, or Firebase credentials.',
      },
    ],
  },
  {
    id: 'visual-builder-guide',
    title: 'Visual Builder Guide',
    summary: 'Using YuzuCode Widget Studio 3.0 (Design, Behavior, Data, Responsive, Preview, Code, Debugger), Plugin Node Workflow Canvas, and Theme Studio.',
    sections: [
      {
        heading: 'Widget, Plugin, and Theme Builders',
        body: 'Drag from 42 UI components from the left library, adjust props/styles in the Inspector, wire 57 Behavior nodes with live step debugging, configure scoped data & pipelines, or click live IDE preview surfaces in Theme Studio to jump directly to the corresponding color token.',
      },
    ],
  },
  {
    id: 'code-builder-guide',
    title: 'Code Builder & Hybrid Mode Guide',
    summary: 'Safely combining GUI editing with custom JavaScript using @yuzu-code-only markers.',
    sections: [
      {
        heading: 'Non-Destructive Hybrid Sync',
        body: 'In Hybrid Mode, Visual Builder updates regenerate only the widgetSchema block while keeping everything between // @yuzu-code-only:start and // @yuzu-code-only:end untouched.',
      },
    ],
  },
  {
    id: 'publishing-guide',
    title: 'Publishing Guide',
    summary: 'Packaging, validation, semver bumping, changelog notes, Firestore ownership, and Marketplace updates.',
    sections: [
      {
        heading: 'Pre-Publish Checklist',
        body: 'Sign in with a verified account, run Validator until zero Error/Critical issues remain, review dependencies and changelog, then publish directly from Publishing Dashboard. Updates increment semver and preserve older snapshots for rollback.',
      },
    ],
  },
  {
    id: 'example-projects',
    title: 'Example Projects',
    summary: 'Built-in starter blueprints included inside Developer Hub.',
    sections: [
      {
        heading: 'Included Starters',
        body: 'Open Practice Tracker (Hybrid Widget), C++ Metrics Inspector (Code Widget), Pre-Submit C++ Audit (Node Workflow + Command Plugin), and Atelier Obsidian Amber (Theme) directly from Overview or My Extensions.',
      },
    ],
  },
  {
    id: 'troubleshooting',
    title: 'Troubleshooting',
    summary: 'Resolving permission denials, ZIP import errors, dependency conflicts, and sandbox timeouts.',
    sections: [
      {
        heading: 'Common Diagnostics',
        body: 'If an API call rejects with PERMISSION_DENIED, verify the permission is both declared in manifest.json and enabled in Marketplace -> Installed -> Permissions. For ZIP import errors, confirm manifest.json sits at the archive root and no paths use "..".',
      },
    ],
  },
];
