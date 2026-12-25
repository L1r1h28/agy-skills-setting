<p align="center">
  <a href="./README.md"><img alt="English" src="https://img.shields.io/badge/English-active-2563eb?style=for-the-badge" /></a>
  <a href="./README.zh-TW.md"><img alt="繁體中文" src="https://img.shields.io/badge/%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-zh--TW-475569?style=for-the-badge" /></a>
  <a href="./README.zh-CN.md"><img alt="简体中文" src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-zh--CN-475569?style=for-the-badge" /></a>
  <a href="./README.ja.md"><img alt="日本語" src="https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-ja-475569?style=for-the-badge" /></a>
</p>

# agy-skills-setting

Manage **Antigravity** built-in skills from the left sidebar or CLI to reduce default context size.

<p align="center">
  <img src="./assets/screenshot.png" alt="Built-in Skills Manager UI" width="900" />
</p>

## Features

- **Three-way mode control from the sidebar**: Switch any built-in skill between **Auto**, **Slash** (`disable-model-invocation: true`), and **Disable** (`disable-model-invocation: true` + `disable-slash-command: true`) without starting a conversation first.
- **Smaller default context without moving files**: Edits `SKILL.md` frontmatter in-place—no backup folders, no directory moves, and zero file-conflict edge cases.
- **Automatic update reconciliation**: Stores only your explicit mode overrides in `settings.json`; if an Antigravity update overwrites `SKILL.md`, your saved mode is re-applied automatically while untouched skills keep their official defaults.
- **Zero extra runtime dependencies**: Runs cross-platform on Windows, macOS, and Linux with Node.js only.
- **Multi-language ready**: Ships with English, Traditional Chinese (`zh-TW`), Simplified Chinese (`zh-CN`), and Japanese (`ja`), plus user-supplied language packs.

## Installation

### Option 1: One-Line Installer (Recommended)

Antigravity Desktop App does not bundle the `agy` CLI by default. This installs directly from the latest GitHub Release (no `agy` CLI, `git`, or `bun` required):

**macOS / Linux:**

```sh
curl -fsSL https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.sh | sh
```

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.ps1 | iex
```

Re-running the installer upgrades the plugin while preserving your `settings.json` and custom `translations/*.json`.

### Option 2: Antigravity CLI

```bash
agy plugin install https://github.com/L1r1h28/agy-skills-setting
```

### Option 3: Manual Copy / Symlink

Copy or symlink this folder to:

- **Windows**: `%USERPROFILE%\.gemini\config\plugins\agy-skills-setting`
- **macOS / Linux**: `~/.gemini/config/plugins/agy-skills-setting`

Restart or reload Antigravity after installing.

## Usage

### Left Sidebar UI

1. Open **Built-in Skills** from the left sidebar.
2. Search, filter (`All` / `Auto` / `Slash` / `Disabled`), and switch individual skills with the **Auto / Slash / Disable** segmented control or bulk-update visible skills.
3. Click a skill card to expand its full description; click outside (or press `Esc`) to collapse it.
4. Changes take effect in **new conversations**.
5. Open the top-right **gear menu** to switch **Language**, adjust **Font Size**, or click **Add Language Pack** to open `translations/` in your OS file manager.

### Skill CLI

Run the bundled CLI with Node.js (no Bun required):

- **macOS / Linux**: `<plugin-root>` = `~/.gemini/config/plugins/agy-skills-setting`
- **Windows (PowerShell)**: `<plugin-root>` = `$env:USERPROFILE\.gemini\config\plugins\agy-skills-setting`

```bash
# View current skill modes (alias: status)
node "<plugin-root>/dist/cli.mjs" list
node "<plugin-root>/dist/cli.mjs" list --filter slash --json

# Switch one or more skills to auto, slash-only, or disable
node "<plugin-root>/dist/cli.mjs" auto memory theme
node "<plugin-root>/dist/cli.mjs" slash memory theme
node "<plugin-root>/dist/cli.mjs" disable memory theme

# Or use the explicit set subcommand
node "<plugin-root>/dist/cli.mjs" set slash memory
```

Changes take effect in **new conversations**.

<details>
<summary>Translation CLI Commands</summary>

```bash
node "<plugin-root>/dist/cli.mjs" --help
node "<plugin-root>/dist/cli.mjs" keys --json
node "<plugin-root>/dist/cli.mjs" keys --locale ko --json
node "<plugin-root>/dist/cli.mjs" locales
node "<plugin-root>/dist/cli.mjs" template ko --label "한국어" --write
node "<plugin-root>/dist/cli.mjs" validate "<plugin-root>/translations/ko.json"
```

</details>

## Custom Translations

Drop `<locale>.json` files into `<plugin-root>/translations/` (or click **gear menu → Add Language Pack**):

- Resolution order: **user translation → built-in translation → English original**.
- **New languages** (anything other than `en`, `zh-TW`, `zh-CN`, `ja`) must specify a non-empty `"label"`.
- Skill entries keep exact `sourceName` and `sourceDescription` snapshots; if an upstream skill changes, it automatically falls back to the built-in translation or English original.
- A toggleable helper skill (`agy-skills-setting-translation`) is pinned at the top of the skill list. While it is enabled, you can simply ask Antigravity in chat to toggle skills or create/update translations for you—and turn it off when you don't need it.

## Development

```bash
bun install        # Install dev dependencies
bun run typecheck  # Type-check with TypeScript
bun test           # Run unit tests
bun run build      # Build dist/index.mjs and dist/cli.mjs
bun run cli --help # Run CLI from source
```

<details>
<summary>Project Structure</summary>

```text
├── assets/                   # README screenshot
├── dist/                     # Bundled MCP server (index.mjs) and CLI (cli.mjs)
├── skills/                   # Bundled toggleable helper skill
├── translations/             # User-supplied <locale>.json language packs
├── src/
│   ├── cli.ts                # CLI entrypoint
│   ├── index.ts              # MCP server entrypoint
│   ├── shared/               # i18n, MCP stdio router, paths, open-folder, user translations
│   └── features/
│       ├── skills/           # Skill discovery, frontmatter patching, preference reconciliation, MCP tools
│       └── ui/               # Sidebar UI template, styles, and skill-card component
├── tests/
│   └── skills.test.ts
├── install.sh                # macOS / Linux release installer
├── install.ps1               # Windows release installer
├── mcp_config.json
├── plugin.json
└── package.json
```

</details>

## License

[MIT](./LICENSE)
