# 2026-12-21 可配置网址槽位与白色输入框改造

## 本次实现

- 移除内置 ChatGPT / Claude / Gemini / Grok 四个站点及平台专用逻辑。
- 新增 2-5 个可配置槽位：
  - 顶栏新增 **⚙ Config** 配置面板。
  - 可选择槽位数量（2/3/4/5），并为每个槽位输入 URL。
  - 空 URL 槽位不生成面板。
  - 配置通过 `chrome.storage.local` 持久化。
- 通用输入发送：
  - `content.js` 不再按域名识别平台，改为在任意配置页面中查找通用 textarea/text-input/contenteditable 输入框。
  - 输入文本后优先点击常见发送按钮，找不到时回退到 Enter 键。
  - 父页面向所有可见、已配置面板广播 `{ type: 'AI_TRIO_TYPE', text }`。
- 白色输入框：
  - 整体 UI 改为浅色主题。
  - `#prompt` 背景明确设置为 `#fff`，文字为深色。
- Manifest / DNR：
  - `host_permissions` 与 content script matches 放宽为 `<all_urls>`。
  - 增加 `storage` 权限。
  - DNR 规则改为对所有 HTTP/HTTPS 请求移除 iframe 阻断响应头。
- 更新 README，移除临时模式/内置站点说明，补充 2-5 槽位配置说明。

## 修改文件

- `ai-trio-extension/manifest.json`
- `ai-trio-extension/rules.json`
- `ai-trio-extension/chatbots.js`
- `ai-trio-extension/content.js`
- `ai-trio-extension/splitscreen.html`
- `ai-trio-extension/splitscreen.css`
- `ai-trio-extension/splitscreen.js`
- `dist/*` 同步重建
- `tests/*` 新增自动化测试与浏览器 harness
- `README.md`、`ai-trio-extension/README.md`

## 测试与验证

执行并通过：

- `node tests/config.test.js`
- `node tests/manifest.test.js`
- `node tests/content.test.js`
- `node tests/splitscreen.test.js`
- `node --check` 对所有 `dist/*.js`
- Chromium headless：
  - `tests/browser-harness.html`：PASS（3 槽位配置读取、URL 归一化、2-5 边界）
  - `tests/content-harness3.html`：PASS（通用 textarea 输入与发送按钮点击）
  - `tests/ui-harness.html`：PASS（5 槽位面板、5 个配置项、白色输入框背景）

未执行真实浏览器扩展加载后的外站 iframe 登录态、DNR header stripping 与站点发送按钮验证；这些仍需在 Chrome/Edge 中加载 `dist/` 后人工确认。

## Git 提交

- 上一提交：`dabebd9 feat: configurable website slots and shared input`
- 提交 `40d44bb`：登录共享、Grok/ChatGPT 输入修复、活动标签页选择、槽位保留与清空、logo 与浮动输入框优化。
- 提交 `e79c1c7`：可拖动浮动输入框、默认双倍高度、文本无限制、图片/文件粘贴、拖入、复制文件。
- 提交 `2c406f5`：活动标签页按当前光标 Site 填入、默认中文占位文案、文档附件注入顺序修复。
- 提交 `0c81218`：浮动输入框拖拽性能优化。
- 提交 `9253214`：浮动输入框新增“新建会话”按钮。
- 提交 `9b97b6d`：Pointer Events 拖拽修复上下移动与卡顿、中文语音输入。
- 提交 `3aabe88`：Config 移至右侧抽屉。
- 提交 `fea9fc3`：修复拖拽自动向左停靠。
- 提交 `53380bb`：语音/发送按钮置于输入框右侧、附件置于新建会话旁、语音经站点页面上下文调用。
- 提交 `ed2a07d`：语音改为扩展页 Chrome Web Speech 写入文本框，再统一发送；移除站点页面语音转发及多余权限。
- 提交 `0563ade`：科幻聚焦主题。
- 提交 `29e7259`：移除语音输入按钮及相关代码。
- 提交 `60c8687`：科幻遮罩置顶并避免输入框脱离 fixed 定位造成底部空白。
- 提交 `f15f404`：简化科幻主题，去掉 backdrop-filter、动画和模糊，改善输入卡顿与色彩自然度。
- 提交 `f4685ba`：去掉输入框提示中的“或点击”。
- 提交 `d44fa58`：科幻主题改为浅色半透明，与页面背景一致。
- 提交 `81c1059`：配置抽屉中网址槽位上移，活动标签页下移并撑满剩余高度。
- 本轮待提交：配置保存按钮上移到抽屉头部并改为精致渐变样式。

## 未解决事项

- 通用输入框探测覆盖常见 textarea/text-input/contenteditable；极少数自定义编辑器可能需要单独选择器。
- 部分站点可能通过 CSP `frame-ancestors` 或其它机制阻止 iframe 嵌入，无法保证所有网址都可显示。

## 最终结论

通过：已完成配置化槽位、白色输入框和通用发送链路的代码改造，静态测试与浏览器 harness 均通过；真实外站运行时兼容性仍需人工验证。
