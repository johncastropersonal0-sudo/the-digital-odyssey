import { Component, Suspense, lazy, useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AUTHOR, CHAPTERS, projectBy, type Project } from "./content";
import { Overlay } from "./Overlay";
import { Letter } from "./Letter";
import { Past } from "./Past";
import { Quick } from "./Quick";
import { ProjectDialog } from "./ProjectDialog";
import { journey, JOURNEY_SCREENS, onCurtain, travelTo } from "./progress";
import { SimplePage } from "./SimplePage";

// three.js is large and needs a browser, so the world loads on its own after the page.
const World = lazy(() => import("./scene/World"));

type Mode = "deciding" | "world" | "simple";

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

/** The opening in plain HTML: readable at once, while the 3D scene is still on its way. */
function Opening({
  share,
  done,
  onSkip,
}: {
  share: number;
  done: boolean;
  onSkip?: (() => void) | undefined;
}) {
  return (
    <div
      inert={done}
      className={`fixed inset-0 z-20 flex flex-col items-center justify-center bg-background p-6 text-center transition-opacity duration-[1100ms] ${done ? "pointer-events-none opacity-0" : ""}`}
    >
      {/* One ember that grows while the world is being built. In the end it rises and becomes the light on the sea. */}
      <span aria-hidden className={`ember ${done ? "is-home" : ""}`} style={{ "--share": share } as CSSProperties}>
        <i />
      </span>
      <p className="font-display text-[clamp(3rem,11vw,8rem)] leading-[0.95]">{AUTHOR.name}</p>
      <p className="mt-5 max-w-[24ch] font-display text-[clamp(1.4rem,3.4vw,2.2rem)] leading-tight text-balance md:max-w-none">
        {AUTHOR.line}
      </p>
      <p className="mt-4 text-muted-foreground">The Digital Odyssey</p>
      <div
        className="mt-8 h-px w-full max-w-xs bg-border"
        role="progressbar"
        aria-label="Loading"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
      >
        <div
          className="h-full origin-left bg-primary transition-transform duration-500"
          style={{ transform: `scaleX(${share})` }}
        />
      </div>
      {onSkip && (
        <button type="button" onClick={onSkip} className="odyssey-button mt-8">
          View without 3D
        </button>
      )}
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
  const [open, setOpen] = useState<Project | null>(null);

  useEffect(() => {
    // Every visit begins at the beginning.
    window.history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const able = canRender3D();
    setBroken(!able);
    setMode(able && !still ? "world" : "simple");
  }, []);

  const goSimple = useCallback(() => {
    setReady(false);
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
  const [looking, setLooking] = useState(false);
  const lookBack = useCallback(() => setLooking(true), []);
  const comeBack = useCallback(() => setLooking(false), []);

  // An address like …/#forge or …/#soft-cd opens the world at that place.
  useEffect(() => {
    if (!ready) return;
    const name = window.location.hash.slice(1);
    const place = CHAPTERS.find((c) => c.id === name)?.jump ?? projectBy(name)?.wall[0];
    if (place) travelTo(place + 0.004);
  }, [ready]);

  if (mode === "simple") {
    return (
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
    );
  }

  return (
    <main>
      {mode === "world" && (
        <>
          <div aria-hidden style={{ height: `${(JOURNEY_SCREENS + 1) * 100}svh` }} />
          <div className="fixed inset-0">
            <WorldBoundary onFail={fail}>
              <Suspense fallback={null}>
                <World onReady={arrive} onLoad={load} onOpen={setOpen} />
              </Suspense>
            </WorldBoundary>
          </div>
          <h1 className="sr-only">{AUTHOR.name}: The Digital Odyssey</h1>
          <Curtain />
          {ready && <Overlay onOpen={setOpen} onSimple={goSimple} onWrite={write} onPast={lookBack} onQuick={showQuick} />}
          <ProjectDialog project={open} onClose={close} />
          <Letter open={writing} onClose={putAway} />
          <Quick open={quick} onClose={endQuick} onOpen={setOpen} onWrite={write} />
          <Past open={looking} onClose={comeBack} />
        </>
      )}
      <Opening share={share} done={ready} onSkip={mode === "world" ? goSimple : undefined} />
    </main>
  );
}
