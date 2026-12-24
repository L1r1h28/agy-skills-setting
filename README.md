<p align="center">
  <a href="./README.md"><img alt="English" src="https://img.shields.io/badge/English-active-2563eb?style=for-the-badge" /></a>
  <a href="./README.zh-TW.md"><img alt="繁體中文" src="https://img.shields.io/badge/%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-zh--TW-475569?style=for-the-badge" /></a>
  <a href="./README.zh-CN.md"><img alt="简体中文" src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-zh--CN-475569?style=for-the-badge" /></a>
  <a href="./README.ja.md"><img alt="日本語" src="https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-ja-475569?style=for-the-badge" /></a>
</p>

# agy-skills-setting

A lightweight, full-page left sidebar (`global`) MCP App plugin for **Antigravity** that lets you toggle official built-in skills (`~/.gemini/antigravity/builtin/skills/`) on or off to reduce default context size.

## Features

- **Left Sidebar Entrypoint Only**: Registers only the `global` entrypoint (no `aux_pane`), so you can manage skills without opening a conversation first.
- **Near-Zero Context Overhead**: All read/write management tools use `visibility: ["app"]`, keeping them completely hidden from the model.
- **Native Antigravity Theme CSS**: Uses the official MCP App / host `styles.variables` (`--color-background-*`, `--color-text-*`, `--color-border-*`, `--color-ring-*`, `--font-sans`) and adapts live to light/dark theme changes.
- **Update-Wins Protection**: Disabled skills are moved to `<plugin-root>/disabled-skills/` (**outside `skills/`**, so Antigravity never loads them). If an Antigravity update restores a newer copy in `builtin/skills/`, the official new version always takes precedence and is **never** overwritten by an outdated backup.
- **Zero Runtime Dependencies**: Developed with Bun and TypeScript, bundled into a single cross-platform `dist/index.mjs` executed by `node`.
- **Co-located Lingui i18n**: Source strings live in English directly inside the code (no `en` translation file needed). Co-located `.po` catalogs provide natural translations for `zh-TW`, `zh-CN`, and `ja`. Built-in `SKILL.md` contents are intentionally left untranslated.

## Project Structure

Feature-sliced with co-located Lingui `.po` catalogs:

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
│   │   ├── i18n.ts               # Lightweight .po parser and message formatter
│   │   ├── mcp-protocol.ts       # Minimal MCP stdio JSON-RPC 2.0 router
│   │   └── paths.ts              # Safe path resolution (builtin/skills & disabled-skills)
│   └── features/
│       ├── skills/
│       │   ├── locales/          # Co-located Lingui catalogs (zh-TW, zh-CN, ja)
│       │   │   ├── zh-TW/messages.po
│       │   │   ├── zh-CN/messages.po
│       │   │   └── ja/messages.po
│       │   ├── skill.types.ts
│       │   ├── skill.frontmatter.ts
│       │   ├── skill.fs.ts       # Safe move, conflict detection & update-wins logic
│       │   ├── skill.i18n.ts
│       │   └── skill.tools.ts    # App-only MCP tools
│       └── ui/
│           ├── locales/          # Co-located Lingui catalogs (zh-TW, zh-CN, ja)
│           │   ├── zh-TW/messages.po
│           │   ├── zh-CN/messages.po
│           │   └── ja/messages.po
│           ├── ui.i18n.ts
│           ├── ui.styles.ts      # Official host CSS variables & layout styles
│           ├── ui.template.ts    # Embedded single-file HTML/CSS/JS UI
│           └── ui.resource.ts    # ui:// resource & global entrypoint
└── tests/
    └── skills.test.ts
```

## Development Commands

```bash
bun test        # Run unit tests (including update-wins & i18n checks)
bun run build   # Bundle into cross-platform dist/index.mjs (for node)
bun run start   # Run MCP stdio server directly with Bun
```

## Installation (Cross-Platform)

This plugin uses `node` + `${PLUGIN_ROOT}/dist/index.mjs` with **no hardcoded paths**, so it works on Windows, macOS, and Linux.

Copy or symlink this folder to:

- **Windows**: `%USERPROFILE%\.gemini\config\plugins\agy-skills-setting`
- **macOS / Linux**: `~/.gemini/config/plugins/agy-skills-setting`

Open or reload Antigravity and look for **Built-in Skills** in the left sidebar. Toggle changes take effect in **new conversations**.

> **Note**: This plugin moves folders inside `~/.gemini/antigravity/builtin/skills/`. Antigravity updates may restore newer versions of disabled skills. When a newer official copy is detected, this plugin always keeps the official version and never overwrites it with an older backup.
