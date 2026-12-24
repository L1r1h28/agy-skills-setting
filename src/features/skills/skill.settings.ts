import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export type FontSizeSetting = 'sm' | 'md' | 'lg';

export interface PluginSettings {
  disabledSkills: string[];
  fontSize: FontSizeSetting;
}

export function normalizeFontSize(value: unknown): FontSizeSetting {
  if (value === 'sm' || value === 'md' || value === 'lg') {
    return value;
  }
  return 'md';
}

export async function loadSettings(settingsFilePath: string): Promise<PluginSettings> {
  try {
    const raw = await readFile(settingsFilePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PluginSettings>;
    const disabledSkills = Array.isArray(parsed.disabledSkills)
      ? Array.from(
          new Set(
            parsed.disabledSkills.filter(
              (name): name is string => typeof name === 'string' && name.trim().length > 0,
            ),
          ),
        ).sort((a, b) => a.localeCompare(b, 'en'))
      : [];
    return {
      disabledSkills,
      fontSize: normalizeFontSize(parsed.fontSize),
    };
  } catch {
    // Missing or unreadable settings file defaults to empty (all skills enabled, medium font).
    return {
      disabledSkills: [],
      fontSize: 'md',
    };
  }
}

export async function saveSettings(
  settingsFilePath: string,
  settings: PluginSettings,
): Promise<void> {
  await mkdir(dirname(settingsFilePath), { recursive: true });
  const payload: PluginSettings = {
    disabledSkills: Array.from(new Set(settings.disabledSkills)).sort((a, b) =>
      a.localeCompare(b, 'en'),
    ),
    fontSize: normalizeFontSize(settings.fontSize),
  };
  await writeFile(settingsFilePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}
