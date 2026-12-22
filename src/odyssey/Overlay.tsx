import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ABOUT,
  ABOUT_KEYS,
  AUTHOR,
  CHAPTERS,
  CRAFT,
  FORGE_LINES,
  INVITATION,
  PROJECTS,
  SIGNAL_LINES,
  type Project,
} from "./content";
import {
  FORGE_SPAN,
  SIGNAL,
  forgeAt,
  onProgress,
  signalAt,
  thresholdAt,
  travelTo,
  visibility,
} from "./progress";
import { MailButton } from "./MailButton";
import { Satellites } from "./Satellites";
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

/** Darkens the lower screen behind the text, and eases off where the picture should have it all. */
function Shade() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      onProgress((p) => {
        const forge = visibility(p, FORGE_SPAN.from, SIGNAL.from + 0.02);
        const burst = visibility(p, signalAt(0.6), signalAt(0.67), 0.004);
        const signal = visibility(p, SIGNAL.from, signalAt(0.87), 0.012);
        if (ref.current) ref.current.style.opacity = String(
          // Out of the way completely while the visitor passes through the light.
          (1 - 0.7 * forge - 0.25 * signal) *
            (1 - burst) * (1 - visibility(p, TYPED[1], 0.312, 0.012)),
        );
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
/** Narrow enough to stay in the column that layout.ts keeps free beside the names. */
const FORGE_TEXT = "inset-x-6 bottom-20 md:right-auto md:bottom-14 md:left-14 md:max-w-[21.5rem]";
const TITLE = "font-display text-[clamp(2.4rem,min(11vw,13svh),3.75rem)] leading-[1.05]";
const TYPED: [number, number] = [thresholdAt(0.13), thresholdAt(0.74)];
/** One line of the story, alone in the middle of the lower screen. */
const STORY = "type-soft text-[clamp(1.55rem,3.3vw,2.75rem)] text-balance";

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

      {/* Set wide across the foot of the doorway, so it belongs to the scene. */}
      <Caption
        range={TYPED}
        className="inset-x-6 bottom-[4.75rem] mx-auto max-w-[62rem] text-center md:inset-x-16 md:bottom-[clamp(1.5rem,5svh,3.5rem)]"
      >
        <h2 className="font-display text-[clamp(1.5rem,min(7vw,5svh),2.5rem)] leading-tight">
          The Threshold
        </h2>
        <Typewriter
          text={ABOUT}
          phrases={ABOUT_KEYS}
          range={TYPED}
          className="mt-[clamp(0.5rem,1.6svh,1.1rem)] font-rounded text-[clamp(1.15rem,min(2.35vw,3.7svh),2.2rem)] leading-[1.55] text-balance"
        />
      </Caption>

      {PROJECTS.map((project, i) => (
        <Caption
          key={project.id}
          range={project.range}
          className={`project-shade ${LOWER_LEFT}`}
        >
          <p className="mb-1 text-sm text-foreground/80">
            Project {i + 1} of {PROJECTS.length}, made by John Mark
          </p>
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

      {/* A line for every stage of the Forge, so nobody scrolls through it without company. */}
      {FORGE_LINES.map(({ range, text }) => (
        <Caption
          key={text}
          range={range}
          fade={0.009}
          className="inset-x-6 bottom-[17%] text-center md:bottom-[13%]"
        >
          <p className={`story-shade ${STORY}`}>{text}</p>
        </Caption>
      ))}
      <Caption
        range={[forgeAt(0.03), forgeAt(0.66)]}
        fade={0.008}
        className="inset-x-0 bottom-16 flex justify-center md:bottom-5"
      >
        <button
          type="button"
          onClick={() => travelTo(forgeAt(0.86))}
          className="pointer-events-auto min-h-11 cursor-pointer px-4 font-rounded text-sm text-foreground/70 underline decoration-foreground/30 underline-offset-4 transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
        >
          Skip to my skills
        </button>
      </Caption>

      <Caption range={[forgeAt(0.76), SIGNAL.from + 0.002]} fade={0.014} className={FORGE_TEXT}>
        <h2 className={TITLE}>The Forge</h2>
        <p className="mt-3 leading-relaxed text-pretty">
          Everything I work with, circling the world it made. Hover or tap a name to hold it still.
        </p>
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1" aria-hidden="true">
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
              {group.name}: {group.items.map((item) => item.name).join(", ")}
            </p>
          ))}
        </div>
      </Caption>

      {SIGNAL_LINES.map(({ range, lines }) => (
        <Caption
          key={lines[0]}
          range={range}
          fade={0.006}
          className="inset-x-6 bottom-[16%] text-center md:bottom-[13%]"
        >
          <div className="story-shade">
            {lines.map((line, i) => (
              <p key={line} className={`${STORY} ${i ? "mt-2" : ""}`}>
                {line}
              </p>
            ))}
          </div>
        </Caption>
      ))}

      <Caption range={[signalAt(0.845), 1]} fade={0.012} className="inset-0">
        <Satellites />
        <div className="absolute inset-x-6 bottom-16 mx-auto max-w-[46rem] text-center md:bottom-[clamp(1rem,4.5svh,3.5rem)]">
          <h2 className="font-rounded text-[clamp(1.7rem,min(4.4vw,6.4svh),3.4rem)] leading-[1.14] text-balance">
            {INVITATION.title}
          </h2>
          <p className="mx-auto mt-[clamp(0.6rem,1.8svh,1.25rem)] max-w-[38rem] leading-relaxed text-pretty md:text-lg md:leading-relaxed">
            {INVITATION.body}
          </p>
          <MailButton />
          <p className="mt-[clamp(0.6rem,2svh,1.5rem)] text-muted-foreground">
            {INVITATION.goodbye}
          </p>
        </div>
      </Caption>

      <ChapterNav />
    </div>
  );
}
