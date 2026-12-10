import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist/**", "node_modules/**", "coverage/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,

  /* ------------------------------------------------------------ React/TS */
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
  {
    // Deklarasi ambient (`declare var`) memang harus memakai var.
    files: ["src/**/*.d.ts"],
    rules: { "no-var": "off" },
  },
  {
    // Hook React yang memakai setState guna menyinkronkan state eksternal
    // (window.__IC__) — sengaja, bukan cascading render.
    files: ["src/useInspector.ts"],
    rules: { "react-hooks/set-state-in-effect": "off" },
  },

  /* ------------------------------------------------- JS ekstensi (vanilla) */
  {
    // Berjalan sebagai content script + service worker: chrome.* tersedia.
    // Ditandai `sourceType: script` karena keduanya bukan modul ES.
    files: ["src/extension/**/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: { ...globals.browser, ...globals.webextensions, chrome: "readonly" },
    },
    rules: {
      // Banyak catch sengaja kosong (mis. "tab sudah ditutup").
      "no-empty": ["error", { allowEmptyCatch: true }],
      // `catch (err)` tanpa pemakaian adalah pola yang sudah ada sejak awal.
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", caughtErrors: "none" },
      ],
      // Skrip kuno memakai var/IIFE — bukan objek refactor saat ini.
      "no-var": "off",
      "prefer-const": "off",
    },
  },

  /* --------------------------------------------------------- test & config */
  {
    files: [
      "tests/**/*.{ts,tsx}",
      "*.config.{js,ts}",
      "vite.config.ts",
      "scripts/**/*.mjs",
    ],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      // Fake chrome & harness uji sengaja memakai `any`.
      "@typescript-eslint/no-explicit-any": "off",
    },
  }
);
