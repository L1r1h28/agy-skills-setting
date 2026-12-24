import { homedir } from 'node:os';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface SkillPaths {
  builtinSkillsDir: string;
  pluginRoot: string;
  /** Plugin's own skills loaded automatically by Antigravity. */
  pluginSkillsDir: string;
  /** Stored OUTSIDE <plugin-root>/skills/ so Antigravity never loads disabled skills. */
  disabledSkillsDir: string;
  /** Stores the user's explicit enabled/disabled preference per built-in skill. */
  settingsFilePath: string;
  /** Optional user-supplied language packs (<locale>.json) for any language. */
  translationsDir: string;
}

function detectDefaultPluginRoot(): string {
  const fromMeta = fileURLToPath(import.meta.url);
  // When compiled via `bun build --compile`, import.meta.url points into a virtual
  // filesystem (e.g. /$bunfs/ on POSIX or B:\~BUN\root\ on Windows).
  // Fall back to the parent of <plugin-root>/bin/<exe>.
  if (fromMeta.includes('$bunfs') || fromMeta.includes('~BUN')) {
    return resolve(dirname(process.execPath), '..');
  }
  const fileDir = dirname(fromMeta);
  // Bundled output at <plugin-root>/dist/index.mjs
  if (fileDir.endsWith('dist')) {
    return resolve(fileDir, '..');
  }
  // Source execution at <plugin-root>/src/shared/paths.ts
  return resolve(fileDir, '..', '..');
}

const DEFAULT_PLUGIN_ROOT = detectDefaultPluginRoot();

export function resolveSkillPaths(): SkillPaths {
  const pluginRoot = process.env.AGY_SKILLS_PLUGIN_ROOT
    ? resolve(process.env.AGY_SKILLS_PLUGIN_ROOT)
    : DEFAULT_PLUGIN_ROOT;

  const builtinSkillsDir = process.env.AGY_SKILLS_BUILTIN_DIR
    ? resolve(process.env.AGY_SKILLS_BUILTIN_DIR)
    : resolve(homedir(), '.gemini', 'antigravity', 'builtin', 'skills');

  const pluginSkillsDir = resolve(pluginRoot, 'skills');
  const disabledSkillsDir = resolve(pluginRoot, 'disabled-skills');
  const settingsFilePath = resolve(pluginRoot, 'settings.json');
  const translationsDir = resolve(pluginRoot, 'translations');

  return {
    builtinSkillsDir,
    pluginRoot,
    pluginSkillsDir,
    disabledSkillsDir,
    settingsFilePath,
    translationsDir,
  };
}

/**
 * Validates that a skill directory name is a single safe path segment
 * and resolves strictly inside baseDir.
 */
export function resolveSafeChildDir(baseDir: string, skillDirName: string): string {
  const trimmed = skillDirName.trim();
  if (
    !trimmed ||
    trimmed === '.' ||
    trimmed === '..' ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('\0')
  ) {
    throw new Error(`Invalid skill directory name: "${skillDirName}"`);
  }

  const resolvedBase = resolve(baseDir);
  const candidate = resolve(resolvedBase, trimmed);
  const rel = relative(resolvedBase, candidate);

  if (!rel || rel.startsWith('..') || isAbsolute(rel) || rel.includes('/') || rel.includes('\\')) {
    throw new Error(`Skill path escapes allowed directory: "${skillDirName}"`);
  }

  return candidate;
}
