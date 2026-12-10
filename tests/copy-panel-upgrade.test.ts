import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadApi, loadColorPanel, loadContent } from "./helpers/extension";

function stubRect(el: Element, r: { left: number; top: number; width: number; height: number }) {
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    x: r.left,
    y: r.top,
    left: r.left,
    top: r.top,
    width: r.width,
    height: r.height,
    right: r.left + r.width,
    bottom: r.top + r.height,
    toJSON: () => ({}),
  } as DOMRect);
}

describe("peningkatan profesional panel salin + peluncur Detektor Warna", () => {
  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as any).__IC_COLOR_PANEL__;
    delete (window as any).chrome;
    delete (globalThis as any).chrome;
  });

  it("lembar target menampilkan elemen & ukuran sebelum klik, lalu mengaktifkan Salin target", () => {
    const h = loadContent();
    const api = loadApi();
    const el = document.createElement("div");
    el.id = "muka";
    el.className = "order-1 px-6";
    el.textContent = "Judul";
    document.body.appendChild(el);
    stubRect(el, { left: 10, top: 20, width: 385.3, height: 134 });

    api.activate();
    h.openPanel();

    const panel = document.querySelector<HTMLElement>(".ic-panel")!;
    const copyTarget = panel.querySelector<HTMLButtonElement>(".ic-btn-primary")!;
    expect(panel.classList.contains("is-visible")).toBe(true);
    expect(copyTarget.disabled).toBe(true);
    expect(panel.querySelector(".ic-target-name")!.textContent).toContain("Arahkan kursor");

    h.paint(el);

    expect(panel.querySelector(".ic-target-name")!.textContent).toBe("<div#muka.order-1.px-6>");
    expect(panel.querySelector(".ic-target-size")!.textContent).toBe("385 × 134 px");
    expect(copyTarget.disabled).toBe(false);
    expect(document.querySelector(".ic-tip-mode")!.textContent).toBe("FUL");
    expect(panel.querySelector(".ic-panel-count")!.textContent).toBe("01 / 05");

    // Salin target memakai payload mode aktif yang sama persis dengan klik elemen.
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    api.setMode("css");
    h.paint(el);
    copyTarget.click();
    expect(writeText).toHaveBeenCalledWith(api.buildPayload(el, "css"));
    expect(api.isActive()).toBe(true);
  });

  it("radiogroup mode punya aria-checked & navigasi panah; semua 5 format payload tetap utuh", () => {
    const h = loadContent();
    const api = loadApi();
    const el = document.createElement("a");
    el.href = "https://example.com/docs";
    el.textContent = "Dokumentasi";
    document.body.appendChild(el);
    stubRect(el, { left: 0, top: 0, width: 120, height: 32 });

    // Rekam ke-5 payload sebelum interaksi panel apa pun.
    const baseline = Object.fromEntries(
      api.modes.map((m) => [m.id, api.buildPayload(el, m.id)])
    );

    api.activate();
    h.openPanel();
    const buttons = [...document.querySelectorAll<HTMLButtonElement>(".ic-mode")];
    expect(buttons).toHaveLength(5);
    expect(buttons[0].getAttribute("aria-checked")).toBe("true");
    expect(buttons[1].getAttribute("aria-checked")).toBe("false");
    expect(buttons.map((b) => b.tabIndex)).toEqual([0, -1, -1, -1, -1]);

    buttons[0].focus();
    document.querySelector(".ic-mode-list")!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })
    );
    expect(api.getMode()).toBe("css");
    expect(buttons[1].getAttribute("aria-checked")).toBe("true");
    expect(document.querySelector(".ic-panel-count")!.textContent).toBe("02 / 05");
    expect(document.querySelector(".ic-badge-mode")!.textContent).toBe("CSS");

    for (const mode of api.modes) {
      expect(api.buildPayload(el, mode.id)).toBe(baseline[mode.id]);
    }
  });

  it("tombol Detektor Warna meminta IC_COLOR_OPEN ke service worker tanpa mematikan mode salin", () => {
    const sendMessage = vi.fn((_msg: unknown, cb?: (r: unknown) => void) => cb?.({ ok: true, open: true }));
    (window as any).chrome = { runtime: { sendMessage } };
    const h = loadContent({ keepChrome: true });
    const api = loadApi();
    api.activate();
    h.openPanel();

    const launcher = document.querySelector<HTMLButtonElement>(".ic-tool-btn")!;
    expect(launcher.textContent).toContain("Detektor Warna");
    expect(launcher.getAttribute("aria-keyshortcuts")).toBe("Alt+Shift+C");
    launcher.click();

    expect(sendMessage).toHaveBeenCalledWith({ type: "IC_COLOR_OPEN" }, expect.any(Function));
    expect(h.isPanelOpen()).toBe(false);
    expect(api.isActive()).toBe(true); // mandiri: mode salin tidak dimatikan
  });

  it("bila color-panel.js sudah termuat, peluncur memanggil API lokal langsung", () => {
    const h = loadContent();
    const api = loadApi();
    const open = vi.fn();
    (window as any).__IC_COLOR_PANEL__ = { open };
    api.activate();
    h.openPanel();

    document.querySelector<HTMLButtonElement>(".ic-tool-btn")!.click();
    expect(open).toHaveBeenCalledTimes(1);
    expect(h.isPanelOpen()).toBe(false);
    expect(api.isActive()).toBe(true);
  });

  it("koordinasi nyata content.js + color-panel.js: klik & angka diserahkan ke alat warna saat memilih", async () => {
    // Muat content.js lebih dulu (listener capture terdaftar lebih awal), lalu color-panel.js.
    const cp = loadColorPanel();
    loadContent({ keepChrome: true });
    const api = loadApi();
    await cp.ready;

    const target = document.createElement("button");
    target.style.cssText = "background-color: rgb(216, 56, 15); color: rgb(255, 255, 255);";
    target.textContent = "Target";
    document.body.appendChild(target);
    stubRect(target, { left: 10, top: 10, width: 100, height: 40 });

    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    api.activate();
    cp.startStyleLive();
    expect(cp.isPicking()).toBe(true);

    target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

    // Hanya Detektor Warna yang mencatat warna; payload salin TIDAK ikut terkirim.
    expect(writeText).not.toHaveBeenCalled();
    expect(cp.getState().current.hex).toBe("#D8380F");
    expect(api.isActive()).toBe(true);

    // Mengetik angka 1-5 di kolom pencarian Shadow DOM tidak mengganti mode salin.
    cp.setTab("basis");
    const host = document.querySelector<HTMLElement>("#ic-color-root")!;
    host.dispatchEvent(new KeyboardEvent("keydown", { key: "3", bubbles: true, cancelable: true }));
    expect(api.getMode()).toBe("lengkap");

    // Escape dari dalam Detektor Warna menutup panel warna tanpa mematikan mode salin.
    host.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(cp.getState().open).toBe(false);
    expect(api.isActive()).toBe(true);
  });
});
