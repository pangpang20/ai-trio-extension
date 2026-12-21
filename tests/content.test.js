'use strict';
const { loadScript, assert } = require('./helpers');
const path = require('path');

const file = path.join(__dirname, '..', 'ai-trio-extension', 'content.js');

function harness({ selectors, buttonDisabled = false, tagName = 'TEXTAREA' }) {
  const listeners = {};
  const input = {
    value: '',
    textContent: '',
    tagName,
    id: '',
    disabled: false,
    isContentEditable: tagName === 'DIV',
    focus() {},
    getAttribute() { return null; },
    getClientRects() { return [{}]; },
    dispatchEvent() {},
    closest() { return null; },
  };
  const button = {
    clicked: 0,
    click() { this.clicked++; },
    disabled: buttonDisabled,
    getAttribute() { return buttonDisabled ? 'true' : null; },
    getClientRects() { return [{}]; },
  };
  const document = {
    querySelector(sel) {
      if (selectors.input.some(s => sel === s)) return input;
      if (selectors.send.some(s => sel === s)) return button;
      return null;
    },
    querySelectorAll(sel) {
      const el = document.querySelector(sel);
      return el ? [el] : [];
    },
    execCommand() { return false; },
    addEventListener() {},
  };
  const ctx = loadScript(file, {
    document,
    addEventListener(type, handler) { listeners[type] = handler; },
    InputEvent: class {},
    Event: class {},
    KeyboardEvent: class {},
  });
  return { input, button, listeners };
}

(async () => {
  {
    const h = harness({
      selectors: {
        input: ['textarea[placeholder*="message" i]'],
        send: ['button[aria-label*="send" i]'],
      },
    });
    await h.listeners.message({ data: { type: 'AI_TRIO_TYPE', text: 'hello' } });
    await new Promise(r => setTimeout(r, 700));
    assert(h.input.value === 'hello', 'generic textarea should receive text');
    assert(h.button.clicked === 1, 'generic send button should be clicked');
  }
  {
    const h = harness({
      selectors: {
        input: ['div#prompt-textarea[contenteditable="true"]'],
        send: ['button[data-testid="send-button"]'],
      },
      tagName: 'DIV',
    });
    await h.listeners.message({ data: { type: 'AI_TRIO_TYPE', text: 'gpt prompt' } });
    await new Promise(r => setTimeout(r, 700));
    assert(h.input.innerText === 'gpt prompt', 'ChatGPT contenteditable should receive text');
    assert(h.button.clicked === 1, 'ChatGPT send button should be clicked');
  }
  console.log('PASS generic input');
})();
