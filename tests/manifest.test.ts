import { describe, expect, it } from "vitest";
import { readExt } from "./helpers/extension";

const manifest = JSON.parse(readExt("manifest.json")) as {
  manifest_version: number;
  version: string;
  description: string;
  permissions: string[];
  minimum_chrome_version?: string;
  content_scripts: { matches: string[]; js: string[]; css: string[] }[];
  commands: Record<string, { suggested_key?: { default?: string }; description: string }>;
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
    // clipboardWrite tidak dipakai: penyalinan lewat navigator.clipboard /
    // execCommand di konteks halaman. storage dipakai riwayat & posisi Detektor Warna.
    expect(manifest.permissions).toEqual(["activeTab", "scripting", "storage"]);
    expect(manifest.permissions).not.toContain("clipboardWrite");
    expect(manifest.content_scripts[0].matches).toEqual(["<all_urls>"]);
    // Modul warna mandiri dimuat on-demand oleh service worker, bukan di semua halaman.
    expect(manifest.content_scripts[0].js).toEqual(["content.js"]);
    expect(manifest.content_scripts[0].css).toEqual(["content.css"]);
  });

  it("pintasan salin dan Detektor Warna terpisah serta tidak bentrok", () => {
    expect(manifest.commands["toggle-inspect"].suggested_key?.default).toBe("Alt+Shift+I");
    expect(manifest.commands["toggle-color-panel"].suggested_key?.default).toBe("Alt+Shift+C");
    expect(manifest.commands["toggle-inspect"].suggested_key?.default).not.toBe(
      manifest.commands["toggle-color-panel"].suggested_key?.default
    );
  });

  it("mendeklarasikan minimum_chrome_version 110 (setBadgeTextColor)", () => {
    expect(manifest.minimum_chrome_version).toBe("110");
    expect(/^\d+\.\d+\.\d+$/.test(manifest.version)).toBe(true);
  });
});
