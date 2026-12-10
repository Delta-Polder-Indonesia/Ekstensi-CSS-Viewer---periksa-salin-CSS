import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadColorPanel, type ColorPanelHarness } from "./helpers/extension";

function rect(el: Element, r: { left: number; top: number; width: number; height: number }) {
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

type StyleMap = Map<Element, Record<string, string>>;

/** Bungkus getComputedStyle agar properti SVG/border deterministik di jsdom. */
function mockStyles(overrides: StyleMap) {
  const original = window.getComputedStyle.bind(window);
  return vi.spyOn(window, "getComputedStyle").mockImplementation((el: Element) => {
    const base = original(el);
    const over = overrides.get(el);
    if (!over) return base;
    // Proxy get-only: menimpa properti CSSStyleProperties jsdom lewat Object.assign
    // akan memanggil setter IDL pada receiver yang bukan CSSStyleProperties.
    return new Proxy(base, {
      get(target, prop) {
        if (typeof prop === "string" && prop in over) return over[prop];
        const value = Reflect.get(target, prop, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });
}

describe("matematika & parser warna Detektor Warna", () => {
  let h: ColorPanelHarness;

  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
    h = loadColorPanel();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as any).EyeDropper;
    delete (globalThis as any).createImageBitmap;
  });

  it("mem-parse HEX 3/4/6/8 digit serta format rgb()/rgba() koma & spasi", () => {
    expect(h.parseColor("#d83")).toEqual({ r: 221, g: 136, b: 51, a: 1 });
    expect(h.parseColor("#D8380F")).toEqual({ r: 216, g: 56, b: 15, a: 1 });
    expect(h.parseColor("#00000080")).toEqual({ r: 0, g: 0, b: 0, a: 0.502 });
    expect(h.parseColor("#F00C")).toMatchObject({ r: 255, g: 0, b: 0, a: 0.8 });
    expect(h.parseColor("rgb(216, 56, 15)")).toEqual({ r: 216, g: 56, b: 15, a: 1 });
    expect(h.parseColor("rgba(20, 19, 15, 0.5)")).toEqual({ r: 20, g: 19, b: 15, a: 0.5 });
    expect(h.parseColor("rgb(216 56 15 / 50%)")).toEqual({ r: 216, g: 56, b: 15, a: 0.5 });
    expect(h.parseColor("rgb(100% 0% 50%)")).toEqual({ r: 255, g: 0, b: 128, a: 1 });
    expect(h.parseColor("transparent")).toEqual({ r: 0, g: 0, b: 0, a: 0 });
    expect(h.parseColor("none")).toBeNull();
    expect(h.parseColor("currentColor")).toBeNull();
    expect(h.parseColor("url(#grad)")).toBeNull();
    expect(h.parseColor("#12345")).toBeNull();
  });

  it("mem-parse hsl(), color(srgb / srgb-linear / display-p3), dan oklch()", () => {
    expect(h.hslToHex(0, 100, 50)).toBe("#FF0000");
    expect(h.parseColor("hsl(0, 100%, 50%)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(h.parseColor("hsl(0.333333turn 100% 50% / 25%)")).toEqual({ r: 0, g: 255, b: 0, a: 0.25 });
    expect(h.parseColor("color(srgb 1 0 0)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(h.parseColor("color(srgb-linear 1 1 1 / 0.5)")).toEqual({ r: 255, g: 255, b: 255, a: 0.5 });
    expect(h.parseColor("color(srgb-linear 0 0 0)")).toEqual({ r: 0, g: 0, b: 0, a: 1 });

    const p3White = h.parseColor("color(display-p3 1 1 1)");
    expect(p3White).toEqual({ r: 255, g: 255, b: 255, a: 1 });

    // Referensi OKLCH untuk merah primer sRGB (toleransi pembulatan matriks ±2).
    const okRed = h.parseColor("oklch(0.627955 0.257683 29.234)");
    expect(Math.abs(okRed.r - 255)).toBeLessThanOrEqual(2);
    expect(okRed.g).toBeLessThanOrEqual(3);
    expect(okRed.b).toBeLessThanOrEqual(3);
  });

  it("komposit alfa, format RGB/HSL, dan roundtrip HSL konsisten", () => {
    const halfBlack = h.parseColor("rgba(0, 0, 0, 0.5)");
    expect(h.formatHex(h.compositeOver(halfBlack, { r: 255, g: 255, b: 255, a: 1 }))).toBe("#808080");
    expect(h.formatRgb({ r: 216, g: 56, b: 15, a: 0.5 })).toBe("rgb(216 56 15 / 0.5)");
    expect(h.formatHsl({ r: 255, g: 0, b: 0, a: 1 })).toBe("hsl(0 100% 50%)");

    for (const hex of ["#D8380F", "#14130F", "#EFEAE0", "#F0C020", "#2B4C7E"]) {
      const hsl = h.rgbToHsl(h.hexToRgb(hex));
      const back = h.hslToRgb(hsl.h, hsl.s, hsl.l);
      const orig = h.hexToRgb(hex);
      // Pembulatan HSL ke bilangan bulat memberi toleransi kecil per kanal.
      for (const k of ["r", "g", "b"] as const) {
        expect(Math.abs(back[k] - orig[k])).toBeLessThanOrEqual(6);
      }
    }
  });

  it("kontras WCAG: hitam/putih 21:1 AAA, warna sama 1:1 Gagal, ambang AA & teks besar", () => {
    expect(h.contrastRatio("#000000", "#FFFFFF")).toBe(21);
    expect(h.contrastRatio("#FFFFFF", "#000000")).toBe(21);
    expect(h.contrastInfo("#000000", "#FFFFFF")).toMatchObject({
      ratio: 21,
      grade: "AAA",
      normalAA: true,
      normalAAA: true,
      largeAA: true,
    });
    expect(h.contrastInfo("#D8380F", "#D8380F")).toMatchObject({ ratio: 1, grade: "Gagal" });

    // #767676 vs putih = 4,54:1 (lolos AA normal, gagal AAA).
    const aa = h.contrastInfo("#767676", "#FFFFFF");
    expect(aa.ratio).toBeGreaterThanOrEqual(4.5);
    expect(aa.ratio).toBeLessThan(7);
    expect(aa.grade).toBe("AA");

    // #949494 vs putih ≈ 3,03:1 (hanya lolos AA teks besar).
    const large = h.contrastInfo("#949494", "#FFFFFF");
    expect(large.ratio).toBeGreaterThanOrEqual(3);
    expect(large.ratio).toBeLessThan(4.5);
    expect(large.grade).toBe("AA Besar");
  });

  it("harmoni HSL & tangga luminans menghasilkan HEX valid", () => {
    const groups = h.harmony("#FF0000");
    const byName = Object.fromEntries(groups.map((g: any) => [g.group, g.items.map((i: any) => i.hex)]));
    expect(byName["Komplementer"]).toEqual(["#00FFFF"]);
    expect(byName["Triadik"]).toEqual(["#00FF00", "#0000FF"]);
    expect(byName["Analog"]).toEqual(["#FF0080", "#FF8000"]);

    const gray = h.harmony("#808080");
    for (const g of gray) for (const item of g.items) expect(item.hex).toBe("#808080");

    const tones = h.shades("#D8380F");
    expect(tones).toHaveLength(7);
    for (const t of tones) expect(t.hex).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe("pencocokan & pencarian 745 nama warna lokal", () => {
  let h: ColorPanelHarness;
  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
    h = loadColorPanel();
  });

  it("membedakan '=' persis dari '≈' terdekat beserta acuan & jarak RGB", () => {
    expect(h.matchColor("#000000")).toEqual({ name: "Black (W3C)", exact: true, refHex: "#000000", distance: 0 });
    expect(h.matchColor("#ffffff")).toEqual({ name: "White (W3C)", exact: true, refHex: "#FFFFFF", distance: 0 });
    expect(h.matchColor("#D8380F")).toEqual({
      name: "Grapefruit",
      exact: false,
      refHex: "#DC381F",
      distance: 16.49,
    });
    expect(h.matchColor("#14130F")).toEqual({
      name: "Night",
      exact: false,
      refHex: "#0C090A",
      distance: 13.75,
    });
    expect(h.matchColor("#EFEAE0")).toEqual({
      name: "White Yellow",
      exact: false,
      refHex: "#F2F0DF",
      distance: 6.78,
    });
  });

  it("mencari berdasarkan nama (case-insensitive) dan awalan #HEX", () => {
    const grapefruit = h.searchDatabase("grapefruit");
    expect(grapefruit.rows.some((r: any) => r.name === "Grapefruit" && r.hex === "#DC381F")).toBe(true);

    const prefix = h.searchDatabase("#dc38");
    expect(prefix.rows.length).toBeGreaterThan(0);
    expect(prefix.rows.every((r: any) => r.hex.startsWith("#DC38"))).toBe(true);
    expect(prefix.rows.some((r: any) => r.hex === "#DC381F")).toBe(true);

    const all = h.searchDatabase("", 745);
    expect(all.rows).toHaveLength(745);
    expect(all.total).toBe(745);
    expect(h.searchDatabase("nama-yang-tidak-ada-xyz").rows).toHaveLength(0);
  });
});

describe("latar efektif & kanal warna elemen / SVG", () => {
  let h: ColorPanelHarness;
  let styles: StyleMap;

  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
    h = loadColorPanel();
    styles = new Map();
    mockStyles(styles);
  });

  afterEach(() => vi.restoreAllMocks());

  it("area transparan kosong memakai latar efektif leluhur, BUKAN jatuh buta ke warna teks", () => {
    const section = document.createElement("section");
    const empty = document.createElement("div");
    section.appendChild(empty);
    document.body.appendChild(section);
    styles.set(section, {
      backgroundColor: "rgb(239, 234, 224)",
      color: "rgb(216, 56, 15)",
    });
    styles.set(empty, {
      backgroundColor: "rgba(0, 0, 0, 0)",
      color: "rgb(216, 56, 15)",
    });

    const details = h.getElementColors(empty);
    expect(details.primaryRole).toBe("latarEfektif");
    expect(details.primaryHex).toBe("#EFEAE0");
    expect(details.primaryHex).not.toBe("#D8380F");
    expect(details.background.source).toBe(section);
    // Warna teks warisan tetap tersedia sebagai kanal terpisah bila dibutuhkan.
    const roles = details.channels.map((c: any) => c.role);
    expect(roles).toContain("latarEfektif");
    expect(roles).toContain("teks");
  });

  it("mengomposit latar semi-transparan di atas latar leluhur dari root ke elemen", () => {
    const parent = document.createElement("div");
    const child = document.createElement("div");
    parent.appendChild(child);
    document.body.appendChild(parent);
    styles.set(parent, { backgroundColor: "rgb(255, 255, 255)", color: "rgb(0, 0, 0)" });
    styles.set(child, { backgroundColor: "rgba(0, 0, 0, 0.5)", color: "rgb(255, 255, 255)" });

    const bg = h.effectiveBackground(child);
    expect(bg.hex).toBe("#808080");
    expect(bg.ownHex).toBe("#808080");
    expect(bg.own.a).toBe(0.5);
  });

  it("tombol melaporkan teks + latar + lawan kontras otomatis, serta batas per sisi", () => {
    const btn = document.createElement("button");
    btn.className = "primary";
    btn.textContent = "Simpan";
    document.body.appendChild(btn);
    styles.set(btn, {
      color: "rgb(255, 253, 247)",
      backgroundColor: "rgb(216, 56, 15)",
      backgroundImage: "none",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "rgb(20, 19, 15)",
      borderLeftWidth: "1px",
      borderLeftStyle: "solid",
      borderLeftColor: "rgb(240, 192, 32)",
      borderRightWidth: "0px",
      borderRightStyle: "none",
      borderRightColor: "rgb(1, 2, 3)",
      borderBottomWidth: "0px",
      borderBottomStyle: "none",
      borderBottomColor: "rgb(4, 5, 6)",
    });

    const d = h.getElementColors(btn);
    expect(d.primaryRole).toBe("latar");
    expect(d.primaryHex).toBe("#D8380F");
    expect(d.compareHex).toBe("#FFFDF7");
    const roles = d.channels.map((c: any) => c.role);
    expect(roles).toEqual(expect.arrayContaining(["teks", "latar", "batas"]));
    const textCh = d.channels.find((c: any) => c.role === "teks");
    const bgCh = d.channels.find((c: any) => c.role === "latar");
    expect(textCh.hex).toBe("#FFFDF7");
    expect(textCh.compareHex).toBe("#D8380F");
    expect(bgCh.hex).toBe("#D8380F");
    expect(bgCh.compareHex).toBe("#FFFDF7");
    expect(d.borders).toEqual([
      { side: "atas", width: 1, hex: "#14130F" },
      { side: "kiri", width: 1, hex: "#F0C020" },
    ]);
  });

  it("SVG memprioritaskan fill lalu stroke tanpa mencampurnya dengan warna CSS HTML", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    svg.append(path, line);
    document.body.appendChild(svg);
    styles.set(path, {
      color: "rgb(1, 1, 1)",
      backgroundColor: "rgba(0, 0, 0, 0)",
      fill: "rgb(47, 111, 78)",
      stroke: "rgb(20, 19, 15)",
      strokeWidth: "2",
    });
    styles.set(line, {
      color: "rgb(1, 1, 1)",
      backgroundColor: "rgba(0, 0, 0, 0)",
      fill: "rgb(0, 0, 0)",
      stroke: "rgb(43, 76, 126)",
      strokeWidth: "1.5",
    });

    const p = h.getElementColors(path);
    expect(p.primaryRole).toBe("fill");
    expect(p.primaryHex).toBe("#2F6F4E");
    expect(p.stroke).toBe("#14130F");

    const l = h.getElementColors(line);
    expect(l.fill).toBeNull(); // <line> tidak punya area isi.
    expect(l.primaryRole).toBe("stroke");
    expect(l.primaryHex).toBe("#2B4C7E");
  });

  it("menolak membaca host UI ekstensi / menghiraukan elemen UI milik alat", () => {
    const ui = document.createElement("div");
    ui.setAttribute("data-ic-color-host", "");
    const inside = document.createElement("span");
    ui.appendChild(inside);
    document.body.appendChild(ui);
    expect(h.inspectElement(inside)).toBeNull();
  });
});

describe("pemindaian palet halaman, token :root, dan ekspor", () => {
  let h: ColorPanelHarness;
  let styles: StyleMap;

  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
    h = loadColorPanel();
    styles = new Map();
    mockStyles(styles);
  });

  afterEach(() => vi.restoreAllMocks());

  it("menghitung pemakaian warna per peran, melewati UI ekstensi, dan membaca token :root", () => {
    const sheet = document.createElement("style");
    sheet.textContent =
      ":root { --brand: #D8380F; --spasi: 8px; --tinta: rgb(20 19 15); } " +
      "@media (min-width: 1px) { :root { --aksen: #F0C020; } } " +
      ".bukan-root { --diabaikan: #123456; }";
    document.head.appendChild(sheet);
    document.documentElement.style.setProperty("--inline-token", "#2F6F4E");

    const a = document.createElement("div");
    const b = document.createElement("div");
    const hidden = document.createElement("div");
    const ui = document.createElement("div");
    ui.setAttribute("data-ic-color-host", "");
    const uiChild = document.createElement("div");
    ui.appendChild(uiChild);
    document.body.append(a, b, hidden, ui);

    styles.set(a, {
      display: "block",
      visibility: "visible",
      opacity: "1",
      color: "rgb(20, 19, 15)",
      backgroundColor: "rgb(216, 56, 15)",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "rgb(20, 19, 15)",
      borderRightWidth: "0px",
      borderBottomWidth: "0px",
      borderLeftWidth: "0px",
    });
    styles.set(b, {
      display: "block",
      visibility: "visible",
      opacity: "1",
      color: "rgb(20, 19, 15)",
      backgroundColor: "rgb(216, 56, 15)",
      borderTopWidth: "0px",
      borderRightWidth: "0px",
      borderBottomWidth: "0px",
      borderLeftWidth: "0px",
    });
    styles.set(hidden, { display: "none", color: "rgb(9, 9, 9)" });
    styles.set(uiChild, {
      display: "block",
      visibility: "visible",
      opacity: "1",
      color: "rgb(255, 0, 255)",
      backgroundColor: "rgb(0, 255, 255)",
    });

    const scan = h.scanPagePalette(document);
    const orange = scan.colors.find((c: any) => c.hex === "#D8380F");
    const ink = scan.colors.find((c: any) => c.hex === "#14130F");
    expect(orange).toMatchObject({ count: 2, latar: 2, name: "Grapefruit", exact: false });
    expect(ink.count).toBe(3); // 2 teks + 1 sisi batas atas pada elemen `a`.
    expect(scan.colors.some((c: any) => c.hex === "#FF00FF" || c.hex === "#00FFFF")).toBe(false);

    const names = scan.rootTokens.map((t: any) => t.name);
    expect(names).toEqual(
      expect.arrayContaining(["--inline-token", "--brand", "--spasi", "--tinta", "--aksen"])
    );
    expect(names).not.toContain("--diabaikan");
    expect(scan.rootTokens.find((t: any) => t.name === "--brand").hex).toBe("#D8380F");
    expect(scan.rootTokens.find((t: any) => t.name === "--spasi").hex).toBeNull();

    const css = h.buildCssVariables(scan.colors, scan.rootTokens, scan);
    expect(css).toContain(":root {");
    expect(css).toContain("--ic-color-01: #14130F;");
    expect(css).toContain("--brand: #D8380F;");
    expect(css).toContain("--inline-token: #2F6F4E;");
    // Setiap token asli hanya ditulis sekali.
    expect(css.match(/--brand:/g)).toHaveLength(1);

    const hexList = h.buildHexList(scan.colors).split("\n");
    expect(hexList).toContain("#D8380F");
    expect(hexList).toHaveLength(scan.colors.length);

    const json = JSON.parse(h.buildPaletteJson(scan));
    expect(json.colors).toHaveLength(scan.colors.length);
    expect(json.rootTokens.length).toBe(scan.rootTokens.length);
  });

  it("menetralkan upaya penutupan komentar pada URL / nilai token di ekspor CSS", () => {
    const css = h.buildCssVariables(
      [{ hex: "#D8380F", name: "jahat */ body { display:none } /*", count: 1, latar: 1 }],
      [{ name: "--x", value: "red; } */ body{color:red}/*", selector: ":root" }],
      { url: "https://contoh.test/ */ body{display:none}" }
    );
    expect(css).not.toContain("*/ body");
    expect(css).not.toContain("red; } */");
  });

  it("membatasi jumlah elemen sesuai opsi maxElements", () => {
    for (let i = 0; i < 5; i++) {
      const d = document.createElement("div");
      styles.set(d, { display: "block", visibility: "visible", opacity: "1", color: "rgb(0,0,0)" });
      document.body.appendChild(d);
    }
    const scan = h.scanPagePalette(document, { maxElements: 3 });
    expect(scan.elementsScanned).toBe(3);
    expect(scan.truncated).toBe(true);
  });
});

describe("pemetaan titik foto (object-fit) & sanitasi penyimpanan", () => {
  let h: ColorPanelHarness;
  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
    h = loadColorPanel();
  });
  afterEach(() => vi.restoreAllMocks());

  function makeImg(nw: number, nh: number, box = { left: 100, top: 50, width: 200, height: 200 }) {
    const img = document.createElement("img");
    Object.defineProperty(img, "naturalWidth", { value: nw, configurable: true });
    Object.defineProperty(img, "naturalHeight", { value: nh, configurable: true });
    rect(img, box);
    document.body.appendChild(img);
    return img;
  }

  const baseStyle = {
    borderLeftWidth: "0px",
    borderRightWidth: "0px",
    borderTopWidth: "0px",
    borderBottomWidth: "0px",
    paddingLeft: "0px",
    paddingRight: "0px",
    paddingTop: "0px",
    paddingBottom: "0px",
    objectFit: "fill",
    objectPosition: "50% 50%",
  };

  it("object-fit: fill memetakan proporsional ke piksel natural", () => {
    const img = makeImg(400, 400);
    expect(h.mapPointToImage(img, 100, 50, baseStyle)).toMatchObject({ x: 0, y: 0, inside: true });
    expect(h.mapPointToImage(img, 299, 249, baseStyle)).toMatchObject({ x: 398, y: 398, inside: true });
  });

  it("object-fit: contain menandai area letterbox sebagai di luar gambar (inside:false)", () => {
    // Foto 400x100 di dalam kotak 200x200 -> tinggi tergambar 50px, offset atas 75px.
    const img = makeImg(400, 100);
    const st = { ...baseStyle, objectFit: "contain" };
    expect(h.mapPointToImage(img, 200, 60, st)?.inside).toBe(false); // pita atas kosong
    expect(h.mapPointToImage(img, 200, 240, st)?.inside).toBe(false); // pita bawah kosong
    expect(h.mapPointToImage(img, 150, 150, st)).toMatchObject({ x: 100, y: 50, inside: true });
  });

  it("object-fit: cover memperhitungkan pemangkasan & object-position", () => {
    // Foto 400x100 di kotak 200x200 -> skala cover = 2, lebar tergambar 800px, crop 600px.
    const img = makeImg(400, 100);
    const center = h.mapPointToImage(img, 100, 150, { ...baseStyle, objectFit: "cover" });
    expect(center).toMatchObject({ x: 150, y: 50, inside: true });
    const leftTop = h.mapPointToImage(img, 100, 150, {
      ...baseStyle,
      objectFit: "cover",
      objectPosition: "left top",
    });
    expect(leftTop).toMatchObject({ x: 0, y: 50, inside: true });
  });

  it("border & padding digeser keluar dari content box", () => {
    const img = makeImg(100, 100);
    const st = {
      ...baseStyle,
      borderLeftWidth: "10px",
      borderTopWidth: "10px",
      paddingLeft: "10px",
      paddingTop: "10px",
      objectFit: "none",
      objectPosition: "0% 0%",
    };
    // Content box mulai di (120, 70), skala 1:1 natural 100x100.
    expect(h.mapPointToImage(img, 120, 70, st)).toMatchObject({ x: 0, y: 0, inside: true });
    expect(h.mapPointToImage(img, 130, 80, st)).toMatchObject({ x: 10, y: 10, inside: true });
  });

  it("sanitizeHistory memotong 50 entri, membuang HEX rusak, dan menormalkan huruf besar", () => {
    const raw = [
      ...Array.from({ length: 60 }, (_, i) => ({
        hex: i === 0 ? "#d8380f" : `#0000${(i % 255).toString(16).padStart(2, "0")}`,
        role: i === 0 ? "piksel" : "peran-ngawur",
        source: "x".repeat(300),
        ts: 1000 + i,
      })),
      { hex: "bukan-warna" },
      null,
    ];
    const clean = h.sanitizeHistory(raw);
    expect(clean).toHaveLength(50);
    expect(clean[0]).toMatchObject({ hex: "#D8380F", role: "piksel", ts: 1000 });
    expect(clean[0].source).toHaveLength(120);
    expect(clean[1].role).toBe("piksel");
  });

  it("sanitizePrefs hanya menerima tab/sisi/mode yang dikenal", () => {
    expect(h.sanitizePrefs({ tab: "aset", side: "atas", collapsed: "ya", liveMode: "inspect" })).toEqual({
      tab: "live",
      side: "right",
      collapsed: false,
      liveMode: "style",
    });
    expect(h.sanitizePrefs({ tab: "palet", side: "left", collapsed: true, liveMode: "point" })).toEqual({
      tab: "palet",
      side: "left",
      collapsed: true,
      liveMode: "point",
    });
  });
});
