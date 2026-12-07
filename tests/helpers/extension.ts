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
export function loadContent(): Hooks {
  // content.js punya guard idempoten `window.__inspectCopyInstalled`; reset agar
  // setiap test mengevaluasi skrip dari nol dengan DOM yang bersih.
  (window as any).__inspectCopyInstalled = false;
  delete (window as any).__IC_TEST_HOOKS__;
  (window as any).__IC_TEST__ = true;
  (window as any).chrome = undefined;
  new Function(readExt("content.js"))();
  const hooks = (window as any).__IC_TEST_HOOKS__ as Hooks;
  if (!hooks) throw new Error("content.js tidak memasang __IC_TEST_HOOKS__");
  return hooks;
}

export function loadApi() {
  return (window as any).__IC__ as {
    modes: { id: string }[];
    isActive: () => boolean;
    getMode: () => string;
    setMode: (id: string) => void;
    toggle: () => void;
    buildPayload: (el: Element, mode?: string) => string;
  };
}

/* --------------------------------------------------- fake chrome (SW) -- */

export type FakeChromeOptions = {
  /** Balasan untuk pesan IC_QUERY; null = tab tidak menjawab. */
  queryReply?: () => Promise<unknown>;
  /** Balasan untuk pesan IC_TOGGLE; null = pengiriman gagal. */
  toggleReply?: (msg: { active?: boolean }) => unknown;
  executeScriptFails?: boolean;
};

export function createFakeChrome(opts: FakeChromeOptions = {}) {
  const badge: { text: string; color: string }[] = [];
  const listeners: Record<string, (...a: any[]) => any> = {};
  const sendMessage = vi.fn(async (_tabId: number, msg: { type: string; active?: boolean }) => {
    if (msg.type === "IC_QUERY" && opts.queryReply) return opts.queryReply();
    if (msg.type === "IC_TOGGLE" && opts.toggleReply) return await opts.toggleReply(msg);
    throw new Error("Could not establish connection.");
  });

  const chrome = {
    runtime: { id: "ext-id", lastError: undefined, onMessage: { addListener: vi.fn() } },
    tabs: {
      sendMessage,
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
      executeScript: vi.fn(async () => {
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
    state: Map<number, boolean>;
  };
}
