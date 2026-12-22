/** Scroll state shared by the page and the 3D scene. Kept free of three.js so the page stays light. */
export const journey = { target: 0, current: 0, velocity: 0 };

type Listener = (progress: number) => void;
const listeners = new Set<Listener>();
export function onProgress(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function emitProgress(p: number) {
  listeners.forEach((fn) => fn(p));
}

/** 0..1 visibility of a caption shown between a and b, with soft edges. */
export function visibility(p: number, a: number, b: number, fade = 0.02) {
  const fin = a <= 0 ? 1 : (p - a) / fade;
  const fout = b >= 1 ? 1 : (b - p) / fade;
  return Math.max(0, Math.min(1, fin, fout));
}

/**
 * The journey is a story from 0 to 1, but not every part of it takes the same amount of
 * scrolling: the three big scenes are spread over many screens, the rest moves quickly.
 */
export type Span = { from: number; to: number; screens: number };
const span = (from: number, to: number, screens: number): Span => ({ from, to, screens });

export const PROLOGUE = span(0, 0.09, 1.2);
export const THRESHOLD = span(0.09, 0.3, 5.6);
export const ARCHIVE = span(0.3, 0.56, 4.6);
export const FORGE_SPAN = span(0.56, 0.86, 10);
export const SIGNAL = span(0.86, 1, 8.4);
const SPANS = [PROLOGUE, THRESHOLD, ARCHIVE, FORGE_SPAN, SIGNAL];

/** Screens of scrolling from the first moment to the last. */
export const JOURNEY_SCREENS = SPANS.reduce((sum, s) => sum + s.screens, 0);

/** Where the story is (0..1) once the page has been scrolled this many screens. */
export function storyAt(screens: number) {
  let left = Math.max(0, screens);
  for (const s of SPANS) {
    if (left < s.screens) return s.from + (left / s.screens) * (s.to - s.from);
    left -= s.screens;
  }
  return 1;
}

/** Screens of scrolling needed to reach a point of the story (0..1). */
export function screensAt(story: number) {
  let done = 0;
  for (const s of SPANS) {
    if (story < s.to) return done + (Math.max(0, story - s.from) / (s.to - s.from)) * s.screens;
    done += s.screens;
  }
  return done;
}

/** How far through a span the story is: 0 before it, 1 after it. */
export const shareOf = (s: Span, story: number) =>
  Math.min(1, Math.max(0, (story - s.from) / (s.to - s.from)));
const within = (s: Span) => (share: number) => s.from + share * (s.to - s.from);

/** Turn a point inside one of the big scenes (0..1) into story progress. */
export const thresholdAt = within(THRESHOLD);
export const forgeAt = within(FORGE_SPAN);
export const signalAt = within(SIGNAL);

/** How much of the Threshold's paragraph has been typed, 0..1. The doors listen to this. */
export const typing = { share: 0 };

/** Scrolls the page to a point of the story (0..1). */
export function travelTo(story: number) {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({
    top: (screensAt(story) / JOURNEY_SCREENS) * max,
    behavior: calm ? "auto" : "smooth",
  });
}

/** Where the beacon's lamp is on screen, in pixels, so the page can float its links round it. */
export const lampSpot = { x: 0, y: 0 };
