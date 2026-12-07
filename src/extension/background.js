/* Inspect Copy - service worker (Manifest V3)
 * Menyimpan status mode inspeksi per tab, menangani pintasan keyboard
 * Alt+Shift+I, klik ikon toolbar, dan menyelaraskan badge aksi
 * agar mencerminkan mode salinan yang sedang aktif.
 */

const state = new Map(); // tabId -> boolean

// Teks badge toolbar per mode salinan.
const MODE_BADGE = {
  lengkap: 'FUL',
  css: 'CSS',
  tailwind: 'TW',
  html: 'HTM',
  aset: 'AST'
};

const BADGE_OFF = '';

function isReadableUrl(url) {
  if (!url) return false;
  return /^https?:\/\//i.test(url) || /^file:\/\//i.test(url);
}

async function setBadge(tabId, text, color) {
  try {
    await chrome.action.setBadgeText({ tabId, text: text || BADGE_OFF });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: color || '#00000000' });
    await chrome.action.setBadgeTextColor({ tabId, color: '#FFFDF7' });
  } catch (err) {
    // Tab mungkin sudah tertutup; abaikan.
  }
}

async function send(tabId, message) {
  try {
    await chrome.tabs.sendMessage(tabId, message);
    return true;
  } catch (err) {
    return false;
  }
}

async function toggle(tabId, url) {
  if (!tabId) return;

  if (!isReadableUrl(url)) {
    // Halaman bawaan browser (chrome://, chrome web store) tidak bisa diinspeksi.
    try {
      await setBadge(tabId, 'N/A', '#8A8474');
    } catch (e) { /* abaikan */ }
    return;
  }

  const next = !(state.get(tabId) ?? false);
  state.set(tabId, next);

  let delivered = await send(tabId, { type: 'IC_TOGGLE', active: next });

  if (!delivered) {
    // Content script belum terpasang (mis. halaman dimuat sebelum ekstensi aktif).
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
      await chrome.scripting.insertCSS({ target: { tabId }, files: ['content.css'] });
      delivered = await send(tabId, { type: 'IC_TOGGLE', active: next });
    } catch (err) {
      delivered = false;
    }
  }

  if (!delivered) {
    state.delete(tabId);
    await setBadge(tabId, '', '#00000000');
    return;
  }

  if (next) {
    const current = await send(tabId, { type: 'IC_QUERY' });
    void current;
    await setBadge(tabId, MODE_BADGE.lengkap, '#D8380F');
  } else {
    await setBadge(tabId, '', '#00000000');
  }
}

// Pintasan keyboard global (terdaftar di manifest -> commands).
chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'toggle-inspect') return;
  toggle(tab && tab.id, tab && tab.url);
});

// Klik ikon toolbar.
chrome.action.onClicked.addListener((tab) => {
  toggle(tab && tab.id, tab && tab.url);
});

// Content script melaporkan perubahan status maupun mode salinan.
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || !msg.type) return;
  const tabId = sender.tab && sender.tab.id;
  if (!tabId) return;

  if (msg.type === 'IC_STATE') {
    state.set(tabId, !!msg.active);
    setBadge(
      tabId,
      msg.active ? MODE_BADGE[msg.mode] || MODE_BADGE.lengkap : '',
      msg.active ? '#D8380F' : '#00000000'
    );
  }

  if (msg.type === 'IC_MODE') {
    state.set(tabId, true);
    setBadge(tabId, MODE_BADGE[msg.mode] || MODE_BADGE.lengkap, '#D8380F');
  }
});

// Bersihkan state saat tab ditutup.
chrome.tabs.onRemoved.addListener((tabId) => {
  state.delete(tabId);
});

// Reset badge ketika tab pindah halaman.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    state.delete(tabId);
    setBadge(tabId, '', '#00000000');
  }
});
