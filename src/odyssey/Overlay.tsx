import { useEffect, useRef, useState, type ReactNode } from "react";
import { ABOUT, AUTHOR, CHAPTERS, CRAFT, PROJECTS, type Project } from "./content";
import { onProgress, travelTo, visibility } from "./progress";

/** Text that fades in and out with the journey. Hidden captions leave the tab order too. */
function Caption({
  range,
  className,
  children,
}: {
  range: [number, number];
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [from, to] = range;
  useEffect(
    () =>
      onProgress((p) => {
        const el = ref.current;
        if (!el) return;
        const v = visibility(p, from, to);
        el.style.opacity = String(v);
        el.style.visibility = v > 0 ? "visible" : "hidden";
        el.style.transform = `translateY(${(1 - v) * 14}px)`;
      }),
    [from, to],
  );
  return (
    <section
      ref={ref}
      style={{ opacity: from <= 0 ? 1 : 0, visibility: from <= 0 ? "visible" : "hidden" }}
      className={`absolute text-veil ${className}`}
    >
      {children}
    </section>
  );
}

/** Darkens the lower screen behind the text, and eases off where the Forge's names whirl. */
function Shade() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      onProgress((p) => {
        if (ref.current) ref.current.style.opacity = String(1 - 0.7 * visibility(p, 0.62, 0.88));
      }),
    [],
  );
  return (
    <div
      ref={ref}
      aria-hidden
      className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-scrim/75 to-transparent"
    />
  );
}

function ChapterNav() {
  const [active, setActive] = useState("prologue");
  useEffect(
    () =>
      onProgress((p) => {
        const now = CHAPTERS.filter((c) => p >= c.start - 0.001).at(-1);
        if (now) setActive(now.id);
      }),
    [],
  );
  return (
    <nav
      aria-label="Chapters"
      className="pointer-events-auto absolute inset-x-0 bottom-0 flex justify-center pb-3 md:inset-x-auto md:top-1/2 md:right-8 md:bottom-auto md:-translate-y-1/2 md:flex-col md:pb-0"
    >
      {CHAPTERS.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => travelTo(c.jump)}
          aria-current={active === c.id ? "step" : undefined}
          aria-label={c.title}
          className="group flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-3 text-veil text-foreground/75 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current]:text-primary md:justify-end"
        >
          <span className="hidden text-sm text-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 group-aria-[current]:opacity-100 md:block">
            {c.title}
          </span>
          <span className="w-6 text-center font-display text-xl">{c.numeral}</span>
        </button>
      ))}
    </nav>
  );
}

const LOWER_LEFT = "inset-x-6 bottom-20 max-w-md md:right-auto md:bottom-14 md:left-14";

export function Overlay({ onOpen }: { onOpen: (p: Project) => void }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-10">
      <Shade />

      <Caption
        range={[0, 0.085]}
        className="inset-x-6 bottom-24 md:right-auto md:bottom-14 md:left-14"
      >
        <h1 className="font-display text-[clamp(3.4rem,10vw,8.5rem)] leading-[0.88]">
          The Digital
          <br />
          Odyssey
        </h1>
        <p className="mt-6 text-lg">
          {AUTHOR.name}, {AUTHOR.role}
        </p>
        <p className="mt-1 text-muted-foreground">Scroll to begin the journey</p>
      </Caption>

      <Caption range={[0.12, 0.235]} className={LOWER_LEFT}>
        <h2 className="font-display text-5xl leading-none md:text-6xl">The Threshold</h2>
        <p className="mt-4 text-lg leading-relaxed">{ABOUT}</p>
      </Caption>

      {PROJECTS.map((project) => (
        <Caption key={project.id} range={project.range} className={LOWER_LEFT}>
          <h2 className="font-display text-4xl leading-none text-balance md:text-5xl">
            {project.title}
          </h2>
          <p className="mt-2 text-primary">{project.status}</p>
          <p className="mt-3 text-lg leading-snug">{project.summary}</p>
          <div className="pointer-events-auto mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              className="odyssey-button odyssey-button-solid"
              onClick={() => onOpen(project)}
            >
              See the project
            </button>
            {project.link && (
              <a
                className="odyssey-button"
                href={project.link.href}
                target="_blank"
                rel="noreferrer"
              >
                {project.link.label}
              </a>
            )}
          </div>
        </Caption>
      ))}

      <Caption range={[0.64, 0.84]} className={LOWER_LEFT}>
        <h2 className="font-display text-5xl leading-none md:text-6xl">The Forge</h2>
        <p className="mt-3 max-w-xs leading-relaxed">
          Everything I work with, in orbit. Hover or tap a name to hold it still.
        </p>
        <ul className="mt-4 flex gap-5" aria-hidden="true">
          {CRAFT.map((group) => (
            <li key={group.name} className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: group.color }} />
              {group.name}
            </li>
          ))}
        </ul>
        {/* The whirling names are drawn in 3D, so screen readers get them from here. */}
        <div className="sr-only">
          {CRAFT.map((group) => (
            <p key={group.name}>
              {group.name}: {group.items.join(", ")}
            </p>
          ))}
        </div>
      </Caption>

      <Caption range={[0.9, 1]} className={LOWER_LEFT}>
        <h2 className="font-display text-5xl leading-none md:text-6xl">The Signal</h2>
        <p className="mt-4 text-lg leading-relaxed">
          You reached the beacon. To see what I am building next, visit my GitHub.
        </p>
        <div className="pointer-events-auto mt-5 flex flex-wrap gap-3">
          <a
            className="odyssey-button odyssey-button-solid"
            href={AUTHOR.github}
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
          <button type="button" className="odyssey-button" onClick={() => travelTo(0)}>
            Travel back
          </button>
        </div>
      </Caption>

      <ChapterNav />
    </div>
  );
}
