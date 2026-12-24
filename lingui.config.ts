/**
 * Lingui configuration using co-located feature catalogs.
 * Source locale (`en`) lives directly in code, so only non-English catalogs are stored.
 */
const config = {
  sourceLocale: 'en',
  locales: ['en', 'zh-TW', 'zh-CN', 'ja'],
  fallbackLocales: {
    default: 'en',
  },
  catalogs: [
    {
      path: '{dir}/locales/{locale}/messages',
      include: ['src/features/skills', 'src/features/ui', 'src/features/ui/skill-card'],
    },
  ],
  format: 'po',
};

export default config;
