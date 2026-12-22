'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

// The visible extension name must be consistent in source and loadable build.
for (const dir of ['ai-trio-extension', 'dist']) {
  const manifest = JSON.parse(read(dir + '/manifest.json'));
  assert.strictEqual(manifest.name, 'MultiPane', dir + ' manifest name should be MultiPane');
  assert.strictEqual(manifest.action.default_title, 'Open MultiPane', dir + ' toolbar title should be MultiPane');
  const html = read(dir + '/splitscreen.html');
  assert.ok(html.includes('<title>MultiPane</title>'), dir + ' page title should be MultiPane');
  assert.ok(html.includes('aria-label="MultiPane"'), dir + ' logo aria-label should be MultiPane');
  assert.ok(html.includes('class="logo-text">Multi<span>Pane</span>'), dir + ' logo text should be MultiPane');
  assert.ok(!html.includes('AI<span>Trio</span>'), dir + ' must not show the old logo');
  for (const f of ['background.js', 'chatbots.js', 'content.js', 'splitscreen.js']) {
    const js = read(dir + '/' + f);
    assert.ok(!js.includes('// AI Trio'), dir + '/' + f + ' should not contain old brand comment');
    assert.ok(!js.includes('[AI Trio]'), dir + '/' + f + ' should use MultiPane log prefix');
  }
  assert.strictEqual(read(dir + '/content.js'), read(dir === 'dist' ? 'ai-trio-extension/content.js' : 'dist/content.js'),
    'content.js must be synchronized between source and dist');
  assert.strictEqual(read(dir + '/splitscreen.js'), read(dir === 'dist' ? 'ai-trio-extension/splitscreen.js' : 'dist/splitscreen.js'),
    'splitscreen.js must be synchronized between source and dist');
}

// Visible logo text in every browser harness must match the new brand.
for (const f of ['ui-harness.html', 'screenshot-harness.html']) {
  const html = read('tests/' + f);
  assert.ok(!html.includes('AI<span>Trio</span>'), f + ' should not show the old logo');
  assert.ok(html.includes('MULTIPANE') || html.includes('Multi<span>Pane</span>') || html.includes('aria-label="MultiPane"'), f + ' should show MultiPane');
}

const rootReadme = read('README.md');
assert.ok(rootReadme.startsWith('# MultiPane —'), 'root README title should be MultiPane');
assert.ok(!rootReadme.includes('AI Trio'), 'root README should not mention the old brand');

// Internal protocol/storage keys stay unchanged so existing config is preserved.
const content = read('ai-trio-extension/content.js');
const split = read('ai-trio-extension/splitscreen.js');
const bots = read('ai-trio-extension/chatbots.js');
assert.ok(content.includes("event.data.type !== 'AI_TRIO_TYPE'"), 'legacy AI_TRIO_TYPE protocol must remain');
assert.ok(split.includes("'AI_TRIO_NEW_CHAT_RESULT'"), 'legacy new-chat result protocol must remain');
assert.ok(bots.includes("'aiTrioSlotCount', 'aiTrioSlots'"), 'legacy storage keys must remain');
assert.ok(split.includes('aiTrioInputbarPosition'), 'legacy composer position key must remain');
console.log('PASS brand rename');
