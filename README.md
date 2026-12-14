<p align="center">
  <img src="public/assets/aistudio/yuzucode-logo__1__20246843.png" alt="YuzuCode" width="220" />
</p>

# YuzuCode

**YuzuCode** は、ウィジェットを組み合わせて自由に作業環境を構築できる **C++17 / C++20 / C++23 対応オンライン IDE & 競技プログラミング向けワークスペース** です。  
CodeMirror 6 による高機能エディタ、24 列グリッドでの 5 ゾーン・ドッキングレイアウト、ノードベースの自動化（Connection Studio）、OnlineCompiler.io を利用したビルド・実行基盤をひとつの Web アプリケーションに統合しています。

---

## 主な機能

- **柔軟なウィジェットワークスペース（24 列グリッド & 5 ゾーン・ドッキング）**
  - 新規プロジェクト作成時は空白キャンバス（`Blank (No Widgets)`）からスタートし、必要なウィジェットだけを追加して自分好みの IDE を組み立てられます。
  - **Widget Store** から 36 種類の内蔵ウィジェット＋カスタムウィジェットを検索・ドラッグ＆ドロップで任意のパネルの **Left / Right / Top / Bottom / Tab（Center）** にドッキング配置できます。
  - 編集モード（Edit Mode）を有効にすると、ウィジェットの移動・タブ結合・分割・端ドラッグによるリサイズが可能です（通常時は誤操作防止のため配置・サイズ変更がロックされます）。
  - 11 種類の内蔵レイアウトプリセットとカスタムレイアウトの保存・JSON インポート／エクスポートに対応しています。

- **C++ 開発 & 競技プログラミング支援**
  - **CodeMirror 6** ベースのエディタ（シンタックスハイライト、ミニマップ、行番号、オートインデント、コードフォーマット、スニペット／アルゴリズムテンプレート挿入）。
  - 単一ファイル／複数ファイル構成プロジェクト管理、プロジェクト横断検索、C++ アウトライン解析、Side-by-Side Diff ビューア。
  - **OnlineCompiler.io** 連携による C++17 / C++20 / C++23 のリモートコンパイル・実行（標準入力、タイムアウト、メモリ／実行時間計測）。
  - テストケース管理、出力差分比較、AC/WA/TLE/RE/CE 判定、ランダムテスト生成、ストレステスト。
  - サンドボックス対応のローカル **Git クライアント**（init / stage / unstage / commit / branch / diff）。

- **Connection Studio（ノードベース自動化）**
  - ウィジェット間や条件分岐・変換ノードを視覚的に配線し、コード実行・テスト結果・各種イベントを自動連携できます。
  - テンプレート適用やグラフの JSON インポート／エクスポート、テスト実行、実行ログ・エラー検査に対応しています。

- **テーマ＆カスタマイズ**
  - 公式テーマ（Yuzu Light / Yuzu Dark / Yuzu Citrus）とコミュニティ／カスタムテーマをライブプレビュー付きで切り替えられる **Theme Store** を搭載。
  - 角丸、UI フォント、スペーシング、アクセントカラーなどの細かな外観調整、キーボードショートカット設定に対応しています。

- **ブラウザ完結の永続化（IndexedDB）**
  - プロジェクト、ソースコード、レイアウト、設定、実行履歴はすべてブラウザ内の **IndexedDB** に保存されます。JSON 形式での全体バックアップ／復元も可能です。

- **AI アシスタント（任意）**
  - `GEMINI_API_KEY` を設定すると、コード支援やレイアウト提案を行う AI アシスタント機能を利用できます。

---

## 技術スタック

- **フロントエンド**: React 19, TypeScript, Vite 8, Tailwind CSS v4, CodeMirror 6, Lucide React
- **バックエンド**: Node.js, Express (`server.ts`)
- **コンパイル・実行**: [OnlineCompiler.io](https://onlinecompiler.io/) API（サーバー側プロキシ `/api/compiler/*`）
- **AI 機能**: Google Gemini API（`@google/genai`、サーバー側プロキシ `/api/ai/*`）
- **ストレージ**: IndexedDB（クライアントローカル保存）

---

## セットアップ（ローカル開発）

### 必要環境
- Node.js 20 以上推奨（Render デフォルトの Node.js 24 対応）
- npm

### 1. 依存関係のインストール

```bash
npm install
```

### 2. 環境変数の設定

`.env.example` をコピーして `.env` を作成し、必要に応じて API キーを設定します。

```bash
cp .env.example .env
```

| 変数名 | 必須 | 説明 |
| --- | --- | --- |
| `ONLINECOMPILER_API_URL` | 任意 | デフォルトは `https://api.onlinecompiler.io` |
| `ONLINECOMPILER_API_KEY` | 任意 | OnlineCompiler.io の API キー（未設定時はゲスト用エンドポイントを時間あたり 20 回まで自動利用） |
| `GEMINI_API_KEY` | 任意 | AI アシスタントおよび AI レイアウト提案を利用する場合に設定 |

### 3. 開発サーバーの起動

```bash
npm run dev
```

起動後、ブラウザで `http://localhost:3000` にアクセスしてください（Express サーバーが Vite ミドルウェアと API ルートをポート `3000` で配信します）。

---

## スクリプト一覧

| コマンド | 内容 |
| --- | --- |
| `npm run dev` | Express + Vite 開発サーバーを起動（ポート `3000`） |
| `npm run build` | フロントエンドと `server.ts` を `dist/` にビルド |
| `npm start` | 本番モードで `dist/server.js` を起動 |
| `npm run lint` | `tsc --noEmit` による型チェック |
| `npx tsx --test src/utils/*.test.ts` | ユーティリティ／レイアウト／コネクションエンジンの単体テストを実行 |

---

## デプロイ（Render）

`render.yaml` および `RENDER_DEPLOY.md` が同梱されています。

- **Build Command**: `npm install --include=dev && npm run build`
- **Start Command**: `npm start`
- **Health Check Path**: `/api/health`

詳細は [`RENDER_DEPLOY.md`](./RENDER_DEPLOY.md) を参照してください。
