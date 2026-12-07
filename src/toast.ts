let host: HTMLDivElement | null = null;
let timer: number | null = null;

/** Toast ala ekstensi: 1,5 detik, flat, tanpa bayangan. */
export function showToast(text = "Tersalin ke clipboard", ms = 1500): void {
  if (typeof document === "undefined") return;

  if (!host) {
    host = document.createElement("div");
    host.className = "site-toast";
    host.setAttribute("data-ui", "1");
    host.setAttribute("aria-live", "polite");
    document.documentElement.appendChild(host);
  }

  host.textContent = text;
  void host.offsetWidth;
  host.classList.add("is-on");

  if (timer !== null) window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    host?.classList.remove("is-on");
    timer = null;
  }, ms);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      showToast("Tersalin ke clipboard");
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
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    showToast(ok ? "Tersalin ke clipboard" : "Gagal menyalin ke clipboard");
    return ok;
  } catch {
    showToast("Gagal menyalin ke clipboard");
    return false;
  }
}
