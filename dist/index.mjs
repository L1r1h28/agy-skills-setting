// src/shared/i18n.ts
var SUPPORTED_LOCALES = ["en", "zh-TW", "zh-CN", "ja"];
var LOCALE_LABELS = {
  en: "English",
  "zh-TW": "繁體中文",
  "zh-CN": "简体中文",
  ja: "日本語"
};
function normalizeLocale(input) {
  if (!input)
    return "en";
  const tag = input.trim().toLowerCase().replace(/_/g, "-");
  if (tag === "zh-tw" || tag === "zh-hk" || tag === "zh-mo" || tag.startsWith("zh-hant")) {
    return "zh-TW";
  }
  if (tag === "zh" || tag === "zh-cn" || tag === "zh-sg" || tag.startsWith("zh-hans")) {
    return "zh-CN";
  }
  if (tag === "ja" || tag.startsWith("ja-")) {
    return "ja";
  }
  return "en";
}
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

// src/shared/open-folder.ts
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
function resolveFileManagerCommand(platform = process.platform) {
  if (platform === "win32")
    return "explorer.exe";
  if (platform === "darwin")
    return "open";
  return "xdg-open";
}
async function openFolderInFileManager(folderPath) {
  await mkdir(folderPath, { recursive: true });
  const command = resolveFileManagerCommand();
  await new Promise((resolve, reject) => {
    const child = spawn(command, [folderPath], {
      detached: true,
      stdio: "ignore"
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
  return folderPath;
}

// src/features/skills/skill.fs.ts
import { readdir, readFile as readFile2, stat, writeFile as writeFile2 } from "node:fs/promises";
import { join } from "node:path";

// src/shared/paths.ts
import { homedir } from "node:os";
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
function resolveSkillPaths() {
  const pluginRoot = process.env.AGY_SKILLS_PLUGIN_ROOT ? resolve(process.env.AGY_SKILLS_PLUGIN_ROOT) : DEFAULT_PLUGIN_ROOT;
  const builtinSkillsDir = process.env.AGY_SKILLS_BUILTIN_DIR ? resolve(process.env.AGY_SKILLS_BUILTIN_DIR) : resolve(homedir(), ".gemini", "antigravity", "builtin", "skills");
  const pluginSkillsDir = resolve(pluginRoot, "skills");
  const settingsFilePath = resolve(pluginRoot, "settings.json");
  const translationsDir = resolve(pluginRoot, "translations");
  return {
    builtinSkillsDir,
    pluginRoot,
    pluginSkillsDir,
    settingsFilePath,
    translationsDir
  };
}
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
var KEY_DISABLE_MODEL = "disable-model-invocation";
var KEY_DISABLE_SLASH = "disable-slash-command";
function unquote(value) {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}
function parseYamlBoolean(value) {
  const normalized = unquote(value).toLowerCase();
  if (normalized === "true")
    return true;
  if (normalized === "false")
    return false;
  return;
}
function findFrontmatterSpan(markdown) {
  const eol = markdown.includes(`\r
`) ? `\r
` : `
`;
  const openPrefix = `---${eol}`;
  if (!markdown.startsWith(openPrefix)) {
    return null;
  }
  const blockStart = openPrefix.length;
  const closePattern = new RegExp(`(?:^|${eol === `\r
` ? "\\r\\n" : "\\n"})---(?=${eol === `\r
` ? "\\r\\n" : "\\n"}|$)`);
  const rest = markdown.slice(blockStart);
  const match = closePattern.exec(rest);
  if (!match) {
    return null;
  }
  const blockEnd = blockStart + match.index;
  return { eol, blockStart, blockEnd };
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
    if (key === KEY_DISABLE_MODEL) {
      const bool = parseYamlBoolean(rawValue);
      if (bool !== undefined)
        result.disableModelInvocation = bool;
      continue;
    }
    if (key === KEY_DISABLE_SLASH) {
      const bool = parseYamlBoolean(rawValue);
      if (bool !== undefined)
        result.disableSlashCommand = bool;
      continue;
    }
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
function patchSkillFrontmatter(markdown, flags) {
  const span = findFrontmatterSpan(markdown);
  if (!span) {
    if (!flags.disableModelInvocation && !flags.disableSlashCommand) {
      return markdown;
    }
    const eol = markdown.includes(`\r
`) ? `\r
` : `
`;
    const headerLines = ["---"];
    if (flags.disableModelInvocation)
      headerLines.push(`${KEY_DISABLE_MODEL}: true`);
    if (flags.disableSlashCommand)
      headerLines.push(`${KEY_DISABLE_SLASH}: true`);
    headerLines.push("---");
    return `${headerLines.join(eol)}${eol}${markdown}`;
  }
  const { eol, blockStart, blockEnd } = span;
  const blockText = markdown.slice(blockStart, blockEnd);
  const rawLines = blockText ? blockText.split(eol) : [];
  const nextLines = [];
  let wroteModel = false;
  let wroteSlash = false;
  for (const line of rawLines) {
    if (!line.startsWith(" ") && !line.startsWith("\t") && !line.trim().startsWith("#")) {
      const match = /^([A-Za-z0-9_-]+):\s*/.exec(line);
      if (match) {
        const key = match[1];
        if (key === KEY_DISABLE_MODEL) {
          if (flags.disableModelInvocation && !wroteModel) {
            nextLines.push(`${KEY_DISABLE_MODEL}: true`);
            wroteModel = true;
          }
          continue;
        }
        if (key === KEY_DISABLE_SLASH) {
          if (flags.disableSlashCommand && !wroteSlash) {
            nextLines.push(`${KEY_DISABLE_SLASH}: true`);
            wroteSlash = true;
          }
          continue;
        }
      }
    }
    nextLines.push(line);
  }
  if (flags.disableModelInvocation && !wroteModel) {
    nextLines.push(`${KEY_DISABLE_MODEL}: true`);
  }
  if (flags.disableSlashCommand && !wroteSlash) {
    nextLines.push(`${KEY_DISABLE_SLASH}: true`);
  }
  const nextBlock = nextLines.join(eol);
  return `${markdown.slice(0, blockStart)}${nextBlock}${markdown.slice(blockEnd)}`;
}

// src/features/skills/locales/ja/messages.po
var messages_default = `msgid ""
msgstr ""
"Language: ja\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "Re-applied your saved mode to {count} updated skill(s): {names}"
msgstr "更新された {count} 件のスキルに保存済みのモードを再適用しました：{names}"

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

msgid "Re-applied your saved mode to {count} updated skill(s): {names}"
msgstr "检测到 {count} 个技能已更新，已按你的设置重新应用模式：{names}"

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

msgid "Re-applied your saved mode to {count} updated skill(s): {names}"
msgstr "偵測到 {count} 個技能已更新，已依你的設定重新套用模式：{names}"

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
import { mkdir as mkdir2, readFile, writeFile } from "node:fs/promises";
import { dirname as dirname2 } from "node:path";

// src/features/skills/skill.types.ts
function normalizeSkillMode(value) {
  if (value === "auto" || value === "slash" || value === "disable") {
    return value;
  }
  return;
}
function deriveSkillMode(flags) {
  if (flags.disableModelInvocation && flags.disableSlashCommand) {
    return "disable";
  }
  if (flags.disableModelInvocation) {
    return "slash";
  }
  return "auto";
}
function modeToFrontmatterFlags(mode) {
  switch (mode) {
    case "auto":
      return { disableModelInvocation: false, disableSlashCommand: false };
    case "slash":
      return { disableModelInvocation: true, disableSlashCommand: false };
    case "disable":
      return { disableModelInvocation: true, disableSlashCommand: true };
  }
}

// src/features/skills/skill.settings.ts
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
function normalizeSkillModes(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const entries = Object.entries(value).map(([key, rawMode]) => [key.trim(), normalizeSkillMode(rawMode)]).filter((entry) => entry[0].length > 0 && entry[1] !== undefined).sort((a, b) => a[0].localeCompare(b[0], "en"));
  return Object.fromEntries(entries);
}
async function loadSettings(settingsFilePath) {
  try {
    const raw = (await readFile(settingsFilePath, "utf8")).replace(/^\uFEFF/, "");
    const parsed = JSON.parse(raw);
    const skillModes = normalizeSkillModes(parsed.skillModes);
    const locale = normalizeLocaleSetting(parsed.locale);
    return {
      skillModes,
      fontSize: normalizeFontSize(parsed.fontSize),
      ...locale ? { locale } : {}
    };
  } catch {
    return {
      skillModes: {},
      fontSize: "md"
    };
  }
}
async function saveSettings(settingsFilePath, settings) {
  await mkdir2(dirname2(settingsFilePath), { recursive: true });
  const locale = normalizeLocaleSetting(settings.locale);
  const payload = {
    skillModes: normalizeSkillModes(settings.skillModes),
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
async function resolveSkillMdPath(paths, dirName) {
  const pluginSkillDir = resolveSafeChildDir(paths.pluginSkillsDir, dirName);
  const pluginSkillMd = join(pluginSkillDir, "SKILL.md");
  if (await existsFile(pluginSkillMd)) {
    return pluginSkillMd;
  }
  const builtinSkillDir = resolveSafeChildDir(paths.builtinSkillsDir, dirName);
  const builtinSkillMd = join(builtinSkillDir, "SKILL.md");
  if (await existsFile(builtinSkillMd)) {
    return builtinSkillMd;
  }
  return null;
}
async function readSkillRecord(skillDir, dirName, source) {
  const skillMdPath = join(skillDir, "SKILL.md");
  try {
    const raw = await readFile2(skillMdPath, "utf8");
    const parsed = parseSkillFrontmatter(raw);
    const name = parsed.name?.trim() || dirName;
    const description = parsed.description?.trim() || "";
    const disableModelInvocation = parsed.disableModelInvocation === true;
    const disableSlashCommand = parsed.disableSlashCommand === true;
    return {
      dirName,
      name,
      description,
      mode: deriveSkillMode({ disableModelInvocation, disableSlashCommand }),
      disableModelInvocation,
      disableSlashCommand,
      metaChars: name.length + description.length,
      source
    };
  } catch {
    return {
      dirName,
      name: dirName,
      description: "",
      mode: "auto",
      disableModelInvocation: false,
      disableSlashCommand: false,
      metaChars: dirName.length,
      source
    };
  }
}
async function reconcileWithSettings(paths) {
  const settings = await loadSettings(paths.settingsFilePath);
  const overrides = Object.entries(settings.skillModes);
  if (overrides.length === 0) {
    return [];
  }
  const reconciled = [];
  for (const [dirName, desiredMode] of overrides) {
    let skillMdPath;
    try {
      skillMdPath = await resolveSkillMdPath(paths, dirName);
    } catch {
      continue;
    }
    if (!skillMdPath) {
      continue;
    }
    const raw = await readFile2(skillMdPath, "utf8");
    const parsed = parseSkillFrontmatter(raw);
    const currentFlags = {
      disableModelInvocation: parsed.disableModelInvocation === true,
      disableSlashCommand: parsed.disableSlashCommand === true
    };
    const desiredFlags = modeToFrontmatterFlags(desiredMode);
    if (currentFlags.disableModelInvocation !== desiredFlags.disableModelInvocation || currentFlags.disableSlashCommand !== desiredFlags.disableSlashCommand) {
      const patched = patchSkillFrontmatter(raw, desiredFlags);
      if (patched !== raw) {
        await writeFile2(skillMdPath, patched, "utf8");
        reconciled.push(dirName);
      }
    }
  }
  return reconciled;
}
async function listBuiltInSkills(paths, options) {
  const reconciled = options?.reconcile === false ? [] : await reconcileWithSettings(paths);
  const [pluginDirs, builtinDirs, settings] = await Promise.all([
    listSubdirectories(paths.pluginSkillsDir),
    listSubdirectories(paths.builtinSkillsDir),
    loadSettings(paths.settingsFilePath)
  ]);
  const pluginSet = new Set(pluginDirs);
  const uniqueBuiltinDirs = builtinDirs.filter((name) => !pluginSet.has(name));
  const [pluginSkills, builtinSkills] = await Promise.all([
    Promise.all(pluginDirs.map((dirName) => readSkillRecord(join(paths.pluginSkillsDir, dirName), dirName, "plugin"))),
    Promise.all(uniqueBuiltinDirs.map((dirName) => readSkillRecord(join(paths.builtinSkillsDir, dirName), dirName, "builtin")))
  ]);
  pluginSkills.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  builtinSkills.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  const skills = [...pluginSkills, ...builtinSkills];
  let autoCount = 0;
  let slashCount = 0;
  let disabledCount = 0;
  for (const skill of skills) {
    if (skill.mode === "auto")
      autoCount++;
    else if (skill.mode === "slash")
      slashCount++;
    else
      disabledCount++;
  }
  return {
    builtinSkillsDir: paths.builtinSkillsDir,
    total: skills.length,
    autoCount,
    slashCount,
    disabledCount,
    reconciled,
    fontSize: settings.fontSize,
    ...settings.locale ? { locale: settings.locale } : {},
    skills
  };
}
async function setSkillMode(paths, dirName, mode, locale = "en") {
  const skillMdPath = await resolveSkillMdPath(paths, dirName);
  if (!skillMdPath) {
    throw new Error(tSkill(locale, 'Built-in skill "{dirName}" was not found.', { dirName }));
  }
  const [raw, settings] = await Promise.all([
    readFile2(skillMdPath, "utf8"),
    loadSettings(paths.settingsFilePath)
  ]);
  const desiredFlags = modeToFrontmatterFlags(mode);
  const patched = patchSkillFrontmatter(raw, desiredFlags);
  let action = "unchanged";
  if (patched !== raw) {
    await writeFile2(skillMdPath, patched, "utf8");
    action = "updated";
  }
  await saveSettings(paths.settingsFilePath, {
    ...settings,
    skillModes: {
      ...settings.skillModes,
      [dirName]: mode
    }
  });
  const state = await listBuiltInSkills(paths, { reconcile: false });
  return { dirName, mode, action, state };
}

// src/features/skills/skill.tools.ts
var APP_ONLY_META = {
  ui: {
    visibility: ["app"]
  }
};
function registerSkillTools(server, paths) {
  server.registerTool({
    name: "list_skills",
    title: "List built-in skills",
    description: "Reconciles user overrides and lists Antigravity built-in skills.",
    inputSchema: {
      type: "object",
      properties: {
        locale: { type: "string", description: "Optional UI locale (en, zh-TW, zh-CN, ja)." }
      },
      additionalProperties: false
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const locale = normalizeLocale(typeof args.locale === "string" ? args.locale : undefined);
      const state = await listBuiltInSkills(paths, { reconcile: true });
      const text = state.reconciled.length > 0 ? tSkill(locale, "Re-applied your saved mode to {count} updated skill(s): {names}", {
        count: state.reconciled.length,
        names: state.reconciled.join(", ")
      }) : `Total: ${state.total} (${state.autoCount} auto, ${state.slashCount} slash, ${state.disabledCount} disabled)`;
      return {
        content: [{ type: "text", text }],
        structuredContent: state
      };
    }
  });
  server.registerTool({
    name: "set_skill_mode",
    title: "Set skill mode",
    description: "Updates a single skill frontmatter mode (auto, slash, or disable) and saves the preference.",
    inputSchema: {
      type: "object",
      properties: {
        dirName: { type: "string", description: "Skill directory name." },
        mode: {
          type: "string",
          enum: ["auto", "slash", "disable"],
          description: "Desired invocation mode."
        },
        locale: { type: "string", description: "Optional UI locale (en, zh-TW, zh-CN, ja)." }
      },
      required: ["dirName", "mode"],
      additionalProperties: false
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const dirName = typeof args.dirName === "string" ? args.dirName : "";
      const mode = normalizeSkillMode(args.mode);
      const locale = normalizeLocale(typeof args.locale === "string" ? args.locale : undefined);
      if (!dirName || !mode) {
        return {
          isError: true,
          content: [{ type: "text", text: "Invalid arguments: dirName and mode (auto|slash|disable) are required." }]
        };
      }
      try {
        const result = await setSkillMode(paths, dirName, mode, locale);
        return {
          content: [{ type: "text", text: "OK" }],
          structuredContent: result
        };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }]
        };
      }
    }
  });
  server.registerTool({
    name: "bulk_set_skill_mode",
    title: "Bulk set skill mode",
    description: "Updates multiple skills to a given frontmatter mode (auto, slash, or disable) and saves preferences.",
    inputSchema: {
      type: "object",
      properties: {
        dirNames: {
          type: "array",
          items: { type: "string" },
          description: "Skill directory names to update."
        },
        mode: {
          type: "string",
          enum: ["auto", "slash", "disable"],
          description: "Desired invocation mode."
        },
        locale: { type: "string", description: "Optional UI locale (en, zh-TW, zh-CN, ja)." }
      },
      required: ["dirNames", "mode"],
      additionalProperties: false
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const rawNames = Array.isArray(args.dirNames) ? args.dirNames : [];
      const dirNames = rawNames.filter((item) => typeof item === "string" && item.trim().length > 0);
      const mode = normalizeSkillMode(args.mode);
      const locale = normalizeLocale(typeof args.locale === "string" ? args.locale : undefined);
      if (!mode) {
        return {
          isError: true,
          content: [{ type: "text", text: "Invalid arguments: mode (auto|slash|disable) is required." }]
        };
      }
      const errors = [];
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
            type: "text",
            text: errors.length > 0 ? tSkill(locale, "Failed to update {failed} skill(s): {errors}", {
              failed: errors.length,
              errors: errors.join("; ")
            }) : "OK"
          }
        ],
        structuredContent: {
          errors,
          state
        }
      };
    }
  });
  server.registerTool({
    name: "set_font_size",
    title: "Set UI font size",
    description: "Persists the preferred UI font size (sm, md, lg).",
    inputSchema: {
      type: "object",
      properties: {
        fontSize: {
          type: "string",
          enum: ["sm", "md", "lg"],
          description: "Desired font size."
        }
      },
      required: ["fontSize"],
      additionalProperties: false
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const fontSize = normalizeFontSize(args.fontSize);
      const settings = await loadSettings(paths.settingsFilePath);
      await saveSettings(paths.settingsFilePath, { ...settings, fontSize });
      return {
        content: [{ type: "text", text: "OK" }],
        structuredContent: { fontSize }
      };
    }
  });
  server.registerTool({
    name: "set_locale",
    title: "Set UI locale",
    description: "Persists the preferred UI locale.",
    inputSchema: {
      type: "object",
      properties: {
        locale: { type: "string", description: "Desired UI locale code." }
      },
      required: ["locale"],
      additionalProperties: false
    },
    _meta: APP_ONLY_META,
    handler: async (args) => {
      const locale = normalizeLocaleSetting(args.locale);
      if (!locale) {
        return {
          isError: true,
          content: [{ type: "text", text: "Invalid arguments: locale is required." }]
        };
      }
      const settings = await loadSettings(paths.settingsFilePath);
      await saveSettings(paths.settingsFilePath, { ...settings, locale });
      return {
        content: [{ type: "text", text: "OK" }],
        structuredContent: { locale }
      };
    }
  });
  server.registerTool({
    name: "open_translations_folder",
    title: "Open translations folder",
    description: "Opens the plugin translations/ folder in the OS file manager.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false
    },
    _meta: APP_ONLY_META,
    handler: async () => {
      try {
        const openedPath = await openFolderInFileManager(paths.translationsDir);
        return {
          content: [{ type: "text", text: openedPath }],
          structuredContent: { path: openedPath }
        };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }]
        };
      }
    }
  });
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
function mergeCatalogs(builtIn, user) {
  const merged = {};
  for (const [locale, catalog] of Object.entries(builtIn)) {
    merged[locale] = { ...catalog };
  }
  for (const [locale, catalog] of Object.entries(user)) {
    merged[locale] = { ...merged[locale] ?? {}, ...catalog };
  }
  return merged;
}

// src/features/ui/locales/ja/messages.po
var messages_default4 = `msgid ""
msgstr ""
"Language: ja\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "Built-in Skills"
msgstr "組み込みスキル"

msgid "Manage Antigravity built-in skills via SKILL.md frontmatter (Auto, Slash-only, or Disabled). Changes apply to new conversations."
msgstr "SKILL.md の frontmatter で Antigravity 組み込みスキルを管理します（自動／コマンドのみ／無効）。変更は新しい会話から反映されます。"

msgid "All"
msgstr "すべて"

msgid "Auto"
msgstr "自動"

msgid "Slash"
msgstr "コマンド"

msgid "Disabled"
msgstr "無効"

msgid "Search skill name or description..."
msgstr "スキル名または説明を検索..."

msgid "Filter skills by mode"
msgstr "モードで絞り込み"

msgid "Auto Visible"
msgstr "表示中を自動に"

msgid "Slash Visible"
msgstr "表示中をコマンドのみに"

msgid "Disable Visible"
msgstr "表示中を無効化"

msgid "Refresh"
msgstr "更新"

msgid "Loading..."
msgstr "読み込み中..."

msgid "Built-in directory:"
msgstr "組み込みディレクトリ："

msgid "No matching built-in skills found."
msgstr "条件に一致する組み込みスキルが見つかりません。"

msgid "Action failed"
msgstr "操作に失敗しました"

msgid "Re-applied your saved mode to {count} updated skill(s): {names}"
msgstr "更新された {count} 件のスキルに保存済みのモードを再適用しました：{names}"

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
var messages_default5 = `msgid ""
msgstr ""
"Language: zh-CN\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "Built-in Skills"
msgstr "内置技能"

msgid "Manage Antigravity built-in skills via SKILL.md frontmatter (Auto, Slash-only, or Disabled). Changes apply to new conversations."
msgstr "通过 SKILL.md frontmatter 管理 Antigravity 内置技能（自动、仅指令或停用），变更在新开对话后生效。"

msgid "All"
msgstr "全部"

msgid "Auto"
msgstr "自动"

msgid "Slash"
msgstr "仅指令"

msgid "Disabled"
msgstr "已停用"

msgid "Search skill name or description..."
msgstr "搜索技能名称或描述..."

msgid "Filter skills by mode"
msgstr "按模式筛选技能"

msgid "Auto Visible"
msgstr "显示项设为自动"

msgid "Slash Visible"
msgstr "显示项设为仅指令"

msgid "Disable Visible"
msgstr "停用显示项"

msgid "Refresh"
msgstr "刷新"

msgid "Loading..."
msgstr "加载中..."

msgid "Built-in directory:"
msgstr "内置目录："

msgid "No matching built-in skills found."
msgstr "找不到符合条件的内置技能。"

msgid "Action failed"
msgstr "操作失败"

msgid "Re-applied your saved mode to {count} updated skill(s): {names}"
msgstr "检测到 {count} 个技能已更新，已按你的设置重新应用模式：{names}"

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
var messages_default6 = `msgid ""
msgstr ""
"Language: zh-TW\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "Built-in Skills"
msgstr "內建技能"

msgid "Manage Antigravity built-in skills via SKILL.md frontmatter (Auto, Slash-only, or Disabled). Changes apply to new conversations."
msgstr "透過 SKILL.md frontmatter 管理 Antigravity 內建技能（自動、僅指令或停用），變更於新開對話後生效。"

msgid "All"
msgstr "全部"

msgid "Auto"
msgstr "自動"

msgid "Slash"
msgstr "僅指令"

msgid "Disabled"
msgstr "已停用"

msgid "Search skill name or description..."
msgstr "搜尋技能名稱或敘述..."

msgid "Filter skills by mode"
msgstr "依模式篩選技能"

msgid "Auto Visible"
msgstr "顯示項設為自動"

msgid "Slash Visible"
msgstr "顯示項設為僅指令"

msgid "Disable Visible"
msgstr "停用顯示項"

msgid "Refresh"
msgstr "重新整理"

msgid "Loading..."
msgstr "載入中..."

msgid "Built-in directory:"
msgstr "內建目錄："

msgid "No matching built-in skills found."
msgstr "找不到符合條件的內建技能。"

msgid "Action failed"
msgstr "操作失敗"

msgid "Re-applied your saved mode to {count} updated skill(s): {names}"
msgstr "偵測到 {count} 個技能已更新，已依你的設定重新套用模式：{names}"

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

// src/features/ui/skill-card/locales/ja/messages.po
var messages_default7 = `msgid ""
msgstr ""
"Language: ja\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "(No description)"
msgstr "（説明なし）"

msgid "Skill mode"
msgstr "スキルモード"

msgid "Auto"
msgstr "自動"

msgid "Slash"
msgstr "コマンド"

msgid "Disable"
msgstr "無効"

msgid "Auto: model can trigger automatically (normal skill)"
msgstr "自動：モデルによる自動呼び出しを有効化（通常スキル）"

msgid "Slash only: disable-model-invocation (saves context)"
msgstr "コマンドのみ：disable-model-invocation を設定（コンテキスト節約）"

msgid "Disable: turn off both auto-trigger and slash command"
msgstr "無効：自動呼び出しと /コマンドの両方をオフにする"
`;
// src/features/ui/skill-card/locales/skill-translations.json
var skill_translations_default = {
  "agy-skills-setting-translation": {
    sourceName: "agy-skills-setting-translation",
    sourceDescription: "Manage agy-skills-setting skill modes (list/auto/slash/disable/set) and add, update, or validate custom natural-language translation packs (UI strings, components, and detected built-in skills). Use when checking or switching skill modes via CLI, translating this plugin into a new language, or overriding existing translations under translations/.",
    translations: {
      "zh-TW": {
        name: "技能管理器助手",
        description: "透過 CLI 切換技能模式（auto / slash / disable），並新增、更新或驗證任意語言的自訂翻譯包。"
      },
      "zh-CN": {
        name: "技能管理器助手",
        description: "通过 CLI 切换技能模式（auto / slash / disable），并新增、更新或验证任意语言的自定义翻译包。"
      },
      ja: {
        name: "スキル管理アシスタント",
        description: "CLI でスキルモード（auto / slash / disable）を切り替え、任意の言語のカスタム翻訳パックを追加・更新・検証します。"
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
var messages_default8 = `msgid ""
msgstr ""
"Language: zh-CN\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "(No description)"
msgstr "（无描述）"

msgid "Skill mode"
msgstr "技能模式"

msgid "Auto"
msgstr "自动"

msgid "Slash"
msgstr "仅指令"

msgid "Disable"
msgstr "停用"

msgid "Auto: model can trigger automatically (normal skill)"
msgstr "自动：允许模型自动触发（常规完整技能）"

msgid "Slash only: disable-model-invocation (saves context)"
msgstr "仅指令：设置 disable-model-invocation（节省 context，仅手动 /指令触发）"

msgid "Disable: turn off both auto-trigger and slash command"
msgstr "停用：同时关闭自动触发与 /指令"
`;

// src/features/ui/skill-card/locales/zh-TW/messages.po
var messages_default9 = `msgid ""
msgstr ""
"Language: zh-TW\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=utf-8\\n"
"Content-Transfer-Encoding: 8bit\\n"

msgid "(No description)"
msgstr "（無敘述）"

msgid "Skill mode"
msgstr "技能模式"

msgid "Auto"
msgstr "自動"

msgid "Slash"
msgstr "僅指令"

msgid "Disable"
msgstr "停用"

msgid "Auto: model can trigger automatically (normal skill)"
msgstr "自動：允許模型自動觸發（一般完整技能）"

msgid "Slash only: disable-model-invocation (saves context)"
msgstr "僅指令：設定 disable-model-invocation（節省 context，僅手動 /指令觸發）"

msgid "Disable: turn off both auto-trigger and slash command"
msgstr "停用：同時關閉自動觸發與 /指令"
`;

// src/features/ui/skill-card/skill-card.i18n.ts
var SKILL_CARD_CATALOGS = {
  "zh-TW": parsePoCatalog(messages_default9),
  "zh-CN": parsePoCatalog(messages_default8),
  ja: parsePoCatalog(messages_default7)
};
var SKILL_TRANSLATIONS = skill_translations_default;

// src/features/ui/ui.i18n.ts
var UI_CATALOGS = {
  "zh-TW": { ...parsePoCatalog(messages_default6), ...SKILL_CARD_CATALOGS["zh-TW"] },
  "zh-CN": { ...parsePoCatalog(messages_default5), ...SKILL_CARD_CATALOGS["zh-CN"] },
  ja: { ...parsePoCatalog(messages_default4), ...SKILL_CARD_CATALOGS.ja }
};

// src/features/ui/skill-card/skill-card.tsx
var VOID_TAGS = new Set(["input"]);
var SKILL_CARD_CLIENT_SCRIPT = `
      function resolveLocalizedSkill(skill, locale) {
        if (!skill || locale === 'en') {
          return {
            name: skill ? skill.name : '',
            description: skill ? skill.description : '',
            translated: false,
          };
        }
        const userEntry =
          USER_SKILL_TRANSLATIONS[locale] && USER_SKILL_TRANSLATIONS[locale][skill.dirName];
        if (
          userEntry &&
          userEntry.sourceName === skill.name &&
          userEntry.sourceDescription === skill.description &&
          (userEntry.name || userEntry.description)
        ) {
          return {
            name: userEntry.name || skill.name,
            description: userEntry.description || skill.description,
            translated: true,
          };
        }
        const entry = SKILL_TRANSLATIONS[skill.dirName];
        if (
          !entry ||
          entry.sourceName !== skill.name ||
          entry.sourceDescription !== skill.description
        ) {
          return { name: skill.name, description: skill.description, translated: false };
        }
        const localized = entry.translations && entry.translations[locale];
        if (!localized) {
          return { name: skill.name, description: skill.description, translated: false };
        }
        return {
          name: localized.name || skill.name,
          description: localized.description || skill.description,
          translated: true,
        };
      }

      function renderSkillCard(skill, opts) {
        const display = resolveLocalizedSkill(skill, opts.locale);
        const showDir = skill.dirName !== display.name;
        const expanded = opts.expandedDirName === skill.dirName;
        const descText = display.description || opts.t('(No description)');
        const modes = [
          {
            value: 'auto',
            label: opts.t('Auto'),
            title: opts.t('Auto: model can trigger automatically (normal skill)'),
          },
          {
            value: 'slash',
            label: opts.t('Slash'),
            title: opts.t('Slash only: disable-model-invocation (saves context)'),
          },
          {
            value: 'disable',
            label: opts.t('Disable'),
            title: opts.t('Disable: turn off both auto-trigger and slash command'),
          },
        ];

        const buttonsHtml = modes
          .map((item) => {
            const active = skill.mode === item.value;
            return (
              '<button type="button" role="radio" class="mode-btn' +
              (active ? ' active' : '') +
              '" aria-checked="' +
              (active ? 'true' : 'false') +
              '" data-skill-dir="' +
              escapeHtml(skill.dirName) +
              '" data-mode="' +
              item.value +
              '" title="' +
              escapeHtml(item.title) +
              '"' +
              (opts.busy ? ' disabled' : '') +
              '>' +
              escapeHtml(item.label) +
              '</button>'
            );
          })
          .join('');

        return (
          '<article class="skill-card' +
          (skill.mode === 'disable' ? ' disabled' : '') +
          (expanded ? ' expanded' : '') +
          '" data-skill-card="' +
          escapeHtml(skill.dirName) +
          '" aria-expanded="' +
          (expanded ? 'true' : 'false') +
          '">' +
          '<div class="skill-body">' +
          '<div class="skill-title-row">' +
          '<span class="skill-name">' +
          escapeHtml(display.name) +
          '</span>' +
          (showDir ? '<span class="skill-dir">' + escapeHtml(skill.dirName) + '</span>' : '') +
          '</div>' +
          '<p class="skill-desc">' +
          escapeHtml(descText) +
          '</p>' +
          '</div>' +
          '<div class="skill-actions">' +
          '<div class="mode-segmented" role="radiogroup" aria-label="' +
          escapeHtml(opts.t('Skill mode')) +
          '">' +
          buttonsHtml +
          '</div>' +
          '</div>' +
          '</article>'
        );
      }

      function bindSkillCardInteractions(listEl, state, onChange) {
        listEl.addEventListener('click', (e) => {
          const target = e.target;
          if (!(target instanceof HTMLElement)) return;
          if (target.closest('.skill-actions')) return;
          const card = target.closest('[data-skill-card]');
          if (!card) return;
          const dirName = card.getAttribute('data-skill-card');
          if (!dirName) return;
          state.expandedDirName = state.expandedDirName === dirName ? null : dirName;
          onChange();
        });

        document.addEventListener('click', (e) => {
          if (!state.expandedDirName) return;
          const target = e.target;
          if (target instanceof HTMLElement && target.closest('[data-skill-card]')) return;
          state.expandedDirName = null;
          onChange();
        });

        document.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' && state.expandedDirName) {
            state.expandedDirName = null;
            onChange();
          }
        });
      }
`;

// src/features/ui/skill-card/skill-card.css
var skill_card_default = `/* Skill card component and 3-way segmented mode control (Antigravity host tokens) */
.skill-card {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid var(--bd-2);
  background: var(--bg-2);
  cursor: pointer;
  transition: border-color 0.15s ease, opacity 0.15s ease;
}

.skill-card:hover {
  border-color: var(--bd-1);
}

.skill-card.expanded {
  border-color: var(--ring);
}

.skill-card.disabled {
  opacity: 0.78;
}

.skill-body {
  flex: 1 1 auto;
  min-width: 0;
}

.skill-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.skill-name {
  font-size: 1em;
  font-weight: 600;
  color: var(--fg-1);
}

.skill-dir {
  font-size: 0.82em;
  color: var(--fg-3);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.skill-desc {
  margin: 0;
  font-size: 0.93em;
  color: var(--fg-2);
  word-break: break-word;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  overflow: hidden;
}

.skill-card.expanded .skill-desc {
  display: block;
  -webkit-line-clamp: unset;
  overflow: visible;
}

.skill-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  margin-top: 4px;
}

.mode-segmented {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  background: var(--seg-track-bg);
  border: 1px solid var(--seg-track-bd);
}

.mode-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 5px 13px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--fg-2);
  font-family: var(--font);
  font-size: 0.9em;
  font-weight: 500;
  line-height: 1.25;
  cursor: pointer;
  white-space: nowrap;
  outline: none;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}

.mode-btn:hover:not(.active):not(:disabled) {
  color: var(--fg-1);
}

.mode-btn:focus-visible {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--ring) 35%, transparent);
}

.mode-btn.active {
  background: var(--seg-active-bg);
  color: var(--fg-1);
  border-color: var(--seg-active-bd);
  box-shadow: var(--seg-active-shadow);
}

.mode-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

@media (max-width: 520px) {
  .skill-card {
    flex-wrap: wrap;
    gap: 10px;
  }

  .skill-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
`;

// src/features/ui/styles/components.css
var components_default = `/* Interactive components: gear menu, skill cards, toggle switch, and floating toast */
.gear-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--fg-2);
  cursor: pointer;
  outline: none;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}

.gear-btn:hover,
.gear-btn[aria-expanded="true"] {
  background: var(--bg-2);
  color: var(--fg-1);
}

.gear-btn:focus-visible {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--ring) 35%, transparent);
}

.gear-btn svg {
  width: 19px;
  height: 19px;
  display: block;
}

.settings-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 500;
  min-width: 180px;
  padding: 6px;
  border-radius: 10px;
  border: 1px solid var(--bd-1);
  background: var(--bg-2);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22);
  display: none;
}

.settings-menu.open {
  display: block;
}

.menu-section-label {
  padding: 6px 10px 4px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--fg-3);
  user-select: none;
}

.menu-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--fg-1);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.menu-item:hover {
  background: var(--bg-3);
}

.menu-item:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--ring) 45%, transparent);
}

.menu-check {
  color: var(--accent);
  font-size: 13px;
  line-height: 1;
  opacity: 0;
}

.menu-item[aria-checked="true"] .menu-check {
  opacity: 1;
}

.menu-divider {
  height: 1px;
  margin: 6px 4px;
  background: var(--bd-2);
}

.skill-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.empty-state {
  padding: 36px 20px;
  text-align: center;
  border: 1px dashed var(--bd-1);
  border-radius: 10px;
  color: var(--fg-2);
  font-size: 13px;
}

.toast-container {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: min(420px, calc(100vw - 40px));
  pointer-events: none;
}

.toast-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 14px;
  border-radius: 10px;
  font-size: 12.5px;
  line-height: 1.45;
  border: 1px solid var(--bd-warning);
  background: var(--bg-warning);
  color: var(--fg-warning);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
  pointer-events: auto;
}

.toast-item.error {
  border-color: var(--bd-danger);
  background: var(--bg-danger);
  color: var(--fg-danger);
}

.toast-close {
  border: none;
  background: transparent;
  color: inherit;
  font-size: 16px;
  line-height: 1;
  padding: 0 2px;
  cursor: pointer;
  opacity: 0.75;
}

.toast-close:hover {
  opacity: 1;
}
`;

// src/features/ui/styles/layout.css
var layout_default = `/* Page layout, header, toolbar, tabs, buttons, and footer */
.page {
  max-width: 960px;
  margin: 0 auto;
  padding: 24px 20px 64px;
}

.header {
  display: flex;
  flex-wrap: nowrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
}

.title-group {
  flex: 1 1 auto;
  min-width: 0;
}

.title-group h1 {
  margin: 0 0 4px;
  font-size: 1.43em;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.subtitle {
  margin: 0;
  color: var(--fg-2);
  font-size: 0.93em;
  min-height: 2.6em;
}

.header-side {
  position: relative;
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

@media (max-width: 520px) {
  .header {
    flex-wrap: wrap;
  }
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}

.search-wrap {
  flex: 1 1 240px;
  min-width: 200px;
}

.search-input {
  width: 100%;
  height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--bd-1);
  background: var(--bg-1);
  color: var(--fg-1);
  font-family: var(--font);
  font-size: 13px;
  outline: none;
}

.search-input:focus {
  border-color: var(--ring);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--ring) 25%, transparent);
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.tabs {
  display: inline-flex;
  padding: 3px;
  border-radius: 8px;
  background: var(--bg-2);
  border: 1px solid var(--bd-2);
}

.tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: none;
  background: transparent;
  color: var(--fg-2);
  font-family: var(--font);
  font-size: 12px;
  font-weight: 500;
  padding: 5px 10px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
}

.tab-count {
  display: inline-block;
  min-width: 2.2ch;
  text-align: center;
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  line-height: 1.2;
  padding: 1px 4px;
  border-radius: 999px;
  background: var(--bg-3);
  color: var(--fg-2);
}

.tab.active .tab-count {
  background: var(--bg-2);
  color: var(--fg-1);
}

.tab:hover {
  color: var(--fg-1);
}

.tab.active {
  background: var(--bg-1);
  color: var(--fg-1);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--bd-1);
  background: var(--bg-2);
  color: var(--fg-1);
  font-family: var(--font);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}

.btn:hover:not(:disabled) {
  background: var(--bg-3);
}

.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.footer {
  margin-top: 20px;
  padding-top: 14px;
  border-top: 1px solid var(--bd-2);
  color: var(--fg-3);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.footer code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: var(--fg-2);
  word-break: break-all;
}
`;

// src/features/ui/styles/tokens.css
var tokens_default = `/* Official Antigravity / MCP App host CSS variables with light/dark fallbacks */
:root {
  color-scheme: light dark;
  --bg-1: var(--color-background-primary, #ffffff);
  --bg-2: var(--color-background-secondary, #f5f6f8);
  --bg-3: var(--color-background-tertiary, #eceef2);
  --bg-info: var(--color-background-info, #e8f0fe);
  --bg-success: var(--color-background-success, #e6f4ea);
  --bg-warning: var(--color-background-warning, #fef7e0);
  --bg-danger: var(--color-background-danger, #fce8e6);

  --fg-1: var(--color-text-primary, #1f2328);
  --fg-2: var(--color-text-secondary, #57606a);
  --fg-3: var(--color-text-tertiary, #6e7781);
  --fg-inverse: var(--color-text-inverse, #ffffff);
  --fg-info: var(--color-text-info, #1a56db);
  --fg-success: var(--color-text-success, #137333);
  --fg-warning: var(--color-text-warning, #9a6700);
  --fg-danger: var(--color-text-danger, #c5221f);

  --bd-1: var(--color-border-primary, #d0d7de);
  --bd-2: var(--color-border-secondary, #e5e8ec);
  --bd-warning: var(--color-border-warning, #f0c36d);
  --bd-info: var(--color-border-info, #a8c7fa);
  --bd-danger: var(--color-border-danger, #f28b82);

  --ring: var(--color-ring-primary, #1a73e8);
  --accent: var(--color-text-info, #1a73e8);
  --seg-track-bg: var(--bg-3);
  --seg-track-bd: color-mix(in srgb, var(--fg-1) 12%, transparent);
  --seg-active-bg: var(--bg-1);
  --seg-active-bd: color-mix(in srgb, var(--fg-1) 10%, transparent);
  --seg-active-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
  --font: var(--font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
  --fs-base: 14px;
}

:root[data-font-size="sm"] {
  --fs-base: 12px;
}

:root[data-font-size="md"] {
  --fs-base: 14px;
}

:root[data-font-size="lg"] {
  --fs-base: 16px;
}

:root[data-theme="dark"] {
  --bg-1: var(--color-background-primary, #16181d);
  --bg-2: var(--color-background-secondary, #1e222a);
  --bg-3: var(--color-background-tertiary, #282d37);
  --bg-info: var(--color-background-info, #1b2d4f);
  --bg-success: var(--color-background-success, #173324);
  --bg-warning: var(--color-background-warning, #3a2d12);
  --bg-danger: var(--color-background-danger, #3b1c1c);

  --fg-1: var(--color-text-primary, #e6edf3);
  --fg-2: var(--color-text-secondary, #9da7b3);
  --fg-3: var(--color-text-tertiary, #7d8590);
  --fg-inverse: var(--color-text-inverse, #0d1117);
  --fg-info: var(--color-text-info, #7ab0ff);
  --fg-success: var(--color-text-success, #56d364);
  --fg-warning: var(--color-text-warning, #e3b341);
  --fg-danger: var(--color-text-danger, #ff7b72);

  --bd-1: var(--color-border-primary, #30363d);
  --bd-2: var(--color-border-secondary, #252a32);
  --bd-warning: var(--color-border-warning, #6e5218);
  --bd-info: var(--color-border-info, #2e4f87);
  --bd-danger: var(--color-border-danger, #8c2d2d);

  --ring: var(--color-ring-primary, #58a6ff);
  --accent: var(--color-text-info, #58a6ff);
  --seg-track-bg: color-mix(in srgb, var(--bg-1) 60%, var(--bg-2));
  --seg-track-bd: color-mix(in srgb, var(--fg-1) 14%, transparent);
  --seg-active-bg: color-mix(in srgb, var(--fg-1) 15%, var(--bg-2));
  --seg-active-bd: color-mix(in srgb, var(--fg-1) 10%, transparent);
  --seg-active-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
}

* {
  box-sizing: border-box;
}

html {
  scrollbar-gutter: stable;
}

html, body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  background: var(--bg-1);
  color: var(--fg-1);
  font-family: var(--font);
  font-size: var(--fs-base);
  line-height: 1.5;
}
`;

// src/features/ui/ui.styles.ts
var UI_STYLES = `${tokens_default}
${layout_default}
${components_default}
${skill_card_default}`;

// src/features/ui/ui.template.ts
var DEFAULT_LANGUAGES = SUPPORTED_LOCALES.map((locale) => ({
  locale,
  label: LOCALE_LABELS[locale],
  builtIn: true
}));
function buildAppHtml(localeData) {
  const languages = localeData?.languages ?? DEFAULT_LANGUAGES;
  const catalogs = localeData?.uiCatalogs ?? UI_CATALOGS;
  const userSkills = localeData?.userSkillTranslations ?? {};
  const languagesJson = JSON.stringify(languages).replace(/</g, "\\u003c");
  const catalogsJson = JSON.stringify(catalogs).replace(/</g, "\\u003c");
  const skillTranslationsJson = JSON.stringify(SKILL_TRANSLATIONS).replace(/</g, "\\u003c");
  const userSkillTranslationsJson = JSON.stringify(userSkills).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Built-in Skills Manager</title>
  <style>${UI_STYLES}</style>
</head>
<body>
  <div class="page">
    <header class="header">
      <div class="title-group">
        <h1 id="heading-title">Built-in Skills</h1>
        <p class="subtitle" id="heading-subtitle">Manage Antigravity built-in skills via SKILL.md frontmatter (Auto, Slash-only, or Disabled). Changes apply to new conversations.</p>
      </div>
      <div class="header-side" id="settings-wrap">
        <button
          id="settings-btn"
          class="gear-btn"
          type="button"
          aria-label="Settings"
          aria-haspopup="menu"
          aria-expanded="false"
          aria-controls="settings-menu"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.14 7.14 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.49-.42h-3.84a.5.5 0 0 0-.49.42l-.36 2.54c-.59.23-1.13.55-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.39.31.61.22l2.39-.96c.5.39 1.04.71 1.63.94l.36 2.54c.05.24.25.42.49.42h3.84c.24 0 .44-.18.49-.42l.36-2.54c.59-.23 1.13-.55 1.63-.94l2.39.96c.22.09.48 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2Z" />
          </svg>
        </button>
        <div id="settings-menu" class="settings-menu" role="menu" aria-label="Settings">
          <div class="menu-section-label" id="menu-lang-label">Language</div>
          <div id="menu-lang-list"></div>
          <button class="menu-item" type="button" role="menuitem" id="btn-add-language-pack">
            <span id="label-add-language-pack">Add Language Pack</span>
          </button>
          <div class="menu-divider" role="separator"></div>
          <div class="menu-section-label" id="menu-fontsize-label">Font Size</div>
          <button class="menu-item" type="button" role="menuitemradio" data-font-size="sm" aria-checked="false">
            <span id="font-label-sm">Small</span><span class="menu-check" aria-hidden="true">✓</span>
          </button>
          <button class="menu-item" type="button" role="menuitemradio" data-font-size="md" aria-checked="true">
            <span id="font-label-md">Medium</span><span class="menu-check" aria-hidden="true">✓</span>
          </button>
          <button class="menu-item" type="button" role="menuitemradio" data-font-size="lg" aria-checked="false">
            <span id="font-label-lg">Large</span><span class="menu-check" aria-hidden="true">✓</span>
          </button>
        </div>
      </div>
    </header>

    <div class="toolbar">
      <div class="search-wrap">
        <input
          id="search"
          class="search-input"
          type="search"
          placeholder="Search skill name or description..."
          autocomplete="off"
        />
      </div>
      <div class="controls">
        <div class="tabs" id="filter-tabs" role="tablist" aria-label="Filter skills by mode">
          <button class="tab active" data-filter="all" type="button"><span id="tab-label-all">All</span><span class="tab-count" id="count-all">-</span></button>
          <button class="tab" data-filter="auto" type="button"><span id="tab-label-auto">Auto</span><span class="tab-count" id="count-auto">-</span></button>
          <button class="tab" data-filter="slash" type="button"><span id="tab-label-slash">Slash</span><span class="tab-count" id="count-slash">-</span></button>
          <button class="tab" data-filter="disable" type="button"><span id="tab-label-disable">Disabled</span><span class="tab-count" id="count-disabled">-</span></button>
        </div>
        <button class="btn" id="btn-auto-visible" type="button">Auto Visible</button>
        <button class="btn" id="btn-slash-visible" type="button">Slash Visible</button>
        <button class="btn" id="btn-disable-visible" type="button">Disable Visible</button>
        <button class="btn" id="btn-refresh" type="button">Refresh</button>
      </div>
    </div>

    <main class="skill-list" id="skill-list">
      <div class="empty-state">Loading...</div>
    </main>

    <footer class="footer">
      <div><span id="label-path-builtin">Built-in directory:</span> <code id="path-builtin">-</code></div>
    </footer>
  </div>

  <div class="toast-container" id="toast-container" aria-live="polite"></div>

  <script>
    (function () {
      const LANGUAGES = ${languagesJson};
      const CATALOGS = ${catalogsJson};
      const SKILL_TRANSLATIONS = ${skillTranslationsJson};
      const USER_SKILL_TRANSLATIONS = ${userSkillTranslationsJson};

      function normalizeLocale(input) {
        if (!input || typeof input !== 'string') return 'en';
        const tag = input.trim().toLowerCase().replace(/_/g, '-');
        const exactCustom = LANGUAGES.find((item) => item.locale.toLowerCase() === tag);
        if (exactCustom) return exactCustom.locale;
        if (tag === 'zh-tw' || tag === 'zh-hk' || tag === 'zh-mo' || tag.startsWith('zh-hant')) {
          return 'zh-TW';
        }
        if (tag === 'zh' || tag === 'zh-cn' || tag === 'zh-sg' || tag.startsWith('zh-hans')) {
          return 'zh-CN';
        }
        if (tag === 'ja' || tag.startsWith('ja-')) {
          return 'ja';
        }
        const prefixCustom = LANGUAGES.find(
          (item) => !item.builtIn && tag.startsWith(item.locale.toLowerCase() + '-'),
        );
        if (prefixCustom) return prefixCustom.locale;
        return 'en';
      }

      function renderLanguageMenu() {
        const list = document.getElementById('menu-lang-list');
        if (!list) return;
        list.innerHTML = LANGUAGES.map((item) => {
          const checked = item.locale === state.locale ? 'true' : 'false';
          return (
            '<button class="menu-item" type="button" role="menuitemradio" data-locale="' +
            escapeHtml(item.locale) +
            '" aria-checked="' +
            checked +
            '">' +
            '<span>' +
            escapeHtml(item.label) +
            '</span><span class="menu-check" aria-hidden="true">✓</span>' +
            '</button>'
          );
        }).join('');
      }

      const state = {
        data: null,
        filter: 'all',
        query: '',
        busy: false,
        locale: normalizeLocale(navigator.language),
        hasSavedLocale: false,
        fontSize: 'md',
        expandedDirName: null,
      };

      function normalizeFontSize(value) {
        return value === 'sm' || value === 'md' || value === 'lg' ? value : 'md';
      }

      function applyFontSize(size) {
        state.fontSize = normalizeFontSize(size);
        document.documentElement.setAttribute('data-font-size', state.fontSize);
        document.querySelectorAll('[data-font-size]').forEach((item) => {
          item.setAttribute('aria-checked', item.getAttribute('data-font-size') === state.fontSize ? 'true' : 'false');
        });
      }

      function t(source, params) {
        const catalog = state.locale === 'en' ? null : CATALOGS[state.locale];
        let text = (catalog && catalog[source]) || source;
        if (params) {
          text = text.replace(/\\{([A-Za-z0-9_]+)\\}/g, function (match, key) {
            return params[key] === undefined ? match : String(params[key]);
          });
        }
        return text;
      }

      function applyStaticLocale() {
        document.documentElement.lang = state.locale;
        document.getElementById('settings-btn').setAttribute('aria-label', t('Settings'));
        document.getElementById('settings-menu').setAttribute('aria-label', t('Settings'));
        document.getElementById('menu-lang-label').textContent = t('Language');
        document.getElementById('label-add-language-pack').textContent = t('Add Language Pack');
        document.getElementById('menu-fontsize-label').textContent = t('Font Size');
        document.getElementById('font-label-sm').textContent = t('Small');
        document.getElementById('font-label-md').textContent = t('Medium');
        document.getElementById('font-label-lg').textContent = t('Large');
        renderLanguageMenu();
        document.getElementById('heading-title').textContent = t('Built-in Skills');
        document.getElementById('heading-subtitle').textContent = t(
          'Manage Antigravity built-in skills via SKILL.md frontmatter (Auto, Slash-only, or Disabled). Changes apply to new conversations.'
        );
        document.getElementById('search').placeholder = t('Search skill name or description...');
        document.getElementById('filter-tabs').setAttribute('aria-label', t('Filter skills by mode'));
        document.getElementById('tab-label-all').textContent = t('All');
        document.getElementById('tab-label-auto').textContent = t('Auto');
        document.getElementById('tab-label-slash').textContent = t('Slash');
        document.getElementById('tab-label-disable').textContent = t('Disabled');
        document.getElementById('btn-auto-visible').textContent = t('Auto Visible');
        document.getElementById('btn-slash-visible').textContent = t('Slash Visible');
        document.getElementById('btn-disable-visible').textContent = t('Disable Visible');
        document.getElementById('btn-refresh').textContent = t('Refresh');
        document.getElementById('label-path-builtin').textContent = t('Built-in directory:');
      }

      let nextId = 1;
      const pending = new Map();

      function showToast(message, isError) {
        const container = document.getElementById('toast-container');
        const item = document.createElement('div');
        item.className = 'toast-item' + (isError ? ' error' : '');

        const textSpan = document.createElement('span');
        textSpan.textContent = message;

        const closeBtn = document.createElement('button');
        closeBtn.className = 'toast-close';
        closeBtn.type = 'button';
        closeBtn.setAttribute('aria-label', 'Dismiss');
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', function () {
          item.remove();
        });

        item.appendChild(textSpan);
        item.appendChild(closeBtn);
        container.appendChild(item);

        const timeoutMs = isError ? 8000 : 6000;
        window.setTimeout(function () {
          item.remove();
        }, timeoutMs);
      }

      function applyHostContext(ctx) {
        if (!ctx || typeof ctx !== 'object') return;
        if (ctx.theme === 'dark' || ctx.theme === 'light') {
          document.documentElement.setAttribute('data-theme', ctx.theme);
        }
        if (typeof ctx.locale === 'string' && ctx.locale && !state.hasSavedLocale) {
          state.locale = normalizeLocale(ctx.locale);
          applyStaticLocale();
        }
        const vars = ctx.styles && ctx.styles.variables;
        if (vars && typeof vars === 'object') {
          const rootStyle = document.documentElement.style;
          for (const [key, value] of Object.entries(vars)) {
            if (typeof key === 'string' && key.startsWith('--') && typeof value === 'string') {
              rootStyle.setProperty(key, value);
            }
          }
        }
      }

      function sendNotification(method, params) {
        window.parent.postMessage({ jsonrpc: '2.0', method, params: params || {} }, '*');
      }

      function sendRequest(method, params) {
        const id = nextId++;
        return new Promise((resolve, reject) => {
          pending.set(id, { resolve, reject });
          window.parent.postMessage({ jsonrpc: '2.0', id, method, params: params || {} }, '*');
        });
      }

      async function callServerTool(name, args) {
        const res = await sendRequest('tools/call', { name, arguments: args || {} });
        if (res && res.isError) {
          const text = (res.content && res.content[0] && res.content[0].text) || t('Action failed');
          throw new Error(text);
        }
        return res;
      }

      function getFilteredSkills() {
        if (!state.data || !Array.isArray(state.data.skills)) return [];
        const q = state.query.trim().toLowerCase();
        return state.data.skills.filter((skill) => {
          if (state.filter !== 'all' && skill.mode !== state.filter) return false;
          if (!q) return true;
          const display = resolveLocalizedSkill(skill, state.locale);
          return (
            (skill.name || '').toLowerCase().includes(q) ||
            (skill.dirName || '').toLowerCase().includes(q) ||
            (skill.description || '').toLowerCase().includes(q) ||
            (display.name || '').toLowerCase().includes(q) ||
            (display.description || '').toLowerCase().includes(q)
          );
        });
      }

      function escapeHtml(value) {
        return String(value || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

${SKILL_CARD_CLIENT_SCRIPT}
      function render() {
        const data = state.data;
        if (!data) {
          document.getElementById('skill-list').innerHTML =
            '<div class="empty-state">' + escapeHtml(t('Loading...')) + '</div>';
          return;
        }

        document.getElementById('count-all').textContent = String(data.total);
        document.getElementById('count-auto').textContent = String(data.autoCount);
        document.getElementById('count-slash').textContent = String(data.slashCount);
        document.getElementById('count-disabled').textContent = String(data.disabledCount);
        document.getElementById('path-builtin').textContent = data.builtinSkillsDir || '-';

        const listEl = document.getElementById('skill-list');
        const items = getFilteredSkills();

        if (items.length === 0) {
          listEl.innerHTML =
            '<div class="empty-state">' + escapeHtml(t('No matching built-in skills found.')) + '</div>';
          return;
        }

        listEl.innerHTML = items
          .map((skill) =>
            renderSkillCard(skill, {
              locale: state.locale,
              busy: state.busy,
              expandedDirName: state.expandedDirName,
              t,
            }),
          )
          .join('');
      }

      function applyState(nextState) {
        if (!nextState) return;
        state.data = nextState;
        if (nextState.fontSize) {
          applyFontSize(nextState.fontSize);
        }
        if (typeof nextState.locale === 'string' && nextState.locale) {
          state.hasSavedLocale = true;
          state.locale = normalizeLocale(nextState.locale);
          applyStaticLocale();
        }
        render();
      }

      async function runAction(fn) {
        if (state.busy) return;
        state.busy = true;
        render();
        try {
          await fn();
        } catch (error) {
          showToast(error instanceof Error ? error.message : String(error), true);
        } finally {
          state.busy = false;
          render();
        }
      }

      async function refresh() {
        await runAction(async () => {
          const res = await callServerTool('list_skills', { locale: state.locale });
          const sc = res && res.structuredContent;
          if (sc) {
            applyState(sc);
            // Notify only when this open automatically re-applied user overrides after upstream updates.
            if (Array.isArray(sc.reconciled) && sc.reconciled.length > 0) {
              const msg =
                (res.content && res.content[0] && res.content[0].text) ||
                t('Re-applied your saved mode to {count} updated skill(s): {names}', {
                  count: sc.reconciled.length,
                  names: sc.reconciled.join(', '),
                });
              showToast(msg, false);
            }
          }
        });
      }

      window.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;

        if (msg.id !== undefined && pending.has(msg.id)) {
          const { resolve, reject } = pending.get(msg.id);
          pending.delete(msg.id);
          if (msg.error) {
            reject(new Error(msg.error.message || 'JSON-RPC error'));
          } else {
            resolve(msg.result);
          }
          return;
        }

        if (msg.method === 'ui/notifications/host-context-changed') {
          applyHostContext(msg.params);
          render();
        } else if (msg.method === 'ui/notifications/tool-result') {
          const sc = msg.params && msg.params.structuredContent;
          if (sc && Array.isArray(sc.skills)) {
            applyState(sc);
          }
        }
      });

      const settingsBtn = document.getElementById('settings-btn');
      const settingsMenu = document.getElementById('settings-menu');
      const settingsWrap = document.getElementById('settings-wrap');

      function setSettingsOpen(open) {
        settingsMenu.classList.toggle('open', open);
        settingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }

      settingsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setSettingsOpen(!settingsMenu.classList.contains('open'));
      });

      settingsMenu.addEventListener('click', (e) => {
        const target = e.target;
        if (!(target instanceof HTMLElement)) return;
        const localeItem = target.closest('[data-locale]');
        if (localeItem) {
          const nextLocale = normalizeLocale(localeItem.getAttribute('data-locale'));
          state.hasSavedLocale = true;
          state.locale = nextLocale;
          applyStaticLocale();
          render();
          setSettingsOpen(false);
          void callServerTool('set_locale', { locale: nextLocale }).catch((error) => {
            showToast(error instanceof Error ? error.message : String(error), true);
          });
          return;
        }
        const fontItem = target.closest('[data-font-size]');
        if (fontItem) {
          const nextSize = normalizeFontSize(fontItem.getAttribute('data-font-size'));
          applyFontSize(nextSize);
          setSettingsOpen(false);
          void callServerTool('set_font_size', { fontSize: nextSize }).catch((error) => {
            showToast(error instanceof Error ? error.message : String(error), true);
          });
          return;
        }
        if (target.closest('#btn-add-language-pack')) {
          setSettingsOpen(false);
          void callServerTool('open_translations_folder', {}).catch((error) => {
            showToast(error instanceof Error ? error.message : String(error), true);
          });
        }
      });

      document.addEventListener('click', (e) => {
        if (!settingsWrap.contains(e.target)) {
          setSettingsOpen(false);
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          setSettingsOpen(false);
        }
      });

      document.getElementById('search').addEventListener('input', (e) => {
        state.query = e.target.value || '';
        render();
      });

      document.querySelectorAll('.tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
          tab.classList.add('active');
          state.filter = tab.getAttribute('data-filter') || 'all';
          render();
        });
      });

      const skillListEl = document.getElementById('skill-list');
      bindSkillCardInteractions(skillListEl, state, render);

      skillListEl.addEventListener('click', (e) => {
        const target = e.target;
        if (!(target instanceof HTMLElement)) return;
        const btn = target.closest('.mode-btn[data-skill-dir][data-mode]');
        if (!(btn instanceof HTMLButtonElement)) return;
        const dirName = btn.getAttribute('data-skill-dir');
        const mode = btn.getAttribute('data-mode');
        if (!dirName || !mode) return;
        const current = state.data && state.data.skills.find((s) => s.dirName === dirName);
        if (current && current.mode === mode) return;
        void runAction(async () => {
          const res = await callServerTool('set_skill_mode', {
            dirName,
            mode,
            locale: state.locale,
          });
          const sc = res && res.structuredContent;
          if (sc && sc.state) applyState(sc.state);
        });
      });

      function bulkSetVisibleMode(mode) {
        const targets = getFilteredSkills()
          .filter((s) => s.mode !== mode)
          .map((s) => s.dirName);
        if (targets.length === 0) return;
        void runAction(async () => {
          const res = await callServerTool('bulk_set_skill_mode', {
            dirNames: targets,
            mode,
            locale: state.locale,
          });
          const sc = res && res.structuredContent;
          if (sc && sc.state) applyState(sc.state);
        });
      }

      document.getElementById('btn-auto-visible').addEventListener('click', () => {
        bulkSetVisibleMode('auto');
      });

      document.getElementById('btn-slash-visible').addEventListener('click', () => {
        bulkSetVisibleMode('slash');
      });

      document.getElementById('btn-disable-visible').addEventListener('click', () => {
        bulkSetVisibleMode('disable');
      });

      document.getElementById('btn-refresh').addEventListener('click', () => {
        void refresh();
      });

      async function boot() {
        applyStaticLocale();
        applyFontSize(state.fontSize);
        try {
          const initResult = await sendRequest('ui/initialize', {
            appInfo: { name: 'agy-skills-setting', version: '0.2.0' },
            appCapabilities: {},
            protocolVersion: '2026-01-26',
          });
          if (initResult && initResult.hostContext) {
            applyHostContext(initResult.hostContext);
          }
          sendNotification('ui/notifications/initialized', {});
        } catch (error) {
          console.warn('MCP App init failed:', error);
        }
        await refresh();
      }

      void boot();
    })();
  </script>
</body>
</html>`;
}

// src/features/ui/ui.resource.ts
var APP_URI = "ui://agy-skills-setting/app.html";
function registerUiFeature(server, paths) {
  server.registerResource({
    uri: APP_URI,
    name: "Built-in Skills Manager UI",
    description: "Full-page left sidebar UI for toggling Antigravity built-in skills.",
    mimeType: "text/html;profile=mcp-app",
    _meta: {
      ui: {
        prefersBorder: false
      }
    },
    read: async () => {
      const user = await loadUserTranslations(paths.translationsDir);
      return buildAppHtml({
        languages: user.languages,
        uiCatalogs: mergeCatalogs(UI_CATALOGS, user.uiCatalogs),
        userSkillTranslations: user.skillTranslations
      });
    }
  });
  server.registerTool({
    name: "open_skills_manager",
    title: "Built-in Skills",
    description: "Opens the Built-in Skills Manager UI in the left sidebar.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false
    },
    _meta: {
      ui: {
        resourceUri: APP_URI
      },
      "com.google.antigravity/ui": {
        entrypoints: [{ type: "global", title: "Built-in Skills" }]
      }
    },
    handler: async () => {
      const state = await listBuiltInSkills(paths);
      return {
        content: [
          {
            type: "text",
            text: `Built-in skills: ${state.autoCount} auto, ${state.slashCount} slash, ${state.disabledCount} disabled.`
          }
        ],
        structuredContent: state
      };
    }
  });
}

// src/shared/mcp-protocol.ts
var DEFAULT_PROTOCOL_VERSION = "2025-03-26";

class McpStdioServer {
  tools = new Map;
  resources = new Map;
  info;
  constructor(info) {
    this.info = info;
  }
  registerTool(tool) {
    this.tools.set(tool.name, tool);
  }
  registerResource(resource) {
    this.resources.set(resource.uri, resource);
  }
  async handleMessage(msg) {
    const id = msg.id ?? null;
    const isNotification = msg.id === undefined;
    try {
      switch (msg.method) {
        case "initialize": {
          const clientVersion = typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : DEFAULT_PROTOCOL_VERSION;
          return {
            jsonrpc: "2.0",
            id,
            result: {
              protocolVersion: clientVersion,
              capabilities: {
                tools: {},
                resources: {}
              },
              serverInfo: {
                name: this.info.name,
                version: this.info.version
              }
            }
          };
        }
        case "notifications/initialized":
        case "notifications/cancelled":
          return null;
        case "ping":
          return { jsonrpc: "2.0", id, result: {} };
        case "tools/list":
          return {
            jsonrpc: "2.0",
            id,
            result: {
              tools: Array.from(this.tools.values()).map((tool) => ({
                name: tool.name,
                ...tool.title ? { title: tool.title } : {},
                description: tool.description,
                inputSchema: tool.inputSchema,
                ...tool._meta ? { _meta: tool._meta } : {}
              }))
            }
          };
        case "tools/call": {
          const toolName = msg.params?.name;
          if (typeof toolName !== "string") {
            return {
              jsonrpc: "2.0",
              id,
              error: { code: -32602, message: "Missing or invalid tool name." }
            };
          }
          const tool = this.tools.get(toolName);
          if (!tool) {
            return {
              jsonrpc: "2.0",
              id,
              error: { code: -32601, message: `Unknown tool: ${toolName}` }
            };
          }
          const rawArgs = msg.params?.arguments;
          const args = rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs) ? rawArgs : {};
          const result = await tool.handler(args);
          return { jsonrpc: "2.0", id, result };
        }
        case "resources/list":
          return {
            jsonrpc: "2.0",
            id,
            result: {
              resources: Array.from(this.resources.values()).map((res) => ({
                uri: res.uri,
                name: res.name,
                ...res.description ? { description: res.description } : {},
                mimeType: res.mimeType,
                ...res._meta ? { _meta: res._meta } : {}
              }))
            }
          };
        case "resources/read": {
          const uri = msg.params?.uri;
          if (typeof uri !== "string") {
            return {
              jsonrpc: "2.0",
              id,
              error: { code: -32602, message: "Missing or invalid resource uri." }
            };
          }
          const resource = this.resources.get(uri);
          if (!resource) {
            return {
              jsonrpc: "2.0",
              id,
              error: { code: -32002, message: `Resource not found: ${uri}` }
            };
          }
          const text = await resource.read();
          return {
            jsonrpc: "2.0",
            id,
            result: {
              contents: [
                {
                  uri: resource.uri,
                  mimeType: resource.mimeType,
                  text,
                  ...resource._meta ? { _meta: resource._meta } : {}
                }
              ]
            }
          };
        }
        default:
          if (isNotification)
            return null;
          return {
            jsonrpc: "2.0",
            id,
            error: { code: -32601, message: `Method not found: ${msg.method}` }
          };
      }
    } catch (error) {
      if (isNotification)
        return null;
      const message = error instanceof Error ? error.message : String(error);
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32603, message }
      };
    }
  }
  start() {
    let buffer = "";
    const writeResponse = (response) => {
      process.stdout.write(`${JSON.stringify(response)}
`);
    };
    const processLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed)
        return;
      let parsed;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        writeResponse({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Invalid JSON" }
        });
        return;
      }
      this.handleMessage(parsed).then((res) => {
        if (res)
          writeResponse(res);
      });
    };
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      buffer += chunk;
      let newlineIndex = buffer.indexOf(`
`);
      while (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        processLine(line);
        newlineIndex = buffer.indexOf(`
`);
      }
    });
    process.stdin.on("end", () => {
      if (buffer.trim()) {
        processLine(buffer);
      }
    });
  }
}

// src/index.ts
var paths = resolveSkillPaths();
var server = new McpStdioServer({
  name: "agy-skills-setting",
  version: "0.2.0"
});
registerSkillTools(server, paths);
registerUiFeature(server, paths);
server.start();
