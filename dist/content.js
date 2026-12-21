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

  window.addEventListener('message', event => {
    if (!event.data || event.data.type !== 'AI_TRIO_TYPE') return;
    const text = String(event.data.text || '');
    if (text) typeAndSend(text);
  });
}
