import { useEffect, useRef, useState } from "react";
import { AUTHOR, CHAPTERS, projectLink, PROJECTS, type Project } from "./content";
import { HoverFilm } from "./HoverFilm";
import { travelTo } from "./progress";
import { stopTour } from "./tour";

/**
 * Full-screen exhibition index overlay. Hovering or focusing any project washes the entire
 * viewport in its artwork, with one-click teleport into the 3D Archive or direct jump to its
 * standalone case study.
 */
export function ArchiveIndex({
  open,
  onClose,
  onOpenProject,
}: {
  open: boolean;
  onClose: () => void;
  onOpenProject?: (project: Project) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [activeId, setActiveId] = useState<string>(PROJECTS[0]?.id ?? "soft-cd");
  const active = PROJECTS.find((p) => p.id === activeId) ?? PROJECTS[0];

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const idx = PROJECTS.findIndex((p) => p.id === activeId);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = PROJECTS[(idx + 1) % PROJECTS.length];
        if (next) setActiveId(next.id);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prev = PROJECTS[(idx - 1 + PROJECTS.length) % PROJECTS.length];
        if (prev) setActiveId(prev.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, activeId]);

  const jumpToProject = (project: Project) => {
    onClose();
    stopTour();
    travelTo(project.wall[0] + 0.004);
  };

  return (
    <dialog
      ref={ref}
      aria-label="Archive index"
      className="archive-index"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Full-bleed crossfading artwork stage behind the exhibition list. */}
      <div aria-hidden className="archive-index-bg">
        {PROJECTS.map((project) => (
          <img
            key={project.id}
            src={project.image}
            alt=""
            referrerPolicy="no-referrer"
            className={project.id === activeId ? "is-active" : undefined}
          />
        ))}
        <div className="archive-index-veil" />
      </div>

      <div className="archive-index-inner">
        <header className="flex items-center justify-between gap-4 border-b border-border/50 pb-5">
          <div className="flex items-baseline gap-4">
            <span className="font-display text-2xl">{AUTHOR.name}</span>
            <span className="hidden font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground sm:inline">
              Archive Index · 0{PROJECTS.length} Works
            </span>
          </div>
          <button type="button" className="odyssey-button text-sm whitespace-nowrap" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="archive-index-body">
          <ul className="archive-index-list">
            {PROJECTS.map((project, i) => {
              const selected = project.id === activeId;
              return (
                <li
                  key={project.id}
                  className={selected ? "is-active" : undefined}
                  onPointerEnter={() => setActiveId(project.id)}
                  onFocus={() => setActiveId(project.id)}
                >
                  <button
                    type="button"
                    data-cursor="view"
                    className="archive-index-row"
                    onClick={() => jumpToProject(project)}
                  >
                    <span className="font-mono text-xs text-primary tabular-nums">0{i + 1}</span>
                    <span className="archive-index-title">{project.title}</span>
                    <span className="hidden text-sm text-muted-foreground md:inline">{project.kind}</span>
                  </button>
                  <div className="archive-index-actions">
                    <button type="button" className="link text-sm whitespace-nowrap" onClick={() => jumpToProject(project)}>
                      Enter in 3D
                    </button>
                    {onOpenProject && (
                      <button
                        type="button"
                        className="link text-sm whitespace-nowrap"
                        onClick={() => {
                          onClose();
                          onOpenProject(project);
                        }}
                      >
                        Quick preview
                      </button>
                    )}
                    <a className="link text-sm whitespace-nowrap" href={projectLink(project.id)}>
                      Full case study
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>

          {active && (
            <aside className="archive-index-detail hidden lg:flex">
              <div className="overflow-hidden rounded-md border border-border/60">
                <HoverFilm key={active.id} project={active} active={open} className="aspect-video w-full" />
              </div>
              <p className="mt-4 text-sm text-primary">{active.status}</p>
              <p className="mt-1 text-base leading-relaxed text-foreground/90">{active.summary}</p>
              <p className="mt-3 font-mono text-xs text-muted-foreground">{active.tags.join(" · ")}</p>
            </aside>
          )}
        </div>

        <footer className="border-t border-border/50 pt-5">
          <p className="mb-3 font-mono text-[0.7rem] uppercase tracking-[0.2em] text-muted-foreground">
            Jump to chapter
          </p>
          <nav aria-label="Chapters" className="flex flex-wrap gap-x-6 gap-y-2">
            {CHAPTERS.map((chapter) => (
              <button
                key={chapter.id}
                type="button"
                className="group flex items-baseline gap-2 text-left text-sm transition-colors hover:text-primary"
                onClick={() => {
                  onClose();
                  stopTour();
                  travelTo(chapter.jump);
                }}
              >
                <span className="font-mono text-xs text-primary/80">{chapter.numeral}</span>
                <span>{chapter.title}</span>
              </button>
            ))}
          </nav>
        </footer>
      </div>
    </dialog>
  );
}
