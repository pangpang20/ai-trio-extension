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
    parentElement: null,
    contains(el) { return el === this || this.children.some(child => child.contains && child.contains(el)); },
    setAttribute() {},
    closest(selector) { return selector === '.active-tab-item' && String(this.className).includes('active-tab-item') ? this : null; },
    appendChild(child) { child.parentElement = this; this.children.push(child); },
    removeChild(child) { this.children = this.children.filter(x => x !== child); },
    addEventListener(type, handler) { this.listeners[type] = handler; },
    querySelectorAll() { return []; },
    get firstChild() { return this.children[0] || null; },
    getBoundingClientRect() { return { left: 100, bottom: 750, width: 720, height: 100 }; },
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
  };
}

(async () => {
  global.window = { innerWidth: 1200, innerHeight: 800 };
  const root = path.join(__dirname, '..', 'ai-trio-extension');
  const elements = {};
  ['toggles','reloads','panels','config-btn','config-panel','config-rows','active-tabs','config-save','config-close','slot-count','prompt','toast','send-btn','attach-btn','input-handle','file-input','attachment-previews','inputbar'].forEach(id => {
    elements[id] = makeEl(id === 'prompt' ? 'textarea' : 'div');
    elements[id].id = id;
  });
  elements['slot-count'].value = '3';
  const messages = [];
  const document = {
    activeElement: null,
    getElementById(id) { return elements[id] || (elements[id] = makeEl()); },
    createElement(tag) {
      const el = makeEl(tag);
      if (tag === 'iframe') el.contentWindow = { postMessage(data) { messages.push(data); } };
      return el;
    },
    addEventListener() {},
    body: makeEl('body'),
  };
  const tabs = [{ title: 'Manus', url: 'https://manus.im/app' }];
  const ctx = loadScript(path.join(root, 'chatbots.js'));
  const splitCtx = loadScript(path.join(root, 'splitscreen.js'), {
    document,
    chrome: { tabs: { query: (_, cb) => cb(tabs) }, storage: { local: { get: (_, cb) => cb({}), set() {} } } },
    location: { reload() {} },
    File: class {},
    FileReader: class {},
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
    { id: 'slot1', name: 'Site 1', url: 'https://one.example', color: '#111' },
    { id: 'slot2', name: 'Site 2', url: '', color: '#222' },
    { id: 'slot3', name: 'Site 3', url: '', color: '#333' },
  ]);

  splitCtx.openConfig();
  // Real DOM querySelectorAll is absent in this harness; locate generated inputs by walking rows.
  const rows = elements['config-rows'].children;
  const targetInput = rows[1].children[1];
  targetInput.listeners.focus();
  document.activeElement = targetInput;

  const tabItem = elements['active-tabs'].children[0];
  elements['active-tabs'].listeners.mousedown({ target: tabItem, preventDefault() {} });
  elements['active-tabs'].listeners.click({ target: tabItem, preventDefault() {} });

  assert(rows[0].children[1].value === 'https://one.example', 'first slot should be unchanged');
  assert(rows[1].children[1].value === 'https://manus.im/app', 'focused slot should receive the selected tab URL');
  assert(rows[2].children[1].value === '', 'other empty slots should stay unchanged');
  console.log('PASS active tab target');
})();
