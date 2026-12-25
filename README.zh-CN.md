<p align="center">
  <a href="./README.md"><img alt="English" src="https://img.shields.io/badge/English-en-475569?style=for-the-badge" /></a>
  <a href="./README.zh-TW.md"><img alt="繁體中文" src="https://img.shields.io/badge/%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-zh--TW-475569?style=for-the-badge" /></a>
  <a href="./README.zh-CN.md"><img alt="简体中文" src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-active-2563eb?style=for-the-badge" /></a>
  <a href="./README.ja.md"><img alt="日本語" src="https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-ja-475569?style=for-the-badge" /></a>
</p>

# agy-skills-setting

从 **Antigravity** 左侧边栏或 CLI 开关内置技能（built-in skills），降低默认 context 占用。

<p align="center">
  <img src="./assets/screenshot.png" alt="Built-in Skills Manager UI" width="900" />
</p>

## 核心特性

- **侧边栏三元模式控制**：无需先打开对话，直接切换任意技能为 **自动（Auto）**、**仅指令（Slash，`disable-model-invocation: true`）** 或 **停用（Disable，`disable-model-invocation: true` + `disable-slash-command: true`）**。
- **不搬移文件即可降 context**：原地修补 `SKILL.md` frontmatter，无备份文件夹、无目录移动与冲突处理问题。
- **官方更新自动重套设置**：`settings.json` 只记录你手动覆写过的技能偏好；官方更新覆写 `SKILL.md` 时会自动补回你的模式，未修改的技能保留官方默认值。
- **跨平台免额外依赖**：仅需 Node.js，Windows、macOS、Linux 均可运行。
- **支持多语言**：内置英文、繁体中文（`zh-TW`）、简体中文（`zh-CN`）、日文（`ja`），并支持自定义语言包。

## 安装方式

### 方式一：一键安装脚本（推荐）

Antigravity 桌面版默认不附带 `agy` CLI。脚本会直接从最新 GitHub Release 安装（免装 `agy` CLI、`git`、`bun`）：

**macOS / Linux：**

```sh
curl -fsSL https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.sh | sh
```

**Windows（PowerShell）：**

```powershell
irm https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.ps1 | iex
```

重跑脚本即可升级，并自动保留已有的 `settings.json` 与自定义的 `translations/*.json`。

### 方式二：Antigravity CLI

```bash
agy plugin install https://github.com/L1r1h28/agy-skills-setting
```

### 方式三：手动复制／链接

将本文件夹复制或创建符号链接至：

- **Windows**：`%USERPROFILE%\.gemini\config\plugins\agy-skills-setting`
- **macOS / Linux**：`~/.gemini/config/plugins/agy-skills-setting`

安装完成后重启或重载 Antigravity。

## 使用方式

### Left Sidebar UI（左侧边栏界面）

1. 从左侧边栏打开 **Built-in Skills**。
2. 支持搜索、按模式筛选（`全部` / `自动` / `仅指令` / `已停用`），通过 **自动 / 仅指令 / 停用** 三元分片按钮单独切换，或批量应用到当前显示项。
3. 点击技能卡片可展开完整描述，点击卡片外侧或按 `Esc` 收起。
4. 模式变更会在**新开对话**时生效。
5. 点击右上角 **齿轮菜单** 可切换 **语言**、调整 **字体大小**，或点击 **新增语言包** 打开系统文件管理器。

### Skill CLI（命令行控制）

直接使用内置 CLI（仅需 Node.js，免装 Bun）：

- **macOS / Linux**：`<plugin-root>` = `~/.gemini/config/plugins/agy-skills-setting`
- **Windows（PowerShell）**：`<plugin-root>` = `$env:USERPROFILE\.gemini\config\plugins\agy-skills-setting`

```bash
# 查看当前所有技能模式（别名：status）
node "<plugin-root>/dist/cli.mjs" list
node "<plugin-root>/dist/cli.mjs" list --filter slash --json

# 将一个或多个技能切换为自动、仅指令或停用
node "<plugin-root>/dist/cli.mjs" auto memory theme
node "<plugin-root>/dist/cli.mjs" slash memory theme
node "<plugin-root>/dist/cli.mjs" disable memory theme

# 或使用 set 子命令
node "<plugin-root>/dist/cli.mjs" set slash memory
```

变更同样在**新开对话**时生效。

<details>
<summary>翻译相关 CLI 命令</summary>

```bash
node "<plugin-root>/dist/cli.mjs" --help
node "<plugin-root>/dist/cli.mjs" keys --json
node "<plugin-root>/dist/cli.mjs" keys --locale ko --json
node "<plugin-root>/dist/cli.mjs" locales
node "<plugin-root>/dist/cli.mjs" template ko --label "한국어" --write
node "<plugin-root>/dist/cli.mjs" validate "<plugin-root>/translations/ko.json"
```

</details>

## 自定义翻译

将 `<locale>.json` 放入 `<plugin-root>/translations/`（或点击右上角 **齿轮菜单 → 新增语言包**）：

- 加载优先级：**用户翻译 → 内置翻译 → 英文原文**。
- **新语言**（`en`、`zh-TW`、`zh-CN`、`ja` 以外）必须提供非空的 `"label"` 显示名称。
- 技能翻译会比对原始 `sourceName` 与 `sourceDescription`；若上游更新变动，会自动退回内置翻译或英文原文。
- 列表最上方内置可独立开关的助手技能（`agy-skills-setting-translation`）。开启时你可以直接在对话中让 Antigravity 帮你开关技能或编写／更新翻译包；不需要时随时关闭即可。

## 开发

```bash
bun install        # 安装开发依赖
bun run typecheck  # TypeScript 类型检查
bun test           # 运行单元测试
bun run build      # 构建 dist/index.mjs 与 dist/cli.mjs
bun run cli --help # 直接从源码运行 CLI
```

<details>
<summary>项目结构</summary>

```text
├── assets/                   # README 截图
├── dist/                     # 打包后的 MCP server (index.mjs) 与 CLI (cli.mjs)
├── skills/                   # 内置可开关的助手技能
├── translations/             # 用户自定义 <locale>.json 语言包
├── src/
│   ├── cli.ts                # CLI 入口
│   ├── index.ts              # MCP server 入口
│   ├── shared/               # i18n、MCP stdio 路由、路径、打开文件夹、用户翻译
│   └── features/
│       ├── skills/           # 技能检测、frontmatter 修补、偏好同步、MCP tools
│       └── ui/               # 侧边栏 UI 模板、样式与 skill-card 组件
├── tests/
│   └── skills.test.ts
├── install.sh                # macOS / Linux 安装脚本
├── install.ps1               # Windows 安装脚本
├── mcp_config.json
├── plugin.json
└── package.json
```

</details>

## 许可证

[MIT](./LICENSE)
