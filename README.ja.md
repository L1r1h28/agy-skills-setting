<p align="center">
  <a href="./README.md"><img alt="English" src="https://img.shields.io/badge/English-en-475569?style=for-the-badge" /></a>
  <a href="./README.zh-TW.md"><img alt="繁體中文" src="https://img.shields.io/badge/%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-zh--TW-475569?style=for-the-badge" /></a>
  <a href="./README.zh-CN.md"><img alt="简体中文" src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-zh--CN-475569?style=for-the-badge" /></a>
  <a href="./README.ja.md"><img alt="日本語" src="https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-active-2563eb?style=for-the-badge" /></a>
</p>

# agy-skills-setting

**Antigravity** の組み込みスキルを左サイドバーまたは CLI からオン／オフし、デフォルトの context サイズを抑えます。

<p align="center">
  <img src="./assets/screenshot.png" alt="Built-in Skills Manager UI" width="900" />
</p>

## 主な特徴

- **サイドバーから 3 モードを直接切り替え**：会話を開始せずに、各組み込みスキルを **自動（Auto）**・**コマンドのみ（Slash、`disable-model-invocation: true`）**・**無効（Disable、`disable-model-invocation: true` + `disable-slash-command: true`）** に切り替えられます。
- **ディレクトリ移動なしで context を削減**：`SKILL.md` の frontmatter を直接更新するため、バックアップフォルダや移動競合が発生しません。
- **アップデート時の自動再適用**：`settings.json` には明示的に変更した設定のみを保存。公式アップデートで `SKILL.md` が上書きされても保存済みモードを自動で再適用し、未変更スキルは公式デフォルトを維持します。
- **クロスプラットフォーム・追加依存ゼロ**：Node.js だけで Windows / macOS / Linux のいずれでも動作します。
- **多言語対応**：英語・繁体字中国語（`zh-TW`）・簡体字中国語（`zh-CN`）・日本語（`ja`）を同梱し、カスタム言語パックにも対応しています。

## インストール

### 方法 1：ワンラインインストール（推奨）

Antigravity デスクトップ版には標準で `agy` CLI が同梱されないため、最新の GitHub Release から直接インストールできます（`agy` CLI・`git`・`bun` 不要）：

**macOS / Linux：**

```sh
curl -fsSL https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.sh | sh
```

**Windows（PowerShell）：**

```powershell
irm https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.ps1 | iex
```

再実行すると `settings.json` とカスタムの `translations/*.json` を保持したままアップグレードできます。

### 方法 2：Antigravity CLI

```bash
agy plugin install https://github.com/L1r1h28/agy-skills-setting
```

### 方法 3：手動コピー／リンク

このフォルダを次の場所へコピーまたはシンボリックリンクしてください：

- **Windows**：`%USERPROFILE%\.gemini\config\plugins\agy-skills-setting`
- **macOS / Linux**：`~/.gemini/config/plugins/agy-skills-setting`

インストール後、Antigravity を再起動またはリロードしてください。

## 使い方

### Left Sidebar UI（左サイドバー UI）

1. 左サイドバーから **Built-in Skills** を開きます。
2. 検索やモードフィルター（`すべて` / `自動` / `コマンド` / `無効`）を使い、**自動 / コマンド / 無効** のセグメントボタンで個別または一括変更できます。
3. スキルカードをクリックすると説明文の全文を展開でき、外側をクリック（または `Esc`）すると閉じます。
4. 変更は**新しい会話**から反映されます。
5. 右上の **歯車メニュー** から **言語** の切り替え、**フォントサイズ** 調整、**言語パックを追加**（OS のファイルマネージャーで `translations/` を開く）が行えます。

### Skill CLI（コマンドライン操作）

同梱 CLI を Node.js で直接実行できます（Bun 不要）：

- **macOS / Linux**：`<plugin-root>` = `~/.gemini/config/plugins/agy-skills-setting`
- **Windows（PowerShell）**：`<plugin-root>` = `$env:USERPROFILE\.gemini\config\plugins\agy-skills-setting`

```bash
# 現在のモードを確認（エイリアス：status）
node "<plugin-root>/dist/cli.mjs" list
node "<plugin-root>/dist/cli.mjs" list --filter slash --json

# 1 つ以上のスキルを auto / slash / disable に切り替え
node "<plugin-root>/dist/cli.mjs" auto memory theme
node "<plugin-root>/dist/cli.mjs" slash memory theme
node "<plugin-root>/dist/cli.mjs" disable memory theme

# または set サブコマンドを使用
node "<plugin-root>/dist/cli.mjs" set slash memory
```

変更は**新しい会話**から反映されます。

<details>
<summary>翻訳用 CLI コマンド</summary>

```bash
node "<plugin-root>/dist/cli.mjs" --help
node "<plugin-root>/dist/cli.mjs" keys --json
node "<plugin-root>/dist/cli.mjs" keys --locale ko --json
node "<plugin-root>/dist/cli.mjs" locales
node "<plugin-root>/dist/cli.mjs" template ko --label "한국어" --write
node "<plugin-root>/dist/cli.mjs" validate "<plugin-root>/translations/ko.json"
```

</details>

## カスタム翻訳

`<locale>.json` を `<plugin-root>/translations/` に配置してください（または **歯車メニュー → 言語パックを追加**）：

- 優先順位：**ユーザー翻訳 → 組み込み翻訳 → 英語原文**。
- **新言語**（`en`、`zh-TW`、`zh-CN`、`ja` 以外）は空でない `"label"` が必須です。
- スキル翻訳は元の `sourceName` / `sourceDescription` と照合し、上流が変更された場合は自動で組み込み翻訳または英語原文へ戻ります。
- 一覧の先頭に個別にオン／オフ可能な支援スキル（`agy-skills-setting-translation`）が固定表示されます。オンにしておけば、チャットから Antigravity に直接スキルのオン／オフや翻訳パックの作成・更新を頼むことができ、不要な時はオフにできます。

## 開発

```bash
bun install        # 開発依存をインストール
bun run typecheck  # TypeScript 型チェック
bun test           # ユニットテストを実行
bun run build      # dist/index.mjs と dist/cli.mjs をビルド
bun run cli --help # ソースから CLI を実行
```

<details>
<summary>ディレクトリ構成</summary>

```text
├── assets/                   # README スクリーンショット
├── dist/                     # バンドル済み MCP server (index.mjs) と CLI (cli.mjs)
├── skills/                   # 個別にオン／オフ可能な同梱スキル
├── translations/             # ユーザー追加の <locale>.json 言語パック
├── src/
│   ├── cli.ts                # CLI エントリポイント
│   ├── index.ts              # MCP server エントリポイント
│   ├── shared/               # i18n、MCP stdio ルーター、パス、フォルダ起動、ユーザー翻訳
│   └── features/
│       ├── skills/           # スキル検出、frontmatter 更新、設定再適用、MCP tools
│       └── ui/               # サイドバー UI テンプレート、スタイル、skill-card
├── tests/
│   └── skills.test.ts
├── install.sh                # macOS / Linux インストーラー
├── install.ps1               # Windows インストーラー
├── mcp_config.json
├── plugin.json
└── package.json
```

</details>

## ライセンス

[MIT](./LICENSE)
