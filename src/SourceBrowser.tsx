import { useMemo, useState } from "react";
import backgroundSrc from "./extension/background.js?raw";
import contentSrc from "./extension/content.js?raw";
import cssSrc from "./extension/content.css?raw";
import manifestSrc from "./extension/manifest.json?raw";
import { showToast } from "./toast";

type Lang = "js" | "css" | "json";

type FileEntry = {
  name: string;
  lang: Lang;
  role: string;
  code: string;
};

const FILES: FileEntry[] = [
  { name: "manifest.json", lang: "json", role: "Izin, pintasan, content script", code: manifestSrc },
  { name: "background.js", lang: "js", role: "Service worker: toggle & badge", code: backgroundSrc },
  { name: "content.js", lang: "js", role: "Panel mode, ekstraksi, konversi, salin", code: contentSrc },
  { name: "content.css", lang: "css", role: "Gaya overlay flat, z-index maks", code: cssSrc },
];

/* ------------------------------------------------------------- highlight */

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const RE_JS =
  /(\/\/[^\n]*)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|\b(const|let|var|function|return|if|else|await|async|try|catch|finally|new|class|this|typeof|instanceof|null|undefined|true|false|for|while|do|switch|case|break|continue|throw|void|delete|in|of)\b|\b(\d+(?:\.\d+)?)\b/g;

const RE_CSS =
  /(\/\*[^*]*\*+(?:[^/*][^*]*\*+)*\/)|("[^"]*"|'[^']*')|(@[a-zA-Z-]+)|(--[a-zA-Z0-9-]+)|\b([a-z-]+)(?=\s*:)|\b(\d+(?:\.\d+)?(?:px|em|rem|%|s|ms|vh|vw|fr|deg)?)\b/g;

const RE_JSON = /("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g;

function highlight(code: string, lang: Lang): string {
  const source = escapeHtml(code);

  if (lang === "js") {
    return source.replace(RE_JS, (_m, comment, str, kw, num) => {
      if (comment) return `<span class="tok-c">${comment}</span>`;
      if (str) return `<span class="tok-s">${str}</span>`;
      if (kw) return `<span class="tok-k">${kw}</span>`;
      if (num) return `<span class="tok-n">${num}</span>`;
      return _m;
    });
  }

  if (lang === "css") {
    return source.replace(RE_CSS, (_m, comment, str, at, custom, prop, num) => {
      if (comment) return `<span class="tok-c">${comment}</span>`;
      if (str) return `<span class="tok-s">${str}</span>`;
      if (at) return `<span class="tok-k">${at}</span>`;
      if (custom) return `<span class="tok-p">${custom}</span>`;
      if (prop) return `<span class="tok-p">${prop}</span>`;
      if (num) return `<span class="tok-n">${num}</span>`;
      return _m;
    });
  }

  return source.replace(RE_JSON, (m, str, colon, bool, num) => {
    if (str) {
      return colon !== undefined && colon !== ""
        ? `<span class="tok-k">${str}</span>${colon}`
        : `<span class="tok-s">${str}</span>`;
    }
    if (bool) return `<span class="tok-k">${bool}</span>`;
    if (num) return `<span class="tok-n">${num}</span>`;
    return m;
  });
}

/* ------------------------------------------------------------- component */

export default function SourceBrowser() {
  const [index, setIndex] = useState(0);
  const file = FILES[index];

  const html = useMemo(() => highlight(file.code, file.lang), [file]);
  const lineCount = useMemo(() => file.code.split("\n").length, [file]);
  const size = useMemo(
    () => new Blob([file.code]).size.toLocaleString("id-ID"),
    [file]
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(file.code);
      showToast(`${file.name} tersalin ke clipboard`);
    } catch {
      showToast("Gagal menyalin");
    }
  };

  const download = () => {
    const blob = new Blob([file.code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`${file.name} diunduh`);
  };

  return (
    <section id="berkas" data-index="04" className="relative">
      <SectionHead
        index="04"
        title="Berkas sumber"
        note="Empat berkas, tanpa dependensi eksternal"
      />

      <div className="border-t border-ink/15 px-6 pb-14 pt-8 lg:px-10">
        <div className="border border-ink/25 bg-paper-2/50">
          {/* header bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/25 bg-ink px-4 py-2.5 text-paper">
            <div className="flex min-w-0 items-baseline gap-3">
              <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.18em] text-marker">
                Berkas
              </span>
              <span className="truncate font-mono text-[13px] font-semibold">
                {file.name}
              </span>
              <span className="hidden font-mono text-[10px] tracking-[0.1em] text-paper/65 sm:inline">
                {lineCount} baris / {size} byte
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-ui
                onClick={copy}
                className="border border-paper/35 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-paper transition-colors hover:bg-paper hover:text-ink"
              >
                Salin
              </button>
              <button
                type="button"
                data-ui
                onClick={download}
                className="border border-paper/35 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-paper transition-colors hover:bg-paper hover:text-ink"
              >
                Unduh
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-[230px_1fr]">
            {/* spine */}
            <div className="flex overflow-x-auto border-b border-ink/25 md:block md:overflow-visible md:border-b-0 md:border-r">
              {FILES.map((f, i) => {
                const on = i === index;
                return (
                  <button
                    key={f.name}
                    type="button"
                    data-ui
                    onClick={() => setIndex(i)}
                    className={[
                      "group flex shrink-0 flex-col items-start gap-1 border-ink/15 px-4 py-3.5 text-left transition-colors md:w-full md:border-b",
                      on ? "bg-signal text-paper" : "text-ink hover:bg-paper",
                    ].join(" ")}
                  >
                    <span className="font-mono text-[12px] font-semibold">
                      {f.name}
                    </span>
                    <span
                      className={[
                        "font-mono text-[10px] leading-tight",
                        on ? "text-paper/80" : "text-muted",
                      ].join(" ")}
                    >
                      {f.role}
                    </span>
                  </button>
                );
              })}
              <div className="hidden px-4 py-4 md:block">
                <p className="font-mono text-[10px] leading-relaxed text-muted">
                  Semua berkas berada dalam satu folder yang sama saat memuat
                  unpacked.
                </p>
              </div>
            </div>

            {/* code */}
            <div className="code-scroll h-[460px] overflow-auto bg-[#f6f2e9]">
              <div className="flex min-w-max">
                <div
                  aria-hidden
                  className="sticky left-0 z-10 w-12 shrink-0 select-none border-r border-rule bg-[#efe9de] py-4 pr-3 text-right font-mono text-[11px] leading-[1.65] text-muted"
                >
                  {Array.from({ length: lineCount }, (_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>
                <pre
                  className="whitespace-pre px-4 py-4 font-mono text-[11px] leading-[1.65] text-ink"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              </div>
            </div>
          </div>
        </div>

        <p className="mt-4 max-w-[70ch] font-mono text-[11px] leading-relaxed text-muted">
          Berkas juga tersedia untuk diunduh satu per satu melalui tombol
          Unduh di atas, atau disalin langsung ke clipboard.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------- shared heading */

export function SectionHead({
  index,
  title,
  note,
}: {
  index: string;
  title: string;
  note: string;
}) {
  return (
    <div className="border-t border-ink/25 bg-paper-2/30">
      <div className="ticks-x h-[7px] w-full" />
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 px-6 py-5 lg:px-10">
        <div className="flex items-baseline gap-4">
          <span className="font-mono text-[11px] font-semibold tracking-[0.2em] text-signal">
            {index}
          </span>
          <h2 className="font-display text-[clamp(1.4rem,3vw,2.2rem)] font-extrabold uppercase leading-none tracking-[-0.02em]">
            {title}
          </h2>
        </div>
        <span className="font-mono text-[11px] tracking-[0.04em] text-muted">
          {note}
        </span>
      </div>
    </div>
  );
}
