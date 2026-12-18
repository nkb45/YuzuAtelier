import { bundleCppSourceWithLineMap, BundledLineOrigin } from './cppUtils';

export type CppDiagnosticSeverity = 'error' | 'warning' | 'note';

export interface ParsedCppDiagnostic {
  id: string;
  fileName: string;
  rawFileName: string;
  fileId?: string;
  line: number;
  col: number;
  severity: CppDiagnosticSeverity;
  message: string;
}

export interface DiagnosticProjectFileLike {
  id: string;
  name: string;
  content: string;
}

export interface ParseCppDiagnosticsOptions {
  fallbackFileName?: string;
  files?: ReadonlyArray<DiagnosticProjectFileLike>;
  entryFileName?: string;
  compilerOptions?: string;
}

function normalizePath(name: string): string {
  return name.replace(/\\/g, '/').replace(/^\/+/, '').trim();
}

export function findMatchingProjectFile<T extends { id: string; name: string }>(
  rawFileName: string,
  files: ReadonlyArray<T>,
  fallbackFileName?: string
): T | undefined {
  if (files.length === 0) return undefined;
  const normRaw = normalizePath(rawFileName);
  const rawBase = normRaw.split('/').pop() || normRaw;

  const exactMatch = files.find((f) => normalizePath(f.name) === normRaw);
  if (exactMatch) return exactMatch;

  const baseMatches = files.filter((f) => {
    const fBase = normalizePath(f.name).split('/').pop() || '';
    return fBase.toLowerCase() === rawBase.toLowerCase();
  });
  if (baseMatches.length === 1) return baseMatches[0];

  if (fallbackFileName) {
    const normFallback = normalizePath(fallbackFileName);
    const fbExact = files.find((f) => normalizePath(f.name) === normFallback);
    if (fbExact) return fbExact;
  }

  // OnlineCompiler.io compiles bundled code under synthetic filenames like prog.cpp / source.cpp / main.cpp
  const syntheticNames = new Set(['prog.cpp', 'source.cpp', 'code.cpp', 'a.cpp', 'main.cpp', '<stdin>']);
  if (syntheticNames.has(rawBase.toLowerCase())) {
    const mainCandidate = files.find((f) => normalizePath(f.name) === 'main.cpp');
    return mainCandidate || files[0];
  }

  return undefined;
}

export function parseCppDiagnostics(
  rawCompilerOutput: string,
  options: ParseCppDiagnosticsOptions = {}
): ParsedCppDiagnostic[] {
  if (!rawCompilerOutput || !rawCompilerOutput.trim()) return [];

  const files = options.files || [];
  const fallbackFileName = options.fallbackFileName || options.entryFileName || files[0]?.name || 'main.cpp';
  const entryTarget =
    files.find((f) => normalizePath(f.name) === normalizePath(options.entryFileName || fallbackFileName)) ||
    files[0];

  let bundledLineMap: Array<BundledLineOrigin | null> | null = null;
  if (entryTarget && files.length > 0) {
    try {
      bundledLineMap = bundleCppSourceWithLineMap(entryTarget, files, options.compilerOptions).lineMap;
    } catch {
      bundledLineMap = null;
    }
  }

  const lines = rawCompilerOutput.replace(/\r\n/g, '\n').split('\n');
  const results: ParsedCppDiagnostic[] = [];
  const seen = new Set<string>();

  // Matches GCC/Clang: file.cpp:12:5: error: message  OR  C:\dir\file.cpp:12:5: warning: message
  const gccPattern = /^(.+?):(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note):\s*(.+)$/i;

  for (let i = 0; i < lines.length; i++) {
    const lineStr = lines[i].trim();
    if (!lineStr) continue;
    const match = gccPattern.exec(lineStr);
    if (!match) continue;

    const rawFilePath = match[1].trim();
    const rawLine = Math.max(1, Number(match[2]) || 1);
    const col = Math.max(1, Number(match[3]) || 1);
    const sevRaw = match[4].toLowerCase();
    const message = match[5].trim();
    const severity: CppDiagnosticSeverity = sevRaw.includes('error')
      ? 'error'
      : sevRaw.includes('warn')
      ? 'warning'
      : 'note';

    let resolvedLine = rawLine;
    let resolvedFile = findMatchingProjectFile(rawFilePath, files, fallbackFileName);

    // If diagnostic points into the bundled single-unit source, remap through lineMap
    const normRawBase = (normalizePath(rawFilePath).split('/').pop() || '').toLowerCase();
    const entryBase = entryTarget
      ? (normalizePath(entryTarget.name).split('/').pop() || '').toLowerCase()
      : '';
    const isBundledUnit =
      bundledLineMap !== null &&
      (normRawBase === entryBase ||
        normRawBase === 'prog.cpp' ||
        normRawBase === 'source.cpp' ||
        normRawBase === 'code.cpp' ||
        normRawBase === 'main.cpp' ||
        normRawBase === 'a.cpp');

    if (isBundledUnit && bundledLineMap) {
      const mapped = bundledLineMap[rawLine - 1];
      if (mapped) {
        resolvedLine = Math.max(1, mapped.line);
        const mappedProjectFile = findMatchingProjectFile(mapped.fileName, files, fallbackFileName);
        if (mappedProjectFile) {
          resolvedFile = mappedProjectFile;
        }
      }
    }

    const fileName =
      resolvedFile?.name ||
      normalizePath(rawFilePath).split('/').pop() ||
      fallbackFileName;

    const dedupeKey = `${fileName}::${resolvedLine}::${col}::${severity}::${message}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    results.push({
      id: `diag-${i}-${resolvedLine}-${col}`,
      fileName,
      rawFileName: rawFilePath,
      fileId: resolvedFile?.id,
      line: resolvedLine,
      col,
      severity,
      message,
    });
  }

  return results;
}

export function filterDiagnosticsForFile(
  diagnostics: ReadonlyArray<ParsedCppDiagnostic>,
  file: { id?: string; name: string } | null | undefined
): ParsedCppDiagnostic[] {
  if (!file || diagnostics.length === 0) return [];
  const normTarget = normalizePath(file.name);
  const targetBase = normTarget.split('/').pop() || normTarget;
  return diagnostics.filter((d) => {
    if (file.id && d.fileId) {
      return d.fileId === file.id;
    }
    const normDiag = normalizePath(d.fileName);
    if (normDiag === normTarget) return true;
    const diagBase = normDiag.split('/').pop() || normDiag;
    return diagBase === targetBase;
  });
}
