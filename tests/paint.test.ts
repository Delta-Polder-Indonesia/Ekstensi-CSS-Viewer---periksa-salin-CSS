import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadContent, loadApi } from "./helpers/extension";

/** jsdom tidak punya layout: rect disuntik manual. */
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

describe("T1 — paint() mengisi posisi/ukuran kotak sorot secara inline", () => {
  let h: ReturnType<typeof loadContent>;

  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
    h = loadContent();
  });

  it("menulis width/height/transform dari rect", () => {
    const target = document.createElement("div");
    document.body.appendChild(target);
    stubRect(target, { left: 10, top: 20, width: 120, height: 40 });

    h.paint(target);

    const box = document.querySelector<HTMLElement>(".ic-box")!;
    expect(box).not.toBeNull();
    expect(box.style.width).toBe("120px");
    expect(box.style.height).toBe("40px");
    expect(box.style.transform).toBe("translate(10px, 20px)");
    expect(box.classList.contains("is-visible")).toBe(true);
  });

  it("membulatkan nilai pecahan agar tidak ada subpiksel", () => {
    const target = document.createElement("div");
    document.body.appendChild(target);
    stubRect(target, { left: 10.4, top: 20.6, width: 120.5, height: 40.4 });

    h.paint(target);

    const box = document.querySelector<HTMLElement>(".ic-box")!;
    expect(box.style.width).toBe("121px");
    expect(box.style.height).toBe("40px");
    expect(box.style.transform).toBe("translate(10px, 21px)");
  });

  it("menyembunyikan overlay untuk node non-elemen / UI internal", () => {
    const target = document.createElement("div");
    document.body.appendChild(target);
    stubRect(target, { width: 50, height: 50 });
    h.paint(target);

    h.paint(document.createTextNode("teks") as unknown as Element);

    const box = document.querySelector<HTMLElement>(".ic-box")!;
    expect(box.classList.contains("is-visible")).toBe(false);
  });

  it("API publik __IC__ tetap ada setelah hook uji dipasang", () => {
    expect(typeof loadApi().buildPayload).toBe("function");
    expect(loadApi().modes).toHaveLength(5);
  });
});
