import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeChrome, loadBackground } from "./helpers/extension";

const PAGE = "https://example.com/halaman";

/** Kumpulan skenario chrome tiruan; satu instance per test (kontrol penuh). */
function expectBadge(fake: ReturnType<typeof createFakeChrome>, text: string, color?: string) {
  const last = fake.badge[fake.badge.length - 1];
  expect(last?.text).toBe(text);
  if (color) expect(last?.color).toBe(color);
}

describe("S10/S11 — toggle() memakai status aktual dari content.js", () => {
  beforeEach(() => {
    delete (globalThis as any).chrome;
    delete (globalThis as any).__IC_TEST_HOOKS__;
  });

  it("mengaktifkan inspeksi saat content.js melaporkan non-aktif", async () => {
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      toggleReply: (msg) => ({ ok: true, active: !!msg.active, mode: "lengkap" }),
    });
    const bg = loadBackground(fake);

    await bg.toggle(1, PAGE);

    expect(fake.sendMessage).toHaveBeenCalledWith(1, { type: "IC_TOGGLE", active: true });
    // Tidak ada cache status internal (content.js sumber kebenaran) dan kunci
    // per-tab sudah dilepas setelah selesai.
    expect(bg.inFlight.has(1)).toBe(false);
    expectBadge(fake, "FUL", "#D8380F");
  });

  it("KEADAAN BASI: Map kosong tapi content.js aktif -> kirim matikan, bukan nyalakan", async () => {
    // Ini skenario service worker MV3 yang di-restart saat idle.
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: true, mode: "css" }),
      toggleReply: (msg) => ({ ok: true, active: !!msg.active, mode: "css" }),
    });
    const bg = loadBackground(fake);
    expect(bg.inFlight.size).toBe(0);

    await bg.toggle(1, PAGE);

    expect(fake.sendMessage).toHaveBeenCalledWith(1, { type: "IC_TOGGLE", active: false });
    expectBadge(fake, "");
  });

  it("badge mengikuti current.mode, bukan selalu 'FUL'", async () => {
    for (const [mode, badge] of [
      ["lengkap", "FUL"],
      ["css", "CSS"],
      ["tailwind", "TW"],
      ["html", "HTM"],
      ["aset", "AST"],
    ] as const) {
      const fake = createFakeChrome({
        queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
        toggleReply: () => ({ ok: true, active: true, mode }),
      });
      const bg = loadBackground(fake);
      await bg.toggle(1, PAGE);
      expectBadge(fake, badge, "#D8380F");
    }
  });

  it("tidak menyimpan state optimistis bila pengiriman IC_TOGGLE gagal", async () => {
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      // toggleReply tidak diberikan -> sendMessage melempar
    });
    const bg = loadBackground(fake);

    await bg.toggle(1, PAGE);

    expect(bg.inFlight.has(1)).toBe(false);
    expectBadge(fake, "");
  });

  it("menyuntikkan content script lalu meneruskan toggle bila tab belum menjawab", async () => {
    let injected = false;
    const fake = createFakeChrome({
      queryReply: async () => {
        if (!injected) throw new Error("Could not establish connection.");
        return { ok: true, active: false, mode: "lengkap" };
      },
      toggleReply: (msg) => ({ ok: true, active: !!msg.active, mode: "lengkap" }),
    });
    fake.chrome.scripting.executeScript.mockImplementation(async () => {
      injected = true;
      return [];
    });
    const bg = loadBackground(fake);

    await bg.toggle(1, PAGE);

    expect(fake.chrome.scripting.executeScript).toHaveBeenCalledWith({
      target: { tabId: 1 },
      files: ["content.js"],
    });
    expect(fake.chrome.scripting.insertCSS).toHaveBeenCalledWith({
      target: { tabId: 1 },
      files: ["content.css"],
    });
    expect(fake.sendMessage).toHaveBeenCalledWith(1, { type: "IC_TOGGLE", active: true });
    expectBadge(fake, "FUL");
  });

  it("badge N/A untuk halaman chrome:// tanpa menyentuh state", async () => {
    const fake = createFakeChrome();
    const bg = loadBackground(fake);

    await bg.toggle(1, "chrome://extensions");

    expect(fake.sendMessage).not.toHaveBeenCalled();
    expect(bg.inFlight.size).toBe(0);
    expectBadge(fake, "N/A", "#8A8474");
  });

  it("menerima file:// dan menolak tabId kosong", async () => {
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      toggleReply: () => ({ ok: true, active: true, mode: "lengkap" }),
    });
    const bg = loadBackground(fake);

    await bg.toggle(undefined, PAGE);
    expect(fake.sendMessage).not.toHaveBeenCalled();

    await bg.toggle(2, "file:///tmp/halaman.html");
    expect(fake.sendMessage).toHaveBeenCalledWith(2, { type: "IC_TOGGLE", active: true });
  });

  it("membersihkan state saat tab ditutup / pindah halaman", async () => {
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      toggleReply: () => ({ ok: true, active: true, mode: "lengkap" }),
    });
    const bg = loadBackground(fake);
    await bg.toggle(1, PAGE);
    expect(bg.inFlight.has(1)).toBe(false);

    fake.listeners.removed(1);
    expect(bg.inFlight.has(1)).toBe(false);

    await bg.toggle(1, PAGE);
    fake.listeners.updated(1, { status: "loading" });
    expect(bg.inFlight.has(1)).toBe(false);
    expect(vi.mocked(fake.chrome.action.setBadgeText)).toHaveBeenCalled();
  });
});

describe("kunci konkurensi toggle() per tabId", () => {
  beforeEach(() => {
    delete (globalThis as any).chrome;
    delete (globalThis as any).__IC_TEST_HOOKS__;
  });

  /** Reply yang bisa ditahan agar toggle() tetap berjalan saat kita memicu klik kedua. */
  function deferred() {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    return { gate, release };
  }

  it("klik kedua saat toggle pertama berjalan tidak mengirim IC_TOGGLE lagi", async () => {
    const { gate, release } = deferred();
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      toggleReply: async (msg) => {
        await gate; // tahan sampai test melepasnya
        return { ok: true, active: !!msg.active, mode: "lengkap" };
      },
    });
    const bg = loadBackground(fake);

    const first = bg.toggle(1, PAGE); // berjalan, tertahan di IC_TOGGLE
    await Promise.resolve();
    // Klik beruntun saat proses masih berjalan.
    const second = bg.toggle(1, PAGE);
    const third = bg.toggle(1, PAGE);

    expect(bg.inFlight.has(1)).toBe(true);
    release();
    await Promise.all([first, second, third]);

    const toggleCalls = fake.sendMessage.mock.calls.filter(
      (c) => (c[1] as { type: string }).type === "IC_TOGGLE"
    );
    expect(toggleCalls).toHaveLength(1);
    expect(bg.inFlight.has(1)).toBe(false);
  });

  it("tab berbeda tidak saling memblokir", async () => {
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      toggleReply: (msg) => ({ ok: true, active: !!msg.active, mode: "lengkap" }),
    });
    const bg = loadBackground(fake);

    await Promise.all([bg.toggle(1, PAGE), bg.toggle(2, PAGE)]);

    const themes = fake.sendMessage.mock.calls.filter(
      (c) => (c[1] as { type: string }).type === "IC_TOGGLE"
    );
    expect(themes.map((c) => c[0]).sort()).toEqual([1, 2]);
  });

  it("kunci tetap dilepas walau pengiriman gagal (finally)", async () => {
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      // toggleReply tidak ada -> sendMessage melempar
    });
    const bg = loadBackground(fake);

    await bg.toggle(1, PAGE);

    expect(bg.inFlight.has(1)).toBe(false);
  });
});
