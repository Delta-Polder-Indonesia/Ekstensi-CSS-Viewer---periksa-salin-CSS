import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeChrome, loadBackground } from "./helpers/extension";

const PAGE = "https://example.com/foto";
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";

function lastBadge(fake: ReturnType<typeof createFakeChrome>) {
  return fake.badge[fake.badge.length - 1];
}

describe("Detektor Warna mandiri di service worker", () => {
  beforeEach(() => {
    delete (globalThis as any).chrome;
    delete (globalThis as any).__IC_TEST_HOOKS__;
  });

  it("memuat color-data.js + color-panel.js on-demand lalu membuka panel", async () => {
    let colorReady = false;
    let open = false;
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      colorQueryReply: () => {
        if (!colorReady) throw new Error("Could not establish connection.");
        return { ok: true, open, busy: false };
      },
      colorToggleReply: (msg) => {
        open = !!msg.open;
        return { ok: true, open, busy: false };
      },
    });
    fake.chrome.scripting.executeScript.mockImplementation(async (arg: any) => {
      if (arg.files.includes("color-panel.js")) colorReady = true;
      return [];
    });
    const bg = loadBackground(fake);

    const result = await bg.toggleColor(7, PAGE);

    expect(result).toEqual({ ok: true, open: true, busy: false });
    expect(fake.chrome.scripting.executeScript).toHaveBeenCalledWith({
      target: { tabId: 7 },
      files: ["color-data.js", "color-panel.js"],
    });
    // content.js sudah menjawab -> tidak disuntik ulang.
    expect(fake.chrome.scripting.executeScript).toHaveBeenCalledTimes(1);
    expect(fake.sendMessage).toHaveBeenCalledWith(7, { type: "IC_COLOR_TOGGLE", open: true });
    expect(fake.sendMessage).not.toHaveBeenCalledWith(7, expect.objectContaining({ type: "IC_TOGGLE" }));
    expect(lastBadge(fake)).toEqual({ text: "CLR", color: "#14130F" });
    expect(bg.colorInFlight.size).toBe(0);
  });

  it("menutup panel saat status aktual sudah terbuka (service worker baru bangun)", async () => {
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      colorQueryReply: () => ({ ok: true, open: true, busy: false }),
      colorToggleReply: (msg) => ({ ok: true, open: !!msg.open, busy: false }),
    });
    const bg = loadBackground(fake);

    const result = await bg.toggleColor(3, PAGE);

    expect(fake.chrome.scripting.executeScript).not.toHaveBeenCalled();
    expect(fake.sendMessage).toHaveBeenCalledWith(3, { type: "IC_COLOR_TOGGLE", open: false });
    expect(result.open).toBe(false);
    expect(lastBadge(fake)?.text).toBe("");
  });

  it("prioritas badge: mode salin > PICK/CLR Detektor Warna > kosong", async () => {
    let color = { ok: true, open: true, busy: true };
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "tailwind" }),
      colorQueryReply: () => color,
    });
    const bg = loadBackground(fake);
    void bg;

    // Mode salin aktif mengalahkan indikator warna.
    fake.listeners.message({ type: "IC_STATE", active: true, mode: "tailwind" }, { id: "ext-id", tab: { id: 9, url: PAGE } }, vi.fn());
    await vi.waitFor(() => expect(lastBadge(fake)).toEqual({ text: "TW", color: "#D8380F" }));

    // Salin dimatikan sementara Detektor Warna masih sibuk memilih piksel -> PICK.
    fake.listeners.message({ type: "IC_STATE", active: false, mode: "tailwind" }, { id: "ext-id", tab: { id: 9, url: PAGE } }, vi.fn());
    await vi.waitFor(() => expect(lastBadge(fake)).toEqual({ text: "PICK", color: "#D8380F" }));

    // Panel tetap terbuka tetapi tidak sedang memilih -> CLR tinta.
    color = { ok: true, open: true, busy: false };
    fake.listeners.message({ type: "IC_COLOR_STATE", open: true, busy: false }, { id: "ext-id", tab: { id: 9, url: PAGE } }, vi.fn());
    await vi.waitFor(() => expect(lastBadge(fake)).toEqual({ text: "CLR", color: "#14130F" }));

    // Keduanya tertutup -> badge kosong.
    color = { ok: true, open: false, busy: false };
    fake.listeners.message({ type: "IC_COLOR_STATE", open: false, busy: false }, { id: "ext-id", tab: { id: 9, url: PAGE } }, vi.fn());
    await vi.waitFor(() => expect(lastBadge(fake)?.text).toBe(""));
  });

  it("IC_COLOR_OPEN dari tombol panel salin membuka tanpa mematikan mode salin", async () => {
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: true, mode: "css" }),
      colorQueryReply: () => ({ ok: true, open: false, busy: false }),
      colorToggleReply: (msg) => ({ ok: true, open: !!msg.open, busy: false }),
    });
    loadBackground(fake);
    const sendResponse = vi.fn();

    const keptOpen = fake.listeners.message(
      { type: "IC_COLOR_OPEN" },
      { id: "ext-id", tab: { id: 4, windowId: 1, url: PAGE } },
      sendResponse
    );
    expect(keptOpen).toBe(true);
    await vi.waitFor(() => expect(sendResponse).toHaveBeenCalledWith({ ok: true, open: true, busy: false }));

    expect(fake.sendMessage).toHaveBeenCalledWith(4, { type: "IC_COLOR_TOGGLE", open: true });
    expect(fake.sendMessage).not.toHaveBeenCalledWith(4, expect.objectContaining({ type: "IC_TOGGLE" }));
    expect(lastBadge(fake)).toEqual({ text: "CSS", color: "#D8380F" });
  });

  it("menolak pengirim ekstensi lain", async () => {
    const fake = createFakeChrome();
    loadBackground(fake);
    const sendResponse = vi.fn();

    const result = fake.listeners.message(
      { type: "IC_COLOR_CAPTURE" },
      { id: "ext-lain", tab: { id: 4, windowId: 1, url: PAGE } },
      sendResponse
    );

    expect(result).toBeUndefined();
    expect(fake.chrome.tabs.captureVisibleTab).not.toHaveBeenCalled();
    expect(sendResponse).not.toHaveBeenCalled();
  });

  it("mengunci toggle warna per tab dan melepas kunci walau gagal", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const colorToggleReply = vi.fn(async (msg: { open?: boolean }) => {
      await gate;
      return { ok: true, open: !!msg.open, busy: false };
    });
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      colorQueryReply: () => ({ ok: true, open: false, busy: false }),
      colorToggleReply,
    });
    const bg = loadBackground(fake);

    const first = bg.toggleColor(5, PAGE);
    await vi.waitFor(() => expect(bg.colorInFlight.has(5)).toBe(true));
    const second = await bg.toggleColor(5, PAGE);
    expect(second.pending).toBe(true);

    release();
    await first;
    expect(colorToggleReply).toHaveBeenCalledTimes(1);
    expect(bg.colorInFlight.size).toBe(0);

    const failing = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      colorQueryReply: () => ({ ok: true, open: false, busy: false }),
    });
    const bgFail = loadBackground(failing);
    expect((await bgFail.toggleColor(6, PAGE)).ok).toBe(false);
    expect(bgFail.colorInFlight.size).toBe(0);
  });

  it("merutekan command Alt+Shift+C dan memberi N/A di chrome://", async () => {
    const fake = createFakeChrome({
      queryReply: async () => ({ ok: true, active: false, mode: "lengkap" }),
      colorQueryReply: () => ({ ok: true, open: false, busy: false }),
      colorToggleReply: (msg) => ({ ok: true, open: !!msg.open, busy: false }),
    });
    const bg = loadBackground(fake);

    fake.listeners.command("toggle-color-panel", { id: 8, url: PAGE });
    await vi.waitFor(() =>
      expect(fake.sendMessage).toHaveBeenCalledWith(8, { type: "IC_COLOR_TOGGLE", open: true })
    );
    fake.listeners.command("command-lain", { id: 8, url: PAGE });

    const blocked = await bg.toggleColor(8, "chrome://extensions");
    expect(blocked.ok).toBe(false);
    expect(lastBadge(fake)).toEqual({ text: "N/A", color: "#8A8474" });
  });
});

describe("IC_COLOR_CAPTURE — tangkapan piksel lossless", () => {
  beforeEach(() => {
    delete (globalThis as any).chrome;
    delete (globalThis as any).__IC_TEST_HOOKS__;
  });

  it("meminta PNG dari windowId tab pengirim", async () => {
    const fake = createFakeChrome({ captureReply: () => PNG });
    loadBackground(fake);
    const sendResponse = vi.fn();

    const asyncReply = fake.listeners.message(
      { type: "IC_COLOR_CAPTURE" },
      { id: "ext-id", tab: { id: 2, windowId: 44, url: PAGE } },
      sendResponse
    );

    expect(asyncReply).toBe(true);
    await vi.waitFor(() => expect(sendResponse).toHaveBeenCalledWith({ ok: true, dataUrl: PNG }));
    expect(fake.chrome.tabs.captureVisibleTab).toHaveBeenCalledWith(44, { format: "png" });
  });

  it("mengembalikan ok:false bila kuota habis atau hasil bukan PNG", async () => {
    const quota = createFakeChrome({
      captureReply: () => {
        throw new Error("MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND exceeded");
      },
    });
    const bgQuota = loadBackground(quota);
    const failed = await bgQuota.captureColor({ id: 2, windowId: 1, url: PAGE });
    expect(failed.ok).toBe(false);
    expect(failed.error).toContain("MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND");

    const jpeg = createFakeChrome({ captureReply: () => "data:image/jpeg;base64,/9j/4AAQ" });
    const bgJpeg = loadBackground(jpeg);
    expect((await bgJpeg.captureColor({ id: 2, windowId: 1, url: PAGE })).ok).toBe(false);
    expect((await bgJpeg.captureColor({ id: 2, windowId: 1, url: "chrome://newtab" })).ok).toBe(false);
    expect(jpeg.chrome.tabs.captureVisibleTab).toHaveBeenCalledTimes(1);
  });
});
