import { useEffect, useRef, useState } from "react";
import type { CSSProperties, SyntheticEvent } from "react";
import {
  CHROME_WEB_STORE_URL,
  downloadExtensionZip,
  EXTENSION_FILES,
  EXTENSION_VERSION,
  EXTENSION_ZIP_NAME,
} from "./extensionBundle";
import { SectionHead } from "./SourceBrowser";
import { buildPayload } from "./useInspector";
import { copyText, showToast } from "./toast";

const caliperUrl = `${import.meta.env.BASE_URL}images/caliper.jpg`;
const deskUrl = `${import.meta.env.BASE_URL}images/desk.jpg`;

const hideBroken = (e: SyntheticEvent<HTMLImageElement>) => {
  e.currentTarget.style.display = "none";
};

/* ------------------------------------------------------------------ rail */

const NAV = [
  { id: "muka", label: "Muka" },
  { id: "alur", label: "Alur kerja" },
  { id: "mode", label: "Mode salinan" },
  { id: "berkas", label: "Berkas" },
  { id: "pasang", label: "Pemasangan" },
];

export function Rail({ current }: { current: string }) {
  return (
    <nav
      data-ui
      aria-label="Indeks lembar"
      className="fixed left-0 top-0 z-40 hidden h-screen w-14 flex-col items-center justify-between border-r border-ink/20 bg-paper-2/70 py-5 lg:flex"
    >
      <a href="#muka" aria-label="Ke bagian muka" className="block">
        <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden>
          <rect x="1" y="1" width="24" height="24" stroke="#14130f" strokeWidth="1.5" />
          <path d="M1 8V1H8" stroke="#d8380f" strokeWidth="3" />
          <path d="M25 18V25H18" stroke="#d8380f" strokeWidth="3" />
          <rect x="9" y="9" width="8" height="8" stroke="#14130f" strokeWidth="1.5" />
        </svg>
      </a>

      <ul className="flex flex-col items-center gap-5">
        {NAV.map((item, i) => {
          const id = String(i + 1).padStart(2, "0");
          const on = current === id;
          return (
            <li key={item.id} className="flex flex-col items-center gap-2">
              <span
                className={["h-1.5 w-1.5", on ? "bg-signal" : "bg-rule"].join(" ")}
              />
              <a
                href={`#${item.id}`}
                className={[
                  "font-mono text-[10px] uppercase tracking-[0.16em] transition-colors",
                  on ? "font-semibold text-ink" : "text-muted hover:text-ink",
                ].join(" ")}
                style={{ writingMode: "vertical-rl" }}
              >
                {id} {item.label}
              </a>
            </li>
          );
        })}
      </ul>

      <span
        className="font-mono text-[10px] tracking-[0.16em] text-muted"
        style={{ writingMode: "vertical-rl" }}
      >
        REV C
      </span>
    </nav>
  );
}

/* -------------------------------------------------------------- masthead */

export function Masthead({
  inspect,
  modeLabel,
  onToggle,
}: {
  inspect: boolean;
  modeLabel: string;
  onToggle: () => void;
}) {
  const downloadZip = () => {
    downloadExtensionZip();
    showToast(`${EXTENSION_ZIP_NAME} diunduh — lanjut ke 05 Pemasangan`, 2200);
  };

  const primaryCtaClass =
    "inline-flex items-center gap-3 border border-ink bg-ink px-6 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-paper transition-colors hover:border-signal hover:bg-signal";

  return (
    <header id="muka" data-index="01" className="relative">
      <div className="grid lg:grid-cols-12">
        <div className="order-1 px-6 pb-10 pt-12 lg:col-span-7 lg:px-10 lg:pt-16">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-2">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 bg-signal" />
              Manifest V3
            </span>
            <span className="text-rule">/</span>
            <span>5 mode salinan</span>
            <span className="text-rule">/</span>
            <span>Vanilla JS</span>
          </div>

          <h1 className="mt-7 font-display text-[clamp(3.4rem,12vw,9rem)] font-black uppercase leading-[0.82] tracking-[-0.045em]">
            <span className="block">
              Sorot<span className="text-signal">.</span>
            </span>
            <span className="block">
              Pilih<span className="text-signal">.</span>
            </span>
            <span className="block">
              Tempel<span className="text-signal">.</span>
            </span>
          </h1>

          <div className="mt-7 max-w-[58ch] border-l-2 border-signal pl-4">
            <p className="text-[15px] leading-[1.65] text-ink-2 sm:text-base">
              Ekstensi Chrome untuk inspeksi elemen halaman dengan alur
              klik-untuk-menyalin. Arahkan kursor: kotak outline 1px solid
              mengelilingi bounding box, tooltip menampilkan{" "}
              <span className="font-mono text-[13px] text-ink">
                &lt;div#id.className&gt;
              </span>{" "}
              beserta ukurannya. Sekali klik, data elemen menempel di clipboard
              sesuai mode aktif — <strong className="font-semibold text-ink">Lengkap</strong>,{" "}
              <strong className="font-semibold text-ink">CSS</strong>,{" "}
              <strong className="font-semibold text-ink">Tailwind</strong>,{" "}
              <strong className="font-semibold text-ink">HTML</strong>, atau{" "}
              <strong className="font-semibold text-ink">Aset/Warna</strong>{" "}
              (SVG, URL media, HEX/RGB).
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            {CHROME_WEB_STORE_URL ? (
              <a
                href={CHROME_WEB_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-ui
                className={primaryCtaClass}
              >
                <span className="h-2.5 w-2.5 rounded-full bg-signal" />
                Tambahkan ke Chrome
              </a>
            ) : (
              <button
                type="button"
                data-ui
                onClick={downloadZip}
                title={EXTENSION_ZIP_NAME}
                className={primaryCtaClass}
              >
                <span className="h-2.5 w-2.5 rounded-full bg-signal" />
                Unduh ekstensi (.ZIP)
              </button>
            )}

            <button
              type="button"
              data-ui
              onClick={onToggle}
              aria-pressed={inspect}
              className={[
                "inline-flex items-center gap-3 border px-5 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] transition-colors",
                inspect
                  ? "border-signal bg-paper text-signal"
                  : "border-ink/35 bg-paper-2/60 text-ink hover:border-ink",
              ].join(" ")}
            >
              <span
                className={[
                  "h-2.5 w-2.5 rounded-full",
                  inspect ? "bg-signal" : "bg-ink/40",
                ].join(" ")}
              />
              {inspect ? "Mode inspeksi aktif" : "Coba demo inspeksi"}
            </button>

            <div className="font-mono text-[11px] leading-relaxed text-ink-2">
              <span className="border border-ink/30 bg-paper-2 px-2 py-1 font-semibold">
                Alt + Shift + I
              </span>
              <span className="ml-2">
                {inspect
                  ? "· Escape keluar · tombol 1-5 ganti mode"
                  : "· pintasan demo / ekstensi"}
              </span>
            </div>
          </div>

          <p className="mt-4 max-w-[58ch] font-mono text-[11px] leading-relaxed text-muted">
            {inspect ? (
              `Mode aktif: ${modeLabel}. Klik badge INSPECT: ON di pojok kanan atas untuk membuka panel mode, lalu klik elemen mana pun.`
            ) : CHROME_WEB_STORE_URL ? (
              "Membuka listing Chrome Web Store — klik Add to Chrome untuk memasang dengan pembaruan otomatis. Tombol Coba demo menjalankan content.js dan content.css yang sama di halaman ini."
            ) : (
              <>
                {EXTENSION_ZIP_NAME} berisi {EXTENSION_FILES.length} berkas dalam
                satu tingkat folder (mode salin + Detektor Warna mandiri).
                Ekstrak ZIP, lalu ikuti{" "}
                <a
                  href="#pasang"
                  data-ui
                  className="font-semibold text-ink-2 underline decoration-signal underline-offset-4 hover:text-signal"
                >
                  05 Pemasangan
                </a>{" "}
                (Load unpacked). Auto-install dari halaman web hanya tersedia
                lewat Chrome Web Store; demo langsung tetap memakai berkas
                ekstensi yang sama.
              </>
            )}
          </p>
        </div>

        <div className="relative order-2 min-h-[42vh] border-t border-ink/25 bg-paper-2 lg:col-span-5 lg:min-h-[560px] lg:border-l lg:border-t-0">
          <div className="absolute inset-0 bg-[linear-gradient(135deg,#e6e0d3_0%,#d9d2c2_100%)]" />
          <img
            src={deskUrl}
            onError={hideBroken}
            alt="Meja gambar dengan lembar vallum, jangka sorong, dan pensil merah"
            className="absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: "58% 50%" }}
          />
          <div className="absolute inset-0 hidden bg-[linear-gradient(to_right,rgba(239,234,224,0.9)_0%,rgba(239,234,224,0.12)_40%,rgba(239,234,224,0)_72%)] lg:block" />
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(239,234,224,0.35)_0%,rgba(239,234,224,0)_35%)] lg:hidden" />
          <div className="absolute inset-0 border border-paper/30" />

          <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between gap-4">
            <span className="bg-ink/85 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-paper">
              Lembar 01 / meja gambar
            </span>
            <span className="hidden font-mono text-[10px] tracking-[0.1em] text-ink/70 sm:block">
              1536 x 1024 px
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap border-y border-ink/25 bg-paper-2/60 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-2">
        {[
          "Lembar 01-05",
          "5 mode salinan",
          `${EXTENSION_FILES.length} berkas`,
          "Alt+Shift+I / C",
          "745 warna lokal",
          `v${EXTENSION_VERSION}`,
        ].map((item, i) => (
          <span
            key={item}
            className={[
              "flex items-center gap-3 px-5 py-3",
              i > 0 ? "border-l border-ink/15" : "",
            ].join(" ")}
          >
            <span className="h-1 w-1 bg-signal" />
            {item}
          </span>
        ))}
      </div>
    </header>
  );
}

/* -------------------------------------------------------------- workflow */

const STEPS = [
  {
    n: "01",
    title: "Aktifkan mode inspeksi",
    body: "Klik ikon ekstensi di toolbar atau tekan Alt+Shift+I. Badge datar INSPECT: ON muncul di pojok kanan atas lengkap dengan mode yang sedang aktif. Tekan Escape kapan saja untuk keluar.",
    code: "Alt + Shift + I",
  },
  {
    n: "02",
    title: "Sorot elemen saat hover",
    body: "Kotak outline tipis solid mengelilingi bounding box elemen persis, tanpa glow dan tanpa bayangan. Tooltip ringkas di dekat kursor menampilkan tag, id, kelas, serta lebar x tinggi piksel. Overlay memakai pointer-events: none agar elemen di bawahnya tetap terdeteksi.",
    code: "pointer-events: none",
  },
  {
    n: "03",
    title: "Pilih mode & periksa target",
    body: "Klik badge untuk membuka lembar mode: target yang disorot beserta ukurannya tampil sebelum disalin, lengkap dengan tombol Salin target dan navigasi panah / tombol 1 sampai 5 (Lengkap, CSS, Tailwind, HTML, Aset/Warna). Dari lembar yang sama ada tombol Detektor Warna — alat mandiri (Alt+Shift+C) untuk gaya elemen, piksel foto, palet halaman + token :root, riwayat 50 warna, basis 745 nama, kontras WCAG, dan harmoni HSL.",
    code: "1-5 · Alt+Shift+C",
  },
  {
    n: "04",
    title: "Klik untuk menyalin",
    body: "Aksi bawaan halaman dibatalkan dengan preventDefault dan stopPropagation - tautan tidak terbuka, formulir tidak ter-submit. Data sesuai mode langsung tersalin, lalu toast Tersalin ke clipboard tampil selama 1,5 detik.",
    code: "z-index: 2147483647",
  },
];

export function Workflow() {
  return (
    <section id="alur" data-index="02">
      <SectionHead index="02" title="Alur kerja" note="Empat langkah, nol klik ekstra" />
      <div className="border-t border-ink/15">
        {STEPS.map((step) => (
          <article
            key={step.n}
            className="grid gap-4 border-b border-ink/15 px-6 py-8 md:grid-cols-[92px_1fr] lg:px-10"
          >
            <div className="flex items-start">
              <span className="stroke-num-signal font-display text-[52px] font-black leading-[0.8] md:text-[64px]">
                {step.n}
              </span>
            </div>
            <div className="grid gap-5 md:grid-cols-[1fr_220px] md:gap-10">
              <div>
                <h3 className="font-display text-lg font-extrabold uppercase tracking-[-0.01em] sm:text-xl">
                  {step.title}
                </h3>
                <p className="mt-2.5 max-w-[62ch] text-[15px] leading-[1.65] text-ink-2">
                  {step.body}
                </p>
              </div>
              <div className="self-start">
                <div className="border border-ink/25 bg-paper-2 px-3 py-2.5 font-mono text-[11px] font-medium text-ink">
                  {step.code}
                </div>
                <div className="ticks-x mt-2 h-[7px] w-full" />
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ----------------------------------------------------------- mode salinan */

const MODE_ORDER = ["lengkap", "css", "tailwind", "html", "aset"];

const TARGETS = [
  { id: "kartu", label: "div.kartu", hint: "warna, radius, layout" },
  { id: "gambar", label: "img", hint: "src, currentSrc" },
  { id: "ikon", label: "svg", hint: "kode SVG, fill" },
];

export function MaterialBand() {
  return (
    <div className="relative h-[190px] overflow-hidden border-b border-ink/25 bg-[linear-gradient(135deg,#ded7c7_0%,#cfc7b5_100%)] md:h-[250px]">
      <img
        src={caliperUrl}
        onError={hideBroken}
        alt="Jangka sorong mengukur tepukan kertas vallum"
        className="absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: "50% 45%" }}
      />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(20,19,15,0.72)_0%,rgba(20,19,15,0.28)_46%,rgba(20,19,15,0)_82%)]" />
      <div className="absolute inset-y-0 left-6 flex max-w-[46ch] flex-col justify-center gap-2 md:left-10">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-marker">
          Pengukuran bounding box
        </span>
        <p className="font-display text-[clamp(1.05rem,2.4vw,1.7rem)] font-extrabold uppercase leading-[1.06] tracking-[-0.02em] text-paper">
          Setiap klik mengunci kotak yang terukur, bukan tebakan koordinat.
        </p>
      </div>
      <div className="absolute bottom-4 right-5 hidden font-mono text-[10px] tracking-[0.14em] text-paper/70 sm:block">
        1 px outline / tanpa glow
      </div>
    </div>
  );
}

export function Modes({
  mode,
  setMode,
}: {
  mode: string;
  setMode: (id: string) => void;
}) {
  const [target, setTarget] = useState("kartu");
  const [output, setOutput] = useState("");
  const cardRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el =
      target === "gambar"
        ? imgRef.current
        : target === "ikon"
          ? svgRef.current
          : cardRef.current;
    if (!el) return;
    const id = window.setTimeout(() => {
      setOutput(buildPayload(el, mode) || "(logika inspeksi belum siap)");
    }, 0);
    return () => window.clearTimeout(id);
  }, [mode, target]);

  const copyOut = async () => {
    await copyText(output);
  };

  const labels: Record<string, string> = {
    lengkap: "Lengkap",
    css: "CSS",
    tailwind: "Tailwind",
    html: "HTML",
    aset: "Aset/Warna",
  };

  const targetStyle = (id: string): CSSProperties =>
    id === target
      ? { outline: "2px solid #d8380f", outlineOffset: "3px" }
      : {};

  return (
    <section id="mode" data-index="03">
      <SectionHead
        index="03"
        title="Lima mode salinan"
        note="Dihasilkan langsung oleh content.js di halaman ini"
      />

      <div className="grid border-t border-ink/15 lg:grid-cols-12">
        {/* spesimen */}
        <div className="border-b border-ink/15 px-6 py-8 lg:col-span-5 lg:border-b-0 lg:border-r lg:px-10">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
            Spesimen - pilih elemen yang akan diperiksa
          </p>

          <div
            ref={cardRef}
            id="spesimen-kartu"
            data-testid="kartu-spesimen"
            className="mt-4 flex gap-4 border border-ink/25 bg-[#14130f] p-5 text-paper"
            style={targetStyle("kartu")}
          >
            <img
              ref={imgRef}
              id="spesimen-gambar"
              src={deskUrl}
              onError={hideBroken}
              alt="Cuplikan meja gambar"
              className="h-24 w-24 shrink-0 border border-paper/25 object-cover"
              style={targetStyle("gambar")}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <svg
                  ref={svgRef}
                  id="spesimen-ikon"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#f0c020"
                  strokeWidth="2"
                  aria-hidden
                  style={targetStyle("ikon")}
                >
                  <rect x="3" y="3" width="18" height="18" />
                  <path d="M3 9h18M9 3v18" />
                </svg>
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#a8a296]">
                  spesimen
                </span>
              </div>
              <p className="mt-2 font-display text-[17px] font-extrabold leading-tight">
                Kartu Ringkasan
              </p>
              <p className="mt-1 text-[13px] leading-snug text-[#c9c1b0]">
                Elemen nyata dengan id, class, atribut data, warna, radius, dan
                ikon SVG di dalamnya.
              </p>
              <span className="mt-3 inline-block border border-[#d8380f] bg-[#d8380f] px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#fffdf7]">
                data-testid
              </span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {TARGETS.map((t) => (
              <button
                key={t.id}
                type="button"
                data-ui
                onClick={() => setTarget(t.id)}
                aria-pressed={target === t.id}
                className={[
                  "border px-3 py-2 text-left font-mono text-[11px] transition-colors",
                  target === t.id
                    ? "border-signal bg-signal text-paper"
                    : "border-ink/30 bg-paper-2 text-ink hover:border-ink",
                ].join(" ")}
              >
                <span className="font-semibold">{t.label}</span>
                <span className="block text-[9.5px] opacity-80">{t.hint}</span>
              </button>
            ))}
          </div>

          <p className="mt-5 max-w-[46ch] font-mono text-[11px] leading-relaxed text-muted">
            Aktifkan mode inspeksi, lalu klik spesimen di atas: hasilnya sama
            dengan yang ditampilkan di sebelah kanan.
          </p>
        </div>

        {/* output */}
        <div className="lg:col-span-7">
          <div className="flex flex-wrap items-center gap-x-1 gap-y-2 border-b border-ink/15 bg-paper-2/60 px-6 py-3 lg:px-8">
            {MODE_ORDER.map((id, i) => (
              <button
                key={id}
                type="button"
                data-ui
                onClick={() => setMode(id)}
                aria-pressed={mode === id}
                className={[
                  "flex items-center gap-2 border px-3 py-1.5 font-mono text-[11px] transition-colors",
                  mode === id
                    ? "border-ink bg-ink text-paper"
                    : "border-transparent text-ink-2 hover:border-ink/30 hover:bg-paper",
                ].join(" ")}
              >
                <span className={mode === id ? "text-marker" : "text-signal"}>
                  {i + 1}
                </span>
                {labels[id]}
              </button>
            ))}
            <button
              type="button"
              data-ui
              onClick={copyOut}
              className="ml-auto border border-ink px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors hover:bg-ink hover:text-paper"
            >
              Salin contoh
            </button>
          </div>

          <pre className="code-scroll max-h-[520px] min-h-[320px] overflow-auto whitespace-pre px-6 py-5 font-mono text-[11.5px] leading-[1.7] text-ink lg:px-8">
            {output || "Memuat contoh..."}
          </pre>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- install */

const INSTALL = [
  {
    n: "01",
    t: "Unduh lalu ekstrak berkas ZIP",
    d: `Klik Unduh ekstensi (.ZIP) di bagian Muka atau Unduh semua (.zip) di bagian 04, lalu Extract All ${EXTENSION_ZIP_NAME}. Seluruh ${EXTENSION_FILES.length} berkas harus berada di tingkat folder yang sama - tanpa subfolder. color-data.js dan color-panel.js baru dimuat ke tab saat Detektor Warna dipakai.`,
  },
  {
    n: "02",
    t: "Buka chrome://extensions",
    d: "Ketik alamat tersebut di bilah alamat Chrome, bukan lewat menu ekstensi.",
  },
  {
    n: "03",
    t: "Aktifkan Developer mode",
    d: "Sakelar di pojok kanan atas halaman ekstensi akan memunculkan tombol Load unpacked.",
  },
  {
    n: "04",
    t: "Klik Load unpacked",
    d: "Pilih folder hasil ekstrak yang langsung berisi manifest.json (bukan berkas .zip dan bukan folder induknya), lalu tekan Select Folder.",
  },
  {
    n: "05",
    t: "Jalankan mode salin atau Detektor Warna",
    d: "Klik ikon ekstensi atau tekan Alt+Shift+I untuk menyalin elemen. Tekan Alt+Shift+C (atau tombol Detektor Warna di panel) untuk membuka sidebar warna mandiri kapan saja, termasuk saat mode salin sedang mati.",
  },
];

const INSTALL_CHECK = [
  {
    k: "Alt+Shift+I",
    t: "Mode salin",
    d: "Arahkan kursor ke elemen: lembar menampilkan target & ukuran sebelum Anda menekan Salin target.",
  },
  {
    k: "Alt+Shift+C",
    t: "Warna mandiri",
    d: "Saat mode salin mati, Detektor Warna tetap terbuka; coba Gaya elemen atau Titik foto.",
  },
  {
    k: "Badge ON",
    t: "Berjalan berdampingan",
    d: "Buka Detektor Warna dari lembar salin: mode salin tetap aktif dan Escape di panel warna tidak mematikannya.",
  },
];

const TECH_LIMITS = [
  {
    t: "Halaman bawaan browser",
    d: "chrome://, Chrome Web Store, dan halaman internal lain tidak dapat diinspeksi; badge menampilkan N/A.",
  },
  {
    t: "Pipet layar (EyeDropper)",
    d: "Memerlukan konteks aman (HTTPS atau localhost) dan gestur pengguna. Bila API tidak tersedia, gunakan Titik foto.",
  },
  {
    t: "Piksel foto & kuota tangkapan",
    d: "Gambar same-origin dibaca lewat kanvas lokal; foto lintas asal memakai captureVisibleTab PNG (sekitar 2 kali/detik) dengan jeda kuota otomatis.",
  },
  {
    t: "Token :root lintas asal",
    d: "Stylesheet dari origin lain tanpa CORS tidak dapat dibaca cssRules-nya, sehingga token di dalamnya dilewati.",
  },
  {
    t: "Kontras di atas gradien / gambar",
    d: "Rasio WCAG teks terhadap latar solid bersifat perkiraan; ukur piksel nyatanya lewat Titik foto. Balik lawan membalik pasangan tanpa mengubah rasio.",
  },
  {
    t: "Data & penyimpanan lokal",
    d: "745 nama warna dibundel tanpa unduhan saat runtime; riwayat maksimal 50 warna dan posisi sidebar disimpan di storage.local profil browser.",
  },
];

export function Install() {
  return (
    <section id="pasang" data-index="05">
      <SectionHead
        index="05"
        title="Pemasangan"
        note="Unduh ZIP → ekstrak → chrome://extensions → Load unpacked"
      />

      <div className="grid border-t border-ink/15 lg:grid-cols-12">
        <div className="flex flex-col border-b border-ink/15 lg:col-span-7 lg:border-b-0 lg:border-r">
          <ol>
            {INSTALL.map((item) => (
              <li
                key={item.n}
                className="flex gap-5 border-b border-ink/15 px-6 py-6 last:border-b-0 lg:px-10"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-ink font-mono text-[11px] font-semibold">
                  {item.n}
                </span>
                <div>
                  <h3 className="font-display text-[15px] font-extrabold uppercase tracking-[-0.01em]">
                    {item.t}
                  </h3>
                  <p className="mt-1.5 max-w-[58ch] text-[14.5px] leading-[1.6] text-ink-2">
                    {item.d}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <div className="flex flex-1 flex-col border-t border-ink/15">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/15 bg-paper-2/60 px-6 py-2.5 font-mono text-[10px] uppercase tracking-[0.16em] lg:px-10">
              <span className="font-semibold text-ink">
                Uji cepat setelah Load unpacked
              </span>
              <span className="text-muted">±1 menit · v{EXTENSION_VERSION}</span>
            </div>
            <ul className="flex flex-1 flex-col">
              {INSTALL_CHECK.map((item) => (
                <li
                  key={item.k}
                  className="grid flex-1 content-center gap-1.5 border-b border-ink/15 px-6 py-3.5 last:border-b-0 sm:grid-cols-[108px_1fr] sm:items-baseline sm:gap-4 lg:px-10"
                >
                  <span className="w-fit border border-ink/35 bg-paper-2 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-ink">
                    {item.k}
                  </span>
                  <p className="text-[13.5px] leading-[1.55] text-ink-2">
                    <strong className="font-semibold text-ink">{item.t}:</strong>{" "}
                    {item.d}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col lg:col-span-5">
          <div className="border-b border-ink/15 bg-ink px-6 py-3 font-mono text-[10px] uppercase tracking-[0.18em] text-marker lg:px-8">
            Catatan teknis
          </div>

          <div className="border-b border-ink/15 px-6 py-5 lg:px-8">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
              Pintasan
            </p>
            <p className="mt-2 font-mono text-[13px] font-semibold">
              Alt + Shift + I · mode salin
            </p>
            <p className="mt-1 font-mono text-[13px] font-semibold">
              Alt + Shift + C · Detektor Warna
            </p>
            <p className="mt-1.5 text-[14px] leading-[1.6] text-ink-2">
              Keduanya dideklarasikan pada blok commands di manifest.json dan
              bisa diubah di chrome://extensions/shortcuts. Pada mode salin,
              tombol 1-5 berpindah mode dan Escape keluar. Pada Detektor Warna,
              Escape membatalkan pemilihan elemen / titik foto / pipet terlebih
              dahulu.
            </p>
          </div>

          <div className="border-b border-ink/15 px-6 py-5 lg:px-8">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
              Dua alat terpisah
            </p>
            <p className="mt-2 text-[14px] leading-[1.6] text-ink-2">
              Klik badge INSPECT: ON membuka lembar target + 5 format salinan;
              klik ikon toolbar tetap sakelar on/off cepat. Detektor Warna
              berjalan di Shadow DOM tersendiri (dok kiri/kanan, bisa dilipat)
              sehingga CSS situs tidak merusaknya dan format salinan tidak
              berubah. Nama warna memakai = bila kode persis ada di basis 745,
              atau ≈ beserta HEX acuan dan selisih ΔRGB bila terdekat.
            </p>
          </div>

          <div className="border-b border-ink/15 px-6 py-5 lg:px-8">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
              Izin
            </p>
            <ul className="mt-2 space-y-1.5 font-mono text-[12px] leading-[1.55] text-ink-2">
              <li>activeTab - akses tab aktif & tangkapan piksel PNG</li>
              <li>scripting - injeksi ulang & muat modul warna on-demand</li>
              <li>storage - riwayat 50 warna & posisi sidebar secara lokal</li>
              <li className="text-muted">
                Menyalin lewat clipboard halaman; tanpa clipboardWrite,
                tanpa host_permissions luas, tanpa unduhan basis warna saat runtime
              </li>
            </ul>
          </div>

          <div className="flex flex-1 flex-col px-6 py-5 lg:px-8">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
              Pemasangan & pembaruan
            </p>
            <p className="mt-2 text-[14px] leading-[1.6] text-ink-2">
              Pada mode Load unpacked, tekan tombol reload di halaman ekstensi
              setiap kali berkas diubah. Situs biasa tidak dapat memasang
              ekstensi otomatis: untuk alur Add to Chrome + auto-update,
              terbitkan ke Chrome Web Store (public atau Unlisted) dengan ikon
              PNG + blok icons di manifest.json, lalu isi
              VITE_CHROME_WEB_STORE_URL.
            </p>
            <div className="mt-auto pt-3">
              <a
                href="#berkas"
                className="inline-flex w-fit items-center gap-2 border border-ink/35 bg-paper-2 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper"
              >
                Lihat {EXTENSION_FILES.length} berkas sumber · {EXTENSION_ZIP_NAME}
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-ink/15">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink/15 px-6 py-3 lg:px-10">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink">
            Batasan teknis
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            {TECH_LIMITS.length} catatan perilaku browser & data lokal
          </p>
        </div>
        <ol className="grid md:grid-cols-2">
          {TECH_LIMITS.map((item, i) => (
            <li
              key={item.t}
              className={[
                "flex gap-3.5 border-ink/15 px-6 py-4 lg:px-8",
                i < TECH_LIMITS.length - 1 ? "border-b" : "",
                i < TECH_LIMITS.length - 2 ? "md:border-b" : "md:border-b-0",
                i % 2 === 0 ? "md:border-r" : "",
              ].join(" ")}
            >
              <span className="mt-0.5 shrink-0 font-mono text-[10px] font-semibold text-signal">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-ink">
                  {item.t}
                </h3>
                <p className="mt-1 text-[13.5px] leading-[1.55] text-ink-2">
                  {item.d}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- titleblock */

const BLOCK = [
  ["Proyek", "Inspect Copy"],
  ["Manifest", "Version 3"],
  ["Versi", EXTENSION_VERSION],
  ["Berkas", String(EXTENSION_FILES.length)],
  ["Mode", "5 + Warna"],
  ["Lembar", "01 - 05"],
];

export function TitleBlock() {
  return (
    <footer className="border-t border-ink/25">
      <div className="ticks-x h-[7px] w-full" />
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
        {BLOCK.map(([label, value], i) => (
          <div
            key={label}
            className={[
              "border-ink/15 px-5 py-4",
              i % 2 === 1 ? "border-l" : "",
              "md:border-l lg:border-l",
              i === 0 ? "md:border-l-0 lg:border-l-0" : "",
              i === 3 ? "md:border-l-0 lg:border-l" : "",
              i >= 2 ? "border-t md:border-t-0" : "",
            ].join(" ")}
          >
            <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-muted">
              {label}
            </p>
            <p className="mt-1 font-mono text-[13px] font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/15 px-6 py-4 font-mono text-[10.5px] tracking-[0.08em] text-muted lg:px-10">
        <span>Inspect Copy - inspektor elemen klik-untuk-menyalin</span>
        <span>Vanilla JavaScript, tanpa dependensi eksternal, tanpa emoji</span>
      </div>
    </footer>
  );
}
