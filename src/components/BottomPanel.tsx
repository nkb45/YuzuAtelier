import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  FileCode2,
  FileInput,
  FlaskConical,
  History,
  Play,
  Plus,
  RotateCcw,
  Terminal as TerminalIcon,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { evaluateMathExpression, parseTerminalCommand } from '../utils/cppUtils';
import { createId } from '../utils/storage';
import { TerminalPromptLine } from './TerminalPromptLine';
import { Button, IconButton, StatusIndicator } from './ui';
import type { IdeActionsContext } from './WidgetsContent';

export type BottomPanelTabId = 'terminal' | 'output' | 'problems' | 'tests' | 'logs';

interface TerminalLine {
  id: string;
  kind: 'cmd' | 'out' | 'err' | 'ok';
  text: string;
}

interface ParsedDiagnostic {
  id: string;
  fileName: string;
  line: number;
  col: number;
  severity: 'error' | 'warning' | 'note';
  message: string;
}

function parseDiagnosticsFromCompiler(rawText: string, fallbackFile: string): ParsedDiagnostic[] {
  if (!rawText.trim()) return [];
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const results: ParsedDiagnostic[] = [];
  const pattern = /^(.+?):(\d+):(?:(\d+):)?\s*(error|fatal error|warning|note):\s*(.+)$/i;

  for (let i = 0; i < lines.length; i++) {
    const lineStr = lines[i].trim();
    if (!lineStr) continue;
    const match = lineStr.match(pattern);
    if (match) {
      const sevRaw = match[4].toLowerCase();
      results.push({
        id: `diag-${i}`,
        fileName: match[1].split('/').pop() || fallbackFile,
        line: Math.max(1, Number(match[2]) || 1),
        col: Math.max(1, Number(match[3]) || 1),
        severity: sevRaw.includes('error') ? 'error' : sevRaw.includes('warn') ? 'warning' : 'note',
        message: match[5],
      });
    }
  }
  return results;
}

export function BottomPanel({
  open,
  activeTab,
  height,
  onChangeTab,
  onChangeHeight,
  onClose,
  ctx,
}: {
  open: boolean;
  activeTab: BottomPanelTabId;
  height: number;
  onChangeTab: (tab: BottomPanelTabId) => void;
  onChangeHeight: (nextHeight: number) => void;
  onClose: () => void;
  ctx: IdeActionsContext;
}) {
  const { project } = ctx;
  const [resizing, setResizing] = useState(false);

  // Persist terminal output lines per project across collapse/expand
  const [termBuffers, setTermBuffers] = useState<Record<string, TerminalLine[]>>({});
  const [cmdInput, setCmdInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [quickStdin, setQuickStdin] = useState(project.stdin);
  const [showQuickStdin, setShowQuickStdin] = useState(false);
  const [logScope, setLogScope] = useState<'executions' | 'connections'>('executions');
  const termEndRef = useRef<HTMLDivElement | null>(null);
  const bottomTermInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setQuickStdin(project.stdin);
  }, [project.id, project.stdin]);

  const termLines = useMemo<TerminalLine[]>(() => {
    return (
      termBuffers[project.id] || [
        {
          id: 'welcome',
          kind: 'out',
          text: 'YuzuCode Studio Terminal — type "yuzu help", "yuzu build", "yuzu run", or "yuzu test".',
        },
      ]
    );
  }, [termBuffers, project.id]);

  const appendTermLines = (entries: TerminalLine[]) => {
    setTermBuffers((prev) => {
      const current = prev[project.id] || termLines;
      return {
        ...prev,
        [project.id]: [...current, ...entries].slice(-250),
      };
    });
  };

  useEffect(() => {
    if (open && activeTab === 'terminal') {
      termEndRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [open, activeTab, termLines.length]);

  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: MouseEvent) => {
      const bottomOffset = ctx.settings.statusBarVisible ? 26 : 0;
      const nextH = Math.max(140, Math.min(540, window.innerHeight - e.clientY - bottomOffset));
      onChangeHeight(Math.round(nextH));
    };
    const onUp = () => setResizing(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizing, ctx.settings.statusBarVisible, onChangeHeight]);

  const lastExec = project.lastExecution;
  const activeFile = project.files.find((f) => f.id === project.activeFileId) || project.files[0];

  const parsedDiagnostics = useMemo(() => {
    if (!lastExec) return [];
    const combined = [lastExec.compileOutput, lastExec.stderr].filter(Boolean).join('\n');
    return parseDiagnosticsFromCompiler(combined, lastExec.fileName);
  }, [lastExec]);

  const problemBadgeCount = useMemo(() => {
    if (parsedDiagnostics.length > 0) return parsedDiagnostics.length;
    return lastExec && lastExec.errorType !== 'none' ? 1 : 0;
  }, [parsedDiagnostics.length, lastExec]);

  const passedTestsCount = useMemo(
    () => project.lastTestResults.filter((r) => r.verdict === 'AC').length,
    [project.lastTestResults]
  );

  const runTerminalCommand = async (rawCmd: string) => {
    const trimmed = rawCmd.trim();
    if (!trimmed) return;
    setCmdHistory((prev) => [trimmed, ...prev.slice(0, 49)]);
    setHistIdx(-1);
    setCmdInput('');

    const parsed = parseTerminalCommand(trimmed);
    const echo: TerminalLine = { id: createId('tl'), kind: 'cmd', text: `$ ${trimmed}` };

    if (parsed.kind === 'clear') {
      setTermBuffers((prev) => ({ ...prev, [project.id]: [] }));
      return;
    }

    if (parsed.kind === 'help') {
      appendTermLines([
        echo,
        {
          id: createId('tl'),
          kind: 'out',
          text: [
            'Built-in commands:',
            '  yuzu help                    Show available studio commands',
            '  yuzu build                   Compile active C++ file via OnlineCompiler.io',
            '  yuzu run [--stdin "..."]     Compile & execute active file',
            '  yuzu test [N]                Run all test cases or single test #N',
            '  yuzu file ls|new|rm|mv|cat   Manage project files',
            '  yuzu compiler show|std|opts  Inspect or update compiler flags',
            '  yuzu clear                   Clear terminal buffer',
            '  <math expr>                  Evaluate math (e.g. 2^10 + 15)',
          ].join('\n'),
        },
      ]);
      return;
    }

    if (parsed.kind === 'build') {
      appendTermLines([echo, { id: createId('tl'), kind: 'out', text: 'Compiling active C++ file...' }]);
      const rec = await ctx.runActiveCode('', true);
      if (rec) {
        appendTermLines([
          {
            id: createId('tl'),
            kind: rec.errorType === 'none' ? 'ok' : 'err',
            text:
              rec.errorType === 'none'
                ? `Build succeeded (${rec.executionTimeMs}ms).`
                : rec.compileOutput || rec.stderr || rec.statusDescription,
          },
        ]);
      }
      return;
    }

    if (parsed.kind === 'run') {
      appendTermLines([echo, { id: createId('tl'), kind: 'out', text: 'Running via OnlineCompiler.io...' }]);
      const stdinToUse = parsed.useWidgetStdin ? project.stdin : parsed.stdin;
      const rec = await ctx.runActiveCode(stdinToUse, false);
      if (rec) {
        const outLines: TerminalLine[] = [];
        if (rec.stdout) outLines.push({ id: createId('tl'), kind: 'ok', text: rec.stdout });
        if (rec.compileOutput) outLines.push({ id: createId('tl'), kind: 'err', text: rec.compileOutput });
        if (rec.stderr) outLines.push({ id: createId('tl'), kind: 'err', text: rec.stderr });
        outLines.push({
          id: createId('tl'),
          kind: rec.errorType === 'none' ? 'out' : 'err',
          text: `[${rec.statusDescription}] time=${rec.executionTimeMs}ms mem=${rec.memoryUsageKb}KB exit=${rec.exitCode ?? '-'}`,
        });
        appendTermLines(outLines);
      }
      return;
    }

    if (parsed.kind === 'test') {
      appendTermLines([
        echo,
        {
          id: createId('tl'),
          kind: 'out',
          text: parsed.index ? `Running test #${parsed.index}...` : 'Running all test cases...',
        },
      ]);
      await ctx.runAllTestCases(parsed.index);
      appendTermLines([{ id: createId('tl'), kind: 'ok', text: 'Test run finished. Check the Tests tab for verdicts.' }]);
      return;
    }

    if (parsed.kind === 'file') {
      const [a1, a2] = parsed.args;
      if (parsed.action === 'ls') {
        appendTermLines([
          echo,
          { kind: 'out', id: createId('tl'), text: project.files.map((f) => `${f.id === project.activeFileId ? '* ' : '  '}${f.name}`).join('\n') || '(no files)' },
        ]);
      } else if (parsed.action === 'new' && a1) {
        const res = ctx.createNewFile(a1);
        appendTermLines([echo, { id: createId('tl'), kind: res.ok ? 'ok' : 'err', text: res.ok ? `Created ${a1}` : res.error || 'Error' }]);
      } else if (parsed.action === 'mv' && a1 && a2) {
        const t = project.files.find((f) => f.name === a1);
        const res = t ? ctx.renameFile(t.id, a2) : { ok: false, error: `File "${a1}" not found.` };
        appendTermLines([echo, { id: createId('tl'), kind: res.ok ? 'ok' : 'err', text: res.ok ? `Renamed ${a1} -> ${a2}` : res.error || 'Error' }]);
      } else if (parsed.action === 'rm' && a1) {
        const t = project.files.find((f) => f.name === a1);
        if (t) {
          ctx.deleteFile(t.id);
          appendTermLines([echo, { id: createId('tl'), kind: 'ok', text: `Deleted ${t.name}` }]);
        } else {
          appendTermLines([echo, { id: createId('tl'), kind: 'err', text: `File "${a1}" not found.` }]);
        }
      } else if (parsed.action === 'cat') {
        const t = project.files.find((f) => f.name === a1) || activeFile;
        appendTermLines([echo, { id: createId('tl'), kind: t ? 'out' : 'err', text: t ? t.content || '(empty)' : 'File not found.' }]);
      } else {
        appendTermLines([echo, { id: createId('tl'), kind: 'err', text: 'Invalid file command arguments.' }]);
      }
      return;
    }

    if (parsed.kind === 'compiler') {
      if (parsed.action === 'show') {
        const c = project.compiler;
        appendTermLines([echo, { id: createId('tl'), kind: 'out', text: `Standard: ${c.standard} | Options: ${c.options || '(none)'}` }]);
      } else if (parsed.action === 'std') {
        const s = parsed.args[0]?.toLowerCase();
        if (s === 'cpp17' || s === 'cpp20' || s === 'cpp23') {
          ctx.updateProject((p) => ({ ...p, compiler: { ...p.compiler, standard: s } }));
          appendTermLines([echo, { id: createId('tl'), kind: 'ok', text: `C++ standard set to ${s}` }]);
        } else {
          appendTermLines([echo, { id: createId('tl'), kind: 'err', text: 'Valid standards: cpp17, cpp20, cpp23' }]);
        }
      } else if (parsed.action === 'opts') {
        const opts = parsed.args.join(' ');
        ctx.updateProject((p) => ({ ...p, compiler: { ...p.compiler, options: opts } }));
        appendTermLines([echo, { id: createId('tl'), kind: 'ok', text: `Compiler options updated: ${opts || '(none)'}` }]);
      }
      return;
    }

    const math = evaluateMathExpression(trimmed);
    if (math.ok) {
      appendTermLines([echo, { id: createId('tl'), kind: 'ok', text: `= ${math.value}` }]);
      return;
    }

    appendTermLines([
      echo,
      {
        id: createId('tl'),
        kind: 'err',
        text: parsed.kind === 'unknown' ? parsed.error : `Command handled in Workspace Terminal widget ("${trimmed}").`,
      },
    ]);
  };

  if (!open) return null;

  const tabs: Array<{ id: BottomPanelTabId; label: string; badge?: string | number; icon: React.ReactNode }> = [
    { id: 'terminal', label: 'Terminal', icon: <TerminalIcon className="w-3.5 h-3.5" /> },
    { id: 'output', label: 'Output', icon: <FileCode2 className="w-3.5 h-3.5" /> },
    {
      id: 'problems',
      label: 'Problems',
      badge: problemBadgeCount > 0 ? problemBadgeCount : undefined,
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    {
      id: 'tests',
      label: 'Tests',
      badge:
        project.testCases.length > 0
          ? project.lastTestResults.length > 0
            ? `${passedTestsCount}/${project.testCases.length}`
            : project.testCases.length
          : undefined,
      icon: <FlaskConical className="w-3.5 h-3.5" />,
    },
    {
      id: 'logs',
      label: 'Execution Logs',
      badge: project.executionHistory.length > 0 ? project.executionHistory.length : undefined,
      icon: <History className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <section
      aria-label="Integrated Bottom Panel"
      className="border-t flex flex-col shrink-0 relative"
      style={{
        height: `${height}px`,
        backgroundColor: 'var(--yuzu-surface)',
        borderColor: 'var(--yuzu-hairline)',
        color: 'var(--yuzu-text)',
      }}
    >
      {/* Top Drag Resize Handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize Bottom Panel"
        onMouseDown={(e) => {
          e.preventDefault();
          setResizing(true);
        }}
        className="absolute left-0 right-0 -top-0.5 h-1.5 cursor-row-resize z-20 hover:bg-[var(--yuzu-accent)] transition-colors"
      />

      {/* Panel Header Tab Strip */}
      <div
        className="h-9 px-2.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: 'var(--yuzu-header-bg)',
          borderColor: 'var(--yuzu-hairline)',
        }}
      >
        <div role="tablist" className="flex items-center gap-0.5 overflow-x-auto min-w-0">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeTab(tab.id)}
                className="px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 border-b-2 whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  borderColor: active ? 'var(--yuzu-accent)' : 'transparent',
                  color: active ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                  backgroundColor: active ? 'var(--yuzu-hover-tint)' : 'transparent',
                  borderRadius: 'var(--yuzu-control-radius) var(--yuzu-control-radius) 0 0',
                }}
              >
                <span style={{ color: active ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)' }}>{tab.icon}</span>
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className="px-1.5 py-0.2 text-[10px] font-mono tabular-nums"
                    style={{
                      backgroundColor:
                        tab.id === 'problems' && problemBadgeCount > 0
                          ? 'var(--yuzu-red-soft)'
                          : 'var(--yuzu-surface-alt)',
                      color:
                        tab.id === 'problems' && problemBadgeCount > 0
                          ? 'var(--yuzu-red)'
                          : 'var(--yuzu-text-muted)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Context Actions & Collapse */}
        <div className="flex items-center gap-1 shrink-0">
          {activeTab === 'terminal' && (
            <>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => setTermBuffers((prev) => ({ ...prev, [project.id]: [] }))}
                title="Clear"
              >
                <Trash2 className="w-3 h-3" />
                <span className="hidden sm:inline">Clear</span>
              </Button>
            </>
          )}
          {activeTab === 'output' && (
            <>
              <Button
                size="xs"
                variant="ghost"
                active={showQuickStdin}
                onClick={() => setShowQuickStdin((v) => !v)}
              >
                Stdin
              </Button>
              <Button
                size="xs"
                variant="ghost"
                disabled={ctx.isExecuting}
                onClick={() => void ctx.runActiveCode('', true)}
              >
                <Wrench className="w-3 h-3" />
                <span className="hidden sm:inline">Build</span>
              </Button>
              <Button
                size="xs"
                variant="primary"
                disabled={ctx.isExecuting}
                onClick={() => void ctx.runActiveCode(undefined, false)}
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Run</span>
              </Button>
            </>
          )}
          {activeTab === 'tests' && (
            <div className="flex items-center gap-1">
              {ctx.openSampleImport && (
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => ctx.openSampleImport?.()}
                >
                  <FileInput className="w-3 h-3" />
                  <span>Import Samples</span>
                </Button>
              )}
              <Button
                size="xs"
                variant="primary"
                disabled={ctx.isExecuting || project.testCases.length === 0}
                onClick={() => void ctx.runAllTestCases()}
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Run All</span>
              </Button>
            </div>
          )}
          {activeTab === 'logs' && (
            <div className="flex items-center gap-1">
              <Button
                size="xs"
                variant={logScope === 'executions' ? 'secondary' : 'ghost'}
                active={logScope === 'executions'}
                onClick={() => setLogScope('executions')}
              >
                Executions ({project.executionHistory.length})
              </Button>
              <Button
                size="xs"
                variant={logScope === 'connections' ? 'secondary' : 'ghost'}
                active={logScope === 'connections'}
                onClick={() => setLogScope('connections')}
              >
                Workflow ({ctx.connectionLogs.length})
              </Button>
            </div>
          )}

          <IconButton size="xs" label="Hide Bottom Panel (Ctrl+J)" onClick={onClose}>
            <X className="w-3.5 h-3.5" />
          </IconButton>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {activeTab === 'terminal' && (
          <div
            className="h-full flex flex-col font-mono text-xs overflow-hidden"
            style={{ backgroundColor: 'var(--yuzu-terminal-bg)', color: 'var(--yuzu-terminal-text)' }}
          >
            <div className="px-3 py-1 border-b border-white/10 flex items-center gap-1.5 text-[11px] shrink-0 overflow-x-auto">
              <span className="opacity-60 shrink-0">Quick:</span>
              {['yuzu build', 'yuzu run', 'yuzu test', 'yuzu help'].map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => void runTerminalCommand(cmd)}
                  className="px-2 py-0.5 bg-white/5 hover:bg-white/12 text-white/85 cursor-pointer shrink-0"
                  style={{ borderRadius: 'var(--yuzu-control-radius)' }}
                >
                  {cmd}
                </button>
              ))}
            </div>
            <div
              className="flex-1 overflow-y-auto px-3 py-2 space-y-1 cursor-text"
              onClick={() => {
                const sel = window.getSelection()?.toString();
                if (!sel) bottomTermInputRef.current?.focus();
              }}
            >
              {termLines.map((line) => (
                <pre
                  key={line.id}
                  className="whitespace-pre-wrap break-words leading-relaxed font-mono text-[12px]"
                  style={{
                    color:
                      line.kind === 'cmd'
                        ? 'var(--yuzu-accent)'
                        : line.kind === 'err'
                        ? 'var(--yuzu-red)'
                        : line.kind === 'ok'
                        ? 'var(--yuzu-green)'
                        : 'var(--yuzu-terminal-text)',
                  }}
                >
                  {line.text}
                </pre>
              ))}
              <div className="pt-0.5">
                <TerminalPromptLine
                  inputRef={bottomTermInputRef}
                  value={cmdInput}
                  onChange={setCmdInput}
                  onSubmit={() => void runTerminalCommand(cmdInput)}
                  onHistoryUp={() => {
                    if (cmdHistory.length === 0) return;
                    const nextIdx = Math.min(cmdHistory.length - 1, histIdx + 1);
                    setHistIdx(nextIdx);
                    setCmdInput(cmdHistory[nextIdx]);
                  }}
                  onHistoryDown={() => {
                    if (histIdx <= 0) {
                      setHistIdx(-1);
                      setCmdInput('');
                    } else {
                      const nextIdx = histIdx - 1;
                      setHistIdx(nextIdx);
                      setCmdInput(cmdHistory[nextIdx]);
                    }
                  }}
                  promptLabel="$"
                  placeholder="yuzu run, yuzu test..."
                  ariaLabel="Bottom Terminal command input"
                  allowMultiline={false}
                />
              </div>
              <div ref={termEndRef} />
            </div>
          </div>
        )}

        {activeTab === 'output' && (
          <div className="h-full overflow-y-auto p-3 space-y-2.5 text-xs">
            {showQuickStdin && (
              <div
                className="p-2.5 border space-y-1.5"
                style={{
                  backgroundColor: 'var(--yuzu-bg)',
                  borderColor: 'var(--yuzu-border)',
                  borderRadius: 'var(--yuzu-card-radius)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Standard Input (stdin)
                  </span>
                  <Button
                    size="xs"
                    variant="primary"
                    disabled={ctx.isExecuting}
                    onClick={() => {
                      ctx.updateProject((p) => ({ ...p, stdin: quickStdin }));
                      void ctx.runActiveCode(quickStdin, false);
                    }}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Run with stdin
                  </Button>
                </div>
                <textarea
                  rows={2}
                  value={quickStdin}
                  onChange={(e) => {
                    setQuickStdin(e.target.value);
                    ctx.updateProject((p) => ({ ...p, stdin: e.target.value }));
                  }}
                  placeholder="Enter stdin lines here..."
                  className="w-full p-2 border font-mono text-xs outline-none resize-y"
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: 'var(--yuzu-border)',
                  }}
                />
              </div>
            )}

            {!lastExec ? (
              <div
                className="p-5 border text-center text-xs"
                style={{
                  borderColor: 'var(--yuzu-border)',
                  backgroundColor: 'var(--yuzu-bg)',
                  color: 'var(--yuzu-text-muted)',
                  borderRadius: 'var(--yuzu-card-radius)',
                }}
              >
                No execution output yet. Click Run or Build in the top bar to execute {activeFile?.name || 'main.cpp'}.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusIndicator
                      tone={lastExec.errorType === 'none' ? 'ok' : 'err'}
                      label={lastExec.statusDescription}
                    />
                    <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                      {lastExec.fileName} · {lastExec.cppStandard.toUpperCase()} · {lastExec.executionTimeMs}ms ·{' '}
                      {lastExec.memoryUsageKb}KB · exit {lastExec.exitCode ?? '-'}
                    </span>
                  </div>
                  {lastExec.stdout && (
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        void navigator.clipboard?.writeText(lastExec.stdout);
                        ctx.onNotice('ok', 'Copied stdout to clipboard.');
                      }}
                    >
                      <Copy className="w-3 h-3" />
                      Copy stdout
                    </Button>
                  )}
                </div>

                {lastExec.compileOutput && (
                  <pre
                    className="p-2.5 border font-mono text-[11px] whitespace-pre-wrap break-words"
                    style={{
                      backgroundColor: 'var(--yuzu-red-soft)',
                      borderColor: 'var(--yuzu-red)',
                      color: 'var(--yuzu-red)',
                      borderRadius: 'var(--yuzu-card-radius)',
                    }}
                  >
                    {lastExec.compileOutput}
                  </pre>
                )}

                {lastExec.stderr && (
                  <pre
                    className="p-2.5 border font-mono text-[11px] whitespace-pre-wrap break-words"
                    style={{
                      backgroundColor: 'var(--yuzu-red-soft)',
                      borderColor: 'var(--yuzu-red)',
                      color: 'var(--yuzu-red)',
                      borderRadius: 'var(--yuzu-card-radius)',
                    }}
                  >
                    {lastExec.stderr}
                  </pre>
                )}

                <pre
                  className="p-2.5 border font-mono text-xs whitespace-pre-wrap break-words min-h-[56px]"
                  style={{
                    backgroundColor: 'var(--yuzu-bg)',
                    borderColor: 'var(--yuzu-border)',
                    color: 'var(--yuzu-text)',
                    borderRadius: 'var(--yuzu-card-radius)',
                  }}
                >
                  {lastExec.stdout || '(No standard output)'}
                </pre>
              </div>
            )}
          </div>
        )}

        {activeTab === 'problems' && (
          <div className="h-full overflow-y-auto p-3 space-y-3 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Compiler & Runtime Diagnostics
                </span>
                {lastExec && lastExec.errorType !== 'none' && activeFile && (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() =>
                      ctx.onSendSelectionToAi?.({
                        fileId: activeFile.id,
                        fileName: activeFile.name,
                        selection: lastExec.compileOutput || lastExec.stderr || lastExec.statusDescription,
                        lineFrom: parsedDiagnostics[0]?.line || 1,
                        lineTo: parsedDiagnostics[0]?.line || 1,
                      })
                    }
                  >
                    <Bot className="w-3 h-3" />
                    Diagnose with AI
                  </Button>
                )}
              </div>

              {!lastExec || lastExec.errorType === 'none' ? (
                <div
                  className="p-3 border flex items-center gap-2 text-xs"
                  style={{
                    borderColor: 'var(--yuzu-border)',
                    backgroundColor: 'var(--yuzu-bg)',
                    color: 'var(--yuzu-text-muted)',
                    borderRadius: 'var(--yuzu-card-radius)',
                  }}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-green)' }} />
                  <span>No compiler or runtime diagnostics reported in the latest execution.</span>
                </div>
              ) : parsedDiagnostics.length > 0 ? (
                <div className="space-y-1">
                  {parsedDiagnostics.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        const target =
                          project.files.find((f) => f.name.toLowerCase() === d.fileName.toLowerCase()) ||
                          activeFile;
                        if (target) ctx.jumpToFileLine(target.id, d.line);
                      }}
                      className="w-full px-3 py-2 border text-left flex items-start justify-between gap-3 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                      style={{
                        borderColor: d.severity === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-border)',
                        backgroundColor: d.severity === 'error' ? 'var(--yuzu-red-soft)' : 'var(--yuzu-bg)',
                        borderRadius: 'var(--yuzu-card-radius)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="font-medium break-words">{d.message}</div>
                        <div className="font-mono text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {d.fileName}:{d.line}:{d.col}
                        </div>
                      </div>
                      <StatusIndicator tone={d.severity === 'error' ? 'err' : 'warn'} label={d.severity.toUpperCase()} />
                    </button>
                  ))}
                </div>
              ) : (
                <pre
                  className="p-2.5 border font-mono text-[11px] whitespace-pre-wrap break-words"
                  style={{
                    borderColor: 'var(--yuzu-red)',
                    backgroundColor: 'var(--yuzu-red-soft)',
                    color: 'var(--yuzu-red)',
                    borderRadius: 'var(--yuzu-card-radius)',
                  }}
                >
                  {lastExec.compileOutput || lastExec.stderr || lastExec.statusDescription}
                </pre>
              )}
            </div>

            {project.problems.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-semibold text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Saved Project Problems ({project.problems.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {project.problems.map((prob) => (
                    <button
                      key={prob.id}
                      type="button"
                      onClick={() => ctx.jumpToFileLine(prob.codeFileId, 1)}
                      className="p-2.5 border text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                      style={{
                        borderColor:
                          project.activeProblemId === prob.id ? 'var(--yuzu-accent)' : 'var(--yuzu-border)',
                        backgroundColor: 'var(--yuzu-bg)',
                        borderRadius: 'var(--yuzu-card-radius)',
                      }}
                    >
                      <div className="font-semibold truncate">{prob.title}</div>
                      <div className="text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                        TL {prob.timeLimitMs}ms · ML {Math.round(prob.memoryLimitKb / 1024)}MB
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'tests' && (
          <div className="h-full overflow-y-auto p-3 space-y-2 text-xs">
            {project.testCases.length === 0 ? (
              <div
                className="p-5 border text-center space-y-2"
                style={{
                  borderColor: 'var(--yuzu-border)',
                  backgroundColor: 'var(--yuzu-bg)',
                  borderRadius: 'var(--yuzu-card-radius)',
                }}
              >
                <div className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>
                  No test cases defined yet.
                </div>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  {ctx.openSampleImport && (
                    <Button
                      size="xs"
                      variant="primary"
                      onClick={() => ctx.openSampleImport?.()}
                    >
                      <FileInput className="w-3 h-3" />
                      Import Samples
                    </Button>
                  )}
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      const id = createId('tc');
                      ctx.updateProject((p) => ({
                        ...p,
                        testCases: [
                          ...p.testCases,
                          { id, name: `Case ${p.testCases.length + 1}`, input: '', expectedOutput: '' },
                        ],
                      }));
                    }}
                  >
                    <Plus className="w-3 h-3" />
                    Add Sample Test Case
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {project.testCases.map((tc, idx) => {
                  const res = project.lastTestResults.find((r) => r.testCaseId === tc.id);
                  const verdict = res?.verdict || 'PENDING';
                  const tone =
                    verdict === 'AC'
                      ? 'ok'
                      : verdict === 'PENDING'
                      ? 'neutral'
                      : verdict === 'TLE'
                      ? 'warn'
                      : 'err';
                  return (
                    <div
                      key={tc.id}
                      className="p-2.5 border space-y-1.5"
                      style={{
                        borderColor: 'var(--yuzu-border)',
                        backgroundColor: 'var(--yuzu-bg)',
                        borderRadius: 'var(--yuzu-card-radius)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <StatusIndicator tone={tone} label={verdict} />
                          <span className="font-semibold truncate">{tc.name}</span>
                          {res && (
                            <span className="font-mono text-[10px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                              {res.executionTimeMs}ms · {res.memoryUsageKb}KB
                            </span>
                          )}
                        </div>
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={ctx.isExecuting}
                          onClick={() => void ctx.runAllTestCases(idx + 1)}
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Run
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                        <div className="p-1.5 border truncate" style={{ borderColor: 'var(--yuzu-border)' }}>
                          <span className="opacity-60">In: </span>
                          {tc.input.replace(/\n/g, ' ↵ ') || '(empty)'}
                        </div>
                        <div className="p-1.5 border truncate" style={{ borderColor: 'var(--yuzu-border)' }}>
                          <span className="opacity-60">Exp: </span>
                          {tc.expectedOutput.replace(/\n/g, ' ↵ ') || '(empty)'}
                        </div>
                      </div>
                      {res && res.verdict !== 'AC' && (
                        <div
                          className="p-1.5 border font-mono text-[11px] truncate"
                          style={{
                            borderColor: 'var(--yuzu-red)',
                            backgroundColor: 'var(--yuzu-red-soft)',
                            color: 'var(--yuzu-red)',
                          }}
                        >
                          Actual: {(res.actualOutput || res.compileOutput || res.stderr || '').replace(/\n/g, ' ↵ ') || '(empty)'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="h-full overflow-y-auto p-3 space-y-2 text-xs">
            {logScope === 'executions' ? (
              project.executionHistory.length === 0 ? (
                <div
                  className="p-5 border text-center"
                  style={{
                    borderColor: 'var(--yuzu-border)',
                    backgroundColor: 'var(--yuzu-bg)',
                    color: 'var(--yuzu-text-muted)',
                    borderRadius: 'var(--yuzu-card-radius)',
                  }}
                >
                  No execution logs recorded yet.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {project.executionHistory.map((rec) => (
                    <div
                      key={rec.id}
                      className="px-3 py-2 border flex items-center justify-between gap-3"
                      style={{
                        borderColor: 'var(--yuzu-border)',
                        backgroundColor: 'var(--yuzu-bg)',
                        borderRadius: 'var(--yuzu-card-radius)',
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <StatusIndicator
                          tone={rec.errorType === 'none' ? 'ok' : 'err'}
                          label={rec.errorType === 'none' ? 'OK' : rec.errorType.toUpperCase()}
                        />
                        <span className="font-mono font-medium truncate">{rec.fileName}</span>
                        <span className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {rec.statusDescription}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums shrink-0" style={{ color: 'var(--yuzu-text-muted)' }}>
                        {rec.executionTimeMs}ms · {rec.memoryUsageKb}KB · {new Date(rec.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Connection Propagation & Workflow Events
                  </span>
                  <Button size="xs" variant="ghost" onClick={ctx.onClearConnectionLogsAndErrors}>
                    <RotateCcw className="w-3 h-3" />
                    Clear
                  </Button>
                </div>
                {ctx.connectionErrors.map((err) => (
                  <div
                    key={err.id}
                    className="p-2 border font-mono text-[11px]"
                    style={{
                      borderColor: 'var(--yuzu-red)',
                      backgroundColor: 'var(--yuzu-red-soft)',
                      color: 'var(--yuzu-red)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    [{err.code}] {err.message}
                  </div>
                ))}
                {ctx.connectionLogs.length === 0 && ctx.connectionErrors.length === 0 ? (
                  <div
                    className="p-4 border text-center"
                    style={{
                      borderColor: 'var(--yuzu-border)',
                      backgroundColor: 'var(--yuzu-bg)',
                      color: 'var(--yuzu-text-muted)',
                      borderRadius: 'var(--yuzu-card-radius)',
                    }}
                  >
                    No workflow signal logs yet. Wire widgets in Connections Studio and run code or trigger a node.
                  </div>
                ) : (
                  ctx.connectionLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="px-3 py-1.5 border flex items-center justify-between gap-2 font-mono text-[11px]"
                      style={{
                        borderColor: 'var(--yuzu-border)',
                        backgroundColor: 'var(--yuzu-bg)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      <span className="truncate">{entry.summary}</span>
                      <StatusIndicator
                        tone={entry.status === 'delivered' ? 'ok' : entry.status === 'error' ? 'err' : 'warn'}
                        label={entry.status.toUpperCase()}
                      />
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
