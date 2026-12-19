import type { ThemeColors, ThemeTone, WidgetCategory } from '../types';

export const YUZU_ATELIER_VERSION = '1.0.0';
export const YUZU_SDK_VERSION = '1.0.0';

export type ExtensionKind = 'widget' | 'plugin' | 'theme';

export type ExtensionPermissionId =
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

export interface ExtensionSettingField {
  key: string;
  label: string;
  type: 'string' | 'number' | 'boolean' | 'select' | 'color';
  defaultValue: string | number | boolean;
  description?: string;
  options?: string[];
}

export interface WidgetPortManifestSpec {
  portId: string;
  name: string;
  direction: 'input' | 'output';
  dataType: 'any' | 'string' | 'number' | 'boolean' | 'object' | 'array' | 'code' | 'file' | 'execution-result' | 'event';
  description?: string;
}

export interface WidgetManifestConfig {
  defaultColSpan: number;
  defaultRowSpan: number;
  minColSpan?: number;
  minRowSpan?: number;
  maxColSpan?: number;
  maxRowSpan?: number;
  resizable?: boolean;
  supportsTabs?: boolean;
  ports?: WidgetPortManifestSpec[];
  settingsSchema?: ExtensionSettingField[];
}

export interface PluginCommandContribution {
  id: string;
  title: string;
  description?: string;
  shortcut?: string;
}

export type PluginActivationEvent =
  | 'onStartup'
  | 'onEditorChange'
  | 'onFileOpen'
  | 'onFileSave'
  | 'onExecutionComplete'
  | 'onCommand';

export interface PluginManifestConfig {
  activationEvents: PluginActivationEvent[];
  commands?: PluginCommandContribution[];
  contributesWidgetIds?: string[];
  settingsSchema?: ExtensionSettingField[];
}

export interface ThemeStudioDocument {
  baseTone: ThemeTone;
  colors: ThemeColors;
  typography: {
    uiFontFamily: string;
    monoFontFamily: string;
    uiFontSize: number;
    codeFontSize: number;
    lineHeight: number;
  };
  spacing: {
    panelGap: number;
    contentPadding: number;
    controlHeight: number;
  };
  borders: {
    radius: number;
    controlRadius: number;
    borderWidth: number;
  };
  shadows: {
    level: 'none' | 'sm' | 'md';
    panelShadow: string;
    elevatedShadow: string;
  };
  components: {
    buttonBg: string;
    buttonText: string;
    inputBg: string;
    inputBorder: string;
    menuBg: string;
    modalBg: string;
    widgetHeaderBg: string;
    widgetCardBg: string;
  };
  customTokens: Record<string, string>;
}

export interface ThemeManifestConfig {
  tone: ThemeTone;
  colors: ThemeColors;
  tokens?: Partial<ThemeStudioDocument>;
}

export interface ExtensionManifest {
  id: string;
  name: string;
  displayName: string;
  kind: ExtensionKind;
  version: string;
  sdkVersion: string;
  yuzuVersion: string;
  description: string;
  longDescription?: string;
  author: string;
  authorHandle?: string;
  authorUid?: string;
  icon: string;
  category: string;
  tags: string[];
  license?: string;
  homepage?: string;
  entry: string;
  permissions: ExtensionPermissionId[];
  dependencies: Record<string, string>;
  screenshots?: string[];
  changelog?: string;
  widget?: WidgetManifestConfig;
  plugin?: PluginManifestConfig;
  theme?: ThemeManifestConfig;
}

/* ------------------------------------------------------------------ */
/* Visual Widget Builder AST (33 Standard Components + Hybrid Mode)    */
/* ------------------------------------------------------------------ */

export type VisualComponentType =
  // Basic
  | 'text'
  | 'heading'
  | 'button'
  | 'icon'
  | 'divider'
  | 'badge'
  // Input
  | 'input'
  | 'textarea'
  | 'checkbox'
  | 'radio'
  | 'select'
  | 'slider'
  | 'toggle'
  // Layout
  | 'container'
  | 'row'
  | 'column'
  | 'grid'
  | 'flex'
  | 'stack'
  | 'tabs'
  | 'card'
  // Data
  | 'table'
  | 'chart'
  | 'progress'
  | 'list'
  | 'data-display'
  // Interactive
  | 'dropdown'
  | 'modal'
  | 'popover'
  | 'tooltip'
  | 'accordion'
  // Media
  | 'image'
  | 'video';

export type VisualComponentGroup =
  | 'Basic'
  | 'Input'
  | 'Layout'
  | 'Data'
  | 'Interactive'
  | 'Media';

export interface VisualNodeStyle {
  width?: string;
  height?: string;
  minHeight?: string;
  padding?: string;
  margin?: string;
  gap?: string;
  backgroundColor?: string;
  color?: string;
  borderColor?: string;
  borderWidth?: string;
  borderRadius?: string;
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: string;
  boxShadow?: 'none' | 'sm' | 'md' | 'lg' | string;
  opacity?: string;
  columns?: number;
  direction?: 'row' | 'column';
  align?: 'start' | 'center' | 'end' | 'stretch';
  justify?: 'start' | 'center' | 'end' | 'between' | 'around';
  flex?: string;
}

export type VisualClickActionType =
  | 'none'
  | 'notify'
  | 'increment-state'
  | 'save-data'
  | 'update-widget'
  | 'switch-tab'
  | 'open-panel'
  | 'update-component'
  | 'run-code'
  | 'insert-snippet'
  | 'emit-port'
  | 'open-modal'
  | 'custom-handler';

export type VisualDataSourceKind =
  | 'none'
  | 'state'
  | 'editor-code'
  | 'active-file'
  | 'execution-result'
  | 'theme-token'
  | 'connection-port';

export type VisualDataValueType = 'string' | 'number' | 'boolean' | 'object' | 'array' | 'any';

export interface VisualDataBinding {
  source: VisualDataSourceKind;
  key: string;
  expectedType?: VisualDataValueType;
  format?: 'raw' | 'number' | 'percent' | 'uppercase' | 'lowercase' | 'json' | 'length';
  updateMode?: 'live' | 'manual' | 'on-event';
}

export interface VisualNodeEvents {
  onClickAction?: VisualClickActionType;
  actionParam?: string;
  customHandlerName?: string;
  onChangeStateKey?: string;
  onChangeAction?: VisualClickActionType;
  notificationKind?: 'ok' | 'warn' | 'err';
  targetNodeId?: string;
  targetStateKey?: string;
  targetValue?: string;
  storageKey?: string;
  panelId?: string;
  binding?: VisualDataBinding;
}

export interface VisualNode {
  id: string;
  type: VisualComponentType;
  label: string;
  hidden?: boolean;
  disabled?: boolean;
  props: {
    text?: string;
    label?: string;
    value?: string | number | boolean;
    placeholder?: string;
    stateKey?: string;
    defaultValue?: string | number | boolean;
    options?: string[];
    min?: number;
    max?: number;
    step?: number;
    src?: string;
    alt?: string;
    iconName?: string;
    tone?: 'default' | 'accent' | 'green' | 'red';
    items?: string[];
    headers?: string[];
    rows?: string[][];
    chartValues?: number[];
    chartLabels?: string[];
    progressValue?: number;
    tabsList?: string[];
    tooltipText?: string;
    modalTitle?: string;
    modalBody?: string;
    headingLevel?: 1 | 2 | 3 | 4;
    accordionTitle?: string;
    accordionBody?: string;
    unit?: string;
    caption?: string;
  };
  style: VisualNodeStyle;
  events: VisualNodeEvents;
  children?: VisualNode[];
}

export interface VisualBuilderDocument {
  version: 1;
  schemaVersion?: number;
  mode: 'visual' | 'code' | 'hybrid';
  rootLayout: 'stack' | 'grid' | 'flex';
  nodes: VisualNode[];
  codeOnlyBody: string;
  initialState: Record<string, unknown>;
}

/* ------------------------------------------------------------------ */
/* Plugin Visual Workflow Builder AST (Node Graph + Step Workflow)    */
/* ------------------------------------------------------------------ */

export type PluginNodeCategory = 'trigger' | 'ide-api' | 'logic' | 'data' | 'network' | 'output';

export type PluginFlowNodeKind =
  // Trigger
  | 'trigger.startup'
  | 'trigger.button-click'
  | 'trigger.editor-changed'
  | 'trigger.file-opened'
  | 'trigger.file-saved'
  | 'trigger.code-executed'
  | 'trigger.execution-completed'
  | 'trigger.widget-event'
  | 'trigger.manual'
  // IDE API
  | 'api.get-editor-content'
  | 'api.insert-text'
  | 'api.get-active-file'
  | 'api.get-project-info'
  | 'api.execute-code'
  | 'api.get-execution-result'
  | 'api.get-execution-status'
  | 'api.read-file'
  | 'api.write-file'
  | 'api.show-notification'
  | 'api.open-panel'
  | 'api.send-widget-event'
  // Logic
  | 'logic.condition'
  | 'logic.if-else'
  | 'logic.switch'
  | 'logic.loop'
  | 'logic.delay'
  // Data
  | 'data.string'
  | 'data.number'
  | 'data.boolean'
  | 'data.object'
  | 'data.array'
  | 'data.get-value'
  | 'data.set-value'
  | 'data.transform'
  // Network
  | 'network.http-request'
  // Output
  | 'output.notification'
  | 'output.result-display'
  | 'output.widget-update';

export type ConditionOperator =
  | 'equals'
  | 'not-equals'
  | 'greater-than'
  | 'less-than'
  | 'contains'
  | 'is-empty'
  | 'non-empty'
  | 'regex';

export interface ConditionRule {
  id: string;
  field: string;
  operator: ConditionOperator;
  value: string;
}

export interface PluginFlowNode {
  id: string;
  category: PluginNodeCategory;
  kind: PluginFlowNodeKind;
  title: string;
  x: number;
  y: number;
  enabled?: boolean;
  description?: string;
  config: Record<string, unknown>;
}

export interface PluginFlowEdge {
  id: string;
  sourceNodeId: string;
  sourcePort: string;
  targetNodeId: string;
  targetPort: string;
}

export interface PluginWorkflowStep {
  id: string;
  category: PluginNodeCategory;
  kind: PluginFlowNodeKind;
  title: string;
  description?: string;
  enabled: boolean;
  config: Record<string, unknown>;
  /** Nested steps for condition/if-else blocks */
  trueBranch?: PluginWorkflowStep[];
  falseBranch?: PluginWorkflowStep[];
}

export interface PluginWorkflowDocument {
  version: 1;
  schemaVersion?: number;
  mode: 'visual' | 'code' | 'hybrid';
  nodes: PluginFlowNode[];
  edges: PluginFlowEdge[];
  /** Optional step-based no-code workflow representation synced with nodes/edges */
  steps?: PluginWorkflowStep[];
  codeOnlyBody: string;
}

/* ------------------------------------------------------------------ */
/* Files, Dev Projects, Installed Extensions, Publishing & Telemetry  */
/* ------------------------------------------------------------------ */

export interface ExtensionFileEntry {
  path: string;
  content: string;
  language: 'json' | 'javascript' | 'typescript' | 'css' | 'markdown';
  updatedAt: number;
}

export type PublishStatus = 'draft' | 'published' | 'pending-review' | 'unpublished' | 'suspended';

export interface ExtensionDevProject {
  id: string;
  kind: ExtensionKind;
  manifest: ExtensionManifest;
  files: Record<string, ExtensionFileEntry>;
  visualWidget?: VisualBuilderDocument;
  pluginWorkflow?: PluginWorkflowDocument;
  themeDoc?: ThemeStudioDocument;
  publishStatus: PublishStatus;
  publishedExtensionId?: string;
  publishedVersion?: string;
  createdAt: number;
  updatedAt: number;
  lastError?: string;
}

export interface InstalledExtensionRecord {
  id: string;
  kind: ExtensionKind;
  manifest: ExtensionManifest;
  files: Record<string, ExtensionFileEntry>;
  visualWidget?: VisualBuilderDocument;
  pluginWorkflow?: PluginWorkflowDocument;
  themeDoc?: ThemeStudioDocument;
  enabled: boolean;
  source: 'local-dev' | 'zip-import' | 'marketplace' | 'builtin-derived';
  installedVersion: string;
  latestAvailableVersion?: string;
  installedAt: number;
  updatedAt: number;
  sourcePublishedId?: string;
  authorHandle?: string;
  authorUid?: string;
  legacyWidgetCategory?: Exclude<WidgetCategory, 'Favorites'>;
}

export interface ExtensionPermissionRecord {
  extensionId: string;
  granted: ExtensionPermissionId[];
  denied: ExtensionPermissionId[];
  updatedAt: number;
}

export interface ExtensionVersionRecord {
  id: string;
  extensionId: string;
  version: string;
  changelog: string;
  manifest: ExtensionManifest;
  files: Record<string, ExtensionFileEntry>;
  visualWidget?: VisualBuilderDocument;
  pluginWorkflow?: PluginWorkflowDocument;
  themeDoc?: ThemeStudioDocument;
  createdAt: number;
}

export interface ExtensionRuntimeLog {
  id: string;
  extensionId: string;
  level: 'info' | 'warn' | 'error' | 'api' | 'perf';
  message: string;
  detail?: string;
  durationMs?: number;
  timestamp: number;
}

export type ValidationSeverity = 'passed' | 'warning' | 'error' | 'critical';

export interface ValidationIssue {
  id: string;
  code: string;
  severity: ValidationSeverity;
  message: string;
  file?: string;
  detail?: string;
}

export interface ValidationReport {
  extensionId: string;
  checkedAt: number;
  overallStatus: ValidationSeverity;
  canInstall: boolean;
  canPublish: boolean;
  packageSizeBytes: number;
  issues: ValidationIssue[];
  detectedPermissions: ExtensionPermissionId[];
}

export interface PublishedExtensionItem {
  id: string;
  extensionId: string;
  kind: ExtensionKind;
  name: string;
  displayName: string;
  description: string;
  longDescription: string;
  author: string;
  authorUid: string;
  authorHandle?: string;
  authorPhotoUrl?: string;
  icon: string;
  category: string;
  tags: string[];
  version: string;
  sdkVersion: string;
  yuzuVersion: string;
  permissions: ExtensionPermissionId[];
  dependencies: Record<string, string>;
  changelog: string;
  status: PublishStatus;
  manifest: ExtensionManifest;
  bundleJson: string;
  likeCount: number;
  installCount: number;
  featured?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeveloperHubSettings {
  sandboxTimeoutMs: number;
  autoValidateOnSave: boolean;
  hotReloadEnabled: boolean;
  maxRuntimeLogsPerExtension: number;
  strictNetworkPolicy: boolean;
}

export const DEFAULT_DEVELOPER_SETTINGS: DeveloperHubSettings = {
  sandboxTimeoutMs: 4000,
  autoValidateOnSave: true,
  hotReloadEnabled: true,
  maxRuntimeLogsPerExtension: 120,
  strictNetworkPolicy: true,
};
