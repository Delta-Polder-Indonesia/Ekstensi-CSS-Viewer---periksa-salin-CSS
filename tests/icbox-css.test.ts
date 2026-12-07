import { describe, expect, it } from "vitest";
import { readExt } from "./helpers/extension";

/** Strip komentar CSS agar tidak salah cocok dengan teks penjelasan. */
const css = readExt("content.css")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ");

function ruleBody(selector: string): string {
  const start = css.indexOf(selector + " {");
  expect(start, `selector ${selector} tidak ditemukan`).toBeGreaterThan(-1);
  return css.slice(start + selector.length + 2, css.indexOf("}", start));
}

describe("T1 — .ic-box tidak boleh menimpa ukuran inline dari paint()", () => {
  const box = ruleBody(".ic-box");

  it("tidak mendeklarasikan width/height ber-!important", () => {
    // Deklarasi author !important mengalahkan inline style (CSS Cascade L4),
    // sehingga kotak sorot akan selalu 0x0.
    expect(box).not.toMatch(/(^|[;{\s])width\s*:[^;]*!important/);
    expect(box).not.toMatch(/(^|[;{\s])height\s*:[^;]*!important/);
  });

  it("tidak mendeklarasikan width/height sama sekali (diisi inline oleh paint)", () => {
    expect(box).not.toMatch(/(^|[;{\s])width\s*:/);
    expect(box).not.toMatch(/(^|[;{\s])height\s*:/);
  });

  it("tetap memakai top/left 0 + box-sizing agar transform paint() presisi", () => {
    expect(box).toMatch(/position\s*:\s*fixed/);
    expect(box).toMatch(/top\s*:\s*0/);
    expect(box).toMatch(/left\s*:\s*0/);
    expect(box).toMatch(/box-sizing\s*:\s*border-box/);
    expect(box).toMatch(/pointer-events\s*:\s*none/);
  });
});
