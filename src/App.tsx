// Menjalankan berkas ekstensi yang sama persis dengan yang dikirim ke
// clipboard: logika hover, panel mode, ekstraksi, dan gaya overlay-nya.
import "./extension/content.css";
import "./extension/content.js";

import { useEffect, useState } from "react";
import SourceBrowser from "./SourceBrowser";
import {
  Install,
  Masthead,
  MaterialBand,
  Modes,
  Rail,
  TitleBlock,
  Workflow,
} from "./sections";
import { useInspector } from "./useInspector";

export default function App() {
  const { inspect, mode, modes, toggle, setMode } = useInspector();
  const activeMode = modes.find((m) => m.id === mode);
  const [current, setCurrent] = useState("01");

  // Penanda bagian aktif pada rel indeks di sisi kiri.
  useEffect(() => {
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>(
        "section[data-index], header[data-index]"
      )
    );
    if (!nodes.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const idx = entry.target.getAttribute("data-index");
          if (idx) setCurrent(idx);
        });
      },
      { rootMargin: "-40% 0px -55% 0px", threshold: 0 }
    );
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);

  return (
    <div className="paper-grid paper-grain relative min-h-screen">
      <Rail current={current} />

      <main className="relative z-10 lg:pl-14">
        <Masthead
          inspect={inspect}
          modeLabel={activeMode?.label ?? "Lengkap"}
          onToggle={toggle}
        />
        <Workflow />
        <MaterialBand />
        <Modes mode={mode} setMode={setMode} />
        <SourceBrowser />
        <Install />
        <TitleBlock />
      </main>
    </div>
  );
}
