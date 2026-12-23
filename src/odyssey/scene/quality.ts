/** What this device can take. The 3D scene only ever loads in a browser, so these are safe here. */
const cores = navigator.hardwareConcurrency ?? 8;
const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;

/** Phones, tablets and older computers start with fewer sparks and cheaper effects. */
export const LITE = window.matchMedia("(pointer: coarse)").matches || cores <= 4 || memory <= 4;

/** The visitor asked for less motion: no gravity flip, no explosion, no shaking air. */
export const CALM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Quality steps, best first. The world begins on one of them and moves down a step whenever the
 * device cannot keep up. Only sizes and amounts change between steps, so that a change is never
 * a hitch of its own. `dust` is the share of every particle field that is drawn.
 */
export const STEPS = [
  { sharp: 1.25, dust: 1, mirror: 0.72 },
  { sharp: 1.1, dust: 0.75, mirror: 0.64 },
  { sharp: 1, dust: 0.55, mirror: 0.57 },
  { sharp: 0.9, dust: 0.4, mirror: 0.5 },
  { sharp: 0.8, dust: 0.28, mirror: 0.43 },
] as const;
export type Step = (typeof STEPS)[number];
export const FIRST_STEP = LITE ? 2 : 0;

/**
 * Counts the pictures drawn. The mirror image in the sea is only renewed for every second one, and the
 * shadows for every fourth: nobody can see it, and it saves a good part of the work.
 */
export const beat = { frame: 0 };

/** The step in use now, for code that runs every frame. */
export const quality: { step: Step; /** An even pace instead of the quickest one. */ steady: boolean } = {
  step: STEPS[FIRST_STEP] ?? STEPS[0],
  steady: LITE,
};
