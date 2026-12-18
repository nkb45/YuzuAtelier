import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightToLine,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  FileWarning,
  FlaskConical,
  Play,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { TestCase, TestCaseResult, WidgetInstance } from '../types';
import { parseCppDiagnostics } from '../utils/cppDiagnostics';
import { computeOutputDiff, summarizeOverallVerdict } from '../utils/cppUtils';
import { createId } from '../utils/storage';
import type { IdeActionsContext } from './WidgetsContent';

type SuiteTab = 'diff' | 'io' | 'diagnostics';

const VERDICT_THEME: Record<string, { bg: string; fg: string; border: string; dot: string }> = {
  AC: {
    bg: 'var(--yuzu-green-soft)',
    fg: 'var(--yuzu-green)',
    border: 'color-mix(in srgb, var(--yuzu-green) 35%, transparent)',
    dot: 'var(--yuzu-green)',
  },
  WA: {
    bg: 'var(--yuzu-red-soft)',
    fg: 'var(--yuzu-red)',
    border: 'color-mix(in srgb, var(--yuzu-red) 35%, transparent)',
    dot: 'var(--yuzu-red)',
  },
  TLE: {
    bg: 'var(--yuzu-accent-soft)',
    fg: 'var(--yuzu-accent)',
    border: 'color-mix(in srgb, var(--yuzu-accent) 35%, transparent)',
    dot: 'var(--yuzu-accent)',
  },
  RE: {
    bg: 'var(--yuzu-red-soft)',
    fg: 'var(--yuzu-red)',
    border: 'color-mix(in srgb, var(--yuzu-red) 35%, transparent)',
    dot: 'var(--yuzu-red)',
  },
  CE: {
    bg: 'var(--yuzu-red-soft)',
    fg: 'var(--yuzu-red)',
    border: 'color-mix(in srgb, var(--yuzu-red) 35%, transparent)',
    dot: 'var(--yuzu-red)',
  },
  ERR: {
    bg: 'var(--yuzu-red-soft)',
    fg: 'var(--yuzu-red)',
    border: 'color-mix(in srgb, var(--yuzu-red) 35%, transparent)',
    dot: 'var(--yuzu-red)',
  },
  PENDING: {
    bg: 'var(--yuzu-surface-alt)',
    fg: 'var(--yuzu-text-muted)',
    border: 'var(--yuzu-border)',
    dot: 'var(--yuzu-text-subtle)',
  },
};

function SuiteVerdictBadge({ verdict, compact = false }: { verdict: string; compact?: boolean }) {
  const st = VERDICT_THEME[verdict] || VERDICT_THEME.PENDING;
  return (
    <span
      className={`font-mono font-bold inline-flex items-center justify-center border rounded-[var(--yuzu-control-radius)] shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      }`}
      style={{ backgroundColor: st.bg, color: st.fg, borderColor: st.border }}
    >
      {verdict}
    </span>
  );
}

export function TestRunnerSuiteWidget({
  widget,
  ctx,
}: {
  widget: WidgetInstance;
  ctx: IdeActionsContext;
}) {
  const { project } = ctx;
  const activeProblem = useMemo(
    () => project.problems.find((p) => p.id === project.activeProblemId) || null,
    [project.problems, project.activeProblemId]
  );

  const timeLimitMs = activeProblem?.timeLimitMs || project.compiler.cpuTimeLimitSec * 1000;
  const memoryLimitKb = activeProblem?.memoryLimitKb || project.compiler.memoryLimitKb;

  const [selectedIdState, setSelectedIdState] = useState<string | null>(
    typeof widget.state.selectedTestCaseId === 'string' ? widget.state.selectedTestCaseId : null
  );
  const [activeTab, setActiveTab] = useState<SuiteTab>('diff');
  const [showAddDrawer, setShowAddDrawer] = useState(false);
  const [newCaseForm, setNewCaseForm] = useState({ name: '', input: '', expected: '' });
  const [copiedActual, setCopiedActual] = useState(false);

  const selectedIndex = useMemo(() => {
    if (project.testCases.length === 0) return -1;
    if (selectedIdState) {
      const idx = project.testCases.findIndex((t) => t.id === selectedIdState);
      if (idx !== -1) return idx;
    }
    return 0;
  }, [project.testCases, selectedIdState]);

  const activeCase: TestCase | null = selectedIndex >= 0 ? project.testCases[selectedIndex] : null;

  const resultsByCaseId = useMemo(() => {
    const map = new Map<string, TestCaseResult>();
    for (const r of project.lastTestResults) {
      map.set(r.testCaseId, r);
    }
    return map;
  }, [project.lastTestResults]);

  const activeResult: TestCaseResult | null = activeCase
    ? resultsByCaseId.get(activeCase.id) || null
    : null;

  const overallVerdict = summarizeOverallVerdict(project.lastTestResults);
  const passedCount = project.lastTestResults.filter((r) => r.verdict === 'AC').length;
  const totalCases = project.testCases.length;
  const maxTimeMs =
    project.lastTestResults.length > 0
      ? Math.max(...project.lastTestResults.map((r) => r.executionTimeMs))
      : project.lastExecution?.executionTimeMs ?? null;
  const maxMemoryKb =
    project.lastTestResults.length > 0
      ? Math.max(...project.lastTestResults.map((r) => r.memoryUsageKb))
      : project.lastExecution?.memoryUsageKb ?? null;

  const timePct = maxTimeMs !== null ? Math.min(100, Math.round((maxTimeMs / Math.max(1, timeLimitMs)) * 100)) : 0;
  const memPct = maxMemoryKb !== null ? Math.min(100, Math.round((maxMemoryKb / Math.max(1, memoryLimitKb)) * 100)) : 0;

  const diffRows = useMemo(() => {
    if (!activeCase) return [];
    return computeOutputDiff(activeCase.expectedOutput, activeResult?.actualOutput ?? '');
  }, [activeCase, activeResult?.actualOutput]);

  const entryFile = useMemo(
    () => project.files.find((f) => f.id === project.activeFileId) || project.files[0],
    [project.files, project.activeFileId]
  );

  const diagnosticSourceText = useMemo(() => {
    const parts: string[] = [];
    if (activeResult?.compileOutput) parts.push(activeResult.compileOutput);
    if (activeResult?.stderr) parts.push(activeResult.stderr);
    if (parts.length === 0 && project.lastExecution) {
      if (project.lastExecution.compileOutput) parts.push(project.lastExecution.compileOutput);
      if (project.lastExecution.stderr) parts.push(project.lastExecution.stderr);
    }
    return parts.join('\n').trim();
  }, [activeResult, project.lastExecution]);

  const parsedDiagnostics = useMemo(() => {
    return parseCppDiagnostics(diagnosticSourceText, {
      fallbackFileName: entryFile?.name || 'main.cpp',
      entryFileName: entryFile?.name || 'main.cpp',
      files: project.files,
      compilerOptions: project.compiler.options,
    });
  }, [diagnosticSourceText, entryFile?.name, project.files, project.compiler.options]);

  const selectCase = (id: string) => {
    setSelectedIdState(id);
    ctx.updateWidgetState(widget.id, { selectedTestCaseId: id });
  };

  const handleAddCase = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const tc: TestCase = {
      id: createId('tc'),
      name: newCaseForm.name.trim() || `Sample ${project.testCases.length + 1}`,
      input: newCaseForm.input,
      expectedOutput: newCaseForm.expected,
    };
    ctx.updateProject((p) => ({ ...p, testCases: [...p.testCases, tc] }));
    selectCase(tc.id);
    setNewCaseForm({ name: '', input: '', expected: '' });
    setShowAddDrawer(false);
    setActiveTab('io');
  };

  const handleDeleteCase = (caseId: string) => {
    ctx.updateProject((p) => ({
      ...p,
      testCases: p.testCases.filter((t) => t.id !== caseId),
      lastTestResults: p.lastTestResults.filter((r) => r.testCaseId !== caseId),
    }));
  };

  const handleUpdateCase = (caseId: string, patch: Partial<TestCase>) => {
    ctx.updateProject((p) => ({
      ...p,
      testCases: p.testCases.map((t) => (t.id === caseId ? { ...t, ...patch } : t)),
    }));
  };

  return (
    <div className="h-full flex flex-col text-xs overflow-hidden" style={{ backgroundColor: 'var(--yuzu-surface)' }}>
      {/* Top Telemetry & Action Bar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <SuiteVerdictBadge verdict={project.lastTestResults.length > 0 ? overallVerdict : 'PENDING'} />
          <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
            <span style={{ color: 'var(--yuzu-text)' }}>
              <strong>{passedCount}</strong>/{totalCases} passed
            </span>
            <span
              className="flex items-center gap-1.5"
              style={{ color: maxTimeMs !== null && maxTimeMs > timeLimitMs ? 'var(--yuzu-red)' : 'var(--yuzu-text-muted)' }}
              title={`Peak runtime vs ${timeLimitMs} ms limit`}
            >
              <span>{maxTimeMs !== null ? `${maxTimeMs} ms` : '— ms'}</span>
              <span className="hidden sm:inline-block w-10 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}>
                <span
                  className="block h-full"
                  style={{
                    width: `${timePct}%`,
                    backgroundColor: timePct > 85 ? 'var(--yuzu-red)' : 'var(--yuzu-accent)',
                  }}
                />
              </span>
            </span>
            <span
              className="flex items-center gap-1.5"
              style={{ color: maxMemoryKb !== null && maxMemoryKb > memoryLimitKb ? 'var(--yuzu-red)' : 'var(--yuzu-text-muted)' }}
              title={`Peak memory vs ${Math.round(memoryLimitKb / 1024)} MB limit`}
            >
              <span>{maxMemoryKb !== null ? `${maxMemoryKb} KB` : '— KB'}</span>
              <span className="hidden sm:inline-block w-10 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}>
                <span
                  className="block h-full"
                  style={{
                    width: `${memPct}%`,
                    backgroundColor: memPct > 85 ? 'var(--yuzu-red)' : 'var(--yuzu-green)',
                  }}
                />
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={ctx.isExecuting || totalCases === 0}
            onClick={() => void ctx.runAllTestCases()}
            className="px-2.5 py-1 font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40 rounded-[var(--yuzu-control-radius)] hover:brightness-95 transition-all"
            style={{ backgroundColor: 'var(--yuzu-green)', color: '#fff' }}
            title="Compile once and run all test cases"
          >
            <Play className="w-3 h-3 fill-current" aria-hidden="true" />
            <span>Run All</span>
          </button>

          {ctx.openSampleImport && (
            <button
              type="button"
              onClick={() => ctx.openSampleImport?.()}
              className="px-2 py-1 border flex items-center gap-1 cursor-pointer font-medium hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              style={{
                borderColor: 'var(--yuzu-accent)',
                backgroundColor: 'var(--yuzu-accent-soft)',
                color: 'var(--yuzu-accent)',
              }}
              title="Paste sample cases from AtCoder, Codeforces, yukicoder, or AOJ"
            >
              <ClipboardPaste className="w-3 h-3" aria-hidden="true" />
              <span className="hidden sm:inline">Paste Samples</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddDrawer((v) => !v)}
            className="px-2 py-1 border flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}
            title="Add new test case"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Add</span>
          </button>

          <label
            className="p-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}
            title="Import test cases from JSON"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  try {
                    const parsed = JSON.parse(String(reader.result));
                    if (Array.isArray(parsed)) {
                      const imported: TestCase[] = parsed.map((tc, i) => ({
                        id: createId('tc'),
                        name: String(tc.name || `Imported ${i + 1}`),
                        input: String(tc.input || ''),
                        expectedOutput: String(tc.expectedOutput || ''),
                      }));
                      ctx.updateProject((p) => ({ ...p, testCases: [...p.testCases, ...imported] }));
                      if (imported[0]) selectCase(imported[0].id);
                      ctx.onNotice('ok', `Imported ${imported.length} test case(s).`);
                    }
                  } catch {
                    ctx.onNotice('err', 'Invalid test case JSON file.');
                  }
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />
          </label>

          <button
            type="button"
            disabled={totalCases === 0}
            onClick={() => {
              const blob = new Blob([JSON.stringify(project.testCases, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-testcases.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="p-1 border cursor-pointer disabled:opacity-40 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}
            title="Export test cases as JSON"
            aria-label="Export test cases as JSON"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Collapsible Quick Add Case Drawer */}
      {showAddDrawer && (
        <form
          onSubmit={handleAddCase}
          className="px-3 py-2.5 border-b space-y-2 shrink-0"
          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newCaseForm.name}
              onChange={(e) => setNewCaseForm({ ...newCaseForm, name: e.target.value })}
              placeholder={`Sample ${totalCases + 1}`}
              aria-label="New test case name"
              className="flex-1 px-2 py-1 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border)' }}
            />
            <button
              type="submit"
              className="px-3 py-1 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowAddDrawer(false)}
              className="px-2 py-1 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{ borderColor: 'var(--yuzu-border)' }}
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <textarea
              rows={2}
              value={newCaseForm.input}
              onChange={(e) => setNewCaseForm({ ...newCaseForm, input: e.target.value })}
              placeholder="Input (stdin)..."
              aria-label="New test case input"
              className="p-1.5 border font-mono text-[11px] resize-none outline-none rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border)' }}
            />
            <textarea
              rows={2}
              value={newCaseForm.expected}
              onChange={(e) => setNewCaseForm({ ...newCaseForm, expected: e.target.value })}
              placeholder="Expected output..."
              aria-label="New test case expected output"
              className="p-1.5 border font-mono text-[11px] resize-none outline-none rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border)' }}
            />
          </div>
        </form>
      )}

      {/* Main Content */}
      {totalCases === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div
            className="w-10 h-10 flex items-center justify-center border rounded-[var(--yuzu-card-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)', color: 'var(--yuzu-accent)' }}
          >
            <FlaskConical className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-xs">
            <div className="font-display font-semibold text-sm">No Test Cases Yet</div>
            <p className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
              Paste sample input/output blocks directly or add a custom test case to inspect verdicts, diffs, runtime, and memory.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {ctx.openSampleImport && (
              <button
                type="button"
                onClick={() => ctx.openSampleImport?.()}
                className="px-3 py-1.5 font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
              >
                <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                Paste Samples
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddDrawer(true)}
              className="px-3 py-1.5 border font-medium flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)]"
              style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Case
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          {/* Left: Test Case Selector Rail */}
          <div
            className="sm:w-48 md:w-52 shrink-0 border-b sm:border-b-0 sm:border-r max-h-36 sm:max-h-none overflow-y-auto divide-y"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-bg)' }}
          >
            {project.testCases.map((tc, idx) => {
              const res = resultsByCaseId.get(tc.id);
              const verdict = res?.verdict || 'PENDING';
              const vTheme = VERDICT_THEME[verdict] || VERDICT_THEME.PENDING;
              const isSelected = activeCase?.id === tc.id;
              return (
                <div
                  key={tc.id}
                  onClick={() => selectCase(tc.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectCase(tc.id);
                    }
                  }}
                  className="px-2.5 py-2 cursor-pointer flex items-center justify-between gap-2 transition-colors group"
                  style={{
                    borderColor: 'var(--yuzu-hairline)',
                    backgroundColor: isSelected ? 'var(--yuzu-accent-soft)' : 'transparent',
                    borderLeft: isSelected ? '3px solid var(--yuzu-accent)' : '3px solid transparent',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: vTheme.dot }}
                        aria-hidden="true"
                      />
                      <span className="font-semibold truncate text-[11px]">{tc.name}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                      <span>{res ? `${res.executionTimeMs}ms` : '—'}</span>
                      <span>{res ? `${res.memoryUsageKb}KB` : '—'}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={ctx.isExecuting}
                      onClick={(e) => {
                        e.stopPropagation();
                        selectCase(tc.id);
                        void ctx.runAllTestCases(idx);
                      }}
                      title={`Run ${tc.name}`}
                      aria-label={`Run ${tc.name}`}
                      className="p-1 opacity-60 group-hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    >
                      <Play className="w-2.5 h-2.5" aria-hidden="true" />
                    </button>
                    <SuiteVerdictBadge verdict={verdict} compact />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Active Case Inspector */}
          {activeCase && (
            <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
              {/* Case Sub-Header & Tabs */}
              <div
                className="px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="text"
                    value={activeCase.name}
                    onChange={(e) => handleUpdateCase(activeCase.id, { name: e.target.value })}
                    aria-label="Selected test case name"
                    className="font-semibold text-xs bg-transparent border-b border-transparent focus:border-[var(--yuzu-accent)] outline-none min-w-0 w-28 sm:w-36 truncate"
                  />
                  {activeResult && (
                    <span className="font-mono text-[10px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                      {activeResult.executionTimeMs}ms · {activeResult.memoryUsageKb}KB
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={ctx.isExecuting}
                    onClick={() => void ctx.runAllTestCases(selectedIndex)}
                    className="px-2 py-0.5 border text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-45 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-border)' }}
                  >
                    <Play className="w-2.5 h-2.5" aria-hidden="true" />
                    Run Case
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      ctx.updateProject((p) => ({ ...p, stdin: activeCase.input }));
                      ctx.onNotice('ok', `Loaded "${activeCase.name}" input into stdin.`);
                    }}
                    className="px-2 py-0.5 border text-[11px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-border)' }}
                    title="Copy this case input into Stdin"
                  >
                    <ArrowRightToLine className="w-2.5 h-2.5" aria-hidden="true" />
                    <span className="hidden md:inline">To Stdin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCase(activeCase.id)}
                    className="p-1 cursor-pointer rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-red-soft)]"
                    style={{ color: 'var(--yuzu-red)' }}
                    title={`Delete ${activeCase.name}`}
                    aria-label={`Delete ${activeCase.name}`}
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Clean Underline Sub-Tabs */}
              <div
                className="px-3 border-b flex items-center gap-4 text-[11px] shrink-0"
                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-bg)' }}
              >
                {(
                  [
                    { id: 'diff', label: 'Output & Diff' },
                    { id: 'io', label: 'Input & Expected' },
                    {
                      id: 'diagnostics',
                      label: `Diagnostics${parsedDiagnostics.length > 0 ? ` (${parsedDiagnostics.length})` : ''}`,
                    },
                  ] as const
                ).map((t) => {
                  const isActive = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className="py-1.5 font-medium border-b-2 transition-colors cursor-pointer"
                      style={{
                        borderColor: isActive ? 'var(--yuzu-accent)' : 'transparent',
                        color: isActive ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                      }}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* Sub-Tab Panel Body */}
              <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
                {activeTab === 'diff' && (
                  <div className="space-y-2.5">
                    {!activeResult ? (
                      <div
                        className="p-4 border text-center space-y-2 rounded-[var(--yuzu-card-radius)]"
                        style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}
                      >
                        <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                          Run this case or click <strong>Run All</strong> to compare actual output against expected output.
                        </div>
                        <button
                          type="button"
                          disabled={ctx.isExecuting}
                          onClick={() => void ctx.runAllTestCases(selectedIndex)}
                          className="px-3 py-1 font-semibold inline-flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                        >
                          <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                          Run {activeCase.name}
                        </button>
                      </div>
                    ) : (
                      <>
                        {activeResult.verdict === 'CE' && (
                          <div
                            className="p-2 border flex items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
                            style={{ borderColor: 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-red-soft)' }}
                          >
                            <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="font-semibold">Compilation Error — click Diagnostics tab to inspect &amp; jump to errors.</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('diagnostics')}
                              className="px-2 py-0.5 border text-[10px] font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                              style={{ borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)' }}
                            >
                              View Errors
                            </button>
                          </div>
                        )}

                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                            {activeResult.verdict === 'AC' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
                            ) : (
                              <FileWarning className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-red)' }} aria-hidden="true" />
                            )}
                            Line-by-Line Output Comparison
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(activeResult.actualOutput || '');
                              setCopiedActual(true);
                              window.setTimeout(() => setCopiedActual(false), 1200);
                            }}
                            className="px-2 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                            style={{ borderColor: 'var(--yuzu-border)' }}
                          >
                            {copiedActual ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
                            {copiedActual ? 'Copied' : 'Copy Actual'}
                          </button>
                        </div>

                        <div
                          className="border font-mono text-[11px] overflow-x-auto rounded-[var(--yuzu-control-radius)]"
                          style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}
                        >
                          <div
                            className="grid grid-cols-[2.25rem_1fr_1fr] border-b font-sans text-[10px] font-semibold px-2 py-1"
                            style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                          >
                            <span>#</span>
                            <span>Expected</span>
                            <span>Actual</span>
                          </div>
                          {diffRows.map((row) => (
                            <div
                              key={row.lineNumber}
                              className="grid grid-cols-[2.25rem_1fr_1fr] px-2 py-0.5 border-b last:border-b-0"
                              style={{
                                borderColor: 'var(--yuzu-hairline)',
                                backgroundColor: row.matched ? 'transparent' : 'var(--yuzu-red-soft)',
                              }}
                            >
                              <span className="opacity-50 tabular-nums">{row.lineNumber}</span>
                              <span className="whitespace-pre-wrap break-all pr-2">{row.expected || '∅'}</span>
                              <span
                                className="whitespace-pre-wrap break-all pl-2 border-l"
                                style={{
                                  borderColor: 'var(--yuzu-hairline)',
                                  color: row.matched ? 'var(--yuzu-text)' : 'var(--yuzu-red)',
                                }}
                              >
                                {row.actual || '∅'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {activeTab === 'io' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 h-full min-h-[160px]">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-semibold" style={{ color: 'var(--yuzu-text-muted)' }}>
                        Input (stdin)
                      </label>
                      <textarea
                        rows={7}
                        value={activeCase.input}
                        onChange={(e) => handleUpdateCase(activeCase.id, { input: e.target.value })}
                        placeholder="Standard input for this test case..."
                        className="flex-1 w-full p-2 border font-mono text-[11px] outline-none resize-y rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-semibold" style={{ color: 'var(--yuzu-text-muted)' }}>
                        Expected Output
                      </label>
                      <textarea
                        rows={7}
                        value={activeCase.expectedOutput}
                        onChange={(e) => handleUpdateCase(activeCase.id, { expectedOutput: e.target.value })}
                        placeholder="Expected stdout for AC..."
                        className="flex-1 w-full p-2 border font-mono text-[11px] outline-none resize-y rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
                      />
                    </div>
                  </div>
                )}

                {activeTab === 'diagnostics' && (
                  <div className="space-y-2.5">
                    {parsedDiagnostics.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold" style={{ color: 'var(--yuzu-text-muted)' }}>
                          Compiler Diagnostics (click to jump in editor)
                        </div>
                        {parsedDiagnostics.map((d) => {
                          const targetFile =
                            (d.fileId && project.files.find((f) => f.id === d.fileId)) ||
                            project.files.find((f) => f.name.endsWith(d.fileName)) ||
                            project.files[0];
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => targetFile && ctx.jumpToFileLine(targetFile.id, d.line, d.col)}
                              className="w-full p-2 border text-left flex items-start gap-2 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                              style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}
                            >
                              <span
                                className="px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase shrink-0 rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  backgroundColor:
                                    d.severity === 'error' ? 'var(--yuzu-red-soft)' : 'var(--yuzu-accent-soft)',
                                  color: d.severity === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-accent)',
                                }}
                              >
                                {d.severity}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="font-medium break-words">{d.message}</div>
                                <div className="text-[10px] font-mono tabular-nums mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  {d.fileName}:{d.line}:{d.col}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div>
                      <div className="text-[11px] font-semibold mb-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                        Raw Compiler / Runtime Stderr
                      </div>
                      <pre
                        className="p-2 border font-mono text-[11px] whitespace-pre-wrap break-words rounded-[var(--yuzu-control-radius)]"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-border)',
                          color: diagnosticSourceText ? 'var(--yuzu-red)' : 'var(--yuzu-text-muted)',
                        }}
                      >
                        {diagnosticSourceText || '(no compiler or runtime errors)'}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
