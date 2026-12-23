// Entry for the GitHub Pages copy of the site: the same pages, without a server.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { projectBy } from "@/odyssey/content";
import { Experience } from "@/odyssey/Experience";
import { ProjectPage } from "@/odyssey/ProjectPage";
import "@/styles.css";

const project = projectBy(/\/projects\/([\w-]+)\/?$/.exec(window.location.pathname)?.[1]);
const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>{project ? <ProjectPage project={project} /> : <Experience />}</StrictMode>,
  );
}
