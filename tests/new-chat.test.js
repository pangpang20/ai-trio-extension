'use strict';
const { loadScript, assert } = require('./helpers');
const path = require('path');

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

(async () => {
  global.window = { innerWidth: 1200, innerHeight: 800 };
  const root = path.join(__dirname, '..', 'ai-trio-extension');
  const elements = {};
  ['toggles','reloads','panels','config-btn','config-panel','config-rows','active-tabs','config-save','config-close','slot-count','prompt','toast','send-btn','new-chat-btn','attach-btn','input-handle','file-input','attachment-previews','inputbar'].forEach(id => {
    elements[id] = makeEl(id === 'prompt' ? 'textarea' : 'div'); elements[id].id = id;
  });
  elements['slot-count'].value = '2';
  const messages = [];
  const document = {
    activeElement: null,
    getElementById(id) { return elements[id] || (elements[id] = makeEl()); },
    createElement(tag) {
      const el = makeEl(tag);
      if (tag === 'iframe') el.contentWindow = { postMessage(data) { messages.push(data); } };
      return el;
    },
    addEventListener() {}, body: makeEl('body'),
  };
  const ctx = loadScript(path.join(root, 'chatbots.js'));
  const splitCtx = loadScript(path.join(root, 'splitscreen.js'), {
    document,
    chrome: { tabs: { query: (_, cb) => cb([]) }, storage: { local: { get: (_, cb) => cb({}), set() {} } } },
    location: { reload() {} }, File: class {}, FileReader: class {},
    DEFAULT_SLOT_COUNT: ctx.DEFAULT_SLOT_COUNT, SLOT_COLORS: ctx.SLOT_COLORS,
    MIN_SLOT_COUNT: ctx.MIN_SLOT_COUNT, MAX_SLOT_COUNT: ctx.MAX_SLOT_COUNT,
    normalizeSlotCount: ctx.normalizeSlotCount, createSlots: ctx.createSlots,
    normalizeUrl: ctx.normalizeUrl, saveSlots: () => {}, loadSlots: () => {},
  });
  splitCtx.__aiTrioSlotsCallback([
    { id: 'slot1', name: 'Site 1', url: 'https://a.example', color: '#111' },
    { id: 'slot2', name: 'Site 2', url: '', color: '#222' },
  ]);
  elements['new-chat-btn'].listeners.click();
  assert(messages.length === 1, 'new chat message should be sent to configured visible site');
  assert(messages[0].type === 'AI_TRIO_NEW_CHAT', 'message type should be AI_TRIO_NEW_CHAT');
  console.log('PASS new chat');
})();
