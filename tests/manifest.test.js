'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..', 'ai-trio-extension');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const rules = JSON.parse(fs.readFileSync(path.join(root, 'rules.json'), 'utf8'));

assert.strictEqual(manifest.manifest_version, 3);
assert.deepStrictEqual(manifest.host_permissions, ['<all_urls>']);
assert.ok(manifest.permissions.includes('storage'));
assert.ok(manifest.content_scripts[0].matches.includes('<all_urls>'));
assert.strictEqual(manifest.content_scripts[0].exclude_matches, undefined);
assert.ok(!JSON.stringify(manifest).includes('chatgpt.com'));
assert.strictEqual(rules.length, 2);
assert.deepStrictEqual(rules.map(r => r.condition.urlFilter), ['http', 'https']);
console.log('PASS manifest/rules');
