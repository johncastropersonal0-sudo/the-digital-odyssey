import { useEffect, useRef, useState, type CSSProperties } from "react";
import { asset } from "./asset";
import { AUTHOR, PROJECTS, projectLink, type Project } from "./content";
import { Cursor } from "./Cursor";
import { MailButton } from "./MailButton";
import { ProjectFilm } from "./ProjectDialog";

const HEAD = "font-display text-[clamp(1.7rem,3.4vw,2.6rem)] leading-tight";

/** Razor-thin reading progress line along the top edge plus a quiet bottom-right depth counter. */
function CaseStudyRail() {
  const fill = useRef<HTMLDivElement>(null);
  const pct = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => {
      const el = fill.current;
      const counter = pct.current;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.max(0, Math.min(1, window.scrollY / max)) : 0;
      if (el) el.style.transform = `scaleX(${ratio.toFixed(4)})`;
      if (counter) {
        counter.textContent = `${String(Math.round(ratio * 100)).padStart(2, "0")}%`;
        counter.style.opacity = window.scrollY > 120 ? "0.72" : "0";
      }
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return (
    <>
      <div aria-hidden className="journey-rail">
        <div ref={fill} className="journey-rail-fill" />
      </div>
      <div ref={pct} aria-hidden className="depth-readout" style={{ opacity: 0 }}>
        00%
      </div>
    </>
  );
}

/** Quiet clipboard share button in the case-study nav. */
function CopyLinkButton() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className="link text-sm whitespace-nowrap"
      onClick={() => {
        navigator.clipboard
          ?.writeText(window.location.href)
          .then(() => {
            setCopied(true);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setCopied(false), 2000);
          })
          .catch(() => {});
      }}
    >
      {copied ? "Link copied" : "Copy link"}
    </button>
  );
}

/** Full-frame screening lightbox for a project's moment stills. */
function MomentLightbox({
  moments,
  index,
  onIndex,
  onClose,
}: {
  moments: Project["moments"];
  index: number | null;
  onIndex: (next: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const current = index !== null ? moments[index] : undefined;
  const isOpen = index !== null;
  const indexRef = useRef(index);
  indexRef.current = index;

  useEffect(() => {
    const dialog = ref.current;
    if (!isOpen || !dialog) return;
    const root = document.documentElement;
    dialog.showModal();
    root.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      const i = indexRef.current;
      if (i === null) return;
      if (e.key === "ArrowRight") onIndex((i + 1) % moments.length);
      else if (e.key === "ArrowLeft") onIndex((i - 1 + moments.length) % moments.length);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      dialog.close();
      root.style.overflow = "";
    };
  }, [isOpen, moments.length, onIndex]);

  return (
    <dialog
      ref={ref}
      aria-label={current ? current.text : "Project moment"}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="project-dialog m-auto w-[min(74rem,94vw)] overflow-hidden rounded-lg border bg-scrim/95 p-0 text-foreground backdrop:bg-scrim/80 backdrop:backdrop-blur-md"
    >
      {current && index !== null && (
        <div className="flex flex-col">
          <img
            src={current.image}
            alt={current.alt}
            referrerPolicy="no-referrer"
            className="aspect-video w-full bg-black object-cover"
          />
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 md:px-7">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-xs text-primary tabular-nums">
                {index + 1} / {moments.length}
              </span>
              <p className="text-base">{current.text}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="odyssey-button text-sm whitespace-nowrap"
                onClick={() => onIndex((index - 1 + moments.length) % moments.length)}
              >
                Previous
              </button>
              <button
                type="button"
                className="odyssey-button text-sm whitespace-nowrap"
                onClick={() => onIndex((index + 1) % moments.length)}
              >
                Next
              </button>
              <button
                type="button"
                className="odyssey-button text-sm whitespace-nowrap"
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}

/** The first version and today's in one frame, with a line between them that can be moved. */
export function BeforeAfter({ project }: { project: Project }) {
  const [share, setShare] = useState(50);
  if (!project.early) return null;
  return (
    <figure>
      <div className="compare" data-cursor="drag" style={{ "--share": `${share}%` } as CSSProperties}>
        <img src={project.image} alt={`Today: ${project.imageAlt}`} loading="lazy" referrerPolicy="no-referrer" />
        <img
          src={project.early.image}
          alt={project.early.alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="compare-old"
        />
        <span aria-hidden className="compare-line" />
        <input
          type="range"
          min={0}
          max={100}
          value={share}
          onChange={(e) => setShare(Number(e.target.value))}
          aria-label="Move the line between the first version and today"
        />
      </div>
      <figcaption className="mt-3 flex justify-between text-muted-foreground">
        <span>First version</span>
        <span>Today</span>
      </figcaption>
    </figure>
  );
}

/** What changed, in figures that the project itself can show. */
export function Proof({ project }: { project: Project }) {
  return (
    <dl className="flex flex-wrap gap-x-16 gap-y-8">
      {project.proof.map(({ from, to, what }) => (
        <div key={what} className="flex flex-col-reverse justify-end">
          <dt className="mt-1 text-muted-foreground">{what}</dt>
          <dd className="font-display text-[clamp(1.7rem,3.6vw,2.9rem)] leading-[1.15] tabular-nums">
            <span className="text-muted-foreground">{from}</span>
            <span aria-hidden className="mx-3 text-primary">
              →
            </span>
            <span className="sr-only"> became </span>
            <span className="whitespace-nowrap">{to}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** One project on a page of its own, with an address that can be sent to somebody. No 3D, so it opens at once. */
export function ProjectPage({ project }: { project: Project }) {
  const currentIndex = PROJECTS.indexOf(project);
  const next = PROJECTS[(currentIndex + 1) % PROJECTS.length] ?? project;
  const prev = PROJECTS[(currentIndex - 1 + PROJECTS.length) % PROJECTS.length] ?? project;
  const [viewing, setViewing] = useState<number | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = mainRef.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sections = Array.from(root.querySelectorAll<HTMLElement>(".case-reveal"));
    if (!("IntersectionObserver" in window)) {
      sections.forEach((s) => s.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [project.id]);

  return (
    <main ref={mainRef} className="mx-auto max-w-5xl px-5 pb-20 pt-5 md:px-8">
      <CaseStudyRail />
      <Cursor />

      <nav aria-label="Site" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <a className="font-display text-2xl leading-[2.75rem] whitespace-nowrap hover:text-primary" href={asset("/")}>
          {AUTHOR.name}
        </a>
        <div className="flex items-center gap-4">
          <CopyLinkButton />
          <a className="link text-sm whitespace-nowrap" href={asset(`/#${project.id}`)}>
            See it in the 3D world
          </a>
        </div>
      </nav>

      <header className="mt-10 md:mt-16">
        <p className="flex flex-wrap items-center gap-2 text-sm text-primary">
          <span>{project.kind}</span>
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            0{currentIndex + 1} / 0{PROJECTS.length}
          </span>
        </p>
        <h1 className="mt-2 font-display text-[clamp(2.7rem,8.4vw,6rem)] leading-[1] text-balance">
          {project.title}
        </h1>
        <p className="mt-6 max-w-[44rem] text-[clamp(1.15rem,2vw,1.45rem)] leading-relaxed text-pretty">
          {project.summary}
        </p>
        {project.link && (
          <a
            className="odyssey-button odyssey-button-solid mt-7 whitespace-nowrap"
            href={project.link.href}
            target="_blank"
            rel="noreferrer"
          >
            {project.link.label}
          </a>
        )}
      </header>

      <div className="mt-10 overflow-hidden rounded-lg border border-border/60">
        <ProjectFilm project={project} whole />
      </div>

      <dl className="mt-8 grid gap-6 border-b border-border/60 pb-10 sm:grid-cols-3">
        {[
          ["My part", project.role],
          ["Made with", project.tags.join(" · ")],
          ["Status", project.status],
        ].map(([name, text]) => (
          <div key={name}>
            <dt className="text-sm text-muted-foreground">{name}</dt>
            <dd className="mt-1.5 leading-relaxed">{text}</dd>
          </div>
        ))}
      </dl>

      <div className="case-reveal mt-20 grid gap-12 md:grid-cols-2 md:gap-16">
        <section>
          <h2 className={HEAD}>The problem</h2>
          <p className="mt-4 text-lg leading-relaxed text-pretty">{project.problem}</p>
        </section>
        <section>
          <h2 className={HEAD}>What changed</h2>
          <p className="mt-4 text-lg leading-relaxed text-pretty">{project.solution}</p>
        </section>
      </div>

      <section className="case-reveal mt-16">
        <h2 className={HEAD}>Before and after</h2>
        <div className="mt-6 grid gap-12">
          <Proof project={project} />
          <BeforeAfter project={project} />
        </div>
      </section>

      <section className="case-reveal mt-20">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className={HEAD}>Moments</h2>
          <span className="text-sm text-muted-foreground">Select any frame to expand</span>
        </div>
        <ul className="mt-6 grid gap-6 sm:grid-cols-3">
          {project.moments.map((moment, i) => (
            <li key={moment.image}>
              <button
                type="button"
                data-cursor="view"
                onClick={() => setViewing(i)}
                className="group block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-4"
              >
                <div className="overflow-hidden rounded-lg">
                  <img
                    src={moment.image}
                    alt={moment.alt}
                    loading="lazy"
                    width={1280}
                    height={720}
                    referrerPolicy="no-referrer"
                    className="aspect-video w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <p className="mt-3 flex items-baseline justify-between gap-2 text-muted-foreground transition-colors group-hover:text-foreground">
                  <span>{moment.text}</span>
                  <span className="font-mono text-xs tabular-nums opacity-70">0{i + 1}</span>
                </p>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {project.directed.length > 0 && (
        <section className="case-reveal mt-20">
          <h2 className={HEAD}>What I told the AI</h2>
          <ul className="said mt-8">
            {project.directed.map(({ said, did }) => (
              <li key={said}>
                <q>{said}</q>
                <p>{did}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="case-reveal mt-20 max-w-[44rem]">
        <h2 className={HEAD}>What it is</h2>
        {project.built.map((text) => (
          <p key={text} className="mt-4 text-lg leading-relaxed text-pretty">
            {text}
          </p>
        ))}
      </section>

      <section className="case-reveal mt-24 text-center">
        <h2 className="text-primary">What it taught me</h2>
        <p className="mx-auto mt-3 max-w-[20ch] font-display text-[clamp(2rem,5.4vw,3.8rem)] leading-[1.12] text-balance">
          {project.lesson}
        </p>
      </section>

      <section className="case-reveal mt-24 border-t border-border/60 pt-14">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <p className="text-sm text-muted-foreground">Continue the archive</p>
          <a className="link text-sm whitespace-nowrap" href={projectLink(prev.id)}>
            Previous: {prev.title}
          </a>
        </div>
        <a
          href={projectLink(next.id)}
          data-cursor="view"
          className="group grid items-center gap-6 overflow-hidden rounded-lg border border-border/70 bg-card/40 p-4 transition-colors duration-300 hover:border-primary/60 md:grid-cols-[1.1fr_1fr] md:gap-10 md:p-6"
        >
          <div className="overflow-hidden rounded-md">
            <img
              src={next.image}
              alt={next.imageAlt}
              loading="lazy"
              width={1280}
              height={720}
              referrerPolicy="no-referrer"
              className="aspect-video w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
          </div>
          <div className="flex flex-col items-start gap-2 md:pr-4">
            <p className="text-sm text-primary">{next.kind}</p>
            <h2 className="font-display text-[clamp(1.8rem,4vw,3rem)] leading-[1.08] text-balance">
              {next.title}
            </h2>
            <p className="mt-1 max-w-[36ch] leading-relaxed text-muted-foreground">{next.summary}</p>
            <span className="mt-3 text-sm text-foreground underline underline-offset-4 transition-colors group-hover:text-primary">
              Read case study
            </span>
          </div>
        </a>
      </section>

      <footer className="mt-20 flex flex-col items-center gap-4 border-t border-border/60 pt-14 text-center">
        <p className="text-xl">Do you have a world in mind?</p>
        <MailButton />
        <div className="mt-2 flex flex-wrap items-center justify-center gap-6">
          <a className="link text-sm" href={asset("/")}>
            Return to the 3D journey
          </a>
          <button
            type="button"
            className="link text-sm"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            Back to top
          </button>
        </div>
      </footer>

      <MomentLightbox
        moments={project.moments}
        index={viewing}
        onIndex={setViewing}
        onClose={() => setViewing(null)}
      />
    </main>
  );
}
