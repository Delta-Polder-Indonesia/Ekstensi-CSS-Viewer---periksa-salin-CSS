import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { vi } from "vitest";

// Vitest dijalankan dari root repo (lihat vitest.config.ts).
export const ROOT = process.cwd();
export const EXT = resolve(ROOT, "src/extension");

export function readExt(name: string): string {
  return readFileSync(resolve(EXT, name), "utf8");
}

export function readText(path: string): string {
  return readFileSync(resolve(ROOT, path), "utf8");
}

type Hooks = Record<string, (...args: any[]) => any>;

/**
 * Mengevaluasi content.js sebagai content script di jsdom.
 * Chrome messaging tidak tersedia: blok `try { chrome.runtime… } catch`
 * di content.js memang dirancang untuk konteks non-ekstensi.
 */
export function loadContent(opts: { keepChrome?: boolean } = {}): Hooks {
  // content.js punya guard idempoten `window.__inspectCopyInstalled`; reset agar
  // setiap test mengevaluasi skrip dari nol dengan DOM yang bersih.
  (window as any).__inspectCopyInstalled = false;
  delete (window as any).__IC_TEST_HOOKS__;
  (window as any).__IC_TEST__ = true;
  if (!opts.keepChrome) (window as any).chrome = undefined;
  new Function(readExt("content.js"))();
  const hooks = (window as any).__IC_TEST_HOOKS__ as Hooks;
  if (!hooks) throw new Error("content.js tidak memasang __IC_TEST_HOOKS__");
  return hooks;
}

export function loadApi() {
  return (window as any).__IC__ as {
    modes: { id: string; label: string; badge: string; desc: string }[];
    isActive: () => boolean;
    getMode: () => string;
    setMode: (id: string) => void;
    toggle: () => void;
    activate: () => void;
    deactivate: () => void;
    openColorDetector: () => void;
    subscribe: (fn: (state: { active: boolean; mode: string }) => void) => () => void;
    buildPayload: (el: Element, mode?: string) => string;
  };
}

/* --------------------------------------------------- fake chrome (SW) -- */

export type FakeChromeOptions = {
  /** Balasan untuk pesan IC_QUERY; null = tab tidak menjawab. */
  queryReply?: () => Promise<unknown>;
  /** Balasan untuk pesan IC_TOGGLE; null = pengiriman gagal. */
  toggleReply?: (msg: { active?: boolean }) => unknown;
  /** Balasan IC_COLOR_QUERY; bila tidak diisi dianggap belum terpasang. */
  colorQueryReply?: () => unknown;
  /** Balasan IC_COLOR_TOGGLE dari color-panel.js. */
  colorToggleReply?: (msg: { open?: boolean }) => unknown;
  /** Data URL PNG (atau lempar error) untuk captureVisibleTab. */
  captureReply?: () => string | Promise<string>;
  executeScriptFails?: boolean;
};

export function createFakeChrome(opts: FakeChromeOptions = {}) {
  const badge: { text: string; color: string }[] = [];
  const listeners: Record<string, (...a: any[]) => any> = {};
  const sendMessage = vi.fn(
    async (_tabId: number, msg: { type: string; active?: boolean; open?: boolean }) => {
      if (msg.type === "IC_QUERY" && opts.queryReply) return await opts.queryReply();
      if (msg.type === "IC_TOGGLE" && opts.toggleReply) return await opts.toggleReply(msg);
      if (msg.type === "IC_COLOR_QUERY" && opts.colorQueryReply) return await opts.colorQueryReply();
      if (msg.type === "IC_COLOR_TOGGLE" && opts.colorToggleReply) {
        return await opts.colorToggleReply(msg);
      }
      throw new Error("Could not establish connection.");
    }
  );
  const captureVisibleTab = vi.fn(async () => {
    if (opts.captureReply) return await opts.captureReply();
    return "data:image/png;base64,iVBORw0KGgo=";
  });

  const chrome = {
    runtime: {
      id: "ext-id",
      lastError: undefined,
      onMessage: { addListener: (fn: any) => (listeners.message = fn) },
    },
    tabs: {
      sendMessage,
      captureVisibleTab,
      onRemoved: { addListener: (fn: any) => (listeners.removed = fn) },
      onUpdated: { addListener: (fn: any) => (listeners.updated = fn) },
    },
    action: {
      onClicked: { addListener: (fn: any) => (listeners.clicked = fn) },
      setBadgeText: vi.fn(async ({ text }: { text: string }) => {
        badge.push({ text, color: "" });
      }),
      setBadgeBackgroundColor: vi.fn(async ({ color }: { color: string }) => {
        if (badge.length) badge[badge.length - 1].color = color;
      }),
      setBadgeTextColor: vi.fn(async () => {}),
    },
    commands: { onCommand: { addListener: (fn: any) => (listeners.command = fn) } },
    scripting: {
      executeScript: vi.fn(async (injection: { target: { tabId: number }; files: string[] }) => {
        void injection;
        if (opts.executeScriptFails) throw new Error("Cannot access contents of the page");
        return [];
      }),
      insertCSS: vi.fn(async () => {}),
    },
  };

  return { chrome, badge, listeners, sendMessage };
}

/** Muat background.js sebagai service worker dengan chrome tiruan. */
export function loadBackground(fake: ReturnType<typeof createFakeChrome>) {
  (globalThis as any).__IC_TEST__ = true;
  (globalThis as any).chrome = fake.chrome;
  new Function(readExt("background.js"))();
  return (globalThis as any).__IC_TEST_HOOKS__ as {
    toggle: (tabId?: number, url?: string) => Promise<void>;
    inFlight: Set<number>;
    toggleColor: (
      tabId?: number,
      url?: string,
      forceOpen?: boolean
    ) => Promise<{ ok: boolean; open: boolean; busy?: boolean; pending?: boolean }>;
    colorInFlight: Set<number>;
    captureColor: (tab?: {
      id?: number;
      windowId?: number;
      url?: string;
    }) => Promise<{ ok: boolean; dataUrl?: string; error?: string }>;
  };
}

export type ColorPanelHarness = Hooks & {
  storage: ReturnType<typeof createFakeStorage>;
  messages: Array<(msg: any, sender: any, sendResponse: (r: any) => void) => unknown>;
  sendMessage: ReturnType<typeof vi.fn>;
  chrome: any;
};

/**
 * Muat color-data.js + color-panel.js ke jsdom dengan chrome.storage.local &
 * chrome.runtime tiruan. `onCapture` menjawab pesan IC_COLOR_CAPTURE.
 */
export function loadColorPanel(opts: {
  initialStorage?: Record<string, unknown>;
  withDb?: boolean;
  onSendMessage?: (msg: any) => unknown;
} = {}): ColorPanelHarness {
  document.querySelectorAll("#ic-color-root").forEach((n) => n.remove());
  document.documentElement.classList.remove("ic-color-picking");
  (window as any).__icColorPanelInstalled = false;
  delete (window as any).__IC_COLOR_PANEL__;
  delete (window as any).__IC_COLOR_TEST_HOOKS__;
  (window as any).__IC_TEST__ = true;
  if (opts.withDb !== false) {
    (globalThis as any).__IC_COLOR_DB__ = undefined;
    new Function(readExt("color-data.js"))();
  }

  const storage = createFakeStorage(opts.initialStorage ?? {});
  const messages: ColorPanelHarness["messages"] = [];
  const sendMessage = vi.fn((msg: any, cb?: (reply: any) => void) => {
    const reply = opts.onSendMessage ? opts.onSendMessage(msg) : undefined;
    if (cb) cb(reply);
    return Promise.resolve(reply);
  });
  const chrome = {
    runtime: {
      id: "ext-id",
      lastError: undefined,
      onMessage: { addListener: (fn: any) => messages.push(fn) },
      sendMessage,
    },
    storage,
  };
  (window as any).chrome = chrome;
  (globalThis as any).chrome = chrome;

  new Function(readExt("color-panel.js"))();
  const hooks = (window as any).__IC_COLOR_TEST_HOOKS__ as Hooks;
  if (!hooks) throw new Error("color-panel.js tidak memasang __IC_COLOR_TEST_HOOKS__");
  return Object.assign(hooks, { storage, messages, sendMessage, chrome }) as ColorPanelHarness;
}

/** Penyimpanan chrome.storage.local tiruan (mendukung get(string/objek) & set). */
export function createFakeStorage(initial: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = structuredClone(initial);
  return {
    data,
    local: {
      get: vi.fn(async (keys?: string | string[] | Record<string, unknown> | null) => {
        if (keys === undefined || keys === null) return structuredClone(data);
        if (typeof keys === "string") {
          return keys in data ? { [keys]: structuredClone(data[keys]) } : {};
        }
        if (Array.isArray(keys)) {
          const out: Record<string, unknown> = {};
          for (const key of keys) if (key in data) out[key] = structuredClone(data[key]);
          return out;
        }
        const out: Record<string, unknown> = {};
        for (const [key, fallback] of Object.entries(keys)) {
          out[key] = key in data ? structuredClone(data[key]) : fallback;
        }
        return out;
      }),
      set: vi.fn(async (items: Record<string, unknown>) => {
        Object.assign(data, structuredClone(items));
      }),
    },
  };
}
