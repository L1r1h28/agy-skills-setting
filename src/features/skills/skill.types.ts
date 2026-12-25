import type { FontSizeSetting } from './skill.settings.ts';

/**
 * Three-way invocation mode controlled via SKILL.md frontmatter:
 * - `auto`: model auto-invocation enabled (normal full skill; slash also available unless upstream disabled it)
 * - `slash`: slash command only (`disable-model-invocation: true`)
 * - `disable`: fully disabled (`disable-model-invocation: true` & `disable-slash-command: true`)
 */
export type SkillMode = 'auto' | 'slash' | 'disable';

export interface SkillFrontmatterFlags {
  disableModelInvocation: boolean;
  disableSlashCommand: boolean;
}

export function normalizeSkillMode(value: unknown): SkillMode | undefined {
  if (value === 'auto' || value === 'slash' || value === 'disable') {
    return value;
  }
  return undefined;
}

export function deriveSkillMode(flags: SkillFrontmatterFlags): SkillMode {
  if (flags.disableModelInvocation && flags.disableSlashCommand) {
    return 'disable';
  }
  if (flags.disableModelInvocation) {
    return 'slash';
  }
  return 'auto';
}

export function modeToFrontmatterFlags(mode: SkillMode): SkillFrontmatterFlags {
  switch (mode) {
    case 'auto':
      return { disableModelInvocation: false, disableSlashCommand: false };
    case 'slash':
      return { disableModelInvocation: true, disableSlashCommand: false };
    case 'disable':
      return { disableModelInvocation: true, disableSlashCommand: true };
  }
}

export interface SkillRecord {
  /** Directory name under builtin/skills/ or plugin skills/. */
  dirName: string;
  /** Parsed frontmatter name, falls back to dirName. */
  name: string;
  /** Parsed frontmatter description. */
  description: string;
  /** Effective invocation mode derived from SKILL.md frontmatter. */
  mode: SkillMode;
  /** True when `disable-model-invocation: true` is set in SKILL.md. */
  disableModelInvocation: boolean;
  /** True when `disable-slash-command: true` is set in SKILL.md. */
  disableSlashCommand: boolean;
  /** Character length of SKILL.md metadata (rough context cost indicator). */
  metaChars: number;
  /** Origin of the skill: plugin's own skill (pinned first) or built-in skill. */
  source?: 'plugin' | 'builtin';
}

export interface ListSkillsResult {
  builtinSkillsDir: string;
  total: number;
  autoCount: number;
  slashCount: number;
  disabledCount: number;
  /** Skills whose SKILL.md was overwritten upstream and re-patched to match user settings. */
  reconciled: string[];
  fontSize: FontSizeSetting;
  locale?: string;
  skills: SkillRecord[];
}

export type SetSkillModeAction = 'updated' | 'unchanged';

export interface SetSkillModeResult {
  dirName: string;
  mode: SkillMode;
  action: SetSkillModeAction;
  state: ListSkillsResult;
}
