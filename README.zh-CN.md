<p align="center">
  <a href="./README.md"><img alt="English" src="https://img.shields.io/badge/English-en-475569?style=for-the-badge" /></a>
  <a href="./README.zh-TW.md"><img alt="繁體中文" src="https://img.shields.io/badge/%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-zh--TW-475569?style=for-the-badge" /></a>
  <a href="./README.zh-CN.md"><img alt="简体中文" src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-active-2563eb?style=for-the-badge" /></a>
  <a href="./README.ja.md"><img alt="日本語" src="https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-ja-475569?style=for-the-badge" /></a>
</p>

# agy-skills-setting

专为 **Antigravity** 设计的轻量左侧边栏全页面（`global`）MCP App 插件，方便你随时开启或关闭官方内置技能（`~/.gemini/antigravity/builtin/skills/`），有效降低默认上下文占用。

## 特性

- **仅保留左侧边栏入口**：只注册 `global` entrypoint，不占用右侧边面板（`aux_pane`），无需先打开对话即可管理。
- **几乎零额外上下文**：所有读写与切换工具均标记 `visibility: ["app"]`，模型完全看不到管理工具。
- **沿用官方主题 CSS**：直接使用 MCP App / host 的 `styles.variables`（`--color-background-*`、`--color-text-*`、`--color-border-*`、`--color-ring-*`、`--font-sans`），实时跟随深／浅色主题。
- **更新优先保护**：停用的技能会移动至 `<plugin-root>/disabled-skills/`（**不在 `skills/` 目录下**，Antigravity 绝不会误加载）。若 Antigravity 更新后在 `builtin/skills/` 装回新版，系统一律以官方新版为主，**绝不会用旧备份覆盖新版**。
- **零运行时依赖**：使用 Bun 与 TypeScript 开发，打包为单一跨平台 `dist/index.mjs`，由 `node` 执行。
- **Lingui 就地多语言翻译**：英文直接写在代码中（无需另建 `en` 翻译文件），并在各功能目录下通过 `.po` 提供自然流畅的繁体中文、简体中文与日文界面。内置 `SKILL.md` 原文暂不翻译。

## 项目结构

采用功能分片（Feature-Sliced）与 Lingui 就地翻译结构：

```text
├── README.md
├── README.zh-TW.md
├── README.zh-CN.md
├── README.ja.md
├── lingui.config.ts
├── plugin.json
├── mcp_config.json
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts
│   ├── types.d.ts
│   ├── shared/
│   │   ├── i18n.ts               # 轻量 .po 解析与插值工具
│   │   ├── mcp-protocol.ts       # 轻量 MCP stdio JSON-RPC 2.0 路由
│   │   └── paths.ts              # 安全路径解析（builtin/skills 与 disabled-skills）
│   └── features/
│       ├── skills/
│       │   ├── locales/          # 就地放置的 Lingui 翻译文件
│       │   │   ├── zh-TW/messages.po
│       │   │   ├── zh-CN/messages.po
│       │   │   └── ja/messages.po
│       │   ├── skill.types.ts
│       │   ├── skill.frontmatter.ts
│       │   ├── skill.fs.ts       # 安全移动、冲突检测与更新优先保护
│       │   ├── skill.i18n.ts
│       │   └── skill.tools.ts    # app-only MCP tools
│       └── ui/
│           ├── locales/          # 就地放置的 Lingui 翻译文件
│           │   ├── zh-TW/messages.po
│           │   ├── zh-CN/messages.po
│           │   └── ja/messages.po
│           ├── ui.i18n.ts
│           ├── ui.styles.ts      # 官方 host CSS 变量与样式
│           ├── ui.template.ts    # 内嵌单文件 HTML/CSS/JS 界面
│           └── ui.resource.ts    # ui:// 资源与 global 入口
└── tests/
    └── skills.test.ts
```

## 开发命令

```bash
bun test        # 运行单元测试（含更新冲突保护与 i18n 测试）
bun run build   # 生成跨平台单文件 dist/index.mjs（供 node 执行）
bun run start   # 直接使用 Bun 启动 MCP stdio server
```

## 安装方式（跨平台通用）

本插件默认使用 `node` + `${PLUGIN_ROOT}/dist/index.mjs`，**不包含任何硬编码路径**，Windows / macOS / Linux 均可直接使用。

### 方式一：一键安装脚本（免装 `agy` CLI、`git`、`bun`）

Antigravity 桌面版默认未附带 `agy` CLI，可直接从 GitHub 最新 Release 自动下载安装：

**macOS / Linux：**

```sh
curl -fsSL https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.sh | sh
```

**Windows（PowerShell）：**

```powershell
irm https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.ps1 | iex
```

重跑脚本即可升级，会自动保留已有的 `settings.json`、`disabled-skills/` 与自定义的 `translations/*.json`。

### 方式二：通过 Antigravity CLI

```bash
agy plugin install https://github.com/L1r1h28/agy-skills-setting
```

### 方式三：手动复制／链接

将本项目文件夹复制或创建符号链接至：

- **Windows**：`%USERPROFILE%\.gemini\config\plugins\agy-skills-setting`
- **macOS / Linux**：`~/.gemini/config/plugins/agy-skills-setting`

刷新或打开 Antigravity 后，即可在左侧边栏看到 **Built-in Skills** 入口。切换技能开关后，**新开对话**即可生效。

## 自定义翻译与 CLI

- 点击右上角 **齿轮 → 新增语言包**，会使用跨 OS 文件管理器打开 `<plugin-root>/translations/`。
- 放入 `<locale>.json` 即可新增或覆盖翻译（优先级：**用户 → 内置 → 英文原文**）。新语言必须填写 `"label"`。
- 列表最上方内置可独立开关的翻译助手技能（`agy-skills-setting-translation`），不需要时可直接关闭。
- CLI 命令：

```bash
bun run cli --help
bun run cli keys --json
bun run cli template ko --label "한국어" --write
bun run cli validate
```

> **提醒**：本工具会移动 `~/.gemini/antigravity/builtin/skills/` 内的文件夹。Antigravity 更新时可能会恢复新版内置技能；检测到同名新版时，插件一律保留官方新版，不会用旧备份覆盖。
