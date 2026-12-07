import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyToClipboard, copyText, showToast } from "../src/toast";

const originalExec = document.execCommand;

function setSecureContext(value: boolean) {
  Object.defineProperty(window, "isSecureContext", { value, configurable: true });
}

describe("S9 — satu jalur salin untuk halaman demo (src/toast.ts)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    document.documentElement
      .querySelectorAll(".site-toast")
      .forEach((n) => n.remove());
  });

  afterEach(() => {
    document.execCommand = originalExec;
    vi.restoreAllMocks();
  });

  it("memakai navigator.clipboard pada konteks aman", async () => {
    setSecureContext(true);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    await expect(copyToClipboard("halo")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("halo");
  });

  it("jatuh ke execCommand bila clipboard API ditolak", async () => {
    setSecureContext(true);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });
    document.execCommand = vi.fn().mockReturnValue(true);

    await expect(copyToClipboard("halo")).resolves.toBe(true);
    expect(document.execCommand).toHaveBeenCalledWith("copy");
    // textarea sementara harus dibersihkan
    expect(document.querySelectorAll("textarea")).toHaveLength(0);
  });

  it("jatuh ke execCommand bila tidak ada konteks aman", async () => {
    setSecureContext(false);
    document.execCommand = vi.fn().mockReturnValue(true);

    await expect(copyToClipboard("x")).resolves.toBe(true);
    expect(document.execCommand).toHaveBeenCalled();
  });

  it("melaporkan kegagalan tanpa melempar, dan tetap membersihkan textarea", async () => {
    setSecureContext(false);
    document.execCommand = vi.fn().mockReturnValue(false);

    await expect(copyText("x")).resolves.toBe(false);
    expect(document.querySelectorAll("textarea")).toHaveLength(0);
    const toast = document.querySelector<HTMLElement>(".site-toast")!;
    expect(toast.textContent).toBe("Gagal menyalin ke clipboard");
  });

  it("menampilkan satu toast saat menyalin berhasil", async () => {
    setSecureContext(true);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });

    await copyText("halo");
    await copyText("halo lagi");

    expect(document.querySelectorAll(".site-toast")).toHaveLength(1);
    expect(document.querySelector(".site-toast")!.textContent).toBe("Tersalin ke clipboard");
  });

  it("toast memasang ulang host bila node-nya dihapus dari DOM", () => {
    showToast("pertama");
    const first = document.querySelector(".site-toast")!;
    first.remove();

    showToast("kedua");

    const nodes = document.querySelectorAll(".site-toast");
    expect(nodes).toHaveLength(1);
    expect(nodes[0].textContent).toBe("kedua");
  });
});
