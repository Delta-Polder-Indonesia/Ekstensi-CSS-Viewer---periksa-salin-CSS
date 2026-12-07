import { useCallback, useEffect, useState } from "react";

type IcApi = {
  modes: { id: string; label: string; badge: string; desc: string }[];
  isActive: () => boolean;
  getMode: () => string;
  setMode: (id: string) => void;
  toggle: () => void;
  subscribe: (
    fn: (state: { active: boolean; mode: string }) => void
  ) => () => void;
  buildPayload: (el: Element, mode?: string) => string;
};

declare global {
  interface Window {
    __IC__?: IcApi;
  }
}

/**
 * Menyambungkan React ke content.js yang sama persis dengan yang dikirim
 * ke clipboard pada ekstensi nyata — halaman ini menjalankan berkas yang
 * sama, bukan tiruannya.
 */
export function useInspector(): {
  inspect: boolean;
  mode: string;
  modes: IcApi["modes"];
  toggle: () => void;
  setMode: (id: string) => void;
  ready: boolean;
} {
  const [inspect, setInspect] = useState(false);
  const [mode, setMode] = useState("lengkap");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const ic = window.__IC__;
    if (!ic) return;
    setReady(true);
    setInspect(ic.isActive());
    setMode(ic.getMode());
    const unsubscribe = ic.subscribe((state) => {
      setInspect(state.active);
      setMode(state.mode);
    });
    return unsubscribe;
  }, []);

  const toggle = useCallback(() => window.__IC__?.toggle(), []);
  const changeMode = useCallback((id: string) => window.__IC__?.setMode(id), []);

  return {
    inspect,
    mode,
    modes: window.__IC__?.modes ?? [],
    toggle,
    setMode: changeMode,
    ready,
  };
}

/** Sumber payload untuk bagian demonstrasi mode salinan. */
export function buildPayload(el: Element, mode: string): string {
  return window.__IC__?.buildPayload(el, mode) ?? "";
}
