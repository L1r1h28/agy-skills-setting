import { type Locale, type MessageCatalog, parsePoCatalog } from '../../shared/i18n.ts';
import jaPo from './locales/ja/messages.po' with { type: 'text' };
import zhCnPo from './locales/zh-CN/messages.po' with { type: 'text' };
import zhTwPo from './locales/zh-TW/messages.po' with { type: 'text' };
import { SKILL_CARD_CATALOGS } from './skill-card/skill-card.i18n.ts';

/**
 * Embedded non-English UI catalogs parsed from the co-located Lingui `.po` files.
 * English source strings live directly inside `ui.template.ts`, so no `en` catalog is needed.
 */
export const UI_CATALOGS: Record<Exclude<Locale, 'en'>, MessageCatalog> = {
  'zh-TW': { ...parsePoCatalog(zhTwPo), ...SKILL_CARD_CATALOGS['zh-TW'] },
  'zh-CN': { ...parsePoCatalog(zhCnPo), ...SKILL_CARD_CATALOGS['zh-CN'] },
  ja: { ...parsePoCatalog(jaPo), ...SKILL_CARD_CATALOGS.ja },
};
