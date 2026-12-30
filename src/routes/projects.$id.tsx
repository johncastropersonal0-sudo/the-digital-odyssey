import { createFileRoute, notFound } from "@tanstack/react-router";
import { projectBy } from "@/odyssey/content";
import { PROJECT_HEADS, SITE } from "@/odyssey/heads";
import { ProjectPage } from "@/odyssey/ProjectPage";

export const Route = createFileRoute("/projects/$id")({
  loader: ({ params }) => {
    if (!projectBy(params.id)) throw notFound();
  },
  head: ({ params }) => {
    const head = PROJECT_HEADS.find((h) => h.id === params.id);
    if (!head) return {};
    return {
      meta: [
        { title: head.title },
        { name: "description", content: head.description },
        { property: "og:title", content: head.title },
        { property: "og:description", content: head.description },
        { property: "og:image", content: `${SITE}/projects/${head.id}.webp` },
        { name: "twitter:title", content: head.title },
        { name: "twitter:description", content: head.description },
        { name: "twitter:image", content: `${SITE}/projects/${head.id}.webp` },
      ],
    };
  },
  component: Page,
});

function Page() {
  const project = projectBy(Route.useParams().id);
  return project ? <ProjectPage key={project.id} project={project} /> : null;
}
