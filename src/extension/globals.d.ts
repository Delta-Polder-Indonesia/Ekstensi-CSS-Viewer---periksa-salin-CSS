/**
 * Global yang dipasang sendiri oleh skrip ekstensi (bukan API browser).
 * Dipakai hanya oleh pemeriksaan tipe (tsconfig.extension.json); tidak
 * memengaruhi bundel karena `.d.ts` tidak pernah dieksekusi.
 */
interface Window {
  /** Guard idempoten content.js. */
  __inspectCopyInstalled?: boolean;
  /** API demo halaman (dibaca src/useInspector.ts). */
  __IC__?: unknown;
  /** Hanya diisi saat harness uji menyetelnya lebih dulu. */
  __IC_TEST__?: boolean;
  __IC_TEST_HOOKS__?: Record<string, unknown>;
}

// Deklarasi global ambient wajib memakai `var` (no-var dimatikan untuk *.d.ts).
declare var __IC_TEST__: boolean | undefined;
declare var __IC_TEST_HOOKS__: Record<string, unknown> | undefined;
