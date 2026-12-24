import { normalizeLocale } from '../../shared/i18n.ts';
import type { McpStdioServer } from '../../shared/mcp-protocol.ts';
import { openFolderInFileManager } from '../../shared/open-folder.ts';
import type { SkillPaths } from '../../shared/paths.ts';
import { listBuiltInSkills, setSkillEnabled } from './skill.fs.ts';
import { tSkill } from './skill.i18n.ts';
import {
  loadSettings,
  normalizeFontSize,
  normalizeLocaleSetting,
  saveSettings,
} from './skill.settings.ts';

/** Hidden from the model so these management tools add zero context tokens. */
const APP_ONLY_META = {
  ui: {
    visibility: ['app'],
  },
};

export function registerSkillTools(server: McpStdioServer, paths: SkillPaths): void {
  server.registerTool({
    name: 'list_skills',
    title: 'List built-in skills',
    description: 'Reconciles user preferences and lists Antigravity built-in skills.',
    inputSchema: {
      type: 'object',
      properties: {
        locale: { type: 'string', description: 'Optional UI locale (en, zh-TW, zh-CN, ja).' },
      },
      additionalProperties: false,
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const locale = normalizeLocale(typeof args.locale === 'string' ? args.locale : undefined);
      const state = await listBuiltInSkills(paths, { reconcile: true });
      const text =
        state.autoDisabled.length > 0
          ? tSkill(
              locale,
              'Auto-moved {count} updated skill(s) back to disabled based on your settings: {names}',
              {
                count: state.autoDisabled.length,
                names: state.autoDisabled.join(', '),
              },
            )
          : `Total: ${state.total} (${state.enabledCount} enabled, ${state.disabledCount} disabled)`;
      return {
        content: [{ type: 'text', text }],
        structuredContent: state as unknown as Record<string, unknown>,
      };
    },
  });

  server.registerTool({
    name: 'toggle_skill',
    title: 'Toggle built-in skill',
    description: 'Safely enables or disables a single built-in skill and saves the preference.',
    inputSchema: {
      type: 'object',
      properties: {
        dirName: { type: 'string', description: 'Skill directory name.' },
        enabled: { type: 'boolean', description: 'Desired enabled state.' },
        locale: { type: 'string', description: 'Optional UI locale (en, zh-TW, zh-CN, ja).' },
      },
      required: ['dirName', 'enabled'],
      additionalProperties: false,
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const dirName = typeof args.dirName === 'string' ? args.dirName : '';
      const enabled = typeof args.enabled === 'boolean' ? args.enabled : undefined;
      const locale = normalizeLocale(typeof args.locale === 'string' ? args.locale : undefined);
      if (!dirName || enabled === undefined) {
        return {
          isError: true,
          content: [{ type: 'text', text: 'Invalid arguments: dirName and enabled are required.' }],
        };
      }
      try {
        const result = await setSkillEnabled(paths, dirName, enabled, locale);
        return {
          content: [{ type: 'text', text: 'OK' }],
          structuredContent: result as unknown as Record<string, unknown>,
        };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }],
        };
      }
    },
  });

  server.registerTool({
    name: 'bulk_toggle_skills',
    title: 'Bulk toggle built-in skills',
    description: 'Safely enables or disables multiple built-in skills and saves preferences.',
    inputSchema: {
      type: 'object',
      properties: {
        dirNames: {
          type: 'array',
          items: { type: 'string' },
          description: 'Skill directory names to update.',
        },
        enabled: { type: 'boolean', description: 'Desired enabled state.' },
        locale: { type: 'string', description: 'Optional UI locale (en, zh-TW, zh-CN, ja).' },
      },
      required: ['dirNames', 'enabled'],
      additionalProperties: false,
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const rawNames = Array.isArray(args.dirNames) ? args.dirNames : [];
      const dirNames = rawNames.filter(
        (item): item is string => typeof item === 'string' && item.trim().length > 0,
      );
      const enabled = typeof args.enabled === 'boolean' ? args.enabled : undefined;
      const locale = normalizeLocale(typeof args.locale === 'string' ? args.locale : undefined);

      if (enabled === undefined) {
        return {
          isError: true,
          content: [{ type: 'text', text: 'Invalid arguments: enabled is required.' }],
        };
      }

      const errors: string[] = [];

      for (const dirName of dirNames) {
        try {
          await setSkillEnabled(paths, dirName, enabled, locale);
        } catch (error) {
          errors.push(`${dirName}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }

      const state = await listBuiltInSkills(paths, { reconcile: false });
      return {
        isError: errors.length > 0,
        content: [
          {
            type: 'text',
            text:
              errors.length > 0
                ? tSkill(locale, 'Failed to update {failed} skill(s): {errors}', {
                    failed: errors.length,
                    errors: errors.join('; '),
                  })
                : 'OK',
          },
        ],
        structuredContent: {
          errors,
          state,
        },
      };
    },
  });

  server.registerTool({
    name: 'set_font_size',
    title: 'Set UI font size',
    description: 'Persists the preferred UI font size (sm, md, lg).',
    inputSchema: {
      type: 'object',
      properties: {
        fontSize: {
          type: 'string',
          enum: ['sm', 'md', 'lg'],
          description: 'Desired font size.',
        },
      },
      required: ['fontSize'],
      additionalProperties: false,
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const fontSize = normalizeFontSize(args.fontSize);
      const settings = await loadSettings(paths.settingsFilePath);
      await saveSettings(paths.settingsFilePath, { ...settings, fontSize });
      return {
        content: [{ type: 'text', text: 'OK' }],
        structuredContent: { fontSize },
      };
    },
  });

  server.registerTool({
    name: 'set_locale',
    title: 'Set UI locale',
    description: 'Persists the preferred UI locale.',
    inputSchema: {
      type: 'object',
      properties: {
        locale: { type: 'string', description: 'Desired UI locale code.' },
      },
      required: ['locale'],
      additionalProperties: false,
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const locale = normalizeLocaleSetting(args.locale);
      if (!locale) {
        return {
          isError: true,
          content: [{ type: 'text', text: 'Invalid arguments: locale is required.' }],
        };
      }
      const settings = await loadSettings(paths.settingsFilePath);
      await saveSettings(paths.settingsFilePath, { ...settings, locale });
      return {
        content: [{ type: 'text', text: 'OK' }],
        structuredContent: { locale },
      };
    },
  });

  server.registerTool({
    name: 'open_translations_folder',
    title: 'Open translations folder',
    description: 'Opens the plugin translations/ folder in the OS file manager.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    _meta: APP_ONLY_META,
    handler: async () => {
      try {
        const openedPath = await openFolderInFileManager(paths.translationsDir);
        return {
          content: [{ type: 'text', text: openedPath }],
          structuredContent: { path: openedPath },
        };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }],
        };
      }
    },
  });
}
