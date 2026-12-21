'use strict';
const { loadScript, assert } = require('./helpers');
const path = require('path');

const file = path.join(__dirname, '..', 'ai-trio-extension', 'content.js');

function createInputHarness(inputHtml, sendHtml) {
  const listeners = {};
  const input = { value: '', focus() {}, dispatchEvent() {}, getAttribute: () => null, disabled: false };
  const button = { clicked: 0, click() { this.clicked++; }, disabled: false, getAttribute: () => null };
  const document = {
    querySelector(sel) {
      if (sel.includes('textarea')) return input;
      if (sel.includes('button')) return button;
      if (sel.includes('contenteditable')) return null;
      return null;
    },
    addEventListener() {},
  };
  const ctx = loadScript(file, {
    document,
    addEventListener(type, handler) { listeners[type] = handler; },
    InputEvent: class {},
    Event: class {},
    KeyboardEvent: class {},
  });
  return { ctx, input, button, listeners };
}

(async () => {
  const h = createInputHarness();
  await h.listeners.message({ data: { type: 'AI_TRIO_TYPE', text: 'hello' } });
  await new Promise(r => setTimeout(r, 700));
  assert(h.input.value === 'hello', 'text should be inserted into generic textarea');
  assert(h.button.clicked === 1, 'send button should be clicked');
  console.log('PASS generic input');
})();
