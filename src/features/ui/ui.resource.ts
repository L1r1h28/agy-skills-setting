import type { McpStdioServer } from '../../shared/mcp-protocol.ts';
import type { SkillPaths } from '../../shared/paths.ts';
import { loadUserTranslations, mergeCatalogs } from '../../shared/user-translations.ts';
import { listBuiltInSkills } from '../skills/skill.fs.ts';
import { UI_CATALOGS } from './ui.i18n.ts';
import { buildAppHtml } from './ui.template.ts';

export const APP_URI = 'ui://agy-skills-setting/app.html';

export function registerUiFeature(server: McpStdioServer, paths: SkillPaths): void {
  server.registerResource({
    uri: APP_URI,
    name: 'Built-in Skills Manager UI',
    description: 'Full-page left sidebar UI for toggling Antigravity built-in skills.',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
    read: async () => {
      const user = await loadUserTranslations(paths.translationsDir);
      return buildAppHtml({
        languages: user.languages,
        uiCatalogs: mergeCatalogs(UI_CATALOGS, user.uiCatalogs),
        userSkillTranslations: user.skillTranslations,
      });
    },
  });

  server.registerTool({
    name: 'open_skills_manager',
    title: 'Built-in Skills',
    description: 'Opens the Built-in Skills Manager UI in the left sidebar.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
      'com.google.antigravity/ui': {
        // Left sidebar global full-page entrypoint ONLY (no aux_pane).
        entrypoints: [{ type: 'global', title: 'Built-in Skills' }],
      },
    },
    handler: async () => {
      const state = await listBuiltInSkills(paths);
      return {
        content: [
          {
            type: 'text',
            text: `Built-in skills: ${state.autoCount} auto, ${state.slashCount} slash, ${state.disabledCount} disabled.`,
          },
        ],
        structuredContent: state as unknown as Record<string, unknown>,
      };
    },
  });
}
