'use strict';
const { loadScript, assert } = require('./helpers');
const path = require('path');

function makeClass(list) {
  return class {
    constructor() { this.className = ''; this.dataset = {}; this.style = { setProperty() {} }; this.list = list; this.children = []; this.listeners = {}; }
    appendChild(child) { this.children.push(child); }
    addEventListener(type, handler) { this.listeners[type] = handler; }
    classList = {
      add() {}, remove() {}, toggle() { return false; }, contains() { return false; },
    };
    getBoundingClientRect() { return { width: 100 }; }
    querySelectorAll() { return []; }
  };
}

(async () => {
  const root = path.join(__dirname, '..', 'ai-trio-extension');
  const elements = {};
  const ids = ['toggles', 'reloads', 'panels', 'config-btn', 'config-panel', 'config-rows', 'config-save', 'config-close', 'slot-count', 'prompt', 'toast', 'send-btn'];
  ids.forEach(id => { elements[id] = new (makeClass())(); elements[id].id = id; });
  elements['slot-count'].value = '4';
  const Iframe = class {
    constructor() { this.id = ''; this.src = ''; this.contentWindow = { postMessage(data) { messages.push(data); } }; this.listeners = {}; }
    setAttribute() {}
    addEventListener(type, handler) { this.listeners[type] = handler; }
  };
  const messages = [];
  let createdIframes = 0;
  const document = {
    getElementById(id) { return elements[id] || (elements[id] = new (makeClass())()); },
    createElement(tag) {
      if (tag === 'iframe') { createdIframes++; return new Iframe(); }
      return new (makeClass())();
    },
    addEventListener() {},
  };
  const ctx = loadScript(path.join(root, 'chatbots.js'));
  const splitCtx = loadScript(path.join(root, 'splitscreen.js'), {
    document,
    chrome: undefined,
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
  elements.prompt.value = 'hello all';
  splitCtx.sendToAll();
  assert(messages.length === 2, 'message should be sent to each visible configured panel');
  assert(messages.every(m => m.type === 'AI_TRIO_TYPE' && m.text === 'hello all'), 'message payload should contain only type and text');
  console.log('PASS splitscreen panels');
})();
