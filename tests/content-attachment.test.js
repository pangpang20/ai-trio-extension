'use strict';
const { loadScript, assert } = require('./helpers');
const path = require('path');

(async () => {
  const file = path.join(__dirname, '..', 'ai-trio-extension', 'content.js');
  const listeners = {};
  const fileInput = {
    tagName: 'INPUT',
    type: 'file',
    files: null,
    disabled: false,
    getAttribute() { return null; },
    getClientRects() { return [{}]; },
    dispatchEvent(type) { this.lastEvent = type; },
  };
  const document = {
    querySelector(sel) { return sel === 'input[type="file"][multiple]' ? fileInput : null; },
    querySelectorAll(sel) { const el = document.querySelector(sel); return el ? [el] : []; },
    addEventListener() {},
  };
  const ctx = loadScript(file, {
    document,
    addEventListener(type, handler) { listeners[type] = handler; },
    File: class { constructor(parts, name, opts) { this.parts = parts; this.name = name; this.type = opts.type; } },
    DataTransfer: class {
      constructor() { this.items = { add: file => { this.files = [file]; } }; }
    },
    FileReader: class {},
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    Uint8Array,
    InputEvent: class {},
    Event: class { constructor(type) { this.type = type; } },
    KeyboardEvent: class {},
    ClipboardEvent: class {},
  });
  const dataUrl = 'data:image/png;base64,' + Buffer.from('png').toString('base64');
  await listeners.message({ data: { type: 'AI_TRIO_TYPE', text: '', attachments: [{ name: 'a.png', type: 'image/png', dataUrl }] } });
  await new Promise(r => setTimeout(r, 700));
  assert(fileInput.files && fileInput.files.length === 1, 'PDF document should be set on page file input');
  console.log('PASS content attachment');
})();
