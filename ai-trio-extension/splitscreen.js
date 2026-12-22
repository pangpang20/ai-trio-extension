// ── DOM refs ──────────────────────────────────────────────────────────────────
const togglesEl = document.getElementById('toggles');
const reloadsEl = document.getElementById('reloads');
const panelsEl = document.getElementById('panels');
const configBtn = document.getElementById('config-btn');
const inputbar = document.getElementById('inputbar');
const configPanel = document.getElementById('config-panel');
const configBackdrop = document.getElementById('config-backdrop');
const configRows = document.getElementById('config-rows');
const activeTabsEl = document.getElementById('active-tabs');
const configSave = document.getElementById('config-save');
const configClose = document.getElementById('config-close');
const slotCountEl = document.getElementById('slot-count');
const promptEl = document.getElementById('prompt');
const sendBtn = document.getElementById('send-btn');
const newChatBtn = document.getElementById('new-chat-btn');
const attachBtn = document.getElementById('attach-btn');
const inputHandle = document.getElementById('input-handle');
const fileInput = document.getElementById('file-input');
const attachmentPreviews = document.getElementById('attachment-previews');
const pendingAttachments = [];
const frames = {};
let bots = [];
let slotCount = DEFAULT_SLOT_COUNT;
let activeConfigInput = null;

function showToast(msg, type) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show' + (type ? ' ' + type : '');
  clearTimeout(t._t);
  t._t = setTimeout(() => { t.className = ''; }, 2500);
}

function markActiveConfigInput() {
  const rows = configRows.querySelectorAll('.config-row');
  rows.forEach(row => row.classList.remove('active'));
  if (activeConfigInput && activeConfigInput.parentElement) {
    activeConfigInput.parentElement.classList.add('active');
  }
}

function renderConfigRows() {
  if (configRows.firstChild) {
    while (configRows.firstChild) configRows.removeChild(configRows.firstChild);
  }
  bots.forEach(bot => {
    const row = document.createElement('div');
    row.className = 'config-row';

    const label = document.createElement('label');
    label.textContent = bot.name;
    label.htmlFor = 'config-' + bot.id;

    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'config-' + bot.id;
    input.dataset.id = bot.id;
    input.value = bot.url;
    input.placeholder = 'https://example.com';
    input.addEventListener('focus', () => {
      activeConfigInput = input;
      markActiveConfigInput();
    });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'config-clear-btn';
    clearBtn.textContent = '清空';
    clearBtn.title = 'Clear ' + bot.name;
    clearBtn.dataset.clearId = bot.id;
    clearBtn.addEventListener('click', () => {
      input.value = '';
      bot.url = '';
      input.focus();
    });

    row.appendChild(label);
    row.appendChild(input);
    row.appendChild(clearBtn);
    configRows.appendChild(row);
  });

  if (!activeConfigInput || !configRows.contains(activeConfigInput)) {
    activeConfigInput = null;
  }
  markActiveConfigInput();
}

function syncConfigRowCount(count) {
  const entries = [...configRows.querySelectorAll('input')].map(input => ({
    id: input.dataset.id,
    url: input.value.trim(),
  }));
  const source = entries.length ? entries : bots.map(bot => ({ id: bot.id, url: bot.url }));
  const safeCount = normalizeSlotCount(count);
  const base = createSlots(safeCount);
  bots = base.map(slot => {
    const saved = source.find(item => item.id === slot.id);
    return saved ? { ...slot, url: saved.url } : slot;
  });
  slotCount = safeCount;
  renderConfigRows();
}

function renderActiveTabs() {
  if (!activeTabsEl) return;
  activeTabsEl.innerHTML = '';
  if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.query) {
    activeTabsEl.textContent = 'Tab list is available when loaded as an extension.';
    return;
  }
  chrome.tabs.query({}, tabs => {
    const list = (tabs || []).filter(tab => tab.url && tab.url.indexOf('http') === 0);
    if (!list.length) {
      activeTabsEl.textContent = 'No active http(s) tabs found.';
      return;
    }
    list.forEach(tab => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'active-tab-item';
      item.dataset.url = tab.url;
      item.title = tab.url;
      const title = document.createElement('span');
      title.className = 'active-tab-title';
      title.textContent = tab.title || tab.url;
      const url = document.createElement('span');
      url.className = 'active-tab-url';
      url.textContent = tab.url;
      item.appendChild(title);
      item.appendChild(url);
      activeTabsEl.appendChild(item);
    });
  });
}

function isConfigInput(el) {
  return !!el && el.tagName === 'INPUT' && !!el.dataset && !!el.dataset.id;
}

function getTargetConfigInput() {
  const focused = document.activeElement;
  if (isConfigInput(focused)) return focused;
  if (isConfigInput(activeConfigInput)) return activeConfigInput;
  const inputs = configRows.querySelectorAll('input');
  return inputs.length ? inputs[0] : null;
}

// Keep the caret in the current Site input when clicking a tab from Active tabs.
activeTabsEl?.addEventListener('mousedown', e => {
  const item = e.target.closest && e.target.closest('.active-tab-item');
  if (item) e.preventDefault();
});

activeTabsEl?.addEventListener('click', e => {
  const item = e.target.closest && e.target.closest('.active-tab-item');
  if (!item) return;
  const target = getTargetConfigInput();
  if (!target) return;
  target.value = item.dataset.url;
  activeConfigInput = target;
  markActiveConfigInput();
  const bot = bots.find(b => b.id === target.dataset.id);
  if (bot) bot.url = item.dataset.url;
  showToast('✓ Selected tab added', 'ok');
});

function openConfig() {
  slotCountEl.value = String(slotCount);
  renderConfigRows();
  renderActiveTabs();
  configPanel?.classList.add('open');
  configBackdrop?.classList.add('open');
  configBtn?.classList.add('active');
  // Do not auto-focus: extension pages disallow focus without user activation.
  // The config button click itself is the user's activation.
  // setTimeout(() => configRows.querySelector('input')?.focus(), 50);
}

function closeConfig() {
  configPanel?.classList.remove('open');
  configBackdrop?.classList.remove('open');
  configBtn?.classList.remove('active');
}

function saveConfig() {
  const inputs = [...configRows.querySelectorAll('input')];
  bots = bots.map(bot => {
    const input = inputs.find(item => item.dataset.id === bot.id);
    return { ...bot, url: input ? input.value.trim() : bot.url };
  });
  slotCount = normalizeSlotCount(slotCountEl.value);
  bots = createSlots(slotCount).map(slot => {
    const saved = bots.find(bot => bot.id === slot.id);
    return saved ? { ...slot, url: saved.url } : slot;
  });
  saveSlots(bots, slotCount);
  closeConfig();
  showToast('✓ URLs saved — reloading panels', 'ok');
  location.reload();
}

configBtn?.addEventListener('click', () => {
  if (configPanel?.classList.contains('open')) closeConfig();
  else openConfig();
});
configBackdrop?.addEventListener('click', closeConfig);
configClose.addEventListener('click', closeConfig);
configSave.addEventListener('click', saveConfig);
slotCountEl.addEventListener('change', () => syncConfigRowCount(slotCountEl.value));


function buildPanels(slots) {
  bots = slots.map(slot => ({ ...slot, url: normalizeUrl(slot.url) }));
  const activeBots = bots.filter(bot => bot.url);

  if (!activeBots.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No website configured. Click ⚙ Config to enter 2-5 website URLs.';
    panelsEl.appendChild(empty);
    return;
  }

  activeBots.forEach((bot, i) => {
    const c = bot.color;
    const toggle = document.createElement('button');
    toggle.className = 'ptoggle active';
    toggle.dataset.id = bot.id;
    toggle.textContent = bot.name;
    toggle.style.setProperty('--c', c);
    togglesEl.appendChild(toggle);

    const reload = document.createElement('button');
    reload.className = 'reload-btn';
    reload.dataset.id = bot.id;
    reload.textContent = '↺ ' + bot.name;
    reloadsEl.appendChild(reload);

    const urlBtn = document.createElement('button');
    urlBtn.className = 'url-toggle-btn';
    urlBtn.dataset.id = bot.id;
    urlBtn.title = 'Navigate ' + bot.name + ' to URL';
    urlBtn.textContent = '⌁';
    reloadsEl.appendChild(urlBtn);

    if (i > 0) {
      const div = document.createElement('div');
      div.className = 'divider';
      div.dataset.leftId = activeBots[i - 1].id;
      div.dataset.rightId = bot.id;
      panelsEl.appendChild(div);
    }

    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.id = 'panel-' + bot.id;

    const urlbar = document.createElement('div');
    urlbar.className = 'panel-urlbar';
    urlbar.id = 'urlbar-' + bot.id;
    const urlInput = document.createElement('input');
    urlInput.type = 'text';
    urlInput.placeholder = 'Paste URL and press Enter…';
    urlInput.id = 'urlinput-' + bot.id;
    const goBtn = document.createElement('button');
    goBtn.className = 'go-btn';
    goBtn.textContent = 'Go';
    urlbar.appendChild(urlInput);
    urlbar.appendChild(goBtn);

    const loader = document.createElement('div');
    loader.className = 'loader';
    loader.id = 'loader-' + bot.id;
    loader.innerHTML =
      '<div class="spinner" style="border-top-color:' + c + '"></div>' +
      '<span class="loader-label">loading ' + bot.url + '…</span>';

    const iframe = document.createElement('iframe');
    iframe.id = 'frame-' + bot.id;
    iframe.src = bot.url;
    iframe.setAttribute('allow', 'clipboard-read; clipboard-write; microphone; storage-access');
    iframe.addEventListener('load', () => setTimeout(() => loader.classList.add('gone'), 600));

    panel.appendChild(urlbar);
    panel.appendChild(loader);
    panel.appendChild(iframe);
    panelsEl.appendChild(panel);
    frames[bot.id] = iframe;

    function navigate() {
      let url = urlInput.value.trim();
      if (!url) return;
      url = normalizeUrl(url);
      loader.classList.remove('gone');
      iframe.src = url;
      urlInput.value = '';
      urlbar.classList.remove('open');
      urlBtn.classList.remove('active');
    }
    goBtn.addEventListener('click', navigate);
    urlInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') navigate();
      if (e.key === 'Escape') { urlbar.classList.remove('open'); urlBtn.classList.remove('active'); }
    });
  });

  initDividers();
}


function reloadFrame(id) {
  const loader = document.getElementById('loader-' + id);
  loader.classList.remove('gone');
  const src = frames[id].src;
  frames[id].src = 'about:blank';
  setTimeout(() => { frames[id].src = src; }, 60);
}

reloadsEl.addEventListener('click', e => {
  const reloadBtn = e.target.closest('.reload-btn');
  if (reloadBtn) { reloadFrame(reloadBtn.dataset.id); return; }
  const urlBtn = e.target.closest('.url-toggle-btn');
  if (urlBtn) {
    const id = urlBtn.dataset.id;
    const urlbar = document.getElementById('urlbar-' + id);
    const input = document.getElementById('urlinput-' + id);
    const isOpen = urlbar.classList.toggle('open');
    urlBtn.classList.toggle('active', isOpen);
    if (isOpen) {
      // URL input focus is triggered by the click on the ⌁ button (user activation).
      input.focus();
    }
  }
});

togglesEl.addEventListener('click', e => {
  const btn = e.target.closest('.ptoggle');
  if (!btn) return;
  const panel = document.getElementById('panel-' + btn.dataset.id);
  const hide = !panel.classList.contains('hidden');
  panel.classList.toggle('hidden', hide);
  btn.classList.toggle('active', !hide);
});

function initDividers() {
  panelsEl.querySelectorAll('.divider').forEach(divider => {
    let dragging = false, startX = 0, leftStart = 0, rightStart = 0;
    let leftPanel = null, rightPanel = null;

    divider.addEventListener('mousedown', e => {
      e.preventDefault();
      dragging = true;
      startX = e.clientX;
      leftPanel = document.getElementById('panel-' + divider.dataset.leftId);
      rightPanel = document.getElementById('panel-' + divider.dataset.rightId);
      leftStart = leftPanel.getBoundingClientRect().width;
      rightStart = rightPanel.getBoundingClientRect().width;
      divider.classList.add('dragging');
      document.body.style.cursor = 'col-resize';
      panelsEl.querySelectorAll('iframe').forEach(f => f.style.pointerEvents = 'none');
    });

    document.addEventListener('mousemove', e => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      leftPanel.style.flex = '0 0 ' + Math.max(120, leftStart + dx) + 'px';
      rightPanel.style.flex = '0 0 ' + Math.max(120, rightStart - dx) + 'px';
    });

    document.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      divider.classList.remove('dragging');
      document.body.style.cursor = '';
      panelsEl.querySelectorAll('iframe').forEach(f => {
        f.style.pointerEvents = '';
        f.style.width = '99.9%';
        requestAnimationFrame(() => { f.style.width = '100%'; });
      });
    });
  });
}

function fileToAttachment(file) {
  if (!file) return null;
  if (!(file instanceof File)) return null;
  const attachment = {
    name: file.name || ('pasted-' + Date.now()),
    type: file.type || 'application/octet-stream',
    size: file.size,
    lastModified: file.lastModified,
    dataUrl: null,
  };
  const reader = new FileReader();
  reader.onload = () => {
    attachment.dataUrl = String(reader.result || '');
    renderAttachmentPreviews();
  };
  reader.readAsDataURL(file);
  return attachment;
}

function addFiles(files) {
  const list = Array.from(files || []);
  if (!list.length) return;
  list.forEach(file => {
    const attachment = fileToAttachment(file);
    if (attachment) pendingAttachments.push(attachment);
  });
  renderAttachmentPreviews();
  showToast('✓ Added ' + list.length + ' attachment' + (list.length > 1 ? 's' : ''), 'ok');
}

function renderAttachmentPreviews() {
  if (!attachmentPreviews) return;
  attachmentPreviews.innerHTML = '';
  pendingAttachments.forEach((attachment, index) => {
    const chip = document.createElement('span');
    chip.className = 'attachment-chip';
    if (attachment.type.startsWith('image/') && attachment.dataUrl) {
      const img = document.createElement('img');
      img.src = attachment.dataUrl;
      img.alt = attachment.name;
      chip.appendChild(img);
    } else {
      const icon = document.createElement('span');
      icon.className = 'attachment-icon';
      icon.textContent = '📎';
      chip.appendChild(icon);
    }
    const name = document.createElement('span');
    name.className = 'attachment-name';
    name.textContent = attachment.name;
    chip.appendChild(name);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'attachment-remove';
    remove.textContent = '×';
    remove.title = 'Remove ' + attachment.name;
    remove.addEventListener('click', () => {
      pendingAttachments.splice(index, 1);
      renderAttachmentPreviews();
    });
    chip.appendChild(remove);
    attachmentPreviews.appendChild(chip);
  });
}

function clearComposer() {
  promptEl.value = '';
  promptEl.style.height = 'auto';
  pendingAttachments.length = 0;
  renderAttachmentPreviews();
}

function sendToAll() {
  const text = promptEl.value;
  if (!text.trim() && !pendingAttachments.length) return;
  const attachments = pendingAttachments.map(item => ({ ...item }));
  clearComposer();
  let sent = 0;
  bots.forEach(bot => {
    if (!bot.url) return;
    const panel = document.getElementById('panel-' + bot.id);
    if (panel.classList.contains('hidden')) return;
    frames[bot.id].contentWindow.postMessage(
      { type: 'AI_TRIO_TYPE', text, attachments }, '*'
    );
    sent++;
  });
  if (sent > 0) showToast('✓ Sent to ' + sent + ' site' + (sent > 1 ? 's' : ''), 'ok');
}

sendBtn.addEventListener('click', sendToAll);
attachBtn?.addEventListener('click', () => fileInput?.click());
fileInput?.addEventListener('change', () => {
  addFiles(fileInput.files);
  fileInput.value = '';
});
promptEl.addEventListener('focus', () => document.body.classList.add('sci-focus'));
promptEl.addEventListener('blur', () => document.body.classList.remove('sci-focus'));
promptEl.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendToAll(); }
});
promptEl.addEventListener('input', () => {
  promptEl.style.height = 'auto';
  promptEl.style.height = Math.max(34, Math.min(promptEl.scrollHeight, 260)) + 'px';
});
promptEl.addEventListener('paste', e => {
  const files = Array.from(e.clipboardData?.files || []);
  if (!files.length) return;
  e.preventDefault();
  addFiles(files);
});
inputbar?.addEventListener('dragover', e => {
  e.preventDefault();
  inputbar.classList.add('drag-over');
});
inputbar?.addEventListener('dragleave', e => {
  if (!inputbar.contains(e.relatedTarget)) inputbar.classList.remove('drag-over');
});
inputbar?.addEventListener('drop', e => {
  e.preventDefault();
  inputbar.classList.remove('drag-over');
  addFiles(e.dataTransfer?.files);
});

const NEW_CHAT_RESULT_TIMEOUT = 4000;
let newChatTimer = null;
let pendingNewChat = new Set();

function finishNewChat() {
  const total = pendingNewChat.size;
  let ok = 0;
  const failures = [];
  pendingNewChat.forEach(state => {
    if (state.ok) ok++;
    else failures.push(state.id + '(' + (state.method === 'unknown' ? '超时' : state.method) + ')');
  });
  clearTimeout(newChatTimer);
  newChatTimer = null;
  pendingNewChat = new Set();
  console.log('[MultiPane] new chat summary total=' + total + ' ok=' + ok + ' failed=' + failures.join(','));
  if (!total) { showToast('没有可见的已配置站点', 'warn'); return; }
  if (ok === total) { showToast('✓ 已为 ' + ok + ' 个站点新建会话', 'ok'); return; }
  if (ok > 0) showToast('⚠ ' + ok + '/' + total + ' 个站点新建会话成功，失败：' + failures.join('、'), 'warn');
  else showToast('⚠ 新建会话失败，请检查站点是否支持，失败：' + failures.join('、'), 'warn');
}

function onNewChatResult(event) {
  if (!pendingNewChat.size || !event.data || event.data.type !== 'AI_TRIO_NEW_CHAT_RESULT') return;
  let frame = null;
  Object.keys(frames).forEach(id => { if (frames[id] && frames[id].contentWindow === event.source) frame = id; });
  if (!frame) return;
  const state = Array.from(pendingNewChat).find(item => item.id === frame);
  if (!state) return;
  state.ok = !!event.data.ok;
  state.method = event.data.method || 'unknown';
  console.log('[MultiPane] new chat result site=' + frame + ' ok=' + state.ok + ' method=' + state.method);
  if (Array.from(pendingNewChat).every(item => item.ok || item.method !== 'unknown')) finishNewChat();
}

function requestNewChat() {
  clearComposer();
  const targets = bots.filter(bot => {
    if (!bot.url) return false;
    const panel = document.getElementById('panel-' + bot.id);
    return !panel.classList.contains('hidden');
  });
  if (!targets.length) { showToast('没有可见的已配置站点', 'warn'); return; }
  clearTimeout(newChatTimer);
  // Track by frame, not by URL: two slots may point to the same site.
  pendingNewChat = new Set(targets.map(bot => ({ id: bot.id, ok: false, method: 'unknown' })));
  targets.forEach(bot => {
    frames[bot.id].contentWindow.postMessage({ type: 'AI_TRIO_NEW_CHAT' }, '*');
    console.log('[MultiPane] new chat requested site=' + bot.id);
  });
  showToast('正在为 ' + targets.length + ' 个站点新建会话…', 'warn');
  newChatTimer = setTimeout(finishNewChat, NEW_CHAT_RESULT_TIMEOUT);
}

if (window && typeof window.addEventListener === 'function') {
  window.addEventListener('message', onNewChatResult);
}
newChatBtn?.addEventListener('click', requestNewChat);

// Floating composer drag support. First frame anchors left/bottom, then transform-only movement.
let inputbarPos = null;
let inputbarDragFrame = 0;
let inputbarDragBase = { left: 0, bottom: 0 };
let inputbarDragStart = { x: 0, y: 0 };
let inputbarDragNext = { left: 0, bottom: 0 };
let inputbarDragging = false;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function setInputbarPosition(left, bottom, useTransform) {
  if (!inputbar) return;
  if (useTransform) {
    inputbar.style.transform = 'translate3d(' + (left - inputbarDragBase.left) + 'px,' + (inputbarDragBase.bottom - bottom) + 'px,0)';
  } else {
    inputbar.style.left = left + 'px';
    inputbar.style.bottom = bottom + 'px';
    inputbar.style.transform = 'translate3d(0,0,0)';
  }
}

function applyInputbarPosition() {
  if (!inputbar) return;
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(['aiTrioInputbarPosition'], result => {
      const pos = result.aiTrioInputbarPosition;
      if (pos && Number.isFinite(pos.left) && Number.isFinite(pos.bottom)) {
        inputbarPos = { left: pos.left, bottom: pos.bottom };
        setInputbarPosition(pos.left, pos.bottom, false);
      }
    });
  }
}

function saveInputbarPosition() {
  if (!inputbar || !inputbarPos || typeof chrome === 'undefined' || !chrome.storage?.local) return;
  chrome.storage.local.set({ aiTrioInputbarPosition: { ...inputbarPos } });
}

if (inputHandle && inputbar) {
  inputHandle.addEventListener('pointerdown', e => {
    e.preventDefault();
    const rect = inputbar.getBoundingClientRect();
    inputbarDragBase = { left: rect.left, bottom: window.innerHeight - rect.bottom };
    inputbarDragStart = { x: e.clientX, y: e.clientY };
    inputbarDragNext = { ...inputbarDragBase };
    inputbar.style.left = inputbarDragBase.left + 'px';
    inputbar.style.bottom = inputbarDragBase.bottom + 'px';
    inputbar.style.transform = 'translate3d(0,0,0)';
    inputbarDragging = true;
    try { inputHandle.setPointerCapture?.(e.pointerId); } catch (err) {}
    inputbar.classList.add('dragging');
  });

  inputHandle.addEventListener('pointermove', e => {
    if (!inputbarDragging) return;
    const rect = inputbar.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    inputbarDragNext = {
      left: clamp(inputbarDragBase.left + e.clientX - inputbarDragStart.x, 8, window.innerWidth - width - 8),
      bottom: clamp(inputbarDragBase.bottom - (e.clientY - inputbarDragStart.y), 8, window.innerHeight - height - 8),
    };
    if (inputbarDragFrame) return;
    inputbarDragFrame = requestAnimationFrame(() => {
      inputbarDragFrame = 0;
      if (!inputbarDragging) return;
      setInputbarPosition(inputbarDragNext.left, inputbarDragNext.bottom, true);
    });
  });

  const stopDrag = () => {
    if (!inputbarDragging) return;
    inputbarDragging = false;
    if (inputbarDragFrame) {
      cancelAnimationFrame(inputbarDragFrame);
      inputbarDragFrame = 0;
    }
    inputbarPos = { ...inputbarDragNext };
    setInputbarPosition(inputbarPos.left, inputbarPos.bottom, false);
    inputbar.classList.remove('dragging');
    saveInputbarPosition();
  };
  inputHandle.addEventListener('pointerup', stopDrag);
  inputHandle.addEventListener('pointercancel', stopDrag);
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('blur', stopDrag);
  }
}
applyInputbarPosition();

window.__aiTrioSlotsCallback = slots => {
  slots = slots.length ? slots : createSlots(DEFAULT_SLOT_COUNT);
  slotCount = normalizeSlotCount(slots.length);
  if (slotCountEl) slotCountEl.value = String(slotCount);
  buildPanels(slots);
};
loadSlots();

// Expose a tiny test hook for asserting config state without a real browser UI.
if (typeof window !== 'undefined') {
  window.__aiTrioGetBots = () => bots;
}
