// AI Trio — generic content script for arbitrary configured websites.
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
    'a[aria-label*="new chat" i]',
    'button[aria-label*="new chat" i]',
    'a[title*="new chat" i]',
    'button[title*="new chat" i]',
    'a[data-testid*="new-chat" i]',
    'button[data-testid*="new-chat" i]',
    'a[href*="new" i]',
    'button',
  ];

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
    if (isEditable) setContentEditable(el, text);
    else setNativeValue(el, text);

    // Let React/Vue-style editors enable their send button after input.
    await sleep(350);

    if (await clickSendOrSubmit(el)) return true;
    pressEnter(el);
    return true;
  }

  let pageRecognition = null;
  let pageVoiceActive = false;

  function startPageVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return false;
    if (pageVoiceActive) {
      try { pageRecognition.stop(); } catch (e) {}
      pageVoiceActive = false;
      return true;
    }
    pageRecognition = new SpeechRecognition();
    pageRecognition.lang = 'zh-CN';
    pageRecognition.continuous = true;
    pageRecognition.interimResults = false;
    pageRecognition.onresult = event => {
      const el = pickInput();
      if (!el) return;
      let text = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) text += event.results[i][0].transcript;
      }
      if (!text) return;
      const isEditable = el.isContentEditable || el.getAttribute('contenteditable') === 'true';
      if (isEditable) pasteTextIntoEditable(el, text);
      else setNativeValue(el, String(el.value || '') + text);
    };
    pageRecognition.onerror = () => { pageVoiceActive = false; };
    pageRecognition.onend = () => { pageVoiceActive = false; };
    pageVoiceActive = true;
    try { pageRecognition.start(); } catch (e) { pageVoiceActive = false; return false; }
    return true;
  }

  function isNewChatButton(el) {
    if (!canClick(el)) return false;
    const text = ((el.innerText || el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '')).toLowerCase();
    return text.includes('new chat') || text.includes('new conversation') || text.includes('新建会话') || text.includes('新会话') || text.includes('新聊天');
  }

  async function startNewChat() {
    const candidates = collect(NEW_CHAT_SELECTORS, canClick);
    const exact = candidates.find(isNewChatButton);
    if (exact) {
      exact.click();
      return true;
    }
    // Last resort: reload the current page; many sites open a fresh chat on root reload.
    try { location.reload(); return true; } catch (e) {}
    return false;
  }

  window.addEventListener('message', async event => {
    if (!event.data) return;
    if (event.data.type === 'AI_TRIO_NEW_CHAT') {
      startNewChat();
      return;
    }
    if (event.data.type === 'AI_TRIO_VOICE') {
      startPageVoiceInput();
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
