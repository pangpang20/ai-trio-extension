# 2026-12-22 新建会话修复

## 问题

点击浮动输入框的「＋ 新建会话」后，只有 ChatGPT 面板真正新建了会话；其他站点无变化，且 ChatGPT 新会话输入框里仍残留「上次复制的内容」。父页面 toast 总是显示「✓ 已为 N 个站点新建会话」，掩盖了失败。

## 根因

- `ai-trio-extension/content.js` 的 `NEW_CHAT_SELECTORS` / `isNewChatButton` 只覆盖少量英文标签；找不到按钮时只执行 `location.reload()`，会重载当前对话 URL（含会话 ID），而不是进入新会话。
- 内容脚本不处理站点恢复的草稿文本，也不向父页面回报执行结果。
- `ai-trio-extension/splitscreen.js` 的 `requestNewChat` 广播消息后立即显示成功 toast，未区分站点成功/失败/超时，也未按 iframe 来源匹配结果。

## 本次实现

### content.js（含 dist 同步）

- 扩展新会话控件识别：`data-testid`（new-chat / new_chat / create-new-chat）、aria-label/title、中文「新建对话/新建会话/开启新对话」、`/new`、`/chat/new` 链接、`[role="button"]`；排除 New project / 发送 / 附件 / 停止生成等误判。
- 无控件时改为进入站点根路径（优先点击 `/`、`/new`、`/chat/new` 链接，其次 `location.assign(origin + '/')`），仅在已是根页时 reload；不再重载 `/c/<conversation-id>`。仅站点主框架可导航，嵌套站点 frame 不触发导航。
- 新会话后清理恢复的旧草稿：兼容 textarea 与 contenteditable（execCommand selectAll/delete + input/change 事件），连续两次采样一致才判定为残留草稿，避免删除用户正在输入的内容。
- 导航场景使用 `sessionStorage` 的 30 秒 pending 标记，新文档加载后再次清理草稿。
- 通过 `parent.postMessage` 回报 `{ type:'AI_TRIO_NEW_CHAT_RESULT', ok, method }`，并加入详细跟踪日志：`[AI Trio] new chat result ...`、`[AI Trio] new chat draft cleared=...`、`[AI Trio] post-navigation draft cleared=...`。

### splitscreen.js（含 dist 同步）

- 按 iframe `contentWindow` 匹配回报，按槽位 ID 跟踪每个可见已配置面板（支持多个槽位指向同一站点）。
- 4 秒超时兜底；全部成功 / 部分失败 / 全部失败分别显示不同 toast，并列出失败槽位与原因（超时或 method）。
- 加入 `[AI Trio] new chat requested/result/summary` 跟踪日志；清空父页面输入框逻辑保留。

### 文档与测试

- `README.md`：补充 New chat 功能说明和使用段落。
- 新增 `tests/new-chat-content.test.js`（10 组场景：控件点击、中文标签、/new 链接、误判排除、根路径导航、根页 reload、嵌套 frame、草稿清理、导航标记、结果回报）。
- 新增 `tests/new-chat-result.test.js`（7 组场景：全部成功、部分失败、全部失败、超时、隐藏/空/重复槽位、无关消息、无可见站点）。
- 新增浏览器 harness：`tests/new-chat-frame.html`、`tests/new-chat-harness.html`、`tests/new-chat-nav-frame.html`、`tests/new-chat-nav-harness.html`。

## 测试与验证

全部实际执行并通过：

- Node 单元测试：`for f in tests/*.test.js; do node "$f"; done`，11 个测试文件全部 PASS。
- JS 语法检查：`node --check ai-trio-extension/*.js dist/*.js`，全部通过。
- Chromium headless（通过本地静态服务 `http://127.0.0.1:8123/tests/...`）：
  - `browser-harness.html` PASS
  - `content-harness3.html` PASS
  - `ui-harness.html` PASS
  - `new-chat-harness.html` PASS（真实 DOM：点击 new-chat 按钮、清空 contenteditable 中残留的「上次复制的内容」、回报 button 成功）
  - `new-chat-nav-harness.html` PASS（无控件时回报 navigate 成功）
- 修改前后端代码均有测试验证；后端不适用（纯 Chrome MV3 扩展，无 Java 服务）；跟踪日志已加入并在测试输出中可见。

日志监控方式：加载 `dist/` 后打开扩展分屏页 DevTools Console，筛选 `[AI Trio] new chat`；站点 iframe Console 可筛选 `[AI Trio] new chat result` / `draft cleared`。

## Git 提交

- 本轮提交：`fix: reliable new chat across panels and clear stale drafts`（含 dist 同步、测试、README、本文档）。

## 未解决事项

- 未在真实登录态的 ChatGPT / Claude / Gemini / Grok 站点上人工点击验证；新会话控件识别基于通用选择器与关键词，极少数自定义编辑器或站点专属按钮可能仍需补充选择器。
- `sessionStorage` pending 标记依赖站点允许扩展内容脚本访问同源存储；被 CSP 完全阻止注入的站点无法生效。
- 部分站点 iframe 嵌套 frame 中的内容脚本不会触发整页导航，这是刻意限制以避免误导航。
- `dist/_metadata/generated_indexed_rulesets/` 是浏览器加载 unpacked 扩展时生成的未跟踪产物，本轮未提交、未删除。

## 最终结论

通过：单元测试、语法检查和真实 Chromium DOM harness 均实际执行并通过；修复了新建会话只对 ChatGPT 生效、旧草稿残留、以及错误成功提示三个问题。真实站点登录态下的人工回归仍未执行，属于剩余风险。
