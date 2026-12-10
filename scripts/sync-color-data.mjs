// Menyelaraskan src/extension/color-data.js dari public/data/colors.json
// (salinan Delta-Polder-Indonesia/Alat_Deteksi — Color Detector Pro, MIT).
// Pakai: node scripts/sync-color-data.mjs          (tulis ulang)
//        node scripts/sync-color-data.mjs --check  (gagal bila belum sinkron)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const sourcePath = resolve(root, "public/data/colors.json");
const outPath = resolve(root, "src/extension/color-data.js");

const raw = JSON.parse(readFileSync(sourcePath, "utf8"));
if (!Array.isArray(raw) || raw.length === 0) {
  throw new Error("public/data/colors.json harus berupa larik non-kosong");
}

const seen = new Set();
const rows = raw.map((item, index) => {
  const code = String(item?.Code ?? "").toUpperCase();
  const name = String(item?.["Color names"] ?? "").trim();
  if (!/^#[0-9A-F]{6}$/.test(code) || !name) {
    throw new Error(`Entri ke-${index} tidak valid: ${JSON.stringify(item)}`);
  }
  if (seen.has(code)) throw new Error(`Kode ganda pada entri ke-${index}: ${code}`);
  seen.add(code);
  return [code, name];
});

const output = `/* Inspect Copy - database nama warna lokal (${rows.length} entri)
 * Disalin dari Delta-Polder-Indonesia/Alat_Deteksi public/data/colors.json
 * (Color Detector Pro — Bintang Toba Pro Team, MIT).
 * Dibuat oleh scripts/sync-color-data.mjs; jangan sunting manual.
 * Dimuat on-demand sebelum color-panel.js di dunia ISOLATED ekstensi.
 */
(function () {
  'use strict';
  if (globalThis.__IC_COLOR_DB__ && globalThis.__IC_COLOR_DB__.length === ${rows.length}) return;
  globalThis.__IC_COLOR_DB__ = [
${rows.map(([code, name]) => `    [${JSON.stringify(code)}, ${JSON.stringify(name)}]`).join(",\n")}
  ];
})();
`;

if (process.argv.includes("--check")) {
  const current = existsSync(outPath) ? readFileSync(outPath, "utf8") : "";
  if (current !== output) {
    console.error(
      "src/extension/color-data.js belum sinkron dengan public/data/colors.json.\n" +
        "Jalankan: node scripts/sync-color-data.mjs"
    );
    process.exit(1);
  }
  console.log(`color-data.js sinkron: ${rows.length} warna`);
} else {
  writeFileSync(outPath, output, "utf8");
  console.log(`color-data.js ditulis: ${rows.length} warna (${Buffer.byteLength(output, "utf8")} byte)`);
}
