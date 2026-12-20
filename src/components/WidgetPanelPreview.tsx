import React from 'react';
import {
  ChevronUp,
  GripHorizontal,
  Maximize2,
  Settings2,
  X,
} from 'lucide-react';
import { getCatalogItem, WidgetCatalogItem } from '../data/catalog';
import type { VisualBuilderDocument, VisualNode } from '../extensions/types';
import { CustomWidgetDefinition, WidgetTypeId } from '../types';
import { ExtensionIcon } from './IconResolver';

interface WidgetPanelReplicaProps {
  item: WidgetCatalogItem;
  height?: number;
  interactiveDragPreview?: boolean;
}

interface CustomWidgetPanelReplicaProps {
  def: CustomWidgetDefinition;
  height?: number;
  interactiveDragPreview?: boolean;
}

function PanelChromeShell({
  title,
  icon,
  iconUrl,
  height = 136,
  interactiveDragPreview = false,
  children,
}: {
  title: string;
  icon: string;
  iconUrl?: string;
  height?: number;
  interactiveDragPreview?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      data-widget-drag-preview={interactiveDragPreview ? 'true' : undefined}
      className="w-full overflow-hidden border select-none flex flex-col text-[10px]"
      style={{
        backgroundColor: 'var(--yuzu-surface)',
        borderColor: 'var(--yuzu-hairline)',
        color: 'var(--yuzu-text)',
        height,
        borderRadius: 'var(--yuzu-control-radius)',
        boxShadow: 'var(--yuzu-shadow)',
      }}
    >
      {/* Matching Workspace Panel Header */}
      <div
        className="px-2 h-6 border-b flex items-center justify-between gap-1.5 shrink-0"
        style={{
          backgroundColor: 'var(--yuzu-header-bg)',
          borderColor: 'var(--yuzu-hairline)',
        }}
      >
        <div className="flex items-center gap-1 min-w-0">
          <GripHorizontal
            className="w-2.5 h-2.5 shrink-0 opacity-45"
            aria-hidden="true"
          />
          <span className="w-3 h-3 shrink-0 overflow-hidden inline-flex items-center justify-center">
            <ExtensionIcon
              name={icon}
              iconUrl={iconUrl}
              alt=""
              className="w-3 h-3 shrink-0"
              style={{ color: 'var(--yuzu-accent)' }}
            />
          </span>
          <span className="font-semibold text-[10px] truncate">{title}</span>
        </div>

        <div
          className="flex items-center gap-1 shrink-0 opacity-45"
          style={{ color: 'var(--yuzu-text-muted)' }}
          aria-hidden="true"
        >
          <ChevronUp className="w-2.5 h-2.5" />
          <Maximize2 className="w-2.5 h-2.5" />
          <Settings2 className="w-2.5 h-2.5" />
          <X className="w-2.5 h-2.5" />
        </div>
      </div>

      {/* Matching Widget Body */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {children}
      </div>
    </div>
  );
}

function renderBuiltInBody(type: WidgetTypeId): React.ReactNode {
  switch (type) {
    case 'code-editor':
      return (
        <div className="flex-1 flex flex-col min-h-0" style={{ backgroundColor: 'var(--yuzu-editor-bg)' }}>
          <div
            className="px-2 h-5 border-b flex items-center gap-2 text-[9px] shrink-0"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <span
              className="font-mono font-semibold h-full flex items-center border-b-2"
              style={{ borderColor: 'var(--yuzu-accent)', color: 'var(--yuzu-text)' }}
            >
              main.cpp
            </span>
            <span className="font-mono" style={{ color: 'var(--yuzu-text-subtle)' }}>
              utils.hpp
            </span>
          </div>
          <div className="flex-1 p-1.5 font-mono text-[9px] leading-tight overflow-hidden space-y-0.5">
            <div className="flex gap-2">
              <span className="w-3 text-right tabular-nums opacity-40">1</span>
              <span style={{ color: 'var(--yuzu-syntax-comment)' }}>#include &lt;bits/stdc++.h&gt;</span>
            </div>
            <div className="flex gap-2">
              <span className="w-3 text-right tabular-nums opacity-40">2</span>
              <span>
                <span style={{ color: 'var(--yuzu-syntax-keyword)' }}>int</span>{' '}
                <span style={{ color: 'var(--yuzu-syntax-function)' }}>main</span>() &#123;
              </span>
            </div>
            <div className="flex gap-2">
              <span className="w-3 text-right tabular-nums opacity-40">3</span>
              <span className="pl-2">
                <span style={{ color: 'var(--yuzu-syntax-keyword)' }}>int</span>{' '}
                <span style={{ color: 'var(--yuzu-syntax-variable)' }}>n</span> = 42;
              </span>
            </div>
            <div className="flex gap-2">
              <span className="w-3 text-right tabular-nums opacity-40">4</span>
              <span className="pl-2">
                cout &lt;&lt; <span style={{ color: 'var(--yuzu-syntax-string)' }}>"AC\n"</span>;
              </span>
            </div>
          </div>
          <div
            className="h-5 px-2 border-t flex items-center justify-between text-[8.5px] font-mono shrink-0"
            style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            <span>Stdin: 5 10</span>
            <span style={{ color: 'var(--yuzu-green)' }}>Stdout: 15</span>
          </div>
        </div>
      );

    case 'file-explorer':
      return (
        <div className="flex-1 p-1.5 flex flex-col gap-1 font-mono text-[9px]">
          <div className="flex items-center justify-between px-1 text-[8.5px] font-sans" style={{ color: 'var(--yuzu-text-subtle)' }}>
            <span>WORKSPACE FILES</span>
            <span>+</span>
          </div>
          <div
            className="px-1.5 py-1 flex items-center justify-between rounded-[var(--yuzu-control-radius)] font-semibold"
            style={{ backgroundColor: 'var(--yuzu-accent-soft)', color: 'var(--yuzu-text)' }}
          >
            <span>main.cpp</span>
            <span className="text-[8px]" style={{ color: 'var(--yuzu-accent)' }}>active</span>
          </div>
          <div className="px-1.5 py-0.5 truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
            solution.hpp
          </div>
          <div className="px-1.5 py-0.5 truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
            generator.cpp
          </div>
        </div>
      );

    case 'global-search':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1.5 text-[9px]">
          <div
            className="px-2 py-1 border flex items-center justify-between rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <span className="font-mono">solve(</span>
            <span className="font-mono text-[8px]" style={{ color: 'var(--yuzu-accent)' }}>Aa .*</span>
          </div>
          <div className="font-mono space-y-1 text-[8.5px]">
            <div className="truncate font-semibold" style={{ color: 'var(--yuzu-text-muted)' }}>
              main.cpp (2)
            </div>
            <div className="pl-2 truncate">
              <span className="tabular-nums opacity-55 mr-1">14:</span>
              <span>int solve(int n)</span>
            </div>
            <div className="pl-2 truncate">
              <span className="tabular-nums opacity-55 mr-1">29:</span>
              <span>cout &lt;&lt; solve(n);</span>
            </div>
          </div>
        </div>
      );

    case 'code-outline':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 font-mono text-[9px]">
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--yuzu-syntax-keyword)' }}>struct DSU</span>
            <span className="tabular-nums opacity-50">:4</span>
          </div>
          <div className="pl-2.5 flex items-center justify-between" style={{ color: 'var(--yuzu-text-muted)' }}>
            <span>fn find(int x)</span>
            <span className="tabular-nums opacity-50">:8</span>
          </div>
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--yuzu-syntax-function)' }}>fn solve()</span>
            <span className="tabular-nums opacity-50">:18</span>
          </div>
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--yuzu-syntax-function)' }}>fn main()</span>
            <span className="tabular-nums opacity-50">:31</span>
          </div>
        </div>
      );

    case 'diff-viewer':
      return (
        <div className="flex-1 flex flex-col font-mono text-[8.5px]">
          <div
            className="px-2 py-1 border-b flex items-center justify-between"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            <span>main.cpp</span>
            <span>backup.cpp</span>
          </div>
          <div className="flex-1 p-1.5 space-y-0.5">
            <div className="px-1 opacity-75">  long long n;</div>
            <div className="px-1" style={{ backgroundColor: 'var(--yuzu-red-soft)', color: 'var(--yuzu-red)' }}>
              - int sum = 0;
            </div>
            <div className="px-1" style={{ backgroundColor: 'var(--yuzu-green-soft)', color: 'var(--yuzu-green)' }}>
              + long long sum = 0;
            </div>
            <div className="px-1 opacity-75">  cin &gt;&gt; n;</div>
          </div>
        </div>
      );

    case 'code-snippets':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1.5 text-[9px]">
          {[
            { name: 'Fast I/O Boilerplate', tag: 'fastio' },
            { name: 'chmin / chmax', tag: 'dp' },
            { name: 'ModInt 998244353', tag: 'math' },
          ].map((s) => (
            <div
              key={s.name}
              className="px-2 py-1 border flex items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <span className="truncate font-medium">{s.name}</span>
              <span className="font-mono text-[8px] shrink-0" style={{ color: 'var(--yuzu-accent)' }}>
                {s.tag}
              </span>
            </div>
          ))}
        </div>
      );

    case 'algorithm-templates':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1.5 text-[9px]">
          {[
            { title: 'Disjoint Set Union (DSU)', cx: 'O(α(N))' },
            { title: 'Iterative Segment Tree', cx: 'O(log N)' },
            { title: "Dijkstra's Shortest Path", cx: 'O(E log V)' },
          ].map((a) => (
            <div
              key={a.title}
              className="px-2 py-1 border flex items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <span className="truncate font-medium">{a.title}</span>
              <span className="font-mono text-[8px] shrink-0" style={{ color: 'var(--yuzu-green)' }}>
                {a.cx}
              </span>
            </div>
          ))}
        </div>
      );

    case 'terminal':
      return (
        <div
          className="flex-1 p-2 font-mono text-[9px] leading-snug flex flex-col justify-between"
          style={{ backgroundColor: 'var(--yuzu-terminal-bg)', color: 'var(--yuzu-terminal-text)' }}
        >
          <div className="space-y-0.5">
            <div>
              <span style={{ color: 'var(--yuzu-accent)' }}>$</span> yuzu run 3 5
            </div>
            <div className="opacity-90">8</div>
            <div style={{ color: 'var(--yuzu-green)' }}>✓ Exit 0 · 14ms · 3.1MB</div>
          </div>
          <div className="opacity-65 border-t border-white/10 pt-1">$ _</div>
        </div>
      );

    case 'stdin-input':
      return (
        <div className="flex-1 flex flex-col">
          <div
            className="px-2 py-1 border-b flex items-center justify-between text-[8.5px]"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            <span>Standard Input</span>
            <span>2 lines</span>
          </div>
          <div className="flex-1 p-2 font-mono text-[9px] leading-relaxed" style={{ backgroundColor: 'var(--yuzu-editor-bg)' }}>
            <div>5</div>
            <div>1 4 2 8 3</div>
          </div>
        </div>
      );

    case 'stdout-output':
      return (
        <div className="flex-1 flex flex-col">
          <div
            className="px-2 py-1 border-b flex items-center justify-between text-[8.5px]"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <span style={{ color: 'var(--yuzu-green)' }}>Accepted · Exit 0</span>
            <span className="tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>12 bytes</span>
          </div>
          <div className="flex-1 p-2 font-mono text-[9px] leading-relaxed" style={{ backgroundColor: 'var(--yuzu-editor-bg)' }}>
            <div>18</div>
            <div>YES</div>
          </div>
        </div>
      );

    case 'compiler-settings':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1.5 text-[9px]">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <div className="text-[8px]" style={{ color: 'var(--yuzu-text-subtle)' }}>Standard</div>
              <div className="font-semibold">C++20</div>
            </div>
            <div className="px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <div className="text-[8px]" style={{ color: 'var(--yuzu-text-subtle)' }}>Timeout</div>
              <div className="font-semibold tabular-nums">2.0s</div>
            </div>
          </div>
          <div className="px-2 py-1 border font-mono text-[8.5px] rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
            -O2 -Wall -Wextra
          </div>
        </div>
      );

    case 'execution-history':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          {[
            { status: 'OK', file: 'main.cpp', ms: '14ms', tone: 'var(--yuzu-green)' },
            { status: 'OK', file: 'main.cpp', ms: '18ms', tone: 'var(--yuzu-green)' },
            { status: 'CE', file: 'test.cpp', ms: '0ms', tone: 'var(--yuzu-red)' },
          ].map((row, idx) => (
            <div
              key={idx}
              className="px-2 py-1 border flex items-center justify-between rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <span className="font-semibold" style={{ color: row.tone }}>{row.status}</span>
              <span className="font-mono truncate">{row.file}</span>
              <span className="font-mono tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>{row.ms}</span>
            </div>
          ))}
        </div>
      );

    case 'runtime-memory':
      return (
        <div className="flex-1 p-2 flex flex-col justify-center gap-2 text-[9px]">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="p-1.5 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <div className="text-[8px]" style={{ color: 'var(--yuzu-text-subtle)' }}>Runtime</div>
              <div className="font-mono font-bold text-[11px] tabular-nums">14 ms</div>
            </div>
            <div className="p-1.5 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <div className="text-[8px]" style={{ color: 'var(--yuzu-text-subtle)' }}>Memory</div>
              <div className="font-mono font-bold text-[11px] tabular-nums">3.2 MB</div>
            </div>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}>
            <div className="h-full w-1/4" style={{ backgroundColor: 'var(--yuzu-green)' }} />
          </div>
        </div>
      );

    case 'debug-information':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 font-mono text-[8.5px]">
          <div className="px-1.5 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-warning-soft)', borderColor: 'var(--yuzu-warning)', color: 'var(--yuzu-text)' }}>
            main.cpp:12:9 warning: unused &apos;tmp&apos;
          </div>
          <div className="px-1.5 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
            g++ -std=c++20 -O2 · Exit 0
          </div>
        </div>
      );

    case 'test-runner-suite':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1.5 text-[9px]">
          <div className="flex items-center justify-between gap-1">
            <span
              className="px-1.5 py-0.5 font-mono font-bold rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-green-soft)', color: 'var(--yuzu-green)' }}
            >
              AC · 2/2
            </span>
            <span className="font-mono text-[8px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
              14ms · 3.1MB
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1 flex-1">
            <div className="border p-1 font-mono text-[8px] rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <div>● Sample 1</div>
              <div>● Sample 2</div>
            </div>
            <div className="border p-1 font-mono text-[8px] rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <div style={{ color: 'var(--yuzu-green)' }}>Exp: 5</div>
              <div>Act: 5</div>
            </div>
          </div>
        </div>
      );

    case 'test-case-manager':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          <div className="flex items-center justify-between pb-0.5">
            <span className="font-semibold">3 Cases</span>
            <span className="px-1.5 py-0.5 font-semibold rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)', fontSize: 8 }}>
              Run All
            </span>
          </div>
          {[
            'Sample 1 · 2 3 → 5',
            'Sample 2 · 10 20 → 30',
          ].map((c) => (
            <div
              key={c}
              className="px-2 py-1 border font-mono truncate rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
            >
              {c}
            </div>
          ))}
        </div>
      );

    case 'test-results':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px] font-mono">
          {[
            { name: 'Case #1', v: 'AC', time: '12ms', bg: 'var(--yuzu-green-soft)', fg: 'var(--yuzu-green)' },
            { name: 'Case #2', v: 'AC', time: '14ms', bg: 'var(--yuzu-green-soft)', fg: 'var(--yuzu-green)' },
            { name: 'Case #3', v: 'WA', time: '15ms', bg: 'var(--yuzu-red-soft)', fg: 'var(--yuzu-red)' },
          ].map((r) => (
            <div
              key={r.name}
              className="px-2 py-0.5 border flex items-center justify-between rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <span>{r.name}</span>
              <span className="px-1 font-semibold rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: r.bg, color: r.fg }}>
                {r.v}
              </span>
              <span className="tabular-nums opacity-70">{r.time}</span>
            </div>
          ))}
        </div>
      );

    case 'verdict':
      return (
        <div className="flex-1 p-2 flex flex-col items-center justify-center gap-1.5 text-center">
          <div
            className="px-3 py-1 font-display font-bold text-sm tracking-wide border rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-green-soft)', borderColor: 'var(--yuzu-green)', color: 'var(--yuzu-green)' }}
          >
            AC · Accepted
          </div>
          <div className="font-mono text-[9px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
            3 / 3 Passed · Max 14ms
          </div>
        </div>
      );

    case 'output-diff':
      return (
        <div className="flex-1 p-1.5 grid grid-cols-2 gap-1 font-mono text-[8.5px]">
          <div className="p-1.5 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <div className="text-[8px] font-sans mb-1" style={{ color: 'var(--yuzu-text-subtle)' }}>Expected</div>
            <div>42</div>
            <div style={{ backgroundColor: 'var(--yuzu-green-soft)', color: 'var(--yuzu-green)' }}>19</div>
          </div>
          <div className="p-1.5 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <div className="text-[8px] font-sans mb-1" style={{ color: 'var(--yuzu-text-subtle)' }}>Actual</div>
            <div>42</div>
            <div style={{ backgroundColor: 'var(--yuzu-red-soft)', color: 'var(--yuzu-red)' }}>20</div>
          </div>
        </div>
      );

    case 'random-test':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1.5 text-[9px]">
          <div className="flex items-center justify-between">
            <span className="px-1.5 py-0.5 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              Array (N=6)
            </span>
            <span className="px-1.5 py-0.5 font-semibold rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)', fontSize: 8 }}>
              Generate
            </span>
          </div>
          <div className="flex-1 p-1.5 border font-mono text-[8.5px] rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
            <div>6</div>
            <div>4 17 9 25 2 11</div>
          </div>
        </div>
      );

    case 'stress-test':
      return (
        <div className="flex-1 p-2 flex flex-col justify-between text-[9px]">
          <div className="flex items-center justify-between font-mono text-[8.5px]">
            <span>main.cpp vs brute.cpp</span>
            <span className="tabular-nums" style={{ color: 'var(--yuzu-green)' }}>42 / 100</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}>
            <div className="h-full w-2/5" style={{ backgroundColor: 'var(--yuzu-accent)' }} />
          </div>
          <div className="px-2 py-1 border font-mono text-[8.5px] rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
            All 42 trials matched so far
          </div>
        </div>
      );

    case 'problem-manager':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          <div
            className="px-2 py-1 border flex items-center justify-between rounded-[var(--yuzu-control-radius)] font-semibold"
            style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-accent)' }}
          >
            <span className="truncate">A · Two Sum</span>
            <span className="font-mono text-[8px] tabular-nums">2000ms</span>
          </div>
          <div
            className="px-2 py-1 border flex items-center justify-between rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            <span className="truncate">B · Shortest Path</span>
            <span className="font-mono text-[8px] tabular-nums">2000ms</span>
          </div>
        </div>
      );

    case 'ai-assistant':
      return (
        <div className="flex-1 p-2 flex flex-col justify-between gap-1.5 text-[9px]">
          <div className="flex gap-1">
            {['Explain', 'Debug', 'Optimize'].map((a) => (
              <span
                key={a}
                className="px-1.5 py-0.5 border text-[8px] rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
              >
                {a}
              </span>
            ))}
          </div>
          <div
            className="p-1.5 border text-[8.5px] leading-snug rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            <>Use <span className="font-mono" style={{ color: 'var(--yuzu-accent)' }}>long long</span> to avoid 32-bit overflow in prefix sums.</>
          </div>
          <div
            className="px-2 py-1 border text-[8.5px] rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}
          >
            Ask about your C++ code...
          </div>
        </div>
      );

    case 'git-client':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          <div className="flex items-center justify-between text-[8.5px]">
            <span className="font-mono font-semibold" style={{ color: 'var(--yuzu-accent)' }}>
              branch: main
            </span>
            <span style={{ color: 'var(--yuzu-text-muted)' }}>2 changes</span>
          </div>
          <div className="px-2 py-0.5 border font-mono text-[8.5px] flex items-center justify-between rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <span>main.cpp</span>
            <span style={{ color: 'var(--yuzu-warning)' }}>M</span>
          </div>
          <div className="px-2 py-0.5 border font-mono text-[8.5px] flex items-center justify-between rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <span>README.md</span>
            <span style={{ color: 'var(--yuzu-green)' }}>A</span>
          </div>
        </div>
      );

    case 'notepad':
      return (
        <div className="flex-1 p-2 font-mono text-[9px] leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
          <div>- Edge case: N = 0 or 1</div>
          <div>- Check 1e9+7 modulo wrap</div>
          <div>- Complexity: O(N log N)</div>
        </div>
      );

    case 'markdown-editor':
      return (
        <div className="flex-1 flex flex-col">
          <div
            className="px-2 py-0.5 border-b flex gap-2 font-mono text-[8px]"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            <span>H1</span><span>B</span><span>I</span><span>`code`</span>
          </div>
          <div className="flex-1 p-2 font-mono text-[9px] space-y-0.5">
            <div style={{ color: 'var(--yuzu-accent)' }}># Solution Idea</div>
            <div style={{ color: 'var(--yuzu-text-muted)' }}>Sort intervals by end time.</div>
          </div>
        </div>
      );

    case 'markdown-preview':
      return (
        <div className="flex-1 p-2 space-y-1 text-[9px]">
          <div className="font-display font-bold text-[11px] border-b pb-0.5" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            Solution Idea
          </div>
          <div style={{ color: 'var(--yuzu-text-muted)' }}>
            <>Sort intervals in <code className="px-1 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}>O(N log N)</code>.</>
          </div>
        </div>
      );

    case 'todo-list':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          <div className="flex items-center justify-between text-[8px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
            <span>Progress</span>
            <span>2 / 3</span>
          </div>
          <div className="flex items-center gap-1.5 line-through opacity-60">
            <span className="w-2.5 h-2.5 inline-block rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-accent)' }} />
            <span>Parse input bounds</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-border-strong)' }} />
            <span>Run stress test</span>
          </div>
        </div>
      );

    case 'study-notes':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          <div className="font-semibold text-[8.5px]" style={{ color: 'var(--yuzu-accent)' }}>
            Topic: Graph Theory
          </div>
          <div
            className="flex-1 p-1.5 border rounded-[var(--yuzu-control-radius)] text-[8.5px] leading-snug"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            0-1 BFS uses a deque to compute shortest paths in O(V + E).
          </div>
        </div>
      );

    case 'calculator':
      return (
        <div className="flex-1 p-2 flex flex-col justify-between text-[9px]">
          <div
            className="px-2 py-1 border font-mono truncate rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            (1 &lt;&lt; 20) % 998244353
          </div>
          <div className="px-2 py-1 border font-mono font-bold text-right tabular-nums rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-accent)' }}>
            = 1,048,576
          </div>
        </div>
      );

    case 'char-line-counter':
      return (
        <div className="flex-1 p-2 grid grid-cols-2 gap-1.5 text-[8.5px]">
          {[
            { k: 'Chars', v: '412' },
            { k: 'Words', v: '68' },
            { k: 'Lines', v: '24' },
            { k: 'Bytes', v: '412 B' },
          ].map((m) => (
            <div key={m.k} className="px-2 py-1 border flex items-center justify-between rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <span style={{ color: 'var(--yuzu-text-muted)' }}>{m.k}</span>
              <span className="font-mono font-semibold tabular-nums">{m.v}</span>
            </div>
          ))}
        </div>
      );

    case 'color-picker':
      return (
        <div className="flex-1 p-2 flex items-center gap-2 text-[9px]">
          <div className="w-10 h-10 border shrink-0 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-accent)', borderColor: 'var(--yuzu-hairline)' }} />
          <div className="font-mono space-y-0.5 min-w-0 text-[8.5px]">
            <div className="font-semibold">HEX #D97706</div>
            <div style={{ color: 'var(--yuzu-text-muted)' }}>RGB 217, 119, 6</div>
          </div>
        </div>
      );

    case 'clock':
      return (
        <div className="flex-1 p-2 flex flex-col items-center justify-center gap-1">
          <div className="font-mono font-bold text-base tracking-tight tabular-nums">
            14:28:05
          </div>
          <div className="flex items-center gap-2 font-mono text-[8.5px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
            <span>SW 00:12.4</span>
            <span>·</span>
            <span style={{ color: 'var(--yuzu-accent)' }}>25:00</span>
          </div>
        </div>
      );

    case 'unit-converter':
      return (
        <div className="flex-1 p-2 flex flex-col justify-center gap-1.5 font-mono text-[9px] tabular-nums">
          <div className="px-2 py-1 border flex items-center justify-between rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <span>256 MB</span>
            <span style={{ color: 'var(--yuzu-accent)' }}>262,144 KB</span>
          </div>
          <div className="px-2 py-1 border flex items-center justify-between rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <span>Dec 255</span>
            <span style={{ color: 'var(--yuzu-green)' }}>0xFF</span>
          </div>
        </div>
      );

    case 'widget-settings':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1.5 text-[9px]">
          <div className="px-2 py-1 border flex items-center justify-between rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <span>Target: Code Editor</span>
            <span style={{ color: 'var(--yuzu-accent)' }}>Edit</span>
          </div>
          <div className="flex items-center justify-between text-[8.5px]" style={{ color: 'var(--yuzu-text-muted)' }}>
            <span>Header · Opacity</span>
            <span className="font-mono tabular-nums">100%</span>
          </div>
        </div>
      );

    case 'appearance-customization':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1.5 text-[9px]">
          <div className="flex items-center gap-1.5">
            {['var(--yuzu-surface)', 'var(--yuzu-accent-soft)', 'var(--yuzu-green-soft)', 'var(--yuzu-terminal-bg)'].map((bg, i) => (
              <span
                key={i}
                className="w-5 h-5 border rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: bg, borderColor: 'var(--yuzu-hairline)' }}
              />
            ))}
          </div>
          <div className="text-[8.5px]" style={{ color: 'var(--yuzu-text-muted)' }}>
            Border 1px · Radius 0px · Shadow None
          </div>
        </div>
      );

    case 'layout-settings':
      return (
        <div className="flex-1 p-2 flex flex-col justify-between text-[9px]">
          <div className="flex items-center justify-between tabular-nums">
            <span style={{ color: 'var(--yuzu-text-muted)' }}>Grid Gap</span>
            <span className="font-mono">0px</span>
          </div>
          <div className="flex items-center justify-between tabular-nums">
            <span style={{ color: 'var(--yuzu-text-muted)' }}>Row Height</span>
            <span className="font-mono">64px</span>
          </div>
          <div className="px-2 py-0.5 text-center font-semibold rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)', fontSize: 8.5 }}>
            Pack Panels Tightly
          </div>
        </div>
      );

    case 'widget-list':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          {[
            { title: 'Code Editor', span: '12×12' },
            { title: 'File Explorer', span: '6×10' },
            { title: 'Terminal', span: '12×6' },
          ].map((p) => (
            <div key={p.title} className="px-2 py-0.5 border flex items-center justify-between rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <span className="truncate font-medium">{p.title}</span>
              <span className="font-mono text-[8px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>{p.span}</span>
            </div>
          ))}
        </div>
      );

    case 'connection-editor':
    default:
      return (
        <div className="flex-1 p-2 relative overflow-hidden" style={{ backgroundColor: 'var(--yuzu-bg)' }}>
          <svg viewBox="0 0 220 76" className="w-full h-full" aria-hidden="true">
            <path
              d="M 66 24 C 92 24, 88 46, 112 46"
              fill="none"
              stroke="var(--yuzu-accent)"
              strokeWidth="1.8"
            />
            <path
              d="M 156 46 C 174 46, 174 28, 186 28"
              fill="none"
              stroke="var(--yuzu-green)"
              strokeWidth="1.8"
            />
            <rect x="6" y="10" width="60" height="28" rx="0" fill="var(--yuzu-surface)" stroke="var(--yuzu-border-strong)" />
            <text x="36" y="27" textAnchor="middle" fontSize="8" fill="var(--yuzu-text)">Editor</text>
            <rect x="108" y="32" width="52" height="28" rx="0" fill="var(--yuzu-surface)" stroke="var(--yuzu-accent)" />
            <text x="134" y="49" textAnchor="middle" fontSize="8" fill="var(--yuzu-text)">Filter</text>
            <rect x="176" y="14" width="40" height="28" rx="0" fill="var(--yuzu-surface)" stroke="var(--yuzu-green)" />
            <text x="196" y="31" textAnchor="middle" fontSize="8" fill="var(--yuzu-text)">Term</text>
          </svg>
        </div>
      );
  }
}

export function WidgetPanelReplica({
  item,
  height = 136,
  interactiveDragPreview = false,
}: WidgetPanelReplicaProps) {
  const resolvedItem = getCatalogItem(item.type);
  return (
    <PanelChromeShell
      title={resolvedItem.name}
      icon={resolvedItem.icon}
      height={height}
      interactiveDragPreview={interactiveDragPreview}
    >
      {renderBuiltInBody(item.type)}
    </PanelChromeShell>
  );
}

export function CustomWidgetPanelReplica({
  def,
  height = 136,
  interactiveDragPreview = false,
}: CustomWidgetPanelReplicaProps) {
  return (
    <PanelChromeShell
      title={def.name}
      icon={def.icon}
      height={height}
      interactiveDragPreview={interactiveDragPreview}
    >
      {def.template === 'checklist' ? (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          <div className="flex items-center gap-1.5 line-through opacity-60">
            <span className="w-2.5 h-2.5 inline-block rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-accent)' }} />
            <span>Initial item checked</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-border-strong)' }} />
            <span>Add checklist item...</span>
          </div>
        </div>
      ) : def.template === 'snippet-pad' ? (
        <div className="flex-1 flex flex-col" style={{ backgroundColor: 'var(--yuzu-editor-bg)' }}>
          <div
            className="px-2 py-0.5 border-b flex items-center justify-between text-[8px]"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <span style={{ color: 'var(--yuzu-text-muted)' }}>Snippet Pad</span>
            <span className="font-semibold" style={{ color: 'var(--yuzu-accent)' }}>Insert</span>
          </div>
          <div className="flex-1 p-2 font-mono text-[8.5px] leading-snug overflow-hidden" style={{ color: 'var(--yuzu-text-muted)' }}>
            {def.defaultContent || 'using ll = long long;\n// Ready to insert'}
          </div>
        </div>
      ) : (
        <div className="flex-1 p-2 font-mono text-[9px] leading-relaxed overflow-hidden" style={{ color: 'var(--yuzu-text-muted)' }}>
          {def.defaultContent || 'Custom interactive workspace note...'}
        </div>
      )}
    </PanelChromeShell>
  );
}

/* ------------------------------------------------------------------ */
/* Extension / Studio Visual Widget IDE Panel Replica                 */
/* ------------------------------------------------------------------ */

function interpolatePreviewText(
  raw: string | undefined,
  state: Record<string, unknown>
): string {
  if (!raw) return '';
  return raw.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, key: string) => {
    const val = state[key];
    if (val === undefined || val === null) return '';
    return String(val);
  });
}

function renderExtensionPreviewNode(
  node: VisualNode,
  state: Record<string, unknown>,
  depth = 0
): React.ReactNode {
  if (node.style?.hidden || depth > 2) return null;
  const p = node.props || {};

  switch (node.type) {
    case 'text': {
      const txt = interpolatePreviewText(p.text ?? node.label, state);
      const isBold =
        node.style?.fontWeight === '700' || node.style?.fontWeight === '600';
      return (
        <div
          key={node.id}
          className={`shrink-0 truncate leading-tight ${isBold ? 'text-[13px] font-semibold' : 'text-[11px]'}`}
          style={{ color: isBold ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)' }}
        >
          {txt}
        </div>
      );
    }

    case 'badge':
      return (
        <span
          key={node.id}
          className="shrink-0 inline-flex items-center px-2 py-0.5 text-[10px] font-semibold border w-fit"
          style={{
            backgroundColor:
              p.tone === 'green'
                ? 'var(--yuzu-green-soft)'
                : p.tone === 'red'
                ? 'var(--yuzu-red-soft)'
                : 'var(--yuzu-accent-soft)',
            borderColor: 'var(--yuzu-hairline)',
            color:
              p.tone === 'green'
                ? 'var(--yuzu-green)'
                : p.tone === 'red'
                ? 'var(--yuzu-red)'
                : 'var(--yuzu-accent)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          {interpolatePreviewText(p.text ?? node.label, state)}
        </span>
      );

    case 'statistic': {
      const val = interpolatePreviewText(p.statValue ?? '0', state);
      const lbl = interpolatePreviewText(p.statLabel ?? node.label, state);
      const delta = interpolatePreviewText(p.statDelta, state);
      return (
        <div
          key={node.id}
          className="shrink-0 px-2.5 py-2 border flex flex-col justify-center gap-0.5"
          style={{
            backgroundColor: 'var(--yuzu-bg)',
            borderColor: 'var(--yuzu-hairline)',
            borderRadius: 'var(--yuzu-control-radius)',
            textAlign: node.style?.textAlign || 'left',
          }}
        >
          {lbl && (
            <div className="text-[10px] uppercase tracking-wider truncate" style={{ color: 'var(--yuzu-text-subtle)' }}>
              {lbl}
            </div>
          )}
          <div className="font-mono font-bold text-[19px] leading-tight tabular-nums truncate" style={{ color: 'var(--yuzu-text)' }}>
            {val}
          </div>
          {delta && (
            <div className="text-[10px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
              {delta}
            </div>
          )}
        </div>
      );
    }

    case 'progress': {
      const rawVal =
        p.stateKey && typeof state[p.stateKey] === 'number'
          ? (state[p.stateKey] as number)
          : p.progressValue ?? 60;
      const max = p.max && p.max > 0 ? p.max : 100;
      const pct = Math.max(0, Math.min(100, Math.round((rawVal / max) * 100)));
      return (
        <div
          key={node.id}
          className="h-2 w-full overflow-hidden shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-surface-alt)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          <div
            className="h-full"
            style={{ width: `${pct}%`, backgroundColor: 'var(--yuzu-accent)' }}
          />
        </div>
      );
    }

    case 'button': {
      const isAccent = p.tone === 'accent';
      return (
        <span
          key={node.id}
          className="inline-flex items-center justify-center px-2 py-1 text-[10.5px] font-semibold border overflow-hidden min-w-0 flex-1 shrink-0"
          style={{
            backgroundColor: isAccent ? 'var(--yuzu-accent)' : 'var(--yuzu-surface-alt)',
            borderColor: isAccent ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
            color: isAccent ? '#111827' : 'var(--yuzu-text)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          <span className="truncate">{interpolatePreviewText(p.text ?? node.label, state)}</span>
        </span>
      );
    }

    case 'input':
    case 'number-input':
    case 'select': {
      const stateVal = p.stateKey ? state[p.stateKey] : undefined;
      const displayVal =
        stateVal !== undefined && stateVal !== ''
          ? String(stateVal)
          : p.placeholder || node.label;
      return (
        <div
          key={node.id}
          className="shrink-0 px-2 py-1 border font-mono text-[11px] truncate"
          style={{
            backgroundColor: 'var(--yuzu-bg)',
            borderColor: 'var(--yuzu-hairline)',
            color: stateVal !== undefined && stateVal !== '' ? 'var(--yuzu-text)' : 'var(--yuzu-text-subtle)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          {displayVal}
        </div>
      );
    }

    case 'textarea': {
      const stateVal = p.stateKey ? state[p.stateKey] : undefined;
      const txt =
        stateVal !== undefined && stateVal !== ''
          ? String(stateVal)
          : p.placeholder || node.label;
      return (
        <div
          key={node.id}
          className="shrink-0 px-2 py-1.5 border text-[10.5px] leading-tight line-clamp-2"
          style={{
            backgroundColor: 'var(--yuzu-bg)',
            borderColor: 'var(--yuzu-hairline)',
            color: 'var(--yuzu-text-muted)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          {txt}
        </div>
      );
    }

    case 'table': {
      const headers = (p.headers || []).slice(0, 3);
      const rows = (p.rows || []).slice(0, 4);
      return (
        <div
          key={node.id}
          className="shrink-0 border overflow-hidden text-[10.5px] font-mono"
          style={{
            borderColor: 'var(--yuzu-hairline)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          {headers.length > 0 && (
            <div
              className="grid gap-1.5 px-2 py-1 font-sans font-semibold border-b"
              style={{
                gridTemplateColumns: `repeat(${headers.length}, minmax(0, 1fr))`,
                backgroundColor: 'var(--yuzu-surface-alt)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text-subtle)',
              }}
            >
              {headers.map((h, i) => (
                <span key={i} className="truncate">{h}</span>
              ))}
            </div>
          )}
          <div className="divide-y" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            {rows.map((r, ri) => (
              <div
                key={ri}
                className="grid gap-1.5 px-2 py-1"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, Math.min(3, r.length))}, minmax(0, 1fr))`,
                  backgroundColor: 'var(--yuzu-bg)',
                  borderColor: 'var(--yuzu-hairline)',
                }}
              >
                {r.slice(0, 3).map((cell, ci) => (
                  <span key={ci} className="truncate" style={{ color: ci === 0 ? 'var(--yuzu-text-muted)' : 'var(--yuzu-text)' }}>
                    {interpolatePreviewText(cell, state)}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'list': {
      const items = (p.items || []).slice(0, 4);
      return (
        <div key={node.id} className="shrink-0 space-y-1 text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
          {items.map((it, i) => (
            <div key={i} className="flex items-center gap-1.5 truncate">
              <span className="w-1.5 h-1.5 shrink-0" style={{ backgroundColor: 'var(--yuzu-accent)' }} />
              <span className="truncate">{interpolatePreviewText(it, state)}</span>
            </div>
          ))}
        </div>
      );
    }

    case 'chart': {
      const vals = (p.chartValues && p.chartValues.length > 0 ? p.chartValues : [30, 55, 42, 80, 64]).slice(0, 6);
      const maxVal = Math.max(1, ...vals);
      return (
        <div
          key={node.id}
          className="shrink-0 flex items-end gap-1.5 h-14 px-2 pt-2 pb-1 border"
          style={{
            backgroundColor: 'var(--yuzu-bg)',
            borderColor: 'var(--yuzu-hairline)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          {vals.map((v, i) => (
            <div
              key={i}
              className="flex-1"
              style={{
                height: `${Math.max(15, Math.round((v / maxVal) * 100))}%`,
                backgroundColor: i === vals.length - 1 ? 'var(--yuzu-accent)' : 'var(--yuzu-accent-soft)',
                borderTop: '1px solid var(--yuzu-accent)',
              }}
            />
          ))}
        </div>
      );
    }

    case 'key-value': {
      const pairs = (p.pairs || []).slice(0, 4);
      return (
        <div key={node.id} className="shrink-0 space-y-1 text-[11px]">
          {pairs.map((pair, i) => (
            <div key={i} className="flex items-center justify-between gap-2">
              <span className="truncate" style={{ color: 'var(--yuzu-text-subtle)' }}>{pair.key}</span>
              <span className="font-mono font-semibold truncate" style={{ color: 'var(--yuzu-text)' }}>
                {interpolatePreviewText(pair.value, state)}
              </span>
            </div>
          ))}
        </div>
      );
    }

    case 'code-display':
    case 'terminal':
      return (
        <div
          key={node.id}
          className="shrink-0 p-2 font-mono text-[10.5px] leading-tight line-clamp-4 border"
          style={{
            backgroundColor: node.type === 'terminal' ? 'var(--yuzu-terminal-bg)' : 'var(--yuzu-editor-bg)',
            color: node.type === 'terminal' ? 'var(--yuzu-terminal-text)' : 'var(--yuzu-text-muted)',
            borderColor: 'var(--yuzu-hairline)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          {p.codeContent || (p.terminalLines || []).join('\n') || '// Code output'}
        </div>
      );

    case 'divider':
      return <div key={node.id} className="h-px w-full shrink-0" style={{ backgroundColor: 'var(--yuzu-hairline)' }} />;

    case 'container':
    case 'vstack':
    case 'stack':
    case 'hstack':
    case 'flex':
    case 'grid':
    case 'scroll-area': {
      const isRow = node.type === 'hstack' || node.style?.direction === 'row';
      const children = node.children || [];
      if (children.length === 0) return null;
      return (
        <div
          key={node.id}
          className={`flex gap-1 ${isRow ? 'flex-row items-center' : 'flex-col'} ${
            node.type === 'container' ? 'p-1.5 border' : ''
          }`}
          style={
            node.type === 'container'
              ? {
                  backgroundColor: 'var(--yuzu-bg)',
                  borderColor: 'var(--yuzu-hairline)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }
              : undefined
          }
        >
          {renderExtensionPreviewNodeList(children, state, depth + 1)}
        </div>
      );
    }

    default:
      return null;
  }
}

function renderExtensionPreviewNodeList(
  nodes: VisualNode[],
  state: Record<string, unknown>,
  depth = 0
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let i = 0;
  while (i < nodes.length) {
    const node = nodes[i];
    // Group consecutive buttons on one compact horizontal row like a real IDE toolbar/widget panel
    if (node.type === 'button') {
      const btnGroup: VisualNode[] = [];
      while (i < nodes.length && nodes[i].type === 'button') {
        btnGroup.push(nodes[i]);
        i += 1;
      }
      out.push(
        <div key={`btns-${btnGroup[0].id}`} className="flex items-center gap-1 shrink-0">
          {btnGroup.slice(0, 3).map((b) => renderExtensionPreviewNode(b, state, depth))}
        </div>
      );
      continue;
    }
    const rendered = renderExtensionPreviewNode(node, state, depth);
    if (rendered) out.push(rendered);
    i += 1;
  }
  return out;
}

interface ExtensionWidgetPanelReplicaProps {
  title: string;
  icon: string;
  iconUrl?: string;
  description?: string;
  visualWidget?: VisualBuilderDocument;
  height?: number;
  interactiveDragPreview?: boolean;
}

export function ExtensionWidgetPanelReplica({
  title,
  icon,
  iconUrl,
  description,
  visualWidget,
  height = 136,
  interactiveDragPreview = false,
}: ExtensionWidgetPanelReplicaProps) {
  const hasNodes = Boolean(visualWidget && visualWidget.nodes && visualWidget.nodes.length > 0);
  const stateMap = visualWidget?.initialState || {};
  const nodes = visualWidget?.nodes || [];

  return (
    <PanelChromeShell
      title={title}
      icon={icon}
      iconUrl={iconUrl}
      height={height}
      interactiveDragPreview={interactiveDragPreview}
    >
      {hasNodes ? (
        (() => {
          const previewScale = height >= 150 ? 0.72 : 0.56;
          const virtualSizePct = `${(100 / previewScale).toFixed(2)}%`;
          return (
            <div className="relative flex-1 min-h-0 overflow-hidden">
              <div
                className="p-2.5 flex flex-col gap-1.5"
                style={{
                  width: virtualSizePct,
                  height: virtualSizePct,
                  transform: `scale(${previewScale})`,
                  transformOrigin: 'top left',
                }}
              >
                {renderExtensionPreviewNodeList(nodes.slice(0, 7), stateMap)}
              </div>
            </div>
          );
        })()
      ) : (
        <div
          className="flex-1 p-2.5 flex flex-col justify-between text-[8.5px]"
          style={{ backgroundColor: 'var(--yuzu-bg)' }}
        >
          <div className="flex items-center gap-2">
            <span
              className="w-6 h-6 border flex items-center justify-center overflow-hidden shrink-0"
              style={{
                backgroundColor: 'var(--yuzu-accent-soft)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <ExtensionIcon name={icon} iconUrl={iconUrl} alt="" className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} />
            </span>
            <span className="font-semibold text-[9.5px] truncate" style={{ color: 'var(--yuzu-text)' }}>
              {title}
            </span>
          </div>
          <p className="line-clamp-3 leading-snug" style={{ color: 'var(--yuzu-text-muted)' }}>
            {description || 'Sandboxed extension widget panel ready to place in your workspace.'}
          </p>
          <div
            className="h-1 w-12"
            style={{ backgroundColor: 'var(--yuzu-accent)', opacity: 0.7 }}
          />
        </div>
      )}
    </PanelChromeShell>
  );
}
