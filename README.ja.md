<p align="center">
  <a href="./README.md"><img alt="English" src="https://img.shields.io/badge/English-en-475569?style=for-the-badge" /></a>
  <a href="./README.zh-TW.md"><img alt="繁體中文" src="https://img.shields.io/badge/%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-zh--TW-475569?style=for-the-badge" /></a>
  <a href="./README.zh-CN.md"><img alt="简体中文" src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-zh--CN-475569?style=for-the-badge" /></a>
  <a href="./README.ja.md"><img alt="日本語" src="https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-active-2563eb?style=for-the-badge" /></a>
</p>

# agy-skills-setting

**Antigravity** の公式組み込みスキル（`~/.gemini/antigravity/builtin/skills/`）を左サイドバーの全画面ページ（`global`）からオン／オフし、デフォルトのコンテキスト消費を抑えるための軽量 MCP App プラグインです。

## 主な特徴

- **左サイドバー専用の入口**：`global` entrypoint のみを登録し、右サイドペイン（`aux_pane`）を圧迫しません。会話を開始しなくても開けます。
- **コンテキスト消費を最小限に**：管理用ツールはすべて `visibility: ["app"]` に設定されており、モデル側には一切表示されません。
- **公式テーマ CSS をそのまま利用**：MCP App / host の `styles.variables`（`--color-background-*`、`--color-text-*`、`--color-border-*`、`--color-ring-*`、`--font-sans`）を使用し、ライト／ダークテーマにリアルタイム追従します。
- **アップデート優先の保護機能**：無効化したスキルは `<plugin-root>/disabled-skills/` に移動されます（**`skills/` 配下ではない**ため、誤って読み込まれません）。Antigravity の更新で新版が `builtin/skills/` に復元された場合、常に公式最新版を優先し、古いバックアップで上書きすることはありません。
- **ランタイム依存ゼロ**：Bun と TypeScript で開発し、クロスプラットフォームな単一ファイル `dist/index.mjs` にバンドルして `node` で実行します。
- **Lingui のコロケーション多言語対応**：英語はコード内に直接記述するため `en` の翻訳ファイルは不要です。各機能フォルダ直下の `.po` ファイルで繁体字中国語・簡体字中国語・日本語の自然な UI を提供します。組み込み `SKILL.md` 本体は現時点では翻訳しません。

## ディレクトリ構成

機能スライス（Feature-Sliced）＋ Lingui コロケーション構成を採用しています：

```text
├── README.md
├── README.zh-TW.md
├── README.zh-CN.md
├── README.ja.md
├── lingui.config.ts
├── plugin.json
├── mcp_config.json
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts
│   ├── types.d.ts
│   ├── shared/
│   │   ├── i18n.ts               # 軽量 .po パーサー & 補間ヘルパー
│   │   ├── mcp-protocol.ts       # 軽量 MCP stdio JSON-RPC 2.0 ルーター
│   │   └── paths.ts              # 安全なパス解決（builtin/skills & disabled-skills）
│   └── features/
│       ├── skills/
│       │   ├── locales/          # 機能直下に配置された Lingui 翻訳カタログ
│       │   │   ├── zh-TW/messages.po
│       │   │   ├── zh-CN/messages.po
│       │   │   └── ja/messages.po
│       │   ├── skill.types.ts
│       │   ├── skill.frontmatter.ts
│       │   ├── skill.fs.ts       # 安全な移動・競合検出・最新版優先ロジック
│       │   ├── skill.i18n.ts
│       │   └── skill.tools.ts    # app-only MCP ツール
│       └── ui/
│           ├── locales/          # 機能直下に配置された Lingui 翻訳カタログ
│           │   ├── zh-TW/messages.po
│           │   ├── zh-CN/messages.po
│           │   └── ja/messages.po
│           ├── ui.i18n.ts
│           ├── ui.styles.ts      # 公式 host CSS 変数 & スタイル
│           ├── ui.template.ts    # 単一ファイル埋め込み HTML/CSS/JS UI
│           └── ui.resource.ts    # ui:// リソース & global エントリポイント
└── tests/
    └── skills.test.ts
```

## 開発コマンド

```bash
bun test        # ユニットテストを実行（更新保護・i18n 検証を含む）
bun run build   # クロスプラットフォームな dist/index.mjs を生成（node 用）
bun run start   # Bun で MCP stdio サーバーを直接起動
```

## インストール（クロスプラットフォーム対応）

デフォルトで `node` + `${PLUGIN_ROOT}/dist/index.mjs` を使用し、**ハードコードされたパスはありません**。Windows / macOS / Linux のいずれでも動作します。

### 方法 1：ワンラインインストール（`agy` CLI・`git`・`bun` 不要）

Antigravity デスクトップ版には標準で `agy` CLI が同梱されないため、最新の GitHub Release から直接インストールできます：

**macOS / Linux:**

```sh
curl -fsSL https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.sh | sh
```

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.ps1 | iex
```

再実行すると `settings.json`、`disabled-skills/`、`translations/*.json` を保持したまま更新できます。

### 方法 2：Antigravity CLI

```bash
agy plugin install https://github.com/L1r1h28/agy-skills-setting
```

### 方法 3：手動コピー／リンク

このフォルダを次の場所へコピーまたはシンボリックリンクしてください：

- **Windows**: `%USERPROFILE%\.gemini\config\plugins\agy-skills-setting`
- **macOS / Linux**: `~/.gemini/config/plugins/agy-skills-setting`

Antigravity を開くかリロードすると、左サイドバーに **Built-in Skills** が表示されます。切り替え内容は**新しい会話**から反映されます。

## カスタム翻訳と CLI

- 右上の **歯車メニュー → 言語パックを追加** で `<plugin-root>/translations/` を OS のファイルマネージャーで開けます。
- `<locale>.json` を配置すると追加・上書きできます（優先順位：**ユーザー → 組み込み → 英語原文**）。新言語は `"label"` が必須です。
- 一覧の先頭に個別にオン／オフ可能な翻訳支援スキル（`agy-skills-setting-translation`）が固定表示されます。
- CLI コマンド：

```bash
bun run cli --help
bun run cli keys --json
bun run cli template ko --label "한국어" --write
bun run cli validate
```

> **注意**：このプラグインは `~/.gemini/antigravity/builtin/skills/` 内のフォルダを移動します。Antigravity のアップデートで無効化したスキルの新版が復元される場合がありますが、同名の新版を検出した際は常に公式最新版を保持し、古いバックアップで上書きしません。
