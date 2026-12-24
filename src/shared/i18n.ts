export type Locale = 'en' | 'zh-TW' | 'zh-CN' | 'ja';

export const SUPPORTED_LOCALES: readonly Locale[] = ['en', 'zh-TW', 'zh-CN', 'ja'];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English',
  'zh-TW': '繁體中文',
  'zh-CN': '简体中文',
  ja: '日本語',
};

export type MessageCatalog = Record<string, string>;

/**
 * Normalizes a BCP-47 locale tag (e.g. `zh-Hant-TW`, `ja-JP`) to a supported locale.
 */
export function normalizeLocale(input?: string | null): Locale {
  if (!input) return 'en';
  const tag = input.trim().toLowerCase().replace(/_/g, '-');
  if (tag === 'zh-tw' || tag === 'zh-hk' || tag === 'zh-mo' || tag.startsWith('zh-hant')) {
    return 'zh-TW';
  }
  if (tag === 'zh' || tag === 'zh-cn' || tag === 'zh-sg' || tag.startsWith('zh-hans')) {
    return 'zh-CN';
  }
  if (tag === 'ja' || tag.startsWith('ja-')) {
    return 'ja';
  }
  return 'en';
}

function unescapePoString(value: string): string {
  return value
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

/**
 * Parses a gettext / Lingui `.po` file into a `{ msgid: msgstr }` map.
 * Empty `msgstr` entries are omitted so lookups fall back to English source strings.
 */
export function parsePoCatalog(poSource: string): MessageCatalog {
  const catalog: MessageCatalog = {};
  const lines = poSource.replace(/\r\n/g, '\n').split('\n');

  let mode: 'idle' | 'msgid' | 'msgstr' = 'idle';
  let currentId = '';
  let currentStr = '';

  const flush = (): void => {
    if (currentId && currentStr) {
      catalog[currentId] = currentStr;
    }
    currentId = '';
    currentStr = '';
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    if (line.startsWith('msgid ')) {
      flush();
      mode = 'msgid';
      const match = /^msgid\s+"(.*)"$/.exec(line);
      if (match) currentId = unescapePoString(match[1] ?? '');
      continue;
    }

    if (line.startsWith('msgstr ')) {
      mode = 'msgstr';
      const match = /^msgstr\s+"(.*)"$/.exec(line);
      if (match) currentStr = unescapePoString(match[1] ?? '');
      continue;
    }

    if (line.startsWith('"') && line.endsWith('"')) {
      const piece = unescapePoString(line.slice(1, -1));
      if (mode === 'msgid') currentId += piece;
      else if (mode === 'msgstr') currentStr += piece;
    }
  }

  flush();
  return catalog;
}

/**
 * Interpolates `{name}` placeholders in a message template.
 */
export function formatMessage(
  template: string,
  params?: Record<string, string | number>,
): string {
  if (!params) return template;
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (match, key: string) => {
    const val = params[key];
    return val === undefined ? match : String(val);
  });
}

/**
 * Translates an English source string using the active catalog,
 * falling back to the English source text when no entry is found.
 */
export function translate(
  catalog: MessageCatalog,
  source: string,
  params?: Record<string, string | number>,
): string {
  const template = catalog[source] ?? source;
  return formatMessage(template, params);
}
