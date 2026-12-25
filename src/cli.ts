#!/usr/bin/env bun
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { listBuiltInSkills, setSkillMode } from './features/skills/skill.fs.ts';
import { normalizeSkillMode, type SkillMode } from './features/skills/skill.types.ts';
import { SKILL_CATALOGS } from './features/skills/skill.i18n.ts';
import { SKILL_TRANSLATIONS } from './features/ui/skill-card/skill-card.i18n.ts';
import { UI_CATALOGS } from './features/ui/ui.i18n.ts';
import { resolveSkillPaths } from './shared/paths.ts';
import {
  extractPlaceholders,
  isBuiltInLocale,
  loadUserTranslations,
  validateUserTranslationPack,
} from './shared/user-translations.ts';

function collectKnownUiKeys(): string[] {
  const keys = new Set<string>();
  for (const catalog of Object.values(UI_CATALOGS)) {
    for (const key of Object.keys(catalog)) keys.add(key);
  }
  for (const catalog of Object.values(SKILL_CATALOGS)) {
    for (const key of Object.keys(catalog)) keys.add(key);
  }
  return Array.from(keys).sort((a, b) => a.localeCompare(b, 'en'));
}

function printHelp(): void {
  console.log(`agy-skills-setting CLI — manage skill modes and user language packs

Usage:
  bun run cli <command> [options]

Commands:
  list, status              Show current skill modes
    --filter <all|auto|slash|disable>  Filter skills by mode (default: all)
    --json                  Output structured JSON

  auto <dirName...>         Set one or more skills to auto mode (model + slash)
    --json                  Output structured JSON

  slash <dirName...>        Set one or more skills to slash-only mode
    --json                  Output structured JSON

  disable <dirName...>      Disable one or more skills (model + slash off)
    --json                  Output structured JSON

  set <mode> <dirName...>   Set skills to a mode (auto|slash|disable)
    --json                  Output structured JSON

  keys                      List translatable UI keys and detected skills
    --scope <ui|skills|all> Filter output scope (default: all)
    --locale <code>         Include existing translation status for a locale
    --json                  Output structured JSON

  locales                   List built-in and user-supplied languages
    --json                  Output structured JSON

  template <locale>         Generate a starter <locale>.json language pack
    --label <name>          Display name (REQUIRED for new languages)
    --out <path>            Output file path (default: <translationsDir>/<locale>.json)
    --write                 Write directly to disk instead of printing to stdout

  validate [file]           Validate one file or all packs under translations/
    --json                  Output structured JSON

  --help, -h                Show this help message

User pack folder:
  ${resolveSkillPaths().translationsDir}
`);
}

function parseFlags(args: string[]): { positionals: string[]; flags: Record<string, string | boolean> } {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg === '--json' || arg === '--write' || arg === '--help' || arg === '-h') {
      flags[arg] = true;
    } else if (arg.startsWith('--')) {
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[arg] = next;
        i++;
      } else {
        flags[arg] = true;
      }
    } else {
      positionals.push(arg);
    }
  }

  return { positionals, flags };
}

async function cmdKeys(flags: Record<string, string | boolean>): Promise<void> {
  const paths = resolveSkillPaths();
  const scope = typeof flags['--scope'] === 'string' ? flags['--scope'] : 'all';
  const locale = typeof flags['--locale'] === 'string' ? flags['--locale'] : undefined;
  const asJson = Boolean(flags['--json']);

  const uiKeys = collectKnownUiKeys();
  const knownUiKeySet = new Set(uiKeys);
  const { skills } = await listBuiltInSkills(paths, { reconcile: false });
  const user = await loadUserTranslations(paths.translationsDir, {
    knownUiKeys: knownUiKeySet,
    currentSkills: skills,
  });

  const uiPayload =
    scope === 'skills'
      ? undefined
      : uiKeys.map((key) => {
          const placeholders = extractPlaceholders(key);
          let current: string | undefined;
          if (locale) {
            current =
              user.uiCatalogs[locale]?.[key] ??
              (UI_CATALOGS as Record<string, Record<string, string>>)[locale]?.[key] ??
              (SKILL_CATALOGS as Record<string, Record<string, string>>)[locale]?.[key];
          }
          return {
            key,
            ...(placeholders.length > 0 ? { placeholders } : {}),
            ...(locale ? { translated: Boolean(current), value: current ?? null } : {}),
          };
        });

  const skillsPayload =
    scope === 'ui'
      ? undefined
      : skills.map((skill) => {
          let current: { name: string; description: string } | undefined;
          if (locale) {
            const userEntry = user.skillTranslations[locale]?.[skill.dirName];
            if (
              userEntry &&
              userEntry.sourceName === skill.name &&
              userEntry.sourceDescription === skill.description
            ) {
              current = { name: userEntry.name, description: userEntry.description };
            } else {
              const builtInEntry = SKILL_TRANSLATIONS[skill.dirName];
              if (
                builtInEntry &&
                builtInEntry.sourceName === skill.name &&
                builtInEntry.sourceDescription === skill.description
              ) {
                current =
                  builtInEntry.translations[locale as keyof typeof builtInEntry.translations];
              }
            }
          }
          return {
            dirName: skill.dirName,
            sourceName: skill.name,
            sourceDescription: skill.description,
            ...(locale ? { translated: Boolean(current), value: current ?? null } : {}),
          };
        });

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          translationsDir: paths.translationsDir,
          ...(locale ? { locale } : {}),
          ...(uiPayload ? { ui: uiPayload } : {}),
          ...(skillsPayload ? { skills: skillsPayload } : {}),
        },
        null,
        2,
      ),
    );
    return;
  }

  if (uiPayload) {
    console.log(`UI / Backend keys (${uiPayload.length}):`);
    for (const item of uiPayload) {
      const status = locale ? (item.translated ? '[x]' : '[ ]') + ' ' : '';
      const ph = item.placeholders ? ` {${item.placeholders.join(', ')}}` : '';
      console.log(`  ${status}${item.key}${ph}`);
    }
    console.log('');
  }

  if (skillsPayload) {
    console.log(`Detected skills (${skillsPayload.length}):`);
    for (const item of skillsPayload) {
      const status = locale ? (item.translated ? '[x]' : '[ ]') + ' ' : '';
      console.log(`  ${status}${item.dirName} (name: "${item.sourceName}")`);
    }
  }
}

async function cmdLocales(flags: Record<string, string | boolean>): Promise<void> {
  const paths = resolveSkillPaths();
  const user = await loadUserTranslations(paths.translationsDir);

  if (flags['--json']) {
    console.log(
      JSON.stringify(
        {
          translationsDir: paths.translationsDir,
          languages: user.languages,
          invalidFiles: user.results
            .filter((r) => !r.valid)
            .map((r) => ({ filePath: r.filePath, errors: r.errors })),
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(`Languages (folder: ${paths.translationsDir}):`);
  for (const lang of user.languages) {
    console.log(`  - ${lang.locale}: ${lang.label} (${lang.builtIn ? 'built-in' : 'user'})`);
  }
  const invalid = user.results.filter((r) => !r.valid);
  if (invalid.length > 0) {
    console.log('\nSkipped invalid files:');
    for (const item of invalid) {
      console.log(`  - ${item.filePath}: ${item.errors.join('; ')}`);
    }
  }
}

async function cmdTemplate(
  positionals: string[],
  flags: Record<string, string | boolean>,
): Promise<void> {
  const locale = positionals[0]?.trim() ?? '';
  if (!locale) {
    console.error('Error: locale argument is required. Example: bun run cli template ko --label "한국어"');
    process.exit(1);
  }

  const label = typeof flags['--label'] === 'string' ? flags['--label'].trim() : '';
  if (!isBuiltInLocale(locale) && !label) {
    console.error(
      `Error: new language "${locale}" requires --label "<display name>". Example: --label "한국어"`,
    );
    process.exit(1);
  }

  const paths = resolveSkillPaths();
  const uiKeys = collectKnownUiKeys();
  const { skills } = await listBuiltInSkills(paths, { reconcile: false });

  const ui: Record<string, string> = {};
  for (const key of uiKeys) {
    ui[key] = '';
  }

  const skillEntries: Record<
    string,
    { sourceName: string; sourceDescription: string; name: string; description: string }
  > = {};
  for (const skill of skills) {
    skillEntries[skill.dirName] = {
      sourceName: skill.name,
      sourceDescription: skill.description,
      name: '',
      description: '',
    };
  }

  const payload = {
    locale,
    ...(label ? { label } : {}),
    ui,
    skills: skillEntries,
  };

  const json = JSON.stringify(payload, null, 2) + '\n';
  if (flags['--write']) {
    const outPath =
      typeof flags['--out'] === 'string'
        ? resolve(flags['--out'])
        : join(paths.translationsDir, `${locale}.json`);
    await mkdir(resolve(outPath, '..'), { recursive: true });
    await writeFile(outPath, json, 'utf8');
    console.log(`Wrote template to ${outPath}`);
  } else {
    process.stdout.write(json);
  }
}

async function cmdValidate(
  positionals: string[],
  flags: Record<string, string | boolean>,
): Promise<void> {
  const paths = resolveSkillPaths();
  const knownUiKeys = new Set(collectKnownUiKeys());
  const { skills } = await listBuiltInSkills(paths, { reconcile: false });
  const targetFile = positionals[0];

  let results;
  if (targetFile) {
    const fullPath = resolve(targetFile);
    try {
      const raw = JSON.parse(await readFile(fullPath, 'utf8'));
      results = [validateUserTranslationPack(raw, fullPath, { knownUiKeys, currentSkills: skills })];
    } catch (error) {
      results = [
        {
          filePath: fullPath,
          valid: false,
          errors: [`Invalid JSON or unreadable file: ${error instanceof Error ? error.message : String(error)}`],
          warnings: [],
        },
      ];
    }
  } else {
    const loaded = await loadUserTranslations(paths.translationsDir, {
      knownUiKeys,
      currentSkills: skills,
    });
    results = loaded.results;
  }

  if (flags['--json']) {
    console.log(JSON.stringify({ results }, null, 2));
  } else if (results.length === 0) {
    console.log(`No translation pack files found in ${paths.translationsDir}`);
  } else {
    for (const r of results) {
      console.log(`${r.valid ? '[PASS]' : '[FAIL]'} ${r.filePath}`);
      for (const err of r.errors) console.log(`  ERROR: ${err}`);
      for (const warn of r.warnings) console.log(`  WARN:  ${warn}`);
    }
  }

  if (results.some((r) => !r.valid)) {
    process.exit(1);
  }
}

async function cmdList(flags: Record<string, string | boolean>): Promise<void> {
  const paths = resolveSkillPaths();
  const filterRaw = typeof flags['--filter'] === 'string' ? flags['--filter'].toLowerCase() : 'all';
  if (
    filterRaw !== 'all' &&
    filterRaw !== 'auto' &&
    filterRaw !== 'slash' &&
    filterRaw !== 'disable'
  ) {
    console.error('Error: --filter must be one of: all, auto, slash, disable');
    process.exit(1);
  }

  const state = await listBuiltInSkills(paths, { reconcile: true });
  const skills = state.skills.filter((skill) => {
    if (filterRaw === 'all') return true;
    return skill.mode === filterRaw;
  });

  if (flags['--json']) {
    console.log(
      JSON.stringify(
        {
          total: state.total,
          autoCount: state.autoCount,
          slashCount: state.slashCount,
          disabledCount: state.disabledCount,
          reconciled: state.reconciled,
          filter: filterRaw,
          skills,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(
    `Skills: ${state.total} total (${state.autoCount} auto, ${state.slashCount} slash, ${state.disabledCount} disabled)`,
  );
  if (state.reconciled.length > 0) {
    console.log(`Re-applied saved mode: ${state.reconciled.join(', ')}`);
  }
  for (const skill of skills) {
    const mark =
      skill.mode === 'auto' ? '[AUTO ]' : skill.mode === 'slash' ? '[SLASH]' : '[OFF  ]';
    const tag = skill.source === 'plugin' ? ' (plugin)' : '';
    console.log(`  ${mark} ${skill.dirName}${tag}`);
  }
}

async function cmdSetMode(
  dirNames: string[],
  mode: SkillMode,
  flags: Record<string, string | boolean>,
): Promise<void> {
  if (dirNames.length === 0) {
    console.error(
      `Error: at least one skill dirName is required. Example: bun run cli ${mode} memory`,
    );
    process.exit(1);
  }

  const paths = resolveSkillPaths();
  const results: Array<{ dirName: string; ok: boolean; action?: string; error?: string }> = [];

  for (const dirName of dirNames) {
    try {
      const res = await setSkillMode(paths, dirName, mode);
      results.push({ dirName, ok: true, action: res.action });
    } catch (error) {
      results.push({
        dirName,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (flags['--json']) {
    console.log(JSON.stringify({ mode, results }, null, 2));
  } else {
    for (const r of results) {
      if (r.ok) {
        console.log(`[OK] ${r.dirName}: ${mode} (${r.action})`);
      } else {
        console.error(`[FAIL] ${r.dirName}: ${r.error}`);
      }
    }
  }

  if (results.some((r) => !r.ok)) {
    process.exit(1);
  }
}

async function cmdSet(
  positionals: string[],
  flags: Record<string, string | boolean>,
): Promise<void> {
  const mode = normalizeSkillMode(positionals[0]?.trim().toLowerCase());
  const dirNames = positionals.slice(1);
  if (!mode || dirNames.length === 0) {
    console.error('Error: usage: bun run cli set <auto|slash|disable> <dirName...>');
    process.exit(1);
  }
  await cmdSetMode(dirNames, mode, flags);
}

async function main(): Promise<void> {
  const { positionals, flags } = parseFlags(process.argv.slice(2));
  const command = positionals[0];

  if (!command || command === 'help' || flags['--help'] || flags['-h']) {
    printHelp();
    return;
  }

  const rest = positionals.slice(1);
  switch (command) {
    case 'list':
    case 'status':
      await cmdList(flags);
      break;
    case 'auto':
      await cmdSetMode(rest, 'auto', flags);
      break;
    case 'slash':
      await cmdSetMode(rest, 'slash', flags);
      break;
    case 'disable':
      await cmdSetMode(rest, 'disable', flags);
      break;
    case 'set':
      await cmdSet(rest, flags);
      break;
    case 'keys':
    case 'list-keys':
      await cmdKeys(flags);
      break;
    case 'locales':
    case 'languages':
      await cmdLocales(flags);
      break;
    case 'template':
      await cmdTemplate(rest, flags);
      break;
    case 'validate':
      await cmdValidate(rest, flags);
      break;
    default:
      console.error(`Unknown command: ${command}\n`);
      printHelp();
      process.exit(1);
  }
}

await main();
