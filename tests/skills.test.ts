import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  parseSkillFrontmatter,
  patchSkillFrontmatter,
} from '../src/features/skills/skill.frontmatter.ts';
import { listBuiltInSkills, setSkillMode } from '../src/features/skills/skill.fs.ts';
import { tSkill } from '../src/features/skills/skill.i18n.ts';
import { loadSettings, saveSettings } from '../src/features/skills/skill.settings.ts';
import { registerSkillTools } from '../src/features/skills/skill.tools.ts';
import { UI_CATALOGS } from '../src/features/ui/ui.i18n.ts';
import { APP_URI, registerUiFeature } from '../src/features/ui/ui.resource.ts';
import {
  resolveLocalizedSkill,
  SKILL_TRANSLATIONS,
  SkillCard,
} from '../src/features/ui/skill-card/skill-card.tsx';
import { normalizeLocale } from '../src/shared/i18n.ts';
import { McpStdioServer } from '../src/shared/mcp-protocol.ts';
import { resolveSafeChildDir, type SkillPaths } from '../src/shared/paths.ts';
import {
  loadUserTranslations,
  mergeCatalogs,
  validateUserTranslationPack,
} from '../src/shared/user-translations.ts';

async function createSkill(baseDir: string, dirName: string, content: string): Promise<void> {
  const dir = join(baseDir, dirName);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'SKILL.md'), content, 'utf8');
}

describe('parseSkillFrontmatter & patchSkillFrontmatter', () => {
  test('parses single-line, quoted, folded descriptions and invocation flags', () => {
    expect(
      parseSkillFrontmatter(
        '---\nname: alpha\ndescription: "Hello world"\ndisable-model-invocation: true\n---\n# Body',
      ),
    ).toEqual({
      name: 'alpha',
      description: 'Hello world',
      disableModelInvocation: true,
    });

    expect(
      parseSkillFrontmatter(
        '---\nname: beta\ndescription: >-\n  First line\n  second line.\ndisable-slash-command: true\nmetadata:\n  icon: handyman\n---\n',
      ),
    ).toEqual({
      name: 'beta',
      description: 'First line second line.',
      disableSlashCommand: true,
    });
  });

  test('losslessly patches flags while preserving multiline YAML, metadata, CRLF, and body', () => {
    const original = [
      '---',
      'name: swarm',
      'description: >-',
      '  First line',
      '  second line.',
      'metadata:',
      '  icon: hub',
      '---',
      '',
      '# Body heading',
    ].join('\r\n');

    const slashOnly = patchSkillFrontmatter(original, {
      disableModelInvocation: true,
      disableSlashCommand: false,
    });
    expect(slashOnly).toContain('disable-model-invocation: true\r\n');
    expect(slashOnly).not.toContain('disable-slash-command');
    expect(slashOnly).toContain('metadata:\r\n  icon: hub');
    expect(slashOnly).toContain('# Body heading');

    const disabled = patchSkillFrontmatter(slashOnly, {
      disableModelInvocation: true,
      disableSlashCommand: true,
    });
    expect(disabled).toContain('disable-model-invocation: true');
    expect(disabled).toContain('disable-slash-command: true');

    const restored = patchSkillFrontmatter(disabled, {
      disableModelInvocation: false,
      disableSlashCommand: false,
    });
    expect(restored).toBe(original);
  });
});

describe('resolveSafeChildDir', () => {
  test('rejects path traversal and nested paths', () => {
    expect(() => resolveSafeChildDir('/tmp/root', '../escape')).toThrow();
    expect(() => resolveSafeChildDir('/tmp/root', 'a/b')).toThrow();
    expect(() => resolveSafeChildDir('/tmp/root', 'a\\b')).toThrow();
    expect(() => resolveSafeChildDir('/tmp/root', '')).toThrow();
    expect(resolveSafeChildDir('/tmp/root', 'my-skill')).toContain('my-skill');
  });
});

describe('frontmatter mode management and preference-based reconciliation', () => {
  let root: string;
  let paths: SkillPaths;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'agy-skills-test-'));
    paths = {
      builtinSkillsDir: join(root, 'builtin', 'skills'),
      pluginRoot: join(root, 'plugin'),
      pluginSkillsDir: join(root, 'plugin', 'skills'),
      settingsFilePath: join(root, 'plugin', 'settings.json'),
      translationsDir: join(root, 'plugin', 'translations'),
    };
    await mkdir(paths.builtinSkillsDir, { recursive: true });
    await mkdir(paths.pluginRoot, { recursive: true });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  test('switches skill between auto, slash, and disable in-place and persists override', async () => {
    await createSkill(
      paths.builtinSkillsDir,
      'demo',
      '---\nname: Demo Skill\ndescription: Demo desc\n---\n# Demo\n',
    );
    const skillMd = join(paths.builtinSkillsDir, 'demo', 'SKILL.md');

    const toSlash = await setSkillMode(paths, 'demo', 'slash');
    expect(toSlash.action).toBe('updated');
    expect(toSlash.state.slashCount).toBe(1);
    expect(toSlash.state.autoCount).toBe(0);
    expect(await readFile(skillMd, 'utf8')).toContain('disable-model-invocation: true');
    expect(await readFile(skillMd, 'utf8')).not.toContain('disable-slash-command');
    expect((await loadSettings(paths.settingsFilePath)).skillModes.demo).toBe('slash');

    const toDisable = await setSkillMode(paths, 'demo', 'disable');
    expect(toDisable.action).toBe('updated');
    expect(toDisable.state.disabledCount).toBe(1);
    const disabledRaw = await readFile(skillMd, 'utf8');
    expect(disabledRaw).toContain('disable-model-invocation: true');
    expect(disabledRaw).toContain('disable-slash-command: true');
    expect((await loadSettings(paths.settingsFilePath)).skillModes.demo).toBe('disable');

    const toAuto = await setSkillMode(paths, 'demo', 'auto');
    expect(toAuto.action).toBe('updated');
    expect(toAuto.state.autoCount).toBe(1);
    const autoRaw = await readFile(skillMd, 'utf8');
    expect(autoRaw).not.toContain('disable-model-invocation');
    expect(autoRaw).not.toContain('disable-slash-command');
    expect((await loadSettings(paths.settingsFilePath)).skillModes.demo).toBe('auto');
  });

  test('re-applies user overrides when upstream update overwrites SKILL.md, while preserving untouched defaults', async () => {
    await saveSettings(paths.settingsFilePath, {
      skillModes: { memory: 'disable' },
      fontSize: 'lg',
      locale: 'zh-TW',
    });

    // Official update overwrote memory SKILL.md without flags.
    await createSkill(
      paths.builtinSkillsDir,
      'memory',
      '---\nname: memory\ndescription: NEW v2 description\n---\n# v2\n',
    );
    // Untouched upstream skills with native flags must remain untouched.
    await createSkill(
      paths.builtinSkillsDir,
      'native_swarm',
      '---\nname: swarm\ndescription: Swarm\ndisable-model-invocation: true\n---\n',
    );
    await createSkill(
      paths.builtinSkillsDir,
      'swarm_monitor',
      '---\nname: swarm_monitor\ndescription: Monitor\ndisable-slash-command: true\n---\n',
    );

    const listed = await listBuiltInSkills(paths);
    expect(listed.reconciled).toEqual(['memory']);
    expect(listed.fontSize).toBe('lg');
    expect(listed.locale).toBe('zh-TW');
    expect(listed.autoCount).toBe(1);
    expect(listed.slashCount).toBe(1);
    expect(listed.disabledCount).toBe(1);

    const memoryContent = await readFile(join(paths.builtinSkillsDir, 'memory', 'SKILL.md'), 'utf8');
    expect(memoryContent).toContain('NEW v2 description');
    expect(memoryContent).toContain('disable-model-invocation: true');
    expect(memoryContent).toContain('disable-slash-command: true');

    const monitorSkill = listed.skills.find((s) => s.dirName === 'swarm_monitor');
    expect(monitorSkill?.mode).toBe('auto');
    expect(monitorSkill?.disableSlashCommand).toBe(true);
    const swarmSkill = listed.skills.find((s) => s.dirName === 'native_swarm');
    expect(swarmSkill?.mode).toBe('slash');
    expect(swarmSkill?.disableModelInvocation).toBe(true);
  });

  test('lists plugin skill first and updates its frontmatter in-place', async () => {
    await createSkill(
      paths.builtinSkillsDir,
      'aaa-builtin',
      '---\nname: aaa-builtin\ndescription: Built-in alphabetical first\n---\n',
    );
    await createSkill(
      paths.pluginSkillsDir,
      'agy-skills-setting-translation',
      '---\nname: agy-skills-setting-translation\ndescription: Plugin translation skill\n---\n',
    );

    const listed = await listBuiltInSkills(paths);
    expect(listed.skills.map((s) => s.dirName)).toEqual([
      'agy-skills-setting-translation',
      'aaa-builtin',
    ]);
    expect(listed.skills[0]?.source).toBe('plugin');

    const updated = await setSkillMode(paths, 'agy-skills-setting-translation', 'slash');
    expect(updated.action).toBe('updated');
    expect(updated.state.skills[0]?.dirName).toBe('agy-skills-setting-translation');
    expect(updated.state.skills[0]?.mode).toBe('slash');
  });
});

describe('MCP registration contract', () => {
  test('registers global-only entrypoint and app-only management tools', async () => {
    const server = new McpStdioServer({ name: 'test', version: '0.1.0' });
    const dummyPaths: SkillPaths = {
      builtinSkillsDir: '/nonexistent/builtin',
      pluginRoot: '/nonexistent/plugin',
      pluginSkillsDir: '/nonexistent/plugin/skills',
      settingsFilePath: '/nonexistent/plugin/settings.json',
      translationsDir: '/nonexistent/plugin/translations',
    };
    registerSkillTools(server, dummyPaths);
    registerUiFeature(server, dummyPaths);

    const toolsRes = await server.handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    const tools = (toolsRes?.result as { tools: Array<Record<string, unknown>> }).tools;

    const opener = tools.find((t) => t.name === 'open_skills_manager');
    expect(opener).toBeDefined();
    const openerMeta = opener?._meta as Record<string, unknown>;
    const agyUi = openerMeta['com.google.antigravity/ui'] as {
      entrypoints: Array<{ type: string; title?: string }>;
    };
    expect(agyUi.entrypoints).toEqual([{ type: 'global', title: 'Built-in Skills' }]);

    for (const appToolName of [
      'list_skills',
      'set_skill_mode',
      'bulk_set_skill_mode',
      'set_font_size',
      'set_locale',
      'open_translations_folder',
    ]) {
      const tool = tools.find((t) => t.name === appToolName);
      expect(tool).toBeDefined();
      const meta = tool?._meta as { ui?: { visibility?: string[] } };
      expect(meta?.ui?.visibility).toEqual(['app']);
    }

    const resRead = await server.handleMessage({
      jsonrpc: '2.0',
      id: 2,
      method: 'resources/read',
      params: { uri: APP_URI },
    });
    const contents = (resRead?.result as { contents: Array<{ mimeType: string; text: string }> }).contents;
    expect(contents[0]?.mimeType).toBe('text/html;profile=mcp-app');
    expect(contents[0]?.text).toContain('--color-background-primary');
    expect(contents[0]?.text).toContain('mode-segmented');
    expect(contents[0]?.text).toContain('data-filter="slash"');
    expect(contents[0]?.text).toContain('toast-container');
    expect(contents[0]?.text).toContain('-webkit-line-clamp: 1');
    expect(contents[0]?.text).toContain('.skill-card.expanded');
    expect(contents[0]?.text).toContain('bindSkillCardInteractions');
    expect(contents[0]?.text).toContain('SKILL_TRANSLATIONS');
    expect(contents[0]?.text).toContain('btn-add-language-pack');
  });
});

describe('Lingui co-located i18n catalogs', () => {
  test('normalizes BCP-47 tags to supported locales', () => {
    expect(normalizeLocale('zh-Hant-TW')).toBe('zh-TW');
    expect(normalizeLocale('zh_HK')).toBe('zh-TW');
    expect(normalizeLocale('zh-Hans-CN')).toBe('zh-CN');
    expect(normalizeLocale('zh')).toBe('zh-CN');
    expect(normalizeLocale('ja-JP')).toBe('ja');
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale('fr-FR')).toBe('en');
  });

  test('resolves English source strings directly and loads zh-TW, zh-CN, and ja catalogs', () => {
    const key = 'Re-applied your saved mode to {count} updated skill(s): {names}';
    expect(tSkill('en', key, { count: 1, names: 'memory' })).toBe(
      'Re-applied your saved mode to 1 updated skill(s): memory',
    );
    expect(tSkill('zh-TW', key, { count: 1, names: 'memory' })).toContain('memory');
    expect(tSkill('zh-CN', key, { count: 1, names: 'memory' })).toContain('memory');
    expect(tSkill('ja', key, { count: 1, names: 'memory' })).toContain('memory');

    expect(UI_CATALOGS['zh-TW']['Built-in Skills']).toBe('內建技能');
    expect(UI_CATALOGS['zh-CN']['Built-in Skills']).toBe('内置技能');
    expect(UI_CATALOGS.ja['Built-in Skills']).toBe('組み込みスキル');
    expect(UI_CATALOGS['zh-TW']['(No description)']).toBe('（無敘述）');
    expect(UI_CATALOGS['zh-CN'].Slash).toBe('仅指令');
    expect(UI_CATALOGS.ja.Disable).toBe('無効');
  });
});

describe('SkillCard component and translation fallback', () => {
  test('translates known skill in zh-TW, zh-CN, ja and keeps English original', () => {
    const entry = SKILL_TRANSLATIONS.memory;
    expect(entry).toBeDefined();
    const skill = {
      dirName: 'memory',
      name: entry!.sourceName,
      description: entry!.sourceDescription,
    };

    expect(resolveLocalizedSkill(skill, 'en')).toEqual({
      name: skill.name,
      description: skill.description,
      translated: false,
    });
    expect(resolveLocalizedSkill(skill, 'zh-TW').translated).toBe(true);
    expect(resolveLocalizedSkill(skill, 'zh-CN').translated).toBe(true);
    expect(resolveLocalizedSkill(skill, 'ja').translated).toBe(true);
  });

  test('falls back to original text when name or description changes', () => {
    const entry = SKILL_TRANSLATIONS.memory!;

    const nameChanged = resolveLocalizedSkill(
      { dirName: 'memory', name: 'memory-v2', description: entry.sourceDescription },
      'zh-TW',
    );
    expect(nameChanged).toEqual({
      name: 'memory-v2',
      description: entry.sourceDescription,
      translated: false,
    });

    const descChanged = resolveLocalizedSkill(
      { dirName: 'memory', name: entry.sourceName, description: 'Updated description.' },
      'zh-TW',
    );
    expect(descChanged).toEqual({
      name: entry.sourceName,
      description: 'Updated description.',
      translated: false,
    });

    const unknown = resolveLocalizedSkill(
      { dirName: 'custom-new-skill', name: 'custom-new-skill', description: 'Brand new.' },
      'zh-TW',
    );
    expect(unknown).toEqual({
      name: 'custom-new-skill',
      description: 'Brand new.',
      translated: false,
    });
  });

  test('renders SkillCard HTML with 3-way segmented control, expand state, and escaped text', () => {
    const html = SkillCard({
      skill: {
        dirName: 'memory',
        name: 'memory',
        description: 'Remember <facts>',
        mode: 'slash',
        disableModelInvocation: true,
        disableSlashCommand: false,
        metaChars: 20,
      },
      displayName: '跨對話記憶',
      displayDescription: '記住 <事實>',
      emptyDescriptionLabel: '（無敘述）',
      modeLabels: {
        auto: '自動',
        slash: '僅指令',
        disable: '停用',
        autoTitle: '自動',
        slashTitle: '僅指令',
        disableTitle: '停用',
        groupLabel: '技能模式',
      },
      expanded: true,
      busy: false,
    });

    expect(html).toContain('class="skill-card expanded"');
    expect(html).toContain('data-skill-card="memory"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('class="mode-segmented"');
    expect(html).toContain('data-mode="slash"');
    expect(html).toContain('class="mode-btn active" aria-checked="true" data-skill-dir="memory" data-mode="slash"');
    expect(html).toContain('跨對話記憶');
    expect(html).toContain('記住 &lt;事實&gt;');
  });
});

describe('user translation packs', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'agy-translations-test-'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  test('requires label for new languages and validates placeholders', () => {
    const missingLabel = validateUserTranslationPack(
      { locale: 'ko', ui: { 'Built-in Skills': '내장 스킬' } },
      join(root, 'ko.json'),
    );
    expect(missingLabel.valid).toBe(false);
    expect(missingLabel.errors[0]).toContain('label');

    const withWarnings = validateUserTranslationPack(
      {
        locale: 'ko',
        label: '한국어',
        ui: { 'Failed to update {failed} skill(s): {errors}': '실패' },
      },
      join(root, 'ko.json'),
    );
    expect(withWarnings.valid).toBe(true);
    expect(withWarnings.warnings.some((w) => w.includes('Placeholder mismatch'))).toBe(true);
  });

  test('loads valid user packs and prioritizes user > built-in > original', async () => {
    const entry = SKILL_TRANSLATIONS.memory!;
    await writeFile(
      join(root, 'ko.json'),
      JSON.stringify({
        locale: 'ko',
        label: '한국어',
        ui: { 'Built-in Skills': '내장 스킬' },
        skills: {
          memory: {
            sourceName: entry.sourceName,
            sourceDescription: entry.sourceDescription,
            name: '메모리 관리',
            description: '대화 간 기억을 관리합니다.',
          },
        },
      }),
      'utf8',
    );
    await writeFile(
      join(root, 'zh-TW.json'),
      JSON.stringify({
        locale: 'zh-TW',
        ui: { 'Built-in Skills': '自訂內建技能' },
      }),
      'utf8',
    );

    const loaded = await loadUserTranslations(root);
    expect(loaded.languages.some((l) => l.locale === 'ko' && l.label === '한국어' && !l.builtIn)).toBe(true);

    const mergedUi = mergeCatalogs(UI_CATALOGS, loaded.uiCatalogs);
    expect(mergedUi.ko?.['Built-in Skills']).toBe('내장 스킬');
    expect(mergedUi['zh-TW']?.['Built-in Skills']).toBe('自訂內建技能');

    const resolved = resolveLocalizedSkill(
      { dirName: 'memory', name: entry.sourceName, description: entry.sourceDescription },
      'ko',
      SKILL_TRANSLATIONS,
      loaded.skillTranslations,
    );
    expect(resolved).toEqual({
      name: '메모리 관리',
      description: '대화 간 기억을 관리합니다.',
      translated: true,
    });

    const staleFallback = resolveLocalizedSkill(
      { dirName: 'memory', name: entry.sourceName, description: 'Changed upstream!' },
      'ko',
      SKILL_TRANSLATIONS,
      loaded.skillTranslations,
    );
    expect(staleFallback.translated).toBe(false);
    expect(staleFallback.description).toBe('Changed upstream!');
  });
});
