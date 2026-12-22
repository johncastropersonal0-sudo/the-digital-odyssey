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

/** Scrolls the page to a point of the journey (0..1). */
export function travelTo(progress: number) {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo({ top: progress * max, behavior: "smooth" });
}
