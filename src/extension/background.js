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

// Mengembalikan balasan content script, atau null bila tab tidak menjawab.
async function ask(tabId, message) {
  try {
    const reply = await chrome.tabs.sendMessage(tabId, message);
    return reply || null;
  } catch (err) {
    return null;
  }
}

// Cek status sebenarnya di halaman. content.js adalah sumber kebenaran:
// state Map bisa kosong karena service worker MV3 dihentikan saat idle.
async function queryState(tabId) {
  const reply = await ask(tabId, { type: 'IC_QUERY' });
  if (!reply) return null;
  return { active: !!reply.active, mode: reply.mode };
}

function badgeFor(current) {
  if (!current || !current.active) return ['', '#00000000'];
  return [MODE_BADGE[current.mode] || MODE_BADGE.lengkap, '#D8380F'];
}

async function paintBadge(tabId, current) {
  const [text, color] = badgeFor(current);
  await setBadge(tabId, text, color);
}

async function toggle(tabId, url) {
  if (!tabId) return;

  if (!isReadableUrl(url)) {
    // Halaman bawaan browser (chrome://, chrome web store) tidak bisa diinspeksi.
    await setBadge(tabId, 'N/A', '#8A8474');
    return;
  }

  // 1. Tanya status aktual lebih dulu (bukan menebak dari Map yang bisa basi).
  let current = await queryState(tabId);

  if (!current) {
    // 2. Content script belum terpasang (mis. halaman dimuat sebelum ekstensi
    //    aktif). Injeksi tidak mengubah status: content.js mulai non-aktif.
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
      await chrome.scripting.insertCSS({ target: { tabId }, files: ['content.css'] });
      current = await queryState(tabId);
    } catch (err) {
      current = null;
    }
    if (!current) {
      state.delete(tabId);
      await setBadge(tabId, '', '#00000000');
      return;
    }
  }

  // 3. Kirim aksi yang berlawanan dengan status aktual.
  const next = !current.active;
  const reply = await ask(tabId, { type: 'IC_TOGGLE', active: next });

  if (!reply) {
    // Pengiriman gagal: jangan menyimpan state optimistis.
    state.delete(tabId);
    await setBadge(tabId, '', '#00000000');
    return;
  }

  state.set(tabId, !!reply.active);
  await paintBadge(tabId, { active: reply.active, mode: reply.mode });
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
  // Hanya terima laporan dari content script ekstensi ini sendiri.
  if (sender.id && sender.id !== chrome.runtime.id) return;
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

/* Hook uji: hanya aktif bila harness memasang globalThis.__IC_TEST__
 * sebelum skrip ini dievaluasi. Tidak diekspos ke halaman web. */
if (globalThis.__IC_TEST__) {
  globalThis.__IC_TEST_HOOKS__ = { toggle: toggle, state: state };
}
