import { useEffect, useRef } from "react";
import { AUTHOR, GROUPS, mailLink, PROJECTS, type Project } from "./content";

/** Everything somebody in a hurry has to know, on one still screen. */
export function Quick({ open, onClose, onOpen, onWrite }: { open: boolean; onClose: () => void; onOpen: (p: Project) => void; onWrite: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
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
          <header className="quick-top">
            <div>
              <h2 id="quick-name">{AUTHOR.name}</h2>
              <p>{AUTHOR.line}</p>
            </div>
            <button type="button" className="odyssey-button" onClick={onClose} autoFocus>
              Close
            </button>
          </header>
          <ul className="quick-work">
            {PROJECTS.map((project) => (
              <li key={project.id}>
                <button type="button" onClick={go(() => onOpen(project))}>
                  <img src={project.image} alt="" loading="lazy" />
                  <strong>{project.title}</strong>
                  <span>{project.summary}</span>
                  <small>{project.status}</small>
                </button>
              </li>
            ))}
          </ul>
          <footer className="quick-foot">
            <dl>
              {GROUPS.map((group) => (
                <div key={group.name}>
                  <dt>{group.name}</dt>
                  <dd>{group.items.map((s) => s.name).join(", ")}</dd>
                </div>
              ))}
            </dl>
            <div className="quick-links">
              <button type="button" className="odyssey-button odyssey-button-solid" onClick={go(onWrite)}>
                Write to me
              </button>
              <a className="odyssey-button" href={mailLink()}>
                Email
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
