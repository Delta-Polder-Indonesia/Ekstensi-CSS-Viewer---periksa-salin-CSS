export type ZipTextEntry = {
  name: string;
  text: string;
};

const encoder = new TextEncoder();

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// Tanggal DOS tetap (2026-01-01 00:00:00) agar hasil arsip deterministik.
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
const UTF8_FLAG = 0x0800;
const VERSION_NEEDED = 20;
const VERSION_MADE_BY_UNIX = (3 << 8) | 20;
const MODE_REGULAR_0644 = (0o100644 << 16) >>> 0;
const MAX_U16 = 0xffff;
const MAX_U32 = 0xffffffff;

function assertSafeName(name: string): void {
  const parts = name.split("/");
  if (
    !name ||
    name.includes("\\") ||
    name.startsWith("/") ||
    /^[a-zA-Z]:/.test(name) ||
    parts.some((part) => !part || part === "." || part === "..")
  ) {
    throw new Error(`Nama entri ZIP tidak aman: ${name}`);
  }
}

/**
 * Arsip ZIP32 metode STORE (tanpa kompresi) untuk berkas teks kecil.
 * Empat berkas ekstensi hanya berukuran puluhan KB, jadi kompresi tidak
 * diperlukan dan halaman tidak perlu dependensi pengarsipan tambahan.
 */
export function createStoredZip(entries: readonly ZipTextEntry[]): Uint8Array {
  if (entries.length > MAX_U16) throw new Error("Terlalu banyak entri ZIP");

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  let centralSize = 0;

  for (const entry of entries) {
    assertSafeName(entry.name);
    const nameBytes = encoder.encode(entry.name);
    const data = encoder.encode(entry.text);
    if (nameBytes.length > MAX_U16) {
      throw new Error(`Nama entri terlalu panjang: ${entry.name}`);
    }
    if (data.length > MAX_U32 || offset > MAX_U32) {
      throw new Error("Arsip melebihi batas ZIP32");
    }

    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, VERSION_NEEDED, true);
    lv.setUint16(6, UTF8_FLAG, true);
    lv.setUint16(8, 0, true); // metode 0: STORE
    lv.setUint16(10, DOS_TIME, true);
    lv.setUint16(12, DOS_DATE, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    localParts.push(local, data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, VERSION_MADE_BY_UNIX, true);
    cv.setUint16(6, VERSION_NEEDED, true);
    cv.setUint16(8, UTF8_FLAG, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, DOS_TIME, true);
    cv.setUint16(14, DOS_DATE, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    // extra(30), comment(32), disk(34), internal attrs(36) dibiarkan 0.
    cv.setUint32(38, MODE_REGULAR_0644, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length + data.length;
    centralSize += central.length;
  }

  if (
    offset > MAX_U32 ||
    centralSize > MAX_U32 ||
    offset + centralSize + 22 > MAX_U32
  ) {
    throw new Error("Arsip melebihi batas ZIP32");
  }

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralSize + eocd.length);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}
