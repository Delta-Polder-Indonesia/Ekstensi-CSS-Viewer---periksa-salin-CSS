import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadContent, loadApi } from "./helpers/extension";

/** jsdom tidak punya layout: rect & scroll disuntik manual. */
function stubRect(el: Element, rect: Partial<DOMRect>) {
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
    ...rect,
  } as DOMRect);
}

function setScroll(x: number, y: number) {
  Object.defineProperty(window, "scrollX", { value: x, configurable: true });
  Object.defineProperty(window, "scrollY", { value: y, configurable: true });
}

describe("B11 — blok Ukuran memakai koordinat dokumen untuk x DAN y", () => {
  let h: ReturnType<typeof loadContent>;

  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
    h = loadContent();
    setScroll(0, 0);
  });

  it("menambahkan scrollX ke x dan scrollY ke y", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    stubRect(el, { left: 96, top: 100, width: 385.328, height: 134 });
    setScroll(40, 335);

    const line = h.identityBlock(el)
      .split("\n")
      .find((l: string) => l.includes("Ukuran"))!;

    expect(line).toContain("385 x 134 px");
    // x = 96 + 40, y = 100 + 335
    expect(line).toContain("(x=136, y=435)");
  });

  it("tanpa scroll nilainya sama dengan rect (tidak dobel hitung)", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    stubRect(el, { left: 10, top: 20, width: 50, height: 60 });
    setScroll(0, 0);

    const line = h.identityBlock(el)
      .split("\n")
      .find((l: string) => l.includes("Ukuran"))!;

    expect(line).toContain("(x=10, y=20)");
    expect(line).not.toContain("(x=10, y=40)");
  });
});

describe("border-color: satu baris bila seragam, per sisi bila berbeda", () => {
  let h: ReturnType<typeof loadContent>;

  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
    h = loadContent();
  });

  const fakeStyle = (over: Record<string, string>) =>
    ({
      borderTopColor: "rgb(229, 231, 235)",
      borderRightColor: "rgb(229, 231, 235)",
      borderBottomColor: "rgb(229, 231, 235)",
      borderLeftColor: "rgb(229, 231, 235)",
      borderTopWidth: "1px",
      borderRightWidth: "1px",
      borderBottomWidth: "1px",
      borderLeftWidth: "1px",
      ...over,
    }) as unknown as CSSStyleDeclaration;

  it("keempat sisi sama -> satu baris 'border-color'", () => {
    const lines = h.borderColorLines(fakeStyle({}));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("border-color");
    expect(lines[0]).toContain("#E5E7EB");
  });

  it("sisi berbeda -> dirinci hanya untuk sisi berlebar > 0", () => {
    const lines = h.borderColorLines(
      fakeStyle({
        borderTopColor: "rgb(216, 56, 15)",
        borderLeftColor: "rgb(20, 19, 15)",
        borderRightWidth: "0px",
        borderBottomWidth: "0px",
        borderRightColor: "rgb(1, 2, 3)",
        borderBottomColor: "rgb(4, 5, 6)",
      })
    );
    const joined = lines.join("\n");
    expect(joined).toContain("border-top-color");
    expect(joined).toContain("#D8380F");
    expect(joined).toContain("border-left-color");
    expect(joined).toContain("#14130F");
    // Sisi berlebar 0 tidak dilaporkan.
    expect(joined).not.toContain("border-right-color");
    expect(joined).not.toContain("border-bottom-color");
  });

  it("warna berbeda tetapi semua lebar 0 -> tetap satu baris (info tidak hilang)", () => {
    const lines = h.borderColorLines(
      fakeStyle({
        borderTopColor: "rgb(1, 1, 1)",
        borderRightColor: "rgb(2, 2, 2)",
        borderTopWidth: "0px",
        borderRightWidth: "0px",
        borderBottomWidth: "0px",
        borderLeftWidth: "0px",
      })
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("border-color");
  });
});

describe("batas ukuran output SVG (MAX_SVG)", () => {
  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
    // content.js harus dievaluasi agar window.__IC__ (buildPayload) tersedia.
    loadContent();
  });

  function bigSvg(px: number) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const parts: string[] = [];
    for (let i = 0; i < px; i++) {
      parts.push(`<path d="M${i},${i} L${i + 10},${i + 10} Z" fill="#123456"/>`);
    }
    svg.innerHTML = parts.join("");
    document.body.appendChild(svg);
    return svg;
  }

  it("SVG kecil ditampilkan utuh tanpa keterangan potong", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.innerHTML = '<rect width="10" height="10" fill="#fff"/>';
    document.body.appendChild(svg);

    const out = loadApi().buildPayload(svg, "aset");
    expect(out).toContain("SVG");
    expect(out).toContain("<rect");
    expect(out).not.toContain("dipotong");
  });

  it("SVG besar dipotong 2000 karakter + keterangan ukuran asli", () => {
    const svg = bigSvg(300);
    const out = loadApi().buildPayload(svg, "aset");
    const raw = new XMLSerializer().serializeToString(svg);

    expect(raw.length).toBeGreaterThan(2000);
    expect(out).toContain("dipotong, 2000/" + raw.length + " karakter");
    // Bagian yang disalin kira-kira sebatas batas, bukan seluruh sprite.
    expect(out.length).toBeLessThan(raw.length);
  });

  it("mode lengkap juga terkena batas (bukan hanya mode aset)", () => {
    const svg = bigSvg(300);
    const out = loadApi().buildPayload(svg, "lengkap");
    expect(out).toContain("dipotong, 2000/");
  });
});
