import { registerSkillTools } from './features/skills/skill.tools.ts';
import { registerUiFeature } from './features/ui/ui.resource.ts';
import { McpStdioServer } from './shared/mcp-protocol.ts';
import { resolveSkillPaths } from './shared/paths.ts';

const paths = resolveSkillPaths();

const server = new McpStdioServer({
  name: 'agy-skills-setting',
  version: '0.2.0',
});

registerSkillTools(server, paths);
registerUiFeature(server, paths);

server.start();
