import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type WheelEvent } from "react";
import { asset } from "./asset";
import { quality } from "./scene/quality";
import { paper } from "./sound";

/**
 * Earlier versions of this very site. The pictures were taken from the old code itself, all from the place
 * where every visit begins. The number is the save in the project's history.
 */
const VERSIONS = [
  { save: "save 5", day: "22 december 2026", text: "One plain gate, and a sea that was far too bright." },
  { save: "save 8", day: "22 december 2026", text: "The water learned to reflect, and the gate got its stonework." },
  { save: "save 15", day: "22 december 2026", text: "The great doors closed." },
  { save: "save 17", day: "23 december 2026", text: "The title turned to stone. And the whole sea went missing." },
  { save: "today", day: "", text: "The sea came back." },
];
const NOW = VERSIONS.length - 1;
/** Degrees between two versions on the dial. */
const APART = 17;
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const narrow = () => window.innerWidth < window.innerHeight;
const picture = (i: number) => asset(`/past/${i + 1}-${narrow() ? "tall" : "wide"}.webp`);

let fetched: Promise<unknown> | null = null;
/** The pictures are only downloaded once somebody is about to look at them. */
export function fetchPast() {
  fetched ??= Promise.all(
    VERSIONS.slice(0, NOW).map((_, i) => {
      const image = new Image();
      image.src = picture(i);
      return image.decode().catch(() => {});
    }),
  );
  return fetched;
}

/** A dial that turns the opening back to the first version of the site, and forward again until today. */
export function Past({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const layers = useRef<(HTMLImageElement | null)[]>([]);
  const edge = useRef<HTMLDivElement>(null);
  const wheel = useRef<SVGGElement>(null);
  const run = useRef({ at: NOW, goal: NOW, held: null as null | { x: number; goal: number }, rewind: 0, touched: false, home: 0 });
  const [shown, setShown] = useState(NOW);
  const [ready, setReady] = useState(false);
  const [helped, setHelped] = useState(false);

  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    const root = document.documentElement;
    const s = run.current;
    Object.assign(s, { at: NOW, goal: NOW, held: null, rewind: 0, touched: false, home: 0 });
    setShown(NOW);
    setReady(false);
    setHelped(false);
    dialog?.showModal();
    root.style.overflow = "hidden";
    let frame = 0;
    let last = 0;
    let passed = NOW;
    let live = true;
    void fetchPast().then(() => {
      if (!live) return;
      setReady(true);
      if (still()) s.at = s.goal = 0;
      else s.rewind = performance.now() + 250;
    });
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const delta = Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      if (s.rewind) {
        // First it runs all the way back by itself.
        const k = Math.min(1, Math.max(0, (now - s.rewind) / 3400));
        s.at = s.goal = NOW * (1 - k * k * (3 - 2 * k));
        if (k >= 1) s.rewind = 0;
      } else {
        // Let go near a version, and the dial settles on it.
        if (!s.held) s.goal += (Math.round(s.goal) - s.goal) * (1 - Math.exp(-delta * 7));
        s.at += (s.goal - s.at) * (1 - Math.exp(-delta * 11));
        if (Math.abs(s.goal - s.at) < 0.0008) s.at = s.goal;
      }
      const k = Math.min(NOW - 1, Math.floor(s.at));
      const f = s.at - k;
      layers.current.forEach((layer, i) => {
        if (!layer) return;
        const here = i === k && f < 0.9995;
        layer.style.visibility = here || i === k + 1 ? "visible" : "hidden";
        // The newer version comes in from the left, behind a line of light.
        const cut = here && f > 0.0005 ? `linear-gradient(90deg, transparent ${(f * 104 - 4).toFixed(2)}%, #000 ${(f * 104).toFixed(2)}%)` : "none";
        layer.style.maskImage = cut;
        layer.style.setProperty("-webkit-mask-image", cut);
      });
      if (edge.current) {
        edge.current.style.transform = `translateX(${(f * 104 - 2).toFixed(2)}vw)`;
        edge.current.style.opacity = String(Math.min(1, f * 14, (1 - f) * 14));
      }
      wheel.current?.setAttribute("transform", `rotate(${(-s.at * APART).toFixed(3)})`);
      quality.hidden = s.at < NOW - 1 - 0.001;
      const near = Math.round(s.at);
      if (near !== passed) {
        passed = near;
        setShown(near);
        paper.hit(0.5);
      }
      // Turned all the way to today: the world goes on living.
      if (s.touched && !s.held && s.at > NOW - 0.002) {
        s.home ||= now;
        if (now - s.home > 1700) onClose();
      } else s.home = 0;
    };
    frame = requestAnimationFrame(draw);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      quality.hidden = false;
      dialog?.close();
      root.style.overflow = "";
    };
  }, [open, onClose]);

  const turn = useCallback((to: number) => {
    const s = run.current;
    s.rewind = 0;
    s.touched = true;
    s.goal = Math.min(NOW, Math.max(0, to));
    setHelped(true);
  }, []);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!ready) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    run.current.held = { x: e.clientX, goal: run.current.at };
    turn(run.current.at);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const { held } = run.current;
    if (held) turn(held.goal - (e.clientX - held.x) / Math.min(230, window.innerWidth * 0.34));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const s = run.current;
    if (!s.held) return;
    // A tap beside the middle goes one version on, or one back.
    const aside = e.clientX - window.innerWidth / 2;
    if (Math.abs(e.clientX - s.held.x) < 5 && Math.abs(aside) > 40) turn(Math.round(s.held.goal) + Math.sign(aside));
    s.held = null;
  };
  const roll = (e: WheelEvent) => ready && turn(run.current.goal + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 0.0035);
  const key = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: -NOW, End: NOW }[e.key];
    if (!step || !ready) return;
    e.preventDefault();
    turn(Math.round(run.current.goal) + step);
  };

  const version = VERSIONS[shown] ?? VERSIONS[NOW];
  return (
    <dialog
      ref={ref}
      aria-label="Earlier versions of this site"
      className="past"
      onWheel={roll}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {open && (
        <>
          {ready &&
            VERSIONS.slice(0, NOW).map((v, i) => (
              <img
                key={v.save}
                ref={(el) => {
                  layers.current[i] = el;
                }}
                src={picture(i)}
                alt=""
                draggable={false}
                className="past-picture"
                style={{ zIndex: NOW - i, visibility: "hidden" }}
              />
            ))}
          <div ref={edge} aria-hidden className="past-edge" />
          <div aria-hidden className="past-shade" />
          <button type="button" className="odyssey-button past-close" onClick={onClose}>
            Back to today
          </button>
          <div key={version?.save} className="past-words" aria-live="polite">
            <p className="past-save">{version?.save}</p>
            <p className="past-text">{version?.text}</p>
            {version?.day && <p className="past-day">{version.day}</p>}
          </div>
          <div
            className="past-dial"
            role="slider"
            tabIndex={0}
            autoFocus
            aria-label="Turn back time"
            aria-valuemin={0}
            aria-valuemax={NOW}
            aria-valuenow={shown}
            aria-valuetext={version?.save}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onKeyDown={key}
          >
            <svg viewBox="-500 -500 1000 190" aria-hidden>
              <g ref={wheel}>
                <circle r="470" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
                {Array.from({ length: NOW * 10 + 61 }, (_, n) => {
                  const i = n - 30;
                  const large = i % 10 === 0 && i >= 0 && i <= NOW * 10;
                  return <line key={n} y1={-470} y2={large ? -440 : i % 5 ? -461 : -455} transform={`rotate(${(i * APART) / 10})`} className={large ? "past-mark" : "past-tick"} />;
                })}
                {VERSIONS.map((v, i) => (
                  <text key={v.save} y={-412} transform={`rotate(${i * APART})`} className={i === shown ? "is-now" : ""}>
                    {v.save.replace("save ", "")}
                  </text>
                ))}
              </g>
              <path d="M0 -466 l-9 -17 h18 z" className="past-pointer" />
            </svg>
            <span className={`past-hint ${helped || !ready ? "is-gone" : ""}`}>turn it</span>
          </div>
        </>
      )}
    </dialog>
  );
}
