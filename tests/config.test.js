'use strict';
const { loadScript, assert } = require('./helpers');
const path = require('path');

const file = path.join(__dirname, '..', 'ai-trio-extension', 'chatbots.js');
const ctx = loadScript(file);

assert(ctx.createSlots(2).length === 2, 'min slot count should be 2');
assert(ctx.createSlots(5).length === 5, 'max slot count should be 5');
assert(ctx.normalizeSlotCount(1) === 2, 'count below range should clamp to 2');
assert(ctx.normalizeSlotCount(9) === 5, 'count above range should clamp to 5');
assert(ctx.normalizeSlotCount('3') === 3, 'numeric string should be accepted');
assert(ctx.normalizeUrl('example.com') === 'https://example.com', 'bare host should get https');

let stored = null;
const chromeCtx = loadScript(file, {
  chrome: {
    storage: {
      local: {
        get: (keys, cb) => cb({ aiTrioSlotCount: 2, aiTrioSlots: [] }),
        set: value => { stored = value; },
      },
    },
  },
});
let received = null;
chromeCtx.window.__aiTrioSlotsCallback = slots => { received = slots; };
chromeCtx.loadSlots();
assert(received && received.length === 2, 'stored slot count should be honored');
chromeCtx.saveSlots(received, 2);
assert(stored && stored.aiTrioSlotCount === 2, 'slot count should persist');

console.log('PASS config slots');
