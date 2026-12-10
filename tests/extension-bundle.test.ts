import { describe, expect, it } from "vitest";
import {
  buildExtensionZip,
  EXTENSION_FILES,
  EXTENSION_ZIP_NAME,
  normalizeWebStoreUrl,
} from "../src/extensionBundle";
import { createStoredZip, crc32 } from "../src/utils/zip";
import { readExt } from "./helpers/extension";

const EXPECTED_NAMES = [
  "manifest.json",
  "background.js",
  "content.js",
  "content.css",
  "color-data.js",
  "color-panel.js",
];

/** Pembaca minimal EOCD + central directory + local header untuk metode STORE. */
function readStoredEntries(zip: Uint8Array): Map<string, string> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const decoder = new TextDecoder();
  const eocd = zip.length - 22;

  expect(view.getUint32(eocd, true)).toBe(0x06054b50);
  const count = view.getUint16(eocd + 10, true);
  expect(view.getUint16(eocd + 8, true)).toBe(count);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  expect(centralOffset + centralSize).toBe(eocd);

  const found = new Map<string, string>();
  let ptr = centralOffset;
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(ptr, true)).toBe(0x02014b50);
    expect(view.getUint16(ptr + 8, true)).toBe(0x0800);
    expect(view.getUint16(ptr + 10, true)).toBe(0);
    const crc = view.getUint32(ptr + 16, true);
    const compressed = view.getUint32(ptr + 20, true);
    const size = view.getUint32(ptr + 24, true);
    expect(compressed).toBe(size);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(zip.subarray(ptr + 46, ptr + 46 + nameLen));

    expect(view.getUint32(localOffset, true)).toBe(0x04034b50);
    expect(view.getUint32(localOffset + 14, true)).toBe(crc);
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLen + localExtraLen;
    const data = zip.subarray(start, start + size);
    expect(crc32(data)).toBe(crc);
    found.set(name, decoder.decode(data));

    ptr += 46 + nameLen + extraLen + commentLen;
  }
  expect(ptr).toBe(eocd);
  return found;
}

describe("unduh paket ekstensi (.zip)", () => {
  it("nama arsip mengikuti version di manifest.json", () => {
    const manifest = JSON.parse(readExt("manifest.json")) as { version: string };
    expect(EXTENSION_ZIP_NAME).toBe(`inspect-copy-v${manifest.version}.zip`);
  });

  it("mengemas persis keenam berkas src/extension di akar arsip", () => {
    expect(EXTENSION_FILES.map((f) => f.name)).toEqual(EXPECTED_NAMES);
    const entries = readStoredEntries(buildExtensionZip());
    expect([...entries.keys()]).toEqual(EXPECTED_NAMES);
    for (const file of EXTENSION_FILES) {
      expect(file.code).toBe(readExt(file.name));
      expect(entries.get(file.name)).toBe(readExt(file.name));
    }
  });

  it("deterministik untuk input yang sama", () => {
    expect(buildExtensionZip()).toEqual(buildExtensionZip());
  });

  it("menghitung ukuran byte UTF-8, bukan jumlah karakter", () => {
    const text = "Sorot ✓";
    const zip = createStoredZip([{ name: "catatan.txt", text }]);
    expect(readStoredEntries(zip).get("catatan.txt")).toBe(text);
    expect(new TextEncoder().encode(text).length).toBeGreaterThan(text.length);
  });

  it("menolak nama entri berbahaya (zip-slip / path absolut)", () => {
    for (const name of [
      "",
      "../evil.js",
      "/abs.js",
      "a\\b.js",
      "a//b.js",
      "C:evil.js",
    ]) {
      expect(() => createStoredZip([{ name, text: "x" }])).toThrow();
    }
  });

  it("CRC32 cocok dengan vektor uji standar", () => {
    expect(crc32(new Uint8Array(0))).toBe(0);
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
});

describe("normalizeWebStoreUrl", () => {
  it("menerima URL listing Chrome Web Store HTTPS", () => {
    const url =
      "https://chromewebstore.google.com/detail/inspect-copy/abcdefghijklmnop";
    expect(normalizeWebStoreUrl(`  ${url}  `)).toBe(url);
  });

  it("mengosongkan nilai kosong, non-HTTPS, atau host tiruan", () => {
    expect(normalizeWebStoreUrl(undefined)).toBe("");
    expect(normalizeWebStoreUrl("")).toBe("");
    expect(normalizeWebStoreUrl("http://chromewebstore.google.com/detail/x")).toBe(
      ""
    );
    expect(
      normalizeWebStoreUrl("https://chromewebstore.google.com.evil.example/detail/x")
    ).toBe("");
    expect(normalizeWebStoreUrl("https://example.com/ext")).toBe("");
    expect(normalizeWebStoreUrl("javascript:alert(1)")).toBe("");
  });
});
