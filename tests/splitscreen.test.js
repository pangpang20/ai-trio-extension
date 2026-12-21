'use strict';
const { loadScript, assert } = require('./helpers');
const path = require('path');

function makeEl(tag = 'div') {
  return {
    tagName: tag.toUpperCase(),
    className: '',
    dataset: {},
    style: { setProperty() {} },
    children: [],
    listeners: {},
    value: '',
    id: '',
    textContent: '',
    appendChild(child) { this.children.push(child); },
    removeChild(child) { this.children = this.children.filter(x => x !== child); },
    addEventListener(type, handler) { this.listeners[type] = handler; },
    querySelectorAll() { return []; },
    get firstChild() { return this.children[0] || null; },
    get lastChild() { return this.children[this.children.length - 1] || null; },
    getBoundingClientRect() { return { width: 100 }; },
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
  };
}

(async () => {
  const root = path.join(__dirname, '..', 'ai-trio-extension');
  const elements = {};
  const ids = ['toggles', 'reloads', 'panels', 'config-btn', 'config-panel', 'config-rows', 'active-tabs', 'config-save', 'config-close', 'slot-count', 'prompt', 'toast', 'send-btn'];
  ids.forEach(id => { elements[id] = makeEl(); elements[id].id = id; });
  elements['slot-count'].value = '4';

  const messages = [];
  const iframeAttrs = [];
  let createdIframes = 0;
  const document = {
    getElementById(id) { return elements[id] || (elements[id] = makeEl()); },
    createElement(tag) {
      if (tag === 'iframe') {
        createdIframes++;
        const iframe = makeEl('iframe');
        iframe.contentWindow = { postMessage(data) { messages.push(data); } };
        iframe.setAttribute = (k, v) => iframeAttrs.push([k, v]);
        return iframe;
      }
      return makeEl(tag);
    },
    addEventListener() {},
  };
  const tabs = [
    { title: 'ChatGPT', url: 'https://chatgpt.com' },
    { title: 'Grok', url: 'https://grok.com' },
    { title: 'Local', url: 'file:///tmp/a' },
  ];

  const ctx = loadScript(path.join(root, 'chatbots.js'));
  const splitCtx = loadScript(path.join(root, 'splitscreen.js'), {
    document,
    chrome: { tabs: { query: (_, cb) => cb(tabs) } },
    location: { reload() {} },
    DEFAULT_SLOT_COUNT: ctx.DEFAULT_SLOT_COUNT,
    SLOT_COLORS: ctx.SLOT_COLORS,
    MIN_SLOT_COUNT: ctx.MIN_SLOT_COUNT,
    MAX_SLOT_COUNT: ctx.MAX_SLOT_COUNT,
    normalizeSlotCount: ctx.normalizeSlotCount,
    createSlots: ctx.createSlots,
    normalizeUrl: ctx.normalizeUrl,
    saveSlots: () => {},
    loadSlots: () => {},
  });

  splitCtx.__aiTrioSlotsCallback([
    { id: 'slot1', name: 'Site 1', url: 'example.com', color: '#111' },
    { id: 'slot2', name: 'Site 2', url: '', color: '#222' },
    { id: 'slot3', name: 'Site 3', url: 'https://test.dev', color: '#333' },
  ]);
  assert(createdIframes === 2, 'only configured URLs should create panels');
  assert(!iframeAttrs.some(([k]) => k === 'sandbox'), 'iframe must not use sandbox so login state is shared');

  elements.prompt.value = 'hello all';
  splitCtx.sendToAll();
  assert(messages.length === 2, 'message should be sent to each visible configured panel');
  assert(messages.every(m => m.type === 'AI_TRIO_TYPE' && m.text === 'hello all'), 'message payload should contain only type and text');

  splitCtx.openConfig();
  assert(elements['active-tabs'].children.length === 2, 'active tab list should include only http(s) tabs');
  assert(elements['config-rows'].children.every(row => row.children.length === 3), 'each config row should include input and clear button');

  const before = splitCtx.__aiTrioGetBots().map(b => b.url || '');
  elements['slot-count'].value = '5';
  splitCtx.syncConfigRowCount('5');
  const increased = splitCtx.__aiTrioGetBots().map(b => b.url || '');
  assert(increased.slice(0, before.length).join('|') === before.join('|'), 'increasing slots should preserve previous URLs');
  elements['slot-count'].value = '2';
  splitCtx.syncConfigRowCount('2');
  const decreased = splitCtx.__aiTrioGetBots().map(b => b.url || '');
  assert(decreased.join('|') === before.slice(0, 2).join('|'), 'decreasing slots should preserve first URLs');

  console.log('PASS splitscreen panels/config');
})();
