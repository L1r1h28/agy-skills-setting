import { normalizeLocale } from '../../shared/i18n.ts';
import type { McpStdioServer } from '../../shared/mcp-protocol.ts';
import { openFolderInFileManager } from '../../shared/open-folder.ts';
import type { SkillPaths } from '../../shared/paths.ts';
import { listBuiltInSkills, setSkillMode } from './skill.fs.ts';
import { tSkill } from './skill.i18n.ts';
import {
  loadSettings,
  normalizeFontSize,
  normalizeLocaleSetting,
  saveSettings,
} from './skill.settings.ts';
import { normalizeSkillMode } from './skill.types.ts';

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
    description: 'Reconciles user overrides and lists Antigravity built-in skills.',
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
        state.reconciled.length > 0
          ? tSkill(
              locale,
              'Re-applied your saved mode to {count} updated skill(s): {names}',
              {
                count: state.reconciled.length,
                names: state.reconciled.join(', '),
              },
            )
          : `Total: ${state.total} (${state.autoCount} auto, ${state.slashCount} slash, ${state.disabledCount} disabled)`;
      return {
        content: [{ type: 'text', text }],
        structuredContent: state as unknown as Record<string, unknown>,
      };
    },
  });

  server.registerTool({
    name: 'set_skill_mode',
    title: 'Set skill mode',
    description: 'Updates a single skill frontmatter mode (auto, slash, or disable) and saves the preference.',
    inputSchema: {
      type: 'object',
      properties: {
        dirName: { type: 'string', description: 'Skill directory name.' },
        mode: {
          type: 'string',
          enum: ['auto', 'slash', 'disable'],
          description: 'Desired invocation mode.',
        },
        locale: { type: 'string', description: 'Optional UI locale (en, zh-TW, zh-CN, ja).' },
      },
      required: ['dirName', 'mode'],
      additionalProperties: false,
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const dirName = typeof args.dirName === 'string' ? args.dirName : '';
      const mode = normalizeSkillMode(args.mode);
      const locale = normalizeLocale(typeof args.locale === 'string' ? args.locale : undefined);
      if (!dirName || !mode) {
        return {
          isError: true,
          content: [{ type: 'text', text: 'Invalid arguments: dirName and mode (auto|slash|disable) are required.' }],
        };
      }
      try {
        const result = await setSkillMode(paths, dirName, mode, locale);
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
    name: 'bulk_set_skill_mode',
    title: 'Bulk set skill mode',
    description: 'Updates multiple skills to a given frontmatter mode (auto, slash, or disable) and saves preferences.',
    inputSchema: {
      type: 'object',
      properties: {
        dirNames: {
          type: 'array',
          items: { type: 'string' },
          description: 'Skill directory names to update.',
        },
        mode: {
          type: 'string',
          enum: ['auto', 'slash', 'disable'],
          description: 'Desired invocation mode.',
        },
        locale: { type: 'string', description: 'Optional UI locale (en, zh-TW, zh-CN, ja).' },
      },
      required: ['dirNames', 'mode'],
      additionalProperties: false,
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const rawNames = Array.isArray(args.dirNames) ? args.dirNames : [];
      const dirNames = rawNames.filter(
        (item): item is string => typeof item === 'string' && item.trim().length > 0,
      );
      const mode = normalizeSkillMode(args.mode);
      const locale = normalizeLocale(typeof args.locale === 'string' ? args.locale : undefined);

      if (!mode) {
        return {
          isError: true,
          content: [{ type: 'text', text: 'Invalid arguments: mode (auto|slash|disable) is required.' }],
        };
      }

      const errors: string[] = [];

      for (const dirName of dirNames) {
        try {
          await setSkillMode(paths, dirName, mode, locale);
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
