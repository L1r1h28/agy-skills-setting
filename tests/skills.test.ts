import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseSkillFrontmatter } from '../src/features/skills/skill.frontmatter.ts';
import { listBuiltInSkills, setSkillEnabled } from '../src/features/skills/skill.fs.ts';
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

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

describe('parseSkillFrontmatter', () => {
  test('parses single-line, quoted, folded, and literal descriptions', () => {
    expect(
      parseSkillFrontmatter('---\nname: alpha\ndescription: "Hello world"\n---\n# Body'),
    ).toEqual({ name: 'alpha', description: 'Hello world' });

    expect(
      parseSkillFrontmatter(
        '---\nname: beta\ndescription: >-\n  First line\n  second line.\nmetadata:\n  icon: handyman\n---\n',
      ),
    ).toEqual({ name: 'beta', description: 'First line second line.' });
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

describe('built-in skill toggling and preference-based reconciliation', () => {
  let root: string;
  let paths: SkillPaths;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'agy-skills-test-'));
    paths = {
      builtinSkillsDir: join(root, 'builtin', 'skills'),
      pluginRoot: join(root, 'plugin'),
      pluginSkillsDir: join(root, 'plugin', 'skills'),
      disabledSkillsDir: join(root, 'plugin', 'disabled-skills'),
      settingsFilePath: join(root, 'plugin', 'settings.json'),
      translationsDir: join(root, 'plugin', 'translations'),
    };
    await mkdir(paths.builtinSkillsDir, { recursive: true });
    await mkdir(paths.pluginRoot, { recursive: true });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  test('disables into disabled-skills/, persists setting, and re-enables cleanly', async () => {
    await createSkill(
      paths.builtinSkillsDir,
      'demo',
      '---\nname: Demo Skill\ndescription: Demo desc\n---\n',
    );

    const disabled = await setSkillEnabled(paths, 'demo', false);
    expect(disabled.action).toBe('disabled');
    expect(await exists(join(paths.builtinSkillsDir, 'demo'))).toBe(false);
    expect(await exists(join(paths.disabledSkillsDir, 'demo'))).toBe(true);
    expect(await exists(join(paths.pluginRoot, 'skills', 'demo'))).toBe(false);
    expect((await loadSettings(paths.settingsFilePath)).disabledSkills).toContain('demo');

    const enabled = await setSkillEnabled(paths, 'demo', true);
    expect(enabled.action).toBe('enabled');
    expect(await exists(join(paths.builtinSkillsDir, 'demo'))).toBe(true);
    expect(await exists(join(paths.disabledSkillsDir, 'demo'))).toBe(false);
    expect((await loadSettings(paths.settingsFilePath)).disabledSkills).not.toContain('demo');
  });

  test('auto-moves reappeared skill back to disabled-skills/ and keeps at most 1 backup', async () => {
    // User preference says "memory" should be disabled.
    await saveSettings(paths.settingsFilePath, {
      disabledSkills: ['memory'],
      fontSize: 'lg',
      locale: 'zh-TW',
    });
    // Official update restored v2 in builtin/skills/, while v1 is in disabled-skills/.
    await createSkill(
      paths.builtinSkillsDir,
      'memory',
      '---\nname: memory\ndescription: NEW v2 description\n---\n# v2',
    );
    await createSkill(
      paths.disabledSkillsDir,
      'memory',
      '---\nname: memory\ndescription: OLD v1 description\n---\n# v1',
    );

    const listed = await listBuiltInSkills(paths);
    expect(listed.autoDisabled).toEqual(['memory']);
    expect(listed.fontSize).toBe('lg');
    expect(listed.locale).toBe('zh-TW');
    expect(listed.enabledCount).toBe(0);
    expect(listed.disabledCount).toBe(1);
    expect(await exists(join(paths.builtinSkillsDir, 'memory'))).toBe(false);

    // Exactly 1 backup folder exists, containing the latest official v2 copy.
    const backupEntries = await readdir(paths.disabledSkillsDir);
    expect(backupEntries).toEqual(['memory']);
    const backupContent = await readFile(join(paths.disabledSkillsDir, 'memory', 'SKILL.md'), 'utf8');
    expect(backupContent).toContain('NEW v2 description');
  });

  test('keeps official version and drops stale backup when user prefers enabled', async () => {
    // Empty settings => user prefers enabled.
    await saveSettings(paths.settingsFilePath, { disabledSkills: [], fontSize: 'md' });
    await createSkill(
      paths.builtinSkillsDir,
      'theme',
      '---\nname: theme\ndescription: NEW v2 theme\n---\n# v2',
    );
    await createSkill(
      paths.disabledSkillsDir,
      'theme',
      '---\nname: theme\ndescription: OLD v1 theme\n---\n# v1',
    );

    const listed = await listBuiltInSkills(paths);
    expect(listed.autoDisabled).toEqual([]);
    expect(listed.enabledCount).toBe(1);
    expect(listed.disabledCount).toBe(0);
    expect(await exists(join(paths.disabledSkillsDir, 'theme'))).toBe(false);

    const content = await readFile(join(paths.builtinSkillsDir, 'theme', 'SKILL.md'), 'utf8');
    expect(content).toContain('NEW v2 theme');
  });

  test('seeds settings.json on first run from existing disabled-skills/', async () => {
    await createSkill(
      paths.disabledSkillsDir,
      'legacy-off',
      '---\nname: legacy-off\ndescription: Previously disabled\n---\n',
    );

    await listBuiltInSkills(paths);
    const prefs = await loadSettings(paths.settingsFilePath);
    expect(prefs.disabledSkills).toContain('legacy-off');
  });

  test('lists plugin skill first and toggles it between skills/ and disabled-skills/', async () => {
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

    const disabled = await setSkillEnabled(paths, 'agy-skills-setting-translation', false);
    expect(disabled.action).toBe('disabled');
    expect(await exists(join(paths.pluginSkillsDir, 'agy-skills-setting-translation'))).toBe(false);
    expect(await exists(join(paths.disabledSkillsDir, 'agy-skills-setting-translation'))).toBe(true);
    expect(disabled.state.skills[0]?.dirName).toBe('agy-skills-setting-translation');
    expect(disabled.state.skills[0]?.enabled).toBe(false);

    const enabled = await setSkillEnabled(paths, 'agy-skills-setting-translation', true);
    expect(enabled.action).toBe('enabled');
    expect(await exists(join(paths.pluginSkillsDir, 'agy-skills-setting-translation'))).toBe(true);
    expect(await exists(join(paths.disabledSkillsDir, 'agy-skills-setting-translation'))).toBe(false);
  });
});

describe('MCP registration contract', () => {
  test('registers global-only entrypoint and app-only management tools', async () => {
    const server = new McpStdioServer({ name: 'test', version: '0.1.0' });
    const dummyPaths: SkillPaths = {
      builtinSkillsDir: '/nonexistent/builtin',
      pluginRoot: '/nonexistent/plugin',
      pluginSkillsDir: '/nonexistent/plugin/skills',
      disabledSkillsDir: '/nonexistent/plugin/disabled-skills',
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
      'toggle_skill',
      'bulk_toggle_skills',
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
    expect(contents[0]?.text).not.toContain('data-filter="stale"');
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
    const key = 'Auto-moved {count} updated skill(s) back to disabled based on your settings: {names}';
    expect(tSkill('en', key, { count: 1, names: 'memory' })).toBe(
      'Auto-moved 1 updated skill(s) back to disabled based on your settings: memory',
    );
    expect(tSkill('zh-TW', key, { count: 1, names: 'memory' })).toContain('memory');
    expect(tSkill('zh-CN', key, { count: 1, names: 'memory' })).toContain('memory');
    expect(tSkill('ja', key, { count: 1, names: 'memory' })).toContain('memory');

    expect(UI_CATALOGS['zh-TW']['Built-in Skills']).toBe('內建技能');
    expect(UI_CATALOGS['zh-CN']['Built-in Skills']).toBe('内置技能');
    expect(UI_CATALOGS.ja['Built-in Skills']).toBe('組み込みスキル');
    expect(UI_CATALOGS['zh-TW']['(No description)']).toBe('（無敘述）');
    expect(UI_CATALOGS['zh-CN']['Click to disable']).toBe('点击关闭');
    expect(UI_CATALOGS.ja['Click to enable']).toBe('クリックして有効化');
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

  test('renders SkillCard HTML with expand state and escaped text', () => {
    const html = SkillCard({
      skill: {
        dirName: 'memory',
        name: 'memory',
        description: 'Remember <facts>',
        enabled: true,
        metaChars: 20,
      },
      displayName: '跨對話記憶',
      displayDescription: '記住 <事實>',
      emptyDescriptionLabel: '（無敘述）',
      toggleTitle: '點擊關閉',
      expanded: true,
      busy: false,
    });

    expect(html).toContain('class="skill-card expanded"');
    expect(html).toContain('data-skill-card="memory"');
    expect(html).toContain('aria-expanded="true"');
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
