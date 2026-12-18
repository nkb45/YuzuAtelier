import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterDiagnosticsForFile,
  findMatchingProjectFile,
  parseCppDiagnostics,
} from './cppDiagnostics';

test('parseCppDiagnostics extracts error, warning, and note with file, line, and column', () => {
  const stderr = [
    `main.cpp: In function 'int main()':`,
    `main.cpp:12:9: error: 'ans' was not declared in this scope`,
    `main.cpp:8:5: warning: unused variable 'x' [-Wunused-variable]`,
    `main.cpp:8:5: note: declared here`,
  ].join('\n');

  const files = [{ id: 'f1', name: 'main.cpp', content: 'int main() {\n  return 0;\n}' }];
  const diags = parseCppDiagnostics(stderr, { files, entryFileName: 'main.cpp' });

  assert.equal(diags.length, 3);
  assert.deepEqual(
    diags.map((d) => ({
      fileName: d.fileName,
      fileId: d.fileId,
      line: d.line,
      col: d.col,
      severity: d.severity,
      message: d.message,
    })),
    [
      {
        fileName: 'main.cpp',
        fileId: 'f1',
        line: 12,
        col: 9,
        severity: 'error',
        message: "'ans' was not declared in this scope",
      },
      {
        fileName: 'main.cpp',
        fileId: 'f1',
        line: 8,
        col: 5,
        severity: 'warning',
        message: "unused variable 'x' [-Wunused-variable]",
      },
      {
        fileName: 'main.cpp',
        fileId: 'f1',
        line: 8,
        col: 5,
        severity: 'note',
        message: 'declared here',
      },
    ]
  );
});

test('parseCppDiagnostics remaps bundled lines across -D macros and included headers', () => {
  const files = [
    {
      id: 'f-main',
      name: 'main.cpp',
      content: [
        '#include "include/math.h"',
        'int main() {',
        '  return broken_call();',
        '}',
      ].join('\n'),
    },
    {
      id: 'f-math',
      name: 'include/math.h',
      content: [
        '#pragma once',
        'inline int helper() {',
        '  return unknown_sym;',
        '}',
      ].join('\n'),
    },
  ];
  // Bundled lines with -DLOCAL:
  // 1: #define LOCAL 1
  // 2: // --- begin include/math.h ---
  // 3: inline int helper() {        (math.h line 2)
  // 4:   return unknown_sym;        (math.h line 3)
  // 5: }                            (math.h line 4)
  // 6: // --- end include/math.h ---
  // 7: int main() {                 (main.cpp line 2)
  // 8:   return broken_call();      (main.cpp line 3)
  const stderr = [
    `/box/prog.cpp:4:10: error: 'unknown_sym' was not declared in this scope`,
    `prog.cpp:8:10: error: 'broken_call' was not declared in this scope`,
  ].join('\n');

  const diags = parseCppDiagnostics(stderr, {
    files,
    entryFileName: 'main.cpp',
    compilerOptions: '-O2 -DLOCAL',
  });

  assert.equal(diags.length, 2);
  assert.equal(diags[0].fileName, 'include/math.h');
  assert.equal(diags[0].fileId, 'f-math');
  assert.equal(diags[0].line, 3);
  assert.equal(diags[0].col, 10);

  assert.equal(diags[1].fileName, 'main.cpp');
  assert.equal(diags[1].fileId, 'f-main');
  assert.equal(diags[1].line, 3);

  const mathDiags = filterDiagnosticsForFile(diags, files[1]);
  assert.equal(mathDiags.length, 1);
  assert.equal(mathDiags[0].line, 3);
});

test('findMatchingProjectFile resolves paths, basenames, and synthetic compiler names', () => {
  const files = [
    { id: '1', name: 'main.cpp' },
    { id: '2', name: 'src/solver.cpp' },
  ];
  assert.equal(findMatchingProjectFile('/tmp/box/src/solver.cpp', files)?.id, '2');
  assert.equal(findMatchingProjectFile('prog.cpp', files)?.id, '1');
});
