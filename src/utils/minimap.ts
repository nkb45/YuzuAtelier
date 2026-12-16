import { ConnectionNode, ProjectConnectionGraph } from '../types';

export type MinimapTokenKind =
  | 'whitespace'
  | 'comment'
  | 'preprocessor'
  | 'string'
  | 'keyword'
  | 'type'
  | 'number'
  | 'identifier'
  | 'symbol';

export interface MinimapToken {
  text: string;
  kind: MinimapTokenKind;
}

const CPP_KEYWORD_SET = new Set([
  'alignas', 'alignof', 'and', 'auto', 'break', 'case', 'catch', 'class',
  'const', 'constexpr', 'continue', 'decltype', 'default', 'delete', 'do',
  'else', 'enum', 'explicit', 'false', 'for', 'friend', 'if', 'inline',
  'mutable', 'namespace', 'new', 'noexcept', 'nullptr', 'operator', 'private',
  'protected', 'public', 'return', 'sizeof', 'static', 'struct', 'switch',
  'template', 'this', 'throw', 'true', 'try', 'typedef', 'typename', 'union',
  'using', 'virtual', 'volatile', 'while', 'import', 'export', 'function',
  'let', 'var', 'from', 'async', 'await',
]);

const CPP_TYPE_SET = new Set([
  'bool', 'char', 'double', 'float', 'int', 'long', 'short', 'signed',
  'unsigned', 'void', 'size_t', 'int64_t', 'uint64_t', 'string', 'vector',
  'map', 'unordered_map', 'set', 'unordered_set', 'pair', 'tuple', 'queue',
  'priority_queue', 'stack', 'deque', 'array', 'std', 'cin', 'cout', 'cerr', 'endl',
]);

const MINIMAP_TOKEN_CACHE_MAX = 2000;
const minimapTokenCache = new Map<string, MinimapToken[]>();

function isAsciiDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isNumberBodyChar(code: number): boolean {
  return (
    (code >= 48 && code <= 57) || // 0-9
    (code >= 97 && code <= 102) || // a-f
    (code >= 65 && code <= 70) || // A-F
    code === 120 || // x
    code === 88 || // X
    code === 46 || // .
    code === 95 || // _
    code === 117 || // u
    code === 85 || // U
    code === 108 || // l
    code === 76 // L
  );
}

function isIdentStart(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95;
}

function isIdentBody(code: number): boolean {
  return isIdentStart(code) || isAsciiDigit(code);
}

function isTokenBoundaryChar(code: number): boolean {
  return (
    code === 32 || // ' '
    code === 9 || // '\t'
    isIdentBody(code) ||
    code === 34 || // '"'
    code === 39 || // "'"
    code === 47 || // '/'
    code === 35 // '#'
  );
}

export function tokenizeMinimapLine(lineText: string): MinimapToken[] {
  const canCache = lineText.length <= 400;
  if (canCache) {
    const cached = minimapTokenCache.get(lineText);
    if (cached) {
      return cached;
    }
  }

  const tokens: MinimapToken[] = [];
  const len = lineText.length;
  let i = 0;
  let onlyWhitespaceSoFar = true;

  while (i < len) {
    const code = lineText.charCodeAt(i);

    // Whitespace run (' ' or '\t')
    if (code === 32 || code === 9) {
      let j = i + 1;
      while (j < len) {
        const c = lineText.charCodeAt(j);
        if (c !== 32 && c !== 9) break;
        j++;
      }
      tokens.push({ text: lineText.slice(i, j), kind: 'whitespace' });
      i = j;
      continue;
    }

    // Line / block comment ('//' or '/*')
    if (code === 47 && i + 1 < len) {
      const next = lineText.charCodeAt(i + 1);
      if (next === 47 || next === 42) {
        tokens.push({ text: lineText.slice(i), kind: 'comment' });
        break;
      }
    }

    // Preprocessor directive (#include, #define, etc.)
    if (code === 35 && onlyWhitespaceSoFar) {
      tokens.push({ text: lineText.slice(i), kind: 'preprocessor' });
      break;
    }

    onlyWhitespaceSoFar = false;

    // String or char literal ('"' or "'")
    if (code === 34 || code === 39) {
      let j = i + 1;
      while (j < len) {
        const c = lineText.charCodeAt(j);
        if (c === 92 && j + 1 < len) {
          j += 2;
          continue;
        }
        if (c === code) {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ text: lineText.slice(i, j), kind: 'string' });
      i = j;
      continue;
    }

    // Number literal
    if (isAsciiDigit(code)) {
      let j = i + 1;
      while (j < len && isNumberBodyChar(lineText.charCodeAt(j))) j++;
      tokens.push({ text: lineText.slice(i, j), kind: 'number' });
      i = j;
      continue;
    }

    // Identifier / Keyword / Type
    if (isIdentStart(code)) {
      let j = i + 1;
      while (j < len && isIdentBody(lineText.charCodeAt(j))) j++;
      const word = lineText.slice(i, j);
      const kind: MinimapTokenKind = CPP_KEYWORD_SET.has(word)
        ? 'keyword'
        : CPP_TYPE_SET.has(word)
        ? 'type'
        : 'identifier';
      tokens.push({ text: word, kind });
      i = j;
      continue;
    }

    // Symbol / punctuation run
    let j = i + 1;
    while (j < len && !isTokenBoundaryChar(lineText.charCodeAt(j))) j++;
    tokens.push({ text: lineText.slice(i, j), kind: 'symbol' });
    i = j;
  }

  if (canCache) {
    if (minimapTokenCache.size >= MINIMAP_TOKEN_CACHE_MAX) {
      const oldestKey = minimapTokenCache.keys().next().value;
      if (oldestKey !== undefined) {
        minimapTokenCache.delete(oldestKey);
      }
    }
    minimapTokenCache.set(lineText, tokens);
  }

  return tokens;
}

export interface CodeMinimapLayout {
  lineStep: number;
  totalContentHeight: number;
  minimapScrollTop: number;
  startLine: number;
  endLine: number;
  vpTop: number;
  vpHeight: number;
  activeLineY: number | null;
}

export function computeCodeMinimapLayout(params: {
  totalLines: number;
  canvasHeight: number;
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  lineStep?: number;
  activeLine?: number;
}): CodeMinimapLayout {
  const lineStep = params.lineStep ?? 3;
  const safeTotal = Math.max(1, params.totalLines);
  const safeHeight = Math.max(1, params.canvasHeight);
  const totalContentHeight = safeTotal * lineStep;

  const maxEditorScroll = Math.max(0, params.scrollHeight - params.clientHeight);
  const scrollRatio = maxEditorScroll > 0 ? Math.max(0, Math.min(1, params.scrollTop / maxEditorScroll)) : 0;

  const maxMinimapScroll = Math.max(0, totalContentHeight - safeHeight);
  const minimapScrollTop = scrollRatio * maxMinimapScroll;

  const startLine = Math.max(1, Math.floor(minimapScrollTop / lineStep) + 1);
  const visibleCapacity = Math.ceil(safeHeight / lineStep) + 2;
  const endLine = Math.min(safeTotal, startLine + visibleCapacity);

  const renderedAreaHeight = Math.min(safeHeight, totalContentHeight);
  const visibleFraction =
    params.scrollHeight > 0 ? Math.min(1, params.clientHeight / params.scrollHeight) : 1;
  const vpHeight = Math.max(16, Math.min(renderedAreaHeight, renderedAreaHeight * visibleFraction));
  const maxVpTop = Math.max(0, renderedAreaHeight - vpHeight);
  const vpTop = scrollRatio * maxVpTop;

  let activeLineY: number | null = null;
  if (params.activeLine && params.activeLine >= 1 && params.activeLine <= safeTotal) {
    const y = (params.activeLine - 1) * lineStep - minimapScrollTop;
    if (y >= 0 && y <= safeHeight) {
      activeLineY = y;
    }
  }

  return {
    lineStep,
    totalContentHeight,
    minimapScrollTop,
    startLine,
    endLine,
    vpTop,
    vpHeight,
    activeLineY,
  };
}

export function computeEditorScrollFromMinimapY(params: {
  pointerY: number;
  canvasHeight: number;
  totalLines: number;
  scrollHeight: number;
  clientHeight: number;
  lineStep?: number;
}): number {
  const lineStep = params.lineStep ?? 3;
  const totalContentHeight = Math.max(1, params.totalLines) * lineStep;
  const renderedAreaHeight = Math.max(1, Math.min(params.canvasHeight, totalContentHeight));
  const visibleFraction =
    params.scrollHeight > 0 ? Math.min(1, params.clientHeight / params.scrollHeight) : 1;
  const vpHeight = Math.max(16, Math.min(renderedAreaHeight, renderedAreaHeight * visibleFraction));
  const maxVpTop = Math.max(0, renderedAreaHeight - vpHeight);
  const targetVpTop = Math.max(0, Math.min(maxVpTop, params.pointerY - vpHeight / 2));
  const ratio = maxVpTop > 0 ? targetVpTop / maxVpTop : 0;
  const maxEditorScroll = Math.max(0, params.scrollHeight - params.clientHeight);
  return ratio * maxEditorScroll;
}

export interface ConnectionMinimapMetrics {
  minX: number;
  minY: number;
  width: number;
  height: number;
  minimapWidth: number;
  minimapHeight: number;
  viewportRect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export function computeConnectionMinimapMetrics(params: {
  nodes: ConnectionNode[];
  getNodeHeight: (node: ConnectionNode) => number;
  canvasWidth: number;
  canvasHeight: number;
  viewport: ProjectConnectionGraph['viewport'];
  minimapWidth?: number;
  minimapHeight?: number;
}): ConnectionMinimapMetrics {
  const minimapWidth = params.minimapWidth ?? 192;
  const minimapHeight = params.minimapHeight ?? 128;
  const zoom = Math.max(0.1, params.viewport.zoom || 1);
  const cw = Math.max(200, params.canvasWidth || 800);
  const ch = Math.max(150, params.canvasHeight || 500);

  const viewWorldLeft = -params.viewport.x / zoom;
  const viewWorldTop = -params.viewport.y / zoom;
  const viewWorldRight = viewWorldLeft + cw / zoom;
  const viewWorldBottom = viewWorldTop + ch / zoom;

  let minX = Math.min(0, viewWorldLeft - 40);
  let minY = Math.min(0, viewWorldTop - 40);
  let maxX = Math.max(1200, viewWorldRight + 40);
  let maxY = Math.max(800, viewWorldBottom + 40);

  for (const n of params.nodes) {
    minX = Math.min(minX, n.x - 50);
    minY = Math.min(minY, n.y - 50);
    maxX = Math.max(maxX, n.x + n.width + 60);
    maxY = Math.max(maxY, n.y + params.getNodeHeight(n) + 60);
  }

  const worldWidth = Math.max(400, maxX - minX);
  const worldHeight = Math.max(300, maxY - minY);

  const vx = ((viewWorldLeft - minX) / worldWidth) * minimapWidth;
  const vy = ((viewWorldTop - minY) / worldHeight) * minimapHeight;
  const vw = Math.max(10, ((cw / zoom) / worldWidth) * minimapWidth);
  const vh = Math.max(8, ((ch / zoom) / worldHeight) * minimapHeight);

  return {
    minX,
    minY,
    width: worldWidth,
    height: worldHeight,
    minimapWidth,
    minimapHeight,
    viewportRect: {
      x: vx,
      y: vy,
      width: vw,
      height: vh,
    },
  };
}

export function minimapPointToCanvasViewport(params: {
  relX: number;
  relY: number;
  metrics: ConnectionMinimapMetrics;
  canvasWidth: number;
  canvasHeight: number;
  zoom: number;
}): { x: number; y: number } {
  const rx = Math.max(0, Math.min(1, params.relX));
  const ry = Math.max(0, Math.min(1, params.relY));
  const worldX = params.metrics.minX + rx * params.metrics.width;
  const worldY = params.metrics.minY + ry * params.metrics.height;
  const cw = Math.max(200, params.canvasWidth || 800);
  const ch = Math.max(150, params.canvasHeight || 500);
  return {
    x: Math.round(cw / 2 - worldX * params.zoom),
    y: Math.round(ch / 2 - worldY * params.zoom),
  };
}
