import { beforeEach, describe, expect, it } from "vitest";
import { loadContent } from "./helpers/extension";

function xpathResolves(doc: Document, path: string): boolean {
  try {
    return doc.evaluate(path, doc, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null)
      .singleNodeValue !== null;
  } catch {
    return false; // sintaks XPath tidak valid
  }
}

describe("S8 — shortXPath menghasilkan XPath yang valid", () => {
  let h: ReturnType<typeof loadContent>;

  beforeEach(() => {
    document.documentElement.innerHTML = [
      "<head></head>",
      "<body>",
      '  <div id="app">',
      "    <section>",
      "      <p>satu</p>",
      "      <p>dua</p>",
      "    </section>",
      '    <div class="no-id"><span>tiga</span></div>',
      "  </div>",
      "  <main><article><span>empat</span></article></main>",
      "</body>",
    ].join("");
    h = loadContent();
  });

  // Overlay UI content.js juga berada di <html>; jangan ikut diuji sebagai
  // elemen halaman (ia bukan target inspeksi).
  const pageNodes = () =>
    Array.from(document.body.querySelectorAll("*")).filter(
      (el) => !el.closest("[data-ic-ui]")
    );

  it("tidak pernah menghasilkan '///'", () => {
    [document.body, ...pageNodes()].forEach((el) => {
      expect(h.shortXPath(el)).not.toContain("///");
    });
  });

  it("menghasilkan ungkapan XPath yang dapat dievaluasi", () => {
    pageNodes().forEach((el) => {
      const path = h.shortXPath(el);
      expect(xpathResolves(document, path), `XPath tidak valid: ${path}`).toBe(true);
    });
  });

  it("menunjuk elemen yang benar (leluhur ber-id)", () => {
    const span = document.querySelector(".no-id span")!;
    const path = h.shortXPath(span);
    expect(path.startsWith('//*[@id="app"]')).toBe(true);
    expect(document.evaluate(path, document, null, 9, null).singleNodeValue).toBe(span);
  });

  it("elemen ber-id langsung memakai '//*[@id=\"…\"]'", () => {
    expect(h.shortXPath(document.getElementById("app")!)).toBe('//*[@id="app"]');
  });

  it("elemen tanpa leluhur ber-id memakai jalur absolut dari /html", () => {
    const span = document.querySelector("article span")!;
    const path = h.shortXPath(span);
    expect(path.startsWith("/html")).toBe(true);
    expect(document.evaluate(path, document, null, 9, null).singleNodeValue).toBe(span);
  });
});
