import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.ts"],
    restoreMocks: true,
    // Impor `.css?raw` harus melewati stub CSS kosong Vitest agar uji paket
    // ZIP memeriksa isi content.css yang sesungguhnya; CSS biasa tetap nonaktif.
    css: { include: /\?raw$/ },
  },
});
