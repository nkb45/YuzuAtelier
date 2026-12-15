import { getCatalogItem, VALID_WIDGET_TYPE_IDS } from './catalog';
import {
  DefaultLayoutPreset,
  GridPanel,
  PanelHeaderMode,
  ProjectFile,
  SavedLayoutDefinition,
  SavedLayoutPanelSlot,
  UiLanguage,
  WidgetInstance,
  WidgetTypeId,
  WorkspaceLayout,
} from '../types';
import { createId } from '../utils/storage';

export const STANDARD_LAYOUT_PRESETS: SavedLayoutDefinition[] = [
  {
    id: 'layout-default',
    name: 'Default',
    description: 'Balanced workspace with File Explorer, Code Editor, and Terminal.',
    presetId: 'default',
    gridCols: 24,
    isBuiltin: true,
    updatedAt: 1764547200000,
    slots: [
      { col: 0, row: 0, colSpan: 6, rowSpan: 16, widgetTypes: ['file-explorer'] },
      { col: 6, row: 0, colSpan: 18, rowSpan: 10, widgetTypes: ['code-editor'] },
      { col: 6, row: 10, colSpan: 18, rowSpan: 6, widgetTypes: ['terminal'] },
    ],
  },
  {
    id: 'layout-coding',
    name: 'Coding',
    description: 'Focused C++ coding view pairing Code Editor with Outline and Snippets.',
    presetId: 'coding',
    gridCols: 24,
    isBuiltin: true,
    updatedAt: 1764547200000,
    slots: [
      { col: 0, row: 0, colSpan: 16, rowSpan: 16, widgetTypes: ['code-editor'] },
      { col: 16, row: 0, colSpan: 8, rowSpan: 8, widgetTypes: ['code-outline', 'code-snippets'] },
      { col: 16, row: 8, colSpan: 8, rowSpan: 8, widgetTypes: ['terminal', 'stdout-output'] },
    ],
  },
  {
    id: 'layout-split-editor',
    name: 'Split Editor',
    description: 'Side-by-side dual Code Editors with a compact bottom Terminal.',
    presetId: 'split-editor',
    gridCols: 24,
    isBuiltin: true,
    updatedAt: 1764547200000,
    slots: [
      { col: 0, row: 0, colSpan: 12, rowSpan: 12, widgetTypes: ['code-editor'] },
      { col: 12, row: 0, colSpan: 12, rowSpan: 12, widgetTypes: ['code-editor'] },
      { col: 0, row: 12, colSpan: 24, rowSpan: 6, widgetTypes: ['terminal', 'diff-viewer'] },
    ],
  },
  {
    id: 'layout-full-stack',
    name: 'Full Stack',
    description: 'Explorer, Code Editor, AI Assistant, Git Client, and Terminal in one cockpit.',
    presetId: 'full-stack',
    gridCols: 24,
    isBuiltin: true,
    updatedAt: 1764547200000,
    slots: [
      { col: 0, row: 0, colSpan: 6, rowSpan: 10, widgetTypes: ['file-explorer', 'global-search'] },
      { col: 6, row: 0, colSpan: 10, rowSpan: 12, widgetTypes: ['code-editor'] },
      { col: 16, row: 0, colSpan: 8, rowSpan: 12, widgetTypes: ['ai-assistant', 'git-client'] },
      { col: 0, row: 10, colSpan: 6, rowSpan: 8, widgetTypes: ['code-outline'] },
      { col: 6, row: 12, colSpan: 18, rowSpan: 6, widgetTypes: ['terminal'] },
    ],
  },
  {
    id: 'layout-competitive',
    name: 'Competitive Programming',
    description: 'Editor, Test Case Manager, Stdin, Test Results, Verdict, and Output Diff.',
    presetId: 'competitive-programming',
    gridCols: 24,
    isBuiltin: true,
    updatedAt: 1764547200000,
    slots: [
      { col: 0, row: 0, colSpan: 14, rowSpan: 12, widgetTypes: ['code-editor'] },
      { col: 14, row: 0, colSpan: 10, rowSpan: 8, widgetTypes: ['test-case-manager', 'algorithm-templates'] },
      { col: 14, row: 8, colSpan: 10, rowSpan: 8, widgetTypes: ['test-results', 'output-diff', 'verdict'] },
      { col: 0, row: 12, colSpan: 8, rowSpan: 6, widgetTypes: ['stdin-input', 'random-test'] },
      { col: 8, row: 12, colSpan: 16, rowSpan: 6, widgetTypes: ['terminal', 'runtime-memory'] },
    ],
  },
  {
    id: 'layout-debugging',
    name: 'Debugging',
    description: 'Inspect compiler diagnostics, runtime metrics, history, and diff comparison.',
    presetId: 'debugging',
    gridCols: 24,
    isBuiltin: true,
    updatedAt: 1764547200000,
    slots: [
      { col: 0, row: 0, colSpan: 14, rowSpan: 10, widgetTypes: ['code-editor'] },
      { col: 14, row: 0, colSpan: 10, rowSpan: 10, widgetTypes: ['debug-information', 'runtime-memory'] },
      { col: 0, row: 10, colSpan: 12, rowSpan: 8, widgetTypes: ['terminal', 'execution-history'] },
      { col: 12, row: 10, colSpan: 12, rowSpan: 8, widgetTypes: ['diff-viewer', 'stdin-input'] },
    ],
  },
  {
    id: 'layout-minimal',
    name: 'Minimal',
    description: 'Distraction-free single full-bleed Code Editor panel.',
    presetId: 'minimal',
    gridCols: 24,
    isBuiltin: true,
    updatedAt: 1764547200000,
    slots: [{ col: 0, row: 0, colSpan: 24, rowSpan: 18, widgetTypes: ['code-editor'] }],
  },
  {
    id: 'layout-writing',
    name: 'Writing',
    description: 'Paired Markdown Editor, Live Preview, Study Notes, and Problem TODOs.',
    presetId: 'writing',
    gridCols: 24,
    isBuiltin: true,
    updatedAt: 1764547200000,
    slots: [
      { col: 0, row: 0, colSpan: 12, rowSpan: 12, widgetTypes: ['markdown-editor'] },
      { col: 12, row: 0, colSpan: 12, rowSpan: 12, widgetTypes: ['markdown-preview'] },
      { col: 0, row: 12, colSpan: 12, rowSpan: 6, widgetTypes: ['study-notes', 'notepad'] },
      { col: 12, row: 12, colSpan: 12, rowSpan: 6, widgetTypes: ['todo-list'] },
    ],
  },
  {
    id: 'layout-testing',
    name: 'Testing',
    description: 'Stress Testing, Random Input Generator, Test Cases, and Output Diff cockpit.',
    presetId: 'testing',
    gridCols: 24,
    isBuiltin: true,
    updatedAt: 1764547200000,
    slots: [
      { col: 0, row: 0, colSpan: 12, rowSpan: 10, widgetTypes: ['test-case-manager', 'stress-test'] },
      { col: 12, row: 0, colSpan: 12, rowSpan: 10, widgetTypes: ['test-results', 'verdict'] },
      { col: 0, row: 10, colSpan: 12, rowSpan: 8, widgetTypes: ['random-test', 'code-editor'] },
      { col: 12, row: 10, colSpan: 12, rowSpan: 8, widgetTypes: ['output-diff'] },
    ],
  },
  {
    id: 'layout-custom',
    name: 'Custom',
    description: 'Clean starting grid ready for your own customized widget arrangement.',
    presetId: 'custom',
    gridCols: 24,
    isBuiltin: true,
    updatedAt: 1764547200000,
    slots: [
      { col: 0, row: 0, colSpan: 16, rowSpan: 12, widgetTypes: ['code-editor'] },
      { col: 16, row: 0, colSpan: 8, rowSpan: 12, widgetTypes: ['ai-assistant', 'notepad'] },
    ],
  },
  {
    id: 'layout-blank',
    name: 'Blank (No Widgets)',
    description: 'Empty workspace with no widgets — drag or add widgets from the Widget Store.',
    presetId: 'blank',
    gridCols: 24,
    isBuiltin: true,
    updatedAt: 1764547200000,
    slots: [],
  },
];

export function mapLegacyPresetToLayoutId(preset: DefaultLayoutPreset): string {
  if (preset === 'blank') return 'layout-blank';
  if (preset === 'competitive') return 'layout-competitive';
  return 'layout-default';
}

export function buildWorkspaceFromSavedLayout(params: {
  layout: SavedLayoutDefinition;
  files: ProjectFile[];
  rowHeight: number;
  headerMode?: PanelHeaderMode;
  existingWorkspace?: WorkspaceLayout;
  preserveWidgetStates?: boolean;
}): WorkspaceLayout {
  const { layout, files, rowHeight, headerMode = 'standard', existingWorkspace, preserveWidgetStates = true } = params;
  const activeFid = files[0]?.id ?? null;
  const targetGridCols = 24;
  const sourceGridCols = layout.gridCols === 24 ? 24 : 12;
  const scale = targetGridCols / sourceGridCols;

  // Optionally reuse existing widget states by widget type (non-destructive switching)
  const existingByType = new Map<WidgetTypeId, WidgetInstance[]>();
  if (preserveWidgetStates && existingWorkspace) {
    for (const w of Object.values(existingWorkspace.widgets)) {
      const list = existingByType.get(w.type) || [];
      list.push(w);
      existingByType.set(w.type, list);
    }
  }
  const typeUsageCursor = new Map<WidgetTypeId, number>();

  const panels: GridPanel[] = [];
  const widgets: Record<string, WidgetInstance> = {};

  for (const slot of layout.slots) {
    const slotWidgetIds: string[] = [];
    slot.widgetTypes.forEach((wType, idx) => {
      const cat = getCatalogItem(wType);
      const cursor = typeUsageCursor.get(wType) || 0;
      const pool = existingByType.get(wType) || [];
      const reused = pool[cursor];
      typeUsageCursor.set(wType, cursor + 1);

      const wid = createId('w');
      const baseState: Record<string, unknown> = reused
        ? JSON.parse(JSON.stringify(reused.state))
        : wType === 'code-editor'
        ? { openTabIds: activeFid ? [activeFid] : [], activeTabId: activeFid, showCombinedIo: true }
        : {};

      if (wType === 'code-editor' && !Array.isArray(baseState.openTabIds)) {
        baseState.openTabIds = activeFid ? [activeFid] : [];
        baseState.activeTabId = activeFid;
      }
      if (wType === 'code-editor' && typeof baseState.showCombinedIo !== 'boolean') {
        baseState.showCombinedIo = true;
      }

      widgets[wid] = {
        id: wid,
        type: wType,
        customDefId: reused?.customDefId,
        appearance: reused
          ? {
              ...reused.appearance,
              headerMode: reused.appearance.headerMode || headerMode,
            }
          : {
              backgroundColor: '',
              textColor: '',
              borderColor: '',
              borderWidth: 1,
              borderRadius: 0,
              opacity: 1,
              shadow: 'none',
              headerVisible: true,
              headerMode,
              title: slot.titles?.[idx] || cat.name,
              icon: cat.icon,
            },
        state: baseState,
      };
      slotWidgetIds.push(wid);
    });

    if (slotWidgetIds.length > 0) {
      const col = Math.max(0, Math.min(targetGridCols - 1, Math.round(slot.col * scale)));
      const colSpan = Math.max(1, Math.min(targetGridCols - col, Math.round(slot.colSpan * scale)));
      const row = Math.max(0, Math.round(slot.row * scale));
      const rowSpan = Math.max(1, Math.min(48, Math.round(slot.rowSpan * scale)));
      panels.push({
        id: createId('panel'),
        col,
        row,
        colSpan,
        rowSpan,
        widgetIds: slotWidgetIds,
        activeWidgetId: slotWidgetIds[0],
      });
    }
  }

  return {
    panels,
    widgets,
    gridGap: 0,
    rowHeight: rowHeight || 72,
    gridCols: targetGridCols,
    tightLayoutMigrated: true,
  };
}

export function extractSavedSlotsFromWorkspace(workspace: WorkspaceLayout): SavedLayoutPanelSlot[] {
  return workspace.panels
    .map((panel) => {
      const validTypes: WidgetTypeId[] = [];
      const titles: string[] = [];
      for (const wid of panel.widgetIds) {
        const w = workspace.widgets[wid];
        if (w) {
          validTypes.push(w.type);
          titles.push(w.appearance.title);
        }
      }
      return {
        col: panel.col,
        row: panel.row,
        colSpan: panel.colSpan,
        rowSpan: panel.rowSpan,
        widgetTypes: validTypes,
        titles,
      };
    })
    .filter((s) => s.widgetTypes.length > 0);
}

export function serializeLayoutJson(layout: SavedLayoutDefinition): string {
  return JSON.stringify(
    {
      app: 'YuzuCode-Layout',
      version: 3,
      layout: {
        ...layout,
        gridCols: layout.gridCols || 24,
        isBuiltin: false,
      },
    },
    null,
    2
  );
}

export function validateImportedLayoutJson(
  raw: unknown
): { valid: true; layout: SavedLayoutDefinition } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Layout JSON must be an object.' };
  }
  const obj = raw as Record<string, unknown>;
  const candidate =
    obj.app === 'YuzuCode-Layout' && obj.layout && typeof obj.layout === 'object'
      ? (obj.layout as Record<string, unknown>)
      : obj;

  const rawName = typeof candidate.name === 'string' ? candidate.name.replace(/[<>]/g, '').trim() : '';
  if (!rawName) {
    return { valid: false, error: 'Layout JSON is missing a valid "name".' };
  }
  if (!Array.isArray(candidate.slots) || candidate.slots.length === 0) {
    return { valid: false, error: 'Layout JSON must contain a non-empty "slots" array.' };
  }

  const maxCols = candidate.gridCols === 24 ? 24 : 12;
  const slots: SavedLayoutPanelSlot[] = [];
  for (const s of candidate.slots) {
    if (!s || typeof s !== 'object') continue;
    const slotObj = s as Record<string, unknown>;
    const rawTypes = Array.isArray(slotObj.widgetTypes) ? slotObj.widgetTypes : [];
    const widgetTypes = rawTypes.filter(
      (t): t is WidgetTypeId => typeof t === 'string' && VALID_WIDGET_TYPE_IDS.has(t as WidgetTypeId)
    );
    if (widgetTypes.length === 0) continue;
    const col = Math.max(0, Math.min(maxCols - 1, Number(slotObj.col) || 0));
    const colSpan = Math.max(1, Math.min(maxCols - col, Number(slotObj.colSpan) || 4));
    const row = Math.max(0, Number(slotObj.row) || 0);
    const rowSpan = Math.max(1, Math.min(48, Number(slotObj.rowSpan) || 4));
    slots.push({ col, row, colSpan, rowSpan, widgetTypes });
  }

  if (slots.length === 0) {
    return { valid: false, error: 'No valid YuzuCode widgets were found in layout slots.' };
  }

  return {
    valid: true,
    layout: {
      id: createId('layout'),
      name: rawName.slice(0, 60),
      description:
        typeof candidate.description === 'string'
          ? candidate.description.replace(/[<>]/g, '').trim().slice(0, 200)
          : 'Imported custom YuzuCode layout.',
      presetId: 'custom',
      gridCols: maxCols,
      slots,
      isBuiltin: false,
      isFavorite: false,
      updatedAt: Date.now(),
    },
  };
}

export const BUILTIN_LAYOUT_JA: Record<string, { name: string; description: string }> = {
  'layout-default': {
    name: 'デフォルト',
    description: 'ファイルエクスプローラー、コードエディタ、ターミナルのバランス構成。',
  },
  'layout-coding': {
    name: 'コーディング集中',
    description: 'コードエディタにアウトライン・スニペット・ターミナルを組み合わせた構成。',
  },
  'layout-split-editor': {
    name: 'エディタ分割',
    description: '2つのコードエディタを左右に並べ、下部にターミナルを配置した構成。',
  },
  'layout-full-stack': {
    name: 'フルスタック',
    description: 'エクスプローラー、コードエディタ、AI、Git、ターミナルを一画面に集約。',
  },
  'layout-competitive': {
    name: '競技プログラミング',
    description: 'エディタ、テストケース管理、標準入力、テスト結果、総合判定、出力差分を配置。',
  },
  'layout-debugging': {
    name: 'デバッグ',
    description: 'コンパイラ診断、実行時間・メモリ、実行履歴、差分比較に特化した構成。',
  },
  'layout-minimal': {
    name: 'ミニマル',
    description: '余計なパネルを省き、全画面コードエディタのみで集中できる構成。',
  },
  'layout-writing': {
    name: 'ドキュメント・考察',
    description: 'Markdown エディタ、ライブプレビュー、学習ノート、TODO を並べた構成。',
  },
  'layout-testing': {
    name: 'テスト検証',
    description: 'ストレステスト、ランダム入力生成、テストケース、出力差分を並べた検証構成。',
  },
  'layout-custom': {
    name: 'カスタム',
    description: '自由にウィジェットを配置して拡張できるシンプルな開始グリッド。',
  },
  'layout-blank': {
    name: '空のワークスペース',
    description: 'ウィジェットなしの空画面からウィジェットストアで自由に構築します。',
  },
};

export function getLocalizedLayoutMeta(
  layout: SavedLayoutDefinition,
  lang: UiLanguage
): { name: string; description: string } {
  if (lang !== 'ja') return { name: layout.name, description: layout.description };
  const ja = BUILTIN_LAYOUT_JA[layout.id];
  if (ja) return ja;
  if (layout.description === 'Imported custom YuzuCode layout.') {
    return { name: layout.name, description: 'インポートされたカスタムレイアウト。' };
  }
  return { name: layout.name, description: layout.description };
}
