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
  const fout = b >= END ? 1 : (b - p) / fade;
  return Math.max(0, Math.min(1, fin, fout));
}

/**
 * The journey is a story from 0 to END, but not every part of it takes the same amount of
 * scrolling: the big scenes are spread over many screens, the rest moves quickly.
 */
export type Span = { from: number; to: number; screens: number };
const span = (from: number, to: number, screens: number): Span => ({ from, to, screens });

export const PROLOGUE = span(0, 0.09, 1.8);
export const THRESHOLD = span(0.09, 0.3, 5.4);
export const ARCHIVE = span(0.3, 0.56, 9.5);
export const FORGE_SPAN = span(0.56, 0.86, 7.6);
export const CROSSING = span(0.86, 1, 6.8);
export const SIGNAL = span(1, 1.2, 8);
/** Inside the Archive, the walk through the four times of the gates takes its time. */
const slice = (s: Span, a: number, b: number, screens = (b - a) * s.screens): Span =>
  span(s.from + a * (s.to - s.from), s.from + b * (s.to - s.from), screens);
/** The page of doubts takes up only a breath of the flight, but many screens of scrolling. */
export const PAGE = slice(CROSSING, 0.15, 0.17, 10);
/** In front of the first unfinished world the last doubt comes back, and is torn up. */
const TORN: [number, number] = [0.33, 0.405];
export const SCRAPPED = slice(CROSSING, ...TORN, 3);
const SPANS = [
  PROLOGUE,
  THRESHOLD,
  slice(ARCHIVE, 0, 0.352),
  slice(ARCHIVE, 0.352, 0.565, 6),
  slice(ARCHIVE, 0.565, 1),
  FORGE_SPAN,
  slice(CROSSING, 0, 0.15),
  PAGE,
  slice(CROSSING, 0.17, TORN[0]),
  SCRAPPED,
  slice(CROSSING, TORN[1], 1),
  SIGNAL,
];
/** The last moment of the story. */
export const END = SIGNAL.to;

/** Screens of scrolling from the first moment to the last. */
export const JOURNEY_SCREENS = SPANS.reduce((sum, s) => sum + s.screens, 0);

/** Where the story is once the page has been scrolled this many screens. */
export function storyAt(screens: number) {
  let left = Math.max(0, screens);
  for (const s of SPANS) {
    if (left < s.screens) return s.from + (left / s.screens) * (s.to - s.from);
    left -= s.screens;
  }
  return END;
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
export const prologueAt = within(PROLOGUE);
export const thresholdAt = within(THRESHOLD);
export const forgeAt = within(FORGE_SPAN);
export const archiveAt = within(ARCHIVE);
export const crossingAt = within(CROSSING);
export const signalAt = within(SIGNAL);

/** Chapters that are still being prepared; a jump waits for them behind the curtain. */
export const loading = { count: 0, /** The visitor has jumped and is waiting behind the curtain. */ urgent: false };

type Curtain = (closed: boolean) => void;
let curtain: Curtain = () => {};
/** The page's dark curtain registers here; a jump to another chapter closes and opens it. */
export function onCurtain(fn: Curtain) {
  curtain = fn;
}

const CURTAIN = 420;
let trip = 0;

/**
 * Takes the visitor to a point of the story. Scrolling there would race through every chapter in
 * between, so a jump dims the view, arrives, waits until the chapter is ready, and lights it again.
 */
export function travelTo(story: number, then?: () => void) {
  const mine = ++trip;
  loading.urgent = true;
  const arrive = () => {
    if (mine !== trip) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: (screensAt(story) / JOURNEY_SCREENS) * max, behavior: "auto" });
    journey.target = journey.current = story;
    let waited = 0;
    const look = () => {
      if (mine !== trip) return;
      waited += 80;
      if ((loading.count > 0 || waited < 320) && waited < 6000) setTimeout(look, 80);
      else {
        loading.urgent = false;
        curtain(false);
        then?.();
      }
    };
    look();
  };
  curtain(true);
  setTimeout(arrive, CURTAIN);
}

/** Where the beacon's lamp is on screen, in pixels, so the page can float its links round it. */
export const lampSpot = { x: 0, y: 0 };
/** Where the visitor's own star is on screen, and how bright it is. */
export const starSpot = { x: 0, y: 0, lit: 0 };
