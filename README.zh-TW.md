<p align="center">
  <a href="./README.md"><img alt="English" src="https://img.shields.io/badge/English-en-475569?style=for-the-badge" /></a>
  <a href="./README.zh-TW.md"><img alt="繁體中文" src="https://img.shields.io/badge/%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-active-2563eb?style=for-the-badge" /></a>
  <a href="./README.zh-CN.md"><img alt="简体中文" src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-zh--CN-475569?style=for-the-badge" /></a>
  <a href="./README.ja.md"><img alt="日本語" src="https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-ja-475569?style=for-the-badge" /></a>
</p>

# agy-skills-setting

專為 **Antigravity** 設計的輕量左側邊欄全頁面（`global`）MCP App 插件，讓你輕鬆開啟或關閉官方內建技能（`~/.gemini/antigravity/builtin/skills/`），有效降低預設上下文佔用。

## 特色

- **僅保留左側邊欄入口**：只註冊 `global` entrypoint，不佔用右側邊面板（`aux_pane`），無須先開對話即可管理。
- **幾乎零額外上下文**：所有讀寫與切換工具皆標記 `visibility: ["app"]`，模型完全看不到管理工具。
- **沿用官方主題 CSS**：直接使用 MCP App / host 的 `styles.variables`（`--color-background-*`、`--color-text-*`、`--color-border-*`、`--color-ring-*`、`--font-sans`），即時同步深／淺色主題。
- **更新優先保護**：停用的技能會移動至 `<plugin-root>/disabled-skills/`（**不在 `skills/` 底下**，Antigravity 絕不會誤載）。若 Antigravity 更新後在 `builtin/skills/` 裝回新版，系統一律以官方新版為主，**絕不以舊備份覆蓋新版**。
- **零執行期依賴**：使用 Bun 與 TypeScript 開發，打包為單一跨平台 `dist/index.mjs`，交由 `node` 執行。
- **Lingui 就地多語系翻譯**：英文直接寫在程式碼中（不另建 `en` 翻譯檔），並於各功能資料夾下以 `.po` 提供自然流暢的繁體中文、簡體中文與日文介面。內建 `SKILL.md` 原文暫不翻譯。

## 專案結構

採用功能分片（Feature-Sliced）與 Lingui 就地翻譯結構：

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
│   │   ├── i18n.ts               # 輕量 .po 解析與字串插值工具
│   │   ├── mcp-protocol.ts       # 輕量 MCP stdio JSON-RPC 2.0 路由
│   │   └── paths.ts              # 安全路徑解析（builtin/skills 與 disabled-skills）
│   └── features/
│       ├── skills/
│       │   ├── locales/          # 就地放置的 Lingui 翻譯檔
│       │   │   ├── zh-TW/messages.po
│       │   │   ├── zh-CN/messages.po
│       │   │   └── ja/messages.po
│       │   ├── skill.types.ts
│       │   ├── skill.frontmatter.ts
│       │   ├── skill.fs.ts       # 安全搬移、衝突偵測與更新優先保護
│       │   ├── skill.i18n.ts
│       │   └── skill.tools.ts    # app-only MCP tools
│       └── ui/
│           ├── locales/          # 就地放置的 Lingui 翻譯檔
│           │   ├── zh-TW/messages.po
│           │   ├── zh-CN/messages.po
│           │   └── ja/messages.po
│           ├── ui.i18n.ts
│           ├── ui.styles.ts      # 官方 host CSS 變數與樣式
│           ├── ui.template.ts    # 內嵌單檔 HTML/CSS/JS 介面
│           └── ui.resource.ts    # ui:// 資源與 global 入口
└── tests/
    └── skills.test.ts
```

## 開發指令

```bash
bun test        # 執行單元測試（含更新衝突保護與 i18n 測試）
bun run build   # 產出跨平台單檔 dist/index.mjs（供 node 執行）
bun run start   # 直接以 Bun 啟動 MCP stdio server
```

## 安裝方式（跨平台通用）

本插件預設使用 `node` + `${PLUGIN_ROOT}/dist/index.mjs`，**沒有任何硬編碼路徑**，Windows / macOS / Linux 皆可直接使用。

### 方式一：一鍵安裝腳本（免裝 `agy` CLI、`git`、`bun`）

Antigravity 桌面版預設未附帶 `agy` CLI，可直接從 GitHub 最新 Release 自動下載安裝：

**macOS / Linux：**

```sh
curl -fsSL https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.sh | sh
```

**Windows（PowerShell）：**

```powershell
irm https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.ps1 | iex
```

重跑腳本即可升級，會自動保留既有的 `settings.json`、`disabled-skills/` 與自訂的 `translations/*.json`。

### 方式二：透過 Antigravity CLI

```bash
agy plugin install https://github.com/L1r1h28/agy-skills-setting
```

### 方式三：手動複製／連結

將本專案資料夾複製或建立符號連結至：

- **Windows**：`%USERPROFILE%\.gemini\config\plugins\agy-skills-setting`
- **macOS / Linux**：`~/.gemini/config/plugins/agy-skills-setting`

重整或開啟 Antigravity 後，即可在左側邊欄看到 **Built-in Skills** 入口。切換技能開關後，**新開對話**即會生效。

## 自訂翻譯與 CLI

- 點擊右上角 **齒輪 → 新增語言包**，會以跨 OS 檔案總管開啟 `<plugin-root>/translations/`。
- 放入 `<locale>.json` 即可新增或覆蓋翻譯（優先順序：**使用者 → 內建 → 英文原文**）。新語言必須填寫 `"label"`。
- 清單最上方內建可獨立開關的翻譯助手技能（`agy-skills-setting-translation`），不需要時可直接關閉。
- CLI 指令：

```bash
bun run cli --help
bun run cli keys --json
bun run cli template ko --label "한국어" --write
bun run cli validate
```

> **提醒**：本工具會移動 `~/.gemini/antigravity/builtin/skills/` 內的資料夾。Antigravity 更新時可能會裝回新版內建技能；偵測到同名新版時，插件一律保留官方新版，不會用舊備份覆蓋。
