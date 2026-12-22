/** What this device can take. The 3D scene only ever loads in a browser, so these are safe here. */
const cores = navigator.hardwareConcurrency ?? 8;
const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;

/** Phones, tablets and older computers start with fewer sparks and cheaper effects. */
export const LITE = window.matchMedia("(pointer: coarse)").matches || cores <= 4 || memory <= 4;

/** The visitor asked for less motion: no gravity flip, no explosion, no shaking air. */
export const CALM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Quality steps, best first. The world begins on one of them and moves down a step whenever the
 * device cannot keep up. `dust` is the share of every particle field that is drawn.
 */
export const STEPS = [
  { sharp: 1.6, samples: 4, dust: 1, haze: true, mirror: 1 },
  { sharp: 1.25, samples: 4, dust: 0.75, haze: true, mirror: 1 },
  { sharp: 1, samples: 2, dust: 0.55, haze: false, mirror: 0.75 },
  { sharp: 0.85, samples: 0, dust: 0.4, haze: false, mirror: 0.5 },
  { sharp: 0.7, samples: 0, dust: 0.28, haze: false, mirror: 0.5 },
] as const;
export type Step = (typeof STEPS)[number];
export const FIRST_STEP = LITE ? 2 : 0;

/** The step in use now, for code that runs every frame. */
export const quality: { step: Step } = { step: STEPS[FIRST_STEP] ?? STEPS[0] };
