import { type Locale, type MessageCatalog, parsePoCatalog, translate } from '../../shared/i18n.ts';
import jaPo from './locales/ja/messages.po' with { type: 'text' };
import zhCnPo from './locales/zh-CN/messages.po' with { type: 'text' };
import zhTwPo from './locales/zh-TW/messages.po' with { type: 'text' };

export const SKILL_CATALOGS: Record<Exclude<Locale, 'en'>, MessageCatalog> = {
  'zh-TW': parsePoCatalog(zhTwPo),
  'zh-CN': parsePoCatalog(zhCnPo),
  ja: parsePoCatalog(jaPo),
};

export function tSkill(
  locale: Locale,
  source: string,
  params?: Record<string, string | number>,
): string {
  if (locale === 'en') {
    return translate({}, source, params);
  }
  return translate(SKILL_CATALOGS[locale], source, params);
}
