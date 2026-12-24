#!/usr/bin/env bun
// @bun

// src/cli.ts
import { mkdir as mkdir3, readFile as readFile4, writeFile as writeFile2 } from "fs/promises";
import { join as join3, resolve as resolve3 } from "path";

// src/features/skills/skill.fs.ts
import { cp, mkdir as mkdir2, readdir, readFile as readFile2, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";

// src/shared/paths.ts
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
function detectDefaultPluginRoot() {
  const fromMeta = fileURLToPath(import.meta.url);
  if (fromMeta.includes("$bunfs") || fromMeta.includes("~BUN")) {
    return resolve(dirname(process.execPath), "..");
  }
  const fileDir = dirname(fromMeta);
  if (fileDir.endsWith("dist")) {
    return resolve(fileDir, "..");
  }
  return resolve(fileDir, "..", "..");
}
var DEFAULT_PLUGIN_ROOT = detectDefaultPluginRoot();
function resolveSafeChildDir(baseDir, skillDirName) {
  const trimmed = skillDirName.trim();
  if (!trimmed || trimmed === "." || trimmed === ".." || trimmed.includes("/") || trimmed.includes("\\") || trimmed.includes("\x00")) {
    throw new Error(`Invalid skill directory name: "${skillDirName}"`);
  }
  const resolvedBase = resolve(baseDir);
  const candidate = resolve(resolvedBase, trimmed);
  const rel = relative(resolvedBase, candidate);
  if (!rel || rel.startsWith("..") || isAbsolute(rel) || rel.includes("/") || rel.includes("\\")) {
    throw new Error(`Skill path escapes allowed directory: "${skillDirName}"`);
  }
  return candidate;
}

// src/features/skills/skill.frontmatter.ts
function unquote(value) {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}
function parseSkillFrontmatter(markdown) {
  const normalized = markdown.replace(/\r\n/g, `
`);
  if (!normalized.startsWith(`---
`)) {
    return {};
  }
  const endIndex = normalized.indexOf(`
---`, 4);
  if (endIndex === -1) {
    return {};
  }
  const block = normalized.slice(4, endIndex);
  const lines = block.split(`
`);
  const result = {};
  for (let i = 0;i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (!line.trim() || line.startsWith(" ") || line.startsWith("\t") || line.trim().startsWith("#")) {
      continue;
    }
    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!match)
      continue;
    const key = match[1];
    const rawValue = (match[2] ?? "").trim();
    if (key !== "name" && key !== "description") {
      continue;
    }
    if (rawValue === ">" || rawValue === ">-" || rawValue === "|" || rawValue === "|-") {
      const isLiteral = rawValue.startsWith("|");
      const bodyLines = [];
      let j = i + 1;
      while (j < lines.length) {
        const nextLine = lines[j] ?? "";
        if (!nextLine.trim()) {
          bodyLines.push("");
          j++;
          continue;
        }
        if (nextLine.startsWith(" ") || nextLine.startsWith("\t")) {
          bodyLines.push(nextLine.trim());
          j++;
          continue;
        }
        break;
      }
      i = j - 1;
      const joined = isLiteral ? bodyLines.join(`
`).trim() : bodyLines.filter((part, idx, arr) => part !== "" || idx > 0 && idx < arr.length - 1).join(" ").replace(/\s+/g, " ").trim();
      result[key] = joined;
    } else {
      result[key] = unquote(rawValue);
    }
  }
  return result;
}

// src/shared/i18n.ts
var SUPPORTED_LOCALES = ["en", "zh-TW", "zh-CN", "ja"];
var LOCALE_LABELS = {
  en: "English",
  "zh-TW": "繁體中文",
  "zh-CN": "简体中文",
  ja: "日本語"
};
function unescapePoString(value) {
  return value.replace(/\\n/g, `
`).replace(/\\t/g, "\t").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
}
function parsePoCatalog(poSource) {
  const catalog = {};
  const lines = poSource.replace(/\r\n/g, `
`).split(`
`);
  let mode = "idle";
  let currentId = "";
  let currentStr = "";
  const flush = () => {
    if (currentId && currentStr) {
      catalog[currentId] = currentStr;
    }
    currentId = "";
    currentStr = "";
  };
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    if (line.startsWith("msgid ")) {
      flush();
      mode = "msgid";
      const match = /^msgid\s+"(.*)"$/.exec(line);
      if (match)
        currentId = unescapePoString(match[1] ?? "");
      continue;
    }
    if (line.startsWith("msgstr ")) {
      mode = "msgstr";
      const match = /^msgstr\s+"(.*)"$/.exec(line);
      if (match)
        currentStr = unescapePoString(match[1] ?? "");
      continue;
    }
    if (line.startsWith('"') && line.endsWith('"')) {
      const piece = unescapePoString(line.slice(1, -1));
      if (mode === "msgid")
        currentId += piece;
      else if (mode === "msgstr")
        currentStr += piece;
    }
  }
  flush();
  return catalog;
}
function formatMessage(template, params) {
  if (!params)
    return template;
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (match, key) => {
    const val = params[key];
    return val === undefined ? match : String(val);
  });
}
function translate(catalog, source, params) {
  const template = catalog[source] ?? source;
  return formatMessage(template, params);
}

// src/features/skills/locales/ja/messages.po
var messages_default = `msgid ""
msgstr ""
"Language: ja\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "Auto-moved {count} updated skill(s) back to disabled based on your settings: {names}"
msgstr "公式フォルダに再出現した {count} 件のスキルを設定に従って自動で無効に戻しました：{names}"

msgid "Built-in skill \\"{dirName}\\" was not found."
msgstr "組み込みスキル「{dirName}」が見つかりませんでした。"

msgid "Failed to update {failed} skill(s): {errors}"
msgstr "{failed} 件のスキル更新に失敗しました：{errors}"
`;

// src/features/skills/locales/zh-CN/messages.po
var messages_default2 = `msgid ""
msgstr ""
"Language: zh-CN\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "Auto-moved {count} updated skill(s) back to disabled based on your settings: {names}"
msgstr "检测到官方重新出现 {count} 个技能，已按你的设置自动移回停用：{names}"

msgid "Built-in skill \\"{dirName}\\" was not found."
msgstr "找不到内置技能“{dirName}”。"

msgid "Failed to update {failed} skill(s): {errors}"
msgstr "更新失败（共 {failed} 项）：{errors}"
`;

// src/features/skills/locales/zh-TW/messages.po
var messages_default3 = `msgid ""
msgstr ""
"Language: zh-TW\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "Auto-moved {count} updated skill(s) back to disabled based on your settings: {names}"
msgstr "偵測到官方重新出現 {count} 個技能，已依你的設定自動移回停用：{names}"

msgid "Built-in skill \\"{dirName}\\" was not found."
msgstr "找不到內建技能「{dirName}」。"

msgid "Failed to update {failed} skill(s): {errors}"
msgstr "更新失敗（共 {failed} 項）：{errors}"
`;

// src/features/skills/skill.i18n.ts
var SKILL_CATALOGS = {
  "zh-TW": parsePoCatalog(messages_default3),
  "zh-CN": parsePoCatalog(messages_default2),
  ja: parsePoCatalog(messages_default)
};
function tSkill(locale, source, params) {
  if (locale === "en") {
    return translate({}, source, params);
  }
  return translate(SKILL_CATALOGS[locale], source, params);
}

// src/features/skills/skill.settings.ts
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname as dirname2 } from "node:path";
function normalizeLocaleSetting(value) {
  if (typeof value !== "string")
    return;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}
function normalizeFontSize(value) {
  if (value === "sm" || value === "md" || value === "lg") {
    return value;
  }
  return "md";
}
async function loadSettings(settingsFilePath) {
  try {
    const raw = await readFile(settingsFilePath, "utf8");
    const parsed = JSON.parse(raw);
    const disabledSkills = Array.isArray(parsed.disabledSkills) ? Array.from(new Set(parsed.disabledSkills.filter((name) => typeof name === "string" && name.trim().length > 0))).sort((a, b) => a.localeCompare(b, "en")) : [];
    const locale = normalizeLocaleSetting(parsed.locale);
    return {
      disabledSkills,
      fontSize: normalizeFontSize(parsed.fontSize),
      ...locale ? { locale } : {}
    };
  } catch {
    return {
      disabledSkills: [],
      fontSize: "md"
    };
  }
}
async function saveSettings(settingsFilePath, settings) {
  await mkdir(dirname2(settingsFilePath), { recursive: true });
  const locale = normalizeLocaleSetting(settings.locale);
  const payload = {
    disabledSkills: Array.from(new Set(settings.disabledSkills)).sort((a, b) => a.localeCompare(b, "en")),
    fontSize: normalizeFontSize(settings.fontSize),
    ...locale ? { locale } : {}
  };
  await writeFile(settingsFilePath, `${JSON.stringify(payload, null, 2)}
`, "utf8");
}

// src/features/skills/skill.fs.ts
async function existsDir(path) {
  try {
    const info = await stat(path);
    return info.isDirectory();
  } catch {
    return false;
  }
}
async function existsFile(path) {
  try {
    const info = await stat(path);
    return info.isFile();
  } catch {
    return false;
  }
}
async function listSubdirectories(baseDir) {
  if (!await existsDir(baseDir)) {
    return [];
  }
  const entries = await readdir(baseDir, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith(".")).map((entry) => entry.name);
}
async function readSkillMeta(skillDir, dirName) {
  const skillMdPath = join(skillDir, "SKILL.md");
  try {
    const raw = await readFile2(skillMdPath, "utf8");
    const parsed = parseSkillFrontmatter(raw);
    const name = parsed.name?.trim() || dirName;
    const description = parsed.description?.trim() || "";
    return {
      name,
      description,
      metaChars: name.length + description.length
    };
  } catch {
    return {
      name: dirName,
      description: "",
      metaChars: dirName.length
    };
  }
}
async function moveDirectory(sourceDir, targetDir) {
  try {
    await rename(sourceDir, targetDir);
  } catch (error) {
    const code = error?.code;
    if (code !== "EXDEV") {
      throw error;
    }
    await cp(sourceDir, targetDir, { recursive: true, force: false, errorOnExist: true });
    await rm(sourceDir, { recursive: true, force: true });
  }
}
var KNOWN_PLUGIN_SKILLS = new Set(["agy-skills-setting-translation"]);
async function getPluginSkillSet(paths, disabledDirs) {
  const pluginActiveDirs = await listSubdirectories(paths.pluginSkillsDir);
  const activeSet = new Set(pluginActiveDirs);
  const allSet = new Set(pluginActiveDirs);
  for (const dirName of disabledDirs) {
    if (KNOWN_PLUGIN_SKILLS.has(dirName)) {
      allSet.add(dirName);
    }
  }
  return { activeSet, allSet };
}
async function reconcileWithSettings(paths) {
  const hasSettingsFile = await existsFile(paths.settingsFilePath);
  const settings = await loadSettings(paths.settingsFilePath);
  const disabledPref = new Set(settings.disabledSkills);
  const [activeDirs, disabledDirs] = await Promise.all([
    listSubdirectories(paths.builtinSkillsDir),
    listSubdirectories(paths.disabledSkillsDir)
  ]);
  const { allSet: pluginSkillSet } = await getPluginSkillSet(paths, disabledDirs);
  const activeSet = new Set(activeDirs);
  const disabledSet = new Set(disabledDirs);
  if (!hasSettingsFile) {
    let seeded = false;
    for (const dirName of disabledSet) {
      if (!activeSet.has(dirName) && !pluginSkillSet.has(dirName)) {
        disabledPref.add(dirName);
        seeded = true;
      }
    }
    if (seeded) {
      await saveSettings(paths.settingsFilePath, {
        ...settings,
        disabledSkills: Array.from(disabledPref)
      });
    }
  }
  const autoDisabled = [];
  for (const dirName of activeSet) {
    const builtinPath = resolveSafeChildDir(paths.builtinSkillsDir, dirName);
    const disabledPath = resolveSafeChildDir(paths.disabledSkillsDir, dirName);
    if (disabledPref.has(dirName)) {
      await mkdir2(paths.disabledSkillsDir, { recursive: true });
      if (disabledSet.has(dirName)) {
        await rm(disabledPath, { recursive: true, force: true });
      }
      await moveDirectory(builtinPath, disabledPath);
      autoDisabled.push(dirName);
    } else if (disabledSet.has(dirName)) {
      await rm(disabledPath, { recursive: true, force: true });
    }
  }
  return autoDisabled;
}
async function listBuiltInSkills(paths, options) {
  const autoDisabled = options?.reconcile === false ? [] : await reconcileWithSettings(paths);
  const [activeDirs, disabledDirs] = await Promise.all([
    listSubdirectories(paths.builtinSkillsDir),
    listSubdirectories(paths.disabledSkillsDir)
  ]);
  const { activeSet: pluginActiveSet, allSet: pluginAllSet } = await getPluginSkillSet(paths, disabledDirs);
  const builtinActiveSet = new Set(activeDirs);
  const builtinNames = Array.from(new Set([...activeDirs, ...disabledDirs.filter((name) => !pluginAllSet.has(name))]));
  const pluginSkills = await Promise.all(Array.from(pluginAllSet).map(async (dirName) => {
    const isActive = pluginActiveSet.has(dirName);
    const authoritativeDir = isActive ? join(paths.pluginSkillsDir, dirName) : join(paths.disabledSkillsDir, dirName);
    const meta = await readSkillMeta(authoritativeDir, dirName);
    return {
      dirName,
      name: meta.name,
      description: meta.description,
      enabled: isActive,
      metaChars: meta.metaChars,
      source: "plugin"
    };
  }));
  const builtinSkills = await Promise.all(builtinNames.map(async (dirName) => {
    const isActive = builtinActiveSet.has(dirName);
    const authoritativeDir = isActive ? join(paths.builtinSkillsDir, dirName) : join(paths.disabledSkillsDir, dirName);
    const meta = await readSkillMeta(authoritativeDir, dirName);
    return {
      dirName,
      name: meta.name,
      description: meta.description,
      enabled: isActive,
      metaChars: meta.metaChars,
      source: "builtin"
    };
  }));
  pluginSkills.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  builtinSkills.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  const skills = [...pluginSkills, ...builtinSkills];
  const enabledCount = skills.filter((s) => s.enabled).length;
  const settings = await loadSettings(paths.settingsFilePath);
  return {
    builtinSkillsDir: paths.builtinSkillsDir,
    disabledSkillsDir: paths.disabledSkillsDir,
    total: skills.length,
    enabledCount,
    disabledCount: skills.length - enabledCount,
    autoDisabled,
    fontSize: settings.fontSize,
    ...settings.locale ? { locale: settings.locale } : {},
    skills
  };
}
async function setSkillEnabled(paths, dirName, enabled, locale = "en") {
  const pluginPath = resolveSafeChildDir(paths.pluginSkillsDir, dirName);
  const isPluginSkill = KNOWN_PLUGIN_SKILLS.has(dirName) || await existsDir(pluginPath);
  const activeBaseDir = isPluginSkill ? paths.pluginSkillsDir : paths.builtinSkillsDir;
  const activePath = resolveSafeChildDir(activeBaseDir, dirName);
  const disabledPath = resolveSafeChildDir(paths.disabledSkillsDir, dirName);
  const [inActive, inDisabled, settings] = await Promise.all([
    existsDir(activePath),
    existsDir(disabledPath),
    loadSettings(paths.settingsFilePath)
  ]);
  const disabledPref = new Set(settings.disabledSkills);
  let action;
  if (enabled) {
    if (inActive) {
      if (inDisabled) {
        await rm(disabledPath, { recursive: true, force: true });
        action = "kept_new_and_removed_backup";
      } else {
        action = "already_enabled";
      }
    } else if (inDisabled) {
      await mkdir2(activeBaseDir, { recursive: true });
      if (await existsDir(activePath)) {
        await rm(disabledPath, { recursive: true, force: true });
        action = "kept_new_and_removed_backup";
      } else {
        await moveDirectory(disabledPath, activePath);
        action = "enabled";
      }
    } else {
      throw new Error(tSkill(locale, 'Built-in skill "{dirName}" was not found.', { dirName }));
    }
    disabledPref.delete(dirName);
    await saveSettings(paths.settingsFilePath, {
      ...settings,
      disabledSkills: Array.from(disabledPref)
    });
  } else {
    if (inActive) {
      await mkdir2(paths.disabledSkillsDir, { recursive: true });
      if (inDisabled) {
        await rm(disabledPath, { recursive: true, force: true });
        await moveDirectory(activePath, disabledPath);
        action = "disabled_replaced_backup";
      } else {
        await moveDirectory(activePath, disabledPath);
        action = "disabled";
      }
    } else if (inDisabled) {
      action = "already_disabled";
    } else {
      throw new Error(tSkill(locale, 'Built-in skill "{dirName}" was not found.', { dirName }));
    }
    disabledPref.add(dirName);
    await saveSettings(paths.settingsFilePath, {
      ...settings,
      disabledSkills: Array.from(disabledPref)
    });
  }
  const state = await listBuiltInSkills(paths, { reconcile: false });
  return { dirName, enabled, action, state };
}

// src/features/skills/skill.i18n.ts
var SKILL_CATALOGS2 = {
  "zh-TW": parsePoCatalog(messages_default3),
  "zh-CN": parsePoCatalog(messages_default2),
  ja: parsePoCatalog(messages_default)
};

// src/features/ui/skill-card/locales/ja/messages.po
var messages_default4 = `msgid ""
msgstr ""
"Language: ja\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "(No description)"
msgstr "（説明なし）"

msgid "Click to disable"
msgstr "クリックして無効化"

msgid "Click to enable"
msgstr "クリックして有効化"
`;
// src/features/ui/skill-card/locales/skill-translations.json
var skill_translations_default = {
  "agy-skills-setting-translation": {
    sourceName: "agy-skills-setting-translation",
    sourceDescription: "Add, update, or validate custom natural-language translation packs for the agy-skills-setting plugin (UI strings, components, and detected built-in skills). Use when translating this plugin into a new language or overriding existing translations under translations/.",
    translations: {
      "zh-TW": {
        name: "技能管理器翻譯工具",
        description: "為 agy-skills-setting 新增、更新或驗證任意語言的自訂翻譯包（UI 字串與偵測到的內建技能）。"
      },
      "zh-CN": {
        name: "技能管理器翻译工具",
        description: "为 agy-skills-setting 新增、更新或验证任意语言的自定义翻译包（UI 字符串与检测到的内置技能）。"
      },
      ja: {
        name: "スキル管理ツール翻訳",
        description: "agy-skills-setting プラグイン向けに任意の言語のカスタム翻訳パック（UI・組み込みスキル）を追加・更新・検証します。"
      }
    }
  },
  "agy-customizations": {
    sourceName: "agy-customizations",
    sourceDescription: "Comprehensive guide and reference for the Antigravity Customization System. Use to explain how customizations work, their loading priority, discovery mechanisms, and to guide the creation of skills, rules, plugins, hooks, and MCP servers.",
    translations: {
      "zh-TW": {
        name: "自訂系統指南",
        description: "Antigravity 自訂系統完整指南，涵蓋載入優先順序、探索機制，以及建立技能、規則、插件、Hook 與 MCP 伺服器。"
      },
      "zh-CN": {
        name: "自定义系统指南",
        description: "Antigravity 自定义系统完整指南，涵盖加载优先级、发现机制，以及创建技能、规则、插件、Hook 与 MCP 服务器。"
      },
      ja: {
        name: "カスタマイズガイド",
        description: "Antigravity カスタマイズシステムの総合ガイド。読み込み優先順位や検出手順、スキル・ルール・プラグイン・フック・MCP の作成方法を案内します。"
      }
    }
  },
  antigravity_guide: {
    sourceName: "antigravity-guide",
    sourceDescription: 'Guide and live docs workflow for Google Antigravity (AGY, `agy` CLI, App, IDE, extensions, Python SDK). Activate for questions on Antigravity features, models, sign-in, plans, Google Workspace, Gemini for business (Team Standard and Team Premium), pay-as-you-go (PAYG), pricing, billing, quotas, AI credits, upgrades, releases, or customizations—including short names ("Neon", "Carbon", "Hydrogen", "Orchestrator") when asking about models or plans, not unrelated products like Neon Postgres.',
    translations: {
      "zh-TW": {
        name: "Antigravity 指南",
        description: "Google Antigravity（CLI、App、IDE、擴充功能、SDK）操作與文件查詢指南，涵蓋功能、模型、方案、定價、配額與版本更新。"
      },
      "zh-CN": {
        name: "Antigravity 指南",
        description: "Google Antigravity（CLI、App、IDE、扩展、SDK）操作与文档查询指南，涵盖功能、模型、方案、定价、配额与版本更新。"
      },
      ja: {
        name: "Antigravity ガイド",
        description: "Google Antigravity（CLI、App、IDE、拡張機能、SDK）の案内と最新ドキュメント参照。機能・モデル・料金・クォータ・更新情報に対応します。"
      }
    }
  },
  automation: {
    sourceName: "automation",
    sourceDescription: 'Interactive guide to design, create, verify, and troubleshoot scheduled background automations. Use this skill when the user wants to create an automated or recurring scheduled task (e.g. "summarize my emails every morning", "every Monday send me a to-do list") or diagnose why an existing scheduled automation missed or failed to deliver. Also triggered by the /automation slash command.',
    translations: {
      "zh-TW": {
        name: "排程自動化",
        description: "設計、建立、驗證與排錯背景排程自動化任務的互動指南，亦可用 /automation 觸發。"
      },
      "zh-CN": {
        name: "定时自动化",
        description: "设计、创建、验证和排查后台定时自动化任务的交互指南，也可通过 /automation 触发。"
      },
      ja: {
        name: "スケジュール自動化",
        description: "定期実行のバックグラウンド自動化を設計・作成・検証・トラブルシューティングするガイド。/automation でも起動します。"
      }
    }
  },
  conversations: {
    sourceName: "conversations",
    sourceDescription: "Manage local Antigravity conversations programmatically over HTTP+JSON: create a new conversation (with an optional initial prompt), list conversations, read conversation metadata and run state, rename, archive, pin, star, tag, or group conversations, and delete conversations. Use when the user asks to list, rename, pin, star, archive, delete, or start conversations, including the current one, or when a script, plugin, or automation needs to manage conversations outside of subagent tool calls.",
    translations: {
      "zh-TW": {
        name: "對話管理 API",
        description: "透過 HTTP+JSON 程式化管理本機對話：建立、查詢、重新命名、封存、釘選、標星、標籤、分組與刪除。"
      },
      "zh-CN": {
        name: "对话管理 API",
        description: "通过 HTTP+JSON 编程管理本地对话：创建、查询、重命名、归档、置顶、加星、标签、分组与删除。"
      },
      ja: {
        name: "会話管理 API",
        description: "HTTP+JSON でローカル会話を管理します。作成・一覧取得・名前変更・アーカイブ・ピン留め・スター・タグ・グループ・削除に対応。"
      }
    }
  },
  document_deliverables: {
    sourceName: "document_deliverables",
    sourceDescription: "Produces and verifies spreadsheets (.xlsx), documents (.docx), slide decks (.pptx), and PDFs (.pdf). Use when creating, editing, or filling .xlsx, .docx, .pptx, or .pdf files. Don't use for plain Markdown, source code, JSON/CSV/YAML data files, or interactive HTML widgets.",
    translations: {
      "zh-TW": {
        name: "文件產出與驗證",
        description: "建立、編輯與驗證試算表 (.xlsx)、文件 (.docx)、簡報 (.pptx) 與 PDF 檔案。"
      },
      "zh-CN": {
        name: "文档产出与验证",
        description: "创建、编辑与验证电子表格 (.xlsx)、文档 (.docx)、演示文稿 (.pptx) 与 PDF 文件。"
      },
      ja: {
        name: "ドキュメント作成・検証",
        description: "表計算 (.xlsx)、文書 (.docx)、スライド (.pptx)、PDF (.pdf) を作成・編集・検証します。"
      }
    }
  },
  generative_ui: {
    sourceName: "generative_ui",
    sourceDescription: "How to render rich interactive HTML widgets inline in the chat or as standalone artifacts. Use this skill when you want to show the user diagrams, data visualizations, interactive controls, educational walkthroughs, or any rich visual content beyond plain text and markdown.",
    translations: {
      "zh-TW": {
        name: "互動式 HTML 介面",
        description: "在對話中或作為獨立成品呈現圖表、資料視覺化與互動控制項等 HTML 小工具。"
      },
      "zh-CN": {
        name: "交互式 HTML 界面",
        description: "在对话中或作为独立产物呈现图表、数据可视化与交互控件等 HTML 小组件。"
      },
      ja: {
        name: "インタラクティブ UI",
        description: "図解・データ可視化・操作パネルなどの HTML ウィジェットをチャット内やアーティファクトとして描画します。"
      }
    }
  },
  "mcp-app-development": {
    sourceName: "mcp-app-development",
    sourceDescription: "Build, package, and debug MCP Apps for Antigravity: MCP server tools whose results render as interactive UI in the conversation, in the side pane, or full-page from the sidebar. Use when adding a UI to an MCP tool, building or theming the app itself, packaging it as a plugin, or debugging an app that doesn't render or behave as expected.",
    translations: {
      "zh-TW": {
        name: "MCP App 開發",
        description: "建立、打包與除錯 Antigravity MCP Apps，讓工具結果以互動介面呈現於對話、側邊欄或全頁。"
      },
      "zh-CN": {
        name: "MCP App 开发",
        description: "构建、打包与调试 Antigravity MCP Apps，使工具结果以交互界面呈现在对话、侧边栏或全页。"
      },
      ja: {
        name: "MCP App 開発",
        description: "会話・サイドペイン・全画面でインタラクティブ UI を描画する Antigravity 向け MCP App を開発・パッケージング・デバッグします。"
      }
    }
  },
  memory: {
    sourceName: "memory",
    sourceDescription: "Review, understand, update, or delete what the agent remembers across chats.",
    translations: {
      "zh-TW": {
        name: "跨對話記憶",
        description: "檢視、理解、更新或刪除代理人在跨對話中所記住的資訊。"
      },
      "zh-CN": {
        name: "跨对话记忆",
        description: "查看、理解、更新或删除代理在跨对话中记住的信息。"
      },
      ja: {
        name: "メモリ管理",
        description: "会話をまたいでエージェントが記憶している内容を確認・更新・削除します。"
      }
    }
  },
  "migrate-agent-settings": {
    sourceName: "migrate-agent-settings",
    sourceDescription: "Migrates the user's MCP servers, skills, slash commands, subagents, and instruction files from other coding agents (Claude Code, Codex, Cursor, Gemini CLI) into one new Antigravity plugin. Use when the user wants to bring over, import, or migrate their setup or config from another agent or tool. Don't use for installing Marketplace plugins or authoring a new plugin from scratch (use the plugin skill).",
    translations: {
      "zh-TW": {
        name: "遷移代理人設定",
        description: "將 Claude Code、Codex、Cursor 或 Gemini CLI 的 MCP、技能、指令與設定遷移為新的 Antigravity 插件。"
      },
      "zh-CN": {
        name: "迁移代理设置",
        description: "将 Claude Code、Codex、Cursor 或 Gemini CLI 的 MCP、技能、指令与配置迁移为新的 Antigravity 插件。"
      },
      ja: {
        name: "エージェント設定移行",
        description: "Claude Code・Codex・Cursor・Gemini CLI の MCP・スキル・設定を新しい Antigravity プラグインへ移行します。"
      }
    }
  },
  "migrate-workflows": {
    sourceName: "migrate-workflows",
    sourceDescription: "Automatically migrate legacy workflows to modern skills across global and workspace configurations. Scans for existing workflows, creates target SKILL.md files, and safely archives old workflow files.",
    translations: {
      "zh-TW": {
        name: "遷移舊版工作流",
        description: "掃描全域與工作區中的舊版工作流，自動轉換為現代 Skill（SKILL.md）並安全封存舊檔。"
      },
      "zh-CN": {
        name: "迁移旧版工作流",
        description: "扫描全局与工作区中的旧版工作流，自动转换为现代 Skill（SKILL.md）并安全归档旧文件。"
      },
      ja: {
        name: "ワークフロー移行",
        description: "グローバルやワークスペースの旧ワークフローを検出し、SKILL.md へ自動変換して旧ファイルを安全にアーカイブします。"
      }
    }
  },
  "permissioned-github": {
    sourceName: "permissioned-github",
    sourceDescription: "Guidelines for interacting with GitHub and request permissions from the user when commands fail due to restrictions in the agent environment.",
    translations: {
      "zh-TW": {
        name: "GitHub 權限操作指南",
        description: "與 GitHub 互動的準則，以及指令因環境權限受限失敗時向使用者請求授權的流程。"
      },
      "zh-CN": {
        name: "GitHub 权限操作指南",
        description: "与 GitHub 交互的准则，以及命令因环境权限受限失败时向用户请求授权的流程。"
      },
      ja: {
        name: "GitHub 権限ガイド",
        description: "GitHub 操作のガイドラインと、環境制限でコマンドが失敗した際にユーザーへ権限を依頼する手順。"
      }
    }
  },
  plugin: {
    sourceName: "plugin",
    sourceDescription: "How to manage and create plugins — namespaced bundles of skills, agents, rules, MCP servers and hooks that install, enable and disable as a single unit. Use this skill when the user wants to enable, disable, install or uninstall a plugin, when they want to create a new plugin, or when a new customization should be packaged into a plugin rather than left loose. Also triggered by the /plugin slash command. Don't use for the underlying customization system itself — discovery roots, loading priority, or authoring a standalone skill, agent, rule, hook or MCP server outside a plugin; see the customizations guide skill for those.",
    translations: {
      "zh-TW": {
        name: "插件管理與建立",
        description: "管理、安裝、啟停與建立插件（打包技能、代理人、規則、MCP 與 Hook），亦可用 /plugin 觸發。"
      },
      "zh-CN": {
        name: "插件管理与创建",
        description: "管理、安装、启停与创建插件（打包技能、代理、规则、MCP 与 Hook），也可通过 /plugin 触发。"
      },
      ja: {
        name: "プラグイン管理・作成",
        description: "スキル・エージェント・ルール・MCP・フックをまとめたプラグインの管理・作成を行います。/plugin でも起動します。"
      }
    }
  },
  "run-workflow": {
    sourceName: "run-workflow",
    sourceDescription: "How to write and run a dynamic workflow script with the `run_workflow` tool: a Python script that orchestrates many agents with `agent`, `parallel`, `pipeline`, and `phase`. Use when a task splits into many independent or staged pieces of agent work (fan out over files, modules, bugs, or review angles, then aggregate), or when the user asks for a workflow. Don't use for a single delegated task (use a subagent) or for legacy workflow files (see migrate-workflows).",
    translations: {
      "zh-TW": {
        name: "動態工作流腳本",
        description: "使用 run_workflow 撰寫與執行 Python 腳本，協調多個代理人平行或分階段完成任務。"
      },
      "zh-CN": {
        name: "动态工作流脚本",
        description: "使用 run_workflow 编写与运行 Python 脚本，协调多个代理并行或分阶段完成任务。"
      },
      ja: {
        name: "動的ワークフロー",
        description: "run_workflow で Python スクリプトを実行し、複数エージェントを並列・段階的に協調させます。"
      }
    }
  },
  native_swarm: {
    sourceName: "swarm",
    sourceDescription: "(Preview & Quota Heavy) Run a swarm: several agents working in parallel on one task, each in its own conversation, collaborating through a shared message board. Use when the work splits into pieces that can be done at the same time, or when a second pair of eyes should check the first pair's work.",
    translations: {
      "zh-TW": {
        name: "蜂群協作",
        description: "（預覽且高配額）啟動多個代理人透過共用留言板平行協作完成單一任務。"
      },
      "zh-CN": {
        name: "蜂群协作",
        description: "（预览且高配额）启动多个代理通过共享留言板并行协作完成单个任务。"
      },
      ja: {
        name: "スウォーム協調",
        description: "（プレビュー・クォータ消費大）複数のエージェントが共有ボード上で並列協働してタスクを進めます。"
      }
    }
  },
  native_swarm_coordination: {
    sourceName: "swarm",
    sourceDescription: "(Preview & Quota Heavy) Run a swarm: several agents working in parallel on one task, each in its own conversation, collaborating through a shared message board. Use when the work splits into pieces that can be done at the same time, or when a second pair of eyes should check the first pair's work.",
    translations: {
      "zh-TW": {
        name: "蜂群協作（協調）",
        description: "（預覽且高配額）啟動多個代理人透過共用留言板平行協作完成單一任務。"
      },
      "zh-CN": {
        name: "蜂群协作（协调）",
        description: "（预览且高配额）启动多个代理通过共享留言板并行协作完成单个任务。"
      },
      ja: {
        name: "スウォーム協調（調整）",
        description: "（プレビュー・クォータ消費大）複数のエージェントが共有ボード上で並列協働してタスクを進めます。"
      }
    }
  },
  native_swarm_sizing: {
    sourceName: "swarm",
    sourceDescription: "(Preview & Quota Heavy) Run a swarm: several agents working in parallel on one task, each in its own conversation, collaborating through a shared message board. Use when the work splits into pieces that can be done at the same time, or when a second pair of eyes should check the first pair's work.",
    translations: {
      "zh-TW": {
        name: "蜂群協作（規模）",
        description: "（預覽且高配額）啟動多個代理人透過共用留言板平行協作完成單一任務。"
      },
      "zh-CN": {
        name: "蜂群协作（规模）",
        description: "（预览且高配额）启动多个代理通过共享留言板并行协作完成单个任务。"
      },
      ja: {
        name: "スウォーム協調（規模）",
        description: "（プレビュー・クォータ消費大）複数のエージェントが共有ボード上で並列協働してタスクを進めます。"
      }
    }
  },
  swarm_monitor: {
    sourceName: "swarm_monitor",
    sourceDescription: "ONLY for the native-swarm worker whose brief says it is the monitor. On a timer, it checks whether the whole swarm has stalled and calls on the one member who can unstick it. Coordinators and other workers: do not load this.",
    translations: {
      "zh-TW": {
        name: "蜂群停滯監控",
        description: "僅供被指派為監控者的原生蜂群成員使用，定時檢查整體是否停滯並喚醒對應成員。"
      },
      "zh-CN": {
        name: "蜂群停滞监控",
        description: "仅供被指派为监控者的原生蜂群成员使用，定时检查整体是否停滞并唤醒对应成员。"
      },
      ja: {
        name: "スウォーム監視",
        description: "監視役に指定されたネイティブスウォームのワーカー専用。全体の停滞を定期確認し、必要なメンバーを呼び出します。"
      }
    }
  },
  swarm_narrator: {
    sourceName: "swarm_narrator",
    sourceDescription: "ONLY for the native-swarm worker whose brief says it is the narrator. It watches the board and keeps the facts behind the user's Overview (view.json) current. Coordinators and other workers: do not load this.",
    translations: {
      "zh-TW": {
        name: "蜂群總覽敘事",
        description: "僅供被指派為敘事者的原生蜂群成員使用，負責更新使用者總覽頁面（view.json）。"
      },
      "zh-CN": {
        name: "蜂群总览叙事",
        description: "仅供被指派为叙事者的原生蜂群成员使用，负责更新用户总览页面（view.json）。"
      },
      ja: {
        name: "スウォーム概要記録",
        description: "ナレーター役に指定されたネイティブスウォームのワーカー専用。ボードを監視し Overview（view.json）を更新します。"
      }
    }
  },
  swarm_pane: {
    sourceName: "swarm_pane",
    sourceDescription: "ONLY for the coordinator of an active /swarm session. What the coordinator writes so the Swarm UI's Overview can show the swarm's goal, its groups of work and a screenshot timeline; load it before you brief and add the first workers. Outside /swarm, do not load this.",
    translations: {
      "zh-TW": {
        name: "蜂群面板總覽",
        description: "僅供 /swarm 協調者使用，用於設定 Swarm UI 總覽的目標、工作分組與截圖時間軸。"
      },
      "zh-CN": {
        name: "蜂群面板总览",
        description: "仅供 /swarm 协调者使用，用于设置 Swarm UI 总览的目标、工作分组与截图时间轴。"
      },
      ja: {
        name: "スウォーム概要パネル",
        description: "/swarm のコーディネーター専用。Swarm UI 概要の目標・作業グループ・スクリーンショット履歴を構成します。"
      }
    }
  },
  theme: {
    sourceName: "theme",
    sourceDescription: "Create, customize, and package UI theme plugins (color palettes, syntax highlighting, and optional Home and Chat wallpapers). Use when the user types /theme or asks to create, make, customize, change, tune, or fix a UI theme, restyle how the app looks, pick custom colors, or add a Home or Chat wallpaper. Don't use for general plugin lifecycle (use plugin) or styling standalone web apps.",
    translations: {
      "zh-TW": {
        name: "UI 主題插件",
        description: "建立、自訂與打包 UI 主題插件（配色、語法醒目提示與桌布），亦可用 /theme 觸發。"
      },
      "zh-CN": {
        name: "UI 主题插件",
        description: "创建、自定义与打包 UI 主题插件（配色、语法高亮与壁纸），也可通过 /theme 触发。"
      },
      ja: {
        name: "UI テーマプラグイン",
        description: "配色・シンタックスハイライト・壁紙を含む UI テーマプラグインを作成・調整・パッケージングします。/theme でも起動します。"
      }
    }
  },
  "ui-plugin-navigation": {
    sourceName: "ui-plugin-navigation",
    sourceDescription: "Discover UI plugin panels relevant to the current task and surface a one-click pill in chat to open (toggle) them in the side pane. Use when a running UI plugin's panel would help with what the user is doing, or right after the user enables a new UI plugin pane and a shortcut to open it is handy.",
    translations: {
      "zh-TW": {
        name: "UI 插件導覽",
        description: "探索與目前任務相關的 UI 插件面板，並在對話中提供一鍵開啟側邊面板的按鈕。"
      },
      "zh-CN": {
        name: "UI 插件导航",
        description: "发现与当前任务相关的 UI 插件面板，并在对话中提供一键打开侧边面板的按钮。"
      },
      ja: {
        name: "UI プラグイン案内",
        description: "現在の作業に合う UI プラグインパネルを見つけ、チャット内にサイドペインを開くワンクリックボタンを表示します。"
      }
    }
  }
};

// src/features/ui/skill-card/locales/zh-CN/messages.po
var messages_default5 = `msgid ""
msgstr ""
"Language: zh-CN\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "(No description)"
msgstr "（无描述）"

msgid "Click to disable"
msgstr "点击关闭"

msgid "Click to enable"
msgstr "点击开启"
`;

// src/features/ui/skill-card/locales/zh-TW/messages.po
var messages_default6 = `msgid ""
msgstr ""
"Language: zh-TW\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "(No description)"
msgstr "（無敘述）"

msgid "Click to disable"
msgstr "點擊關閉"

msgid "Click to enable"
msgstr "點擊開啟"
`;

// src/features/ui/skill-card/skill-card.i18n.ts
var SKILL_CARD_CATALOGS = {
  "zh-TW": parsePoCatalog(messages_default6),
  "zh-CN": parsePoCatalog(messages_default5),
  ja: parsePoCatalog(messages_default4)
};
var SKILL_TRANSLATIONS = skill_translations_default;

// src/features/ui/locales/ja/messages.po
var messages_default7 = `msgid ""
msgstr ""
"Language: ja\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "Built-in Skills"
msgstr "組み込みスキル"

msgid "Manage Antigravity built-in skills. Disabled skills move to this plugin's disabled-skills/ folder and apply to new conversations."
msgstr "Antigravity の公式組み込みスキルを管理します。無効化したスキルはプラグイン内の disabled-skills/ に移動され、新しい会話から反映されます。"

msgid "Enabled"
msgstr "有効"

msgid "Disabled"
msgstr "無効"

msgid "All"
msgstr "すべて"

msgid "Search skill name or description..."
msgstr "スキル名または説明を検索..."

msgid "Filter skills by status"
msgstr "ステータスで絞り込み"

msgid "Enable Visible"
msgstr "表示中を有効化"

msgid "Disable Visible"
msgstr "表示中を無効化"

msgid "Refresh"
msgstr "更新"

msgid "Loading..."
msgstr "読み込み中..."

msgid "Built-in directory:"
msgstr "組み込みディレクトリ："

msgid "Disabled storage:"
msgstr "無効化スキルの保管先："

msgid "(outside skills/, never loaded by Antigravity)"
msgstr "（skills/ 配下ではないため Antigravity には読み込まれません）"

msgid "No matching built-in skills found."
msgstr "条件に一致する組み込みスキルが見つかりません。"

msgid "Action failed"
msgstr "操作に失敗しました"

msgid "Auto-moved {count} updated skill(s) back to disabled based on your settings: {names}"
msgstr "公式フォルダに再出現した {count} 件のスキルを設定に従って自動で無効に戻しました：{names}"

msgid "Language"
msgstr "言語"

msgid "Add Language Pack"
msgstr "言語パックを追加"

msgid "Settings"
msgstr "設定"

msgid "Font Size"
msgstr "フォントサイズ"

msgid "Small"
msgstr "小"

msgid "Medium"
msgstr "中"

msgid "Large"
msgstr "大"
`;

// src/features/ui/locales/zh-CN/messages.po
var messages_default8 = `msgid ""
msgstr ""
"Language: zh-CN\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "Built-in Skills"
msgstr "内置技能"

msgid "Manage Antigravity built-in skills. Disabled skills move to this plugin's disabled-skills/ folder and apply to new conversations."
msgstr "管理 Antigravity 官方内置技能。关闭后会移至插件的 disabled-skills/ 文件夹，新开对话后生效。"

msgid "Enabled"
msgstr "已开启"

msgid "Disabled"
msgstr "已关闭"

msgid "All"
msgstr "全部"

msgid "Search skill name or description..."
msgstr "搜索技能名称或描述..."

msgid "Filter skills by status"
msgstr "按状态筛选技能"

msgid "Enable Visible"
msgstr "开启显示项"

msgid "Disable Visible"
msgstr "关闭显示项"

msgid "Refresh"
msgstr "刷新"

msgid "Loading..."
msgstr "加载中..."

msgid "Built-in directory:"
msgstr "内置目录："

msgid "Disabled storage:"
msgstr "停用暂存："

msgid "(outside skills/, never loaded by Antigravity)"
msgstr "（不在 skills/ 目录下，不会被 Antigravity 加载）"

msgid "No matching built-in skills found."
msgstr "找不到符合条件的内置技能。"

msgid "Action failed"
msgstr "操作失败"

msgid "Auto-moved {count} updated skill(s) back to disabled based on your settings: {names}"
msgstr "检测到官方重新出现 {count} 个技能，已按你的设置自动移回停用：{names}"

msgid "Language"
msgstr "语言"

msgid "Add Language Pack"
msgstr "新增语言包"

msgid "Settings"
msgstr "设置"

msgid "Font Size"
msgstr "字体大小"

msgid "Small"
msgstr "小"

msgid "Medium"
msgstr "中"

msgid "Large"
msgstr "大"
`;

// src/features/ui/locales/zh-TW/messages.po
var messages_default9 = `msgid ""
msgstr ""
"Language: zh-TW\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "Built-in Skills"
msgstr "內建技能"

msgid "Manage Antigravity built-in skills. Disabled skills move to this plugin's disabled-skills/ folder and apply to new conversations."
msgstr "管理 Antigravity 官方內建技能。關閉後會移至插件的 disabled-skills/ 資料夾，新開對話後生效。"

msgid "Enabled"
msgstr "已開啟"

msgid "Disabled"
msgstr "已關閉"

msgid "All"
msgstr "全部"

msgid "Search skill name or description..."
msgstr "搜尋技能名稱或敘述..."

msgid "Filter skills by status"
msgstr "依狀態篩選技能"

msgid "Enable Visible"
msgstr "開啟顯示項"

msgid "Disable Visible"
msgstr "關閉顯示項"

msgid "Refresh"
msgstr "重新整理"

msgid "Loading..."
msgstr "載入中..."

msgid "Built-in directory:"
msgstr "內建目錄："

msgid "Disabled storage:"
msgstr "停用暫存："

msgid "(outside skills/, never loaded by Antigravity)"
msgstr "（不在 skills/ 底下，不會被 Antigravity 載入）"

msgid "No matching built-in skills found."
msgstr "找不到符合條件的內建技能。"

msgid "Action failed"
msgstr "操作失敗"

msgid "Auto-moved {count} updated skill(s) back to disabled based on your settings: {names}"
msgstr "偵測到官方重新出現 {count} 個技能，已依你的設定自動移回停用：{names}"

msgid "Language"
msgstr "語言"

msgid "Add Language Pack"
msgstr "新增語言包"

msgid "Settings"
msgstr "設定"

msgid "Font Size"
msgstr "字型大小"

msgid "Small"
msgstr "小"

msgid "Medium"
msgstr "中"

msgid "Large"
msgstr "大"
`;

// src/features/ui/skill-card/skill-card.i18n.ts
var SKILL_CARD_CATALOGS2 = {
  "zh-TW": parsePoCatalog(messages_default6),
  "zh-CN": parsePoCatalog(messages_default5),
  ja: parsePoCatalog(messages_default4)
};

// src/features/ui/ui.i18n.ts
var UI_CATALOGS = {
  "zh-TW": { ...parsePoCatalog(messages_default9), ...SKILL_CARD_CATALOGS2["zh-TW"] },
  "zh-CN": { ...parsePoCatalog(messages_default8), ...SKILL_CARD_CATALOGS2["zh-CN"] },
  ja: { ...parsePoCatalog(messages_default7), ...SKILL_CARD_CATALOGS2.ja }
};

// src/shared/paths.ts
import { homedir } from "node:os";
import { dirname as dirname3, isAbsolute as isAbsolute2, relative as relative2, resolve as resolve2 } from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";
function detectDefaultPluginRoot2() {
  const fromMeta = fileURLToPath2(import.meta.url);
  if (fromMeta.includes("$bunfs") || fromMeta.includes("~BUN")) {
    return resolve2(dirname3(process.execPath), "..");
  }
  const fileDir = dirname3(fromMeta);
  if (fileDir.endsWith("dist")) {
    return resolve2(fileDir, "..");
  }
  return resolve2(fileDir, "..", "..");
}
var DEFAULT_PLUGIN_ROOT2 = detectDefaultPluginRoot2();
function resolveSkillPaths() {
  const pluginRoot = process.env.AGY_SKILLS_PLUGIN_ROOT ? resolve2(process.env.AGY_SKILLS_PLUGIN_ROOT) : DEFAULT_PLUGIN_ROOT2;
  const builtinSkillsDir = process.env.AGY_SKILLS_BUILTIN_DIR ? resolve2(process.env.AGY_SKILLS_BUILTIN_DIR) : resolve2(homedir(), ".gemini", "antigravity", "builtin", "skills");
  const pluginSkillsDir = resolve2(pluginRoot, "skills");
  const disabledSkillsDir = resolve2(pluginRoot, "disabled-skills");
  const settingsFilePath = resolve2(pluginRoot, "settings.json");
  const translationsDir = resolve2(pluginRoot, "translations");
  return {
    builtinSkillsDir,
    pluginRoot,
    pluginSkillsDir,
    disabledSkillsDir,
    settingsFilePath,
    translationsDir
  };
}

// src/shared/user-translations.ts
import { readdir as readdir2, readFile as readFile3, stat as stat2 } from "node:fs/promises";
import { basename, join as join2 } from "node:path";
var BUILTIN_LOCALE_SET = new Set(SUPPORTED_LOCALES);
function isBuiltInLocale(locale) {
  return BUILTIN_LOCALE_SET.has(locale);
}
function extractPlaceholders(text) {
  const found = new Set;
  const re = /\{([A-Za-z0-9_]+)\}/g;
  let match = re.exec(text);
  while (match) {
    if (match[1])
      found.add(match[1]);
    match = re.exec(text);
  }
  return Array.from(found).sort();
}
function validateUserTranslationPack(raw, filePath, options) {
  const errors = [];
  const warnings = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      filePath,
      valid: false,
      errors: ["Translation pack must be a JSON object."],
      warnings
    };
  }
  const obj = raw;
  const rawLocale = typeof obj.locale === "string" ? obj.locale.trim() : "";
  const fallbackFromFile = basename(filePath, ".json").trim();
  const locale = rawLocale || fallbackFromFile;
  if (!locale) {
    errors.push('Missing required "locale" field.');
  }
  const label = typeof obj.label === "string" ? obj.label.trim() : "";
  if (locale && !isBuiltInLocale(locale) && !label) {
    errors.push(`New language "${locale}" must provide a non-empty "label" (display name).`);
  }
  const ui = {};
  if (obj.ui !== undefined) {
    if (!obj.ui || typeof obj.ui !== "object" || Array.isArray(obj.ui)) {
      errors.push('"ui" must be an object mapping English source strings to translations.');
    } else {
      for (const [key, value] of Object.entries(obj.ui)) {
        if (typeof value !== "string") {
          errors.push(`ui["${key}"] must be a string.`);
          continue;
        }
        const trimmed = value.trim();
        if (!trimmed)
          continue;
        ui[key] = value;
        if (options?.knownUiKeys && !options.knownUiKeys.has(key)) {
          warnings.push(`ui["${key}"] is not a built-in key (kept as custom override).`);
        }
        const expected = extractPlaceholders(key);
        const actual = extractPlaceholders(value);
        if (expected.join(",") !== actual.join(",")) {
          warnings.push(`Placeholder mismatch in ui["${key}"]: expected {${expected.join(", ")}}, got {${actual.join(", ")}}.`);
        }
      }
    }
  }
  const skills = {};
  if (obj.skills !== undefined) {
    if (!obj.skills || typeof obj.skills !== "object" || Array.isArray(obj.skills)) {
      errors.push('"skills" must be an object keyed by skill dirName.');
    } else {
      const skillMap = new Map((options?.currentSkills ?? []).map((skill) => [skill.dirName, skill]));
      for (const [dirName, entry] of Object.entries(obj.skills)) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
          errors.push(`skills["${dirName}"] must be an object.`);
          continue;
        }
        const item = entry;
        const sourceName = typeof item.sourceName === "string" ? item.sourceName : "";
        const sourceDescription = typeof item.sourceDescription === "string" ? item.sourceDescription : "";
        const name = typeof item.name === "string" ? item.name : "";
        const description = typeof item.description === "string" ? item.description : "";
        if (!sourceName || typeof item.sourceDescription !== "string") {
          errors.push(`skills["${dirName}"] must include "sourceName" and "sourceDescription" strings.`);
          continue;
        }
        if (!name && !description) {
          warnings.push(`skills["${dirName}"] has empty name and description; skipped.`);
          continue;
        }
        skills[dirName] = { sourceName, sourceDescription, name, description };
        const current = skillMap.get(dirName);
        if (current) {
          if (current.name !== sourceName || current.description !== sourceDescription) {
            warnings.push(`skills["${dirName}"] source text changed upstream; UI will fall back to original.`);
          }
        }
      }
    }
  }
  if (errors.length > 0) {
    return { filePath, valid: false, errors, warnings };
  }
  const pack = {
    locale,
    ...label ? { label } : {},
    ui,
    skills
  };
  return { filePath, valid: true, pack, errors, warnings };
}
async function existsDir2(path) {
  try {
    return (await stat2(path)).isDirectory();
  } catch {
    return false;
  }
}
async function loadUserTranslations(translationsDir, options) {
  const languages = SUPPORTED_LOCALES.map((locale) => ({
    locale,
    label: LOCALE_LABELS[locale],
    builtIn: true
  }));
  const languageIndex = new Map(languages.map((item) => [item.locale, item]));
  const uiCatalogs = {};
  const skillTranslations = {};
  const results = [];
  if (!await existsDir2(translationsDir)) {
    return { languages, uiCatalogs, skillTranslations, results };
  }
  const entries = await readdir2(translationsDir, { withFileTypes: true });
  const jsonFiles = entries.filter((entry) => entry.isFile() && entry.name.endsWith(".json")).map((entry) => join2(translationsDir, entry.name)).sort();
  for (const filePath of jsonFiles) {
    let raw;
    try {
      const content = await readFile3(filePath, "utf8");
      raw = JSON.parse(content);
    } catch (error) {
      results.push({
        filePath,
        valid: false,
        errors: [`Invalid JSON: ${error instanceof Error ? error.message : String(error)}`],
        warnings: []
      });
      continue;
    }
    const validation = validateUserTranslationPack(raw, filePath, options);
    results.push(validation);
    if (!validation.valid || !validation.pack)
      continue;
    const { locale, label, ui, skills } = validation.pack;
    const existingLang = languageIndex.get(locale);
    if (existingLang) {
      if (label)
        existingLang.label = label;
    } else if (label) {
      const option = { locale, label, builtIn: false };
      languages.push(option);
      languageIndex.set(locale, option);
    }
    if (ui && Object.keys(ui).length > 0) {
      uiCatalogs[locale] = { ...uiCatalogs[locale] ?? {}, ...ui };
    }
    if (skills && Object.keys(skills).length > 0) {
      skillTranslations[locale] = { ...skillTranslations[locale] ?? {}, ...skills };
    }
  }
  return { languages, uiCatalogs, skillTranslations, results };
}

// src/cli.ts
function collectKnownUiKeys() {
  const keys = new Set;
  for (const catalog of Object.values(UI_CATALOGS)) {
    for (const key of Object.keys(catalog))
      keys.add(key);
  }
  for (const catalog of Object.values(SKILL_CATALOGS2)) {
    for (const key of Object.keys(catalog))
      keys.add(key);
  }
  return Array.from(keys).sort((a, b) => a.localeCompare(b, "en"));
}
function printHelp() {
  console.log(`agy-skills-setting CLI \u2014 manage skill toggles and user language packs

Usage:
  bun run cli <command> [options]

Commands:
  list, status              Show current skill toggle states
    --filter <all|enabled|disabled>  Filter skills by state (default: all)
    --json                  Output structured JSON

  enable <dirName...>       Enable one or more skills
    --json                  Output structured JSON

  disable <dirName...>      Disable one or more skills
    --json                  Output structured JSON

  toggle <dirName> <on|off> Set a single skill's state (on/off/true/false)
    --json                  Output structured JSON

  keys                      List translatable UI keys and detected skills
    --scope <ui|skills|all> Filter output scope (default: all)
    --locale <code>         Include existing translation status for a locale
    --json                  Output structured JSON

  locales                   List built-in and user-supplied languages
    --json                  Output structured JSON

  template <locale>         Generate a starter <locale>.json language pack
    --label <name>          Display name (REQUIRED for new languages)
    --out <path>            Output file path (default: <translationsDir>/<locale>.json)
    --write                 Write directly to disk instead of printing to stdout

  validate [file]           Validate one file or all packs under translations/
    --json                  Output structured JSON

  --help, -h                Show this help message

User pack folder:
  ${resolveSkillPaths().translationsDir}
`);
}
function parseFlags(args) {
  const positionals = [];
  const flags = {};
  for (let i = 0;i < args.length; i++) {
    const arg = args[i] ?? "";
    if (arg === "--json" || arg === "--write" || arg === "--help" || arg === "-h") {
      flags[arg] = true;
    } else if (arg.startsWith("--")) {
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags[arg] = next;
        i++;
      } else {
        flags[arg] = true;
      }
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}
async function cmdKeys(flags) {
  const paths = resolveSkillPaths();
  const scope = typeof flags["--scope"] === "string" ? flags["--scope"] : "all";
  const locale = typeof flags["--locale"] === "string" ? flags["--locale"] : undefined;
  const asJson = Boolean(flags["--json"]);
  const uiKeys = collectKnownUiKeys();
  const knownUiKeySet = new Set(uiKeys);
  const { skills } = await listBuiltInSkills(paths, { reconcile: false });
  const user = await loadUserTranslations(paths.translationsDir, {
    knownUiKeys: knownUiKeySet,
    currentSkills: skills
  });
  const uiPayload = scope === "skills" ? undefined : uiKeys.map((key) => {
    const placeholders = extractPlaceholders(key);
    let current;
    if (locale) {
      current = user.uiCatalogs[locale]?.[key] ?? UI_CATALOGS[locale]?.[key] ?? SKILL_CATALOGS2[locale]?.[key];
    }
    return {
      key,
      ...placeholders.length > 0 ? { placeholders } : {},
      ...locale ? { translated: Boolean(current), value: current ?? null } : {}
    };
  });
  const skillsPayload = scope === "ui" ? undefined : skills.map((skill) => {
    let current;
    if (locale) {
      const userEntry = user.skillTranslations[locale]?.[skill.dirName];
      if (userEntry && userEntry.sourceName === skill.name && userEntry.sourceDescription === skill.description) {
        current = { name: userEntry.name, description: userEntry.description };
      } else {
        const builtInEntry = SKILL_TRANSLATIONS[skill.dirName];
        if (builtInEntry && builtInEntry.sourceName === skill.name && builtInEntry.sourceDescription === skill.description) {
          current = builtInEntry.translations[locale];
        }
      }
    }
    return {
      dirName: skill.dirName,
      sourceName: skill.name,
      sourceDescription: skill.description,
      ...locale ? { translated: Boolean(current), value: current ?? null } : {}
    };
  });
  if (asJson) {
    console.log(JSON.stringify({
      translationsDir: paths.translationsDir,
      ...locale ? { locale } : {},
      ...uiPayload ? { ui: uiPayload } : {},
      ...skillsPayload ? { skills: skillsPayload } : {}
    }, null, 2));
    return;
  }
  if (uiPayload) {
    console.log(`UI / Backend keys (${uiPayload.length}):`);
    for (const item of uiPayload) {
      const status = locale ? (item.translated ? "[x]" : "[ ]") + " " : "";
      const ph = item.placeholders ? ` {${item.placeholders.join(", ")}}` : "";
      console.log(`  ${status}${item.key}${ph}`);
    }
    console.log("");
  }
  if (skillsPayload) {
    console.log(`Detected skills (${skillsPayload.length}):`);
    for (const item of skillsPayload) {
      const status = locale ? (item.translated ? "[x]" : "[ ]") + " " : "";
      console.log(`  ${status}${item.dirName} (name: "${item.sourceName}")`);
    }
  }
}
async function cmdLocales(flags) {
  const paths = resolveSkillPaths();
  const user = await loadUserTranslations(paths.translationsDir);
  if (flags["--json"]) {
    console.log(JSON.stringify({
      translationsDir: paths.translationsDir,
      languages: user.languages,
      invalidFiles: user.results.filter((r) => !r.valid).map((r) => ({ filePath: r.filePath, errors: r.errors }))
    }, null, 2));
    return;
  }
  console.log(`Languages (folder: ${paths.translationsDir}):`);
  for (const lang of user.languages) {
    console.log(`  - ${lang.locale}: ${lang.label} (${lang.builtIn ? "built-in" : "user"})`);
  }
  const invalid = user.results.filter((r) => !r.valid);
  if (invalid.length > 0) {
    console.log(`
Skipped invalid files:`);
    for (const item of invalid) {
      console.log(`  - ${item.filePath}: ${item.errors.join("; ")}`);
    }
  }
}
async function cmdTemplate(positionals, flags) {
  const locale = positionals[0]?.trim() ?? "";
  if (!locale) {
    console.error('Error: locale argument is required. Example: bun run cli template ko --label "\uD55C\uAD6D\uC5B4"');
    process.exit(1);
  }
  const label = typeof flags["--label"] === "string" ? flags["--label"].trim() : "";
  if (!isBuiltInLocale(locale) && !label) {
    console.error(`Error: new language "${locale}" requires --label "<display name>". Example: --label "\uD55C\uAD6D\uC5B4"`);
    process.exit(1);
  }
  const paths = resolveSkillPaths();
  const uiKeys = collectKnownUiKeys();
  const { skills } = await listBuiltInSkills(paths, { reconcile: false });
  const ui = {};
  for (const key of uiKeys) {
    ui[key] = "";
  }
  const skillEntries = {};
  for (const skill of skills) {
    skillEntries[skill.dirName] = {
      sourceName: skill.name,
      sourceDescription: skill.description,
      name: "",
      description: ""
    };
  }
  const payload = {
    locale,
    ...label ? { label } : {},
    ui,
    skills: skillEntries
  };
  const json = JSON.stringify(payload, null, 2) + `
`;
  if (flags["--write"]) {
    const outPath = typeof flags["--out"] === "string" ? resolve3(flags["--out"]) : join3(paths.translationsDir, `${locale}.json`);
    await mkdir3(resolve3(outPath, ".."), { recursive: true });
    await writeFile2(outPath, json, "utf8");
    console.log(`Wrote template to ${outPath}`);
  } else {
    process.stdout.write(json);
  }
}
async function cmdValidate(positionals, flags) {
  const paths = resolveSkillPaths();
  const knownUiKeys = new Set(collectKnownUiKeys());
  const { skills } = await listBuiltInSkills(paths, { reconcile: false });
  const targetFile = positionals[0];
  let results;
  if (targetFile) {
    const fullPath = resolve3(targetFile);
    try {
      const raw = JSON.parse(await readFile4(fullPath, "utf8"));
      results = [validateUserTranslationPack(raw, fullPath, { knownUiKeys, currentSkills: skills })];
    } catch (error) {
      results = [
        {
          filePath: fullPath,
          valid: false,
          errors: [`Invalid JSON or unreadable file: ${error instanceof Error ? error.message : String(error)}`],
          warnings: []
        }
      ];
    }
  } else {
    const loaded = await loadUserTranslations(paths.translationsDir, {
      knownUiKeys,
      currentSkills: skills
    });
    results = loaded.results;
  }
  if (flags["--json"]) {
    console.log(JSON.stringify({ results }, null, 2));
  } else if (results.length === 0) {
    console.log(`No translation pack files found in ${paths.translationsDir}`);
  } else {
    for (const r of results) {
      console.log(`${r.valid ? "[PASS]" : "[FAIL]"} ${r.filePath}`);
      for (const err of r.errors)
        console.log(`  ERROR: ${err}`);
      for (const warn of r.warnings)
        console.log(`  WARN:  ${warn}`);
    }
  }
  if (results.some((r) => !r.valid)) {
    process.exit(1);
  }
}
async function cmdList(flags) {
  const paths = resolveSkillPaths();
  const filterRaw = typeof flags["--filter"] === "string" ? flags["--filter"].toLowerCase() : "all";
  if (filterRaw !== "all" && filterRaw !== "enabled" && filterRaw !== "disabled") {
    console.error("Error: --filter must be one of: all, enabled, disabled");
    process.exit(1);
  }
  const state = await listBuiltInSkills(paths, { reconcile: true });
  const skills = state.skills.filter((skill) => {
    if (filterRaw === "enabled")
      return skill.enabled;
    if (filterRaw === "disabled")
      return !skill.enabled;
    return true;
  });
  if (flags["--json"]) {
    console.log(JSON.stringify({
      total: state.total,
      enabledCount: state.enabledCount,
      disabledCount: state.disabledCount,
      autoDisabled: state.autoDisabled,
      filter: filterRaw,
      skills
    }, null, 2));
    return;
  }
  console.log(`Skills: ${state.total} total (${state.enabledCount} enabled, ${state.disabledCount} disabled)`);
  if (state.autoDisabled.length > 0) {
    console.log(`Auto-moved back to disabled: ${state.autoDisabled.join(", ")}`);
  }
  for (const skill of skills) {
    const mark = skill.enabled ? "[ON ]" : "[OFF]";
    const tag = skill.source === "plugin" ? " (plugin)" : "";
    console.log(`  ${mark} ${skill.dirName}${tag}`);
  }
}
async function cmdSetEnabled(dirNames, enabled, flags) {
  if (dirNames.length === 0) {
    console.error(`Error: at least one skill dirName is required. Example: bun run cli ${enabled ? "enable" : "disable"} memory`);
    process.exit(1);
  }
  const paths = resolveSkillPaths();
  const results = [];
  for (const dirName of dirNames) {
    try {
      const res = await setSkillEnabled(paths, dirName, enabled);
      results.push({ dirName, ok: true, action: res.action });
    } catch (error) {
      results.push({
        dirName,
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }
  if (flags["--json"]) {
    console.log(JSON.stringify({ enabled, results }, null, 2));
  } else {
    for (const r of results) {
      if (r.ok) {
        console.log(`[OK] ${r.dirName}: ${r.action}`);
      } else {
        console.error(`[FAIL] ${r.dirName}: ${r.error}`);
      }
    }
  }
  if (results.some((r) => !r.ok)) {
    process.exit(1);
  }
}
async function cmdToggle(positionals, flags) {
  const dirName = positionals[0]?.trim() ?? "";
  const rawValue = positionals[1]?.trim().toLowerCase() ?? "";
  let enabled;
  if (rawValue === "on" || rawValue === "true" || rawValue === "enable" || rawValue === "1") {
    enabled = true;
  } else if (rawValue === "off" || rawValue === "false" || rawValue === "disable" || rawValue === "0") {
    enabled = false;
  }
  if (!dirName || enabled === undefined) {
    console.error("Error: usage: bun run cli toggle <dirName> <on|off|true|false>");
    process.exit(1);
  }
  await cmdSetEnabled([dirName], enabled, flags);
}
async function main() {
  const { positionals, flags } = parseFlags(process.argv.slice(2));
  const command = positionals[0];
  if (!command || command === "help" || flags["--help"] || flags["-h"]) {
    printHelp();
    return;
  }
  const rest = positionals.slice(1);
  switch (command) {
    case "list":
    case "status":
      await cmdList(flags);
      break;
    case "enable":
      await cmdSetEnabled(rest, true, flags);
      break;
    case "disable":
      await cmdSetEnabled(rest, false, flags);
      break;
    case "toggle":
      await cmdToggle(rest, flags);
      break;
    case "keys":
    case "list-keys":
      await cmdKeys(flags);
      break;
    case "locales":
    case "languages":
      await cmdLocales(flags);
      break;
    case "template":
      await cmdTemplate(rest, flags);
      break;
    case "validate":
      await cmdValidate(rest, flags);
      break;
    default:
      console.error(`Unknown command: ${command}
`);
      printHelp();
      process.exit(1);
  }
}
await main();
