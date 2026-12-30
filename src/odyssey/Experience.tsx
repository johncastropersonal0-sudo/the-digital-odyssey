import { Component, Suspense, lazy, useCallback, useEffect, useState, useRef, type CSSProperties, type ReactNode } from "react";
import { ArchiveIndex } from "./ArchiveIndex";
import { AUTHOR, CHAPTERS, projectBy, projectLink, PROJECTS, type Project } from "./content";
import { HoverFilm } from "./HoverFilm";
import { Overlay } from "./Overlay";
import { Letter } from "./Letter";
import { Past } from "./Past";
import { Quick } from "./Quick";
import { ProjectDialog } from "./ProjectDialog";
import { OpeningAtmosphere } from "./OpeningAtmosphere";
import { journey, JOURNEY_SCREENS, onCurtain, travelTo } from "./progress";
import { SimplePage } from "./SimplePage";
import { Cursor } from "./Cursor";
import { setSound } from "./sound";
import { stopTour } from "./tour";
import { FieldGuide } from "./FieldGuide";

// three.js is large and needs a browser, so the world loads on its own after the page.
const World = lazy(() => import("./scene/World"));

type Mode = "deciding" | "world" | "simple";
type DeviceClass = "phone" | "tablet" | "desktop";

function detectDevice(): DeviceClass {
  const w = window.innerWidth;
  const touch = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;
  const isIPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  if (isIPadOS) return "tablet";
  if (w < 640) return "phone";
  if (w <= 1180 && (touch || w <= 1024)) return "tablet";
  return "desktop";
}

function canRender3D() {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

/** If the world cannot load or crashes, the visitor still gets the portfolio. */
class WorldBoundary extends Component<
  { onFail: () => void; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.error("The 3D world stopped:", error);
    this.props.onFail();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The opening portal: living atmospheric dusk sky, editorial framing, and instant preview of all three worlds. */
function Opening({
  share,
  ready,
  done,
  onEnter,
  onSkip,
  onJumpProject,
}: {
  share: number;
  ready: boolean;
  done: boolean;
  onEnter: (withSound: boolean) => void;
  onSkip?: (() => void) | undefined;
  onJumpProject?: (project: Project) => void;
}) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  return (
    <div
      inert={done || undefined}
      className={`opening-veil fixed inset-0 z-20 flex h-svh flex-col justify-between overflow-hidden bg-background text-foreground${done ? " is-gone pointer-events-none" : ""}`}
    >
      <OpeningAtmosphere active={!done} />

      {/* Whisper-thin editorial frame bar along the top edge. */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-5 pt-4 sm:px-8 sm:pt-6 lg:px-10 lg:pt-7">
        <div className="flex items-center gap-3 font-mono text-[0.72rem] uppercase tracking-[0.2em] text-muted-foreground">
          <span className="text-primary">00</span>
          <span>Prologue</span>
        </div>
        <div className="hidden items-center gap-3 font-mono text-[0.72rem] uppercase tracking-[0.2em] text-muted-foreground md:flex">
          <span>0{PROJECTS.length} Works</span>
          <span aria-hidden className="text-primary/70">
            ·
          </span>
          <span>0{CHAPTERS.length} Chapters</span>
          <span aria-hidden className="text-primary/70">
            ·
          </span>
          <span>Interactive 3D</span>
        </div>
        {!ready && onSkip ? (
          <button type="button" onClick={onSkip} className="link text-xs whitespace-nowrap">
            View without 3D
          </button>
        ) : (
          <span className="font-mono text-[0.72rem] uppercase tracking-[0.2em] text-muted-foreground tabular-nums">
            {ready ? "Ready" : `${Math.round(share * 100)}%`}
          </span>
        )}
      </header>

      {/* Centerpiece hero typography floating above the glowing horizon line. */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 text-center sm:px-8">
        {/* One ember that grows while the world is being built. In the end it rises and becomes the light on the sea. */}
        <span
          aria-hidden
          className={`ember${ready ? " is-ready" : ""}${done ? " is-home" : ""}`}
          style={{ "--share": String(ready ? 1 : share) } as CSSProperties}
        >
          <i />
        </span>

        <p className="opening-kicker font-mono text-[0.72rem] uppercase tracking-[0.28em] text-primary">
          The Digital Odyssey
        </p>
        <p className="opening-name mt-2 font-display text-[clamp(3.1rem,min(11.5vw,13svh),9rem)] leading-[0.9] tracking-[-0.015em]">
          {AUTHOR.name}
        </p>
        <p className="opening-line mt-4 max-w-[26ch] font-display text-[clamp(1.2rem,min(3vw,3.8svh),2.2rem)] leading-tight text-balance text-foreground/92 md:mt-5 md:max-w-none">
          {AUTHOR.line}
        </p>

        <div className="opening-slot mt-8 flex min-h-[3.5rem] w-full max-w-md flex-col items-center justify-center">
          {!ready ? (
            <div className="flex w-full max-w-xs flex-col items-center gap-2.5">
              <div
                className="h-px w-full bg-foreground/20"
                role="progressbar"
                aria-label="Loading"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(share * 100)}
              >
                <div
                  className="h-full origin-left bg-primary shadow-[0_0_12px_var(--primary)] transition-transform duration-500"
                  style={{ transform: `scaleX(${share})` }}
                />
              </div>
              <span className="font-mono text-[0.68rem] uppercase tracking-[0.22em] text-muted-foreground tabular-nums">
                Preparing the sea · {Math.round(share * 100)}%
              </span>
            </div>
          ) : (
            <div className="opening-enter flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onEnter(true)}
                className="odyssey-button odyssey-button-solid whitespace-nowrap"
              >
                Enter with sound
              </button>
              <button
                type="button"
                onClick={() => onEnter(false)}
                className="odyssey-button whitespace-nowrap"
              >
                Enter quietly
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Exhibition filmstrip anchored along the bottom edge so every world is visible on frame 1. */}
      <div className="opening-reel relative z-10 px-5 pb-5 md:px-10 md:pb-7">
        <div className="mx-auto grid max-w-5xl grid-cols-3 gap-2.5 sm:gap-4">
          {PROJECTS.map((project, i) => (
            <a
              key={project.id}
              href={projectLink(project.id)}
              data-cursor="view"
              className="opening-card group"
              onPointerEnter={() => setHoverId(project.id)}
              onPointerLeave={() => setHoverId((cur) => (cur === project.id ? null : cur))}
              onFocus={() => setHoverId(project.id)}
              onBlur={() => setHoverId((cur) => (cur === project.id ? null : cur))}
              onClick={(e) => {
                if (ready && onJumpProject && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                  e.preventDefault();
                  onJumpProject(project);
                }
              }}
            >
              <div className="opening-card-frame">
                <HoverFilm project={project} active={!done && hoverId === project.id} className="h-full w-full" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2 text-left">
                <span className="truncate font-display text-sm leading-tight text-foreground/90 transition-colors group-hover:text-primary sm:text-base">
                  {project.title}
                </span>
                <span className="hidden font-mono text-[0.68rem] text-primary/80 tabular-nums sm:inline">
                  0{i + 1}
                </span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Dims the view while a jump lands in another chapter. */
function Curtain() {
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    onCurtain(setClosed);
    return () => onCurtain(() => {});
  }, []);
  return (
    <div
      aria-hidden
      className={`pointer-events-none fixed inset-0 z-[9] bg-scrim transition-opacity duration-[420ms] ${closed ? "opacity-100" : "opacity-0"}`}
    />
  );
}

export function Experience() {
  const [mode, setMode] = useState<Mode>("deciding");
  const [broken, setBroken] = useState(false);
  const [share, setShare] = useState(0);
  const [ready, setReady] = useState(false);
  const [entered, setEntered] = useState(false);
  const [open, setOpen] = useState<Project | null>(null);

  useEffect(() => {
    // Every visit begins at the beginning.
    window.history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    const applyDevice = () => {
      document.documentElement.dataset["device"] = detectDevice();
    };
    applyDevice();
    window.addEventListener("resize", applyDevice, { passive: true });
    window.addEventListener("orientationchange", applyDevice, { passive: true });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const able = canRender3D();
    setBroken(!able);
    setMode(able && !still ? "world" : "simple");
    return () => {
      window.removeEventListener("resize", applyDevice);
      window.removeEventListener("orientationchange", applyDevice);
    };
  }, []);

  const enter = useCallback((withSound: boolean) => {
    if (withSound) setSound(true);
    setEntered(true);
  }, []);

  useEffect(() => {
    if (!ready || entered || mode !== "world") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        enter(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, entered, mode, enter]);

  const savedScroll = useRef(0);
  const goSimple = useCallback(() => {
    savedScroll.current = window.scrollY;
    stopTour();
    setSound(false);
    setReady(false);
    setEntered(false);
    setShare(0);
    setMode("simple");
    journey.current = journey.target = 0;
    window.scrollTo(0, 0);
  }, []);
  const fail = useCallback(() => {
    setBroken(true);
    goSimple();
  }, [goSimple]);
  const load = useCallback((s: number) => setShare((old) => Math.max(old, s)), []);
  const arrive = useCallback(() => setReady(true), []);
  const close = useCallback(() => setOpen(null), []);
  const [writing, setWriting] = useState(false);
  const write = useCallback(() => setWriting(true), []);
  const putAway = useCallback(() => setWriting(false), []);
  const [quick, setQuick] = useState(false);
  const showQuick = useCallback(() => setQuick(true), []);
  const endQuick = useCallback(() => setQuick(false), []);
  const [indexing, setIndexing] = useState(false);
  const showIndex = useCallback(() => setIndexing(true), []);
  const endIndex = useCallback(() => setIndexing(false), []);
  const jumpToProject = useCallback((project: Project) => {
    setEntered(true);
    travelTo(project.wall[0] + 0.004);
  }, []);
  const [looking, setLooking] = useState(false);
  const lookBack = useCallback(() => setLooking(true), []);
  const comeBack = useCallback(() => setLooking(false), []);

  // An address like …/#forge or …/#soft-cd opens the world at that place.
  useEffect(() => {
    if (!ready) return;
    const name = window.location.hash.slice(1);
    const place = CHAPTERS.find((c) => c.id === name)?.jump ?? projectBy(name)?.wall[0];
    if (place) {
      setEntered(true);
      travelTo(place + 0.004);
    }
  }, [ready]);

  const returnToJourney = () => {
    if (broken) return;
    setMode("world");
    setEntered(true);
    requestAnimationFrame(() => window.scrollTo(0, savedScroll.current));
  };
  const guide = <FieldGuide reading={mode === "simple"} canEnter={!broken} onReading={goSimple} onJourney={returnToJourney} />;

  if (mode === "simple") {
    return (
      <>
      {guide}
      <SimplePage
        onEnter={
          broken
            ? undefined
            : () => {
                window.scrollTo(0, 0);
                setMode("world");
              }
        }
      />
      </>
    );
  }

  return (
    <main>
      {guide}
      {mode === "world" && (
        <>
          <div aria-hidden style={{ height: `${(JOURNEY_SCREENS + 1) * 100}svh` }} />
          <div className="world-stage fixed inset-0" data-project-open={Boolean(open) || undefined}>
            <WorldBoundary onFail={fail}>
              <Suspense fallback={null}>
                <World onReady={arrive} onLoad={load} onOpen={setOpen} />
              </Suspense>
            </WorldBoundary>
          </div>
          <h1 className="sr-only">{AUTHOR.name}: The Digital Odyssey</h1>
          <Curtain />
          {entered && (
            <Overlay
              onOpen={setOpen}
              onSimple={goSimple}
              onWrite={write}
              onPast={lookBack}
              onQuick={showQuick}
              onIndex={showIndex}
            />
          )}
          <ProjectDialog project={open} onClose={close} />
          <ArchiveIndex open={indexing} onClose={endIndex} onOpenProject={setOpen} />
          <Letter open={writing} onClose={putAway} />
          <Quick open={quick} onClose={endQuick} onOpen={setOpen} onWrite={write} />
          <Past open={looking} onClose={comeBack} />
          <Cursor />
        </>
      )}
      <Opening
        share={share}
        ready={ready}
        done={entered}
        onEnter={enter}
        onSkip={mode === "world" ? goSimple : undefined}
        onJumpProject={jumpToProject}
      />
    </main>
  );
}
