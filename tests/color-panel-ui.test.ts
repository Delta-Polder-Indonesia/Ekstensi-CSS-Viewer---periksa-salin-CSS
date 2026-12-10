import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadColorPanel, type ColorPanelHarness } from "./helpers/extension";

const PNG_DATA_URL = "data:image/png;base64," + Buffer.from("fake-png-bytes").toString("base64");

function setViewport(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
}

function setSecureClipboard() {
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return writeText;
}

function shadowRoot(h: ColorPanelHarness): ShadowRoot {
  return h.getEls().shadow as ShadowRoot;
}

function clickInShadow(h: ColorPanelHarness, selector: string) {
  const node = shadowRoot(h).querySelector<HTMLElement>(selector);
  expect(node, `elemen ${selector} ada di shadow root`).not.toBeNull();
  node!.click();
  return node!;
}

function mockCanvasPixel(
  read: (x: number, y: number) => [number, number, number, number] | Error
) {
  const getImageData = vi.fn((x: number, y: number) => {
    const out = read(x, y);
    if (out instanceof Error) throw out;
    return { data: new Uint8ClampedArray(out) };
  });
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage,
    getImageData,
  } as unknown as CanvasRenderingContext2D);
  return { getImageData, drawImage };
}

describe("isolasi Shadow DOM & siklus hidup Detektor Warna", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as any).EyeDropper;
    delete (globalThis as any).createImageBitmap;
  });

  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
  });

  it("malas membangun DOM: host baru dibuat saat dibuka, terisolasi di Shadow DOM", async () => {
    const h = loadColorPanel();
    await h.ready;

    expect(document.querySelector("#ic-color-root")).toBeNull();
    expect(h.getState().open).toBe(false);

    h.open();
    const host = document.querySelector<HTMLElement>("#ic-color-root")!;
    expect(host).not.toBeNull();
    expect(host.hasAttribute("data-ic-color-host")).toBe(true);
    expect(host.shadowRoot).not.toBeNull();
    expect(host.shadowRoot!.querySelector(".icc-panel")).not.toBeNull();
    // Seluruh kontrol & style berada di dalam shadow root, bukan di dokumen situs.
    expect(document.querySelector(".icc-panel")).toBeNull();
    expect(host.shadowRoot!.querySelectorAll('[role="tab"]')).toHaveLength(5);
    // Tab Aset & Inspect tidak diduplikasi di Detektor Warna.
    const tabNames = [...host.shadowRoot!.querySelectorAll('[role="tab"]')].map((n) => n.textContent);
    expect(tabNames.join(" ")).not.toMatch(/aset|inspect/i);

    h.close();
    expect(host.hidden).toBe(true);
    expect(h.isPicking()).toBe(false);
  });

  it("menjawab IC_COLOR_QUERY & IC_COLOR_TOGGLE serta memberi tahu badge service worker", async () => {
    const h = loadColorPanel();
    await h.ready;
    const sendResponse = vi.fn();

    for (const fn of h.messages) fn({ type: "IC_COLOR_QUERY" }, {}, sendResponse);
    expect(sendResponse).toHaveBeenLastCalledWith({ ok: true, open: false, busy: false });

    for (const fn of h.messages) fn({ type: "IC_COLOR_TOGGLE", open: true }, {}, sendResponse);
    expect(sendResponse).toHaveBeenLastCalledWith({ ok: true, open: true, busy: false });
    expect(h.getState().open).toBe(true);
    expect(h.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "IC_COLOR_STATE", open: true }),
      expect.any(Function)
    );

    for (const fn of h.messages) fn({ type: "IC_COLOR_TOGGLE", open: false }, {}, sendResponse);
    expect(sendResponse).toHaveBeenLastCalledWith({ ok: true, open: false, busy: false });
    expect(h.getState().open).toBe(false);
  });

  it("memasang ulang host bila SPA menghapusnya dari documentElement", async () => {
    const h = loadColorPanel();
    await h.ready;
    h.open();
    const firstHost = document.querySelector("#ic-color-root")!;
    firstHost.remove();
    expect(document.querySelector("#ic-color-root")).toBeNull();

    h.setTab("harmoni");
    expect(document.querySelector("#ic-color-root")).toBe(firstHost);
    expect(firstHost.isConnected).toBe(true);
  });

  it("memulihkan sisi kiri, tab aktif, dan riwayat dari chrome.storage.local", async () => {
    const h = loadColorPanel({
      initialStorage: {
        icColorPrefs: { tab: "riwayat", side: "left", collapsed: false, liveMode: "point" },
        icColorHistory: [{ hex: "#d8380f", role: "piksel", source: "uji", ts: 1700000000000 }],
      },
    });
    await h.ready;
    h.open();
    await Promise.resolve();

    const sr = shadowRoot(h);
    expect(sr.querySelector(".icc-panel")!.classList.contains("side-left")).toBe(true);
    expect(sr.querySelector('[data-tab="riwayat"]')!.getAttribute("aria-selected")).toBe("true");
    expect(h.getState().history[0].hex).toBe("#D8380F");
    expect(sr.querySelector('[data-bind="hist-count"]')!.textContent).toBe("1");

    clickInShadow(h, '[data-act="side"]');
    clickInShadow(h, '[data-act="collapse"]');
    await vi.waitFor(() => {
      expect(h.storage.data.icColorPrefs).toMatchObject({ side: "right", collapsed: true, tab: "riwayat" });
    });
    expect(sr.querySelector<HTMLElement>(".icc-rail")!.hidden).toBe(false);
    expect(sr.querySelector<HTMLElement>(".icc-panel")!.hidden).toBe(true);

    clickInShadow(h, '[data-act="expand"]');
    expect(sr.querySelector<HTMLElement>(".icc-panel")!.hidden).toBe(false);
  });

  it("live gaya: klik meminang warna, menelan klik halaman, dan TIDAK mengubah class/style situs", async () => {
    const h = loadColorPanel();
    await h.ready;
    const btn = document.createElement("button");
    btn.className = "order-1 px-6";
    btn.style.cssText = "color: rgb(255, 253, 247); background-color: rgb(216, 56, 15);";
    btn.textContent = "Simpan";
    document.body.appendChild(btn);
    const before = btn.outerHTML;

    h.startStyleLive();
    expect(h.isPicking()).toBe(true);
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    btn.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(h.getState().current.hex).toBe("#D8380F");
    expect(h.getState().pinned).toBe(true);
    expect(h.isPicking()).toBe(false);
    expect(h.getState().history[0].hex).toBe("#D8380F");
    expect(btn.outerHTML).toBe(before); // tanpa suntikan class / inline style ke elemen situs
    expect(document.documentElement.classList.contains("ic-color-picking")).toBe(false);

    // Memilih kanal lain tidak menduplikasi entri riwayat otomatis.
    const beforeCount = h.getState().history.length;
    const channelBtn = shadowRoot(h).querySelector<HTMLElement>('[data-act="channel"]');
    if (channelBtn) channelBtn.click();
    expect(h.getState().history.length).toBe(beforeCount);
  });

  it("membatasi riwayat 50 entri, dedup beruntun, dan hapus semua dua langkah", async () => {
    let clock = 1_700_000_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => ++clock);
    const h = loadColorPanel();
    await h.ready;
    h.open();

    for (let i = 0; i < 55; i++) {
      const hex = "#" + i.toString(16).padStart(6, "0").toUpperCase();
      h.addToHistory({ hex, role: "piksel", source: "sumber-" + i });
    }
    expect(h.getState().history).toHaveLength(50);
    expect(h.getState().history[0].hex).toBe("#000036");
    expect(h.storage.data.icColorHistory).toHaveLength(50);

    // Entri identik < 4 detik dari sumber sama tidak membanjiri riwayat.
    h.addToHistory({ hex: "#000036", role: "piksel", source: "sumber-54" });
    expect(h.getState().history).toHaveLength(50);
    expect(h.getState().history[0].source).toBe("sumber-54");

    h.setTab("riwayat");
    clickInShadow(h, '[data-act="history-clear"]');
    expect(h.getState().history).toHaveLength(50); // langkah konfirmasi belum disetujui
    clickInShadow(h, '[data-act="history-clear-no"]');
    expect(h.getState().history).toHaveLength(50);
    clickInShadow(h, '[data-act="history-clear"]');
    clickInShadow(h, '[data-act="history-clear-yes"]');
    expect(h.getState().history).toHaveLength(0);
    expect(h.storage.data.icColorHistory).toEqual([]);
  });

  it("klik baris HEX menyalin ke clipboard & pencarian basis 745 bekerja offline", async () => {
    const writeText = setSecureClipboard();
    const h = loadColorPanel();
    await h.ready;
    h.open();
    h.selectColor({ hex: "#D8380F", role: "pipet", source: "uji" }, { record: false });
    h.open();

    clickInShadow(h, ".icc-value");
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith("#D8380F"));
    expect(shadowRoot(h).querySelector(".icc-toast")!.textContent).toContain("tersalin");

    h.setTab("basis");
    const input = shadowRoot(h).querySelector<HTMLInputElement>('[data-field="db-query"]')!;
    input.value = "Grapefruit";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(shadowRoot(h).querySelector('[data-bind="basis-body"]')!.textContent).toContain("#DC381F");
  });

  it("CSS Shadow DOM bebas pola AI-slop (tanpa blur kaca, glow, gradien neon, kartu membulat)", () => {
    const h = loadColorPanel();
    const css = String(h.cssText);
    expect(css).not.toMatch(/backdrop-filter/i);
    expect(css).not.toMatch(/blur\s*\(/i);
    expect(css).not.toMatch(/text-shadow/i);
    expect(css).not.toMatch(/(?:linear|radial)-gradient/i);
    // Satu-satunya pola gradien adalah papan catur netral di belakang swatch alfa.
    expect(css.match(/gradient\(/gi) ?? []).toHaveLength(1);
    expect(css).not.toMatch(/border-radius:\s*[1-9]/i);
    expect(css).toContain("#14130f");
    expect(css).toContain("#efeae0");
    expect(css).toContain("#fffdf7");
    expect(css).toContain("#d8380f");
    expect(css).toContain("tabular-nums");
  });
});

describe("EyeDropper & pengambilan piksel foto", () => {
  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
    setViewport(200, 100);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as any).EyeDropper;
    delete (globalThis as any).createImageBitmap;
  });

  it("EyeDropper sukses merekam HEX piksel layar", async () => {
    (window as any).EyeDropper = class {
      open() {
        return Promise.resolve({ sRGBHex: "#2f6f4e" });
      }
    };
    const h = loadColorPanel();
    await h.ready;
    h.open();

    await expect(h.startEyeDropper()).resolves.toBe(true);
    expect(h.getState().current.hex).toBe("#2F6F4E");
    expect(h.getState().history[0]).toMatchObject({ hex: "#2F6F4E", role: "pipet" });
    expect(h.isBusy()).toBe(false);
  });

  it("AbortError / Escape pada EyeDropper adalah batal normal (bukan galat)", async () => {
    (window as any).EyeDropper = class {
      open() {
        return Promise.reject(new DOMException("The user canceled the selection", "AbortError"));
      }
    };
    const h = loadColorPanel();
    await h.ready;
    h.open();

    await expect(h.startEyeDropper()).resolves.toBe(false);
    expect(h.isBusy()).toBe(false);
    expect(h.getState().history).toHaveLength(0);
    const status = shadowRoot(h).querySelector(".icc-status")!;
    expect(status.classList.contains("is-error")).toBe(false);
    expect(status.textContent).toContain("dibatalkan");
  });

  it("tanpa EyeDropper, tombol dinonaktifkan dengan arahan ke Titik foto", async () => {
    delete (window as any).EyeDropper;
    const h = loadColorPanel();
    await h.ready;
    h.open();

    const eyeBtn = shadowRoot(h).querySelector<HTMLButtonElement>('[data-act="eyedropper"]')!;
    expect(eyeBtn.disabled).toBe(true);
    expect(eyeBtn.textContent).toContain("Titik foto");
    await expect(h.startEyeDropper()).resolves.toBe(false);
    expect(shadowRoot(h).querySelector(".icc-status")!.classList.contains("is-error")).toBe(true);
  });

  it("tangkapan PNG menskalakan DPR 2 dan menyembunyikan lensa SEBELUM captureVisibleTab", async () => {
    let lensHiddenDuringCapture = false;
    const close = vi.fn();
    (globalThis as any).createImageBitmap = vi.fn(async (blob: Blob) => {
      expect(blob.type).toBe("image/png");
      return { width: 400, height: 200, close };
    });
    const canvas = mockCanvasPixel((x, y) => (x === 300 && y === 100 ? [216, 56, 15, 255] : [0, 0, 0, 255]));

    let now = 100_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const h = loadColorPanel({
      onSendMessage: (msg) => {
        if (msg.type === "IC_COLOR_CAPTURE") {
          lensHiddenDuringCapture = h.getEls().lens.hidden;
          return { ok: true, dataUrl: PNG_DATA_URL };
        }
        return undefined;
      },
    });
    await h.ready;
    h.open();
    h.startPointPick();
    h.getEls().lens.hidden = false;

    const area = document.createElement("div");
    document.body.appendChild(area);
    const first = await h.pickPointAt(150, 50, area);

    expect(first).toMatchObject({ ok: true, hex: "#D8380F", x: 300, y: 100 });
    expect(lensHiddenDuringCapture).toBe(true);
    expect(canvas.getImageData).toHaveBeenCalledWith(300, 100, 1, 1);
    expect(close).toHaveBeenCalled();
    expect(h.getState().current.hex).toBe("#D8380F");
    expect(h.isBusy()).toBe(false);

    // Klik kedua dalam jendela cooldown 650 ms tidak memicu tangkapan kedua.
    now += 100;
    const second = await h.pickPointAt(150, 50, area);
    expect(second).toMatchObject({ ok: false, error: "cooldown" });
    const captures = h.sendMessage.mock.calls.filter(([m]) => (m as any).type === "IC_COLOR_CAPTURE");
    expect(captures).toHaveLength(1);
  });

  it("kuota captureVisibleTab habis diterjemahkan ke pesan yang dapat ditindaklanjuti", async () => {
    const h = loadColorPanel({
      onSendMessage: (msg) =>
        msg.type === "IC_COLOR_CAPTURE"
          ? { ok: false, error: "MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND exceeded" }
          : undefined,
    });
    await h.ready;
    h.open();
    const area = document.createElement("div");
    document.body.appendChild(area);

    const res = await h.pickPointAt(20, 20, area);
    expect(res.ok).toBe(false);
    expect(h.isBusy()).toBe(false);
    const status = shadowRoot(h).querySelector(".icc-status")!;
    expect(status.classList.contains("is-error")).toBe(true);
    expect(status.textContent).toContain("Kuota tangkapan browser habis");
    expect(status.textContent).toContain("Pipet layar");
  });

  it("foto same-origin dibaca lewat kanvas tanpa kuota; foto tainted jatuh ke tangkapan PNG", async () => {
    const img = document.createElement("img");
    Object.defineProperty(img, "naturalWidth", { value: 100, configurable: true });
    Object.defineProperty(img, "naturalHeight", { value: 100, configurable: true });
    vi.spyOn(img, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    document.body.appendChild(img);

    // 1) Same-origin bersih: cukup kanvas lokal.
    const clean = mockCanvasPixel((x, y) => (x === 50 && y === 50 ? [47, 111, 78, 255] : [0, 0, 0, 255]));
    const now = 500_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const hClean = loadColorPanel();
    await hClean.ready;
    hClean.open();
    const local = await hClean.pickPointAt(100, 50, img);
    expect(local).toMatchObject({ ok: true, hex: "#2F6F4E", x: 50, y: 50 });
    expect(clean.drawImage).toHaveBeenCalled();
    expect(
      hClean.sendMessage.mock.calls.filter(([m]) => (m as any).type === "IC_COLOR_CAPTURE")
    ).toHaveLength(0);

    vi.restoreAllMocks();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    vi.spyOn(img, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);

    // 2) Kanvas tainted (foto lintas asal tanpa CORS): SecurityError -> captureVisibleTab.
    let calls = 0;
    mockCanvasPixel(() => {
      calls++;
      if (calls === 1) return Object.assign(new Error("The canvas has been tainted"), { name: "SecurityError" });
      return [240, 192, 32, 255];
    });
    (globalThis as any).createImageBitmap = vi.fn(async () => ({ width: 200, height: 100, close: vi.fn() }));
    const hTainted = loadColorPanel({
      onSendMessage: (msg) => (msg.type === "IC_COLOR_CAPTURE" ? { ok: true, dataUrl: PNG_DATA_URL } : undefined),
    });
    await hTainted.ready;
    hTainted.open();
    const viaSw = await hTainted.pickPointAt(100, 50, img);
    expect(viaSw).toMatchObject({ ok: true, hex: "#F0C020" });
    expect(calls).toBe(2);
    expect(hTainted.getState().current.source).toContain("lintas asal");
  });
});

describe("regresi visual: lawan kontras, lensa & tangga harmoni", () => {
  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function rect(left: number, top: number, width: number, height: number): DOMRect {
    return {
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    } as DOMRect;
  }

  it("lawan otomatis elemen tidak bocor ke piksel; kunci kustom & Balik lawan bekerja simetris", async () => {
    const cta = document.createElement("button");
    cta.id = "cta";
    cta.textContent = "Pesan";
    cta.style.cssText = "background:#d8380f;color:#fffdf7;border:1px solid #14130f";
    vi.spyOn(cta, "getBoundingClientRect").mockReturnValue(rect(100, 100, 120, 40));
    document.body.appendChild(cta);

    const h = loadColorPanel();
    await h.ready;
    h.open();
    h.inspectElement(cta, { pin: true });

    expect(h.getState().current.hex).toBe("#D8380F");
    expect(h.getState().current.compareHex).toBe("#FFFDF7");
    expect(h.getState().customCompare).toBeNull();
    const readout = () => shadowRoot(h).querySelector('[data-bind="live-readout"]')!;
    expect(readout().textContent).toContain("Lawan elemen");
    expect(readout().querySelectorAll('[data-act="resume-live"]')).toHaveLength(0);
    expect(
      readout().querySelector<HTMLButtonElement>('[data-act="compare-swap"]')!.disabled
    ).toBe(false);

    // Memilih piksel baru tidak boleh mewarisi #FFFDF7 sebagai "Kustom".
    h.selectColor({ hex: "#2B4C7E", role: "piksel", source: "Piksel foto", tag: "<img#foto>" });
    expect(h.getState().current.compareHex).toBeNull();
    expect(h.getState().customCompare).toBeNull();
    expect(readout().textContent).not.toContain("Kustom");
    expect(
      readout().querySelector<HTMLButtonElement>('[data-act="compare-swap"]')!.disabled
    ).toBe(true);

    // Kunci lawan kustom lewat form Ukur -> bertahan saat warna aktif berganti.
    const input = readout().querySelector<HTMLInputElement>('[data-field="compare"]')!;
    input.value = "#F0C020";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    readout()
      .querySelector<HTMLFormElement>('[data-form="compare"]')!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(h.getState().customCompare).toBe("#F0C020");

    h.selectColor({ hex: "#14130F", role: "pipet", source: "Pipet layar" });
    expect(readout().textContent).toContain("Kustom");
    expect(readout().textContent).toContain("#F0C020");

    const before = h.contrastRatio("#14130F", "#F0C020");
    clickInShadow(h, '[data-act="compare-swap"]');
    expect(h.getState().current.hex).toBe("#F0C020");
    expect(h.getState().customCompare).toBe("#14130F");
    expect(h.contrastRatio(h.getState().current.hex, "#14130F")).toBeCloseTo(before, 10);
    expect(shadowRoot(h).querySelector(".icc-status")!.textContent).toContain("Dibalik: #F0C020 vs #14130F");

    clickInShadow(h, '[data-act="compare-clear"]');
    expect(h.getState().customCompare).toBeNull();
    expect(readout().textContent).not.toContain("Kustom");
  });

  it("lensa berpindah ke target titik foto dan disembunyikan di luar tab Live", async () => {
    const cta = document.createElement("button");
    cta.id = "cta";
    cta.textContent = "Pesan";
    cta.style.cssText = "background:#d8380f;color:#fffdf7";
    vi.spyOn(cta, "getBoundingClientRect").mockReturnValue(rect(100, 100, 120, 40));
    const img = document.createElement("img");
    img.id = "foto";
    Object.defineProperty(img, "naturalWidth", { value: 100, configurable: true });
    Object.defineProperty(img, "naturalHeight", { value: 100, configurable: true });
    vi.spyOn(img, "getBoundingClientRect").mockReturnValue(rect(20, 20, 200, 100));
    document.body.append(cta, img);

    mockCanvasPixel(() => [43, 76, 126, 255]);
    const h = loadColorPanel();
    await h.ready;
    h.open();
    h.inspectElement(cta, { pin: true });
    expect(h.getState().lastElement).toBe(cta);
    expect(h.getEls().lens.hidden).toBe(false);
    expect(h.getEls().lensBox.style.width).toBe("120px");

    h.setTab("palet");
    expect(h.getEls().lens.hidden).toBe(true);
    window.dispatchEvent(new Event("resize"));
    expect(h.getEls().lens.hidden).toBe(true);

    h.setTab("live");
    expect(h.getEls().lens.hidden).toBe(false);

    await h.pickPointAt(60, 40, img);
    expect(h.getState().current.hex).toBe("#2B4C7E");
    expect(h.getState().lastElement).toBe(img);
    expect(h.getEls().lensBox.style.width).toBe("200px");
    expect(h.getEls().lensTag.textContent).toContain("<img#foto>");
    expect(h.getEls().lensTag.textContent).not.toContain("#cta");
  });

  it("tangga luminans memakai strip tanpa bungkus & token non-warna memakai tanda pisah", async () => {
    const h = loadColorPanel();
    await h.ready;
    h.open();
    h.setTab("harmoni");
    const tones = shadowRoot(h).querySelectorAll(".icc-h-strip-tones > .icc-chip-tone");
    expect(tones).toHaveLength(7);
    expect(String(h.cssText)).toContain(".icc-h-strip-tones { flex-wrap: nowrap");
    expect(String(h.cssText)).toContain(".icc-chip.icc-chip-tone { min-width: 0; flex: 1 1 0; }");
    const shadows = String(h.cssText).match(/box-shadow:\s*[^;}]+/g) ?? [];
    for (const decl of shadows) {
      expect(decl).toMatch(
        /^box-shadow: (none|inset [23]px?[^;]+|inset 0 -2px 0 #d8380f|0 13px 0 #d8380f|13px 0 0 #d8380f)$/
      );
    }
  });
});
