import type { FontSizeSetting } from './skill.settings.ts';

export interface SkillRecord {
  /** Directory name under builtin/skills/ or disabled-skills/. */
  dirName: string;
  /** Parsed frontmatter name, falls back to dirName. */
  name: string;
  /** Parsed frontmatter description. */
  description: string;
  /** True if currently present in builtin/skills/. */
  enabled: boolean;
  /** Character length of SKILL.md metadata (rough context cost indicator). */
  metaChars: number;
  /** Origin of the skill: plugin's own skill (pinned first) or built-in skill. */
  source?: 'plugin' | 'builtin';
}

export interface ListSkillsResult {
  builtinSkillsDir: string;
  disabledSkillsDir: string;
  total: number;
  enabledCount: number;
  disabledCount: number;
  /** Skills that reappeared in builtin/skills/ and were auto-moved back to disabled-skills/. */
  autoDisabled: string[];
  fontSize: FontSizeSetting;
  locale?: string;
  skills: SkillRecord[];
}

export type ToggleAction =
  | 'enabled'
  | 'disabled'
  | 'disabled_replaced_backup'
  | 'kept_new_and_removed_backup'
  | 'already_enabled'
  | 'already_disabled';

export interface ToggleSkillResult {
  dirName: string;
  enabled: boolean;
  action: ToggleAction;
  state: ListSkillsResult;
}
