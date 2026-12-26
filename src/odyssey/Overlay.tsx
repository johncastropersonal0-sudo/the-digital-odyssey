import { fetchPast } from "./Past";
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { choose, chosen, onChosen } from "./chosen";
import {
  ABOUT,
  ABOUT_KEYS,
  AUTHOR,
  CHAPTERS,
  CONTACT,
  ERAS,
  INVITATION,
  PROJECTS,
  SKILLS,
  STORY,
  WORK,
  type Project,
} from "./content";
import { TOLD } from "./hand/doubts";
import { MailButton } from "./MailButton";
import {
  archiveAt,
  crossingAt,
  forgeAt,
  onProgress,
  PAGE,
  prologueAt,
  signalAt,
  starSpot,
  thresholdAt,
  travelTo,
  visibility,
} from "./progress";
import { Reveal } from "./Reveal";
import { Satellites } from "./Satellites";
import { setSound } from "./sound";
import { Visitor } from "./Visitor";
import { onTour, startTour, STOPS, stopTour } from "./tour";

/** Where the question before the work flashes past. */
const ASK: [number, number] = [archiveAt(0.006), archiveAt(0.052)];

/** Lights its text up in one flash each time the journey reaches it, from either side. */
function Flash({ range: [from, to], children }: { range: [number, number]; children: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => onProgress((p) => setOn(p > from && p < to)), [from, to]);
  return <div className={on ? "flash is-on" : "flash"}>{children}</div>;
}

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
      }),
    [fade, from, to],
  );
  return (
    <section
      ref={ref}
      style={{ opacity: from <= 0 ? 1 : 0, visibility: from <= 0 ? "visible" : "hidden" }}
      className={`absolute ${className}`}
    >
      {children}
    </section>
  );
}

/** The chapters, each under its own name and in plain words. */
function ChapterNav() {
  const [active, setActive] = useState("prologue");
  // The current name introduces itself, then steps back so it never sits on the scene.
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    setFresh(true);
    const later = setTimeout(() => setFresh(false), 4200);
    return () => clearTimeout(later);
  }, [active]);
  // Never over the sphere of skills or the pictures of The Crossing: there the names only open for a pointer or the keyboard.
  const [quiet, setQuiet] = useState(false);
  // On the page of doubts it steps aside, so that it covers no word, and comes back for a pointer or the keyboard.
  const [away, setAway] = useState(false);
  useEffect(
    () =>
      onProgress((p) => {
        setQuiet(p > forgeAt(0.72) && p < crossingAt(0.88));
        setAway(p > PAGE.from + (PAGE.to - PAGE.from) * 0.05 && p < PAGE.to - (PAGE.to - PAGE.from) * 0.03);
        const now = CHAPTERS.filter((c) => p >= c.start - 0.001).at(-1);
        if (now) setActive(now.id);
      }),
    [],
  );
  return (
    <nav aria-label="Chapters" className={`chapters pointer-events-auto ${fresh && !quiet ? "is-fresh" : ""} ${away ? "is-away" : ""}`}>
      {CHAPTERS.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => {
            stopTour();
            travelTo(c.jump);
          }}
          aria-current={active === c.id ? "step" : undefined}
          aria-label={`${c.title}: ${c.plain}`}
        >
          <span className="chapter-names">
            <span>{c.title}</span>
            <small>{c.plain}</small>
          </span>
          <span className="chapter-numeral">{c.numeral}</span>
        </button>
      ))}
    </nav>
  );
}

function SoundButton() {
  const [on, setOn] = useState(false);
  useEffect(() => () => setSound(false), []);
  return (
    <button
      type="button"
      className="corner-link"
      aria-pressed={on}
      onClick={() => {
        setSound(!on);
        setOn(!on);
      }}
    >
      {on ? "Sound on" : "Sound off"}
    </button>
  );
}

/** Where the visitor used a skill, once they pick it from the orbit or the list. */
function SkillCard() {
  const [name, setName] = useState("");
  useEffect(() => onChosen(setName), []);
  const skill = SKILLS.find((s) => s.name === name);
  if (!skill) return null;
  return (
    <div className="panel pointer-events-auto mt-4 p-4" role="status">
      <p className="text-lg" style={{ color: skill.color }}>
        {skill.name}
      </p>
      <p className="mt-1 leading-relaxed">{skill.used}</p>
      <button type="button" className="link mt-2" onClick={() => choose("")}>
        Close
      </button>
    </div>
  );
}

function ProjectButtons({
  project,
  onOpen,
  slim,
}: {
  project: Project;
  onOpen: (p: Project) => void;
  slim?: boolean;
}) {
  return (
    <div className={`pointer-events-auto flex flex-wrap gap-3 ${slim ? "justify-center" : "mt-4"}`}>
      <button
        type="button"
        className="odyssey-button odyssey-button-solid"
        onClick={() => onOpen(project)}
      >
        See the project
      </button>
      {project.link && (
        <a className="odyssey-button" href={project.link.href} target="_blank" rel="noreferrer">
          {project.link.label}
        </a>
      )}
    </div>
  );
}

/** Beside the star that a visitor's own doubt became. Nobody else ever sees it. */
function StarWords() {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(
    () =>
      onProgress(() => {
        const el = ref.current;
        if (!el) return;
        el.style.opacity = starSpot.lit.toFixed(2);
        if (starSpot.lit > 0) el.style.transform = `translate(${starSpot.x.toFixed(1)}px, ${starSpot.y.toFixed(1)}px)`;
      }),
    [],
  );
  return (
    <p ref={ref} className="star-words">
      this one is your doubt.
    </p>
  );
}

/** Says where the one-minute tour is, and hands the journey back at the first sign of the visitor. */
function TourBar() {
  const [at, setAt] = useState(-1);
  useEffect(() => onTour(setAt), []);
  const on = at >= 0;
  useEffect(() => {
    if (!on) return;
    const events = ["wheel", "touchmove", "keydown"] as const;
    events.forEach((name) => window.addEventListener(name, stopTour, { passive: true }));
    return () => events.forEach((name) => window.removeEventListener(name, stopTour));
  }, [on]);
  const stop = STOPS[at];
  if (!stop) return null;
  return (
    <div className="tour panel pointer-events-auto">
      <p role="status">
        <span className="text-primary">
          {at + 1} of {STOPS.length}
        </span>{" "}
        {stop.name}
      </p>
      <button type="button" className="link" onClick={stopTour}>
        End tour
      </button>
      <span
        key={at}
        aria-hidden
        className="tour-time"
        style={{ "--seconds": `${stop.seconds + 0.8}s` } as CSSProperties}
      />
    </div>
  );
}

const CORNER = "inset-x-4 bottom-[4.6rem] md:inset-x-auto md:bottom-10 md:left-14";
const LINE = "font-display text-[clamp(1.6rem,3.5vw,3rem)] leading-[1.28] text-balance";
const TITLE = "font-display text-[clamp(2.1rem,min(8vw,9svh),3.6rem)] leading-[1.06]";

export function Overlay({
  onOpen,
  onSimple,
  onWrite,
  onPast,
  onQuick,
}: {
  onOpen: (p: Project) => void;
  onSimple: () => void;
  onWrite: () => void;
  onPast: () => void;
  onQuick: () => void;
}) {
  return (
    <div className="over-world pointer-events-none fixed inset-0 z-10">
      <Caption
        range={[0, prologueAt(0.62)]}
        fade={0.016}
        className="inset-x-4 bottom-[5.2rem] flex flex-col items-center text-center md:bottom-[7svh]"
      >
        <div className="shaded">
          <p className="font-display text-[clamp(2rem,min(6vw,6svh),3.2rem)] leading-none">
            {AUTHOR.name}{" "}
            <span className="ml-2 inline-block -rotate-3 font-[family-name:var(--font-hand)] text-[0.72em] text-primary">
              call me {AUTHOR.short}
            </span>
          </p>
          <p className="mx-auto mt-2 max-w-[26ch] text-[clamp(1.05rem,min(4.4vw,2.9svh),1.4rem)] leading-snug text-balance md:max-w-none">
            {AUTHOR.line}
          </p>
        </div>
        <div className="pointer-events-auto mt-4 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            className="odyssey-button odyssey-button-solid"
            onClick={() => travelTo(WORK)}
          >
            View my work
          </button>
          <button type="button" className="odyssey-button" onClick={startTour}>
            One-minute tour
          </button>
          <button type="button" className="odyssey-button" onClick={onWrite}>
            Write to me
          </button>
          <button type="button" className="odyssey-button" onClick={onPast} onPointerEnter={fetchPast} onFocus={fetchPast}>
            Turn back time
          </button>
        </div>
      </Caption>

      <Caption
        range={[thresholdAt(0.6), thresholdAt(0.835)]}
        fade={0.01}
        className="inset-x-4 bottom-[4.8rem] mx-auto max-w-[60rem] md:inset-x-40 md:bottom-[7svh]"
      >
        <div className="panel px-5 py-5 text-center md:px-10 md:py-7">
          <h2 className="font-display text-[clamp(1.5rem,min(6vw,4.6svh),2.4rem)] leading-tight">
            Who I am
          </h2>
          <p className="mt-3 text-[clamp(1.08rem,min(2.1vw,3.3svh),1.85rem)] leading-[1.5] text-balance">
            <Reveal
              text={ABOUT}
              phrases={ABOUT_KEYS}
              range={[thresholdAt(0.61), thresholdAt(0.83)]}
            />
          </p>
        </div>
      </Caption>

      <Caption range={ASK} fade={0.0012} className="ask">
        <Flash range={ASK}>
          <p>Selected work</p>
          <h2>
            What are <br className="on-tall" />
            you <br className="on-wide" />
            looking <br className="on-tall" />
            for?
          </h2>
        </Flash>
      </Caption>

      {PROJECTS.map((project, i) => (
        <Fragment key={project.id}>
          <Caption
            range={[project.range[0], project.wall[0] + 0.003]}
            fade={0.005}
            className={`${CORNER} max-w-[25rem]`}
          >
            <div className="panel p-5 md:p-6">
              <p className="text-sm text-muted-foreground">
                Project {i + 1} of {PROJECTS.length}
              </p>
              <h3 className="mt-1 font-display text-[clamp(1.7rem,4.4svh,2.3rem)] leading-[1.08] text-balance">
                {project.title}
              </h3>
              <p className="mt-1 text-primary">{project.status}</p>
              <p className="mt-2 leading-relaxed text-pretty">{project.summary}</p>
              <dl className="mt-3 hidden gap-x-3 text-sm leading-relaxed sm:grid sm:grid-cols-[auto_1fr]">
                <dt className="text-muted-foreground">My role</dt>
                <dd>{project.role}</dd>
                <dt className="text-muted-foreground">Made with</dt>
                <dd>{project.tags.join(", ")}</dd>
              </dl>
              <ProjectButtons project={project} onOpen={onOpen} />
            </div>
          </Caption>
          {/* While the film is open the words step down to one slim line under it. */}
          <Caption
            range={[project.wall[0] + 0.004, project.wall[1]]}
            fade={0.004}
            className="inset-x-4 bottom-[4.8rem] flex justify-center md:inset-x-24 md:bottom-[2.6svh]"
          >
            <div className="panel flex flex-col items-center gap-x-8 gap-y-3 px-5 py-4 text-center md:flex-row md:py-2.5 md:text-left">
              <div>
                <h3 className="font-display text-[clamp(1.35rem,3.2svh,1.75rem)] leading-[1.1]">
                  {project.title}
                </h3>
                <p className="text-sm text-primary">{project.status}</p>
              </div>
              <ProjectButtons project={project} onOpen={onOpen} slim />
            </div>
          </Caption>
        </Fragment>
      ))}

      {ERAS.map((era) => (
        <Caption
          key={era.name}
          range={era.range}
          fade={0.004}
          className="inset-x-0 top-[13%] text-center"
        >
          <div className="shaded">
            <p className="text-sm text-primary">Fushimi Inari Time Travel</p>
            <p className="mt-1 font-display text-[clamp(1.8rem,5vw,4rem)] leading-none">{era.name}</p>
            <p className="mt-2 text-[clamp(1rem,1.5vw,1.25rem)]">{era.when}</p>
          </div>
        </Caption>
      ))}

      {STORY.map(({ range, lines, quiet }) => (
        <Caption
          key={lines[0]}
          range={range}
          fade={0.007}
          className="inset-x-6 bottom-[18%] text-center md:inset-x-32 md:bottom-[12%]"
        >
          <div className="shaded">
            {lines.map((line, i) => (
              <p
                key={line}
                className={`${quiet ? "text-[clamp(1.15rem,2.1vw,1.75rem)] leading-[1.7]" : LINE}`}
              >
                <Reveal text={line} range={range} delay={i * 0.55} />
              </p>
            ))}
          </div>
        </Caption>
      ))}

      <Caption
        range={[forgeAt(0.03), forgeAt(0.66)]}
        fade={0.008}
        className="inset-x-0 bottom-[4.2rem] flex justify-center md:bottom-5"
      >
        <button
          type="button"
          onClick={() => travelTo(forgeAt(0.86))}
          className="link pointer-events-auto text-sm"
        >
          Skip to my skills
        </button>
      </Caption>

      <Caption
        range={[forgeAt(0.755), crossingAt(0.025)]}
        fade={0.014}
        className={`${CORNER} md:max-w-[21.5rem]`}
      >
        <div className="shaded shaded-corner">
          <h2 className={TITLE}>How I work</h2>
          <p className="mt-2 leading-relaxed text-pretty">
            These are my skills and tools. Drag to spin them, and pick one to see where I used it.
          </p>
          <SkillCard />
          {/* The sphere is drawn in 3D. These buttons let keyboards and screen readers reach it: the
              focused one turns to the front. */}
          <ul className="skill-keys pointer-events-auto" aria-label="All skills">
            {SKILLS.map((skill) => (
              <li key={skill.name}>
                <button
                  type="button"
                  onFocus={() => (chosen.peek = skill.name)}
                  onBlur={() => (chosen.peek = "")}
                  onClick={() => choose(skill.name)}
                >
                  {skill.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Caption>

      <Visitor />
      <Caption range={[PAGE.from, PAGE.to]} fade={0.00001} className="sr-only">
        <p>
          A page of doubts, written by hand: {TOLD.map((doubt) => doubt.text).join(", ")}, it&rsquo;s ugly. Then the
          page burns. I almost quit. I made it anyway.
        </p>
      </Caption>

      {/* Whose hand it is: once beside the first words on the page, and once under the golden ones. */}
      {[
        { from: 0.02, to: 0.118, className: "inset-x-6 bottom-[14%] text-[#23263a]" },
        { from: 0.9, to: 0.958, className: "inset-x-6 top-[66%] text-[#fff4e2]" },
      ].map((note) => (
        <Caption
          key={note.from}
          range={[PAGE.from + note.from * (PAGE.to - PAGE.from), PAGE.from + note.to * (PAGE.to - PAGE.from)]}
          fade={0.012 * (PAGE.to - PAGE.from)}
          className={`absolute text-center ${note.className}`}
        >
          <p className="font-display text-[clamp(1.35rem,min(2.4vw,3.8svh),2rem)] leading-tight">
            Drawn from my own handwriting.
            <span className="mt-1 block -rotate-3 font-[family-name:var(--font-hand)] text-[1.7em] leading-none">{AUTHOR.short}</span>
          </p>
        </Caption>
      ))}

      {PROJECTS.map((project) => (
        <Caption
          key={project.id}
          range={project.passing}
          fade={0.006}
          className="inset-x-6 bottom-[5rem] text-center md:inset-x-40 md:bottom-[6svh]"
        >
          <div className="shaded">
            <p className="text-primary">{project.title}</p>
            <p className={`${LINE} mt-1`}>
              <Reveal text={project.lesson} range={project.passing} />
            </p>
          </div>
        </Caption>
      ))}

      <Caption range={INVITATION.range} fade={0.01} className="inset-0">
        <Satellites />
        <div className="shaded shaded-deep absolute inset-x-5 bottom-[4.4rem] mx-auto max-w-[44rem] text-center md:bottom-[clamp(1rem,4svh,3rem)]">
          <h2 className="font-display text-[clamp(1.8rem,min(4.6vw,6.6svh),3.5rem)] leading-[1.1] text-balance">
            {INVITATION.title}
          </h2>
          <p className="mx-auto mt-[clamp(0.5rem,1.6svh,1.1rem)] max-w-[37rem] leading-relaxed text-pretty md:text-lg md:leading-relaxed">
            {INVITATION.body}
          </p>
          <MailButton launch />
          <p className="mt-[clamp(0.5rem,1.6svh,1.2rem)]">{INVITATION.goodbye}</p>
        </div>
      </Caption>

      <Caption
        range={[signalAt(0.955), 9]}
        fade={0.006}
        className="inset-x-6 bottom-[4.8rem] flex justify-center gap-3 md:bottom-[4%]"
      >
        <button
          type="button"
          className="odyssey-button odyssey-button-solid pointer-events-auto"
          onClick={() => travelTo(CONTACT)}
        >
          Contact me
        </button>
        <button
          type="button"
          className="odyssey-button pointer-events-auto"
          onClick={() => travelTo(0)}
        >
          Travel again
        </button>
      </Caption>

      <div className="corner pointer-events-auto">
        <button type="button" className="corner-name" onClick={() => travelTo(0)}>
          {AUTHOR.short}
        </button>
        <SoundButton />
        <button type="button" className="corner-link" onClick={onQuick}>
          In 20 seconds
        </button>
        <button type="button" className="corner-link hidden sm:inline-flex" onClick={onSimple}>
          View without 3D
        </button>
      </div>
      <ChapterNav />
      <TourBar />
      <StarWords />
    </div>
  );
}
