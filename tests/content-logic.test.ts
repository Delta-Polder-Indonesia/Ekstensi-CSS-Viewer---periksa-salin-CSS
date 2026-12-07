import { beforeEach, describe, expect, it } from "vitest";
import { loadContent } from "./helpers/extension";

type Hooks = ReturnType<typeof loadContent>;

describe("logika konversi content.js", () => {
  let h: Hooks;

  beforeEach(() => {
    document.documentElement.innerHTML = "<head></head><body></body>";
    h = loadContent();
  });

  /* ------------------------------------------------------------- S5 --- */

  describe("S5 — spacingClass menangani 'auto'", () => {
    it("menghasilkan kelas -auto, bukan null", () => {
      expect(h.spacingClass("m", "auto")).toBe("m-auto");
      expect(h.spacingClass("mx", "auto")).toBe("mx-auto");
      expect(h.spacingClass("my", "auto")).toBe("my-auto");
      expect(h.spacingClass("p", "auto")).toBe("p-auto");
    });

    it("nilai px tetap dipetakan ke skala spasi", () => {
      expect(h.spacingClass("m", "16px")).toBe("m-4");
      expect(h.spacingClass("m", "0px")).toBe("m-0");
      expect(h.spacingClass("m", "13px")).toBe("m-[13px]");
    });

    it("nilai tak valid tetap null", () => {
      expect(h.spacingClass("m", "calc(1px + 2px)")).toBeNull();
      expect(h.spacingClass("m", "")).toBeNull();
    });

    it("sizeClass meneruskan 'auto' dengan benar", () => {
      expect(h.sizeClass("w", "auto")).toBeNull();
    });
  });

  /* ------------------------------------------------------------- S6 --- */

  describe("S6 — kapitalisasi hex cocok dengan palet Tailwind", () => {
    it("colorToHex mengembalikan huruf besar", () => {
      expect(h.colorToHex({ r: 239, g: 68, b: 68, a: 1 })).toBe("#EF4444");
    });

    it("colorClass memetakan ke nama palet, bukan arbitrary value", () => {
      expect(h.colorClass("bg", "rgb(239, 68, 68)")).toBe("bg-red-500");
      expect(h.colorClass("text", "rgb(0, 0, 0)")).toBe("text-black");
      expect(h.colorClass("bg", "rgb(255, 255, 255)")).toBe("bg-white");
      expect(h.colorClass("border", "rgb(156, 163, 175)")).toBe("border-gray-400");
    });

    it("warna di luar palet tetap menjadi arbitrary value huruf kecil", () => {
      expect(h.colorClass("bg", "rgb(1, 2, 3)")).toBe("bg-[#010203]");
    });

    it("transparan dipetakan ke -transparent", () => {
      expect(h.colorClass("bg", "rgba(0, 0, 0, 0)")).toBe("bg-transparent");
    });
  });

  /* ------------------------------------------------------------- S7 --- */

  describe("S7 — trackCount menangani repeat()", () => {
    it("menghitung n dari repeat()", () => {
      expect(h.trackCount("repeat(2, minmax(0px, 1fr))")).toBe(2);
      expect(h.trackCount("repeat(3,1fr)")).toBe(3);
      expect(h.trackCount("repeat( 4 , minmax(0px, 1fr))")).toBe(4);
    });

    it("tetap menghitung token top-level biasa", () => {
      expect(h.trackCount("100px 100px")).toBe(2);
      expect(h.trackCount("100px 1fr 2fr")).toBe(3);
      expect(h.trackCount("none")).toBe(0);
      expect(h.trackCount("")).toBe(0);
    });

    it("tidak menghitung spasi di dalam fungsi", () => {
      expect(h.trackCount("minmax(0px, 1fr) minmax(0px, 1fr)")).toBe(2);
    });
  });
});
