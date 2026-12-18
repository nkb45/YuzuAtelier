import {
  GridPanel,
  JudgeVerdict,
  TestCaseResult,
  WidgetCatalogItemLike,
} from './cppUtilsTypes';

export interface DiffLine {
  lineNumber: number;
  expected: string;
  actual: string;
  matched: boolean;
}

/**
 * Formats an entire C++ source file with consistent 4-space (or custom) indentation,
 * clean brace placement, and normalized spacing.
 */
export function formatCppCode(source: string, tabSize = 4): string {
  const indentUnit = ' '.repeat(Math.max(2, Math.min(8, tabSize)));
  const rawLines = source.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let indentLevel = 0;
  let inBlockComment = false;
  let rawStringDelimiter: string | null = null;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];

    // Inside a multi-line C++ raw string literal: preserve exact raw content & indentation
    if (rawStringDelimiter !== null) {
      out.push(line);
      const closeSeq = `)${rawStringDelimiter}"`;
      const closeIdx = line.indexOf(closeSeq);
      if (closeIdx !== -1) {
        const afterRaw = line.slice(closeIdx + closeSeq.length);
        rawStringDelimiter = null;
        // Count any trailing braces on the line after the raw string ends
        let afterCode = '';
        for (let j = 0; j < afterRaw.length; j++) {
          const ch = afterRaw[j];
          if (ch === '/' && afterRaw[j + 1] === '/') break;
          if (ch === '/' && afterRaw[j + 1] === '*') {
            inBlockComment = true;
            j++;
            continue;
          }
          if (inBlockComment) {
            if (ch === '*' && afterRaw[j + 1] === '/') {
              inBlockComment = false;
              j++;
            }
            continue;
          }
          afterCode += ch;
        }
        let opens = 0;
        let closes = 0;
        for (const ch of afterCode) {
          if (ch === '{') opens++;
          else if (ch === '}') closes++;
        }
        indentLevel = Math.max(0, indentLevel + opens - closes);
      }
      continue;
    }

    const trimmed = line.trim();

    if (trimmed === '') {
      if (out.length > 0 && out[out.length - 1] !== '') {
        out.push('');
      }
      continue;
    }

    if (inBlockComment) {
      out.push(`${indentUnit.repeat(indentLevel)}${trimmed}`);
      const endIdx = trimmed.indexOf('*/');
      if (endIdx !== -1) {
        inBlockComment = false;
        const remainder = trimmed.slice(endIdx + 2);
        let opens = 0;
        let closes = 0;
        for (let j = 0; j < remainder.length; j++) {
          const ch = remainder[j];
          if (ch === '/' && remainder[j + 1] === '/') break;
          if (ch === '{') opens++;
          else if (ch === '}') closes++;
        }
        indentLevel = Math.max(0, indentLevel + opens - closes);
      }
      continue;
    }

    // Preprocessor directives stay at column 0
    if (trimmed.startsWith('#')) {
      out.push(trimmed);
      continue;
    }

    // Scan line to strip strings, raw strings, line comments, and block comments for brace counting
    let codeOnly = '';
    let nextRawDelimiter: string | null = null;
    let j = 0;
    while (j < trimmed.length) {
      const ch = trimmed[j];

      if (inBlockComment) {
        if (ch === '*' && trimmed[j + 1] === '/') {
          inBlockComment = false;
          j += 2;
        } else {
          j++;
        }
        continue;
      }

      if (ch === '/' && trimmed[j + 1] === '/') {
        break;
      }

      if (ch === '/' && trimmed[j + 1] === '*') {
        inBlockComment = true;
        j += 2;
        continue;
      }

      // C++ raw string literal: R"delim(...)delim"
      if (ch === 'R' && trimmed[j + 1] === '"') {
        const openParenIdx = trimmed.indexOf('(', j + 2);
        if (openParenIdx !== -1) {
          const delim = trimmed.slice(j + 2, openParenIdx);
          if (!/[\s()\\]/.test(delim) && delim.length <= 16) {
            const closeSeq = `)${delim}"`;
            const closeIdx = trimmed.indexOf(closeSeq, openParenIdx + 1);
            codeOnly += '""';
            if (closeIdx !== -1) {
              j = closeIdx + closeSeq.length;
              continue;
            } else {
              nextRawDelimiter = delim;
              break;
            }
          }
        }
      }

      if (ch === '"' || ch === "'") {
        const quote = ch;
        codeOnly += quote + quote;
        j++;
        while (j < trimmed.length) {
          if (trimmed[j] === '\\') {
            j += 2;
            continue;
          }
          if (trimmed[j] === quote) {
            j++;
            break;
          }
          j++;
        }
        continue;
      }

      codeOnly += ch;
      j++;
    }

    let leadingClosers = 0;
    for (let k = 0; k < codeOnly.length; k++) {
      if (codeOnly[k] === '}') leadingClosers++;
      else if (!/\s/.test(codeOnly[k])) break;
    }

    const lineIndent = Math.max(0, indentLevel - leadingClosers);

    // Public/private/protected labels indent one level less than class body
    const isAccessSpecifier = /^(public|private|protected)\s*:/.test(codeOnly.trim());
    const effectiveIndent = isAccessSpecifier ? Math.max(0, lineIndent - 1) : lineIndent;

    out.push(`${indentUnit.repeat(effectiveIndent)}${trimmed}`);

    let opens = 0;
    let closes = 0;
    for (const ch of codeOnly) {
      if (ch === '{') opens++;
      else if (ch === '}') closes++;
    }
    indentLevel = Math.max(0, indentLevel + opens - closes);

    if (nextRawDelimiter !== null) {
      rawStringDelimiter = nextRawDelimiter;
    }
  }

  while (out.length > 0 && out[out.length - 1] === '') {
    out.pop();
  }
  return out.length > 0 ? out.join('\n') + '\n' : '';
}

function normalizeHeaderPath(baseFileName: string, includeTarget: string): string {
  const cleanTarget = includeTarget.trim().replace(/\\/g, '/');
  if (!cleanTarget) return '';
  const baseParts = baseFileName.replace(/\\/g, '/').split('/').slice(0, -1);
  const targetParts = cleanTarget.split('/');
  const resolved = cleanTarget.startsWith('/') ? [] : [...baseParts];
  for (const part of targetParts) {
    if (!part || part === '.') continue;
    if (part === '..') resolved.pop();
    else resolved.push(part);
  }
  return resolved.join('/');
}

function extractCodeWithoutCommentsOnLine(
  line: string,
  state: { inBlockComment: boolean; rawStringDelim: string | null }
): string {
  let out = '';
  let i = 0;
  const n = line.length;

  while (i < n) {
    if (state.rawStringDelim !== null) {
      const closing = `)${state.rawStringDelim}"`;
      const closeIdx = line.indexOf(closing, i);
      if (closeIdx === -1) {
        return out;
      }
      state.rawStringDelim = null;
      i = closeIdx + closing.length;
      continue;
    }

    if (state.inBlockComment) {
      const endIdx = line.indexOf('*/', i);
      if (endIdx === -1) {
        return out;
      }
      state.inBlockComment = false;
      i = endIdx + 2;
      continue;
    }

    const ch = line[i];
    if (ch === '/' && i + 1 < n && line[i + 1] === '/') {
      break;
    }
    if (ch === '/' && i + 1 < n && line[i + 1] === '*') {
      state.inBlockComment = true;
      i += 2;
      continue;
    }

    if (ch === 'R' && i + 1 < n && line[i + 1] === '"') {
      const rawMatch = /^R"([^\s()\\]{0,16})\(/.exec(line.slice(i));
      if (rawMatch) {
        state.rawStringDelim = rawMatch[1];
        i += rawMatch[0].length;
        continue;
      }
    }

    if (ch === '"' || ch === "'") {
      // Preserve quoted include path when line starts with preprocessor #
      const keepQuote = /^\s*#\s*include\b/.test(out);
      if (keepQuote) out += ch;
      i += 1;
      while (i < n) {
        const c = line[i];
        if (keepQuote) out += c;
        if (c === '\\' && i + 1 < n) {
          if (keepQuote) out += line[i + 1];
          i += 2;
          continue;
        }
        i += 1;
        if (c === ch) break;
      }
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

/**
 * Resolves local #include "header.h" directives from project files and safe -D macros
 * so multi-file C++ projects compile cleanly on single-unit OnlineCompiler.io endpoints.
 */
export interface BundledLineOrigin {
  fileName: string;
  line: number;
}

export function bundleCppSourceWithLineMap(
  entryFile: { name: string; content: string },
  files: ReadonlyArray<{ name: string; content: string }>,
  compilerOptions?: string
): { code: string; includedFiles: string[]; lineMap: Array<BundledLineOrigin | null> } {
  const fileMap = new Map<string, { name: string; content: string }>();
  for (const f of files) {
    const norm = f.name.replace(/\\/g, '/').replace(/^\/+/, '');
    fileMap.set(norm, f);
  }

  const includedOrder: string[] = [];
  const includedReportedSet = new Set<string>();
  const pragmaOnceSet = new Set<string>();
  const activeStack = new Set<string>();
  const MAX_DEPTH = 16;
  const MAX_TOTAL_CHARS = 512 * 1024;
  let totalChars = 0;

  const expandFile = (
    fileName: string,
    rawContent: string,
    depth: number
  ): { lines: string[]; origins: Array<BundledLineOrigin | null> } => {
    if (depth > MAX_DEPTH || totalChars > MAX_TOTAL_CHARS) {
      const fallbackLines = rawContent.replace(/\r\n/g, '\n').split('\n');
      return {
        lines: fallbackLines,
        origins: fallbackLines.map((_, idx) => ({ fileName, line: idx + 1 })),
      };
    }
    const normSelf = fileName.replace(/\\/g, '/').replace(/^\/+/, '');
    activeStack.add(normSelf);

    const lines = rawContent.replace(/\r\n/g, '\n').split('\n');
    const outLines: string[] = [];
    const outOrigins: Array<BundledLineOrigin | null> = [];
    const lexState: { inBlockComment: boolean; rawStringDelim: string | null } = {
      inBlockComment: false,
      rawStringDelim: null,
    };

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const origin: BundledLineOrigin = { fileName: normSelf, line: idx + 1 };
      const effective = extractCodeWithoutCommentsOnLine(line, lexState);
      if (/^\s*#\s*pragma\s+once\b/.test(effective)) {
        pragmaOnceSet.add(normSelf);
        if (depth > 0) {
          continue;
        }
      }
      const incMatch = /^\s*#\s*include\s+"([^"\n]+)"\s*$/.exec(effective);
      if (incMatch) {
        const relResolved = normalizeHeaderPath(normSelf, incMatch[1]);
        const fallbackNorm = incMatch[1].trim().replace(/\\/g, '/').replace(/^\/+/, '');
        const target = fileMap.get(relResolved) || fileMap.get(fallbackNorm);
        if (target) {
          const targetKey = target.name.replace(/\\/g, '/').replace(/^\/+/, '');
          if (activeStack.has(targetKey) || pragmaOnceSet.has(targetKey)) {
            continue;
          }
          if (!includedReportedSet.has(targetKey)) {
            includedReportedSet.add(targetKey);
            includedOrder.push(targetKey);
          }
          totalChars += target.content.length;
          if (totalChars > MAX_TOTAL_CHARS) {
            outLines.push(line);
            outOrigins.push(origin);
            continue;
          }
          const expanded = expandFile(targetKey, target.content, depth + 1);
          outLines.push(`// --- begin ${targetKey} ---`);
          outOrigins.push(origin);
          outLines.push(...expanded.lines);
          outOrigins.push(...expanded.origins);
          outLines.push(`// --- end ${targetKey} ---`);
          outOrigins.push(origin);
          continue;
        }
      }
      outLines.push(line);
      outOrigins.push(origin);
    }

    activeStack.delete(normSelf);
    return { lines: outLines, origins: outOrigins };
  };

  const expandedEntry = expandFile(entryFile.name, entryFile.content, 0);
  let bundledLines = expandedEntry.lines;
  let lineMap = expandedEntry.origins;

  if (typeof compilerOptions === 'string' && compilerOptions.trim()) {
    const defines: string[] = [];
    const tokens = compilerOptions.trim().split(/\s+/);
    for (const tok of tokens) {
      const m = /^-D([A-Za-z_][A-Za-z0-9_]*)(?:=(.*))?$/.exec(tok);
      if (!m) continue;
      const macroName = m[1];
      const macroVal = m[2];
      defines.push(
        macroVal !== undefined ? `#define ${macroName} ${macroVal}` : `#define ${macroName} 1`
      );
    }
    if (defines.length > 0) {
      bundledLines = [...defines, ...bundledLines];
      lineMap = [...defines.map(() => null), ...lineMap];
    }
  }

  return {
    code: bundledLines.join('\n'),
    includedFiles: includedOrder,
    lineMap,
  };
}

export function bundleCppSourceForExecution(
  entryFile: { name: string; content: string },
  files: ReadonlyArray<{ name: string; content: string }>,
  compilerOptions?: string
): { code: string; includedFiles: string[] } {
  const { code, includedFiles } = bundleCppSourceWithLineMap(entryFile, files, compilerOptions);
  return { code, includedFiles };
}

export type ParsedTerminalCommand =
  | { kind: 'run'; stdin: string; useWidgetStdin: boolean }
  | { kind: 'build' }
  | { kind: 'test'; index?: number }
  | { kind: 'clear' }
  | { kind: 'help' }
  | { kind: 'file'; action: 'ls' | 'new' | 'rm' | 'mv' | 'cat'; args: string[] }
  | { kind: 'project'; action: 'info' | 'switch' | 'list'; args: string[] }
  | { kind: 'compiler'; action: 'show' | 'std' | 'opts'; args: string[] }
  | { kind: 'testcase'; action: 'list' | 'add' | 'edit' | 'rm' | 'run'; args: string[] }
  | { kind: 'history'; action: 'list' | 'show' | 'rerun'; args: string[] }
  | { kind: 'snippet'; action: 'list' | 'add' | 'use' | 'edit' | 'rm'; args: string[] }
  | { kind: 'unknown'; raw: string; error: string };

/**
 * Tokenizes shell-like quoted arguments while preserving escaped characters.
 */
export function tokenizeTerminalArgs(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (escaped) {
      if (ch === 'n') current += '\n';
      else if (ch === 't') current += '\t';
      else current += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
}

/**
 * Parses YuzuCode hybrid terminal commands.
 * Supports `yuzu run 1 1`, `yuzu run --stdin "1\n2"`, multiline lines after first line, etc.
 */
export function parseTerminalCommand(rawInput: string): ParsedTerminalCommand {
  const normalized = rawInput.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { kind: 'unknown', raw: rawInput, error: 'Empty command. Type "yuzu help" for available commands.' };
  }

  const newlineIdx = normalized.indexOf('\n');
  const firstLine = newlineIdx === -1 ? normalized : normalized.slice(0, newlineIdx).trim();
  const extraLines = newlineIdx === -1 ? '' : normalized.slice(newlineIdx + 1);

  // Shorthand aliases without yuzu prefix
  const rawTokens = tokenizeTerminalArgs(firstLine);
  let cmdTokens = rawTokens;
  if (rawTokens[0] === 'clear') return { kind: 'clear' };
  if (rawTokens[0] === 'help') return { kind: 'help' };
  if (rawTokens[0] === 'yuzu') {
    cmdTokens = rawTokens.slice(1);
  } else {
    return {
      kind: 'unknown',
      raw: rawInput,
      error: `Command "${rawTokens[0]}" is not permitted. Only "yuzu" workspace commands are supported (no arbitrary OS shell commands). Type "yuzu help".`,
    };
  }

  if (cmdTokens.length === 0) return { kind: 'help' };

  const sub = cmdTokens[0].toLowerCase();
  const rest = cmdTokens.slice(1);

  if (sub === 'help') return { kind: 'help' };
  if (sub === 'clear') return { kind: 'clear' };
  if (sub === 'build') return { kind: 'build' };

  if (sub === 'run') {
    const afterRun = firstLine.replace(/^yuzu\s+run\b/i, '').trim();
    if (rest[0] === '--stdin' || rest[0] === '-i') {
      const inlineVal = rest.slice(1).join(' ');
      const fullStdin = extraLines ? (inlineVal ? `${inlineVal}\n${extraLines}` : extraLines) : inlineVal;
      return { kind: 'run', stdin: fullStdin, useWidgetStdin: false };
    }
    if (!afterRun && !extraLines) {
      return { kind: 'run', stdin: '', useWidgetStdin: true };
    }
    const combinedStdin = extraLines
      ? afterRun
        ? `${afterRun}\n${extraLines}`
        : extraLines
      : afterRun;
    return { kind: 'run', stdin: combinedStdin, useWidgetStdin: false };
  }

  if (sub === 'test') {
    const idx = rest[0] ? Number(rest[0]) : undefined;
    return { kind: 'test', index: Number.isInteger(idx) && idx! > 0 ? idx : undefined };
  }

  if (sub === 'file') {
    const action = (rest[0] || 'ls').toLowerCase();
    if (action === 'ls' || action === 'new' || action === 'rm' || action === 'mv' || action === 'cat') {
      return { kind: 'file', action, args: rest.slice(1) };
    }
    return { kind: 'unknown', raw: rawInput, error: `Unknown file subcommand "${action}". Try: ls, new, rm, mv, cat.` };
  }

  if (sub === 'project') {
    const action = (rest[0] || 'info').toLowerCase();
    if (action === 'info' || action === 'switch' || action === 'list') {
      return { kind: 'project', action, args: rest.slice(1) };
    }
    return { kind: 'unknown', raw: rawInput, error: `Unknown project subcommand "${action}". Try: info, list, switch.` };
  }

  if (sub === 'compiler') {
    const action = (rest[0] || 'show').toLowerCase();
    if (action === 'show' || action === 'std' || action === 'opts') {
      return { kind: 'compiler', action, args: rest.slice(1) };
    }
    return { kind: 'unknown', raw: rawInput, error: `Unknown compiler subcommand "${action}". Try: show, std, opts.` };
  }

  if (sub === 'testcase' || sub === 'tc') {
    const action = (rest[0] || 'list').toLowerCase();
    if (action === 'list' || action === 'add' || action === 'edit' || action === 'rm' || action === 'run') {
      return { kind: 'testcase', action, args: rest.slice(1) };
    }
    return { kind: 'unknown', raw: rawInput, error: `Unknown testcase subcommand "${action}". Try: list, add, edit, rm, run.` };
  }

  if (sub === 'history') {
    const action = (rest[0] || 'list').toLowerCase();
    if (action === 'list' || action === 'show' || action === 'rerun') {
      return { kind: 'history', action, args: rest.slice(1) };
    }
    return { kind: 'unknown', raw: rawInput, error: `Unknown history subcommand "${action}". Try: list, show, rerun.` };
  }

  if (sub === 'snippet') {
    const action = (rest[0] || 'list').toLowerCase();
    if (action === 'list' || action === 'add' || action === 'use' || action === 'edit' || action === 'rm') {
      return { kind: 'snippet', action, args: rest.slice(1) };
    }
    return { kind: 'unknown', raw: rawInput, error: `Unknown snippet subcommand "${action}". Try: list, add, use, edit, rm.` };
  }

  return {
    kind: 'unknown',
    raw: rawInput,
    error: `Unknown command "yuzu ${sub}". Type "yuzu help" to see supported commands.`,
  };
}

/**
 * Normalizes trailing spaces per line and trailing empty lines for competitive programming output comparison.
 */
export function normalizeJudgeOutput(output: string): string {
  return output
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/g, ''))
    .join('\n')
    .replace(/\n+$/g, '');
}

export function evaluateTestCaseVerdict(params: {
  statusId: number;
  actualOutput: string;
  expectedOutput: string;
  executionTimeMs: number;
  timeLimitMs: number;
}): JudgeVerdict {
  if (params.statusId === 6) return 'CE';
  if (params.statusId === 5 || params.executionTimeMs > params.timeLimitMs) return 'TLE';
  if (params.statusId >= 7 && params.statusId <= 12) return 'RE';
  if (params.statusId >= 13) return 'ERR';

  const normActual = normalizeJudgeOutput(params.actualOutput);
  const normExpected = normalizeJudgeOutput(params.expectedOutput);
  return normActual === normExpected ? 'AC' : 'WA';
}

export function summarizeOverallVerdict(results: TestCaseResult[]): JudgeVerdict {
  if (results.length === 0) return 'PENDING';
  const priority: JudgeVerdict[] = ['CE', 'ERR', 'RE', 'TLE', 'WA', 'PENDING'];
  for (const v of priority) {
    if (results.some((r) => r.verdict === v)) return v;
  }
  return 'AC';
}

export function computeOutputDiff(expected: string, actual: string): DiffLine[] {
  const expLines = expected.replace(/\r\n/g, '\n').split('\n');
  const actLines = actual.replace(/\r\n/g, '\n').split('\n');
  const maxLen = Math.max(expLines.length, actLines.length);
  const rows: DiffLine[] = [];
  for (let i = 0; i < maxLen; i++) {
    const e = expLines[i] ?? '';
    const a = actLines[i] ?? '';
    rows.push({
      lineNumber: i + 1,
      expected: e,
      actual: a,
      matched: e.replace(/\s+$/g, '') === a.replace(/\s+$/g, ''),
    });
  }
  return rows;
}

/**
 * Searches widget catalog strictly by widget name (excludes description per specification).
 */
export function searchWidgetsByName<T extends WidgetCatalogItemLike>(items: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) => item.name.toLowerCase().includes(q));
}

/**
 * Fuzzy subsequence match score for Command Palette (higher = better, -1 = no match).
 */
export function fuzzyMatchScore(text: string, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const target = text.toLowerCase();
  if (target === q) return 1000;
  if (target.startsWith(q)) return 500 + (100 - target.length);
  if (target.includes(q)) return 250 + (100 - target.indexOf(q));

  let qi = 0;
  let consecutive = 0;
  let score = 0;
  for (let ti = 0; ti < target.length && qi < q.length; ti++) {
    if (target[ti] === q[qi]) {
      qi++;
      consecutive++;
      score += 10 + consecutive * 5;
    } else {
      consecutive = 0;
    }
  }
  return qi === q.length ? score : -1;
}

/**
 * Finds the first free (col, row) slot in a 12-column grid for a new panel.
 */
export function findNextGridPosition(
  panels: GridPanel[],
  colSpan: number,
  rowSpan: number,
  totalCols = 12
): { col: number; row: number } {
  const w = Math.max(1, Math.min(totalCols, colSpan));
  const h = Math.max(1, rowSpan);

  const overlaps = (c: number, r: number): boolean => {
    for (const p of panels) {
      const horiz = c < p.col + p.colSpan && c + w > p.col;
      const vert = r < p.row + p.rowSpan && r + h > p.row;
      if (horiz && vert) return true;
    }
    return false;
  };

  const maxRow = panels.reduce((acc, p) => Math.max(acc, p.row + p.rowSpan), 0);
  for (let r = 0; r <= maxRow + 2; r++) {
    for (let c = 0; c <= totalCols - w; c++) {
      if (!overlaps(c, r)) {
        return { col: c, row: r };
      }
    }
  }
  return { col: 0, row: maxRow };
}

/**
 * Moves/resizes a panel and pushes colliding panels downward so panels never overlap.
 */
export function resolveGridCollisions(panels: GridPanel[], movedPanelId: string, totalCols = 12): GridPanel[] {
  const cloned = panels.map((p) => ({
    ...p,
    col: Math.max(0, Math.min(totalCols - p.colSpan, p.col)),
    row: Math.max(0, p.row),
    colSpan: Math.max(1, Math.min(totalCols, p.colSpan)),
    rowSpan: Math.max(1, p.rowSpan),
  }));

  const doesOverlap = (a: GridPanel, b: GridPanel) =>
    a.col < b.col + b.colSpan &&
    a.col + a.colSpan > b.col &&
    a.row < b.row + b.rowSpan &&
    a.row + a.rowSpan > b.row;

  // Sort moving panel first, then top-to-bottom, left-to-right
  const queue = [movedPanelId];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const current = cloned.find((p) => p.id === id);
    if (!current) continue;

    for (const other of cloned) {
      if (other.id === current.id) continue;
      if (doesOverlap(current, other)) {
        other.row = current.row + current.rowSpan;
        queue.push(other.id);
      }
    }
  }

  return cloned;
}

const BOTTOM_PREFERRING_WIDGETS = new Set([
  'terminal',
  'stdout-output',
  'stdin-input',
  'test-results',
  'output-diff',
  'debug-information',
  'execution-history',
  'runtime-memory',
]);

/**
 * Adds a panel into a 12-column tiling workspace with zero dead space by splitting
 * an existing panel cleanly (or filling the entire 12-col canvas when empty).
 */
export function addPanelTiled(
  panels: GridPanel[],
  options: {
    panelId: string;
    widgetId: string;
    widgetType: string;
    defaultColSpan: number;
    defaultRowSpan: number;
    totalCols?: number;
    preferredTargetPanelId?: string;
    widgetIds?: string[];
  }
): GridPanel[] {
  const totalCols = options.totalCols ?? 12;
  const cloned = panels.map((p) => ({ ...p }));
  const widgetIds = options.widgetIds && options.widgetIds.length > 0 ? options.widgetIds : [options.widgetId];

  if (cloned.length === 0) {
    return [
      {
        id: options.panelId,
        col: 0,
        row: 0,
        colSpan: totalCols,
        rowSpan: Math.max(6, options.defaultRowSpan),
        widgetIds,
        activeWidgetId: options.widgetId,
      },
    ];
  }

  const byAreaDesc = (a: GridPanel, b: GridPanel) => {
    const areaDiff = b.colSpan * b.rowSpan - a.colSpan * a.rowSpan;
    if (areaDiff !== 0) return areaDiff;
    return a.row - b.row || a.col - b.col;
  };

  const colScale = Math.max(1, Math.round(totalCols / 12));

  if (options.widgetType === 'file-explorer') {
    const minTargetCols = 5 * colScale;
    const leftCandidates = cloned
      .filter((p) => p.col === 0 && p.colSpan >= minTargetCols)
      .sort(byAreaDesc);
    const target = leftCandidates[0] ?? [...cloned].sort(byAreaDesc)[0];
    if (target && target.colSpan >= minTargetCols) {
      const leftW = Math.max(2 * colScale, Math.min(3 * colScale, Math.floor(target.colSpan / 2)));
      const newPanel: GridPanel = {
        id: options.panelId,
        col: target.col,
        row: target.row,
        colSpan: leftW,
        rowSpan: target.rowSpan,
        widgetIds,
        activeWidgetId: options.widgetId,
      };
      target.col += leftW;
      target.colSpan -= leftW;
      return [...cloned, newPanel];
    }
  }

  const preferred = options.preferredTargetPanelId
    ? cloned.find((p) => p.id === options.preferredTargetPanelId)
    : undefined;

  const preferBottom = BOTTOM_PREFERRING_WIDGETS.has(options.widgetType);

  const candidates = preferred
    ? [preferred, ...cloned.filter((p) => p.id !== preferred.id).sort(byAreaDesc)]
    : [...cloned].sort(byAreaDesc);

  const minSplitCol = Math.max(2, 2 * colScale);
  const minSplitRow = Math.max(2, 2 * colScale);

  for (const target of candidates) {
    const canSplitVert = target.rowSpan >= minSplitRow * 2;
    const canSplitHoriz = target.colSpan >= minSplitCol * 2;

    if (preferBottom && canSplitVert) {
      const topH = Math.max(minSplitRow, Math.min(target.rowSpan - minSplitRow, Math.ceil(target.rowSpan * 0.6)));
      const botH = target.rowSpan - topH;
      const newPanel: GridPanel = {
        id: options.panelId,
        col: target.col,
        row: target.row + topH,
        colSpan: target.colSpan,
        rowSpan: botH,
        widgetIds,
        activeWidgetId: options.widgetId,
      };
      target.rowSpan = topH;
      return [...cloned, newPanel];
    }

    if (canSplitHoriz && (target.colSpan >= 5 * colScale || !canSplitVert)) {
      const rightW = Math.max(
        minSplitCol,
        Math.min(target.colSpan - minSplitCol, Math.min(options.defaultColSpan, Math.floor(target.colSpan / 2)))
      );
      const leftW = target.colSpan - rightW;
      const newPanel: GridPanel = {
        id: options.panelId,
        col: target.col + leftW,
        row: target.row,
        colSpan: rightW,
        rowSpan: target.rowSpan,
        widgetIds,
        activeWidgetId: options.widgetId,
      };
      target.colSpan = leftW;
      return [...cloned, newPanel];
    }

    if (canSplitVert) {
      const topH = Math.max(minSplitRow, Math.floor(target.rowSpan / 2));
      const botH = target.rowSpan - topH;
      const newPanel: GridPanel = {
        id: options.panelId,
        col: target.col,
        row: target.row + topH,
        colSpan: target.colSpan,
        rowSpan: botH,
        widgetIds,
        activeWidgetId: options.widgetId,
      };
      target.rowSpan = topH;
      return [...cloned, newPanel];
    }
  }

  const maxRow = cloned.reduce((acc, p) => Math.max(acc, p.row + p.rowSpan), 0);
  return [
    ...cloned,
    {
      id: options.panelId,
      col: 0,
      row: maxRow,
      colSpan: totalCols,
      rowSpan: Math.max(2, options.defaultRowSpan),
      widgetIds,
      activeWidgetId: options.widgetId,
    },
  ];
}

/**
 * Expands adjacent sibling panel(s) into the rectangle vacated by a closed panel
 * whenever neighbors form an exact contiguous edge partition.
 */
export function reclaimSpaceOnClose(panels: GridPanel[], removedPanel: GridPanel): GridPanel[] {
  const cloned = panels.filter((p) => p.id !== removedPanel.id).map((p) => ({ ...p }));
  if (cloned.length === 0) return cloned;

  const remRight = removedPanel.col + removedPanel.colSpan;
  const remBottom = removedPanel.row + removedPanel.rowSpan;

  const findPartition = (
    candidates: GridPanel[],
    start: number,
    end: number,
    getStart: (p: GridPanel) => number,
    getEnd: (p: GridPanel) => number
  ): GridPanel[] | null => {
    if (candidates.length === 0) return null;
    const sorted = [...candidates].sort((a, b) => getStart(a) - getStart(b));
    let cursor = start;
    for (const p of sorted) {
      if (getStart(p) !== cursor) return null;
      cursor = getEnd(p);
    }
    return cursor === end ? sorted : null;
  };

  type ExpansionCandidate = {
    side: 'left' | 'right' | 'top' | 'bottom';
    targets: GridPanel[];
  };

  const options: ExpansionCandidate[] = [];

  const leftMatch = findPartition(
    cloned.filter(
      (p) => p.col + p.colSpan === removedPanel.col && p.row >= removedPanel.row && p.row + p.rowSpan <= remBottom
    ),
    removedPanel.row,
    remBottom,
    (p) => p.row,
    (p) => p.row + p.rowSpan
  );
  if (leftMatch) options.push({ side: 'left', targets: leftMatch });

  const rightMatch = findPartition(
    cloned.filter(
      (p) => p.col === remRight && p.row >= removedPanel.row && p.row + p.rowSpan <= remBottom
    ),
    removedPanel.row,
    remBottom,
    (p) => p.row,
    (p) => p.row + p.rowSpan
  );
  if (rightMatch) options.push({ side: 'right', targets: rightMatch });

  const topMatch = findPartition(
    cloned.filter(
      (p) => p.row + p.rowSpan === removedPanel.row && p.col >= removedPanel.col && p.col + p.colSpan <= remRight
    ),
    removedPanel.col,
    remRight,
    (p) => p.col,
    (p) => p.col + p.colSpan
  );
  if (topMatch) options.push({ side: 'top', targets: topMatch });

  const bottomMatch = findPartition(
    cloned.filter(
      (p) => p.row === remBottom && p.col >= removedPanel.col && p.col + p.colSpan <= remRight
    ),
    removedPanel.col,
    remRight,
    (p) => p.col,
    (p) => p.col + p.colSpan
  );
  if (bottomMatch) options.push({ side: 'bottom', targets: bottomMatch });

  if (options.length === 0) return cloned;

  // Prefer expanding the fewest panels (exact single-panel sibling before split groups)
  options.sort((a, b) => a.targets.length - b.targets.length);
  const chosen = options[0];

  for (const t of chosen.targets) {
    if (chosen.side === 'left') {
      t.colSpan += removedPanel.colSpan;
    } else if (chosen.side === 'right') {
      t.col = removedPanel.col;
      t.colSpan += removedPanel.colSpan;
    } else if (chosen.side === 'top') {
      t.rowSpan += removedPanel.rowSpan;
    } else {
      t.row = removedPanel.row;
      t.rowSpan += removedPanel.rowSpan;
    }
  }

  return cloned;
}

/**
 * Re-packs existing panels cleanly with zero dead space across the 12-column grid.
 */
export function packPanelsTightly(
  panels: GridPanel[],
  getPanelMeta: (activeWidgetId: string) => { widgetType: string; defaultColSpan: number; defaultRowSpan: number },
  totalCols = 12
): GridPanel[] {
  const ordered = [...panels].sort((a, b) => a.row - b.row || a.col - b.col);
  let acc: GridPanel[] = [];
  for (const p of ordered) {
    const meta = getPanelMeta(p.activeWidgetId);
    acc = addPanelTiled(acc, {
      panelId: p.id,
      widgetId: p.activeWidgetId,
      widgetType: meta.widgetType,
      defaultColSpan: meta.defaultColSpan,
      defaultRowSpan: meta.defaultRowSpan,
      totalCols,
      widgetIds: p.widgetIds,
    });
  }
  return acc;
}

export type DockZone = 'left' | 'right' | 'top' | 'bottom' | 'center-tab';

/**
 * Docks one or more new/external widget IDs into a specific target panel and zone
 * (left/right/top/bottom split or center-tab merge) without leaving empty grid gaps.
 */
export function dockNewWidgetIntoTarget(params: {
  panels: GridPanel[];
  newPanelId: string;
  widgetIds: string[];
  activeWidgetId?: string;
  targetPanelId: string;
  zone: DockZone;
  totalCols?: number;
}): GridPanel[] {
  const totalCols = params.totalCols ?? 12;
  const widgetIds = params.widgetIds.filter(Boolean);
  if (widgetIds.length === 0) return params.panels;
  const activeId =
    params.activeWidgetId && widgetIds.includes(params.activeWidgetId)
      ? params.activeWidgetId
      : widgetIds[0];

  const cloned = params.panels.map((p) => ({ ...p, widgetIds: [...p.widgetIds] }));
  const target = cloned.find((p) => p.id === params.targetPanelId);
  if (!target) {
    const maxRow = cloned.reduce((acc, p) => Math.max(acc, p.row + p.rowSpan), 0);
    return [
      ...cloned,
      {
        id: params.newPanelId,
        col: 0,
        row: maxRow,
        colSpan: totalCols,
        rowSpan: 4,
        widgetIds,
        activeWidgetId: activeId,
      },
    ];
  }

  if (params.zone === 'center-tab') {
    for (const wid of widgetIds) {
      if (!target.widgetIds.includes(wid)) {
        target.widgetIds.push(wid);
      }
    }
    target.activeWidgetId = activeId;
    return cloned;
  }

  let createdPanel: GridPanel;
  if ((params.zone === 'left' || params.zone === 'right') && target.colSpan >= 2) {
    const splitW =
      target.colSpan >= 4
        ? Math.max(2, Math.floor(target.colSpan / 2))
        : Math.max(1, Math.floor(target.colSpan / 2));
    const restW = target.colSpan - splitW;

    if (params.zone === 'left') {
      createdPanel = {
        id: params.newPanelId,
        col: target.col,
        row: target.row,
        colSpan: splitW,
        rowSpan: target.rowSpan,
        widgetIds,
        activeWidgetId: activeId,
      };
      target.col += splitW;
      target.colSpan = restW;
    } else {
      createdPanel = {
        id: params.newPanelId,
        col: target.col + restW,
        row: target.row,
        colSpan: splitW,
        rowSpan: target.rowSpan,
        widgetIds,
        activeWidgetId: activeId,
      };
      target.colSpan = restW;
    }
  } else if ((params.zone === 'top' || params.zone === 'bottom') && target.rowSpan >= 2) {
    const splitH =
      target.rowSpan >= 4
        ? Math.max(2, Math.floor(target.rowSpan / 2))
        : Math.max(1, Math.floor(target.rowSpan / 2));
    const restH = target.rowSpan - splitH;

    if (params.zone === 'top') {
      createdPanel = {
        id: params.newPanelId,
        col: target.col,
        row: target.row,
        colSpan: target.colSpan,
        rowSpan: splitH,
        widgetIds,
        activeWidgetId: activeId,
      };
      target.row += splitH;
      target.rowSpan = restH;
    } else {
      createdPanel = {
        id: params.newPanelId,
        col: target.col,
        row: target.row + restH,
        colSpan: target.colSpan,
        rowSpan: splitH,
        widgetIds,
        activeWidgetId: activeId,
      };
      target.rowSpan = restH;
    }
  } else {
    const maxRow = cloned.reduce((acc, p) => Math.max(acc, p.row + p.rowSpan), 0);
    createdPanel = {
      id: params.newPanelId,
      col: target.col,
      row: maxRow,
      colSpan: target.colSpan,
      rowSpan: Math.max(2, target.rowSpan),
      widgetIds,
      activeWidgetId: activeId,
    };
  }

  return [...cloned, createdPanel];
}

/**
 * Moves a single tab or all widgets of a source panel into a target panel's 5-zone dock.
 * Reclaims vacated space cleanly whenever the source panel becomes empty.
 */
export function dockWidgetsIntoTarget(params: {
  panels: GridPanel[];
  sourcePanelId: string;
  widgetIds: string[];
  activeWidgetId?: string;
  targetPanelId: string;
  zone: DockZone;
  newPanelId: string;
  totalCols?: number;
}): GridPanel[] {
  const srcPanel = params.panels.find((p) => p.id === params.sourcePanelId);
  const targetPanel = params.panels.find((p) => p.id === params.targetPanelId);
  if (!srcPanel || !targetPanel) return params.panels;

  const movingIds = params.widgetIds.filter((id) => srcPanel.widgetIds.includes(id));
  if (movingIds.length === 0) return params.panels;

  const remainingFromSrc = srcPanel.widgetIds.filter((id) => !movingIds.includes(id));

  if (params.sourcePanelId === params.targetPanelId) {
    if (params.zone === 'center-tab' || remainingFromSrc.length === 0) {
      return params.panels;
    }
    const stripped = params.panels.map((p) =>
      p.id === srcPanel.id
        ? {
            ...p,
            widgetIds: remainingFromSrc,
            activeWidgetId: remainingFromSrc.includes(p.activeWidgetId)
              ? p.activeWidgetId
              : remainingFromSrc[0],
          }
        : { ...p, widgetIds: [...p.widgetIds] }
    );
    return dockNewWidgetIntoTarget({
      panels: stripped,
      newPanelId: params.newPanelId,
      widgetIds: movingIds,
      activeWidgetId: params.activeWidgetId,
      targetPanelId: params.targetPanelId,
      zone: params.zone,
      totalCols: params.totalCols,
    });
  }

  let basePanels: GridPanel[];
  if (remainingFromSrc.length > 0) {
    basePanels = params.panels.map((p) =>
      p.id === srcPanel.id
        ? {
            ...p,
            widgetIds: remainingFromSrc,
            activeWidgetId: remainingFromSrc.includes(p.activeWidgetId)
              ? p.activeWidgetId
              : remainingFromSrc[0],
          }
        : { ...p, widgetIds: [...p.widgetIds] }
    );
  } else {
    basePanels = reclaimSpaceOnClose(params.panels, srcPanel);
  }

  return dockNewWidgetIntoTarget({
    panels: basePanels,
    newPanelId: params.newPanelId,
    widgetIds: movingIds,
    activeWidgetId: params.activeWidgetId,
    targetPanelId: params.targetPanelId,
    zone: params.zone,
    totalCols: params.totalCols,
  });
}

/**
 * Resizes a panel by shifting one of its edges ('left' | 'right' | 'top' | 'bottom')
 * along its contiguous shared seam with neighboring panels so the workspace stays gapless.
 */
export function resizePanelEdge(
  panels: GridPanel[],
  params: {
    panelId: string;
    edge: 'left' | 'right' | 'top' | 'bottom';
    delta: number;
    minColSpan?: number;
    minRowSpan?: number;
    maxRowSpan?: number;
    totalCols?: number;
    isPanelLocked?: (panel: GridPanel) => boolean;
  }
): GridPanel[] {
  const delta = Math.round(params.delta);
  if (delta === 0) return panels;

  const minC = params.minColSpan ?? 2;
  const minR = params.minRowSpan ?? 2;
  const maxR = params.maxRowSpan ?? 16;
  const totalCols = params.totalCols ?? 12;

  const anchor = panels.find((p) => p.id === params.panelId);
  if (!anchor) return panels;
  if (params.isPanelLocked?.(anchor)) return panels;

  const intervalsOverlap = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && a1 > b0;
  const formsContiguousSpan = (
    items: GridPanel[],
    start: number,
    end: number,
    getStart: (p: GridPanel) => number,
    getEnd: (p: GridPanel) => number
  ): boolean => {
    if (items.length === 0) return false;
    const sorted = [...items].sort((a, b) => getStart(a) - getStart(b));
    let cursor = start;
    for (const item of sorted) {
      if (getStart(item) !== cursor) return false;
      cursor = getEnd(item);
    }
    return cursor === end;
  };

  const cloned = panels.map((p) => ({ ...p, widgetIds: [...p.widgetIds] }));

  if (params.edge === 'left' || params.edge === 'right') {
    const seam = params.edge === 'left' ? anchor.col : anchor.col + anchor.colSpan;
    if (seam <= 0 || seam >= totalCols) return panels;

    const beforeIds = new Set<string>();
    const afterIds = new Set<string>();
    if (params.edge === 'right') beforeIds.add(anchor.id);
    else afterIds.add(anchor.id);

    let rangeStart = anchor.row;
    let rangeEnd = anchor.row + anchor.rowSpan;
    let prevCount = -1;

    while (beforeIds.size + afterIds.size !== prevCount) {
      prevCount = beforeIds.size + afterIds.size;
      for (const p of cloned) {
        const pStart = p.row;
        const pEnd = p.row + p.rowSpan;
        if (p.col + p.colSpan === seam && intervalsOverlap(pStart, pEnd, rangeStart, rangeEnd)) {
          beforeIds.add(p.id);
          rangeStart = Math.min(rangeStart, pStart);
          rangeEnd = Math.max(rangeEnd, pEnd);
        } else if (p.col === seam && intervalsOverlap(pStart, pEnd, rangeStart, rangeEnd)) {
          afterIds.add(p.id);
          rangeStart = Math.min(rangeStart, pStart);
          rangeEnd = Math.max(rangeEnd, pEnd);
        }
      }
    }

    const beforePanels = cloned.filter((p) => beforeIds.has(p.id));
    const afterPanels = cloned.filter((p) => afterIds.has(p.id));

    if (
      !formsContiguousSpan(beforePanels, rangeStart, rangeEnd, (p) => p.row, (p) => p.row + p.rowSpan) ||
      !formsContiguousSpan(afterPanels, rangeStart, rangeEnd, (p) => p.row, (p) => p.row + p.rowSpan)
    ) {
      return panels;
    }

    if ([...beforePanels, ...afterPanels].some((p) => params.isPanelLocked?.(p))) {
      return panels;
    }

    let minDelta = -Infinity;
    let maxDelta = Infinity;
    for (const p of beforePanels) {
      minDelta = Math.max(minDelta, minC - p.colSpan);
    }
    for (const p of afterPanels) {
      maxDelta = Math.min(maxDelta, p.colSpan - minC);
    }

    const clamped = Math.max(minDelta, Math.min(maxDelta, delta));
    if (clamped === 0) return panels;

    for (const p of beforePanels) {
      p.colSpan += clamped;
    }
    for (const p of afterPanels) {
      p.col += clamped;
      p.colSpan -= clamped;
    }
    return cloned;
  }

  // Vertical edge ('top' | 'bottom')
  const seam = params.edge === 'top' ? anchor.row : anchor.row + anchor.rowSpan;
  if (seam <= 0) return panels;

  const hasNeighborAtSeam = cloned.some(
    (p) =>
      p.id !== anchor.id &&
      (params.edge === 'top' ? p.row + p.rowSpan === seam : p.row === seam) &&
      intervalsOverlap(p.col, p.col + p.colSpan, anchor.col, anchor.col + anchor.colSpan)
  );

  if (params.edge === 'bottom' && !hasNeighborAtSeam) {
    const hasAnyBelow = cloned.some(
      (p) =>
        p.id !== anchor.id &&
        p.row >= seam &&
        intervalsOverlap(p.col, p.col + p.colSpan, anchor.col, anchor.col + anchor.colSpan)
    );
    if (!hasAnyBelow) {
      const targetAnchor = cloned.find((p) => p.id === anchor.id)!;
      const nextRowSpan = Math.max(minR, Math.min(maxR, targetAnchor.rowSpan + delta));
      if (nextRowSpan === targetAnchor.rowSpan) return panels;
      targetAnchor.rowSpan = nextRowSpan;
      return cloned;
    }
  }

  const beforeIds = new Set<string>();
  const afterIds = new Set<string>();
  if (params.edge === 'bottom') beforeIds.add(anchor.id);
  else afterIds.add(anchor.id);

  let rangeStart = anchor.col;
  let rangeEnd = anchor.col + anchor.colSpan;
  let prevCount = -1;

  while (beforeIds.size + afterIds.size !== prevCount) {
    prevCount = beforeIds.size + afterIds.size;
    for (const p of cloned) {
      const pStart = p.col;
      const pEnd = p.col + p.colSpan;
      if (p.row + p.rowSpan === seam && intervalsOverlap(pStart, pEnd, rangeStart, rangeEnd)) {
        beforeIds.add(p.id);
        rangeStart = Math.min(rangeStart, pStart);
        rangeEnd = Math.max(rangeEnd, pEnd);
      } else if (p.row === seam && intervalsOverlap(pStart, pEnd, rangeStart, rangeEnd)) {
        afterIds.add(p.id);
        rangeStart = Math.min(rangeStart, pStart);
        rangeEnd = Math.max(rangeEnd, pEnd);
      }
    }
  }

  const beforePanels = cloned.filter((p) => beforeIds.has(p.id));
  const afterPanels = cloned.filter((p) => afterIds.has(p.id));

  if (
    !formsContiguousSpan(beforePanels, rangeStart, rangeEnd, (p) => p.col, (p) => p.col + p.colSpan) ||
    !formsContiguousSpan(afterPanels, rangeStart, rangeEnd, (p) => p.col, (p) => p.col + p.colSpan)
  ) {
    return panels;
  }

  if ([...beforePanels, ...afterPanels].some((p) => params.isPanelLocked?.(p))) {
    return panels;
  }

  let minDelta = -Infinity;
  let maxDelta = Infinity;
  for (const p of beforePanels) {
    minDelta = Math.max(minDelta, minR - p.rowSpan);
  }
  for (const p of afterPanels) {
    maxDelta = Math.min(maxDelta, p.rowSpan - minR);
  }

  const clamped = Math.max(minDelta, Math.min(maxDelta, delta));
  if (clamped === 0) return panels;

  for (const p of beforePanels) {
    p.rowSpan += clamped;
  }
  for (const p of afterPanels) {
    p.row += clamped;
    p.rowSpan -= clamped;
  }
  return cloned;
}

/**
 * Safe recursive-descent math expression evaluator (supports +, -, *, /, %, ^ power, bitwise & |, parentheses).
 */
export function evaluateMathExpression(expr: string): { ok: true; value: number } | { ok: false; error: string } {
  const cleaned = expr.trim();
  if (!cleaned) return { ok: false, error: 'Enter an expression' };

  const tokens: string[] = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = ch;
      i++;
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        num += cleaned[i++];
      }
      if (
        i < cleaned.length &&
        (cleaned[i] === 'e' || cleaned[i] === 'E') &&
        /[0-9]/.test(num)
      ) {
        num += cleaned[i++];
        if (
          i + 1 < cleaned.length &&
          (cleaned[i] === '+' || cleaned[i] === '-') &&
          /[0-9]/.test(cleaned[i + 1])
        ) {
          num += cleaned[i++];
        }
        while (i < cleaned.length && /[0-9]/.test(cleaned[i])) {
          num += cleaned[i++];
        }
      }
      tokens.push(num);
      continue;
    }
    if ('+-*/%^&|()'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    return { ok: false, error: `Unexpected character "${ch}"` };
  }

  let pos = 0;

  const parseBitwiseOr = (): number => {
    let val = parseBitwiseAnd();
    while (pos < tokens.length && tokens[pos] === '|') {
      pos++;
      const rhs = parseBitwiseAnd();
      val = Math.trunc(val) | Math.trunc(rhs);
    }
    return val;
  };

  const parseBitwiseAnd = (): number => {
    let val = parseExpr();
    while (pos < tokens.length && tokens[pos] === '&') {
      pos++;
      const rhs = parseExpr();
      val = Math.trunc(val) & Math.trunc(rhs);
    }
    return val;
  };

  const parseExpr = (): number => {
    let val = parseTerm();
    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/' || tokens[pos] === '%')) {
      const op = tokens[pos++];
      const rhs = parsePower();
      if ((op === '/' || op === '%') && rhs === 0) {
        throw new Error('Division by zero');
      }
      if (op === '*') val *= rhs;
      else if (op === '/') val /= rhs;
      else val %= rhs;
    }
    return val;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (pos < tokens.length && tokens[pos] === '^') {
      pos++;
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (tokens[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    if (tokens[pos] === '+') {
      pos++;
      return parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = tokens[pos];
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok === '(') {
      pos++;
      const val = parseBitwiseOr();
      if (tokens[pos] !== ')') throw new Error('Missing closing parenthesis');
      pos++;
      return val;
    }
    const n = Number(tok);
    if (!Number.isFinite(n)) throw new Error(`Invalid number "${tok}"`);
    pos++;
    return n;
  };

  try {
    const value = parseBitwiseOr();
    if (pos < tokens.length) {
      return { ok: false, error: `Unexpected token "${tokens[pos]}"` };
    }
    if (!Number.isFinite(value)) {
      return { ok: false, error: 'Result is not finite' };
    }
    return { ok: true, value };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid expression' };
  }
}

export type RandomInputKind = 'integers' | 'array' | 'permutation' | 'string' | 'tree';

export function generateRandomTestInput(params: {
  kind: RandomInputKind;
  count: number;
  minVal: number;
  maxVal: number;
  includeLength?: boolean;
}): string {
  const n = Math.max(1, Math.min(200, Math.round(params.count)));
  const lo = Math.min(params.minVal, params.maxVal);
  const hi = Math.max(params.minVal, params.maxVal);
  const randInt = (a: number, b: number) => Math.floor(Math.random() * (b - a + 1)) + a;

  if (params.kind === 'integers') {
    const vals = Array.from({ length: n }, () => randInt(lo, hi));
    return vals.join(' ');
  }
  if (params.kind === 'array') {
    const vals = Array.from({ length: n }, () => randInt(lo, hi));
    return params.includeLength !== false ? `${n}\n${vals.join(' ')}` : vals.join(' ');
  }
  if (params.kind === 'permutation') {
    const arr = Array.from({ length: n }, (_, idx) => idx + 1);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randInt(0, i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return params.includeLength !== false ? `${n}\n${arr.join(' ')}` : arr.join(' ');
  }
  if (params.kind === 'string') {
    const alphabet = 'abcdefghijklmnopqrstuvwxyz';
    const str = Array.from({ length: n }, () => alphabet[randInt(0, alphabet.length - 1)]).join('');
    return params.includeLength !== false ? `${n}\n${str}` : str;
  }
  // tree (1-indexed n nodes, n-1 edges)
  const edges: string[] = [];
  for (let i = 2; i <= n; i++) {
    const p = randInt(1, i - 1);
    edges.push(`${p} ${i}`);
  }
  return `${n}\n${edges.join('\n')}`;
}
