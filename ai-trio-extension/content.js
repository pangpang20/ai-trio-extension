// MultiPane — generic content script for arbitrary configured websites.
if (!window.__aiTrioReady) {
  window.__aiTrioReady = true;

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  const INPUT_SELECTORS = [
    'div#prompt-textarea[contenteditable="true"]',
    '#prompt-textarea',
    'textarea#prompt-textarea',
    'textarea[placeholder*="message" i]',
    'textarea[placeholder*="ask" i]',
    'textarea[placeholder*="prompt" i]',
    'textarea[placeholder*="type" i]',
    'textarea[aria-label*="message" i]',
    'textarea[aria-label*="ask" i]',
    'textarea[aria-label*="prompt" i]',
    'input[type="text"][placeholder*="message" i]',
    'input[type="text"][placeholder*="prompt" i]',
    'input[type="text"][placeholder*="ask" i]',
    'input[type="text"][aria-label*="message" i]',
    'textarea',
    'input[type="text"]',
    'input:not([type])',
    'div[contenteditable="true"][role="textbox"]',
    'div[contenteditable="true"]',
    '[contenteditable="true"]',
  ];

  const NEW_CHAT_SELECTORS = [
    '[data-testid*="new-chat" i]',
    '[data-testid*="new_chat" i]',
    '[data-testid*="create-new-chat" i]',
    '[aria-label*="new chat" i]',
    '[title*="new chat" i]',
    '[aria-label*="新建对话" i]',
    '[aria-label*="新建会话" i]',
    '[title*="新建对话" i]',
    '[title*="新建会话" i]',
    'a[href="/"]',
    'a[href="/new" i]',
    'a[href*="/new-chat" i]',
    'a[href*="/chat/new" i]',
    'a[href*="new" i]',
    'button',
    '[role="button"]',
  ];

  const FRESH_CHAT_LINK_SELECTORS = ['a[href="/"]', 'a[href="/new" i]', 'a[href*="/chat/new" i]'];

  let lastInjectedText = '';

  const SEND_SELECTORS = [
    'button[data-testid="send-button"]',
    'button[aria-label="Send prompt"]',
    'button[aria-label="Send message"]',
    'button[aria-label*="send" i]',
    'button[aria-label*="ask" i]',
    'button[aria-label*="submit" i]',
    'button[aria-label*="post" i]',
    'button[title*="send" i]',
    'button[data-testid*="send" i]',
    'button[data-testid*="submit" i]',
    'button[type="submit"]',
    'input[type="submit"]',
    '[role="button"][aria-label*="send" i]',
    '[role="button"][aria-label*="ask" i]',
    '[role="button"][data-testid*="send" i]',
  ];

  function isVisible(el) {
    if (!el || el.disabled) return false;
    if (el.getAttribute && el.getAttribute('aria-hidden') === 'true') return false;
    if (el.getClientRects && el.getClientRects().length === 0) return false;
    return true;
  }

  function canClick(el) {
    return isVisible(el) && (!el.getAttribute || el.getAttribute('aria-disabled') !== 'true');
  }

  function collect(selectors, predicate = isVisible) {
    const seen = new Set();
    const found = [];
    for (const selector of selectors) {
      try {
        const nodes = document.querySelectorAll
          ? document.querySelectorAll(selector)
          : [document.querySelector(selector)];
        nodes.forEach(el => {
          if (!seen.has(el) && predicate(el)) {
            seen.add(el);
            found.push(el);
          }
        });
      } catch (e) {}
    }
    return found;
  }

  function inputScore(el) {
    let score = 0;
    const id = (el.id || '').toLowerCase();
    const placeholder = (el.getAttribute('placeholder') || '').toLowerCase();
    const label = (el.getAttribute('aria-label') || '').toLowerCase();
    if (id.includes('prompt-textarea')) score += 100;
    if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') score += 40;
    if (placeholder.includes('ask')) score += 30;
    if (placeholder.includes('message') || label.includes('message')) score += 25;
    if (placeholder.includes('prompt') || label.includes('prompt')) score += 25;
    if (el.tagName === 'TEXTAREA') score += 10;
    return score;
  }

  function pickInput() {
    const all = collect(INPUT_SELECTORS);
    if (!all.length) return null;
    all.sort((a, b) => inputScore(b) - inputScore(a));
    return all[0];
  }

  async function waitForInput(timeout = 8000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const el = pickInput();
      if (el) return el;
      await sleep(200);
    }
    return null;
  }

  function setNativeValue(el, text) {
    const proto = Object.getPrototypeOf(el);
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, text);
    else el.value = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function setContentEditable(el, text) {
    try { el.focus({ preventScroll: true }); } catch (e) {}
    el.innerHTML = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    try {
      const ok = document.execCommand && document.execCommand('insertText', false, text);
      if (!ok || !el.textContent.trim()) throw new Error('insertText failed');
    } catch (e) {
      el.innerText = text;
      el.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        data: text,
        inputType: 'insertText',
      }));
    }
  }

  function pressEnter(el) {
    try { el.focus({ preventScroll: true }); } catch (e) {}
    const options = {
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true,
    };
    el.dispatchEvent(new KeyboardEvent('keydown', options));
    el.dispatchEvent(new KeyboardEvent('keypress', options));
    el.dispatchEvent(new KeyboardEvent('keyup', options));
  }

  async function clickSendOrSubmit(el) {
    const buttons = collect(SEND_SELECTORS, canClick);
    if (buttons.length) {
      buttons[0].click();
      return true;
    }
    const form = el.closest && el.closest('form');
    if (form) {
      if (form.requestSubmit) form.requestSubmit();
      else form.submit();
      return true;
    }
    return false;
  }

  function dataUrlToFile(dataUrl, name, type) {
    const parts = String(dataUrl || '').split(',');
    if (parts.length < 2) return null;
    const meta = parts[0];
    const mimeMatch = meta.match(/^data:([^;]+);base64$/i);
    const mime = mimeMatch ? mimeMatch[1] : (type || 'application/octet-stream');
    const binary = atob(parts[1] || '');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new File([bytes], name || ('pasted-' + Date.now()), { type: mime });
  }

  function setNativeFiles(el, files) {
    if (!el || !files || !files.length) return;
    try {
      const dt = new DataTransfer();
      files.forEach(file => dt.items.add(file));
      el.files = dt.files;
    } catch (e) {
      try {
        Object.defineProperty(el, 'files', { value: files, configurable: true });
      } catch (e2) {}
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function pasteTextIntoEditable(el, text) {
    try { el.focus({ preventScroll: true }); } catch (e) {}
    const ok = document.execCommand && document.execCommand('insertText', false, text);
    if (!ok || !el.textContent.trim()) {
      el.innerText = (el.innerText || '') + text;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    }
  }

  async function deliverAttachments(attachments) {
    const files = (attachments || [])
      .map(item => item && item.dataUrl ? dataUrlToFile(item.dataUrl, item.name, item.type) : null)
      .filter(Boolean);
    if (!files.length) return false;

    // Prefer a real file input on the page.
    const fileInput = document.querySelector('input[type="file"][multiple]') || document.querySelector('input[type="file"]');
    if (fileInput) {
      setNativeFiles(fileInput, files);
      return true;
    }

    // Fall back to a paste event with files, which many modern editors support.
    const target = pickInput() || document.body;
    try { target.focus({ preventScroll: true }); } catch (e) {}
    let dt = null;
    try { dt = new DataTransfer(); } catch (e) {}
    if (dt) {
      files.forEach(file => dt.items.add(file));
      target.dispatchEvent(new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      }));
      return true;
    }
    return false;
  }

  async function typeAndSend(text) {
    const el = await waitForInput();
    if (!el) return false;

    try { el.focus({ preventScroll: true }); } catch (e) {}
    await sleep(80);

    const isEditable = el.isContentEditable || el.getAttribute('contenteditable') === 'true';
    lastInjectedText = String(text);
    if (isEditable) setContentEditable(el, text);
    else setNativeValue(el, text);

    // Let React/Vue-style editors enable their send button after input.
    await sleep(350);

    if (await clickSendOrSubmit(el)) return true;
    pressEnter(el);
    return true;
  }

  function isNewChatButton(el) {
    if (!canClick(el)) return false;
    const attr = name => (el.getAttribute ? (el.getAttribute(name) || '') : '').toLowerCase();
    const text = ((el.innerText || el.textContent || '') + ' ' + attr('aria-label') + ' ' + attr('title')
      + ' ' + attr('data-testid') + ' ' + (el.id || '') + ' ' + attr('href')).toLowerCase();
    // Do not confuse "create new X" controls or composer actions with a new-chat control.
    if (/(new[-_ ]?(project|folder|file|tab|window|space)|新建项目|新建文件|新建文件夹|新建标签|新建空间|send|submit|stop generating|voice|attach|upload|发送|提交|停止)/.test(text)) return false;
    const keywords = [
      'new chat', 'new-chat', 'new_chat', 'new conversation', 'new-conversation', 'new session',
      'create-new-chat', 'create new chat', 'start new', '新建会话', '新会话', '新建对话', '新对话',
      '开启新对话', '开启新会话', '新建聊天', '新聊天', '发起新对话', '清空对话',
    ];
    if (keywords.some(keyword => text.includes(keyword))) return true;
    const href = attr('href');
    if (href === '/new') return true;
    const path = href.split('?')[0].split('#')[0];
    const parts = path.split('/').filter(Boolean);
    if (/^https?:$/i.test(parts[0]) && parts.length > 1) parts.splice(0, 2);
    const tail = parts.join('/').toLowerCase();
    return ['new', 'chat/new', 'new-chat'].includes(tail);
  }

  function readInputValue(el) {
    if (!el) return '';
    const isEditable = el.isContentEditable || el.getAttribute('contenteditable') === 'true';
    return String(isEditable ? (el.innerText || el.textContent || '') : (el.value || ''));
  }

  // Clear a restored draft so a new chat really starts with an empty composer.
  // selectAll + delete goes through the editor's native beforeinput/input path so
  // React/ProseMirror style editors also drop their internal state.
  function clearInput(el) {
    try { el.focus({ preventScroll: true }); } catch (e) {}
    const isEditable = el.isContentEditable || el.getAttribute('contenteditable') === 'true';
    if (isEditable) {
      try {
        if (document.execCommand) {
          document.execCommand('selectAll');
          document.execCommand('delete');
        }
      } catch (e) {}
      if ((el.innerText || el.textContent || '').trim()) {
        el.innerHTML = '';
        el.textContent = '';
      }
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContent', data: null }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      setNativeValue(el, '');
    }
  }

  async function clearStaleDraft() {
    let previous = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      await sleep(attempt === 0 ? 300 : 200);
      const el = pickInput();
      const value = readInputValue(el);
      if (!value.trim()) return true;
      // A stable non-empty value right after the new-chat action is a draft
      // restored by the site (e.g. chatgpt.com keeps the composer text).
      // Two identical samples avoid deleting text the user is actively typing.
      const stable = previous !== null && value === previous;
      const injected = lastInjectedText && value.trim() === lastInjectedText.trim();
      const stale = stable || injected;
      previous = value;
      if (stale && el) {
        clearInput(el);
        if (!readInputValue(el).trim()) return true;
      }
    }
    return !readInputValue(pickInput()).trim();
  }

  // In the split screen, the panel's primary frame has the extension page as
  // both parent and top. A nested site frame must not navigate the whole panel.
  function isPrimaryFrame() {
    if (!window.parent || window.parent === window) return true;
    if (window.top && window.parent === window.top) return true;
    try {
      return !window.parent.location.href;
    } catch (e) {
      return true;
    }
  }

  function markPendingNewChat() {
    try { sessionStorage.setItem('__aiTrioNewChatPending', String(Date.now())); } catch (e) {}
  }

  function consumePendingNewChat() {
    let stamp = 0;
    try {
      stamp = Number(sessionStorage.getItem('__aiTrioNewChatPending') || 0);
      if (stamp) sessionStorage.removeItem('__aiTrioNewChatPending');
    } catch (e) { return; }
    if (!stamp || Date.now() - stamp > 30000) return;
    // Navigation destroys the previous document, so clean the draft restored by
    // the newly loaded page here.
    clearStaleDraft().then(ok => console.log('[MultiPane] post-navigation draft cleared=' + ok));
  }

  // Reloading a conversation URL keeps the same conversation on most chat sites.
  // Prefer the site's root / new-chat link, then navigate to the origin root.
  function openFreshChatByNavigation() {
    if (!isPrimaryFrame()) return false;
    try {
      const rootLink = collect(FRESH_CHAT_LINK_SELECTORS, canClick)[0];
      let navigated = false;
      if (rootLink) { rootLink.click(); navigated = true; }
      else {
        const url = new URL(location.href);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
        const root = url.origin + '/';
        if (url.pathname === '/' || location.href === root) location.reload();
        else location.assign(root);
        navigated = true;
      }
      if (navigated) markPendingNewChat();
      return true;
    } catch (e) {
      try { location.reload(); return true; } catch (e2) {}
      return false;
    }
  }

  function reportNewChatResult(ok, method) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'AI_TRIO_NEW_CHAT_RESULT', ok, method }, '*');
      }
    } catch (e) {}
    console.log('[MultiPane] new chat result ok=' + ok + ' method=' + method);
  }

  async function startNewChat() {
    const candidates = collect(NEW_CHAT_SELECTORS, canClick);
    const exact = candidates.find(isNewChatButton);
    let ok = false;
    let method = 'none';
    if (exact) {
      exact.click();
      ok = true;
      method = 'button';
    } else if (openFreshChatByNavigation()) {
      ok = true;
      method = 'navigate';
    }
    if (ok) {
      reportNewChatResult(true, method);
      const draftCleared = await clearStaleDraft();
      console.log('[MultiPane] new chat draft cleared=' + draftCleared + ' method=' + method);
    } else {
      reportNewChatResult(false, method);
    }
    return ok;
  }

  consumePendingNewChat();

  window.addEventListener('message', async event => {
    if (!event.data) return;
    if (event.data.type === 'AI_TRIO_NEW_CHAT') {
      startNewChat();
      return;
    }
    if (event.data.type !== 'AI_TRIO_TYPE') return;
    const text = String(event.data.text || '');
    const attachments = Array.isArray(event.data.attachments) ? event.data.attachments : [];
    // Attachments must be attached before the send button is activated.
    if (attachments.length) {
      await deliverAttachments(attachments);
      await sleep(600);
    }
    if (text) await typeAndSend(text);
  });
}
