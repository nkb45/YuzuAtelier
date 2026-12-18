import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPanelTiled,
  bundleCppSourceForExecution,
  computeOutputDiff,
  dockNewWidgetIntoTarget,
  dockWidgetsIntoTarget,
  evaluateMathExpression,
  evaluateTestCaseVerdict,
  findNextGridPosition,
  formatCppCode,
  fuzzyMatchScore,
  packPanelsTightly,
  parseTerminalCommand,
  reclaimSpaceOnClose,
  resizePanelEdge,
  resolveGridCollisions,
  searchWidgetsByName,
  summarizeOverallVerdict,
} from './cppUtils';

test('formatCppCode formats braces and preprocessor directives cleanly', () => {
  const messy = `#include <iostream>
int main(){
if(true){
std::cout << "hi" << std::endl;
}
return 0;
}`;
  const formatted = formatCppCode(messy, 4);
  assert.equal(
    formatted,
    `#include <iostream>
int main(){
    if(true){
        std::cout << "hi" << std::endl;
    }
    return 0;
}
`
  );
});

test('parseTerminalCommand distinguishes yuzu run stdin and rejects arbitrary OS commands', () => {
  const runInline = parseTerminalCommand('yuzu run 1 1');
  assert.deepEqual(runInline, { kind: 'run', stdin: '1 1', useWidgetStdin: false });

  const runMultiline = parseTerminalCommand('yuzu run 2\n10 20');
  assert.deepEqual(runMultiline, { kind: 'run', stdin: '2\n10 20', useWidgetStdin: false });

  const runDefault = parseTerminalCommand('yuzu run');
  assert.deepEqual(runDefault, { kind: 'run', stdin: '', useWidgetStdin: true });

  const osCmd = parseTerminalCommand('rm -rf /');
  assert.equal(osCmd.kind, 'unknown');
});

test('evaluateTestCaseVerdict and summarizeOverallVerdict classify AC/WA/TLE/RE/CE correctly', () => {
  assert.equal(
    evaluateTestCaseVerdict({
      statusId: 3,
      actualOutput: '42 \n\n',
      expectedOutput: '42\n',
      executionTimeMs: 12,
      timeLimitMs: 2000,
    }),
    'AC'
  );
  assert.equal(
    evaluateTestCaseVerdict({
      statusId: 3,
      actualOutput: '41',
      expectedOutput: '42',
      executionTimeMs: 12,
      timeLimitMs: 2000,
    }),
    'WA'
  );
  assert.equal(
    evaluateTestCaseVerdict({
      statusId: 3,
      actualOutput: '42',
      expectedOutput: '42',
      executionTimeMs: 2500,
      timeLimitMs: 2000,
    }),
    'TLE'
  );
  assert.equal(
    summarizeOverallVerdict([
      {
        testCaseId: '1',
        testCaseName: 'Case 1',
        verdict: 'AC',
        actualOutput: '1',
        expectedOutput: '1',
        stderr: '',
        compileOutput: '',
        executionTimeMs: 10,
        memoryUsageKb: 1024,
        exitCode: 0,
      },
      {
        testCaseId: '2',
        testCaseName: 'Case 2',
        verdict: 'WA',
        actualOutput: '2',
        expectedOutput: '3',
        stderr: '',
        compileOutput: '',
        executionTimeMs: 12,
        memoryUsageKb: 1024,
        exitCode: 0,
      },
    ]),
    'WA'
  );
});

test('computeOutputDiff detects line mismatches', () => {
  const diff = computeOutputDiff('10\n20', '10\n21');
  assert.equal(diff.length, 2);
  assert.equal(diff[0].matched, true);
  assert.equal(diff[1].matched, false);
});

test('searchWidgetsByName matches widget name only and excludes description', () => {
  const catalog = [
    { name: 'Clock', description: 'Stopwatch and countdown for Code Editor sessions' },
    { name: 'Code Editor', description: 'Write C++ source files' },
  ];
  const results = searchWidgetsByName(catalog, 'Code');
  assert.equal(results.length, 1);
  assert.equal(results[0].name, 'Code Editor');
});

test('findNextGridPosition and resolveGridCollisions avoid overlaps', () => {
  const existing = [
    { id: 'p1', col: 0, row: 0, colSpan: 6, rowSpan: 4, widgetIds: ['w1'], activeWidgetId: 'w1' },
  ];
  const nextPos = findNextGridPosition(existing, 6, 4);
  assert.deepEqual(nextPos, { col: 6, row: 0 });

  const overlapping = [
    { id: 'p1', col: 0, row: 0, colSpan: 6, rowSpan: 4, widgetIds: ['w1'], activeWidgetId: 'w1' },
    { id: 'p2', col: 2, row: 1, colSpan: 4, rowSpan: 3, widgetIds: ['w2'], activeWidgetId: 'w2' },
  ];
  const resolved = resolveGridCollisions(overlapping, 'p1');
  const p2 = resolved.find((p) => p.id === 'p2')!;
  assert.equal(p2.row, 4);
});

test('evaluateMathExpression evaluates arithmetic, scientific notation, bitwise &|, and precedence safely', () => {
  assert.deepEqual(evaluateMathExpression('2 + 3 * 4^2'), { ok: true, value: 50 });
  assert.deepEqual(evaluateMathExpression('1e-5 * 100000'), { ok: true, value: 1 });
  assert.deepEqual(evaluateMathExpression('2.5E+3 + 1'), { ok: true, value: 2501 });
  assert.deepEqual(evaluateMathExpression('(6 & 3) | 4'), { ok: true, value: 6 });
  const divZero = evaluateMathExpression('10 / 0');
  assert.equal(divZero.ok, false);
  const badExp = evaluateMathExpression('1e-');
  assert.equal(badExp.ok, false);
});

test('fuzzyMatchScore ranks exact prefix higher than subsequence', () => {
  assert.ok(fuzzyMatchScore('Run Active File', 'run') > fuzzyMatchScore('Runtime & Memory', 'act'));
  assert.equal(fuzzyMatchScore('Theme: Yuzu Light', 'zzz'), -1);
});

test('addPanelTiled packs Code Editor, File Explorer, and Terminal with 0 empty cells', () => {
  let panels = addPanelTiled([], {
    panelId: 'p1',
    widgetId: 'w1',
    widgetType: 'code-editor',
    defaultColSpan: 6,
    defaultRowSpan: 6,
  });
  assert.deepEqual(
    panels.map((p) => [p.id, p.col, p.row, p.colSpan, p.rowSpan]),
    [['p1', 0, 0, 12, 6]]
  );

  panels = addPanelTiled(panels, {
    panelId: 'p2',
    widgetId: 'w2',
    widgetType: 'file-explorer',
    defaultColSpan: 3,
    defaultRowSpan: 5,
  });
  assert.deepEqual(
    panels.map((p) => [p.id, p.col, p.row, p.colSpan, p.rowSpan]),
    [
      ['p1', 3, 0, 9, 6],
      ['p2', 0, 0, 3, 6],
    ]
  );

  panels = addPanelTiled(panels, {
    panelId: 'p3',
    widgetId: 'w3',
    widgetType: 'terminal',
    defaultColSpan: 6,
    defaultRowSpan: 4,
  });
  const totalArea = panels.reduce((sum, p) => sum + p.colSpan * p.rowSpan, 0);
  assert.equal(totalArea, 12 * 6);
  const editor = panels.find((p) => p.id === 'p1')!;
  const term = panels.find((p) => p.id === 'p3')!;
  assert.equal(editor.col, 3);
  assert.equal(editor.colSpan, 9);
  assert.equal(term.col, 3);
  assert.equal(term.colSpan, 9);
  assert.equal(editor.row + editor.rowSpan, term.row);
  assert.equal(term.row + term.rowSpan, 6);
});

test('reclaimSpaceOnClose and packPanelsTightly eliminate vacated gaps', () => {
  const initial = [
    { id: 'p2', col: 0, row: 0, colSpan: 3, rowSpan: 6, widgetIds: ['w2'], activeWidgetId: 'w2' },
    { id: 'p1', col: 3, row: 0, colSpan: 9, rowSpan: 4, widgetIds: ['w1'], activeWidgetId: 'w1' },
    { id: 'p3', col: 3, row: 4, colSpan: 9, rowSpan: 2, widgetIds: ['w3'], activeWidgetId: 'w3' },
  ];

  // Closing Terminal expands Code Editor down to fill 3..12 x 0..6
  const afterTermClose = reclaimSpaceOnClose(initial, initial[2]);
  assert.equal(afterTermClose.length, 2);
  const ed = afterTermClose.find((p) => p.id === 'p1')!;
  assert.equal(ed.rowSpan, 6);

  // Closing File Explorer expands both Code Editor and Terminal leftward to col 0, colSpan 12
  const afterExplorerClose = reclaimSpaceOnClose(initial, initial[0]);
  assert.equal(afterExplorerClose.length, 2);
  for (const p of afterExplorerClose) {
    assert.equal(p.col, 0);
    assert.equal(p.colSpan, 12);
  }

  // Re-packing loose legacy panels removes gaps
  const loose = [
    { id: 'p1', col: 0, row: 0, colSpan: 6, rowSpan: 6, widgetIds: ['w1'], activeWidgetId: 'w1' },
    { id: 'p2', col: 7, row: 0, colSpan: 4, rowSpan: 4, widgetIds: ['w2'], activeWidgetId: 'w2' },
  ];
  const packed = packPanelsTightly(loose, () => ({
    widgetType: 'code-editor',
    defaultColSpan: 6,
    defaultRowSpan: 6,
  }));
  const packedArea = packed.reduce((sum, p) => sum + p.colSpan * p.rowSpan, 0);
  assert.equal(packedArea, 12 * 6);
});

test('dockNewWidgetIntoTarget and dockWidgetsIntoTarget support 5-zone docking without leaving empty gaps', () => {
  const initial = [
    { id: 'p_exp', col: 0, row: 0, colSpan: 3, rowSpan: 6, widgetIds: ['w_exp'], activeWidgetId: 'w_exp' },
    { id: 'p_ed', col: 3, row: 0, colSpan: 9, rowSpan: 6, widgetIds: ['w_ed'], activeWidgetId: 'w_ed' },
  ];

  // Dock a new widget into bottom of Code Editor
  const afterNewBottom = dockNewWidgetIntoTarget({
    panels: initial,
    newPanelId: 'p_term',
    widgetIds: ['w_term'],
    targetPanelId: 'p_ed',
    zone: 'bottom',
  });
  assert.equal(afterNewBottom.length, 3);
  const edAfterNew = afterNewBottom.find((p) => p.id === 'p_ed')!;
  const termAfterNew = afterNewBottom.find((p) => p.id === 'p_term')!;
  assert.equal(edAfterNew.rowSpan + termAfterNew.rowSpan, 6);
  assert.equal(edAfterNew.row + edAfterNew.rowSpan, termAfterNew.row);

  // Move whole Explorer panel into Terminal as center-tab -> reclaims Explorer space for Editor + Terminal
  const afterMerge = dockWidgetsIntoTarget({
    panels: afterNewBottom,
    sourcePanelId: 'p_exp',
    widgetIds: ['w_exp'],
    targetPanelId: 'p_term',
    zone: 'center-tab',
    newPanelId: 'p_unused',
  });
  assert.equal(afterMerge.length, 2);
  const edMerged = afterMerge.find((p) => p.id === 'p_ed')!;
  const termMerged = afterMerge.find((p) => p.id === 'p_term')!;
  assert.equal(edMerged.col, 0);
  assert.equal(edMerged.colSpan, 12);
  assert.equal(termMerged.col, 0);
  assert.equal(termMerged.colSpan, 12);
  assert.deepEqual(termMerged.widgetIds, ['w_term', 'w_exp']);
  assert.equal(termMerged.activeWidgetId, 'w_exp');
});

test('resizePanelEdge shifts shared horizontal and vertical seams cleanly and respects locked panels', () => {
  const layout = [
    { id: 'p_exp', col: 0, row: 0, colSpan: 3, rowSpan: 6, widgetIds: ['w_exp'], activeWidgetId: 'w_exp' },
    { id: 'p_ed', col: 3, row: 0, colSpan: 9, rowSpan: 4, widgetIds: ['w_ed'], activeWidgetId: 'w_ed' },
    { id: 'p_term', col: 3, row: 4, colSpan: 9, rowSpan: 2, widgetIds: ['w_term'], activeWidgetId: 'w_term' },
  ];

  // Resize Explorer's right edge (+2 cols): both Editor and Terminal shift right cleanly
  const widened = resizePanelEdge(layout, {
    panelId: 'p_exp',
    edge: 'right',
    delta: 2,
  });
  assert.equal(widened.find((p) => p.id === 'p_exp')!.colSpan, 5);
  assert.equal(widened.find((p) => p.id === 'p_ed')!.col, 5);
  assert.equal(widened.find((p) => p.id === 'p_ed')!.colSpan, 7);
  assert.equal(widened.find((p) => p.id === 'p_term')!.col, 5);
  assert.equal(widened.find((p) => p.id === 'p_term')!.colSpan, 7);

  // Resize Terminal's top edge up (-1 row): Editor shrinks to 3, Terminal grows to 3
  const tallerTerm = resizePanelEdge(widened, {
    panelId: 'p_term',
    edge: 'top',
    delta: -1,
  });
  assert.equal(tallerTerm.find((p) => p.id === 'p_ed')!.rowSpan, 3);
  assert.equal(tallerTerm.find((p) => p.id === 'p_term')!.row, 3);
  assert.equal(tallerTerm.find((p) => p.id === 'p_term')!.rowSpan, 3);

  // Respects locked panels
  const lockedNoOp = resizePanelEdge(layout, {
    panelId: 'p_exp',
    edge: 'right',
    delta: 2,
    isPanelLocked: (p) => p.id === 'p_ed',
  });
  assert.equal(lockedNoOp.find((p) => p.id === 'p_exp')!.colSpan, 3);
});

test('24-column fine grid supports wide widget resize range down to 1x1 and up to 23x40', () => {
  let panels = addPanelTiled([], {
    panelId: 'p1',
    widgetId: 'w1',
    widgetType: 'code-editor',
    defaultColSpan: 12,
    defaultRowSpan: 12,
    totalCols: 24,
  });
  assert.equal(panels[0].colSpan, 24);

  panels = addPanelTiled(panels, {
    panelId: 'p2',
    widgetId: 'w2',
    widgetType: 'file-explorer',
    defaultColSpan: 6,
    defaultRowSpan: 10,
    totalCols: 24,
  });
  assert.deepEqual(
    panels.map((p) => [p.id, p.col, p.colSpan]),
    [
      ['p1', 6, 18],
      ['p2', 0, 6],
    ]
  );

  // Shrink file-explorer down to colSpan 1
  const shrunk = resizePanelEdge(panels, {
    panelId: 'p2',
    edge: 'right',
    delta: -5,
    minColSpan: 1,
    minRowSpan: 1,
    maxRowSpan: 48,
    totalCols: 24,
  });
  assert.equal(shrunk.find((p) => p.id === 'p2')!.colSpan, 1);
  assert.equal(shrunk.find((p) => p.id === 'p1')!.colSpan, 23);

  // Grow bottom edge up to 40 rows
  const tall = resizePanelEdge(shrunk, {
    panelId: 'p1',
    edge: 'bottom',
    delta: 28,
    minColSpan: 1,
    minRowSpan: 1,
    maxRowSpan: 48,
    totalCols: 24,
  });
  assert.equal(tall.find((p) => p.id === 'p1')!.rowSpan, 40);
});

test('formatCppCode preserves raw string literals and ignores braces in inline block comments', () => {
  const src = `class Outer {
class Inner {
public:
int run() { /* { fake brace */
std::string s = R"raw(
  { preserved raw }
)raw";
return 0;
}
};
};`;
  const formatted = formatCppCode(src, 4);
  assert.equal(
    formatted,
    `class Outer {
    class Inner {
    public:
        int run() { /* { fake brace */
            std::string s = R"raw(
  { preserved raw }
)raw";
            return 0;
        }
    };
};
`
  );
});

test('bundleCppSourceForExecution expands local headers once, prevents cycles, and injects -D macros', () => {
  const files = [
    {
      name: 'main.cpp',
      content: `#include "include/math.h"\n#include "include/math.h"\nint main() { return add(1, 2); }`,
    },
    {
      name: 'include/math.h',
      content: `#pragma once\n#include "cycle.h"\nint add(int a, int b) { return a + b; }`,
    },
    {
      name: 'include/cycle.h',
      content: `#include "math.h"\n// cycle guard`,
    },
  ];
  const bundled = bundleCppSourceForExecution(files[0], files, '-O2 -DLOCAL -DMAX_N=100');
  assert.deepEqual(bundled.includedFiles, ['include/math.h', 'include/cycle.h']);
  assert.ok(bundled.code.startsWith('#define LOCAL 1\n#define MAX_N 100\n'));
  assert.ok(bundled.code.includes('int add(int a, int b)'));
  assert.equal(bundled.code.match(/int add\(int a, int b\)/g)?.length, 1);
  assert.ok(!bundled.code.includes('#pragma once'));
});

test('bundleCppSourceForExecution ignores includes in block comments/raw strings and re-includes non-pragma-once headers', () => {
  const files = [
    {
      name: 'main.cpp',
      content: [
        '/* #include "evil.h" */',
        '/*',
        '#include "evil.h"',
        '*/',
        'const char* s = R"raw(',
        '#include "evil.h"',
        ')raw";',
        '#include "macro.def"',
        '#include "macro.def"',
        'int main() { return 0; }',
      ].join('\n'),
    },
    {
      name: 'evil.h',
      content: 'int should_not_appear = 1;',
    },
    {
      name: 'macro.def',
      content: 'int x = 1;',
    },
  ];
  const bundled = bundleCppSourceForExecution(files[0], files);
  assert.deepEqual(bundled.includedFiles, ['macro.def']);
  assert.ok(!bundled.code.includes('should_not_appear'));
  assert.equal(bundled.code.match(/int x = 1;/g)?.length, 2);
});

