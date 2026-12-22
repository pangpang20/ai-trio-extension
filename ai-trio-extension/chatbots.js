// MultiPane — configurable website slots (2-5).
const SLOT_COLORS = ['#19c37d', '#d97959', '#4a9eff', '#ff6b6b', '#a78bfa'];
const MIN_SLOT_COUNT = 2;
const MAX_SLOT_COUNT = 5;
const DEFAULT_SLOT_COUNT = 4;

function normalizeSlotCount(value) {
  const count = Number(value);
  if (!Number.isFinite(count)) return DEFAULT_SLOT_COUNT;
  return Math.min(MAX_SLOT_COUNT, Math.max(MIN_SLOT_COUNT, Math.trunc(count)));
}

function createSlots(count) {
  const safeCount = normalizeSlotCount(count);
  return Array.from({ length: safeCount }, (_, index) => ({
    id: 'slot' + (index + 1),
    name: 'Site ' + (index + 1),
    url: '',
    color: SLOT_COLORS[index % SLOT_COLORS.length],
  }));
}

function normalizeUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return 'https://' + raw;
}

function loadSlots() {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['aiTrioSlotCount', 'aiTrioSlots'], result => {
      const saved = Array.isArray(result.aiTrioSlots) ? result.aiTrioSlots : [];
      const savedCount = result.aiTrioSlotCount !== undefined ? result.aiTrioSlotCount : saved.length;
      const count = normalizeSlotCount(savedCount || DEFAULT_SLOT_COUNT);
      const base = createSlots(count);
      const callback = window.__aiTrioSlotsCallback;
      if (typeof callback === 'function') {
        callback(base.map((slot, index) => ({
          ...slot,
          name: String(saved[index]?.name || slot.name),
          url: String(saved[index]?.url || ''),
        })));
      }
    });
    return;
  }
  if (typeof window !== 'undefined' && typeof window.__aiTrioSlotsCallback === 'function') {
    window.__aiTrioSlotsCallback(createSlots(DEFAULT_SLOT_COUNT));
  }
}

function saveSlots(slots, count) {
  const payload = slots.map(({ id, name, url }) => ({ id, name, url }));
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({
      aiTrioSlotCount: normalizeSlotCount(count),
      aiTrioSlots: payload,
    });
  }
}
