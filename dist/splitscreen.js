// ── DOM refs ──────────────────────────────────────────────────────────────────
const togglesEl = document.getElementById('toggles');
const reloadsEl = document.getElementById('reloads');
const panelsEl = document.getElementById('panels');
const configBtn = document.getElementById('config-btn');
const configPanel = document.getElementById('config-panel');
const configRows = document.getElementById('config-rows');
const configSave = document.getElementById('config-save');
const configClose = document.getElementById('config-close');
const slotCountEl = document.getElementById('slot-count');
const promptEl = document.getElementById('prompt');
const sendBtn = document.getElementById('send-btn');
const frames = {};
let bots = [];
let slotCount = DEFAULT_SLOT_COUNT;

function showToast(msg, type) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show' + (type ? ' ' + type : '');
  clearTimeout(t._t);
  t._t = setTimeout(() => { t.className = ''; }, 2500);
}

function renderConfigRows() {
  configRows.innerHTML = '';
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
    row.appendChild(label);
    row.appendChild(input);
    configRows.appendChild(row);
  });
}

function syncConfigRowCount(count) {
  const safeCount = normalizeSlotCount(count);
  const base = createSlots(safeCount);
  bots = base.map(slot => {
    const existing = bots.find(bot => bot.id === slot.id);
    return existing ? { ...existing, ...slot } : slot;
  });
  slotCount = safeCount;
  renderConfigRows();
}

function openConfig() {
  slotCountEl.value = String(slotCount);
  renderConfigRows();
  configPanel.classList.add('open');
  configBtn.classList.add('active');
  setTimeout(() => configRows.querySelector('input')?.focus(), 50);
}

function closeConfig() {
  configPanel.classList.remove('open');
  configBtn.classList.remove('active');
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

configBtn.addEventListener('click', () => {
  if (configPanel.classList.contains('open')) closeConfig();
  else openConfig();
});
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
    iframe.setAttribute('sandbox',
      'allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-storage-access-by-user-activation');
    iframe.setAttribute('allow', 'clipboard-read; clipboard-write; microphone');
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
    if (isOpen) setTimeout(() => input.focus(), 210);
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

function sendToAll() {
  const text = promptEl.value.trim();
  if (!text) return;
  promptEl.value = '';
  promptEl.style.height = 'auto';
  let sent = 0;
  bots.forEach(bot => {
    if (!bot.url) return;
    const panel = document.getElementById('panel-' + bot.id);
    if (panel.classList.contains('hidden')) return;
    frames[bot.id].contentWindow.postMessage(
      { type: 'AI_TRIO_TYPE', text }, '*'
    );
    sent++;
  });
  if (sent > 0) showToast('✓ Sent to ' + sent + ' site' + (sent > 1 ? 's' : ''), 'ok');
}

sendBtn.addEventListener('click', sendToAll);
promptEl.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendToAll(); }
});
promptEl.addEventListener('input', () => {
  promptEl.style.height = 'auto';
  promptEl.style.height = Math.min(promptEl.scrollHeight, 120) + 'px';
});

window.__aiTrioSlotsCallback = slots => {
  slots = slots.length ? slots : createSlots(DEFAULT_SLOT_COUNT);
  slotCount = normalizeSlotCount(slots.length);
  if (slotCountEl) slotCountEl.value = String(slotCount);
  buildPanels(slots);
};
loadSlots();
