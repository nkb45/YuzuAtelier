import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  Completion,
  CompletionContext,
  snippetCompletion,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  HighlightStyle,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import {
  findNext,
  findPrevious,
  highlightSelectionMatches,
  replaceAll,
  replaceNext,
  SearchQuery,
  setSearchQuery,
} from '@codemirror/search';
import { Compartment, EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  DecorationSet,
  EditorView,
  gutter,
  GutterMarker,
  highlightActiveLine,
  highlightActiveLineGutter,
  hoverTooltip,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Eye,
  EyeOff,
  FilePlus2,
  Replace,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { ALGORITHM_TEMPLATES, DEFAULT_SNIPPETS } from '../data/catalog';
import { computeEffectiveThemeColors } from '../data/themes';
import { CodeSnippet, ProjectFile, ThemeDefinition } from '../types';
import { filterDiagnosticsForFile, ParsedCppDiagnostic } from '../utils/cppDiagnostics';
import {
  computeCodeMinimapLayout,
  computeEditorScrollFromMinimapY,
  tokenizeMinimapLine,
} from '../utils/minimap';

const CPP_KEYWORDS: Completion[] = [
  'alignas', 'alignof', 'and', 'auto', 'bool', 'break', 'case', 'catch', 'char', 'class',
  'const', 'constexpr', 'continue', 'decltype', 'default', 'delete', 'do', 'double',
  'else', 'enum', 'explicit', 'false', 'float', 'for', 'friend', 'if', 'inline', 'int',
  'long', 'mutable', 'namespace', 'new', 'noexcept', 'nullptr', 'operator', 'private',
  'protected', 'public', 'return', 'short', 'signed', 'sizeof', 'static', 'struct',
  'switch', 'template', 'this', 'throw', 'true', 'try', 'typedef', 'typename', 'union',
  'unsigned', 'using', 'virtual', 'void', 'volatile', 'while',
  'std', 'vector', 'string', 'map', 'unordered_map', 'set', 'unordered_set', 'pair',
  'tuple', 'queue', 'priority_queue', 'stack', 'deque', 'array', 'sort', 'lower_bound',
  'upper_bound', 'binary_search', 'min', 'max', 'swap', 'reverse', 'accumulate', 'iota',
  'cin', 'cout', 'cerr', 'endl', 'ios', 'sync_with_stdio', 'tie', 'numeric_limits',
  'make_pair', 'push_back', 'emplace_back', 'pop_back', 'size', 'empty', 'begin', 'end',
  'int64_t', 'uint64_t', 'size_t', 'bits/stdc++.h', 'iostream', 'algorithm',
].map((label) => ({
  label,
  type: label.startsWith('std') || label.includes('vector') || label.includes('map') ? 'type' : 'keyword',
}));

const ALGO_PREFIX_MAP: Record<string, string> = {
  'algo-dsu': 'dsu',
  'algo-segtree': 'segtree',
  'algo-dijkstra': 'dijkstra',
  'algo-modint': 'modint',
  'algo-binsearch': 'binsearch',
};

function buildSnippetCompletions(projectSnippets: ReadonlyArray<CodeSnippet>): Completion[] {
  const byPrefix = new Map<string, Completion>();

  const registerSnippet = (prefix: string, code: string, labelDetail: string, info: string, boost: number) => {
    const cleanPrefix = prefix.trim();
    if (!cleanPrefix || !code.trim()) return;
    const key = cleanPrefix.toLowerCase();
    if (byPrefix.has(key)) return;
    // Escape ${ / #{ sequences so raw C++ code is not misread as placeholder syntax unless intentional
    const safeTemplate = code.replace(/#\{/g, '\\#{');
    byPrefix.set(key, snippetCompletion(safeTemplate, {
      label: cleanPrefix,
      detail: labelDetail,
      info,
      type: 'snippet',
      boost,
    }));
  };

  for (const s of projectSnippets) {
    registerSnippet(s.prefix || s.name, s.code, s.name, s.description || 'Project snippet', 25);
  }
  for (const s of DEFAULT_SNIPPETS) {
    registerSnippet(s.prefix, s.code, s.name, s.description || 'CP snippet', 20);
  }
  for (const tpl of ALGORITHM_TEMPLATES) {
    const prefix = ALGO_PREFIX_MAP[tpl.id] || tpl.id.replace(/^algo-/, '');
    registerSnippet(prefix, tpl.code, tpl.title, `${tpl.complexity} — ${tpl.description}`, 18);
  }

  return Array.from(byPrefix.values());
}

const setDiagnosticsEffect = StateEffect.define<ParsedCppDiagnostic[]>();

const diagnosticsDataField = StateField.define<ParsedCppDiagnostic[]>({
  create: () => [],
  update(value, tr) {
    for (const eff of tr.effects) {
      if (eff.is(setDiagnosticsEffect)) return eff.value;
    }
    return value;
  },
});

const diagnosticsDecoField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    let nextDeco = tr.docChanged ? value.map(tr.changes) : value;
    for (const eff of tr.effects) {
      if (eff.is(setDiagnosticsEffect)) {
        const builder = new RangeSetBuilder<Decoration>();
        const doc = tr.state.doc;
        const rawItems: Array<{ from: number; to: number; deco: Decoration }> = [];
        const lineSeverity = new Map<number, 'error' | 'warning' | 'note'>();

        for (const diag of eff.value) {
          if (diag.line < 1 || diag.line > doc.lines) continue;
          const prevSev = lineSeverity.get(diag.line);
          if (!prevSev || (prevSev !== 'error' && diag.severity === 'error')) {
            lineSeverity.set(diag.line, diag.severity);
          }

          const lineObj = doc.line(diag.line);
          const colOffset = Math.max(0, Math.min(lineObj.length, diag.col - 1));
          let markFrom = lineObj.from + colOffset;
          let markTo = markFrom;

          const sliceAfter = lineObj.text.slice(colOffset);
          const tokenMatch = /^[A-Za-z0-9_]+|^[^\s]/.exec(sliceAfter);
          if (tokenMatch) {
            markTo = Math.min(lineObj.to, markFrom + Math.max(1, tokenMatch[0].length));
          } else if (lineObj.length > 0) {
            markFrom = Math.max(lineObj.from, lineObj.to - 1);
            markTo = lineObj.to;
          }

          if (markFrom < markTo) {
            rawItems.push({
              from: markFrom,
              to: markTo,
              deco: Decoration.mark({
                class:
                  diag.severity === 'error'
                    ? 'cm-diag-mark-error'
                    : diag.severity === 'warning'
                    ? 'cm-diag-mark-warning'
                    : 'cm-diag-mark-note',
              }),
            });
          }
        }

        for (const [lineNum, sev] of lineSeverity.entries()) {
          const lineObj = doc.line(lineNum);
          rawItems.push({
            from: lineObj.from,
            to: lineObj.from,
            deco: Decoration.line({
              class:
                sev === 'error'
                  ? 'cm-diag-line-error'
                  : sev === 'warning'
                  ? 'cm-diag-line-warning'
                  : 'cm-diag-line-note',
            }),
          });
        }

        rawItems.sort((a, b) => a.from - b.from || a.to - b.to);
        for (const item of rawItems) {
          builder.add(item.from, item.to, item.deco);
        }
        nextDeco = builder.finish();
      }
    }
    return nextDeco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

class DiagGutterMarker extends GutterMarker {
  constructor(readonly severity: 'error' | 'warning' | 'note', readonly tooltipText: string) {
    super();
  }
  eq(other: DiagGutterMarker) {
    return other.severity === this.severity && other.tooltipText === this.tooltipText;
  }
  toDOM() {
    const dot = document.createElement('span');
    dot.className = `cm-diag-gutter-dot cm-diag-gutter-dot-${this.severity}`;
    dot.title = this.tooltipText;
    dot.setAttribute('aria-label', this.tooltipText);
    return dot;
  }
}

const diagnosticsGutterExtension = gutter({
  class: 'cm-diag-gutter',
  markers(view) {
    const diags = view.state.field(diagnosticsDataField, false) || [];
    const builder = new RangeSetBuilder<GutterMarker>();
    if (diags.length === 0) return builder.finish();
    const byLine = new Map<number, ParsedCppDiagnostic[]>();
    for (const d of diags) {
      if (d.line < 1 || d.line > view.state.doc.lines) continue;
      const list = byLine.get(d.line) || [];
      list.push(d);
      byLine.set(d.line, list);
    }
    const sortedLines = Array.from(byLine.keys()).sort((a, b) => a - b);
    for (const lineNum of sortedLines) {
      const items = byLine.get(lineNum)!;
      const sev = items.some((x) => x.severity === 'error')
        ? 'error'
        : items.some((x) => x.severity === 'warning')
        ? 'warning'
        : 'note';
      const msg = items.map((x) => `${x.severity.toUpperCase()}: ${x.message}`).join('\n');
      const lineObj = view.state.doc.line(lineNum);
      builder.add(lineObj.from, lineObj.from, new DiagGutterMarker(sev, msg));
    }
    return builder.finish();
  },
});

const diagnosticsHoverExtension = hoverTooltip((view, pos) => {
  const diags = view.state.field(diagnosticsDataField, false) || [];
  if (diags.length === 0) return null;
  const line = view.state.doc.lineAt(pos);
  const matching = diags.filter((d) => d.line === line.number);
  if (matching.length === 0) return null;

  return {
    pos: line.from,
    end: line.to,
    above: true,
    create() {
      const dom = document.createElement('div');
      dom.className = 'cm-diag-tooltip';
      for (const d of matching.slice(0, 4)) {
        const row = document.createElement('div');
        row.className = 'cm-diag-tooltip-row';
        const badge = document.createElement('span');
        badge.className = `cm-diag-badge cm-diag-badge-${d.severity}`;
        badge.textContent = `${d.severity.toUpperCase()} L${d.line}:${d.col}`;
        const text = document.createElement('span');
        text.textContent = d.message;
        row.appendChild(badge);
        row.appendChild(text);
        dom.appendChild(row);
      }
      return { dom };
    },
  };
});

function createCppCompletionSource(getSnippets: () => ReadonlyArray<CodeSnippet>) {
  return (context: CompletionContext) => {
    const word = context.matchBefore(/[A-Za-z_][A-Za-z0-9_]*/);
    if (!word || (word.from === word.to && !context.explicit)) return null;

    const docText = context.state.doc.toString();
    const matches = docText.match(/\b[A-Za-z_][A-Za-z0-9_]{1,40}\b/g) || [];
    const seen = new Set<string>(CPP_KEYWORDS.map((k) => k.label));
    const snippetOptions = buildSnippetCompletions(getSnippets());
    const dynamicOptions: Completion[] = [];
    for (const token of matches) {
      if (!seen.has(token) && token !== word.text) {
        seen.add(token);
        dynamicOptions.push({ label: token, type: 'variable' });
      }
    }

    return {
      from: word.from,
      options: [...snippetOptions, ...CPP_KEYWORDS, ...dynamicOptions],
    };
  };
}

function toThemeAlphaColor(color: string, alpha: number): string {
  const trimmed = color.trim();
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(trimmed);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const rgbMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(trimmed);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha})`;
  }
  const pct = Math.max(0, Math.min(100, Math.round(alpha * 100)));
  return `color-mix(in srgb, ${trimmed} ${pct}%, transparent)`;
}

function buildYuzuCodeTheme(
  themeDef: ThemeDefinition,
  fontSize: number,
  fontFamily: string,
  lineHeight: number,
  accentOverride?: string,
  editorBgOverride?: string,
  textOverride?: string,
  borderOverride?: string
) {
  const { colors, isDark } = computeEffectiveThemeColors(themeDef, {
    accentColor: accentOverride,
    editorBgColor: editorBgOverride,
    textColor: textOverride,
    borderColor: borderOverride,
  });

  const bg = colors.editorBg;
  const gutterBg = colors.headerBg;
  const gutterText = colors.textSubtle;
  const activeLine = toThemeAlphaColor(colors.accent, isDark ? 0.1 : 0.08);
  const selectionBg = toThemeAlphaColor(colors.accent, isDark ? 0.26 : 0.22);
  const searchMatchBg = toThemeAlphaColor(colors.accent, isDark ? 0.28 : 0.24);
  const searchMatchSelectedBg = toThemeAlphaColor(colors.accentHover || colors.accent, isDark ? 0.45 : 0.38);

  const editorTheme = EditorView.theme(
    {
      '&': {
        backgroundColor: bg,
        color: colors.text,
        fontSize: `${fontSize}px`,
        height: '100%',
      },
      '.cm-content': {
        fontFamily,
        lineHeight: String(lineHeight),
        padding: '8px 0',
      },
      '.cm-content ::selection': {
        backgroundColor: selectionBg,
      },
      '.cm-gutters': {
        backgroundColor: gutterBg,
        color: gutterText,
        borderRight: `1px solid ${colors.border}`,
        fontFamily,
      },
      '.cm-activeLine': { backgroundColor: activeLine },
      '.cm-activeLineGutter': {
        backgroundColor: activeLine,
        color: colors.accent,
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {
        backgroundColor: selectionBg,
      },
      '.cm-cursor': {
        borderLeftColor: colors.accent,
      },
      '.cm-searchMatch': {
        backgroundColor: searchMatchBg,
        outline: `1px solid ${colors.accent}`,
      },
      '.cm-searchMatch.cm-searchMatch-selected': {
        backgroundColor: searchMatchSelectedBg,
      },
      '.cm-tooltip.cm-tooltip-autocomplete': {
        backgroundColor: colors.surface,
        border: `1px solid ${colors.borderStrong || colors.border}`,
        borderRadius: 'var(--yuzu-control-radius)',
        color: colors.text,
        boxShadow: '0 10px 24px rgba(0,0,0,0.22)',
      },
      '.cm-diag-line-error': {
        backgroundColor: toThemeAlphaColor(colors.red, isDark ? 0.14 : 0.1),
      },
      '.cm-diag-line-warning': {
        backgroundColor: toThemeAlphaColor(colors.accent, isDark ? 0.11 : 0.08),
      },
      '.cm-diag-line-note': {
        backgroundColor: toThemeAlphaColor(colors.borderStrong || colors.border, 0.12),
      },
      '.cm-diag-mark-error': {
        textDecoration: `underline wavy ${colors.red}`,
        textUnderlineOffset: '3px',
      },
      '.cm-diag-mark-warning': {
        textDecoration: `underline wavy ${colors.accent}`,
        textUnderlineOffset: '3px',
      },
      '.cm-diag-mark-note': {
        textDecoration: `underline dotted ${colors.textMuted}`,
        textUnderlineOffset: '3px',
      },
      '.cm-diag-gutter': {
        width: '14px',
      },
      '.cm-diag-gutter .cm-gutterElement': {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      },
      '.cm-diag-gutter-dot': {
        width: '7px',
        height: '7px',
        borderRadius: '9999px',
        display: 'inline-block',
      },
      '.cm-diag-gutter-dot-error': {
        backgroundColor: colors.red,
      },
      '.cm-diag-gutter-dot-warning': {
        backgroundColor: colors.accent,
      },
      '.cm-diag-gutter-dot-note': {
        backgroundColor: colors.textMuted,
      },
      '.cm-diag-tooltip': {
        backgroundColor: colors.surface,
        border: `1px solid ${colors.borderStrong || colors.border}`,
        borderRadius: 'var(--yuzu-control-radius)',
        padding: '6px 8px',
        color: colors.text,
        fontSize: '11px',
        maxWidth: '420px',
        boxShadow: '0 10px 24px rgba(0,0,0,0.22)',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
      },
      '.cm-diag-tooltip-row': {
        display: 'flex',
        alignItems: 'baseline',
        gap: '6px',
        lineHeight: '1.35',
      },
      '.cm-diag-badge': {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '10px',
        fontWeight: '700',
        padding: '1px 4px',
        borderRadius: '3px',
        flexShrink: '0',
      },
      '.cm-diag-badge-error': {
        backgroundColor: toThemeAlphaColor(colors.red, 0.18),
        color: colors.red,
      },
      '.cm-diag-badge-warning': {
        backgroundColor: toThemeAlphaColor(colors.accent, 0.18),
        color: colors.accent,
      },
      '.cm-diag-badge-note': {
        backgroundColor: toThemeAlphaColor(colors.textMuted, 0.18),
        color: colors.textMuted,
      },
    },
    { dark: isDark }
  );

  const highlight = HighlightStyle.define([
    { tag: tags.keyword, color: colors.syntaxKeyword, fontWeight: '600' },
    { tag: [tags.typeName, tags.className], color: colors.green },
    { tag: [tags.string, tags.special(tags.string)], color: colors.syntaxString },
    { tag: tags.number, color: colors.accent },
    { tag: tags.comment, color: colors.syntaxComment, fontStyle: 'italic' },
    { tag: tags.function(tags.variableName), color: colors.syntaxFunction },
    { tag: tags.variableName, color: colors.syntaxVariable },
    { tag: tags.meta, color: isDark ? '#C084FC' : '#7E22CE' },
    { tag: tags.operator, color: colors.textMuted },
  ]);

  return [editorTheme, syntaxHighlighting(highlight)];
}

export interface EditorRegisteredActions {
  insertText: (txt: string) => void;
  getSelection: () => { from: number; to: number; text: string };
  openSearch: () => void;
  scrollToLine: (lineNumber: number, colNumber?: number) => void;
  flushPendingContent?: (emitCallback?: boolean) => Array<{ fileId: string; content: string }>;
}

interface CodeEditorPaneProps {
  widgetId: string;
  files: ProjectFile[];
  openTabIds: string[];
  activeTabId: string | null;
  themeDef: ThemeDefinition;
  accentOverride?: string;
  editorBgOverride?: string;
  borderOverride?: string;
  textOverride?: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  tabSize: number;
  wordWrap: boolean;
  showMinimap: boolean;
  showLineNumbers: boolean;
  highlightActiveLineEnabled: boolean;
  autoIndentEnabled: boolean;
  bracketMatchingEnabled: boolean;
  diagnostics?: ParsedCppDiagnostic[];
  snippets?: CodeSnippet[];
  onSelectTab: (fileId: string) => void;
  onCloseTab: (fileId: string) => void;
  onReorderOrAcceptTab: (sourceWidgetId: string, fileId: string) => void;
  onUpdateFileContent: (fileId: string, content: string) => void;
  onCreateNewFile: () => void;
  onToggleMinimap: () => void;
  onFormatActiveFile: (fileId: string) => void;
  onCursorPositionChange?: (line: number, col: number) => void;
  onSendSelectionToAi?: (info: {
    fileId: string;
    fileName: string;
    selection: string;
    lineFrom: number;
    lineTo: number;
  }) => void;
  registerEditorActions?: (widgetId: string, actions: EditorRegisteredActions) => void;
}

export function CodeEditorPane({
  widgetId,
  files,
  openTabIds,
  activeTabId,
  themeDef,
  accentOverride,
  editorBgOverride,
  borderOverride,
  textOverride,
  fontFamily,
  fontSize,
  lineHeight,
  tabSize,
  wordWrap,
  showMinimap,
  showLineNumbers,
  highlightActiveLineEnabled,
  autoIndentEnabled,
  bracketMatchingEnabled,
  diagnostics = [],
  snippets = [],
  onSelectTab,
  onCloseTab,
  onReorderOrAcceptTab,
  onUpdateFileContent,
  onCreateNewFile,
  onToggleMinimap,
  onFormatActiveFile,
  onCursorPositionChange,
  onSendSelectionToAi,
  registerEditorActions,
}: CodeEditorPaneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapDragRef = useRef(false);
  const minimapWidthCacheRef = useRef<Map<string, number>>(new Map());

  const themeCompRef = useRef(new Compartment());
  const wrapCompRef = useRef(new Compartment());
  const tabSizeCompRef = useRef(new Compartment());
  const lineNumbersCompRef = useRef(new Compartment());
  const activeLineCompRef = useRef(new Compartment());
  const autoIndentCompRef = useRef(new Compartment());
  const bracketMatchCompRef = useRef(new Compartment());
  const diagGutterCompRef = useRef(new Compartment());
  const fileStatesRef = useRef<Map<string, EditorState>>(new Map());
  const loadedFileIdRef = useRef<string | null>(null);
  const suppressUpdateRef = useRef(false);
  const dirtyFileIdsRef = useRef<Set<string>>(new Set());
  const lastSyncedContentRef = useRef<Map<string, string>>(new Map());
  const debounceTimerRef = useRef<number | null>(null);
  const minimapRafRef = useRef<number | null>(null);
  const cursorBadgeRef = useRef<HTMLSpanElement | null>(null);
  const hasSelectionRef = useRef(false);

  const [showSearch, setShowSearch] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [tabDragOver, setTabDragOver] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);

  const openTabs = useMemo(() => {
    return openTabIds
      .map((id) => files.find((f) => f.id === id))
      .filter((f): f is ProjectFile => Boolean(f));
  }, [openTabIds, files]);

  const activeFile = useMemo(
    () => openTabs.find((f) => f.id === activeTabId) || openTabs[0] || null,
    [openTabs, activeTabId]
  );

  const activeFileDiagnostics = useMemo(
    () => filterDiagnosticsForFile(diagnostics, activeFile),
    [diagnostics, activeFile]
  );

  const activeFileDiagnosticsRef = useRef(activeFileDiagnostics);
  activeFileDiagnosticsRef.current = activeFileDiagnostics;

  const snippetsRef = useRef(snippets);
  snippetsRef.current = snippets;

  const activeFileRef = useRef(activeFile);
  activeFileRef.current = activeFile;

  const showMinimapRef = useRef(showMinimap);
  showMinimapRef.current = showMinimap;

  const onUpdateRef = useRef(onUpdateFileContent);
  onUpdateRef.current = onUpdateFileContent;

  const onCursorRef = useRef(onCursorPositionChange);
  onCursorRef.current = onCursorPositionChange;

  const searchStateRef = useRef({ showSearch: false, searchText: '', caseSensitive: false });
  searchStateRef.current = { showSearch, searchText, caseSensitive };

  const MINIMAP_LINE_STEP = 3;

  const drawMinimap = (view: EditorView) => {
    const canvas = minimapCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cssWidth = Math.max(64, Math.round(rect.width || 112));
    const cssHeight = Math.max(48, Math.round(rect.height || 320));
    const dpr = Math.max(2, Math.min(3, window.devicePixelRatio || 1));

    if (canvas.width !== Math.round(cssWidth * dpr) || canvas.height !== Math.round(cssHeight * dpr)) {
      canvas.width = Math.round(cssWidth * dpr);
      canvas.height = Math.round(cssHeight * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const { colors, isDark } = computeEffectiveThemeColors(themeDef, {
      accentColor: accentOverride,
      editorBgColor: editorBgOverride,
      borderColor: borderOverride,
      textColor: textOverride,
    });
    ctx.fillStyle = editorBgOverride ? colors.editorBg : colors.headerBg;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    const doc = view.state.doc;
    const totalLines = doc.lines;
    const scroller = view.scrollDOM;
    const activeLine = doc.lineAt(view.state.selection.main.head).number;
    const layout = computeCodeMinimapLayout({
      totalLines,
      canvasHeight: cssHeight,
      scrollTop: scroller.scrollTop,
      scrollHeight: scroller.scrollHeight,
      clientHeight: scroller.clientHeight,
      lineStep: MINIMAP_LINE_STEP,
      activeLine,
    });

    // Subtle viewport slider behind code text (themed with active accent color)
    ctx.save();
    ctx.globalAlpha = isDark ? 0.14 : 0.11;
    ctx.fillStyle = colors.accent;
    ctx.fillRect(0, layout.vpTop, cssWidth, layout.vpHeight);
    ctx.restore();

    // Active selection range highlight in minimap (themed with active accent color)
    const mainSel = view.state.selection.main;
    if (!mainSel.empty) {
      const selStartLine = Math.max(layout.startLine, doc.lineAt(mainSel.from).number);
      const selEndLine = Math.min(layout.endLine, doc.lineAt(mainSel.to).number);
      if (selEndLine >= selStartLine) {
        const selY = (selStartLine - 1) * layout.lineStep - layout.minimapScrollTop + 0.5;
        const selH = Math.max(layout.lineStep, (selEndLine - selStartLine + 1) * layout.lineStep);
        ctx.save();
        ctx.globalAlpha = isDark ? 0.24 : 0.2;
        ctx.fillStyle = colors.accent;
        ctx.fillRect(0, selY, cssWidth, selH);
        ctx.restore();
      }
    }

    // Active cursor line indicator (themed with active accent color)
    if (layout.activeLineY !== null) {
      ctx.save();
      ctx.globalAlpha = isDark ? 0.22 : 0.18;
      ctx.fillStyle = colors.accent;
      ctx.fillRect(0, layout.activeLineY + 0.5, cssWidth, Math.max(2, layout.lineStep));
      ctx.restore();
    }

    const searchQuery = searchStateRef.current.showSearch ? searchStateRef.current.searchText.trim() : '';
    const searchNeedle = searchStateRef.current.caseSensitive ? searchQuery : searchQuery.toLowerCase();
    const diagLineSeverity = new Map<number, 'error' | 'warning' | 'note'>();
    for (const d of activeFileDiagnosticsRef.current) {
      const prev = diagLineSeverity.get(d.line);
      if (!prev || (prev !== 'error' && d.severity === 'error')) {
        diagLineSeverity.set(d.line, d.severity);
      }
    }

    const leftPad = 4;
    const maxX = cssWidth - 3;
    const tokenColorMap: Record<string, string> = {
      comment: colors.syntaxComment,
      preprocessor: isDark ? '#C084FC' : '#7E22CE',
      string: colors.syntaxString,
      keyword: colors.syntaxKeyword,
      type: colors.green,
      number: colors.accent,
      identifier: colors.syntaxVariable || colors.text,
      symbol: colors.textMuted,
    };

    // Render crisp miniature glyphs matching VS Code (~1.05x2.2px chars at 3px line step)
    const textScaleX = 0.175;
    const textScaleY = 0.22;

    ctx.save();
    ctx.beginPath();
    ctx.rect(leftPad, 0, Math.max(1, maxX - leftPad), cssHeight);
    ctx.clip();
    ctx.font = "10px 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const spaceAdvance = Math.max(5.5, ctx.measureText(' ').width) * textScaleX;

    for (let lineNum = layout.startLine; lineNum <= layout.endLine; lineNum++) {
      const lineText = doc.line(lineNum).text;
      const y = (lineNum - 1) * layout.lineStep - layout.minimapScrollTop + 1;
      if (y > cssHeight || y + layout.lineStep < 0) continue;

      const diagSev = diagLineSeverity.get(lineNum);
      if (diagSev) {
        const diagColor = diagSev === 'error' ? colors.red : diagSev === 'warning' ? colors.accent : colors.textMuted;
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = diagColor;
        ctx.fillRect(0, y - 0.5, cssWidth, layout.lineStep);
        ctx.restore();
        ctx.fillStyle = diagColor;
        ctx.fillRect(cssWidth - 3, y - 0.5, 3, Math.max(2, layout.lineStep));
      }

      if (searchNeedle) {
        const hay = searchStateRef.current.caseSensitive ? lineText : lineText.toLowerCase();
        if (hay.includes(searchNeedle)) {
          ctx.save();
          ctx.globalAlpha = 0.28;
          ctx.fillStyle = colors.accent;
          ctx.fillRect(0, y - 0.5, cssWidth, layout.lineStep);
          ctx.restore();
          ctx.fillStyle = colors.accent;
          ctx.fillRect(cssWidth - 3, y - 0.5, 3, layout.lineStep);
        }
      }

      if (!lineText.trim()) continue;

      const visibleLine = lineText.length > 220 ? lineText.slice(0, 220) : lineText;
      const tokens = tokenizeMinimapLine(visibleLine);
      const widthCache = minimapWidthCacheRef.current;
      let cursorX = leftPad;
      for (const token of tokens) {
        if (cursorX >= maxX) break;
        if (token.kind === 'whitespace') {
          let expandedLen = 0;
          for (let k = 0; k < token.text.length; k++) {
            expandedLen += token.text.charCodeAt(k) === 9 ? 2 : 1;
          }
          cursorX += expandedLen * spaceAdvance;
        } else {
          ctx.fillStyle = tokenColorMap[token.kind] || colors.textMuted;
          ctx.globalAlpha = token.kind === 'symbol' ? 0.9 : 1;
          ctx.save();
          ctx.translate(cursorX, y);
          ctx.scale(textScaleX, textScaleY);
          ctx.fillText(token.text, 0, 0);
          ctx.restore();
          let measured = widthCache.get(token.text);
          if (measured === undefined) {
            measured = ctx.measureText(token.text).width;
            if (widthCache.size >= 4000) widthCache.clear();
            widthCache.set(token.text, measured);
          }
          cursorX += measured * textScaleX;
        }
      }
    }
    ctx.restore();

    // Crisp viewport border
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, layout.vpTop + 0.5, cssWidth - 1, Math.max(2, layout.vpHeight - 1));
    ctx.restore();
  };

  const drawMinimapRef = useRef(drawMinimap);
  drawMinimapRef.current = drawMinimap;

  const scheduleMinimapDraw = (view: EditorView) => {
    if (!showMinimapRef.current) return;
    if (minimapRafRef.current !== null) return;
    minimapRafRef.current = requestAnimationFrame(() => {
      minimapRafRef.current = null;
      if (viewRef.current === view) {
        drawMinimapRef.current(view);
      }
    });
  };
  const scheduleMinimapDrawRef = useRef(scheduleMinimapDraw);
  scheduleMinimapDrawRef.current = scheduleMinimapDraw;

  const updateCursorDisplay = (lineNumber: number, col: number, selEmpty: boolean) => {
    if (cursorBadgeRef.current) {
      cursorBadgeRef.current.textContent = `Ln ${lineNumber}, Col ${col} · C++`;
    }
    const nextHasSelection = !selEmpty;
    if (hasSelectionRef.current !== nextHasSelection) {
      hasSelectionRef.current = nextHasSelection;
      setHasSelection(nextHasSelection);
    }
    onCursorRef.current?.(lineNumber, col);
  };
  const updateCursorDisplayRef = useRef(updateCursorDisplay);
  updateCursorDisplayRef.current = updateCursorDisplay;

  const flushPendingContent = (emitCallback = true): Array<{ fileId: string; content: string }> => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (dirtyFileIdsRef.current.size === 0) return [];

    const view = viewRef.current;
    const loadedId = loadedFileIdRef.current;
    const flushed: Array<{ fileId: string; content: string }> = [];

    for (const fileId of dirtyFileIdsRef.current) {
      let text: string | undefined;
      if (view && loadedId === fileId) {
        text = view.state.doc.toString();
      } else {
        text = fileStatesRef.current.get(fileId)?.doc.toString();
      }
      if (text !== undefined) {
        lastSyncedContentRef.current.set(fileId, text);
        flushed.push({ fileId, content: text });
        if (emitCallback) {
          onUpdateRef.current(fileId, text);
        }
      }
    }

    dirtyFileIdsRef.current.clear();
    return flushed;
  };
  const flushPendingContentRef = useRef(flushPendingContent);
  flushPendingContentRef.current = flushPendingContent;

  const scheduleContentSync = (fileId: string) => {
    dirtyFileIdsRef.current.add(fileId);
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      flushPendingContentRef.current(true);
    }, 220);
  };
  const scheduleContentSyncRef = useRef(scheduleContentSync);
  scheduleContentSyncRef.current = scheduleContentSync;

  const hasActiveFile = Boolean(activeFile);
  const wasEmptyRef = useRef(!hasActiveFile);

  const createFileEditorState = (docText: string): EditorState =>
    EditorState.create({
      doc: docText,
      extensions: [
        diagGutterCompRef.current.of(
          activeFileDiagnosticsRef.current.length > 0 ? diagnosticsGutterExtension : []
        ),
        lineNumbersCompRef.current.of(showLineNumbers ? lineNumbers() : []),
        activeLineCompRef.current.of(
          highlightActiveLineEnabled ? [highlightActiveLineGutter(), highlightActiveLine()] : []
        ),
        history(),
        foldGutter(),
        bracketMatchCompRef.current.of(bracketMatchingEnabled ? bracketMatching() : []),
        autoIndentCompRef.current.of(autoIndentEnabled ? indentOnInput() : []),
        closeBrackets(),
        highlightSelectionMatches(),
        cpp(),
        autocompletion({ override: [createCppCompletionSource(() => snippetsRef.current)] }),
        diagnosticsDataField,
        diagnosticsDecoField,
        diagnosticsHoverExtension,
        themeCompRef.current.of(
          buildYuzuCodeTheme(themeDef, fontSize, fontFamily, lineHeight, accentOverride, editorBgOverride, textOverride, borderOverride)
        ),
        wrapCompRef.current.of(wordWrap ? EditorView.lineWrapping : []),
        tabSizeCompRef.current.of(indentUnit.of(' '.repeat(tabSize))),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...foldKeymap,
          indentWithTab,
          {
            key: 'Mod-f',
            run: () => {
              setShowSearch(true);
              return true;
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !suppressUpdateRef.current && activeFileRef.current) {
            scheduleContentSyncRef.current(activeFileRef.current.id);
          }
          if (update.selectionSet || update.docChanged) {
            const sel = update.state.selection.main;
            const line = update.state.doc.lineAt(sel.head);
            const col = sel.head - line.from + 1;
            updateCursorDisplayRef.current(line.number, col, sel.empty);
          }
          if (update.docChanged || update.geometryChanged || update.selectionSet || update.viewportChanged) {
            scheduleMinimapDrawRef.current(update.view);
          }
        }),
      ],
    });

  useEffect(() => {
    const validIds = new Set(files.map((f) => f.id));
    for (const cachedId of fileStatesRef.current.keys()) {
      if (!validIds.has(cachedId)) {
        fileStatesRef.current.delete(cachedId);
        lastSyncedContentRef.current.delete(cachedId);
        dirtyFileIdsRef.current.delete(cachedId);
      }
    }
  }, [files]);

  useEffect(() => {
    if (!hasActiveFile || !hostRef.current) {
      wasEmptyRef.current = true;
      loadedFileIdRef.current = null;
      hasSelectionRef.current = false;
      setHasSelection(false);
      return;
    }

    const currentFile = activeFileRef.current;
    const fileId = currentFile?.id ?? null;
    const currentContent = currentFile?.content ?? '';
    if (fileId) {
      lastSyncedContentRef.current.set(fileId, currentContent);
    }
    const cachedState = fileId ? fileStatesRef.current.get(fileId) : undefined;
    const state =
      cachedState && cachedState.doc.toString() === currentContent
        ? cachedState
        : createFileEditorState(currentContent);

    loadedFileIdRef.current = fileId;

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;
    if (activeFileDiagnosticsRef.current.length > 0) {
      view.dispatch({
        effects: [
          setDiagnosticsEffect.of(activeFileDiagnosticsRef.current),
          diagGutterCompRef.current.reconfigure(diagnosticsGutterExtension),
        ],
      });
    }

    const sel = view.state.selection.main;
    const initLine = view.state.doc.lineAt(sel.head);
    const initCol = sel.head - initLine.from + 1;
    updateCursorDisplayRef.current(initLine.number, initCol, sel.empty);

    const scroller = view.scrollDOM;
    const onScroll = () => scheduleMinimapDrawRef.current(view);
    const onBlur = () => {
      flushPendingContentRef.current(true);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    view.contentDOM.addEventListener('blur', onBlur);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => scheduleMinimapDrawRef.current(view));
      ro.observe(scroller);
    }

    scheduleMinimapDrawRef.current(view);

    if (wasEmptyRef.current) {
      wasEmptyRef.current = false;
      requestAnimationFrame(() => {
        if (viewRef.current === view) {
          view.focus();
        }
      });
    }

    return () => {
      if (minimapRafRef.current !== null) {
        cancelAnimationFrame(minimapRafRef.current);
        minimapRafRef.current = null;
      }
      flushPendingContentRef.current(true);
      if (loadedFileIdRef.current) {
        fileStatesRef.current.set(loadedFileIdRef.current, view.state);
      }
      ro?.disconnect();
      view.contentDOM.removeEventListener('blur', onBlur);
      scroller.removeEventListener('scroll', onScroll);
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widgetId, hasActiveFile]);

  useEffect(() => {
    const view = viewRef.current;
    const canvas = minimapCanvasRef.current;
    if (!view || !showMinimap || !canvas) return;

    scheduleMinimapDrawRef.current(view);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (viewRef.current) scheduleMinimapDrawRef.current(viewRef.current);
      });
      ro.observe(canvas);
    }

    return () => {
      ro?.disconnect();
    };
  }, [widgetId, showMinimap, activeFile?.id]);

  useEffect(() => {
    if (!registerEditorActions) return;
    registerEditorActions(widgetId, {
      insertText: (txt: string) => {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: txt },
          selection: { anchor: from + txt.length },
        });
        view.focus();
      },
      getSelection: () => {
        const view = viewRef.current;
        if (!view) return { from: 0, to: 0, text: '' };
        const { from, to } = view.state.selection.main;
        return { from, to, text: view.state.sliceDoc(from, to) };
      },
      openSearch: () => setShowSearch(true),
      scrollToLine: (lineNumber: number, colNumber = 1) => {
        const view = viewRef.current;
        if (!view) return;
        const clampedLine = Math.max(1, Math.min(view.state.doc.lines, lineNumber));
        const line = view.state.doc.line(clampedLine);
        const colOffset = Math.max(0, Math.min(line.length, (colNumber || 1) - 1));
        const anchor = line.from + colOffset;
        view.dispatch({
          selection: { anchor },
          effects: EditorView.scrollIntoView(anchor, { y: 'center' }),
        });
        view.focus();
      },
      flushPendingContent: (emitCallback = true) => flushPendingContentRef.current(emitCallback),
    });
  }, [widgetId, registerEditorActions]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !activeFile) return;

    const prevFileId = loadedFileIdRef.current;
    if (prevFileId !== activeFile.id) {
      if (prevFileId) {
        fileStatesRef.current.set(prevFileId, view.state);
        if (dirtyFileIdsRef.current.has(prevFileId)) {
          flushPendingContentRef.current(true);
        }
      }
      loadedFileIdRef.current = activeFile.id;
      lastSyncedContentRef.current.set(activeFile.id, activeFile.content);

      let nextState = fileStatesRef.current.get(activeFile.id);
      if (!nextState) {
        nextState = createFileEditorState(activeFile.content);
        fileStatesRef.current.set(activeFile.id, nextState);
      }

      suppressUpdateRef.current = true;
      try {
        view.setState(nextState);
        // Re-apply current editor appearance/behavior settings to the restored state
        view.dispatch({
          effects: [
            themeCompRef.current.reconfigure(
              buildYuzuCodeTheme(themeDef, fontSize, fontFamily, lineHeight, accentOverride, editorBgOverride, textOverride, borderOverride)
            ),
            wrapCompRef.current.reconfigure(wordWrap ? EditorView.lineWrapping : []),
            tabSizeCompRef.current.reconfigure(indentUnit.of(' '.repeat(tabSize))),
            lineNumbersCompRef.current.reconfigure(showLineNumbers ? lineNumbers() : []),
            activeLineCompRef.current.reconfigure(
              highlightActiveLineEnabled ? [highlightActiveLineGutter(), highlightActiveLine()] : []
            ),
            autoIndentCompRef.current.reconfigure(autoIndentEnabled ? indentOnInput() : []),
            bracketMatchCompRef.current.reconfigure(bracketMatchingEnabled ? bracketMatching() : []),
            diagGutterCompRef.current.reconfigure(
              activeFileDiagnosticsRef.current.length > 0 ? diagnosticsGutterExtension : []
            ),
            setDiagnosticsEffect.of(activeFileDiagnosticsRef.current),
            setSearchQuery.of(
              new SearchQuery({
                search: showSearch ? searchText : '',
                replace: replaceText,
                caseSensitive,
              })
            ),
          ],
        });
        const currentText = view.state.doc.toString();
        if (currentText !== activeFile.content) {
          view.dispatch({
            changes: { from: 0, to: currentText.length, insert: activeFile.content },
          });
        }
      } finally {
        suppressUpdateRef.current = false;
      }

      const sel = view.state.selection.main;
      const line = view.state.doc.lineAt(sel.head);
      const col = sel.head - line.from + 1;
      updateCursorDisplayRef.current(line.number, col, sel.empty);
      scheduleMinimapDrawRef.current(view);
      return;
    }

    if (lastSyncedContentRef.current.get(activeFile.id) === activeFile.content) {
      return;
    }

    lastSyncedContentRef.current.set(activeFile.id, activeFile.content);
    dirtyFileIdsRef.current.delete(activeFile.id);
    if (debounceTimerRef.current !== null && dirtyFileIdsRef.current.size === 0) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const targetText = activeFile.content;
    const currentText = view.state.doc.toString();
    if (currentText !== targetText) {
      suppressUpdateRef.current = true;
      try {
        view.dispatch({
          changes: { from: 0, to: currentText.length, insert: targetText },
        });
      } finally {
        suppressUpdateRef.current = false;
      }
      scheduleMinimapDrawRef.current(view);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFile?.id, activeFile?.content]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        themeCompRef.current.reconfigure(
          buildYuzuCodeTheme(themeDef, fontSize, fontFamily, lineHeight, accentOverride, editorBgOverride, textOverride, borderOverride)
        ),
        wrapCompRef.current.reconfigure(wordWrap ? EditorView.lineWrapping : []),
        tabSizeCompRef.current.reconfigure(indentUnit.of(' '.repeat(tabSize))),
        lineNumbersCompRef.current.reconfigure(showLineNumbers ? lineNumbers() : []),
        activeLineCompRef.current.reconfigure(
          highlightActiveLineEnabled ? [highlightActiveLineGutter(), highlightActiveLine()] : []
        ),
        autoIndentCompRef.current.reconfigure(autoIndentEnabled ? indentOnInput() : []),
        bracketMatchCompRef.current.reconfigure(bracketMatchingEnabled ? bracketMatching() : []),
      ],
    });
    scheduleMinimapDrawRef.current(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    themeDef,
    accentOverride,
    editorBgOverride,
    borderOverride,
    textOverride,
    fontFamily,
    fontSize,
    lineHeight,
    wordWrap,
    tabSize,
    showMinimap,
    showLineNumbers,
    highlightActiveLineEnabled,
    autoIndentEnabled,
    bracketMatchingEnabled,
  ]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const query = new SearchQuery({
      search: showSearch ? searchText : '',
      replace: replaceText,
      caseSensitive,
    });
    view.dispatch({ effects: setSearchQuery.of(query) });
    scheduleMinimapDrawRef.current(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSearch, searchText, replaceText, caseSensitive]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        diagGutterCompRef.current.reconfigure(
          activeFileDiagnostics.length > 0 ? diagnosticsGutterExtension : []
        ),
        setDiagnosticsEffect.of(activeFileDiagnostics),
      ],
    });
    scheduleMinimapDrawRef.current(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFileDiagnostics, activeFile?.id]);

  const scrollEditorToMinimapClientY = (clientY: number) => {
    const view = viewRef.current;
    const canvas = minimapCanvasRef.current;
    if (!view || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scroller = view.scrollDOM;
    scroller.scrollTop = computeEditorScrollFromMinimapY({
      pointerY: clientY - rect.top,
      canvasHeight: Math.max(1, rect.height),
      totalLines: view.state.doc.lines,
      scrollHeight: scroller.scrollHeight,
      clientHeight: scroller.clientHeight,
      lineStep: MINIMAP_LINE_STEP,
    });
  };

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!minimapDragRef.current) return;
      scrollEditorToMinimapClientY(e.clientY);
    };
    const onMouseUp = () => {
      minimapDragRef.current = false;
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const handleMinimapMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    minimapDragRef.current = true;
    scrollEditorToMinimapClientY(e.clientY);
  };

  const handleSendToAi = () => {
    const view = viewRef.current;
    if (!view || !activeFile || !onSendSelectionToAi) return;
    const sel = view.state.selection.main;
    const selectionText = sel.empty ? view.state.doc.toString() : view.state.sliceDoc(sel.from, sel.to);
    const lineFrom = sel.empty ? 1 : view.state.doc.lineAt(sel.from).number;
    const lineTo = sel.empty ? view.state.doc.lines : view.state.doc.lineAt(sel.to).number;
    onSendSelectionToAi({
      fileId: activeFile.id,
      fileName: activeFile.name,
      selection: selectionText,
      lineFrom,
      lineTo,
    });
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* File Tabs Bar */}
      <div
        className="flex items-center justify-between gap-2 px-2 py-1 border-b shrink-0 overflow-x-auto"
        style={{
          backgroundColor: tabDragOver ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-header-bg)',
          borderColor: 'var(--yuzu-hairline)',
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-yuzucode-filetab')) {
            e.preventDefault();
            setTabDragOver(true);
          }
        }}
        onDragLeave={() => setTabDragOver(false)}
        onDrop={(e) => {
          setTabDragOver(false);
          const raw = e.dataTransfer.getData('application/x-yuzucode-filetab');
          if (!raw) return;
          try {
            const parsed = JSON.parse(raw) as { sourceWidgetId: string; fileId: string };
            if (parsed.fileId) {
              e.preventDefault();
              e.stopPropagation();
              onReorderOrAcceptTab(parsed.sourceWidgetId, parsed.fileId);
            }
          } catch {
            // ignore
          }
        }}
      >
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
          {openTabs.map((file) => {
            const isActive = activeFile?.id === file.id;
            return (
              <div
                key={file.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    'application/x-yuzucode-filetab',
                    JSON.stringify({ sourceWidgetId: widgetId, fileId: file.id })
                  );
                  e.dataTransfer.effectAllowed = 'move';
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs border shrink-0 relative"
                style={{
                  backgroundColor: isActive ? 'var(--yuzu-editor-bg)' : 'transparent',
                  borderColor: isActive ? 'var(--yuzu-border)' : 'transparent',
                  borderTopColor: isActive ? 'var(--yuzu-accent)' : 'transparent',
                  borderTopWidth: isActive ? '2px' : '1px',
                  color: isActive ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    flushPendingContent(true);
                    onSelectTab(file.id);
                  }}
                  className="font-mono text-[11px] font-medium cursor-pointer whitespace-nowrap"
                >
                  {file.name}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    flushPendingContent(true);
                    onCloseTab(file.id);
                  }}
                  aria-label={`Close tab ${file.name}`}
                  className="opacity-55 hover:opacity-100 cursor-pointer p-0.5"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={onCreateNewFile}
            title="New C++ file"
            aria-label="New file in editor"
            className="p-1 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer shrink-0"
            style={{ color: 'var(--yuzu-text-muted)' }}
          >
            <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeFile && onSendSelectionToAi && (
            <button
              type="button"
              onClick={handleSendToAi}
              title={
                hasSelection
                  ? 'Send selected code to AI Assistant'
                  : 'Send active file to AI Assistant'
              }
              className="px-2 py-0.5 border text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
              style={{
                borderColor: hasSelection ? 'var(--yuzu-accent)' : 'var(--yuzu-border)',
                backgroundColor: hasSelection ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                color: hasSelection ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
              }}
            >
              <Bot className="w-3 h-3" aria-hidden="true" />
              <span>{hasSelection ? 'Ask AI (Sel)' : 'Ask AI'}</span>
            </button>
          )}
          {activeFile && (
            <button
              type="button"
              onClick={() => {
                flushPendingContent(true);
                onFormatActiveFile(activeFile.id);
              }}
              title="Format C++ File"
              aria-label="Format C++ File"
              className="p-1 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
              style={{ color: 'var(--yuzu-text-muted)' }}
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSearch((s) => !s)}
            title="Find & Replace (Ctrl/Cmd+F)"
            aria-label="Toggle Find and Replace"
            className="p-1 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
            style={{
              color: showSearch ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
              backgroundColor: showSearch ? 'var(--yuzu-accent-soft)' : 'transparent',
            }}
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleMinimap}
            title={showMinimap ? 'Hide Minimap' : 'Show Minimap'}
            aria-label={showMinimap ? 'Hide Minimap' : 'Show Minimap'}
            className="p-1 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
            style={{
              color: showMinimap ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
              backgroundColor: showMinimap ? 'var(--yuzu-accent-soft)' : 'transparent',
            }}
          >
            {showMinimap ? <Eye className="w-3.5 h-3.5" aria-hidden="true" /> : <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Find & Replace Toolbar */}
      {showSearch && (
        <div
          className="px-2.5 py-1.5 border-b flex flex-wrap items-center gap-2 text-xs shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-surface-alt)',
            borderColor: 'var(--yuzu-border)',
          }}
        >
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Find..."
            aria-label="Find text"
            className="px-2 py-1 border text-xs w-36 outline-none font-mono"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-border)',
            }}
          />
          <button
            type="button"
            onClick={() => viewRef.current && findPrevious(viewRef.current)}
            aria-label="Find previous"
            className="p-1 border cursor-pointer"
            style={{ borderColor: 'var(--yuzu-border)' }}
          >
            <ArrowUp className="w-3 h-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => viewRef.current && findNext(viewRef.current)}
            aria-label="Find next"
            className="p-1 border cursor-pointer"
            style={{ borderColor: 'var(--yuzu-border)' }}
          >
            <ArrowDown className="w-3 h-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setCaseSensitive((c) => !c)}
            className="px-1.5 py-0.5 border text-[11px] font-mono cursor-pointer"
            style={{
              borderColor: caseSensitive ? 'var(--yuzu-accent)' : 'var(--yuzu-border)',
              backgroundColor: caseSensitive ? 'var(--yuzu-accent-soft)' : 'transparent',
            }}
            title="Match Case"
          >
            Aa
          </button>
          <input
            type="text"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace..."
            aria-label="Replace text"
            className="px-2 py-1 border text-xs w-32 outline-none font-mono"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-border)',
            }}
          />
          <button
            type="button"
            onClick={() => viewRef.current && replaceNext(viewRef.current)}
            className="px-2 py-1 border text-[11px] cursor-pointer flex items-center gap-1"
            style={{ borderColor: 'var(--yuzu-border)' }}
          >
            <Replace className="w-3 h-3" aria-hidden="true" />
            Replace
          </button>
          <button
            type="button"
            onClick={() => viewRef.current && replaceAll(viewRef.current)}
            className="px-2 py-1 border text-[11px] cursor-pointer"
            style={{ borderColor: 'var(--yuzu-border)' }}
          >
            Replace All
          </button>
          <button
            type="button"
            onClick={() => setShowSearch(false)}
            aria-label="Close find bar"
            className="ml-auto p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Editor Body + Optional Minimap */}
      {!activeFile ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2">
          <p className="text-xs font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>
            No file open in this Code Editor.
          </p>
          <button
            type="button"
            onClick={onCreateNewFile}
            className="px-3 py-1.5 text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
          >
            Create File
          </button>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <div ref={hostRef} className="flex-1 min-w-0 h-full overflow-hidden" />
          {showMinimap && (
            <canvas
              ref={minimapCanvasRef}
              onMouseDown={handleMinimapMouseDown}
              title="Editor Minimap (click or drag to scroll)"
              aria-label="Editor Minimap (click or drag to scroll)"
              className="w-28 max-w-[26%] h-full shrink-0 border-l cursor-pointer block"
              style={{
                borderColor: 'var(--yuzu-border)',
                backgroundColor: editorBgOverride || 'var(--yuzu-header-bg)',
              }}
            />
          )}
        </div>
      )}

      {/* Compact Footer Info */}
      {activeFile && (
        <div
          className="px-2.5 py-0.5 border-t flex items-center justify-between text-[11px] tabular-nums shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-surface-alt)',
            borderColor: 'var(--yuzu-border)',
            color: 'var(--yuzu-text-muted)',
          }}
        >
          <span>{activeFile.name}</span>
          <span ref={cursorBadgeRef}>
            Ln 1, Col 1 · C++
          </span>
        </div>
      )}
    </div>
  );
}
