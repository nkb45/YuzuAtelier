# YuzuAtelier (YuzuCode) ベンチマーク・品質／セキュリティ評価報告書

**対象リポジトリ**: `https://github.com/nkb45/YuzuAtelier`  
**実施日**: 2026年12月17日  
**評価範囲**: 静的解析（TypeScript / ESLint / 依存関係監査）、単体テスト実行、本番ビルド解析、サーバーAPI挙動検証、パーサー／アルゴリズム負荷計測、ヘッドレスChromiumによる実機UI・レイテンシ計測

---

## 1. エグゼクティブサマリー

YuzuCode は、CodeMirror 6・React 19・Express・Firebase（Auth / Firestore）・OnlineCompiler.io・Gemini API を統合した高機能なオンライン C++ IDE です。  
セキュリティ仕様（`security_spec.md`）の定義や、CSS/HTMLサニタイズ（`dangerouslySetInnerHTML` 未使用、`eval` 未使用、独自数式パーサー採用）、SSRF対策のホワイトリスト検証、Gitサンドボックスのパス正規化など、AI主導で構築されたWeb IDEとしては非常に高い水準の防御実装が随所に見られます。

一方で、実機ベンチマークおよびコード・ルール監査により、**セキュリティ上の隙間（未認証コンパイルAPI・許可リスト存在確認オラクル・正規表現の計算量爆発）**、**設定／権限の整合性バグ**、および **エディタ入力レスポンスのボトルネック（1打鍵あたり平均 46.61 ms）** が確認されました。

### 最優先で対応すべき3項目
1. **エディタの打鍵レイテンシ解消**（`CodeEditorPane.tsx` / `App.tsx`）: 1文字入力ごとのルート再描画と同期処理を分離する。
2. **コンパイルAPI・サンプル取得APIの認証保護とReDoS修正**（`server.ts` / `sampleParser.ts`）: 第三者による外部実行枠の消費とイベントループ遮断を防ぐ。
3. **Firestoreルールとサーバー側の権限・削除条件の整合性修正**（`firestore.rules` / `server.ts`）: `AI_ADMIN_EMAILS` 管理者の権限不整合、許可リスト存在確認オラクル、いいね済みテーマの削除不可を解消する。

---

## 2. 対象システム規模と構成

主要ソースコードの規模は以下の通りです（合計 **40,251行**、主要テスト・設定含む）。

| モジュール | 行数 | 役割・所見 |
|---|---:|---|
| `src/App.tsx` | 4,096 | 状態管理・クラウド同期・ショートカット・実行制御が集中した巨大ルート |
| `src/components/WidgetsContent.tsx` | 3,020 | ターミナル・テストケース・AIアシスタント等の全ウィジェット実装 |
| `server.ts` | 2,352 | Expressサーバー（AIプロキシ・クォータ・Gitサンドボックス・コンパイラ・HTML取得） |
| `src/utils/connectionEngine.ts` | 2,117 | ウィジェット間ノード接続・データ伝播エンジン |
| `src/components/SettingsPanel.tsx` | 2,012 | 設定画面UI |
| `src/components/ThemeStoreView.tsx` | 1,972 | テーマストアUI |
| `src/components/WidgetWorkspace.tsx` | 1,950 | 24列グリッド・ドラッグ＆リサイズ・ドッキングレイアウト |
| `src/components/AdvancedWidgets.tsx` | 1,893 | Gitクライアント・グローバル検索・AIアシスタントUI |
| `src/utils/cppUtils.ts` | 1,533 | C++フォーマッタ、`#include` バンドラ、数式評価器、ターミナルコマンドパーサー |
| `firestore.rules` | 577 | Firestore スキーマ・権限制御ルール |

---

## 3. ベンチマーク実測結果

### 3.1 静的解析・テスト・依存関係

| チェック項目 | 実行コマンド | 実測結果 | 所要時間 |
|---|---|---|---:|
| TypeScript 型チェック | `npm run lint` (`tsc --noEmit`) | **0 エラー** | 1,903 ms |
| セキュリティルール Lint | `npx eslint .` (`@firebase/eslint-plugin-security-rules`) | **0 エラー** | — |
| 既存単体テスト | `tsx --test src/utils/*.test.ts` | **58 / 58 PASS** | 2,405 ms |
| 依存パッケージ監査 | `bun audit` | **moderate 4件**（下記参照） | — |

- **`bun audit` 検出詳細（すべて開発・ビルド依存経由）**:
  - `glob@11.1.0`（2件 / `vite-plugin-pwa > workbox-build > glob`）
  - `minimatch@11.0.13`, `5.1.9`, `10.2.6`（2件 / `eslint`, `@firebase/eslint-plugin-security-rules`, `vite-plugin-pwa`）

### 3.2 ビルド・バンドルサイズ計測 (`npm run build`)

- **総ビルド時間**: `4,726 ms`（Vite ビルド `805 ms` / 1,743モジュール、esbuild `dist/server.js` `23 ms`）
- **生成物総量**: PWA プリキャッシュ **55 エントリ / 2,905.22 KiB**、サーバーバンドル **83.1 KB**
- **主要チャンクサイズ**:

| チャンク | 非圧縮サイズ | gzip サイズ |
|---|---:|---:|
| `codemirror-vendor` | 482.44 KB | 156.63 KB |
| `firebase-firestore-vendor` | 470.45 KB | 141.81 KB |
| `react-vendor` | 425.28 KB | 129.37 KB |
| `firebase-auth-vendor` | 119.63 KB | 35.67 KB |
| `WidgetsContent` | 106.76 KB | 19.34 KB |
| `index` (アプリ本体) | 103.26 KB | 27.64 KB |
| `ConnectionEditorView` | 89.50 KB | 17.76 KB |
| `WidgetStoreModal` | 88.55 KB | 12.31 KB |

### 3.3 CPU・アルゴリズム負荷ベンチマーク

| 処理 | 計測条件 | 実測時間 | 評価 |
|---|---|---:|---|
| `formatCppCode` | C++コード 500行 | 12.71 ms | 良好 |
| `formatCppCode` | C++コード 5,000行 | 35.46 ms | 良好 |
| `tokenizeMinimapLine` | 2,000行トークナイズ | 1.87 ms | 良好 |
| `evaluateMathExpression` | 括弧ネスト 20,000段 | 14.81 ms | 例外なく完了 |
| `extractSamplesFromHtml` | 標準HTML 660 KB | 2.76 ms | 良好 |
| `extractSamplesFromHtml` | `<div class="input">` ×2,000（`<pre>`無し） | 25.59 ms | 要注意 |
| `extractSamplesFromHtml` | `<div class="input">` ×15,000（285 KB, `<pre>`無し） | **770.23 ms** | **O(N²) 劣化を確認** |

### 3.4 本番サーバー・実機ブラウザ計測 (Headless Chromium)

`NODE_ENV=production node dist/server.js` を起動し、ブラウザ実機で操作・計測しました。

| 計測項目 | 実測値 | 所見 |
|---|---|---|
| 初期表示（Home 1440×900） | TTFB `18 ms` / DCL `215 ms` / Load `220 ms` | 高速（PWAキャッシュ含む） |
| 初回転送量 / リクエスト数 | **1,462 KB** / 29リクエスト | Home画面時点でFirebase一式を先読み |
| DOMノード数 / JSヒープ（Home） | `172` ノード / `10 MB` | 軽量 |
| DOMノード数 / JSヒープ（IDE起動時） | `606` ノード / `18 MB` | 軽量（Consoleエラー 0件） |
| **連続タイピング負荷** | 61文字入力 (`delay: 0`) に **`2,843 ms`（46.61 ms/文字）** | **描画・状態更新が重い** |
| モバイル幅 (`390×844`) 横スクロール | `scrollWidth === 390` (`clientWidth === 390`) | 横はみ出しは無し |
| モバイル幅 (`390×844`) 視認性 | **ヘッダー重複・ナビ見切れ発生** | **レイアウト不具合あり** |

---

## 4. セキュリティ監査で検出されたリスク

### 4.1 【中〜高】AI許可リスト・非公開プロフィールの存在確認オラクル
- **対象**: `firestore.rules`（359〜367行目 `aiAllowedUsers`, 474行目 `publicProfiles`）
- **原因**: `allow get` ルールに `resource == null` を許可する分岐が含まれています。`aiAllowedUsers` のドキュメントIDはクライアント側ユーティリティ（`src/utils/aiAccessUtils.ts`）で公開された `email_<SHA-256(email)>` 形式であるため、任意の認証済みユーザーが他人のメールアドレスからハッシュを計算して `getDoc` を実行すると、**未登録なら成功（存在しない）、登録済みなら `PERMISSION_DENIED`** が返り、許可リスト登録の有無を判別できてしまいます。`publicProfiles` でも非公開プロフィールの存在有無を同様に判別可能です。
- **対策**: `resource == null` の許可分岐を削除し、一般ユーザーが他者の `aiAllowedUsers` ドキュメントを推測参照できないよう、許可判定をサーバー側API（Admin SDK / バックエンド）へ寄せる構成にしてください。

### 4.2 【中】コンパイル実行API・サンプル取得APIの無認証公開
- **対象**: `server.ts`（2097〜2111行目 `/api/compiler/*`, `/api/judge0/*`, 2187行目 `/api/samples/fetch`）
- **原因**: これらのエンドポイントに Firebase 認証チェックがありません。実機検証で未認証のまま `POST /api/compiler/compile` を送信したところ、HTTP 200 でコンパイルが実行されゲスト枠（`19/20 runs left this hour`）が消費されました。本番環境で `ONLINECOMPILER_API_KEY` を設定すると、外部の第三者によって有料API枠やサーバーIP共有のレート制限枠を枯渇させられる恐れがあります。
- **対策**: `ONLINECOMPILER_API_KEY` 利用時や本番公開時は Firebase 認証を必須とし、レート制限キーも IP だけでなく `uid` ベースにしてください。

### 4.3 【中】HTMLサンプル抽出における正規表現バックトラッキング
- **対象**: `src/utils/sampleParser.ts`（298行目 `cfBlockPattern`）
- **原因**: `/<div[^>]*class=["'][^"']*\b(input|output)\b[^"']*["'][^>]*>[\s\S]*?<pre[^>]*>([\s\S]*?)<\/pre>/gi` が、`<pre>` を含まない `<div class="input">` の連続入力に対して `O(N²)` でバックトラックします。285 KB の入力で `770.23 ms`、HTML上限（2 MB）付近では数十秒間 Node.js のシングルスレッドを停止させます。
- **対策**: `[\s\S]*?` による横断マッチを廃止し、`<div class="input">` から対応する範囲または直近 `<pre>` を文字列インデックス検索または軽量HTMLパーサーで線形時間 `O(N)` 走査してください。

### 4.4 【低〜中】AIプロンプトとユーザー入力の境界未分離
- **対象**: `server.ts`（1578〜1592行目 `/api/ai/assist`）
- **原因**: `userPrompt`, `fileName`, `selection`, `code` を同じテキストテンプレートへ直接埋め込んでいるため、コードやファイル名にプロンプト構造を破壊する文字列が含まれると出力JSONフォーマットや指示が上書きされる可能性があります。
- **対策**: `@google/genai` の `config.systemInstruction` にシステム指示を分離し、ユーザー入力と明確に境界を分けてください。

---

## 5. 機能欠陥・設計上のバグ

### 5.1 環境変数管理者 (`AI_ADMIN_EMAILS`) と Firestore ルールの権限不整合
- **対象**: `server.ts`（595〜601行目）、`firestore.rules`（33〜35行目）、`src/components/AiAdminModal.tsx`（88〜105行目）
- **事象**: `AI_ADMIN_EMAILS` のみで管理者指定されたユーザーは、サーバーAPI（`/api/ai/me`, `/api/ai/admin/overview`）では管理者として通過しますが、`AiAdminModal` が直後にクライアントSDKで `/aiAllowedUsers` や `/aiAccessRequests` を取得すると Firestore ルールの `exists(/admins/$(uid))` 条件を満たせず `PERMISSION_DENIED` になります（しかも `admins` コレクションは `allow write: if false` のためアプリから登録できません）。
- **対策**: 管理UIの読み書きもサーバーAPI（Admin SDK）経由に統一するか、初回管理者ブートストラップ手段を整備してください。

### 5.2 「いいね」が1件以上付いた公開テーマが削除できない
- **対象**: `firestore.rules`（549〜552行目 `publishedThemes` の `allow delete`）
- **事象**: `existing().likeCount == 0` が条件にあるため、誰か1人でもいいねを押した時点で作者自身でもテーマを削除できなくなります（`unpublished` への変更のみ可能）。
- **対策**: 削除制限を外して作者削除を許可するか、アプリUI側で「公開停止（非公開化）」のみを案内し削除操作と整合させてください（いいねサブコレクションの孤児データ整理も併せて検討）。

### 5.3 Git サンドボックスの容量矛盾・競合状態・413 HTMLエラー応答
- **対象**: `server.ts`（1140行目, 1243〜1255行目, 1408行目, 1748〜2015行目）
- **事象**:
  1. `MAX_GIT_REPO_BYTES` は 10 MB ですが、`express.json({ limit: '1.5mb' })` が先に弾くため 1.5 MB 超のプロジェクトは Git 同期できません。
  2. 1.5 MB 超の送信時、Express のエラーハンドラがないため JSON ではなく HTML（`PayloadTooLargeError` スタックトレース出力付き）が返ります（実機確認済み）。
  3. 同一ユーザー・プロジェクトの `repoDir` に対する排他ロックがないため、連打や並行呼び出し時に `.git/index.lock` 競合や作業ツリー破損が起き得ます。また `fs.readFileSync` / `fs.writeFileSync` の同期I/Oが他リクエストの応答も遅延させます。
  4. `/tmp/yuzucode-git`（1ユーザー最大 `30リポジトリ × 10MB = 300MB`）および `/tmp/yuzucode-ai-quota.json` は `/tmp` 保存のため、Cloud Run / Render の再起動やスケールアウトで消滅します。

### 5.4 AIクォータの事前消費による不利益
- **対象**: `server.ts`（1594〜1623行目, 1687〜1738行目）
- **事象**: Gemini API 呼び出し**前**に日次利用回数を加算しており、上流エラー（`502`）や不正レイアウト（`422`）で失敗しても回数が返還されません。
- **対策**: 同時実行制御用のインフライト予約と確定処理を分け、失敗時はロールバックしてください。

### 5.5 C++ `#include` バンドラがコメント内も展開
- **対象**: `src/utils/cppUtils.ts`（253〜262行目）
- **事象**: 行単位の正規表現で `#include "..."` を検出しているため、`/* #include "evil.h" */` のようなブロックコメント内や文字列リテラル内の記述まで結合対象になります（実測で確認済み）。また、`#pragma once` やインクルードガードを持たないヘッダの2回目インクルードも `includedSet` により無条件スキップされます。

### 5.6 モバイル幅 (`390px`) でのヘッダー衝突・ナビ見切れ
- **対象**: `src/components/IdeShellChrome.tsx`（158〜295行目）、`src/components/HomeView.tsx`（272行目）
- **事象**: 実機スクリーンショットにて以下を確認しました。
  - **IDE画面**: 左側のロゴ・プロジェクト名と、中央の `Save / Run` ボタン群が重なり操作不能に近い状態です。
  - **Home画面**: ナビゲーション欄が狭い領域に押し込まれ、`Projects` の文字が途中で切れて `Favorites / Trash / Themes / Creators / Settings` が画面から消失します。

---

## 6. パフォーマンス・保守性・UXの改善提案

| 優先度 | 対象 | 問題点 | 改善アクション |
|---|---|---|---|
| **P0** | エディタ入力性能 (`CodeEditorPane.tsx`, `App.tsx`) | 1打鍵ごとに `doc.toString()` → 4,096行の `App.tsx` 状態更新 → アウトライン再解析 → ミニマップCanvas全体再描画が同期的に走り、**46.61 ms/文字**を消費。 | 編集中テキストは CodeMirror 側（またはローカルref）に保持し、`200〜300 ms` デバウンスで `App.tsx`・IndexedDB へ反映。`drawMinimap` は `requestAnimationFrame` で間引く。 |
| **P0** | サーバー防御 (`server.ts`, `sampleParser.ts`) | 無認証コンパイル・ReDoS・413エラーHTML返却。 | 認証ガード追加、線形パース化、JSONエラーミドルウェア追加、Git同期の非同期I/O化＋リポジトリ単位ミューテックス導入。 |
| **P1** | ルール／権限整合性 (`firestore.rules`, `AiAdminModal.tsx`) | 存在確認オラクル・管理者不整合・いいね済みテーマ削除不可。 | `resource == null` 削除、管理者API一本化、削除仕様の見直し。 |
| **P1** | モバイルUI (`IdeShellChrome.tsx`, `HomeView.tsx`) | 390px幅でヘッダー重複・ナビ見切れ。 | モバイル時はツールバーをドロワー／オーバーフローメニューへ折り畳み、実行ボタンと干渉しない2段構成またはハンバーガーメニューにする。 |
| **P2** | バンドル・保守性 (`App.tsx`, `WidgetsContent.tsx`) | 1ファイル3,000〜4,000行の肥大化と初回転送 `1,462 KB`。 | 機能別Context/Storeへの分割、Home画面で使わない CodeMirror / Firestore / 各ウィジェットの `React.lazy` 遅延読込。 |
| **P2** | 初期レイアウトUX (`layouts.ts`) | 標準レイアウトで右ペイン `Terminal`・下部 `Terminal`・`Input/Output` が重複表示される。 | 初期プリセットではターミナル表示を1箇所に絞り、エディタ領域を広く確保する。 |

---

## 7. 評価できる既存実装（強み）

本リポジトリには、以下のような堅牢な設計がすでに組み込まれています。

- **安全なレンダリング**: Markdown 表示に `dangerouslySetInnerHTML` を使わず JSX 構築（`WidgetsContent.tsx`）、計算機も `eval` / `Function` ではなく再帰下降パーサー（`evaluateMathExpression`）を実装。
- **SSRF / URL検証**: サンプル取得元ドメインの厳格なホワイトリスト制限に加え、リダイレクト先（最大4ホップ）も毎回同一検証を実施（`server.ts`, `sampleParser.ts`）。
- **コマンド／引数インジェクション対策**: Git 実行に `execFile` を採用し、ID・ブランチ名・相対パスのホワイトリスト検証および `--` セパレータを徹底。コンパイラオプションも許可リストで制限。
- **自動テスト基盤**: コアロジック（`cppUtils`, `connectionEngine`, `sampleParser`, `minimap`, `aiAccessUtils`, `publicProfileUtils`, `themeUtils`, `devUtils`）が UI から分離され、58件のユニットテストが高速に動作。
