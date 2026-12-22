import { useEffect, useRef } from "react";
import type { Project } from "./content";

/** The parts of a project's page that the page without 3D shows as well. */
export function ProjectStory({ project }: { project: Project }) {
  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Status</dt>
        <dd>{project.status}</dd>
        <dt className="text-muted-foreground">My role</dt>
        <dd>{project.role}</dd>
        <dt className="text-muted-foreground">Made with</dt>
        <dd>{project.tags.join(", ")}</dd>
      </dl>
      <div>
        <h4 className="text-lg text-primary">What I built</h4>
        {project.built.map((text) => (
          <p key={text} className="mt-2 leading-relaxed">
            {text}
          </p>
        ))}
      </div>
      <div>
        <h4 className="text-lg text-primary">The hardest problem</h4>
        <p className="mt-2 leading-relaxed">{project.problem}</p>
      </div>
      <div>
        <h4 className="text-lg text-primary">How it was solved</h4>
        <p className="mt-2 leading-relaxed">{project.solution}</p>
      </div>
    </>
  );
}

export function ProjectDialog({
  project,
  onClose,
}: {
  project: Project | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!project) return;
    const dialog = ref.current;
    const root = document.documentElement;
    dialog?.showModal();
    root.style.overflow = "hidden";
    return () => {
      dialog?.close();
      root.style.overflow = "";
    };
  }, [project]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="project-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto max-h-[92svh] w-[min(62rem,94vw)] overflow-y-auto overscroll-contain rounded-lg border bg-card p-0 text-card-foreground backdrop:bg-scrim/80"
    >
      {project && (
        <div>
          <video
            key={project.video}
            src={project.video}
            poster={project.image}
            aria-label={project.imageAlt}
            className="aspect-video max-h-[58svh] w-full bg-black object-contain"
            autoPlay
            muted
            loop
            playsInline
            controls
          />
          <div className="flex flex-col gap-6 p-6 md:p-10">
            <div>
              <h3 id="project-title" className="font-display text-4xl leading-tight text-balance">
                {project.title}
              </h3>
              <p className="mt-1 text-muted-foreground">{project.kind}</p>
              <p className="mt-3 max-w-prose text-lg leading-relaxed">{project.summary}</p>
            </div>
            <ProjectStory project={project} />
            <div className="flex flex-wrap gap-3 pt-1">
              {project.link && (
                <a
                  href={project.link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="odyssey-button odyssey-button-solid"
                >
                  {project.link.label}
                </a>
              )}
              <button type="button" onClick={onClose} className="odyssey-button">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
