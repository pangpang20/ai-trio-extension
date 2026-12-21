// AI Trio — generic content script for arbitrary configured websites.
if (!window.__aiTrioReady) {
  window.__aiTrioReady = true;

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  const INPUT_SELECTORS = [
    'textarea[placeholder*="message" i]',
    'textarea[placeholder*="prompt" i]',
    'textarea[placeholder*="ask" i]',
    'textarea[aria-label*="message" i]',
    'textarea[aria-label*="prompt" i]',
    'input[type="text"][placeholder*="message" i]',
    'input[type="text"][placeholder*="prompt" i]',
    'input[type="text"][aria-label*="message" i]',
    'input[type="text"]',
    'input:not([type])',
    'textarea',
    'div[contenteditable="true"][role="textbox"]',
    'div[contenteditable="true"]',
    '[contenteditable="true"]',
  ];

  const SEND_SELECTORS = [
    'button[aria-label*="send" i]',
    'button[title*="send" i]',
    'button[data-testid*="send" i]',
    'button[type="submit"]',
    'input[type="submit"]',
  ];

  function findEl(selectors) {
    for (const selector of selectors) {
      try {
        const el = document.querySelector(selector);
        if (el && !el.disabled && el.getAttribute('aria-hidden') !== 'true') return el;
      } catch (e) {}
    }
    return null;
  }

  async function waitForEl(selectors, timeout = 8000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const el = findEl(selectors);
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
    el.focus();
    el.innerHTML = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    try {
      const ok = document.execCommand('insertText', false, text);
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

  async function findSendButton() {
    const immediate = findEl(SEND_SELECTORS);
    if (immediate) return immediate;
    const deadline = Date.now() + 1200;
    while (Date.now() < deadline) {
      await sleep(200);
      const button = findEl(SEND_SELECTORS);
      if (button) return button;
    }
    return null;
  }

  async function typeAndSend(text) {
    const el = await waitForEl(INPUT_SELECTORS);
    if (!el) return false;

    el.focus();
    await sleep(30);

    const isEditable = el.isContentEditable || el.getAttribute('contenteditable') === 'true';
    if (isEditable) setContentEditable(el, text);
    else setNativeValue(el, text);

    await sleep(60);
    const button = await findSendButton();
    if (button) {
      button.click();
      return true;
    }

    el.focus();
    el.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true,
    }));
    return true;
  }

  window.addEventListener('message', event => {
    if (!event.data || event.data.type !== 'AI_TRIO_TYPE') return;
    const text = String(event.data.text || '');
    if (text) typeAndSend(text);
  });
}
