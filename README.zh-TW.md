<p align="center">
  <a href="./README.md"><img alt="English" src="https://img.shields.io/badge/English-en-475569?style=for-the-badge" /></a>
  <a href="./README.zh-TW.md"><img alt="繁體中文" src="https://img.shields.io/badge/%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-active-2563eb?style=for-the-badge" /></a>
  <a href="./README.zh-CN.md"><img alt="简体中文" src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-zh--CN-475569?style=for-the-badge" /></a>
  <a href="./README.ja.md"><img alt="日本語" src="https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-ja-475569?style=for-the-badge" /></a>
</p>

# agy-skills-setting

從 **Antigravity** 左側邊欄或 CLI 開關內建技能（built-in skills），降低預設 context 佔用。

<p align="center">
  <img src="./assets/screenshot.png" alt="Built-in Skills Manager UI" width="900" />
</p>

## 核心特色

- **側邊欄直接開關**：不用先開對話即可管理所有內建 skills。
- **降低預設 context 大小**：關閉後的技能會移出 `skills/`，新開對話不會再載入。
- **Update-Wins 更新保護**：官方更新裝回新版技能時，一律保留新版，絕不會用舊備份覆蓋。
- **跨平台免額外依賴**：僅需 Node.js，Windows、macOS、Linux 皆可執行。
- **支援多語系**：內建英文、繁體中文（`zh-TW`）、簡體中文（`zh-CN`）、日文（`ja`），並支援自訂語言包。

## 安裝方式

### 方式一：一鍵安裝腳本（推薦）

Antigravity 桌面版預設不附帶 `agy` CLI。腳本會直接從最新 GitHub Release 安裝（免裝 `agy` CLI、`git`、`bun`）：

**macOS / Linux：**

```sh
curl -fsSL https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.sh | sh
```

**Windows（PowerShell）：**

```powershell
irm https://raw.githubusercontent.com/L1r1h28/agy-skills-setting/main/install.ps1 | iex
```

重跑腳本即可升級，並自動保留既有的 `settings.json`、`disabled-skills/` 與自訂的 `translations/*.json`。

### 方式二：Antigravity CLI

```bash
agy plugin install https://github.com/L1r1h28/agy-skills-setting
```

### 方式三：手動複製／連結

將本資料夾複製或建立符號連結至：

- **Windows**：`%USERPROFILE%\.gemini\config\plugins\agy-skills-setting`
- **macOS / Linux**：`~/.gemini/config/plugins/agy-skills-setting`

安裝完成後重開或重載 Antigravity。

## 使用方式

### Left Sidebar UI（左側邊欄介面）

1. 從左側邊欄開啟 **Built-in Skills**。
2. 可搜尋、依狀態篩選（`全部` / `已開啟` / `已關閉`），單獨切換或批次 **開啟顯示項** / **關閉顯示項**。
3. 點擊技能卡片可展開完整敘述，點擊卡片外側或按 `Esc` 收合。
4. 開關變更會於**新開對話**時生效。
5. 點右上角 **齒輪選單** 可切換 **語言**、調整 **字型大小**，或點 **新增語言包** 開啟系統檔案總管。

### Skill CLI（指令列控制）

直接使用內建 CLI（僅需 Node.js，免裝 Bun）：

- **macOS / Linux**：`<plugin-root>` = `~/.gemini/config/plugins/agy-skills-setting`
- **Windows（PowerShell）**：`<plugin-root>` = `$env:USERPROFILE\.gemini\config\plugins\agy-skills-setting`

```bash
# 查看目前所有技能開關狀態（別名：status）
node "<plugin-root>/dist/cli.mjs" list
node "<plugin-root>/dist/cli.mjs" list --filter disabled --json

# 開啟或關閉一個或多個技能
node "<plugin-root>/dist/cli.mjs" enable memory theme
node "<plugin-root>/dist/cli.mjs" disable memory theme

# 切換單一技能（支援 on / off / true / false / 1 / 0）
node "<plugin-root>/dist/cli.mjs" toggle memory off
```

變更同樣於**新開對話**時生效。

<details>
<summary>翻譯相關 CLI 指令</summary>

```bash
node "<plugin-root>/dist/cli.mjs" --help
node "<plugin-root>/dist/cli.mjs" keys --json
node "<plugin-root>/dist/cli.mjs" keys --locale ko --json
node "<plugin-root>/dist/cli.mjs" locales
node "<plugin-root>/dist/cli.mjs" template ko --label "한국어" --write
node "<plugin-root>/dist/cli.mjs" validate "<plugin-root>/translations/ko.json"
```

</details>

## 自訂翻譯

將 `<locale>.json` 放入 `<plugin-root>/translations/`（或點右上角 **齒輪選單 → 新增語言包**）：

- 載入優先順序：**使用者翻譯 → 內建翻譯 → 英文原文**。
- **新語言**（`en`、`zh-TW`、`zh-CN`、`ja` 以外）必須提供非空的 `"label"` 顯示名稱。
- 技能翻譯會比對原始 `sourceName` 與 `sourceDescription`；若上游更新變動，會自動退回內建翻譯或英文原文。
- 清單最上方內建可獨立開關的助手技能（`agy-skills-setting-translation`）。開啟時你可以直接在對話中請 Antigravity 幫你開關技能或撰寫／更新翻譯包；不需要時隨時關閉即可。

## 開發

```bash
bun install        # 安裝開發依賴
bun run typecheck  # TypeScript 型別檢查
bun test           # 執行單元測試
bun run build      # 建置 dist/index.mjs 與 dist/cli.mjs
bun run cli --help # 直接從原始碼執行 CLI
```

<details>
<summary>專案結構</summary>

```text
├── assets/                   # README 截圖
├── dist/                     # 打包後的 MCP server (index.mjs) 與 CLI (cli.mjs)
├── skills/                   # 內建可開關的助手技能
├── translations/             # 使用者自訂 <locale>.json 語言包
├── src/
│   ├── cli.ts                # CLI 進入點
│   ├── index.ts              # MCP server 進入點
│   ├── shared/               # i18n、MCP stdio 路由、路徑、開資料夾、使用者翻譯
│   └── features/
│       ├── skills/           # 技能偵測、安全搬移、更新保護、MCP tools
│       └── ui/               # 側邊欄 UI 模板、樣式與 skill-card 元件
├── tests/
│   └── skills.test.ts
├── install.sh                # macOS / Linux 安裝腳本
├── install.ps1               # Windows 安裝腳本
├── mcp_config.json
├── plugin.json
└── package.json
```

</details>

## 授權

[MIT](./LICENSE)
