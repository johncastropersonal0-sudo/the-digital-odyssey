// Entry for the GitHub Pages copy of the site: the same page, without a server.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Experience } from "@/odyssey/Experience";
import "@/styles.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Experience />
    </StrictMode>,
  );
}
