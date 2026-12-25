import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { normalizeSkillMode, type SkillMode } from './skill.types.ts';

export type FontSizeSetting = 'sm' | 'md' | 'lg';

export interface PluginSettings {
  /** Only stores skills whose mode was explicitly overridden by the user. */
  skillModes: Record<string, SkillMode>;
  fontSize: FontSizeSetting;
  locale?: string;
}

export function normalizeLocaleSetting(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export function normalizeFontSize(value: unknown): FontSizeSetting {
  if (value === 'sm' || value === 'md' || value === 'lg') {
    return value;
  }
  return 'md';
}

function normalizeSkillModes(value: unknown): Record<string, SkillMode> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .map(([key, rawMode]) => [key.trim(), normalizeSkillMode(rawMode)] as const)
    .filter((entry): entry is readonly [string, SkillMode] => entry[0].length > 0 && entry[1] !== undefined)
    .sort((a, b) => a[0].localeCompare(b[0], 'en'));

  return Object.fromEntries(entries);
}

export async function loadSettings(settingsFilePath: string): Promise<PluginSettings> {
  try {
    const raw = (await readFile(settingsFilePath, 'utf8')).replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw) as Partial<PluginSettings>;
    const skillModes = normalizeSkillModes(parsed.skillModes);
    const locale = normalizeLocaleSetting(parsed.locale);
    return {
      skillModes,
      fontSize: normalizeFontSize(parsed.fontSize),
      ...(locale ? { locale } : {}),
    };
  } catch {
    return {
      skillModes: {},
      fontSize: 'md',
    };
  }
}

export async function saveSettings(
  settingsFilePath: string,
  settings: PluginSettings,
): Promise<void> {
  await mkdir(dirname(settingsFilePath), { recursive: true });
  const locale = normalizeLocaleSetting(settings.locale);
  const payload: PluginSettings = {
    skillModes: normalizeSkillModes(settings.skillModes),
    fontSize: normalizeFontSize(settings.fontSize),
    ...(locale ? { locale } : {}),
  };
  await writeFile(settingsFilePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}
