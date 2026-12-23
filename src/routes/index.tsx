import { createFileRoute } from "@tanstack/react-router";
import { Experience } from "@/odyssey/Experience";
import { HOME } from "@/odyssey/heads";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: HOME.title },
      { name: "description", content: HOME.description },
      { property: "og:title", content: HOME.title },
      { property: "og:description", content: HOME.description },
    ],
  }),
  component: Experience,
});
