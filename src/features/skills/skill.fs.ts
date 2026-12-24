import { cp, mkdir, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Locale } from '../../shared/i18n.ts';
import { resolveSafeChildDir, type SkillPaths } from '../../shared/paths.ts';
import { parseSkillFrontmatter } from './skill.frontmatter.ts';
import { tSkill } from './skill.i18n.ts';
import { loadSettings, saveSettings } from './skill.settings.ts';
import type {
  ListSkillsResult,
  SkillRecord,
  ToggleAction,
  ToggleSkillResult,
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

async function readSkillMeta(
  skillDir: string,
  dirName: string,
): Promise<{
  name: string;
  description: string;
  metaChars: number;
}> {
  const skillMdPath = join(skillDir, 'SKILL.md');
  try {
    const raw = await readFile(skillMdPath, 'utf8');
    const parsed = parseSkillFrontmatter(raw);
    const name = parsed.name?.trim() || dirName;
    const description = parsed.description?.trim() || '';
    return {
      name,
      description,
      metaChars: name.length + description.length,
    };
  } catch {
    return {
      name: dirName,
      description: '',
      metaChars: dirName.length,
    };
  }
}

async function moveDirectory(sourceDir: string, targetDir: string): Promise<void> {
  try {
    await rename(sourceDir, targetDir);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code !== 'EXDEV') {
      throw error;
    }
    await cp(sourceDir, targetDir, { recursive: true, force: false, errorOnExist: true });
    await rm(sourceDir, { recursive: true, force: true });
  }
}

const KNOWN_PLUGIN_SKILLS = new Set<string>(['agy-skills-setting-translation']);

async function getPluginSkillSet(
  paths: SkillPaths,
  disabledDirs: string[],
): Promise<{ activeSet: Set<string>; allSet: Set<string> }> {
  const pluginActiveDirs = await listSubdirectories(paths.pluginSkillsDir);
  const activeSet = new Set(pluginActiveDirs);
  const allSet = new Set<string>(pluginActiveDirs);
  for (const dirName of disabledDirs) {
    if (KNOWN_PLUGIN_SKILLS.has(dirName)) {
      allSet.add(dirName);
    }
  }
  return { activeSet, allSet };
}

/**
 * Reconciles on-disk directories with user preferences:
 * - If a skill appears in builtin/skills/ while the user prefers it disabled,
 *   delete any old backup (keep at most 1) and move the new official copy to disabled-skills/.
 * - If a skill appears in both builtin/skills/ and disabled-skills/ while the user prefers
 *   it enabled, keep the official copy and delete the outdated backup.
 */
async function reconcileWithSettings(paths: SkillPaths): Promise<string[]> {
  const hasSettingsFile = await existsFile(paths.settingsFilePath);
  const settings = await loadSettings(paths.settingsFilePath);
  const disabledPref = new Set(settings.disabledSkills);

  const [activeDirs, disabledDirs] = await Promise.all([
    listSubdirectories(paths.builtinSkillsDir),
    listSubdirectories(paths.disabledSkillsDir),
  ]);

  const { allSet: pluginSkillSet } = await getPluginSkillSet(paths, disabledDirs);
  const activeSet = new Set(activeDirs);
  const disabledSet = new Set(disabledDirs);

  // First-run migration: seed preferences from skills currently only in disabled-skills/.
  if (!hasSettingsFile) {
    let seeded = false;
    for (const dirName of disabledSet) {
      if (!activeSet.has(dirName) && !pluginSkillSet.has(dirName)) {
        disabledPref.add(dirName);
        seeded = true;
      }
    }
    if (seeded) {
      await saveSettings(paths.settingsFilePath, {
        ...settings,
        disabledSkills: Array.from(disabledPref),
      });
    }
  }

  const autoDisabled: string[] = [];

  for (const dirName of activeSet) {
    const builtinPath = resolveSafeChildDir(paths.builtinSkillsDir, dirName);
    const disabledPath = resolveSafeChildDir(paths.disabledSkillsDir, dirName);

    if (disabledPref.has(dirName)) {
      await mkdir(paths.disabledSkillsDir, { recursive: true });
      // Keep at most 1 backup copy: remove any older backup before moving the new official copy.
      if (disabledSet.has(dirName)) {
        await rm(disabledPath, { recursive: true, force: true });
      }
      await moveDirectory(builtinPath, disabledPath);
      autoDisabled.push(dirName);
    } else if (disabledSet.has(dirName)) {
      // User prefers enabled: keep official new version and remove the outdated backup.
      await rm(disabledPath, { recursive: true, force: true });
    }
  }

  return autoDisabled;
}

export async function listBuiltInSkills(
  paths: SkillPaths,
  options?: { reconcile?: boolean },
): Promise<ListSkillsResult> {
  const autoDisabled = options?.reconcile === false ? [] : await reconcileWithSettings(paths);

  const [activeDirs, disabledDirs] = await Promise.all([
    listSubdirectories(paths.builtinSkillsDir),
    listSubdirectories(paths.disabledSkillsDir),
  ]);

  const { activeSet: pluginActiveSet, allSet: pluginAllSet } = await getPluginSkillSet(
    paths,
    disabledDirs,
  );
  const builtinActiveSet = new Set(activeDirs);
  const builtinNames = Array.from(
    new Set([...activeDirs, ...disabledDirs.filter((name) => !pluginAllSet.has(name))]),
  );

  const pluginSkills: SkillRecord[] = await Promise.all(
    Array.from(pluginAllSet).map(async (dirName) => {
      const isActive = pluginActiveSet.has(dirName);
      const authoritativeDir = isActive
        ? join(paths.pluginSkillsDir, dirName)
        : join(paths.disabledSkillsDir, dirName);

      const meta = await readSkillMeta(authoritativeDir, dirName);
      return {
        dirName,
        name: meta.name,
        description: meta.description,
        enabled: isActive,
        metaChars: meta.metaChars,
        source: 'plugin',
      };
    }),
  );

  const builtinSkills: SkillRecord[] = await Promise.all(
    builtinNames.map(async (dirName) => {
      const isActive = builtinActiveSet.has(dirName);
      const authoritativeDir = isActive
        ? join(paths.builtinSkillsDir, dirName)
        : join(paths.disabledSkillsDir, dirName);

      const meta = await readSkillMeta(authoritativeDir, dirName);
      return {
        dirName,
        name: meta.name,
        description: meta.description,
        enabled: isActive,
        metaChars: meta.metaChars,
        source: 'builtin',
      };
    }),
  );

  pluginSkills.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  builtinSkills.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  const skills: SkillRecord[] = [...pluginSkills, ...builtinSkills];

  const enabledCount = skills.filter((s) => s.enabled).length;

  const settings = await loadSettings(paths.settingsFilePath);

  return {
    builtinSkillsDir: paths.builtinSkillsDir,
    disabledSkillsDir: paths.disabledSkillsDir,
    total: skills.length,
    enabledCount,
    disabledCount: skills.length - enabledCount,
    autoDisabled,
    fontSize: settings.fontSize,
    ...(settings.locale ? { locale: settings.locale } : {}),
    skills,
  };
}

/**
 * Safely enables or disables a built-in skill, persists the user's preference,
 * and guarantees at most 1 backup copy under disabled-skills/ without overwriting
 * a newer official copy in builtin/skills/.
 */
export async function setSkillEnabled(
  paths: SkillPaths,
  dirName: string,
  enabled: boolean,
  locale: Locale = 'en',
): Promise<ToggleSkillResult> {
  const pluginPath = resolveSafeChildDir(paths.pluginSkillsDir, dirName);
  const isPluginSkill = KNOWN_PLUGIN_SKILLS.has(dirName) || (await existsDir(pluginPath));
  const activeBaseDir = isPluginSkill ? paths.pluginSkillsDir : paths.builtinSkillsDir;
  const activePath = resolveSafeChildDir(activeBaseDir, dirName);
  const disabledPath = resolveSafeChildDir(paths.disabledSkillsDir, dirName);

  const [inActive, inDisabled, settings] = await Promise.all([
    existsDir(activePath),
    existsDir(disabledPath),
    loadSettings(paths.settingsFilePath),
  ]);
  const disabledPref = new Set(settings.disabledSkills);

  let action: ToggleAction;

  if (enabled) {
    if (inActive) {
      if (inDisabled) {
        // Keep the new official version and remove the single outdated backup.
        await rm(disabledPath, { recursive: true, force: true });
        action = 'kept_new_and_removed_backup';
      } else {
        action = 'already_enabled';
      }
    } else if (inDisabled) {
      await mkdir(activeBaseDir, { recursive: true });
      if (await existsDir(activePath)) {
        await rm(disabledPath, { recursive: true, force: true });
        action = 'kept_new_and_removed_backup';
      } else {
        await moveDirectory(disabledPath, activePath);
        action = 'enabled';
      }
    } else {
      throw new Error(tSkill(locale, 'Built-in skill "{dirName}" was not found.', { dirName }));
    }

    disabledPref.delete(dirName);
    await saveSettings(paths.settingsFilePath, {
      ...settings,
      disabledSkills: Array.from(disabledPref),
    });
  } else {
    if (inActive) {
      await mkdir(paths.disabledSkillsDir, { recursive: true });
      if (inDisabled) {
        // Keep at most 1 backup copy: remove stale backup first, then move latest official copy.
        await rm(disabledPath, { recursive: true, force: true });
        await moveDirectory(activePath, disabledPath);
        action = 'disabled_replaced_backup';
      } else {
        await moveDirectory(activePath, disabledPath);
        action = 'disabled';
      }
    } else if (inDisabled) {
      action = 'already_disabled';
    } else {
      throw new Error(tSkill(locale, 'Built-in skill "{dirName}" was not found.', { dirName }));
    }

    disabledPref.add(dirName);
    await saveSettings(paths.settingsFilePath, {
      ...settings,
      disabledSkills: Array.from(disabledPref),
    });
  }

  const state = await listBuiltInSkills(paths, { reconcile: false });
  return { dirName, enabled, action, state };
}
