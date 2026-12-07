/**
 * Satu-satunya implementasi toast untuk halaman demo.
 * `content.js` punya toast sendiri (.ic-toast) yang hanya dipakai di dalam
 * ekstensi; keduanya harus tetap visual-identik.
 */
let host: HTMLDivElement | null = null;
let timer: number | null = null;

function ensureHost(): HTMLDivElement | null {
  if (typeof document === "undefined") return null;
  if (!host || !host.isConnected) {
    host = document.createElement("div");
    host.className = "site-toast";
    host.setAttribute("data-ui", "1");
    host.setAttribute("aria-live", "polite");
    document.documentElement.appendChild(host);
  }
  return host;
}

/** Toast ala ekstensi: 1,5 detik, flat, tanpa bayangan. */
export function showToast(text = "Tersalin ke clipboard", ms = 1500): void {
  const el = ensureHost();
  if (!el) return;

  el.textContent = text;
  void el.offsetWidth;
  el.classList.add("is-on");

  if (timer !== null) window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    host?.classList.remove("is-on");
    timer = null;
  }, ms);
}

/**
 * Salin teks dengan fallback yang sama seperti `fallbackCopy()` di
 * content.js: navigator.clipboard (konteks aman) -> textarea + execCommand.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* jatuh ke fallback */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("data-ui", "1");
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.left = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } finally {
      document.body.removeChild(area);
    }
    return ok;
  } catch {
    return false;
  }
}

/** Kompatibilitas: salin lalu tampilkan toast hasilnya. */
export async function copyText(text: string): Promise<boolean> {
  const ok = await copyToClipboard(text);
  showToast(ok ? "Tersalin ke clipboard" : "Gagal menyalin ke clipboard");
  return ok;
}
