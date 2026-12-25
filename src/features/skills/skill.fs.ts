import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Locale } from '../../shared/i18n.ts';
import { resolveSafeChildDir, type SkillPaths } from '../../shared/paths.ts';
import { parseSkillFrontmatter, patchSkillFrontmatter } from './skill.frontmatter.ts';
import { tSkill } from './skill.i18n.ts';
import { loadSettings, saveSettings } from './skill.settings.ts';
import {
  deriveSkillMode,
  type ListSkillsResult,
  modeToFrontmatterFlags,
  type SetSkillModeAction,
  type SetSkillModeResult,
  type SkillMode,
  type SkillRecord,
} from './skill.types.ts';

async function existsDir(path: string): Promise<boolean> {
  try {
    const info = await stat(path);
    return info.isDirectory();
  } catch {
    return false;
  }
}

async function existsFile(path: string): Promise<boolean> {
  try {
    const info = await stat(path);
    return info.isFile();
  } catch {
    return false;
  }
}

async function listSubdirectories(baseDir: string): Promise<string[]> {
  if (!(await existsDir(baseDir))) {
    return [];
  }
  const entries = await readdir(baseDir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name);
}

async function resolveSkillMdPath(paths: SkillPaths, dirName: string): Promise<string | null> {
  const pluginSkillDir = resolveSafeChildDir(paths.pluginSkillsDir, dirName);
  const pluginSkillMd = join(pluginSkillDir, 'SKILL.md');
  if (await existsFile(pluginSkillMd)) {
    return pluginSkillMd;
  }

  const builtinSkillDir = resolveSafeChildDir(paths.builtinSkillsDir, dirName);
  const builtinSkillMd = join(builtinSkillDir, 'SKILL.md');
  if (await existsFile(builtinSkillMd)) {
    return builtinSkillMd;
  }

  return null;
}

async function readSkillRecord(
  skillDir: string,
  dirName: string,
  source: 'plugin' | 'builtin',
): Promise<SkillRecord> {
  const skillMdPath = join(skillDir, 'SKILL.md');
  try {
    const raw = await readFile(skillMdPath, 'utf8');
    const parsed = parseSkillFrontmatter(raw);
    const name = parsed.name?.trim() || dirName;
    const description = parsed.description?.trim() || '';
    const disableModelInvocation = parsed.disableModelInvocation === true;
    const disableSlashCommand = parsed.disableSlashCommand === true;
    return {
      dirName,
      name,
      description,
      mode: deriveSkillMode({ disableModelInvocation, disableSlashCommand }),
      disableModelInvocation,
      disableSlashCommand,
      metaChars: name.length + description.length,
      source,
    };
  } catch {
    return {
      dirName,
      name: dirName,
      description: '',
      mode: 'auto',
      disableModelInvocation: false,
      disableSlashCommand: false,
      metaChars: dirName.length,
      source,
    };
  }
}

/**
 * Reconciles SKILL.md frontmatter with user-overridden preferences in settings.json.
 * Only touches skills explicitly saved in `settings.skillModes`; untouched skills
 * retain their upstream defaults (e.g. `disable-model-invocation: true` or
 * `disable-slash-command: true`).
 */
async function reconcileWithSettings(paths: SkillPaths): Promise<string[]> {
  const settings = await loadSettings(paths.settingsFilePath);
  const overrides = Object.entries(settings.skillModes);
  if (overrides.length === 0) {
    return [];
  }

  const reconciled: string[] = [];

  for (const [dirName, desiredMode] of overrides) {
    let skillMdPath: string | null;
    try {
      skillMdPath = await resolveSkillMdPath(paths, dirName);
    } catch {
      continue;
    }
    if (!skillMdPath) {
      continue;
    }

    const raw = await readFile(skillMdPath, 'utf8');
    const parsed = parseSkillFrontmatter(raw);
    const currentFlags = {
      disableModelInvocation: parsed.disableModelInvocation === true,
      disableSlashCommand: parsed.disableSlashCommand === true,
    };
    const desiredFlags = modeToFrontmatterFlags(desiredMode);

    if (
      currentFlags.disableModelInvocation !== desiredFlags.disableModelInvocation ||
      currentFlags.disableSlashCommand !== desiredFlags.disableSlashCommand
    ) {
      const patched = patchSkillFrontmatter(raw, desiredFlags);
      if (patched !== raw) {
        await writeFile(skillMdPath, patched, 'utf8');
        reconciled.push(dirName);
      }
    }
  }

  return reconciled;
}

export async function listBuiltInSkills(
  paths: SkillPaths,
  options?: { reconcile?: boolean },
): Promise<ListSkillsResult> {
  const reconciled = options?.reconcile === false ? [] : await reconcileWithSettings(paths);

  const [pluginDirs, builtinDirs, settings] = await Promise.all([
    listSubdirectories(paths.pluginSkillsDir),
    listSubdirectories(paths.builtinSkillsDir),
    loadSettings(paths.settingsFilePath),
  ]);

  const pluginSet = new Set(pluginDirs);
  const uniqueBuiltinDirs = builtinDirs.filter((name) => !pluginSet.has(name));

  const [pluginSkills, builtinSkills] = await Promise.all([
    Promise.all(
      pluginDirs.map((dirName) =>
        readSkillRecord(join(paths.pluginSkillsDir, dirName), dirName, 'plugin'),
      ),
    ),
    Promise.all(
      uniqueBuiltinDirs.map((dirName) =>
        readSkillRecord(join(paths.builtinSkillsDir, dirName), dirName, 'builtin'),
      ),
    ),
  ]);

  pluginSkills.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  builtinSkills.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  const skills: SkillRecord[] = [...pluginSkills, ...builtinSkills];

  let autoCount = 0;
  let slashCount = 0;
  let disabledCount = 0;
  for (const skill of skills) {
    if (skill.mode === 'auto') autoCount++;
    else if (skill.mode === 'slash') slashCount++;
    else disabledCount++;
  }

  return {
    builtinSkillsDir: paths.builtinSkillsDir,
    total: skills.length,
    autoCount,
    slashCount,
    disabledCount,
    reconciled,
    fontSize: settings.fontSize,
    ...(settings.locale ? { locale: settings.locale } : {}),
    skills,
  };
}

/**
 * Patches a skill's SKILL.md frontmatter in-place for the desired mode
 * (`auto` | `slash` | `disable`) and persists the user's explicit override
 * in settings.json so official updates can be reconciled automatically.
 */
export async function setSkillMode(
  paths: SkillPaths,
  dirName: string,
  mode: SkillMode,
  locale: Locale = 'en',
): Promise<SetSkillModeResult> {
  const skillMdPath = await resolveSkillMdPath(paths, dirName);
  if (!skillMdPath) {
    throw new Error(tSkill(locale, 'Built-in skill "{dirName}" was not found.', { dirName }));
  }

  const [raw, settings] = await Promise.all([
    readFile(skillMdPath, 'utf8'),
    loadSettings(paths.settingsFilePath),
  ]);

  const desiredFlags = modeToFrontmatterFlags(mode);
  const patched = patchSkillFrontmatter(raw, desiredFlags);
  let action: SetSkillModeAction = 'unchanged';

  if (patched !== raw) {
    await writeFile(skillMdPath, patched, 'utf8');
    action = 'updated';
  }

  await saveSettings(paths.settingsFilePath, {
    ...settings,
    skillModes: {
      ...settings.skillModes,
      [dirName]: mode,
    },
  });

  const state = await listBuiltInSkills(paths, { reconcile: false });
  return { dirName, mode, action, state };
}
