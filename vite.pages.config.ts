// Builds the site as plain files for GitHub Pages (.github/workflows/pages.yml).
// Lovable does not use this file: it builds with vite.config.ts.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { HOME, PROJECT_HEADS, SITE } from "./src/odyssey/heads";

const base = process.env["PAGES_BASE"] ?? "/the-digital-odyssey/";

/** Gives every project a real file at its own address, with its own title and picture for link previews. */
const projectPages = (): Plugin => ({
  name: "project-pages",
  apply: "build",
  closeBundle() {
    const out = fileURLToPath(new URL("./dist-pages/", import.meta.url));
    const home = readFileSync(`${out}index.html`, "utf8");
    for (const { id, title, description } of PROJECT_HEADS) {
      mkdirSync(`${out}projects/${id}`, { recursive: true });
      writeFileSync(
        `${out}projects/${id}/index.html`,
        home
          .replaceAll(HOME.title, title)
          .replaceAll(HOME.description, description)
          .replaceAll(`${SITE}/social.jpg`, `${SITE}/projects/${id}.webp`)
          .replace(/\s*<meta property="og:image:(width|height|alt)"[^>]*>/g, "")
          .replace(`content="${SITE}/"`, `content="${SITE}/projects/${id}/"`),
      );
    }
  },
});

export default defineConfig({
  root: "pages",
  base,
  publicDir: "../public",
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    dedupe: ["react", "react-dom", "three"],
  },
  plugins: [react(), tailwindcss(), projectPages()],
  // three.js is most of the code. In a file of its own it stays cached between updates.
  build: { outDir: "../dist-pages", emptyOutDir: true, chunkSizeWarningLimit: 1800 },
});
