// Builds the site as plain files for GitHub Pages (.github/workflows/pages.yml).
// Lovable does not use this file: it builds with vite.config.ts.
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const base = process.env["PAGES_BASE"] ?? "/the-digital-odyssey/";

/** Lovable keeps the rock models on its own servers; here they are files of the site itself. */
function localModels(): Plugin {
  const suffix = ".glb.asset.json";
  return {
    name: "local-models",
    enforce: "pre",
    load(id) {
      if (!id.endsWith(suffix)) return null;
      const file = basename(id, suffix);
      return { code: `export default { url: "${base}models/${file}.glb" };`, moduleType: "js" };
    },
  };
}

export default defineConfig({
  root: "pages",
  base,
  publicDir: "../public",
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    dedupe: ["react", "react-dom", "three"],
  },
  plugins: [localModels(), react(), tailwindcss()],
  build: { outDir: "../dist-pages", emptyOutDir: true, chunkSizeWarningLimit: 1800 },
});
