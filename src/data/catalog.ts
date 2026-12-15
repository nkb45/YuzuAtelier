import { AiModelId, CodeSnippet, UiLanguage, WidgetCategory, WidgetTypeId } from '../types';

export interface AiModelOption {
  id: AiModelId;
  label: string;
  shortLabel: string;
  description: string;
}

export const AI_MODEL_OPTIONS: AiModelOption[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    shortLabel: '3.5 Flash-Lite',
    description: 'Fast & lightweight Gemini 3.5 model (default).',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    shortLabel: '3.1 Flash-Lite',
    description: 'Low-latency Gemini 3.1 Flash-Lite model.',
  },
  {
    id: 'gemma-4-31b-it',
    label: 'Gemma 4 (31B)',
    shortLabel: 'Gemma 4 31B',
    description: 'Open-weight Gemma 4 31B instruction-tuned model.',
  },
  {
    id: 'gemma-4-26b-a4b-it',
    label: 'Gemma 4 (26B A4B)',
    shortLabel: 'Gemma 4 26B',
    description: 'Open-weight Gemma 4 26B Mixture-of-Experts model.',
  },
];

export interface WidgetCatalogItem {
  type: WidgetTypeId;
  name: string;
  category: Exclude<WidgetCategory, 'Favorites'>;
  description: string;
  icon: string;
  defaultColSpan: number;
  defaultRowSpan: number;
  minColSpan: number;
  minRowSpan: number;
  previewHighlights: string[];
}

export const WIDGET_CATEGORIES: WidgetCategory[] = [
  'Editor & Code',
  'Execution & Development',
  'Competitive Programming',
  'AI & Git',
  'Notes & Documents',
  'Utilities',
  'Widget Management',
  'Favorites',
];

export const WIDGET_CATALOG: WidgetCatalogItem[] = [
  // A. Editor & Code
  {
    type: 'code-editor',
    name: 'Code Editor',
    category: 'Editor & Code',
    description: 'CodeMirror 6 C++ editor with tabs, folding, search/replace, autocomplete, and minimap.',
    icon: 'Code2',
    defaultColSpan: 12,
    defaultRowSpan: 12,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['C++17/20/23 syntax highlight', 'Multi-file tabs & split view', 'Find/Replace & Send to AI'],
  },
  {
    type: 'file-explorer',
    name: 'File Explorer',
    category: 'Editor & Code',
    description: 'Manage project source files with create, rename, delete, sort, and editor launch.',
    icon: 'FolderTree',
    defaultColSpan: 6,
    defaultRowSpan: 10,
    minColSpan: 1,
    minRowSpan: 2,
    previewHighlights: ['Single & Multi-file tree', 'Sort by name or modified', 'Open into any editor'],
  },
  {
    type: 'global-search',
    name: 'Global Search',
    category: 'Editor & Code',
    description: 'Search across all files in your project with Case-Sensitive and Regex filters.',
    icon: 'FileSearch',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Cross-file regex & case match', 'Grouped line matches', 'Click result to jump to line'],
  },
  {
    type: 'code-outline',
    name: 'Code Outline',
    category: 'Editor & Code',
    description: 'Live structural outline of namespaces, structs, classes, and functions in the active file.',
    icon: 'ListTree',
    defaultColSpan: 6,
    defaultRowSpan: 8,
    minColSpan: 1,
    minRowSpan: 2,
    previewHighlights: ['Functions, structs & classes', 'Live line numbers', 'One-click symbol jump'],
  },
  {
    type: 'diff-viewer',
    name: 'Diff Viewer',
    category: 'Editor & Code',
    description: 'Compare any two project files or custom buffers side-by-side with line change highlighting.',
    icon: 'Diff',
    defaultColSpan: 12,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Side-by-side LCS line diff', 'Next / Prev change stepping', 'Copy patch summary'],
  },
  {
    type: 'code-snippets',
    name: 'Code Snippets',
    category: 'Editor & Code',
    description: 'Store reusable C++ snippets with categories/tags and JSON import/export.',
    icon: 'Braces',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Categories, tags & favorites', 'One-click editor insert', 'JSON import / export'],
  },
  {
    type: 'algorithm-templates',
    name: 'Algorithm Templates',
    category: 'Editor & Code',
    description: 'Curated competitive programming C++ templates ready to insert or create as new files.',
    icon: 'BookOpen',
    defaultColSpan: 8,
    defaultRowSpan: 10,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Segment Tree, Dijkstra, DSU', 'Fast I/O & ModInt', 'Insert or copy to file'],
  },

  // B. Execution & Development
  {
    type: 'terminal',
    name: 'Terminal',
    category: 'Execution & Development',
    description: 'Hybrid YuzuCode CLI terminal for running code, managing files, tests, and compiler settings.',
    icon: 'Terminal',
    defaultColSpan: 12,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 1,
    previewHighlights: ['yuzu run / build / test', 'Inline & multiline stdin', 'Command history navigation'],
  },
  {
    type: 'stdin-input',
    name: 'Stdin Input',
    category: 'Execution & Development',
    description: 'Dedicated multi-line standard input editor synchronized with program execution.',
    icon: 'ArrowRightToLine',
    defaultColSpan: 8,
    defaultRowSpan: 6,
    minColSpan: 1,
    minRowSpan: 1,
    previewHighlights: ['Multi-line input buffer', 'Shared across runs', 'Clear & sample paste'],
  },
  {
    type: 'stdout-output',
    name: 'Stdout Output',
    category: 'Execution & Development',
    description: 'View program standard output, status, and errors immediately after execution.',
    icon: 'ArrowLeftFromLine',
    defaultColSpan: 8,
    defaultRowSpan: 6,
    minColSpan: 1,
    minRowSpan: 1,
    previewHighlights: ['Live stdout & stderr view', 'Copy output button', 'Line & byte counts'],
  },
  {
    type: 'compiler-settings',
    name: 'Compiler Settings',
    category: 'Execution & Development',
    description: 'Configure C++17/20/23 standard, optimization flags, warnings, and resource limits.',
    icon: 'SlidersHorizontal',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['C++17 / C++20 / C++23', 'Compiler flags (-O2, -Wall)', 'Custom time & memory limits'],
  },
  {
    type: 'execution-history',
    name: 'Execution History',
    category: 'Execution & Development',
    description: 'Inspect past compile and run records, inspect outputs, and re-run with one click.',
    icon: 'History',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 1,
    previewHighlights: ['Chronological run log', 'Inspect stdout & stderr', 'One-click re-run'],
  },
  {
    type: 'runtime-memory',
    name: 'Runtime & Memory',
    category: 'Execution & Development',
    description: 'Monitor execution time, memory footprint, exit code, and configured OnlineCompiler.io limits.',
    icon: 'Gauge',
    defaultColSpan: 6,
    defaultRowSpan: 6,
    minColSpan: 1,
    minRowSpan: 1,
    previewHighlights: ['Time (ms) vs limit bar', 'Memory (KB) telemetry', 'Exit code & status'],
  },
  {
    type: 'debug-information',
    name: 'Debug Information',
    category: 'Execution & Development',
    description: 'Detailed compiler diagnostics, stderr stream, compiler flags, and error classification.',
    icon: 'Bug',
    defaultColSpan: 10,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 1,
    previewHighlights: ['Full compiler diagnostics', 'Stderr & exit status', 'Compiler flag audit'],
  },

  // C. Competitive Programming
  {
    type: 'test-case-manager',
    name: 'Test Case Manager',
    category: 'Competitive Programming',
    description: 'Create, edit, import/export, and batch-run test cases against your C++ code.',
    icon: 'ListChecks',
    defaultColSpan: 10,
    defaultRowSpan: 10,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Batch run all test cases', 'JSON import & export', 'Synced with Terminal CLI'],
  },
  {
    type: 'test-results',
    name: 'Test Results',
    category: 'Competitive Programming',
    description: 'Detailed per-case breakdown showing verdict, runtime, memory, and output preview.',
    icon: 'TableProperties',
    defaultColSpan: 10,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 1,
    previewHighlights: ['Per-case AC/WA/TLE/RE/CE', 'Execution time & memory', 'Click case to inspect diff'],
  },
  {
    type: 'verdict',
    name: 'Verdict',
    category: 'Competitive Programming',
    description: 'At-a-glance overall verdict summary across all executed test cases.',
    icon: 'Award',
    defaultColSpan: 6,
    defaultRowSpan: 6,
    minColSpan: 1,
    minRowSpan: 1,
    previewHighlights: ['AC / WA / TLE / RE / CE', 'Passed case ratio', 'Max time & peak memory'],
  },
  {
    type: 'output-diff',
    name: 'Output Diff',
    category: 'Competitive Programming',
    description: 'Compare expected output and actual output line-by-line with mismatch highlighting.',
    icon: 'GitCompareArrows',
    defaultColSpan: 10,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Line-by-line comparison', 'Whitespace mismatch check', 'Select any test case'],
  },
  {
    type: 'random-test',
    name: 'Random Test',
    category: 'Competitive Programming',
    description: 'Generate randomized test inputs (integers, arrays, permutations, trees, strings) and run.',
    icon: 'Shuffle',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Customizable constraints', 'Array, tree, graph, string', 'Send to Stdin or run'],
  },
  {
    type: 'stress-test',
    name: 'Stress Test',
    category: 'Competitive Programming',
    description: 'Run your active code against a brute-force reference C++ solution on random inputs.',
    icon: 'Zap',
    defaultColSpan: 10,
    defaultRowSpan: 10,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Compare main vs brute-force', 'Save failing counterexample', 'Configurable trial count'],
  },
  {
    type: 'problem-manager',
    name: 'Problem Manager',
    category: 'Competitive Programming',
    description: 'Organize multiple contest problems with dedicated files, limits, notes, and test cases.',
    icon: 'FolderKanban',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Switch contest problems', 'Per-problem code & cases', 'Custom TL / ML per problem'],
  },

  // D. AI & Git
  {
    type: 'ai-assistant',
    name: 'AI Assistant',
    category: 'AI & Git',
    description: 'Explain, debug, generate, refactor, review code, analyze complexity, and propose layouts with Gemini.',
    icon: 'Bot',
    defaultColSpan: 8,
    defaultRowSpan: 12,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Explain, Debug, Review & Refactor', 'Selection context + diff approval', 'AI Layout Assistant'],
  },
  {
    type: 'git-client',
    name: 'Git Client',
    category: 'AI & Git',
    description: 'Track modified project files, inspect diffs, stage, commit, switch branches, and inspect commit history.',
    icon: 'GitBranch',
    defaultColSpan: 8,
    defaultRowSpan: 10,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Real Git status, diff & stage', 'Commit & branch switching', 'Interactive commit log'],
  },

  // E. Notes & Documents
  {
    type: 'notepad',
    name: 'Notepad',
    category: 'Notes & Documents',
    description: 'Lightweight persistent scratchpad independent per widget instance.',
    icon: 'StickyNote',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 1,
    minRowSpan: 1,
    previewHighlights: ['Independent per instance', 'Auto-saved to IndexedDB', 'Quick clear & copy'],
  },
  {
    type: 'markdown-editor',
    name: 'Markdown Editor',
    category: 'Notes & Documents',
    description: 'Write formatted problem analyses or documentation in Markdown.',
    icon: 'FileEdit',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Synced with Markdown Preview', 'Quick formatting toolbar', 'Word & line count'],
  },
  {
    type: 'markdown-preview',
    name: 'Markdown Preview',
    category: 'Notes & Documents',
    description: 'Live rendered preview for your project Markdown notes.',
    icon: 'Eye',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Headings, lists, code blocks', 'Inline math & tables', 'Live sync with Editor'],
  },
  {
    type: 'todo-list',
    name: 'TODO List',
    category: 'Notes & Documents',
    description: 'Track debugging tasks, edge cases, and implementation steps.',
    icon: 'CheckSquare',
    defaultColSpan: 6,
    defaultRowSpan: 8,
    minColSpan: 1,
    minRowSpan: 2,
    previewHighlights: ['Add, toggle, remove tasks', 'Completion progress bar', 'Clear completed items'],
  },
  {
    type: 'study-notes',
    name: 'Study Notes',
    category: 'Notes & Documents',
    description: 'Organize algorithm study notes and complexity summaries by topic.',
    icon: 'NotebookPen',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Topic-based notebook', 'Searchable entries', 'Persistent per project'],
  },

  // F. Utilities
  {
    type: 'calculator',
    name: 'Calculator',
    category: 'Utilities',
    description: 'Evaluate arithmetic, bitwise, modulo, and power expressions for algorithm math.',
    icon: 'Calculator',
    defaultColSpan: 6,
    defaultRowSpan: 8,
    minColSpan: 1,
    minRowSpan: 2,
    previewHighlights: ['Expressions & powers (^)', 'Bitwise & modulo ops', 'Calculation history'],
  },
  {
    type: 'char-line-counter',
    name: 'Character & Line Counter',
    category: 'Utilities',
    description: 'Inspect character, word, line, and byte metrics for the active file or custom text.',
    icon: 'Hash',
    defaultColSpan: 6,
    defaultRowSpan: 6,
    minColSpan: 1,
    minRowSpan: 1,
    previewHighlights: ['Active file or custom text', 'Characters, words, lines', 'UTF-8 byte size'],
  },
  {
    type: 'color-picker',
    name: 'Color Picker',
    category: 'Utilities',
    description: 'Pick colors and copy HEX, RGB, or HSL values for widget customization.',
    icon: 'Palette',
    defaultColSpan: 6,
    defaultRowSpan: 6,
    minColSpan: 1,
    minRowSpan: 2,
    previewHighlights: ['HEX, RGB & HSL readout', 'Yuzu palette presets', 'One-click clipboard copy'],
  },
  {
    type: 'clock',
    name: 'Clock',
    category: 'Utilities',
    description: 'Current time display with built-in contest stopwatch and countdown timer.',
    icon: 'Clock',
    defaultColSpan: 6,
    defaultRowSpan: 6,
    minColSpan: 1,
    minRowSpan: 1,
    previewHighlights: ['Live system clock', 'Contest stopwatch', 'Countdown timer'],
  },
  {
    type: 'unit-converter',
    name: 'Unit Converter',
    category: 'Utilities',
    description: 'Convert memory sizes (B/KB/MB/GB), time units (ms/s), and number bases (Dec/Hex/Bin).',
    icon: 'ArrowLeftRight',
    defaultColSpan: 6,
    defaultRowSpan: 6,
    minColSpan: 1,
    minRowSpan: 2,
    previewHighlights: ['Memory & time units', 'Dec / Hex / Bin converter', 'Instant conversion'],
  },

  // G. Widget Management
  {
    type: 'widget-settings',
    name: 'Widget Settings',
    category: 'Widget Management',
    description: 'Inspect and edit settings for any placed widget right from the workspace.',
    icon: 'Settings2',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Select any active widget', 'Open right Settings Panel', 'Duplicate or remove'],
  },
  {
    type: 'appearance-customization',
    name: 'Appearance Customization',
    category: 'Widget Management',
    description: 'Quickly theme and restyle placed widgets with Yuzu presets or custom colors.',
    icon: 'Paintbrush',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Background, text, border', 'Radius, opacity & shadow', 'Apply across widget'],
  },
  {
    type: 'layout-settings',
    name: 'Layout Settings',
    category: 'Widget Management',
    description: 'Adjust workspace grid gap, row height, or clear/compact widget panels.',
    icon: 'LayoutGrid',
    defaultColSpan: 6,
    defaultRowSpan: 6,
    minColSpan: 1,
    minRowSpan: 2,
    previewHighlights: ['Grid gap & row height', 'Auto-pack panels', 'Clear workspace option'],
  },
  {
    type: 'widget-list',
    name: 'Widget List',
    category: 'Widget Management',
    description: 'View all currently placed panels and tabs, jump to any widget, or manage tabs.',
    icon: 'Layers',
    defaultColSpan: 8,
    defaultRowSpan: 8,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['All active panels & tabs', 'Focus or open settings', 'Quick close / duplicate'],
  },
  {
    type: 'connection-editor',
    name: 'Widget Connection Editor',
    category: 'Widget Management',
    description: 'Visual node-based workflow editor to wire widgets, data transforms, logic gates, and automation templates.',
    icon: 'Workflow',
    defaultColSpan: 16,
    defaultRowSpan: 12,
    minColSpan: 2,
    minRowSpan: 2,
    previewHighlights: ['Visual port wiring & Bezier wires', '8 Transforms & 8 Logic nodes', 'Workflow templates & live logs'],
  },
];

export const VALID_WIDGET_TYPE_IDS = new Set<WidgetTypeId>([
  ...WIDGET_CATALOG.map((w) => w.type),
  'custom-widget',
]);

export const DEFAULT_SNIPPETS: CodeSnippet[] = [
  {
    id: 'snip-fast-io',
    name: 'Fast I/O Boilerplate',
    prefix: 'fastio',
    category: 'Competitive',
    tags: ['io', 'main'],
    isFavorite: true,
    description: 'Standard competitive programming main template with fast I/O.',
    code: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    return 0;
}
`,
  },
  {
    id: 'snip-rep',
    name: 'Loop Macro & Aliases',
    prefix: 'rep',
    category: 'Macros',
    tags: ['loop', 'll'],
    description: 'Common 64-bit integer alias and loop helpers.',
    code: `using ll = long long;
#define rep(i, a, b) for (int i = (a); i < (b); ++i)
`,
  },
  {
    id: 'snip-chminmax',
    name: 'chmin / chmax',
    prefix: 'chmin',
    category: 'DP Helpers',
    tags: ['dp', 'template'],
    description: 'Template functions for clean DP transitions.',
    code: `template <class T> bool chmin(T& a, const T& b) { return b < a ? (a = b, true) : false; }
template <class T> bool chmax(T& a, const T& b) { return a < b ? (a = b, true) : false; }
`,
  },
];

export interface AlgorithmTemplate {
  id: string;
  title: string;
  category: string;
  complexity: string;
  description: string;
  code: string;
}

export const ALGORITHM_TEMPLATES: AlgorithmTemplate[] = [
  {
    id: 'algo-dsu',
    title: 'Disjoint Set Union (DSU)',
    category: 'Graphs & Trees',
    complexity: 'O(alpha(N)) per op',
    description: 'Union-Find with path compression and union by size.',
    code: `struct DSU {
    vector<int> parent, sz;
    DSU(int n) : parent(n), sz(n, 1) {
        iota(parent.begin(), parent.end(), 0);
    }
    int find(int x) {
        return parent[x] == x ? x : parent[x] = find(parent[x]);
    }
    bool unite(int a, int b) {
        a = find(a);
        b = find(b);
        if (a == b) return false;
        if (sz[a] < sz[b]) swap(a, b);
        parent[b] = a;
        sz[a] += sz[b];
        return true;
    }
    bool same(int a, int b) { return find(a) == find(b); }
    int size(int x) { return sz[find(x)]; }
};
`,
  },
  {
    id: 'algo-segtree',
    title: 'Iterative Segment Tree',
    category: 'Data Structures',
    complexity: 'O(log N) query/update',
    description: 'Generic point-update, range-query iterative segment tree.',
    code: `template <class S, S (*op)(S, S), S (*e)()>
struct SegTree {
    int n;
    vector<S> tree;
    SegTree(int n) : n(n), tree(2 * n, e()) {}
    void set(int p, S val) {
        p += n;
        tree[p] = val;
        for (p >>= 1; p >= 1; p >>= 1) {
            tree[p] = op(tree[p << 1], tree[(p << 1) | 1]);
        }
    }
    S query(int l, int r) const { // [l, r)
        S resL = e(), resR = e();
        for (l += n, r += n; l < r; l >>= 1, r >>= 1) {
            if (l & 1) resL = op(resL, tree[l++]);
            if (r & 1) resR = op(tree[--r], resR);
        }
        return op(resL, resR);
    }
};
`,
  },
  {
    id: 'algo-dijkstra',
    title: "Dijkstra's Shortest Path",
    category: 'Graphs & Trees',
    complexity: 'O((V + E) log V)',
    description: 'Single-source shortest paths on non-negative weighted graphs.',
    code: `vector<long long> dijkstra(int n, int src, const vector<vector<pair<int, long long>>>& adj) {
    const long long INF = numeric_limits<long long>::max() / 4;
    vector<long long> dist(n, INF);
    priority_queue<pair<long long, int>, vector<pair<long long, int>>, greater<>> pq;
    dist[src] = 0;
    pq.push({0, src});
    while (!pq.empty()) {
        auto [d, u] = pq.top();
        pq.pop();
        if (d > dist[u]) continue;
        for (auto [v, w] : adj[u]) {
            if (dist[u] + w < dist[v]) {
                dist[v] = dist[u] + w;
                pq.push({dist[v], v});
            }
        }
    }
    return dist;
}
`,
  },
  {
    id: 'algo-modint',
    title: 'Modular Arithmetic (ModInt)',
    category: 'Math & Number Theory',
    complexity: 'O(1) add/mul, O(log M) inv',
    description: 'Safe 64-bit modular arithmetic struct for 998244353 or 1000000007.',
    code: `template <long long MOD>
struct ModInt {
    long long v;
    ModInt(long long x = 0) : v((x % MOD + MOD) % MOD) {}
    ModInt operator+(const ModInt& o) const { return ModInt(v + o.v); }
    ModInt operator-(const ModInt& o) const { return ModInt(v - o.v); }
    ModInt operator*(const ModInt& o) const { return ModInt(v * o.v % MOD); }
    ModInt pow(long long e) const {
        ModInt res(1), base(*this);
        while (e > 0) {
            if (e & 1) res = res * base;
            base = base * base;
            e >>= 1;
        }
        return res;
    }
    ModInt inv() const { return pow(MOD - 2); }
    ModInt operator/(const ModInt& o) const { return *this * o.inv(); }
};
`,
  },
  {
    id: 'algo-binsearch',
    title: 'Binary Search on Answer',
    category: 'Algorithms',
    complexity: 'O(log(R - L))',
    description: 'Clean predicate-based integer binary search template.',
    code: `template <class F>
long long first_true(long long lo, long long hi, F pred) {
    while (lo < hi) {
        long long mid = lo + (hi - lo) / 2;
        if (pred(mid)) hi = mid;
        else lo = mid + 1;
    }
    return lo;
}
`,
  },
];

export function getCatalogItem(type: WidgetTypeId): WidgetCatalogItem {
  if (type === 'custom-widget') {
    return {
      type: 'custom-widget',
      name: 'Custom Widget',
      category: 'Widget Management',
      description: 'User-defined custom workspace widget.',
      icon: 'Sparkles',
      defaultColSpan: 8,
      defaultRowSpan: 8,
      minColSpan: 1,
      minRowSpan: 1,
      previewHighlights: ['User created widget'],
    };
  }
  return WIDGET_CATALOG.find((w) => w.type === type) || WIDGET_CATALOG[0];
}

export const WIDGET_CATEGORY_JA: Record<WidgetCategory, string> = {
  'Editor & Code': 'エディタ・コード',
  'Execution & Development': '実行・開発',
  'Competitive Programming': '競技プログラミング',
  'AI & Git': 'AI・Git',
  'Notes & Documents': 'ノート・ドキュメント',
  Utilities: 'ユーティリティ',
  'Widget Management': 'ウィジェット管理',
  Favorites: 'お気に入り',
};

export function getLocalizedCategoryLabel(category: WidgetCategory, lang: UiLanguage): string {
  return lang === 'ja' ? WIDGET_CATEGORY_JA[category] || category : category;
}

export const AI_MODEL_JA: Record<AiModelId, { description: string }> = {
  'gemini-3.5-flash-lite': {
    description: '高速で軽量な Gemini 3.5 モデル（デフォルト）。',
  },
  'gemini-3.1-flash-lite': {
    description: '低遅延な Gemini 3.1 Flash-Lite モデル。',
  },
  'gemma-4-31b-it': {
    description: 'オープンウェイトの Gemma 4 31B 指示チューニングモデル。',
  },
  'gemma-4-26b-a4b-it': {
    description: 'オープンウェイトの Gemma 4 26B Mixture-of-Experts モデル。',
  },
};

export function getLocalizedAiModel(opt: AiModelOption, lang: UiLanguage): AiModelOption {
  if (lang !== 'ja') return opt;
  const ja = AI_MODEL_JA[opt.id];
  return ja ? { ...opt, description: ja.description } : opt;
}

export const WIDGET_CATALOG_JA: Record<
  WidgetTypeId,
  { name: string; description: string; previewHighlights: string[] }
> = {
  'code-editor': {
    name: 'コードエディタ',
    description: 'タブ、折りたたみ、検索/置換、補完、ミニマップを備えた CodeMirror 6 ベースの C++ エディタ。',
    previewHighlights: ['C++17/20/23 シンタックスハイライト', 'マルチファイルタブ・分割表示', '検索/置換 & AI に送信'],
  },
  'file-explorer': {
    name: 'ファイルエクスプローラー',
    description: 'プロジェクトファイルの追加、名前変更、削除、並び替え、エディタ起動を管理します。',
    previewHighlights: ['単一/マルチファイル構成', '名前順・更新日時順で並び替え', '任意のエディタで開く'],
  },
  'global-search': {
    name: 'プロジェクト全体検索',
    description: '大文字小文字区別や正規表現フィルタを使ってプロジェクト内の全ファイルを横断検索します。',
    previewHighlights: ['正規表現・大文字小文字区別検索', 'ファイル別の一致行表示', 'クリックで行へジャンプ'],
  },
  'code-outline': {
    name: 'コードアウトライン',
    description: '開いているファイル内の名前空間、構造体、クラス、関数の構造をリアルタイム表示します。',
    previewHighlights: ['関数・構造体・クラス一覧', 'リアルタイム行番号表示', 'ワンクリックで定義へ移動'],
  },
  'diff-viewer': {
    name: '差分ビューアー',
    description: '任意の2つのプロジェクトファイルやバッファを並べて行単位の差分を比較します。',
    previewHighlights: ['2画面の行単位 LCS 差分', '前/次の変更箇所へ移動', 'パッチ概要のコピー'],
  },
  'code-snippets': {
    name: 'コードスニペット',
    description: '再利用可能な C++ スニペットをカテゴリ・タグ付きで管理し、JSON 入出力にも対応します。',
    previewHighlights: ['カテゴリ・タグ・お気に入り', 'エディタへワンクリック挿入', 'JSON 読み込み/書き出し'],
  },
  'algorithm-templates': {
    name: 'アルゴリズムテンプレート',
    description: 'エディタへの挿入や新規ファイル作成にすぐ使える厳選 C++ 競技プログラミングテンプレート集。',
    previewHighlights: ['Segment Tree, Dijkstra, DSU', '高速入出力 & ModInt', '挿入・ファイル保存・コピー'],
  },
  terminal: {
    name: 'ターミナル',
    description: 'コード実行、ファイル操作、テスト実行、コンパイラ設定が行える YuzuCode CLI ターミナル。',
    previewHighlights: ['yuzu run / build / test', 'インライン & 複数行 stdin', 'コマンド履歴ナビゲーション'],
  },
  'stdin-input': {
    name: '標準入力 (Stdin)',
    description: 'プログラム実行と同期する専用の複数行標準入力エディタ。',
    previewHighlights: ['複数行入力バッファ', '実行間で入力を共有', 'サンプル貼り付け・クリア'],
  },
  'stdout-output': {
    name: '標準出力 (Stdout)',
    description: '実行直後のプログラムの標準出力、終了ステータス、エラーを表示します。',
    previewHighlights: ['stdout / stderr のリアルタイム表示', '出力コピーボタン', '行数・バイト数表示'],
  },
  'compiler-settings': {
    name: 'コンパイラ設定',
    description: 'C++17/20/23 規格、最適化フラグ、警告オプション、実行制限を設定します。',
    previewHighlights: ['C++17 / C++20 / C++23', 'コンパイルオプション (-O2, -Wall)', '制限時間・メモリ設定'],
  },
  'execution-history': {
    name: '実行履歴',
    description: '過去のコンパイル・実行記録や出力を確認し、ワンクリックで再実行できます。',
    previewHighlights: ['時系列の実行ログ', 'stdout / stderr の詳細確認', 'ワンクリック再実行'],
  },
  'runtime-memory': {
    name: '実行時間・メモリ',
    description: '実行時間、消費メモリ量、終了コード、実行環境の制限値を確認します。',
    previewHighlights: ['実行時間 (ms) と制限バー', '使用メモリ (KB) 計測', '終了コードとステータス'],
  },
  'debug-information': {
    name: 'デバッグ情報',
    description: '詳細なコンパイラ診断、標準エラー出力、使用フラグ、エラー種別を表示します。',
    previewHighlights: ['詳細なコンパイラ診断ログ', 'stderr・終了コード確認', 'コンパイルフラグ監査'],
  },
  'test-case-manager': {
    name: 'テストケース管理',
    description: 'テストケースの作成、編集、JSON 入出力、一括実行を管理します。',
    previewHighlights: ['全テストケース一括実行', 'JSON 読み込み・書き出し', 'ターミナル CLI と同期'],
  },
  'test-results': {
    name: 'テスト結果',
    description: '各ケースの判定結果 (AC/WA/TLE/RE/CE)、実行時間、メモリ、出力プレビューを一覧表示。',
    previewHighlights: ['ケースごとの AC/WA/TLE/RE/CE', '実行時間とメモリ表示', 'クリックで差分を詳細確認'],
  },
  verdict: {
    name: '総合判定 (Verdict)',
    description: '実行した全テストケースの総合判定サマリーを一目で確認できます。',
    previewHighlights: ['AC / WA / TLE / RE / CE', '正解ケース数の割合', '最大実行時間と最大メモリ'],
  },
  'output-diff': {
    name: '出力差分比較',
    description: '期待出力と実際の出力を行単位で比較し、不一致箇所をハイライト表示します。',
    previewHighlights: ['行単位の比較表示', '空白・改行の不一致検出', '任意のテストケースを選択'],
  },
  'random-test': {
    name: 'ランダムテスト生成',
    description: '整数、配列、順列、木、文字列などのランダム入力を生成してそのまま実行できます。',
    previewHighlights: ['制約の柔軟なカスタマイズ', '配列・木・グラフ・文字列', '標準入力へ送信または即実行'],
  },
  'stress-test': {
    name: 'ストレステスト',
    description: '作成したコードと愚直解 (Brute Force) の C++ コードをランダム入力で比較検証します。',
    previewHighlights: ['解答コードと愚直解の比較', '反例入力の自動保存', '試行回数の設定'],
  },
  'problem-manager': {
    name: '問題管理',
    description: 'コンテストの複数問題を、専用ソースファイル・制限・メモ・テストケース付きで整理します。',
    previewHighlights: ['問題の素早い切り替え', '問題ごとのコード・テスト管理', '問題別の TL / ML 設定'],
  },
  'ai-assistant': {
    name: 'AI アシスタント',
    description: 'コードの解説、デバッグ、生成、リファクタリング、レビュー、計算量解析、レイアウト提案を実行。',
    previewHighlights: ['解説・デバッグ・レビュー・最適化', '選択範囲の送信 & 差分承認', 'AI レイアウト提案'],
  },
  'git-client': {
    name: 'Git クライアント',
    description: '変更ファイルの追跡、差分確認、ステージング、コミット、ブランチ切替、履歴確認を行います。',
    previewHighlights: ['Git status・diff・stage 操作', 'コミット・ブランチ切り替え', '対話的なコミット履歴'],
  },
  notepad: {
    name: 'メモ帳',
    description: 'ウィジェットごとに独立して自動保存される軽量スクラッチパッド。',
    previewHighlights: ['インスタンスごとに独立保存', 'IndexedDB へ自動保存', 'ワンクリック消去・コピー'],
  },
  'markdown-editor': {
    name: 'Markdown エディタ',
    description: '問題の考察メモやドキュメントを Markdown 形式で快適に記述できます。',
    previewHighlights: ['Markdown プレビューと同期', '書式挿入ツールバー', '文字数・行数カウント'],
  },
  'markdown-preview': {
    name: 'Markdown プレビュー',
    description: 'プロジェクト内の Markdown メモをリアルタイムで整形表示します。',
    previewHighlights: ['見出し・リスト・コードブロック', '数式・テーブル表示', 'エディタとリアルタイム連動'],
  },
  'todo-list': {
    name: 'TODO リスト',
    description: 'デバッグ作業、コーナーケースの確認、実装タスクを管理します。',
    previewHighlights: ['タスクの追加・完了・削除', '達成率プログレスバー', '完了済みの一括削除'],
  },
  'study-notes': {
    name: '学習ノート',
    description: 'アルゴリズムの学習記録や計算量のまとめをトピック別に整理できます。',
    previewHighlights: ['トピック別ノート管理', 'ノート内キーワード検索', 'プロジェクトごとに永続保存'],
  },
  calculator: {
    name: '電卓',
    description: '四則演算、ビット演算、剰余、べき乗などアルゴリズム計算用の数式を評価します。',
    previewHighlights: ['四則演算・べき乗 (^)', 'ビット演算・mod 計算', '計算履歴の保存'],
  },
  'char-line-counter': {
    name: '文字数・行数カウンター',
    description: '開いているファイルまたは任意テキストの文字数、単語数、行数、バイト数を計測します。',
    previewHighlights: ['編集中のファイルまたは自由入力', '文字数・単語数・行数表示', 'UTF-8 バイト数計測'],
  },
  'color-picker': {
    name: 'カラーピッカー',
    description: '色を選択して HEX、RGB、HSL 値をワンクリックでコピーできます。',
    previewHighlights: ['HEX / RGB / HSL 表示', 'Yuzu パレットプリセット', 'ワンクリックコピー'],
  },
  clock: {
    name: '時計・タイマー',
    description: '現在時刻の表示に加え、コンテスト向けストップウォッチとカウントダウンタイマーを搭載。',
    previewHighlights: ['現在時刻のリアルタイム表示', 'コンテスト用ストップウォッチ', 'カウントダウンタイマー'],
  },
  'unit-converter': {
    name: '単位変換',
    description: 'メモリ容量 (B/KB/MB/GB)、時間 (ms/s)、基数 (10進/16進/2進) を瞬時に変換します。',
    previewHighlights: ['メモリ容量・時間単位の変換', '10進 / 16進 / 2進数変換', 'リアルタイム即時変換'],
  },
  'widget-settings': {
    name: 'ウィジェット設定',
    description: 'ワークスペース上に配置された任意のウィジェットの設定を直接確認・編集します。',
    previewHighlights: ['配置済みウィジェットを選択', '設定ドロワーをすぐ開く', '複製や削除の操作'],
  },
  'appearance-customization': {
    name: '外観カスタマイズ',
    description: '配置済みウィジェットの配色や枠線、角丸、影を素早くカスタマイズします。',
    previewHighlights: ['背景色・文字色・枠線色', '角丸・不透明度・シャドウ', 'ウィジェットへ即時反映'],
  },
  'layout-settings': {
    name: 'レイアウト設定',
    description: 'グリッド間隔や行の高さを調整し、パネルの自動整列やワークスペースの整理を行います。',
    previewHighlights: ['グリッド間隔・行高の調整', 'パネル隙間詰め整列', 'ワークスペース一括クリア'],
  },
  'widget-list': {
    name: 'ウィジェット一覧',
    description: '現在配置されている全パネルとタブを一覧表示し、フォーカスや管理を行います。',
    previewHighlights: ['全アクティブパネル・タブ一覧', 'フォーカス・設定画面を開く', '素早い削除・複製'],
  },
  'connection-editor': {
    name: 'ウィジェット接続エディタ',
    description: 'ウィジェット同士、データ変換、条件分岐、自動化テンプレートをノード接続で設計します。',
    previewHighlights: ['ポート配線とベジェ曲線接続', '8種の変換・8種の論理ノード', 'ワークフローテンプレート & ログ'],
  },
  'custom-widget': {
    name: 'カスタムウィジェット',
    description: 'ユーザー定義のカスタムワークスペースウィジェット。',
    previewHighlights: ['ユーザー作成ウィジェット'],
  },
};

export function getLocalizedCatalogItem(type: WidgetTypeId, lang: UiLanguage): WidgetCatalogItem {
  const base = getCatalogItem(type);
  if (lang !== 'ja') return base;
  const ja = WIDGET_CATALOG_JA[type];
  if (!ja) return base;
  return {
    ...base,
    name: ja.name,
    description: ja.description,
    previewHighlights: ja.previewHighlights,
  };
}

export function localizeWidgetTitle(
  type: WidgetTypeId,
  currentTitle: string | undefined,
  lang: UiLanguage
): string {
  const enItem = getCatalogItem(type);
  const jaItem = WIDGET_CATALOG_JA[type];
  const raw = (currentTitle || '').trim();
  if (!raw) {
    return lang === 'ja' ? jaItem?.name || enItem.name : enItem.name;
  }
  if (lang === 'ja') {
    if (raw === enItem.name && jaItem) return jaItem.name;
    if (raw === `${enItem.name} (Copy)` && jaItem) return `${jaItem.name} (コピー)`;
    if (raw === 'Connection Studio') return '接続スタジオ';
    if (raw === 'Custom Widget') return 'カスタムウィジェット';
    return raw;
  } else {
    if (jaItem && raw === jaItem.name) return enItem.name;
    if (jaItem && raw === `${jaItem.name} (コピー)`) return `${enItem.name} (Copy)`;
    return raw;
  }
}

export const DEFAULT_SNIPPETS_JA: Record<
  string,
  { name: string; category: string; description: string }
> = {
  'snip-fast-io': {
    name: '高速入出力テンプレート',
    category: '競技プログラミング',
    description: 'ios::sync_with_stdio(false) を含む標準的な競技プログラミング用 main テンプレート。',
  },
  'snip-rep': {
    name: 'ループマクロ & 型エイリアス',
    category: 'マクロ',
    description: 'よく使われる 64bit 整数エイリアス (ll) とループマクロ。',
  },
  'snip-chminmax': {
    name: 'chmin / chmax',
    category: 'DP ヘルパー',
    description: '動的計画法の遷移を簡潔に書けるテンプレート関数。',
  },
};

export function getLocalizedSnippetMeta(snippet: CodeSnippet, lang: UiLanguage): CodeSnippet {
  if (lang !== 'ja') return snippet;
  const ja = DEFAULT_SNIPPETS_JA[snippet.id];
  return ja ? { ...snippet, name: ja.name, category: ja.category, description: ja.description } : snippet;
}

export const ALGORITHM_TEMPLATES_JA: Record<
  string,
  { title: string; category: string; description: string }
> = {
  'algo-dsu': {
    title: 'Union-Find (Disjoint Set Union)',
    category: 'グラフ・木',
    description: '経路圧縮とサイズによる併合を備えた Union-Find データ構造。',
  },
  'algo-segtree': {
    title: '非再帰セグメント木 (Segment Tree)',
    category: 'データ構造',
    description: '1点更新・区間取得に対応した汎用非再帰セグメント木。',
  },
  'algo-dijkstra': {
    title: 'ダイクストラ法 (最短経路)',
    category: 'グラフ・木',
    description: '非負重み付きグラフ上の単一始点最短経路アルゴリズム。',
  },
  'algo-modint': {
    title: '自動剰余演算構造体 (ModInt)',
    category: '数学・整数論',
    description: '998244353 や 1000000007 向けの安全な 64bit ModInt 構造体。',
  },
  'algo-binsearch': {
    title: '二分探索 (めぐる式・判定関数)',
    category: 'アルゴリズム',
    description: '述語関数 pred に基づくバグの起きにくい整数二分探索テンプレート。',
  },
};

export function getLocalizedAlgorithmTemplate(
  tpl: AlgorithmTemplate,
  lang: UiLanguage
): AlgorithmTemplate {
  if (lang !== 'ja') return tpl;
  const ja = ALGORITHM_TEMPLATES_JA[tpl.id];
  return ja ? { ...tpl, title: ja.title, category: ja.category, description: ja.description } : tpl;
}
