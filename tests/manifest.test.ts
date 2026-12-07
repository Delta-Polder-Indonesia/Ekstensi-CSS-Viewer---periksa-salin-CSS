import { describe, expect, it } from "vitest";
import { readExt } from "./helpers/extension";

const manifest = JSON.parse(readExt("manifest.json")) as {
  manifest_version: number;
  description: string;
  permissions: string[];
  minimum_chrome_version?: string;
  content_scripts: { matches: string[] }[];
};

describe("T2 — manifest.json valid untuk Chrome Web Store", () => {
  it("description <= 132 karakter (batas keras Chrome)", () => {
    expect(manifest.description.length).toBeLessThanOrEqual(132);
  });

  it("description tetap memuat inti fungsi ekstensi", () => {
    for (const word of ["selector", "CSS", "Tailwind", "HTML", "SVG", "HEX/RGB"]) {
      expect(manifest.description).toContain(word);
    }
  });

  it("description tidak kosong dan berupa satu baris", () => {
    expect(manifest.description.trim().length).toBeGreaterThan(20);
    expect(manifest.description).not.toContain("\n");
  });

  it("manifest tetap MV3 dengan izin minimal", () => {
    expect(manifest.manifest_version).toBe(3);
    // clipboardWrite dihapus: penyalinan memakai navigator.clipboard /
    // execCommand di konteks halaman (content.js), bukan API clipboard ekstensi.
    expect(manifest.permissions).toEqual(["activeTab", "scripting"]);
    expect(manifest.permissions).not.toContain("clipboardWrite");
    expect(manifest.content_scripts[0].matches).toEqual(["<all_urls>"]);
  });

  it("mendeklarasikan minimum_chrome_version 110 (setBadgeTextColor)", () => {
    expect(manifest.minimum_chrome_version).toBe("110");
  });
});
