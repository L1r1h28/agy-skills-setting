---
name: agy-skills-setting-translation
description: >-
  Manage agy-skills-setting skill modes (list/auto/slash/disable/set) and add,
  update, or validate custom natural-language translation packs (UI strings,
  components, and detected built-in skills). Use when checking or switching
  skill modes via CLI, translating this plugin into a new language, or
  overriding existing translations under translations/.
---

# `agy-skills-setting` CLI Guide

`<plugin-root>` default paths (no Bun or `src/` required for release installs):

- **macOS / Linux**: `~/.gemini/config/plugins/agy-skills-setting`
- **Windows (PowerShell)**: `$env:USERPROFILE\.gemini\config\plugins\agy-skills-setting`

In the examples below, replace `<plugin-root>` with the path above (or use `bun run cli` when working inside the source repo).

## Skill Modes (CLI)

Check current skill modes or switch between `auto`, `slash`, and `disable` (changes apply to new conversations):

```bash
node "<plugin-root>/dist/cli.mjs" list
node "<plugin-root>/dist/cli.mjs" list --filter slash --json
node "<plugin-root>/dist/cli.mjs" auto <dirName...>
node "<plugin-root>/dist/cli.mjs" slash <dirName...>
node "<plugin-root>/dist/cli.mjs" disable <dirName...>
node "<plugin-root>/dist/cli.mjs" set <auto|slash|disable> <dirName...>
```

## Adding Translations

User-supplied language packs live in `<plugin-root>/translations/<locale>.json`.
Resolution order is **user translation → built-in translation → English original**.

## Requirements

1. **New languages MUST provide `label`**: Any locale other than `en`, `zh-TW`, `zh-CN`, or `ja` must include a non-empty `"label"` (the display name shown in the Settings language menu, e.g. `"한국어"`, `"Français"`, `"Deutsch"`).
2. **Preserve `{placeholders}`**: Keep placeholders such as `{count}`, `{names}`, `{dirName}`, `{failed}`, `{errors}` intact inside translated strings.
3. **Preserve exact skill snapshots**: Each entry under `"skills"` must copy `sourceName` and `sourceDescription` verbatim from the CLI output. If the upstream skill's `name` or `description` changes later, the UI automatically falls back to the built-in translation or English original.
4. **Keep empty values omitted or blank**: Leaving a value empty falls back cleanly to the built-in translation or English original.

## Workflow

1. Inspect CLI options and list translatable keys:
   ```bash
   node "<plugin-root>/dist/cli.mjs" --help
   node "<plugin-root>/dist/cli.mjs" keys --json
   ```
   To check what is missing for a specific locale:
   ```bash
   node "<plugin-root>/dist/cli.mjs" keys --locale ko --json
   ```

2. Scaffold a starter file (required `--label` for new languages):
   ```bash
   node "<plugin-root>/dist/cli.mjs" template ko --label "한국어" --write
   ```
   This writes `<plugin-root>/translations/ko.json` with all UI/backend keys and all currently detected built-in skills pre-populated with exact `sourceName` and `sourceDescription`.

3. Fill in the translations inside `<plugin-root>/translations/<locale>.json` (only `ui` strings and each skill's `name` / short `description`).

4. Validate the language pack:
   ```bash
   node "<plugin-root>/dist/cli.mjs" validate "<plugin-root>/translations/ko.json"
   node "<plugin-root>/dist/cli.mjs" locales
   ```
   Fix any `ERROR` lines (missing `label`, invalid JSON, missing `sourceName`/`sourceDescription`) and review any `WARN` lines (placeholder mismatch or stale skill snapshot).

5. Re-open or refresh the Built-in Skills Manager UI to see the new language in the Settings menu.
