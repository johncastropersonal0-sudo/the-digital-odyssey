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
 * The Forge is the centrepiece, so its part of the story is spread over many more screens of
 * scrolling than the rest. Everything else keeps the pace of SCREENS_PER_STORY.
 */
export const FORGE_SPAN = { from: 0.56, to: 0.86, screens: 11.5 };
const SCREENS_PER_STORY = 13;
const SCREENS_BEFORE = FORGE_SPAN.from * SCREENS_PER_STORY;
const SCREENS_AFTER = (1 - FORGE_SPAN.to) * SCREENS_PER_STORY;
/** Screens of scrolling from the first moment to the last. */
export const JOURNEY_SCREENS = SCREENS_BEFORE + FORGE_SPAN.screens + SCREENS_AFTER;
/** How much slower the story moves per screen of scrolling inside the Forge. */
export const FORGE_PACE =
  FORGE_SPAN.screens / ((FORGE_SPAN.to - FORGE_SPAN.from) * SCREENS_PER_STORY);

/** Where the story is (0..1) once the page has been scrolled this many screens. */
export function storyAt(screens: number) {
  if (screens <= SCREENS_BEFORE) return Math.max(0, screens / SCREENS_PER_STORY);
  const inside = (screens - SCREENS_BEFORE) / FORGE_SPAN.screens;
  if (inside < 1) return FORGE_SPAN.from + inside * (FORGE_SPAN.to - FORGE_SPAN.from);
  return Math.min(1, 1 - (JOURNEY_SCREENS - screens) / SCREENS_PER_STORY);
}

/** Screens of scrolling needed to reach a point of the story (0..1). */
export function screensAt(story: number) {
  const { from, to, screens } = FORGE_SPAN;
  if (story <= from) return story * SCREENS_PER_STORY;
  if (story >= to) return JOURNEY_SCREENS - (1 - story) * SCREENS_PER_STORY;
  return SCREENS_BEFORE + ((story - from) / (to - from)) * screens;
}

/** Turns a point inside the Forge sequence (0..1) into story progress. */
export const forgeAt = (f: number) => FORGE_SPAN.from + f * (FORGE_SPAN.to - FORGE_SPAN.from);

/** Scrolls the page to a point of the story (0..1). */
export function travelTo(story: number) {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({
    top: (screensAt(story) / JOURNEY_SCREENS) * max,
    behavior: calm ? "auto" : "smooth",
  });
}
