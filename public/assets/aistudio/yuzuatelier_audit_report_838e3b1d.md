# YuzuAtelier（YuzuCode）不具合・脆弱性・性能監査および改修報告書

- **対象リポジトリ**: `https://github.com/nkb45/YuzuAtelier`
- **監査対象規模**: 60ファイル / 45,000行（TypeScript / React 19 / Express / Firestore Rules）
- **ビルド・テスト基準状態**:
  - `tsc --noEmit`: 0エラー（通過）
  - ユニットテスト (`src/utils/*.test.ts`): 55 / 55 件合格（4.96秒）
  - `npm run build`: 8.74秒 / 出力 `dist/` 合計 3.1 MB
  - `bun audit`: moderate 4件（`glob`, `minimatch`）

---

## 1. エグゼクティブサマリー

YuzuCode は IDE・競技プログラミング支援・ノード連携（Connection Studio）・テーマストア・AI支援までを網羅した完成度の高いアプリですが、**公開マルチユーザー環境（Render 等）で運用する前提のセキュリティ境界** と **大規模化に伴う React / IndexedDB / サーバー連携の設計負荷** に重大な課題があります。

### 優先対応ランク定義
| 優先度 | 基準 | 対応時期 |
| --- | --- | --- |
| **P0（最優先）** | 無認証アクセス・他者データ閲覧/改ざん・課金/API枠枯渇に直結 | **公開・デプロイ前に必須修正** |
| **P1（高）** | 日常利用で壊れる主要機能バグ・セキュリティルール抜け・データ消失リスク | **次回リリースまでに対応** |
| **P2（中）** | 入力遅延（カクつき）・堅牢性不足・保守性低下 | **段階的リファクタリングで解消** |
| **P3（低）** | 開発依存の整理・エッジケース・文言不整合 | **余裕時に対応** |

---

## 2. 修正項目一覧（優先度順）

### P0-1. `/api/git/*` の無認証・テナント未分離の共有ディレクトリ
* **カテゴリ**: セキュリティ（重大）
* **該当箇所**: `server.ts:665`, `1030-1037`, `1489-1737`
* **現状の問題**:
  * `/api/git/sync-status`, `/init`, `/stage`, `/unstage`, `/commit`, `/diff`, `/branch`, `/checkout` の全エンドポイントに認証チェックがありません。
  * 作業ディレクトリが `/tmp/yuzucode-git/<projectId>` と全ユーザー共通になっており、任意の `projectId` を指定すれば他ユーザーのリポジトリを閲覧（`checkout` の `branchFiles` や `diff`）・上書き・コミット・削除できます。
  * 容量やリポジトリ数の上限がないため、任意の `projectId` を送り続けてサーバーの `/tmp` ディスクを枯渇させることも可能です。
* **修正方針**:
  1. 全 `/api/git/*` ルートに `verifyFirebaseUser` ミドルウェア（ID Token 検証＋`email_verified` 確認）を適用する。
  2. ディレクトリ構造を `/tmp/yuzucode-git/<uid>/<projectId>` のようにユーザー UID で完全に分離する。
  3. 1ユーザーあたりのリポジトリ数上限・1リポジトリあたりの総サイズ上限（例：10MB）とレート制限を設ける。

---

### P0-2. `/api/compiler/*` および `/api/samples/fetch` の無認証・レート制限なし
* **カテゴリ**: セキュリティ（高）
* **該当箇所**: `server.ts:1743-1834`, `1909-2024`
* **現状の問題**:
  * コンパイル実行 API（`/api/compiler/compile`, `/run`, `/api/judge0/*`）と問題サンプル取得 API（`/api/samples/fetch`）に認証も IP 単位のレート制限もありません。
  * サーバーに `ONLINECOMPILER_API_KEY` を設定している場合、外部からの連続リクエストで API クォータや利用枠を消費されます（未設定時はサーバーIPのゲスト枠 20回/時 が即枯渇します）。
  * `/api/samples/fetch` を踏み台にした連続取得により、Render サーバーの IP が AtCoder / Codeforces 等からブロックされるおそれがあります。
* **修正方針**:
  1. IP 単位（＋ログイン時は UID 単位）のレート制限ミドルウェアを導入する（例：コンパイル 15回/分、サンプル取得 10回/分）。
  2. 有償キーを運用する場合は `/api/compiler/*` にサインイン必須またはCAPTCHA/ターンstile等の保護を検討する。
  3. `/api/samples/fetch` には同一 URL に対する短時間キャッシュ（例：5〜15分）を入れて上流サイトへの負荷を下げる。

---

### P0-3. AI クォータ制御の同時実行バイパスと一時エラー時の制限解除
* **カテゴリ**: セキュリティ（高） / サーバー信頼性
* **該当箇所**: `server.ts:95`, `248-283`, `349-492`, `1337-1349`, `1431-1443`
* **現状の問題**:
  1. **同時実行による上限突破**: `checkAiRpdPreFlight()` で残回数を判定してから `await generateStructuredJson()` を呼び、完了後に `recordAiRpdUsage()` で加算しています。残り 1 回の状態で並列リクエストを送ると、全リクエストが通過して Gemini API が複数回実行されます。
  2. **停止設定の一時バイパス**: `getLiveAiConfig()` (`server.ts:248-283`) は Firestore 取得が 3 秒タイムアウト等で失敗した際、デフォルト値（`aiEnabled: true`）を **15 秒間グローバルキャッシュに保存**します。管理者が AI を緊急停止しても、通信エラーが起きると最大 15 秒間 AI が再有効化されます。
  3. **揮発・同期I/O**: 利用履歴が `/tmp/yuzucode-ai-quota.json` 保存のためサーバー再起動や複数インスタンス化でリセットされ、さらに毎リクエスト `fs.writeFileSync` でイベントループを止めています。
* **修正方針**:
  1. Pre-flight 時点で「仮確保（カウント加算）」し、Gemini API 呼び出し前にリクエストが明らかな入力不備で落ちた場合のみ戻す設計に変更する（同時並列を確実に防ぐ）。
  2. `getLiveAiConfig()` の取得失敗時はデフォルト値をキャッシュに書き込まない（または前回の正常値を保持し、取得不可時は安全側＝停止または最小制限へ倒す）。
  3. 永続化を `/tmp` ファイルから Firestore（または Redis 等の外部ストア）のトランザクションへ移行する。

---

### P0-4. `GitClientWidget` が 1 文字入力するごとに `/api/git/sync-status` を連続実行するバグ
* **カテゴリ**: バグ / サーバー過負荷（重大）
* **該当箇所**: `src/components/AdvancedWidgets.tsx:1370-1399`
* **現状の問題**:
  * `syncPayload` が `ctx.project.files` に依存し、`refreshGit` が `syncPayload` に依存し、`useEffect` が `refreshGit` に依存しています。
  * そのため `GitClientWidget` を開いた状態でエディタに 1 文字タイプするたびに `POST /api/git/sync-status` が発火し、全ファイル送信＋サーバー側ディスク書込＋`git` サブプロセス起動が連発します。
* **修正方針**:
  * `refreshGit` の自動発火から `ctx.project.files` の内容依存を外し、「プロジェクト切替時／ファイル数変化時／手動更新ボタン／明示保存（Ctrl+S）後」または 2 秒以上のデバウンス後にのみ同期するよう修正する。

---

### P1-1. 管理者メールアドレスのソースコード直書きとクライアント露出
* **カテゴリ**: セキュリティ（中〜高）
* **該当箇所**: `src/utils/aiAccessUtils.ts:1-4, 36-42`, `src/utils/aiAccessUtils.test.ts:37`, `src/components/AccountMenu.tsx:146`, `firestore.rules:35`, `security_spec.md:24`
* **現状の問題**:
  * 個人メールアドレスが公開リポジトリとブラウザ向けビルド成果物に露出しており、さらに `parseAdminEmails()` が環境変数の有無にかかわらず常にその2件を追加します。
* **修正方針**:
  1. `DEFAULT_BOOTSTRAP_ADMIN_EMAILS` を削除し、`parseAdminEmails()` は `process.env.AI_ADMIN_EMAILS` のみを受け取る純粋関数にする。
  2. `AccountMenu.tsx:146` の管理者表示判定を `/api/ai/quota` の `isAdmin` または Firestore の `/admins/{uid}` 取得結果に置き換える。
  3. `firestore.rules:35` のメアド判定を削除して `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` に一本化し、Firebase Console で自分の UID を `admins` コレクションへ登録する。
  4. テスト・`security_spec.md` の記載をダミーアドレス（`admin@example.com` 等）に変更する。
  5. （任意）Git の過去履歴からも完全に消したい場合は `git filter-repo` 等で履歴を書き換える。

---

### P1-2. `firestore.rules` と画像 URL の検証漏れ（テーマ・プロフィール周り）
* **カテゴリ**: セキュリティ（中）
* **該当箇所**: `firestore.rules:40-42, 101, 126, 132, 165, 171-173, 525-549`, `src/services/themeStoreService.ts:144`
* **現状の問題**:
  1. `isValidColorToken(val)` が文字数（3〜64文字）しか見ないため、Firestore 直接書き込みで `colors.*` や `bannerColor` に任意の文字列を入れられます。
  2. `publishedThemes.tags` が `tags[0]` しか検証しておらず、`tags[1]`〜`tags[7]` に不正な型の値が入ります。
  3. `publishedThemes.authorPhotoUrl` (`firestore.rules:165`) と `users/{uid}.photoURL` (`101`) に URL スキーム制限がなく、`publicProfiles` (`126, 132`) も非暗号化の `http://` を許容しています（※`<img>` 経由でスクリプトは実行されませんが、トラッキングや混在コンテンツ、将来の機能改修時の脆弱性原因になります）。
  4. テーマ削除（unpublish）時に `likes/{userId}` サブコレクションが削除されず孤立データとして残ります。
* **修正方針**:
  1. `isValidColorToken` に hex / `rgb()` / `rgba()` の正規表現検証を追加する。
  2. `photoURL`, `authorPhotoUrl`, `websiteUrl` をすべて `^https://.*$`（HTTPS のみ）に統一し、`themeStoreService.ts` / `publicProfileService.ts` の読み取り側でも同様に検証する。
  3. テーマ unpublish 時は Cloud Functions またはクライアント側バッチで `likes` の整理、もしくは「削除」ではなく `status: 'unpublished'` への更新で扱う設計を検討する。

---

### P1-3. サブディレクトリ配下のファイルが Git 同期・ブランチ切替で消えるバグ
* **カテゴリ**: バグ（高）
* **該当箇所**: `server.ts:1085-1091`, `1720-1728`
* **現状の問題**:
  * `syncProjectFilesToRepo` の不要ファイル削除と `/api/git/checkout` のファイル読み込みが、ともにトップレベル（`fs.readdirSync(repoDir)` 非再帰）のみ対象にしています。
  * `src/main.cpp` のようなサブディレクトリ内のファイルは、削除してもサーバーに残り、別ブランチへ切り替えるとプロジェクトから消失します。
* **修正方針**:
  * `.git` ディレクトリを除外して再帰走査するヘルパー関数を作成し、クリーンアップと `branchFiles` 収集の両方で使用する。

---

### P1-4. マルチファイル C++ コンパイル未対応 ＆ コンパイラオプション無効
* **カテゴリ**: 機能欠陥（高）
* **該当箇所**: `src/App.tsx:2296-2332, 2393-2426`, `server.ts:867-875, 979-981`
* **現状の問題**:
  * 複数ファイルプロジェクトをサポートしているにもかかわらず、コンパイル／テスト実行時は常に `activeFile.content` 単一ファイルしか送信されません。
  * UI で設定した `-O2` や `-DLOCAL` 等のオプションは OnlineCompiler.io に渡されておらず、`note` に参考情報として表示されるだけです。
* **修正方針**:
  * 自作ヘッダ（`#include "..."`）を展開結合するか、実行バックエンド側の制約として「単一翻訳単位モード／非対応フラグ」の仕様を UI 上で明確に明示する（`-D...` 等をサポートする場合はコード先頭への `#define` 注入または対応コンパイラ基盤への切替を検討）。

---

### P1-5. タブ切替でコードエディタの Undo 履歴が別ファイルと混線するバグ
* **カテゴリ**: バグ（高）
* **該当箇所**: `src/components/CodeEditorPane.tsx:501-596, 650-662`
* **現状の問題**:
  * タブを切り替えた際に同一 `EditorView` のドキュメントを丸ごと置換しているため、ファイル B に切り替えた直後に `Ctrl+Z` を押すとファイル A のソースコードに戻ります。
* **修正方針**:
  * `Map<fileId, EditorState>` でファイルごとに `EditorState`（Undo 履歴とカーソル・スクロール位置）を保持し、タブ切替時は `view.setState(...)` で切り替える。

---

### P1-6. ゴミ箱移動／復元時の React 19 非同期状態更新バグ
* **カテゴリ**: バグ（中〜高）
* **該当箇所**: `src/App.tsx:1548-1575`
* **現状の問題**:
  * `setProjects(prev => ...)` のコールバック内でローカル変数 `updated` を代入し、その直後の `if (updated)` で IndexedDB 保存を実行しています。React 19 のバッチ処理下では updater が遅延実行され、`updated === null` のまま保存がスキップされる可能性があります。また `updatedAt` が更新されません。
* **修正方針**:
  * `projects` 配列から対象プロジェクトを先に算出して新しいオブジェクト（`trashedAt` と `updatedAt` を更新）を作り、そのオブジェクトを `setProjects` と `saveProjectToDb` の両方へ渡す。

---

### P1-7. ストレステストが停止できず、API 制限に即達する問題
* **カテゴリ**: バグ / 実用性（中）
* **該当箇所**: `src/App.tsx:2508-2555`
* **現状の問題**:
  * `runStressTest` が `AbortController` を使わず、`setExecutionPhase('running')` も更新しないため、Stop ボタンで止まりません。また 1 試行あたり 2 リクエスト消費します。
* **修正方針**:
  * `activeExecAbortRef` と `setExecutionPhase` を接続し、ループごとに `signal.aborted` を確認する。また入力生成や進捗表示、同一コードの連続コンパイル回数削減を検討する。

---

### P1-8. エラーログ／トーストへの個人情報（Email/UID）混入
* **カテゴリ**: セキュリティ（中）
* **該当箇所**: `src/firebase.ts:61-85`
* **現状の問題**:
  * `handleFirestoreError()` が `auth.currentUser.email` や `uid`・プロバイダ情報を JSON に含めて `console.error` と `throw new Error(...)` に渡しており、エラー時に画面トーストへメール等が表示されるリスクがあります。
* **修正方針**:
  * 投げるエラーと画面表示用メッセージにはユーザーに安全な要約（操作種別・対象パス・エラーコード）のみを含め、PII（`email` 等）を含めない。

---

### P2-1. `App.tsx` 周辺の性能ボトルネック（毎キーストローク全画面再描画 & 50件シリアライズ）
* **カテゴリ**: パフォーマンス・設計（高負荷）
* **該当箇所**: `src/App.tsx:626-633, 3050-3052, 3065-3123`, `src/utils/storage.ts:353-470`
* **現状の問題**:
  1. `ideContext` が毎レンダーで新規生成され、さらに `onCursorPositionChange` がカーソル移動のたびに `App` 全体の state を更新するため、矢印キー移動だけで 3,878 行の `App` 配下が再レンダリングされます。
  2. サインイン中、1 文字打つたびに最大 50 プロジェクトを丸ごと `JSON.stringify` してハッシュ比較しています。
  3. `window.addEventListener('keydown', ...)` が `activeProject` 変更のたびに解除・再登録されています。
  4. IndexedDB が毎回 `open()` / `close()` を繰り返しています。
* **修正方針**:
  * カーソル位置は独立した小さな Context/Ref、または `IdeShellChrome` のステータスバー購読のみへ分離する。
  * クラウド同期の差分判定はプロジェクトごとの `updatedAt` または dirty フラグ（変更された `projectId` のみ追跡）に変え、全プロジェクトの `JSON.stringify` を廃止する。
  * `ideContext` のコールバックを安定化し `useMemo` でメモ化する。
  * `storage.ts` で `IDBDatabase` 接続をシングルトンで再利用する。

---

### P2-2. アカウント切替時のローカル作業データ消失と 50 件上限の切り捨て
* **カテゴリ**: バグ / データ保全（中）
* **該当箇所**: `src/App.tsx:461-514, 630, 707`
* **現状の問題**:
  * 別アカウントでログインするとローカルの IndexedDB データが事前確認なくクラウド側で上書きされます（ログアウト中に作成したプロジェクトが消える）。
  * また 51 件以上プロジェクトがあると無言で同期対象外になります。
* **修正方針**:
  * ローカルに未同期プロジェクトが存在する場合は、上書き前に「統合 / 破棄 / エクスポート」の確認ダイアログを出す。50件制限は UI 上で明示するかページネーション対応する。

---

### P2-3. Connection Engine の正規表現フリーズとバックアップ検証不足
* **カテゴリ**: セキュリティ / 堅牢性（中）
* **該当箇所**: `src/utils/connectionEngine.ts:819, 888-895`, `src/utils/storage.ts:166-209, 532-563`
* **現状の問題**:
  * `evaluatePredicate` が外部インポート可能な設定値から無制限に `new RegExp(rightStr)` を生成・実行するため、複雑な正規表現でブラウザタブが固まる危険があります。`getValueByPath` は `__proto__` / `constructor` 等のプロパティにもアクセスできます。
  * `mergeGlobalSettings` の `...src` 展開と `validateBackupPayload` のチェック不足により、欠損・不正型の JSON バックアップを読み込むと画面がクラッシュします。
* **修正方針**:
  * 正規表現の文字数制限・安全化（または RE2 相当のサブセット／タイムアウト管理）と、`__proto__` / `constructor` / `prototype` のアクセス拒否を追加する。
  * `mergeGlobalSettings` は許可キーのみホワイトリストコピーし、`validateBackupPayload` で `files`, `workspace`, `compiler` の配列・オブジェクト型を厳密に検証する。

---

### P2-4. HTTP セキュリティヘッダの追加
* **カテゴリ**: セキュリティ（中）
* **該当箇所**: `server.ts:1183-1187`
* **現状の問題**: `X-Content-Type-Options` と `Referrer-Policy` はありますが、`Content-Security-Policy`（CSP）や `Strict-Transport-Security` がありません。
* **修正方針**: Google Fonts / Firebase Auth / Firestore 等を許可した適切な CSP ヘッダを本番配信時に付与する。

---

### P3-1. `cppUtils.ts` のパーサ不整合とパッケージ管理の整理
* **カテゴリ**: バグ / メンテナンス（低）
* **該当箇所**: `src/utils/cppUtils.ts:58-75, 1133-1241`, `package.json:13-50`
* **現状の問題**:
  * `evaluateMathExpression` がコメント記載の `&` / `|` に非対応で、`^` が XOR ではなく累乗、`1e-5` の指数表記がエラーになります。
  * `formatCppCode` が生文字列リテラル `R"(...)"` や行中ブロックコメント、ネストクラスのアクセス指定子でインデントを誤判定します。
  * `package.json` で `eslint` や `vite` 等が `dependencies` に入っており、`bun audit` で `glob` / `minimatch` の moderate 警告（4件）が出ています。
* **修正方針**:
  * 数式パーサのトークナイザで `e[+-]?\d+` をサポートし、ドキュメントを実装と一致させる。
  * ビルド・Lint 系パッケージを `devDependencies` へ移動し、依存更新（`vite-plugin-pwa` / `eslint` 系）で監査警告を解消する。

---

## 3. 実測ベンチマーク・静的計測サマリー

### 純粋ロジック計測結果（Node.js v22.24.0 + tsx）
| 処理名 | テスト条件 | 平均処理時間 | 所見 |
| --- | --- | --- | --- |
| `formatCppCode` | 2,000 行 / 5,000 行 | 4.51 ms / 6.96 ms | 高速 |
| `parseCppOutline` | 5,000 行 | 9.60 ms | 実用範囲（入力デバウンス推奨） |
| `tokenizeMinimapLine` | 5,000 行全体 | 22.47 ms | 描画時は可視範囲のみのため軽量 |
| `computeSideBySideDiff` | 300行 / 630行 | 7.12 ms / 10.63 ms | 線形フォールバックが機能 |
| `executeConnectionPropagation` | 20 ノード直列 | 0.032 ms | 極めて高速 |
| `extractSamplesFromHtml` | 100 KB HTML | 0.372 ms | 高速 |

### 規模・バンドル計測結果
* **肥大化ファイル（1,000行超が 16 本）**: `src/App.tsx` (3,878行), `src/components/WidgetsContent.tsx` (3,001行), `src/utils/connectionEngine.ts` (2,102行), `server.ts` (2,055行) など。今後の改修効率を上げるため、`App.tsx` は **状態管理（Project / Workspace / CloudSync / Execution）のカスタムフック分割** を推奨します。

---

## 4. 修正後の検証チェックリスト

改修を適用した後、以下を順に確認してください。
1. **認証境界テスト**: 未ログイン（Authorization ヘッダなし）で `/api/git/*` および `/api/ai/*` に POST し、`401` が返ること。別ユーザーの UID で同じ `projectId` の `/api/git/sync-status` を叩いても別ディレクトリ扱いになること。
2. **クォータ競合テスト**: 残り 1 回の状態で `/api/ai/assist` へ 3 リクエストを `Promise.all` で同時送信し、1 件のみ成功し残り 2 件が `429` になること。
3. **バンドル検査**: `npm run build` 後の `dist/assets/*.js` 内を自身のメールアドレスで grep し、1件もヒットしないこと。
4. **GitClient & Editor 動作確認**: `GitClientWidget` を開いたままコードを入力してもネットワークタブで `/api/git/sync-status` が連発しないこと。またサブディレクトリ（例：`src/sub.cpp`）のブランチ切替と、別タブ切替直後の `Ctrl+Z` が他ファイルに影響しないこと。
5. **自動テスト・ビルド確認**: `npm run lint`（`tsc --noEmit`）、`npx tsx --test src/utils/*.test.ts`、`npm run build` がすべてエラー 0 で通ること。
