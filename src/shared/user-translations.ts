import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { SkillRecord } from '../features/skills/skill.types.ts';
import {
  LOCALE_LABELS,
  type Locale,
  type MessageCatalog,
  SUPPORTED_LOCALES,
} from './i18n.ts';

export interface UserSkillTranslation {
  sourceName: string;
  sourceDescription: string;
  name: string;
  description: string;
}

export interface UserTranslationPack {
  locale: string;
  label?: string;
  ui?: MessageCatalog;
  skills?: Record<string, UserSkillTranslation>;
}

export interface LanguageOption {
  locale: string;
  label: string;
  builtIn: boolean;
}

export interface PackValidationResult {
  filePath: string;
  valid: boolean;
  pack?: UserTranslationPack;
  errors: string[];
  warnings: string[];
}

export interface LoadedUserTranslations {
  languages: LanguageOption[];
  uiCatalogs: Record<string, MessageCatalog>;
  skillTranslations: Record<string, Record<string, UserSkillTranslation>>;
  results: PackValidationResult[];
}

const BUILTIN_LOCALE_SET = new Set<string>(SUPPORTED_LOCALES);

export function isBuiltInLocale(locale: string): locale is Locale {
  return BUILTIN_LOCALE_SET.has(locale);
}

export function extractPlaceholders(text: string): string[] {
  const found = new Set<string>();
  const re = /\{([A-Za-z0-9_]+)\}/g;
  let match: RegExpExecArray | null = re.exec(text);
  while (match) {
    if (match[1]) found.add(match[1]);
    match = re.exec(text);
  }
  return Array.from(found).sort();
}

export function validateUserTranslationPack(
  raw: unknown,
  filePath: string,
  options?: {
    knownUiKeys?: ReadonlySet<string>;
    currentSkills?: readonly SkillRecord[];
  },
): PackValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      filePath,
      valid: false,
      errors: ['Translation pack must be a JSON object.'],
      warnings,
    };
  }

  const obj = raw as Record<string, unknown>;
  const rawLocale = typeof obj.locale === 'string' ? obj.locale.trim() : '';
  const fallbackFromFile = basename(filePath, '.json').trim();
  const locale = rawLocale || fallbackFromFile;

  if (!locale) {
    errors.push('Missing required "locale" field.');
  }

  const label = typeof obj.label === 'string' ? obj.label.trim() : '';
  if (locale && !isBuiltInLocale(locale) && !label) {
    errors.push(`New language "${locale}" must provide a non-empty "label" (display name).`);
  }

  const ui: MessageCatalog = {};
  if (obj.ui !== undefined) {
    if (!obj.ui || typeof obj.ui !== 'object' || Array.isArray(obj.ui)) {
      errors.push('"ui" must be an object mapping English source strings to translations.');
    } else {
      for (const [key, value] of Object.entries(obj.ui as Record<string, unknown>)) {
        if (typeof value !== 'string') {
          errors.push(`ui["${key}"] must be a string.`);
          continue;
        }
        const trimmed = value.trim();
        if (!trimmed) continue;
        ui[key] = value;

        if (options?.knownUiKeys && !options.knownUiKeys.has(key)) {
          warnings.push(`ui["${key}"] is not a built-in key (kept as custom override).`);
        }

        const expected = extractPlaceholders(key);
        const actual = extractPlaceholders(value);
        if (expected.join(',') !== actual.join(',')) {
          warnings.push(
            `Placeholder mismatch in ui["${key}"]: expected {${expected.join(', ')}}, got {${actual.join(', ')}}.`,
          );
        }
      }
    }
  }

  const skills: Record<string, UserSkillTranslation> = {};
  if (obj.skills !== undefined) {
    if (!obj.skills || typeof obj.skills !== 'object' || Array.isArray(obj.skills)) {
      errors.push('"skills" must be an object keyed by skill dirName.');
    } else {
      const skillMap = new Map(
        (options?.currentSkills ?? []).map((skill) => [skill.dirName, skill]),
      );
      for (const [dirName, entry] of Object.entries(obj.skills as Record<string, unknown>)) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
          errors.push(`skills["${dirName}"] must be an object.`);
          continue;
        }
        const item = entry as Record<string, unknown>;
        const sourceName = typeof item.sourceName === 'string' ? item.sourceName : '';
        const sourceDescription =
          typeof item.sourceDescription === 'string' ? item.sourceDescription : '';
        const name = typeof item.name === 'string' ? item.name : '';
        const description = typeof item.description === 'string' ? item.description : '';

        if (!sourceName || typeof item.sourceDescription !== 'string') {
          errors.push(
            `skills["${dirName}"] must include "sourceName" and "sourceDescription" strings.`,
          );
          continue;
        }
        if (!name && !description) {
          warnings.push(`skills["${dirName}"] has empty name and description; skipped.`);
          continue;
        }

        skills[dirName] = { sourceName, sourceDescription, name, description };

        const current = skillMap.get(dirName);
        if (current) {
          if (current.name !== sourceName || current.description !== sourceDescription) {
            warnings.push(
              `skills["${dirName}"] source text changed upstream; UI will fall back to original.`,
            );
          }
        }
      }
    }
  }

  if (errors.length > 0) {
    return { filePath, valid: false, errors, warnings };
  }

  const pack: UserTranslationPack = {
    locale,
    ...(label ? { label } : {}),
    ui,
    skills,
  };

  return { filePath, valid: true, pack, errors, warnings };
}

async function existsDir(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

export async function loadUserTranslations(
  translationsDir: string,
  options?: {
    knownUiKeys?: ReadonlySet<string>;
    currentSkills?: readonly SkillRecord[];
  },
): Promise<LoadedUserTranslations> {
  const languages: LanguageOption[] = SUPPORTED_LOCALES.map((locale) => ({
    locale,
    label: LOCALE_LABELS[locale],
    builtIn: true,
  }));
  const languageIndex = new Map<string, LanguageOption>(
    languages.map((item) => [item.locale, item]),
  );

  const uiCatalogs: Record<string, MessageCatalog> = {};
  const skillTranslations: Record<string, Record<string, UserSkillTranslation>> = {};
  const results: PackValidationResult[] = [];

  if (!(await existsDir(translationsDir))) {
    return { languages, uiCatalogs, skillTranslations, results };
  }

  const entries = await readdir(translationsDir, { withFileTypes: true });
  const jsonFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => join(translationsDir, entry.name))
    .sort();

  for (const filePath of jsonFiles) {
    let raw: unknown;
    try {
      const content = await readFile(filePath, 'utf8');
      raw = JSON.parse(content);
    } catch (error) {
      results.push({
        filePath,
        valid: false,
        errors: [`Invalid JSON: ${error instanceof Error ? error.message : String(error)}`],
        warnings: [],
      });
      continue;
    }

    const validation = validateUserTranslationPack(raw, filePath, options);
    results.push(validation);
    if (!validation.valid || !validation.pack) continue;

    const { locale, label, ui, skills } = validation.pack;
    const existingLang = languageIndex.get(locale);
    if (existingLang) {
      if (label) existingLang.label = label;
    } else if (label) {
      const option: LanguageOption = { locale, label, builtIn: false };
      languages.push(option);
      languageIndex.set(locale, option);
    }

    if (ui && Object.keys(ui).length > 0) {
      uiCatalogs[locale] = { ...(uiCatalogs[locale] ?? {}), ...ui };
    }

    if (skills && Object.keys(skills).length > 0) {
      skillTranslations[locale] = { ...(skillTranslations[locale] ?? {}), ...skills };
    }
  }

  return { languages, uiCatalogs, skillTranslations, results };
}

export function mergeCatalogs(
  builtIn: Record<string, MessageCatalog>,
  user: Record<string, MessageCatalog>,
): Record<string, MessageCatalog> {
  const merged: Record<string, MessageCatalog> = {};
  for (const [locale, catalog] of Object.entries(builtIn)) {
    merged[locale] = { ...catalog };
  }
  for (const [locale, catalog] of Object.entries(user)) {
    merged[locale] = { ...(merged[locale] ?? {}), ...catalog };
  }
  return merged;
}
