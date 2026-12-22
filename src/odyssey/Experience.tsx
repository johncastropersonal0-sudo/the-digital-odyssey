import { Component, Suspense, lazy, useCallback, useEffect, useState, type ReactNode } from "react";
import { AUTHOR, type Project } from "./content";
import { Overlay } from "./Overlay";
import { ProjectDialog } from "./ProjectDialog";
import { SimplePage } from "./SimplePage";

// three.js is large and needs a browser, so the world loads on its own after the page.
const World = lazy(() => import("./scene/World"));

/** Length of the journey, in screen heights. */
const JOURNEY_LENGTH = 14;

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

function Loader({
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
      className={`fixed inset-0 z-20 flex flex-col justify-end bg-background p-6 pb-24 transition-opacity duration-[1400ms] md:p-14 ${done ? "pointer-events-none opacity-0" : ""}`}
    >
      <p className="font-display text-4xl md:text-5xl">{AUTHOR.name}</p>
      <p className="mt-2 text-muted-foreground" role="status">
        {done ? "Ready" : "Preparing the world"}
      </p>
      <div className="mt-6 h-px w-full max-w-md bg-border">
        <div
          className="h-full origin-left bg-primary transition-transform duration-500"
          style={{ transform: `scaleX(${share})` }}
        />
      </div>
      {onSkip && (
        <button type="button" onClick={onSkip} className="odyssey-button mt-8 self-start">
          View without 3D
        </button>
      )}
    </div>
  );
}

export function Experience() {
  const [mode, setMode] = useState<Mode>("deciding");
  const [broken, setBroken] = useState(false);
  const [share, setShare] = useState(0);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState<Project | null>(null);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const able = canRender3D();
    setBroken(!able);
    setMode(able && !still ? "world" : "simple");
  }, []);

  const goSimple = useCallback(() => {
    setReady(false);
    setShare(0);
    setMode("simple");
    window.scrollTo(0, 0);
  }, []);
  const fail = useCallback(() => {
    setBroken(true);
    goSimple();
  }, [goSimple]);
  const load = useCallback((s: number) => setShare((old) => Math.max(old, s)), []);
  const arrive = useCallback(() => setReady(true), []);
  const close = useCallback(() => setOpen(null), []);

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
          <div aria-hidden style={{ height: `${JOURNEY_LENGTH * 100}svh` }} />
          <div className="fixed inset-0">
            <WorldBoundary onFail={fail}>
              <Suspense fallback={null}>
                <World onReady={arrive} onLoad={load} onOpen={setOpen} />
              </Suspense>
            </WorldBoundary>
          </div>
          {ready && <Overlay onOpen={setOpen} />}
          <ProjectDialog project={open} onClose={close} />
        </>
      )}
      <Loader share={share} done={ready} onSkip={mode === "world" ? goSimple : undefined} />
    </main>
  );
}
