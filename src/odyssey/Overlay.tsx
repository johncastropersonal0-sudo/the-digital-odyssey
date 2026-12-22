import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ABOUT,
  ABOUT_KEYS,
  AUTHOR,
  CHAPTERS,
  CRAFT,
  FORGE_LINE,
  PROJECTS,
  type Project,
} from "./content";
import { FORGE_SPAN, forgeAt, onProgress, travelTo, visibility } from "./progress";
import { Typewriter } from "./Typewriter";

/** Text that fades in and out with the journey. Hidden captions leave the tab order too. */
function Caption({
  range,
  fade,
  className,
  children,
}: {
  range: [number, number];
  /** How much of the journey the text takes to fade in or out. */
  fade?: number;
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
        const v = visibility(p, from, to, fade);
        el.style.opacity = String(v);
        el.style.visibility = v > 0 ? "visible" : "hidden";
        el.style.transform = `translateY(${(1 - v) * 14}px)`;
      }),
    [fade, from, to],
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
        const forge = visibility(p, FORGE_SPAN.from, 0.88);
        if (ref.current) ref.current.style.opacity = String(1 - 0.7 * forge);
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
          <span className="hidden font-rounded text-sm text-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 group-aria-[current]:opacity-100 md:block">
            {c.title}
          </span>
          <span className="w-6 text-center font-rounded text-lg">{c.numeral}</span>
        </button>
      ))}
    </nav>
  );
}

const LOWER_LEFT = "inset-x-6 bottom-20 max-w-md md:right-auto md:bottom-14 md:left-14";
const TITLE = "font-display text-[clamp(2.4rem,min(11vw,13svh),3.75rem)] leading-[1.05]";
const THRESHOLD: [number, number] = [0.12, 0.235];

/** A tiny aside above a button, on hover or keyboard focus. */
function Aside({ id, children }: { id: string; children: ReactNode }) {
  return (
    <span
      id={id}
      role="tooltip"
      className="pointer-events-none absolute top-full left-1/2 mt-2 hidden -translate-x-1/2 rounded-full bg-scrim/80 px-3 py-1 font-play text-sm whitespace-nowrap text-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 md:block"
    >
      {children}
    </span>
  );
}

export function Overlay({ onOpen }: { onOpen: (p: Project) => void }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-10">
      <Shade />

      <Caption
        range={[0, 0.085]}
        className="inset-x-6 bottom-24 md:right-auto md:bottom-14 md:left-14"
      >
        <h1 className="font-display text-[clamp(3rem,10vw,8.5rem)] leading-[0.98]">
          The Digital
          <br />
          Odyssey
        </h1>
        <p className="mt-6 font-rounded text-lg leading-relaxed">
          {AUTHOR.name}, {AUTHOR.role}
        </p>
        <p className="mt-1 font-note text-lg text-muted-foreground">Scroll to begin the journey</p>
      </Caption>

      <Caption range={THRESHOLD} className={LOWER_LEFT}>
        <h2 className={TITLE}>The Threshold</h2>
        <Typewriter
          text={ABOUT}
          phrases={ABOUT_KEYS}
          range={THRESHOLD}
          className="mt-4 font-rounded text-lg leading-[1.75]"
        />
      </Caption>

      {PROJECTS.map((project) => (
        <Caption key={project.id} range={project.range} className={LOWER_LEFT}>
          <h2 className="font-rounded text-3xl leading-tight text-balance md:text-4xl">
            {project.title}
          </h2>
          <p className="mt-2 text-primary">{project.status}</p>
          <p className="mt-3 leading-relaxed md:text-lg md:leading-relaxed">{project.summary}</p>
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
                className="group relative odyssey-button"
                href={project.link.href}
                target="_blank"
                rel="noreferrer"
                aria-describedby={`${project.id}-aside`}
              >
                {project.link.label}
                <Aside id={`${project.id}-aside`}>opens in a new tab</Aside>
              </a>
            )}
          </div>
        </Caption>
      ))}

      {/* Alone in the dark. It leaves before the section title arrives. */}
      <Caption
        range={[forgeAt(0.1), forgeAt(0.27)]}
        fade={0.012}
        className="inset-x-6 bottom-[24%] text-center"
      >
        <p className="type-soft text-[clamp(1.6rem,3.4vw,2.75rem)] text-balance">{FORGE_LINE}</p>
      </Caption>

      <Caption range={[forgeAt(0.765), 0.87]} className={LOWER_LEFT}>
        <h2 className={TITLE}>The Forge</h2>
        <p className="mt-3 max-w-sm leading-relaxed text-pretty">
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
        <h2 className={TITLE}>The Signal</h2>
        <p className="mt-4 leading-relaxed text-pretty md:text-lg md:leading-relaxed">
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
