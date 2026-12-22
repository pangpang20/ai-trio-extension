'use strict';
const { loadScript, assert } = require('./helpers');
const path = require('path');

const realSetTimeout = setTimeout;

function makeEl(tag = 'div') {
  return {
    tagName: tag.toUpperCase(), className: '', dataset: {}, style: { setProperty() {} },
    children: [], listeners: {}, value: '', id: '', textContent: '', innerText: '',
    setAttribute() {}, appendChild(c) { this.children.push(c); }, removeChild(c) { this.children = this.children.filter(x => x !== c); },
    addEventListener(t, h) { this.listeners[t] = h; }, querySelectorAll() { return []; },
    get firstChild() { return this.children[0] || null; },
    getBoundingClientRect() { return { left: 100, bottom: 750, width: 720, height: 100 }; },
    contains() { return false; }, closest() { return null; },
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
  };
}

function harness({ slots, hidden = [] } = {}) {
  global.window = { innerWidth: 1200, innerHeight: 800 };
  const listeners = {};
  const root = path.join(__dirname, '..', 'ai-trio-extension');
  const elements = {};
  ['toggles','reloads','panels','config-btn','config-panel','config-rows','active-tabs','config-save','config-close','slot-count','prompt','toast','send-btn','new-chat-btn','attach-btn','input-handle','file-input','attachment-previews','inputbar'].forEach(id => {
    elements[id] = makeEl(id === 'prompt' ? 'textarea' : 'div');
    elements[id].id = id;
  });
  elements['slot-count'].value = String(slots.length);
  const messages = [];
  const frames = {};
  const document = {
    activeElement: null,
    getElementById(id) {
      if (!elements[id]) elements[id] = makeEl();
      return elements[id];
    },
    createElement(tag) {
      const el = makeEl(tag);
      if (tag === 'iframe') {
        const win = { postMessage(data) { messages.push({ data, source: win }); } };
        el.contentWindow = win;
      }
      return el;
    },
    addEventListener() {}, body: makeEl('body'),
  };
  // Split screen creates panels in slot order; keep iframe contentWindows by slot id.
  let createIndex = 0;
  const origCreate = document.createElement;
  document.createElement = function (tag) {
    const el = origCreate(tag);
    if (tag === 'iframe') frames['frame-' + (createIndex++)] = el.contentWindow;
    return el;
  };
  const ctx = loadScript(path.join(root, 'chatbots.js'));
  const timers = [];
  const splitCtx = loadScript(path.join(root, 'splitscreen.js'), {
    document,
    chrome: { tabs: { query: (_, cb) => cb([]) }, storage: { local: { get: (_, cb) => cb({}), set() {} } } },
    location: { reload() {} }, File: class {}, FileReader: class {},
    addEventListener(type, handler) { listeners[type] = handler; },
    setTimeout: (fn, ms) => { const t = realSetTimeout(fn, Math.min(ms, 20)); timers.push(t); return t; },
    clearTimeout: t => clearTimeout(t),
    DEFAULT_SLOT_COUNT: ctx.DEFAULT_SLOT_COUNT, SLOT_COLORS: ctx.SLOT_COLORS,
    MIN_SLOT_COUNT: ctx.MIN_SLOT_COUNT, MAX_SLOT_COUNT: ctx.MAX_SLOT_COUNT,
    normalizeSlotCount: ctx.normalizeSlotCount, createSlots: ctx.createSlots,
    normalizeUrl: ctx.normalizeUrl, saveSlots: () => {}, loadSlots: () => {},
  });
  splitCtx.__aiTrioSlotsCallback(slots.map((url, i) => ({
    id: 'slot' + (i + 1), name: 'Site ' + (i + 1), url, color: '#111',
  })));
  // Panel ids are panel-slotN; the harness's getElementById creates plain elements.
  hidden.forEach(i => { document.getElementById('panel-slot' + (i + 1)).classList.contains = () => true; });
  const frameOf = slotIndex => {
    const win = frames['frame-' + slotIndex];
    return { source: win };
  };
  return {
    elements, messages, frameOf, timers, listeners,
    click() { elements['new-chat-btn'].listeners.click(); },
    result(slotIndex, ok, method = 'button') {
      listeners['message']({
        data: { type: 'AI_TRIO_NEW_CHAT_RESULT', ok, method },
        source: frames['frame-' + slotIndex],
      });
    },
    toast() { return elements.toast.textContent; },
  };
}

(async () => {
  // 1. All sites succeed: success toast, exactly one result per visible configured slot.
  {
    const h = harness({ slots: ['https://a.example', 'https://b.example'] });
    h.click();
    assert(h.messages.length === 2, 'should request new chat for both configured sites');
    assert(h.messages.every(m => m.data.type === 'AI_TRIO_NEW_CHAT'), 'message type must be AI_TRIO_NEW_CHAT');
    assert(h.toast().includes('正在为 2 个站点'), 'progress toast should be shown, got ' + h.toast());
    h.result(0, true);
    assert(h.toast().includes('正在为 2 个站点'), 'should wait for the second site');
    h.result(1, true);
    assert(h.toast() === '✓ 已为 2 个站点新建会话', 'all-success toast, got ' + h.toast());
  }

  // 2. Partial failure is reported with the failing slot names.
  {
    const h = harness({ slots: ['https://a.example', 'https://b.example'] });
    h.click();
    h.result(0, true);
    h.result(1, false, 'none');
    assert(h.toast().includes('1/2') && h.toast().includes('slot2'), 'partial failure toast, got ' + h.toast());
  }

  // 3. All failures must not claim success.
  {
    const h = harness({ slots: ['https://a.example'] });
    h.click();
    h.result(0, false);
    assert(!h.toast().includes('✓'), 'must not show success toast, got ' + h.toast());
    assert(h.toast().includes('失败'), 'failure toast, got ' + h.toast());
  }

  // 4. Timeout is treated as failure, not silent success.
  {
    const h = harness({ slots: ['https://a.example', 'https://b.example'] });
    h.click();
    h.result(0, true);
    await new Promise(r => realSetTimeout(r, 60));
    assert(h.toast().includes('1/2'), 'timeout should finish with partial failure, got ' + h.toast());
  }

  // 5. Hidden panels and empty slots are skipped; duplicate URLs are tracked per frame.
  {
    const h = harness({ slots: ['https://a.example', 'https://a.example', ''], hidden: [1] });
    h.click();
    assert(h.messages.length === 1, 'only visible configured panels should receive the request, got ' + h.messages.length);
    h.result(0, true);
    assert(h.toast() === '✓ 已为 1 个站点新建会话', 'single site success toast, got ' + h.toast());
  }

  // 6. Unrelated messages do not finish the operation.
  {
    const h = harness({ slots: ['https://a.example'] });
    h.click();
    h.listeners['message']({ data: { type: 'AI_TRIO_NEW_CHAT_RESULT', ok: true }, source: {} });
    assert(h.toast().includes('正在为 1 个站点'), 'foreign message must be ignored');
    h.result(0, true);
    assert(h.toast() === '✓ 已为 1 个站点新建会话', 'real result should still finish');
  }

  // 7. No visible configured site.
  {
    const h = harness({ slots: ['', ''] });
    h.click();
    assert(h.messages.length === 0 && h.toast().includes('没有可见的已配置站点'), 'empty slots toast');
  }

  console.log('PASS new chat result');
})().catch(err => { console.error('FAIL new chat result:', err); process.exit(1); });
