import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { readExt, readText, ROOT } from "./helpers/extension";

type ColorRow = { Code: string; "Color names": string };

function evalColorData(target: { __IC_COLOR_DB__?: [string, string][] }) {
  new Function("globalThis", readExt("color-data.js"))(target);
  return target.__IC_COLOR_DB__;
}

describe("color-data.js — salinan lokal database Alat_Deteksi", () => {
  it("sinkron persis (urutan, kode, nama) dengan public/data/colors.json", () => {
    const source = JSON.parse(readText("public/data/colors.json")) as ColorRow[];
    const target: { __IC_COLOR_DB__?: [string, string][] } = {};
    const db = evalColorData(target);

    expect(db).toHaveLength(745);
    expect(db).toEqual(source.map((row) => [row.Code.toUpperCase(), row["Color names"].trim()]));
    expect(new Set(db!.map(([code]) => code)).size).toBe(source.length);
  });

  it("idempoten: tidak menimpa tabel yang sudah termuat dengan jumlah sama", () => {
    const sentinel: [string, string][] = Array.from({ length: 745 }, () => ["#000000", "sentinel"]);
    const target = { __IC_COLOR_DB__: sentinel };
    expect(evalColorData(target)).toBe(sentinel);
  });

  it("berkas hasil generator lolos --check (tidak basi terhadap colors.json)", () => {
    const out = execFileSync(process.execPath, ["scripts/sync-color-data.mjs", "--check"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    expect(out).toContain("745 warna");
  });
});
