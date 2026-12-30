import { useEffect, useRef, useState } from "react";
import { AUTHOR, GROUPS, mailAddress, mailLink, projectLink, PROJECTS, type Project } from "./content";
import { HoverFilm } from "./HoverFilm";

/** Everything somebody in a hurry has to know, on one calm editorial screen. */
export function Quick({
  open,
  onClose,
  onOpen,
  onWrite,
}: {
  open: boolean;
  onClose: () => void;
  onOpen: (p: Project) => void;
  onWrite: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);
  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    const root = document.documentElement;
    dialog?.showModal();
    root.style.overflow = "hidden";
    return () => {
      dialog?.close();
      root.style.overflow = "";
    };
  }, [open]);

  const go = (then: () => void) => () => {
    onClose();
    // The next window opens once this one has let go of the page.
    setTimeout(then, 30);
  };

  const copyEmail = () => {
    navigator.clipboard
      ?.writeText(mailAddress())
      .then(() => {
        setCopied(true);
        window.clearTimeout(copyTimer.current);
        copyTimer.current = window.setTimeout(() => setCopied(false), 2200);
      })
      .catch(() => {});
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="quick-name"
      className="quick"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {open && (
        <div className="quick-sheet">
          <header className="quick-top border-b border-border/50 pb-5">
            <div>
              <p className="font-mono text-[0.7rem] uppercase tracking-[0.22em] text-primary">
                Overview · {AUTHOR.role}
              </p>
              <h2 id="quick-name" className="mt-1">
                {AUTHOR.name}
              </h2>
              <p>{AUTHOR.line}</p>
            </div>
            <button type="button" className="odyssey-button whitespace-nowrap" onClick={onClose} autoFocus>
              Close
            </button>
          </header>
          <ul className="quick-work">
            {PROJECTS.map((project, i) => (
              <li
                key={project.id}
                className="flex flex-col"
                onPointerEnter={() => setHoverId(project.id)}
                onPointerLeave={() => setHoverId((cur) => (cur === project.id ? null : cur))}
              >
                <button type="button" data-cursor="view" onClick={go(() => onOpen(project))}>
                  <div className="overflow-hidden rounded-lg border border-border/50">
                    <HoverFilm project={project} active={open && hoverId === project.id} className="aspect-video w-full" />
                  </div>
                  <strong className="flex items-baseline justify-between gap-2">
                    <span>{project.title}</span>
                    <span className="font-mono text-[0.7rem] text-primary/80 tabular-nums">0{i + 1}</span>
                  </strong>
                  <span>{project.summary}</span>
                  <small>{project.status}</small>
                </button>
                <a className="link mt-1.5 self-start text-xs" href={projectLink(project.id)}>
                  Full case study
                </a>
              </li>
            ))}
          </ul>
          <footer className="quick-foot border-t border-border/50 pt-5">
            <dl>
              {GROUPS.map((group) => (
                <div key={group.name}>
                  <dt>{group.name}</dt>
                  <dd>{group.items.map((s) => s.name).join(" · ")}</dd>
                </div>
              ))}
            </dl>
            <div className="quick-links">
              <button type="button" className="odyssey-button odyssey-button-solid" onClick={go(onWrite)}>
                Write to me
              </button>
              <button type="button" className="odyssey-button whitespace-nowrap" onClick={copyEmail}>
                {copied ? "Email copied" : "Copy email"}
              </button>
              <a className="odyssey-button" href={mailLink()}>
                Email app
              </a>
              <a className="odyssey-button" href={AUTHOR.github} target="_blank" rel="noreferrer">
                GitHub
              </a>
            </div>
          </footer>
        </div>
      )}
    </dialog>
  );
}
