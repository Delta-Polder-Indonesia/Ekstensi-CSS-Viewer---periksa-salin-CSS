import backgroundSrc from "./extension/background.js?raw";
import contentSrc from "./extension/content.js?raw";
import cssSrc from "./extension/content.css?raw";
import manifestSrc from "./extension/manifest.json?raw";
import { createStoredZip } from "./utils/zip";

export type ExtensionLang = "js" | "css" | "json";

export type ExtensionFile = {
  name: string;
  lang: ExtensionLang;
  role: string;
  code: string;
};

/** Sumber tunggal untuk penampil kode, unduh per berkas, dan unduh ZIP. */
export const EXTENSION_FILES: readonly ExtensionFile[] = [
  {
    name: "manifest.json",
    lang: "json",
    role: "Izin, pintasan, content script",
    code: manifestSrc,
  },
  {
    name: "background.js",
    lang: "js",
    role: "Service worker: toggle & badge",
    code: backgroundSrc,
  },
  {
    name: "content.js",
    lang: "js",
    role: "Panel mode, ekstraksi, konversi, salin",
    code: contentSrc,
  },
  {
    name: "content.css",
    lang: "css",
    role: "Gaya overlay flat, z-index maks",
    code: cssSrc,
  },
];

const manifestMeta = JSON.parse(manifestSrc) as { version?: string };
export const EXTENSION_VERSION = manifestMeta.version ?? "0.0.0";
export const EXTENSION_ZIP_NAME = `inspect-copy-v${EXTENSION_VERSION}.zip`;

/** Hanya URL listing resmi Chrome Web Store yang diterima; sisanya jatuh ke ZIP. */
export function normalizeWebStoreUrl(raw: string | undefined): string {
  const url = (raw ?? "").trim();
  return /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)(?:\/|$)/i.test(
    url
  )
    ? url
    : "";
}

/**
 * Isi lewat .env.local saat lokal, atau Actions variable
 * VITE_CHROME_WEB_STORE_URL di GitHub untuk deployment Pages.
 * Selama kosong, CTA utama mengunduh ZIP.
 */
export const CHROME_WEB_STORE_URL = normalizeWebStoreUrl(
  import.meta.env.VITE_CHROME_WEB_STORE_URL
);

export function buildExtensionZip(): Uint8Array {
  return createStoredZip(
    EXTENSION_FILES.map((file) => ({ name: file.name, text: file.code }))
  );
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.setAttribute("data-ui", "1");
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Beri jeda agar browser sempat memulai unduhan sebelum URL dicabut.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadExtensionZip(): void {
  const bytes = buildExtensionZip();
  // createStoredZip() mengalokasikan buffer penuh (byteOffset = 0).
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/zip",
  });
  saveBlob(blob, EXTENSION_ZIP_NAME);
}
