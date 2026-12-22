import { useEffect, useRef } from "react";
import type { Project } from "./content";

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
      className="m-auto max-h-[92svh] w-[min(60rem,94vw)] overflow-y-auto overscroll-contain border bg-card p-0 text-card-foreground backdrop:bg-scrim/80"
    >
      {project && (
        <div>
          <video
            key={project.video}
            src={project.video}
            poster={project.image}
            aria-label={project.imageAlt}
            className="aspect-video max-h-[55svh] w-full bg-black object-contain"
            autoPlay
            muted
            loop
            playsInline
            controls
          />
          <div className="flex flex-col gap-5 p-6 md:p-9">
            <div>
              <h2 id="project-title" className="font-rounded text-3xl leading-tight text-balance">
                {project.title}
              </h2>
              <p className="mt-3 text-muted-foreground">{project.kind}</p>
              <p className="text-primary">{project.status}</p>
            </div>
            {project.detail.map((text) => (
              <p key={text} className="leading-relaxed">
                {text}
              </p>
            ))}
            <p className="text-sm text-muted-foreground">Built with {project.tags.join(", ")}</p>
            <div className="mt-auto flex flex-wrap gap-3 pt-2">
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
