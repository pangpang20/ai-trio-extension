'use strict';
const { loadScript, assert } = require('./helpers');
const path = require('path');

const file = path.join(__dirname, '..', 'ai-trio-extension', 'content.js');
const realSetTimeout = setTimeout;

function makeEl(tag, attrs = {}, text = '') {
  return {
    tagName: tag.toUpperCase(),
    id: attrs.id || '',
    attrs,
    innerText: text,
    textContent: text,
    isContentEditable: false,
    disabled: false,
    focus() {},
    closest() { return null; },
    getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null; },
    getClientRects() { return [{}]; },
    dispatchEvent() {},
    matches(selector) {
      const m = selector.match(/^([a-z]*)\[([^=*]+)\*="([^"]+)" i\]$/);
      if (m) {
        const tagOk = !m[1] || this.tagName === m[1].toUpperCase();
        const value = String(this.getAttribute(m[2]) || '').toLowerCase();
        return tagOk && value.includes(m[3].toLowerCase());
      }
      const exact = selector.match(/^([a-z]*)\[([^=]+)="([^"]+)"\]$/);
      if (exact) {
        const tagOk = !exact[1] || this.tagName === exact[1].toUpperCase();
        return tagOk && this.getAttribute(exact[2]) === exact[3];
      }
      if (selector === 'button' || selector === 'a' || selector === 'textarea') return this.tagName === selector.toUpperCase();
      if (selector === '[role="button"]') return this.getAttribute('role') === 'button';
      return false;
    },
    click() { this.clicked = (this.clicked || 0) + 1; },
  };
}

function harness({ elements = [], href = 'https://chat.example/c/old-conversation', nested = false, draft = '', pendingNewChat = 0 } = {}) {
  const listeners = {};
  const results = [];
  const input = makeEl('textarea', { id: 'prompt-textarea', placeholder: 'Message' });
  input.value = draft;
  const all = [input, ...elements];
  const document = {
    querySelectorAll(selector) { return all.filter(el => el.matches && el.matches(selector)); },
    querySelector(selector) { return all.find(el => el.matches && el.matches(selector)) || null; },
    execCommand() { return true; },
    addEventListener() {},
  };
  const navigation = { assign: [], reload: 0 };
  const sessionStorage = { store: pendingNewChat ? { __aiTrioNewChatPending: String(Date.now()) } : {},
    getItem(k) { return this.store[k] || null; },
    setItem(k, v) { this.store[k] = String(v); },
    removeItem(k) { delete this.store[k]; } };
  const parent = nested ? { location: { href: 'https://chat.example/' }, postMessage(data) { results.push(data); } } : { postMessage(data) { results.push(data); } };
  const location = {
    href,
    assign(url) { navigation.assign.push(url); },
    reload() { navigation.reload++; },
  };
  const ctx = loadScript(file, {
    addEventListener(type, handler) { listeners[type] = handler; },
    parent,
    document,
    location,
    sessionStorage,
    URL,
    setTimeout: (fn, ms) => realSetTimeout(fn, Math.min(ms, 5)),
    Event: class {},
    InputEvent: class {},
    KeyboardEvent: class {},
  });
  return { ctx, listeners, results, input, elements, navigation, parent, location, sessionStorage };
}

async function fire(h) {
  await h.listeners.message({ data: { type: 'AI_TRIO_NEW_CHAT' } });
  await new Promise(r => realSetTimeout(r, 80));
}

(async () => {
  // 1. Exact new-chat control (data-testid) must be clicked, not any button.
  {
    const send = makeEl('button', { 'aria-label': 'Send message' });
    const newChat = makeEl('button', { 'data-testid': 'new-chat-button', 'aria-label': 'New chat' }, '+');
    const h = harness({ elements: [send, newChat], draft: '上次复制的内容' });
    await fire(h);
    assert(newChat.clicked === 1, 'new chat control should be clicked');
    assert(send.clicked === undefined, 'send button must not be clicked');
    assert(h.results.length === 1 && h.results[0].type === 'AI_TRIO_NEW_CHAT_RESULT'
      && h.results[0].ok === true && h.results[0].method === 'button', 'success should be reported to the parent');
    assert(h.input.value === '', 'restored draft should be cleared after new chat');
    assert(h.navigation.reload === 0 && h.navigation.assign.length === 0, 'no navigation when button exists');
  }

  // 2. Chinese label and href based detection.
  {
    const cn = makeEl('a', { 'aria-label': '开启新对话', href: '/' });
    const h = harness({ elements: [cn] });
    await fire(h);
    assert(cn.clicked === 1, 'Chinese new-chat label should be detected');
  }
  {
    const link = makeEl('a', { href: '/new' });
    const h = harness({ elements: [link] });
    await fire(h);
    assert(link.clicked === 1, '/new link should be detected as new chat');
  }

  // 3. False positives must not be treated as new chat.
  {
    const project = makeEl('button', { 'aria-label': 'New project' });
    const h = harness({ elements: [project] });
    await fire(h);
    assert(project.clicked === undefined, 'new project button must be ignored');
  }

  // 4. Without a control, navigate to the site root instead of reloading the conversation URL.
  {
    const h = harness({ elements: [] });
    await fire(h);
    assert(h.navigation.assign.length === 1 && h.navigation.assign[0] === 'https://chat.example/',
      'should navigate to site root, got ' + JSON.stringify(h.navigation.assign));
    assert(h.navigation.reload === 0, 'must not reload a conversation URL');
    assert(h.results[0].ok === true && h.results[0].method === 'navigate', 'navigation result should be reported');
  }

  // 5. Root link is preferred over blind navigation, and root page may be reloaded.
  {
    const rootLink = makeEl('a', { href: '/' });
    const h = harness({ elements: [rootLink], href: 'https://chat.example/' });
    await fire(h);
    assert(rootLink.clicked === 1, 'root link should be clicked as the fresh-chat action');
    assert(h.navigation.reload === 0, 'root link should be preferred over reload');
  }
  {
    const h = harness({ href: 'https://chat.example/' });
    await fire(h);
    assert(h.navigation.reload === 1, 'root page should be reloaded when no link exists');
  }

  // 6. Nested site frames must not navigate or report a false success.
  {
    const h = harness({ nested: true });
    await fire(h);
    assert(h.navigation.assign.length === 0 && h.navigation.reload === 0, 'nested frame must not navigate');
    assert(h.results[0].ok === false, 'nested frame should report failure');
  }

  // 7. A draft pasted/copied into the site's own editor is also cleared.
  {
    const newChat = makeEl('button', { 'data-testid': 'new-chat' });
    const h = harness({ elements: [newChat], draft: '上次复制的内容' });
    await h.listeners.message({ data: { type: 'AI_TRIO_TYPE', text: '注入的文本' } });
    await new Promise(r => realSetTimeout(r, 50));
    h.input.value = '上次复制的内容';
    await fire(h);
    assert(h.input.value === '', 'previously copied draft in site editor should be cleared');
  }

  // 8. Navigation marks the pending new chat for the newly loaded document.
  {
    const h = harness({ elements: [] });
    await fire(h);
    assert(h.sessionStorage.getItem('__aiTrioNewChatPending') !== null, 'navigation should leave a pending marker');
  }
  {
    const h = harness({ elements: [], draft: '上次复制的内容' });
    await fire(h);
    assert(h.navigation.assign.length === 1, 'should navigate to site root');
    assert(h.sessionStorage.getItem('__aiTrioNewChatPending') !== null, 'root link navigation should leave a pending marker');
  }

  // 9. The new document consumes the marker and clears its restored draft.
  {
    const h = harness({ pendingNewChat: 1, draft: '上次复制的内容' });
    await new Promise(r => realSetTimeout(r, 80));
    assert(h.sessionStorage.getItem('__aiTrioNewChatPending') === null, 'pending marker should be consumed');
    assert(h.input.value === '', 'restored draft on the new page should be cleared');
  }

  // 10. Results are reported through the cross-origin frame parent.
  {
    const newChat = makeEl('button', { 'data-testid': 'new-chat' });
    const h = harness({ elements: [newChat] });
    await fire(h);
    assert(h.parent.postMessage !== undefined, 'parent postMessage is available');
    assert(h.results.length === 1 && h.results[0].ok === true, 'result should be sent to parent');
  }

  console.log('PASS new chat content');
})().catch(err => { console.error('FAIL new chat content:', err); process.exit(1); });
