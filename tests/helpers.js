'use strict';
const fs = require('fs');
const vm = require('vm');

function loadScript(file, extra = {}) {
  const context = {
    console,
    setTimeout,
    clearTimeout,
    Chrome: undefined,
    ...extra,
  };
  context.globalThis = context;
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
  return context;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

module.exports = { loadScript, assert };
