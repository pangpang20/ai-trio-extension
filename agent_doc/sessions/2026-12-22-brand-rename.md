# 2026-12-22 扩展更名为 MultiPane

## 背景

用户询问「AI Trio 是啥意思，改个合适的名字」。AI Trio 意为「AI 三重奏」，来自早期内置 ChatGPT / Claude / Gemini 三个站点并排的历史；当前项目已改为 2-5 个可任意配置的网址，Trio（三个）与 AI 限定都不再准确。

## 本次实现

- 显示名统一改为 **MultiPane**（多面板分屏）：
  - `ai-trio-extension/manifest.json` 与 `dist/manifest.json`：`name`、`action.default_title`。
  - `ai-trio-extension/splitscreen.html` 与 `dist/splitscreen.html`：页面 title、logo `aria-label`、logo 缩写（`AI` → `MP`）、logo 文字（`AI Trio` → `MultiPane`）。
  - 源码与 dist 的 JS 文件头注释、控制台日志前缀 `[AI Trio]` → `[MultiPane]`。
  - `README.md`、`ai-trio-extension/README.md` 及浏览器 harness 的标题/可见 logo 文本。
- 明确保持以下内容不变，避免破坏已有用户状态与协议兼容：
  - 内部消息类型 `AI_TRIO_TYPE`、`AI_TRIO_NEW_CHAT`、`AI_TRIO_NEW_CHAT_RESULT`。
  - `chrome.storage.local` 键 `aiTrioSlotCount`、`aiTrioSlots`、`aiTrioInputbarPosition`。
  - `window.__aiTrioSlotsCallback`、`__aiTrioGetBots`、`__aiTrioReady` 等测试/防重复注入钩子。
  - 仓库根目录、源码目录 `ai-trio-extension/` 与远端仓库名未改（目录/仓库改名影响面大，需另行确认）。
- 新增 `tests/brand.test.js`：校验源码与 dist 的 manifest/页面/logo/注释/日志前缀一致性、README 无旧名、harness 可见 logo 已更新，并断言内部协议与存储键保持不变。

## 测试与验证

全部实际执行并通过：

- `for f in tests/*.test.js; do node "$f"; done`：12 个测试文件全部 PASS（含新增 `brand.test.js`）。
- `node --check ai-trio-extension/*.js dist/*.js`：全部通过。
- Chromium headless（本地静态服务 `http://127.0.0.1:8123/tests/...`）：`browser-harness.html`、`content-harness3.html`、`ui-harness.html`、`new-chat-harness.html`、`new-chat-nav-harness.html` 均 PASS。
- 检查除历史会话文档与测试路径引用外，运行时代码/文档无旧显示名残留。

## Git 提交

- 本轮提交：`refactor: rename extension brand to MultiPane`。

## 未解决事项

- 仓库目录 `ai-trio-extension/`、根目录名与 GitHub 仓库 `ai-trio-extension` 仍为旧名；改名需同步大量测试路径与加载路径，本轮未做。
- `agent_doc/sessions/` 历史会话文档保留原有名称记录，作为历史事实未回改。
- 内部 `AI_TRIO_*` 消息类型与 `aiTrio*` 存储键刻意保留，名称与新品牌不一致但兼容已有配置。

## 最终结论

通过：显示名已统一改为 MultiPane，测试、语法检查与浏览器 harness 均实际执行并通过；未改动目录/仓库名与内部协议，无兼容性破坏。
