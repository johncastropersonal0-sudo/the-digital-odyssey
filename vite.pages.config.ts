// Builds the site as plain files for GitHub Pages (.github/workflows/pages.yml).
// Lovable does not use this file: it builds with vite.config.ts.
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const base = process.env["PAGES_BASE"] ?? "/the-digital-odyssey/";

export default defineConfig({
  root: "pages",
  base,
  publicDir: "../public",
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    dedupe: ["react", "react-dom", "three"],
  },
  plugins: [react(), tailwindcss()],
  // three.js is most of the code. In a file of its own it stays cached between updates.
  build: { outDir: "../dist-pages", emptyOutDir: true, chunkSizeWarningLimit: 1800 },
});
