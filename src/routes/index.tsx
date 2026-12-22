import { createFileRoute } from "@tanstack/react-router";
import { Experience } from "@/odyssey/Experience";

const TITLE = "The Digital Odyssey | John Mark Castro Magsino";
const DESCRIPTION =
  "A 3D portfolio you travel through: interactive worlds and games for the browser by John Mark Castro Magsino.";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
    ],
  }),
  component: Experience,
});
