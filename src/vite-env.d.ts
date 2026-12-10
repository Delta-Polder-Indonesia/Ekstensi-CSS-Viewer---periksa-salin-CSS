/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL listing Chrome Web Store (public/unlisted); kosong = tombol unduh ZIP. */
  readonly VITE_CHROME_WEB_STORE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
