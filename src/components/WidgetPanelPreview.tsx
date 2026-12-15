import React from 'react';
import {
  ChevronUp,
  GripHorizontal,
  Maximize2,
  Settings2,
  X,
} from 'lucide-react';
import { getLocalizedCatalogItem, WidgetCatalogItem } from '../data/catalog';
import { useI18n } from '../i18n';
import { CustomWidgetDefinition, WidgetTypeId } from '../types';
import { IconResolver } from './IconResolver';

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
  height = 136,
  interactiveDragPreview = false,
  children,
}: {
  title: string;
  icon: string;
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
          <IconResolver
            name={icon}
            className="w-3 h-3 shrink-0"
            style={{ color: 'var(--yuzu-accent)' }}
          />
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

function renderBuiltInBody(type: WidgetTypeId, pick: <T>(en: T, ja: T) => T): React.ReactNode {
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
            <span>{pick('WORKSPACE FILES', 'ワークスペースファイル')}</span>
            <span>+</span>
          </div>
          <div
            className="px-1.5 py-1 flex items-center justify-between rounded-[3px] font-semibold"
            style={{ backgroundColor: 'var(--yuzu-accent-soft)', color: 'var(--yuzu-text)' }}
          >
            <span>main.cpp</span>
            <span className="text-[8px]" style={{ color: 'var(--yuzu-accent)' }}>{pick('active', '選択中')}</span>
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
            className="px-2 py-1 border flex items-center justify-between rounded-[3px]"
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
            { name: pick('Fast I/O Boilerplate', '高速入出力テンプレート'), tag: 'fastio' },
            { name: 'chmin / chmax', tag: 'dp' },
            { name: 'ModInt 998244353', tag: 'math' },
          ].map((s) => (
            <div
              key={s.name}
              className="px-2 py-1 border flex items-center justify-between gap-2 rounded-[3px]"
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
            { title: pick('Disjoint Set Union (DSU)', 'Union-Find (DSU)'), cx: 'O(α(N))' },
            { title: pick('Iterative Segment Tree', '非再帰セグメント木'), cx: 'O(log N)' },
            { title: pick("Dijkstra's Shortest Path", 'ダイクストラ法 (最短経路)'), cx: 'O(E log V)' },
          ].map((a) => (
            <div
              key={a.title}
              className="px-2 py-1 border flex items-center justify-between gap-2 rounded-[3px]"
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
            <span>{pick('Standard Input', '標準入力')}</span>
            <span>{pick('2 lines', '2 行')}</span>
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
            <span style={{ color: 'var(--yuzu-green)' }}>{pick('Accepted · Exit 0', '成功 · 終了コード 0')}</span>
            <span className="tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>{pick('12 bytes', '12 バイト')}</span>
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
            <div className="px-2 py-1 border rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <div className="text-[8px]" style={{ color: 'var(--yuzu-text-subtle)' }}>{pick('Standard', '規格')}</div>
              <div className="font-semibold">C++20</div>
            </div>
            <div className="px-2 py-1 border rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <div className="text-[8px]" style={{ color: 'var(--yuzu-text-subtle)' }}>{pick('Timeout', 'タイムアウト')}</div>
              <div className="font-semibold tabular-nums">2.0s</div>
            </div>
          </div>
          <div className="px-2 py-1 border font-mono text-[8.5px] rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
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
              className="px-2 py-1 border flex items-center justify-between rounded-[3px]"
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
            <div className="p-1.5 border rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <div className="text-[8px]" style={{ color: 'var(--yuzu-text-subtle)' }}>{pick('Runtime', '実行時間')}</div>
              <div className="font-mono font-bold text-[11px] tabular-nums">14 ms</div>
            </div>
            <div className="p-1.5 border rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <div className="text-[8px]" style={{ color: 'var(--yuzu-text-subtle)' }}>{pick('Memory', 'メモリ')}</div>
              <div className="font-mono font-bold text-[11px] tabular-nums">3.2 MB</div>
            </div>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}>
            <div className="h-full w-1/4" style={{ backgroundColor: 'var(--yuzu-green)' }} />
          </div>
        </div>
      );

    case 'debug-information':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 font-mono text-[8.5px]">
          <div className="px-1.5 py-1 border rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-warning-soft)', borderColor: 'var(--yuzu-warning)', color: 'var(--yuzu-text)' }}>
            main.cpp:12:9 warning: unused &apos;tmp&apos;
          </div>
          <div className="px-1.5 py-1 border rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
            g++ -std=c++20 -O2 · Exit 0
          </div>
        </div>
      );

    case 'test-case-manager':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          <div className="flex items-center justify-between pb-0.5">
            <span className="font-semibold">{pick('3 Cases', '3 件のケース')}</span>
            <span className="px-1.5 py-0.5 font-semibold rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)', fontSize: 8 }}>
              {pick('Run All', 'すべて実行')}
            </span>
          </div>
          {[
            pick('Sample 1 · 2 3 → 5', 'サンプル 1 · 2 3 → 5'),
            pick('Sample 2 · 10 20 → 30', 'サンプル 2 · 10 20 → 30'),
          ].map((c) => (
            <div
              key={c}
              className="px-2 py-1 border font-mono truncate rounded-[3px]"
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
            { name: pick('Case #1', 'ケース #1'), v: 'AC', time: '12ms', bg: 'var(--yuzu-green-soft)', fg: 'var(--yuzu-green)' },
            { name: pick('Case #2', 'ケース #2'), v: 'AC', time: '14ms', bg: 'var(--yuzu-green-soft)', fg: 'var(--yuzu-green)' },
            { name: pick('Case #3', 'ケース #3'), v: 'WA', time: '15ms', bg: 'var(--yuzu-red-soft)', fg: 'var(--yuzu-red)' },
          ].map((r) => (
            <div
              key={r.name}
              className="px-2 py-0.5 border flex items-center justify-between rounded-[3px]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <span>{r.name}</span>
              <span className="px-1 font-semibold rounded-[2px]" style={{ backgroundColor: r.bg, color: r.fg }}>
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
            className="px-3 py-1 font-display font-bold text-sm tracking-wide border rounded-[4px]"
            style={{ backgroundColor: 'var(--yuzu-green-soft)', borderColor: 'var(--yuzu-green)', color: 'var(--yuzu-green)' }}
          >
            {pick('AC · Accepted', 'AC · 正解')}
          </div>
          <div className="font-mono text-[9px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
            {pick('3 / 3 Passed · Max 14ms', '3 / 3 通過 · 最大 14ms')}
          </div>
        </div>
      );

    case 'output-diff':
      return (
        <div className="flex-1 p-1.5 grid grid-cols-2 gap-1 font-mono text-[8.5px]">
          <div className="p-1.5 border rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <div className="text-[8px] font-sans mb-1" style={{ color: 'var(--yuzu-text-subtle)' }}>{pick('Expected', '期待出力')}</div>
            <div>42</div>
            <div style={{ backgroundColor: 'var(--yuzu-green-soft)', color: 'var(--yuzu-green)' }}>19</div>
          </div>
          <div className="p-1.5 border rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <div className="text-[8px] font-sans mb-1" style={{ color: 'var(--yuzu-text-subtle)' }}>{pick('Actual', '実出力')}</div>
            <div>42</div>
            <div style={{ backgroundColor: 'var(--yuzu-red-soft)', color: 'var(--yuzu-red)' }}>20</div>
          </div>
        </div>
      );

    case 'random-test':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1.5 text-[9px]">
          <div className="flex items-center justify-between">
            <span className="px-1.5 py-0.5 border rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              {pick('Array (N=6)', '配列 (N=6)')}
            </span>
            <span className="px-1.5 py-0.5 font-semibold rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)', fontSize: 8 }}>
              {pick('Generate', '生成')}
            </span>
          </div>
          <div className="flex-1 p-1.5 border font-mono text-[8.5px] rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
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
          <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}>
            <div className="h-full w-2/5" style={{ backgroundColor: 'var(--yuzu-accent)' }} />
          </div>
          <div className="px-2 py-1 border font-mono text-[8.5px] rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
            {pick('All 42 trials matched so far', 'これまで 42 回の試行がすべて一致')}
          </div>
        </div>
      );

    case 'problem-manager':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          <div
            className="px-2 py-1 border flex items-center justify-between rounded-[3px] font-semibold"
            style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-accent)' }}
          >
            <span className="truncate">A · Two Sum</span>
            <span className="font-mono text-[8px] tabular-nums">2000ms</span>
          </div>
          <div
            className="px-2 py-1 border flex items-center justify-between rounded-[3px]"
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
            {[
              pick('Explain', '解説'),
              pick('Debug', 'デバッグ'),
              pick('Optimize', '最適化'),
            ].map((a) => (
              <span
                key={a}
                className="px-1.5 py-0.5 border text-[8px] rounded-[3px]"
                style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
              >
                {a}
              </span>
            ))}
          </div>
          <div
            className="p-1.5 border text-[8.5px] leading-snug rounded-[4px]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            {pick(
              <>Use <span className="font-mono" style={{ color: 'var(--yuzu-accent)' }}>long long</span> to avoid 32-bit overflow in prefix sums.</>,
              <>累積和での 32bit オーバーフローを防ぐため <span className="font-mono" style={{ color: 'var(--yuzu-accent)' }}>long long</span> を使用してください。</>
            )}
          </div>
          <div
            className="px-2 py-1 border text-[8.5px] rounded-[3px]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}
          >
            {pick('Ask about your C++ code...', 'C++ コードについて質問...')}
          </div>
        </div>
      );

    case 'git-client':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          <div className="flex items-center justify-between text-[8.5px]">
            <span className="font-mono font-semibold" style={{ color: 'var(--yuzu-accent)' }}>
              {pick('branch: main', 'ブランチ: main')}
            </span>
            <span style={{ color: 'var(--yuzu-text-muted)' }}>{pick('2 changes', '2 件の変更')}</span>
          </div>
          <div className="px-2 py-0.5 border font-mono text-[8.5px] flex items-center justify-between rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <span>main.cpp</span>
            <span style={{ color: 'var(--yuzu-warning)' }}>M</span>
          </div>
          <div className="px-2 py-0.5 border font-mono text-[8.5px] flex items-center justify-between rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <span>README.md</span>
            <span style={{ color: 'var(--yuzu-green)' }}>A</span>
          </div>
        </div>
      );

    case 'notepad':
      return (
        <div className="flex-1 p-2 font-mono text-[9px] leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
          <div>{pick('- Edge case: N = 0 or 1', '- コーナーケース: N = 0 または 1')}</div>
          <div>{pick('- Check 1e9+7 modulo wrap', '- 1e9+7 の余り計算を確認')}</div>
          <div>{pick('- Complexity: O(N log N)', '- 計算量: O(N log N)')}</div>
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
            <div style={{ color: 'var(--yuzu-accent)' }}>{pick('# Solution Idea', '# 解法メモ')}</div>
            <div style={{ color: 'var(--yuzu-text-muted)' }}>{pick('Sort intervals by end time.', '区間を終了時刻順にソート。')}</div>
          </div>
        </div>
      );

    case 'markdown-preview':
      return (
        <div className="flex-1 p-2 space-y-1 text-[9px]">
          <div className="font-display font-bold text-[11px] border-b pb-0.5" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            {pick('Solution Idea', '解法メモ')}
          </div>
          <div style={{ color: 'var(--yuzu-text-muted)' }}>
            {pick(
              <>Sort intervals in <code className="px-1 rounded-[2px]" style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}>O(N log N)</code>.</>,
              <>区間を <code className="px-1 rounded-[2px]" style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}>O(N log N)</code> でソート。</>
            )}
          </div>
        </div>
      );

    case 'todo-list':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          <div className="flex items-center justify-between text-[8px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
            <span>{pick('Progress', '進捗')}</span>
            <span>2 / 3</span>
          </div>
          <div className="flex items-center gap-1.5 line-through opacity-60">
            <span className="w-2.5 h-2.5 inline-block rounded-[2px]" style={{ backgroundColor: 'var(--yuzu-accent)' }} />
            <span>{pick('Parse input bounds', '入力制約のチェック')}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block border rounded-[2px]" style={{ borderColor: 'var(--yuzu-border-strong)' }} />
            <span>{pick('Run stress test', 'ストレステストを実行')}</span>
          </div>
        </div>
      );

    case 'study-notes':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          <div className="font-semibold text-[8.5px]" style={{ color: 'var(--yuzu-accent)' }}>
            {pick('Topic: Graph Theory', 'トピック: グラフ理論')}
          </div>
          <div
            className="flex-1 p-1.5 border rounded-[3px] text-[8.5px] leading-snug"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            {pick(
              '0-1 BFS uses a deque to compute shortest paths in O(V + E).',
              '0-1 BFS は deque を使って最短経路を O(V + E) で計算します。'
            )}
          </div>
        </div>
      );

    case 'calculator':
      return (
        <div className="flex-1 p-2 flex flex-col justify-between text-[9px]">
          <div
            className="px-2 py-1 border font-mono truncate rounded-[3px]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            (1 &lt;&lt; 20) % 998244353
          </div>
          <div className="px-2 py-1 border font-mono font-bold text-right tabular-nums rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-accent)' }}>
            = 1,048,576
          </div>
        </div>
      );

    case 'char-line-counter':
      return (
        <div className="flex-1 p-2 grid grid-cols-2 gap-1.5 text-[8.5px]">
          {[
            { k: pick('Chars', '文字数'), v: '412' },
            { k: pick('Words', '単語数'), v: '68' },
            { k: pick('Lines', '行数'), v: '24' },
            { k: pick('Bytes', 'バイト'), v: '412 B' },
          ].map((m) => (
            <div key={m.k} className="px-2 py-1 border flex items-center justify-between rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <span style={{ color: 'var(--yuzu-text-muted)' }}>{m.k}</span>
              <span className="font-mono font-semibold tabular-nums">{m.v}</span>
            </div>
          ))}
        </div>
      );

    case 'color-picker':
      return (
        <div className="flex-1 p-2 flex items-center gap-2 text-[9px]">
          <div className="w-10 h-10 border shrink-0 rounded-[4px]" style={{ backgroundColor: 'var(--yuzu-accent)', borderColor: 'var(--yuzu-hairline)' }} />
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
          <div className="px-2 py-1 border flex items-center justify-between rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <span>256 MB</span>
            <span style={{ color: 'var(--yuzu-accent)' }}>262,144 KB</span>
          </div>
          <div className="px-2 py-1 border flex items-center justify-between rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <span>Dec 255</span>
            <span style={{ color: 'var(--yuzu-green)' }}>0xFF</span>
          </div>
        </div>
      );

    case 'widget-settings':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1.5 text-[9px]">
          <div className="px-2 py-1 border flex items-center justify-between rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            <span>{pick('Target: Code Editor', '対象: コードエディタ')}</span>
            <span style={{ color: 'var(--yuzu-accent)' }}>{pick('Edit', '編集')}</span>
          </div>
          <div className="flex items-center justify-between text-[8.5px]" style={{ color: 'var(--yuzu-text-muted)' }}>
            <span>{pick('Header · Opacity', 'ヘッダー · 不透明度')}</span>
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
                className="w-5 h-5 border rounded-[3px]"
                style={{ backgroundColor: bg, borderColor: 'var(--yuzu-hairline)' }}
              />
            ))}
          </div>
          <div className="text-[8.5px]" style={{ color: 'var(--yuzu-text-muted)' }}>
            {pick('Border 1px · Radius 0px · Shadow None', '枠線 1px · 角丸 0px · 影 なし')}
          </div>
        </div>
      );

    case 'layout-settings':
      return (
        <div className="flex-1 p-2 flex flex-col justify-between text-[9px]">
          <div className="flex items-center justify-between tabular-nums">
            <span style={{ color: 'var(--yuzu-text-muted)' }}>{pick('Grid Gap', 'グリッド間隔')}</span>
            <span className="font-mono">0px</span>
          </div>
          <div className="flex items-center justify-between tabular-nums">
            <span style={{ color: 'var(--yuzu-text-muted)' }}>{pick('Row Height', '行の高さ')}</span>
            <span className="font-mono">64px</span>
          </div>
          <div className="px-2 py-0.5 text-center font-semibold rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)', fontSize: 8.5 }}>
            {pick('Pack Panels Tightly', 'パネルを詰めて整列')}
          </div>
        </div>
      );

    case 'widget-list':
      return (
        <div className="flex-1 p-2 flex flex-col gap-1 text-[9px]">
          {[
            { title: pick('Code Editor', 'コードエディタ'), span: '12×12' },
            { title: pick('File Explorer', 'ファイルエクスプローラー'), span: '6×10' },
            { title: pick('Terminal', 'ターミナル'), span: '12×6' },
          ].map((p) => (
            <div key={p.title} className="px-2 py-0.5 border flex items-center justify-between rounded-[3px]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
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
            <rect x="6" y="10" width="60" height="28" rx="4" fill="var(--yuzu-surface)" stroke="var(--yuzu-border-strong)" />
            <text x="36" y="27" textAnchor="middle" fontSize="8" fill="var(--yuzu-text)">{pick('Editor', 'エディタ')}</text>
            <rect x="108" y="32" width="52" height="28" rx="4" fill="var(--yuzu-surface)" stroke="var(--yuzu-accent)" />
            <text x="134" y="49" textAnchor="middle" fontSize="8" fill="var(--yuzu-text)">{pick('Filter', 'フィルタ')}</text>
            <rect x="176" y="14" width="40" height="28" rx="4" fill="var(--yuzu-surface)" stroke="var(--yuzu-green)" />
            <text x="196" y="31" textAnchor="middle" fontSize="8" fill="var(--yuzu-text)">{pick('Term', '端末')}</text>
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
  const { lang, pick } = useI18n();
  const localizedItem = getLocalizedCatalogItem(item.type, lang);
  return (
    <PanelChromeShell
      title={localizedItem.name}
      icon={localizedItem.icon}
      height={height}
      interactiveDragPreview={interactiveDragPreview}
    >
      {renderBuiltInBody(item.type, pick)}
    </PanelChromeShell>
  );
}

export function CustomWidgetPanelReplica({
  def,
  height = 136,
  interactiveDragPreview = false,
}: CustomWidgetPanelReplicaProps) {
  const { pick } = useI18n();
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
            <span className="w-2.5 h-2.5 inline-block rounded-[2px]" style={{ backgroundColor: 'var(--yuzu-accent)' }} />
            <span>{pick('Initial item checked', '完了済みの初期項目')}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block border rounded-[2px]" style={{ borderColor: 'var(--yuzu-border-strong)' }} />
            <span>{pick('Add checklist item...', 'チェックリスト項目を追加...')}</span>
          </div>
        </div>
      ) : def.template === 'snippet-pad' ? (
        <div className="flex-1 flex flex-col" style={{ backgroundColor: 'var(--yuzu-editor-bg)' }}>
          <div
            className="px-2 py-0.5 border-b flex items-center justify-between text-[8px]"
            style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <span style={{ color: 'var(--yuzu-text-muted)' }}>{pick('Snippet Pad', 'スニペットパッド')}</span>
            <span className="font-semibold" style={{ color: 'var(--yuzu-accent)' }}>{pick('Insert', '挿入')}</span>
          </div>
          <div className="flex-1 p-2 font-mono text-[8.5px] leading-snug overflow-hidden" style={{ color: 'var(--yuzu-text-muted)' }}>
            {def.defaultContent || pick('using ll = long long;\n// Ready to insert', 'using ll = long long;\n// 挿入準備完了')}
          </div>
        </div>
      ) : (
        <div className="flex-1 p-2 font-mono text-[9px] leading-relaxed overflow-hidden" style={{ color: 'var(--yuzu-text-muted)' }}>
          {def.defaultContent || pick('Custom interactive workspace note...', 'カスタムインタラクティブメモ...')}
        </div>
      )}
    </PanelChromeShell>
  );
}
