/** What this device can take. The 3D scene only ever loads in a browser, so these are safe here. */
const cores = navigator.hardwareConcurrency ?? 8;
const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;

/** Phones, tablets and older computers get fewer sparks and no heat haze. */
export const LITE = window.matchMedia("(pointer: coarse)").matches || cores <= 4 || memory <= 4;

/** The visitor asked for less motion: a gentler camera, no explosion, no shaking air. */
export const CALM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
