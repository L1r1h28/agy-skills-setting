import { type Locale, type MessageCatalog, parsePoCatalog } from '../../../shared/i18n.ts';
import type { UserSkillTranslation } from '../../../shared/user-translations.ts';
import jaPo from './locales/ja/messages.po' with { type: 'text' };
import rawSkillTranslations from './locales/skill-translations.json';
import zhCnPo from './locales/zh-CN/messages.po' with { type: 'text' };
import zhTwPo from './locales/zh-TW/messages.po' with { type: 'text' };

export interface SkillTextTranslation {
  name: string;
  description: string;
}

export interface SkillTranslationEntry {
  sourceName: string;
  sourceDescription: string;
  translations: Partial<Record<Exclude<Locale, 'en'>, SkillTextTranslation>>;
}

export type SkillTranslationMap = Record<string, SkillTranslationEntry>;

export const SKILL_CARD_CATALOGS: Record<Exclude<Locale, 'en'>, MessageCatalog> = {
  'zh-TW': parsePoCatalog(zhTwPo),
  'zh-CN': parsePoCatalog(zhCnPo),
  ja: parsePoCatalog(jaPo),
};

export const SKILL_TRANSLATIONS = rawSkillTranslations as SkillTranslationMap;

export interface LocalizedSkillText {
  name: string;
  description: string;
  translated: boolean;
}

/**
 * Resolves a localized skill name and short description for the given locale.
 * Falls back to the original text if the skill has no entry, or if its
 * upstream `name` or `description` no longer matches the translated snapshot.
 */
export function resolveLocalizedSkill(
  skill: { dirName: string; name: string; description: string },
  locale: string,
  translations: SkillTranslationMap = SKILL_TRANSLATIONS,
  userTranslations?: Record<string, Record<string, UserSkillTranslation>>,
): LocalizedSkillText {
  if (locale === 'en') {
    return { name: skill.name, description: skill.description, translated: false };
  }
  const userEntry = userTranslations?.[locale]?.[skill.dirName];
  if (
    userEntry &&
    userEntry.sourceName === skill.name &&
    userEntry.sourceDescription === skill.description &&
    (userEntry.name || userEntry.description)
  ) {
    return {
      name: userEntry.name || skill.name,
      description: userEntry.description || skill.description,
      translated: true,
    };
  }
  const entry = translations[skill.dirName];
  if (
    !entry ||
    entry.sourceName !== skill.name ||
    entry.sourceDescription !== skill.description
  ) {
    return { name: skill.name, description: skill.description, translated: false };
  }
  const localized = entry.translations[locale as Exclude<Locale, 'en'>];
  if (!localized) {
    return { name: skill.name, description: skill.description, translated: false };
  }
  return {
    name: localized.name || skill.name,
    description: localized.description || skill.description,
    translated: true,
  };
}
