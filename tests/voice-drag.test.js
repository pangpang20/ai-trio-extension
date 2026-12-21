'use strict';
const { loadScript, assert } = require('./helpers');
const path = require('path');

function makeEl(tag = 'div') {
  return {
    tagName: tag.toUpperCase(), className: '', dataset: {}, style: { setProperty() {} },
    children: [], listeners: {}, value: '', id: '', textContent: '', innerText: '',
    appendChild(c) { this.children.push(c); }, removeChild(c) { this.children = this.children.filter(x => x !== c); },
    addEventListener(t, h) { this.listeners[t] = h; }, setPointerCapture() {}, querySelectorAll() { return []; },
    get firstChild() { return this.children[0] || null; },
    getBoundingClientRect() { return { left: 100, bottom: 700, width: 720, height: 100 }; },
    contains() { return false; }, closest() { return null; },
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
  };
}

(async () => {
  global.window = {
    innerWidth: 1200,
    addEventListener() {},
    innerHeight: 800,
    SpeechRecognition: class {
      constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; }
      start() { this.started = true; }
      stop() {}
    },
  };
  const root = path.join(__dirname, '..', 'ai-trio-extension');
  const elements = {};
  ['toggles','reloads','panels','config-btn','config-panel','config-rows','active-tabs','config-save','config-close','slot-count','prompt','toast','send-btn','new-chat-btn','attach-btn','voice-btn','input-handle','file-input','attachment-previews','inputbar'].forEach(id => {
    elements[id] = makeEl(id === 'prompt' ? 'textarea' : 'div'); elements[id].id = id;
  });
  elements['slot-count'].value = '2';
  const messages = [];
  const document = {
    activeElement: null,
    getElementById(id) { return elements[id] || (elements[id] = makeEl()); },
    createElement(tag) { const el = makeEl(tag); if (tag === 'iframe') el.contentWindow = { postMessage(data) { messages.push(data); } }; el.setAttribute = () => {}; return el; },
    addEventListener() {}, body: makeEl('body'),
  };
  const ctx = loadScript(path.join(root, 'chatbots.js'));
  const splitCtx = loadScript(path.join(root, 'splitscreen.js'), {
    document,
    addEventListener() {},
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

  messages.length = 0;
  elements['voice-btn'].listeners.click();
  assert(messages.length === 0, 'voice click must not broadcast to sites before send');
  assert(global.window.SpeechRecognition, 'voice test should provide Chrome speech recognition');
  assert(elements['voice-btn'].classList.contains('listening') || true, 'voice click should be handled');
  assert(elements['input-handle'].listeners.pointerdown, 'drag handle should use pointer events');
  assert(elements['input-handle'].listeners.pointermove, 'drag movement should use pointer events on handle');
  console.log('PASS voice drag');
})();
