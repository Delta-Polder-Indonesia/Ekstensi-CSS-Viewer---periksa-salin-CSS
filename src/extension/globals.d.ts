/**
 * Global yang dipasang sendiri oleh skrip ekstensi (bukan API browser).
 * Dipakai hanya oleh pemeriksaan tipe (tsconfig.extension.json); tidak
 * memengaruhi bundel karena `.d.ts` tidak pernah dieksekusi.
 */
type IcColorTuple = [code: string, name: string];

interface IcModeInfo {
  id: string;
  label: string;
  badge: string;
  desc: string;
}

interface IcBridgeState {
  active: boolean;
  mode: string;
}

interface IcBridgeApi {
  modes: IcModeInfo[];
  isActive: () => boolean;
  getMode: () => string;
  setMode: (value: string) => void;
  toggle: () => void;
  activate: () => void;
  deactivate: () => void;
  buildPayload: (el: Element, requested?: string) => string;
  subscribe: (fn: (state: IcBridgeState) => void) => () => void;
  openColorDetector: () => void;
}

interface IcColorPanelApi {
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: () => boolean;
  isBusy: () => boolean;
  isPicking: () => boolean;
  stopLiveDetection: () => void;
}

interface EyeDropperResult {
  sRGBHex: string;
}

interface EyeDropperInstance {
  open: () => Promise<EyeDropperResult>;
}

interface Window {
  /** Guard idempoten content.js. */
  __inspectCopyInstalled?: boolean;
  /** Guard idempoten color-panel.js. */
  __icColorPanelInstalled?: boolean;
  /** API jembatan content.js (juga dipakai halaman demo). */
  __IC__?: IcBridgeApi;
  /** API Detektor Warna mandiri, dipasang oleh color-panel.js. */
  __IC_COLOR_PANEL__?: IcColorPanelApi;
  /** Hanya diisi saat harness uji menyetelnya lebih dulu. */
  __IC_TEST__?: boolean;
  __IC_TEST_HOOKS__?: Record<string, unknown>;
  __IC_COLOR_TEST_HOOKS__?: Record<string, unknown>;
  /** API pipet piksel bawaan Chrome (konteks aman). */
  EyeDropper?: new () => EyeDropperInstance;
}

// Deklarasi global ambient wajib memakai `var` (no-var dimatikan untuk *.d.ts).
declare var __IC_TEST__: boolean | undefined;
declare var __IC_TEST_HOOKS__: Record<string, unknown> | undefined;
declare var __IC_COLOR_TEST_HOOKS__: Record<string, unknown> | undefined;
declare var __IC_COLOR_DB__: IcColorTuple[] | undefined;
