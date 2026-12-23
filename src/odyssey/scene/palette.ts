import { Color, Vector3 } from "three";
import { archiveAt, crossingAt, END, forgeAt, signalAt } from "../progress";

type Tone = [number, number, number];
/** The colours of the whole world at one moment. */
type Look = {
  /** Sky overhead, half way up, and at the horizon. */
  top: Tone;
  mid: Tone;
  low: Tone;
  /** Air in the distance, and the depth of the sea. */
  haze: Tone;
  sea: Tone;
  /** Glow of the sun, its height (sine of its angle), size of its disc, and strength. */
  sun: Tone;
  rise: number;
  disc: number;
  shine: number;
  /** Clouds, stars and the Milky Way, each 0..1. */
  cloud: number;
  stars: number;
  milk: number;
};

const DUSK: Look = {
  top: [0.05, 0.052, 0.13],
  mid: [0.15, 0.1, 0.2],
  low: [0.46, 0.2, 0.2],
  haze: [0.27, 0.145, 0.14],
  sea: [0.004, 0.02, 0.032],
  sun: [1, 0.46, 0.2],
  rise: 0.045,
  disc: 0,
  shine: 0.55,
  cloud: 0.55,
  stars: 0.3,
  milk: 0,
};
const with1 = (base: Look, change: Partial<Look>): Look => ({ ...base, ...change });

const PASTEL = with1(DUSK, {
  top: [0.15, 0.22, 0.55],
  mid: [0.36, 0.3, 0.6],
  low: [0.82, 0.42, 0.48],
  haze: [0.5, 0.32, 0.46],
  sea: [0.05, 0.09, 0.17],
  sun: [1, 0.72, 0.62],
  rise: 0.16,
  shine: 0.55,
  cloud: 1,
  stars: 0,
});
const EDO = with1(DUSK, {
  top: [0.09, 0.07, 0.17],
  mid: [0.36, 0.15, 0.14],
  low: [1, 0.42, 0.14],
  haze: [0.42, 0.17, 0.08],
  sea: [0.02, 0.014, 0.02],
  sun: [1, 0.5, 0.16],
  shine: 0.9,
  stars: 0.15,
});
const MEIJI = with1(DUSK, {
  top: [0.16, 0.2, 0.22],
  mid: [0.36, 0.36, 0.29],
  low: [0.72, 0.6, 0.38],
  haze: [0.4, 0.36, 0.26],
  sea: [0.02, 0.035, 0.035],
  sun: [1, 0.8, 0.46],
  rise: 0.2,
  shine: 0.45,
  cloud: 1,
  stars: 0,
});
const TODAY = with1(DUSK, {
  top: [0.05, 0.16, 0.42],
  mid: [0.2, 0.42, 0.72],
  low: [0.6, 0.74, 0.86],
  haze: [0.2, 0.36, 0.54],
  sea: [0.01, 0.06, 0.1],
  sun: [1, 0.9, 0.7],
  rise: 0.42,
  shine: 0.7,
  cloud: 1,
  stars: 0,
});
/** 2126: nobody has kept the path, and the forest has come back in warm green mist. */
const FUTURE = with1(DUSK, {
  top: [0.045, 0.1, 0.12],
  mid: [0.15, 0.25, 0.14],
  low: [0.64, 0.58, 0.24],
  haze: [0.13, 0.19, 0.075],
  sea: [0.012, 0.035, 0.024],
  sun: [1, 0.84, 0.46],
  rise: 0.24,
  shine: 0.95,
  cloud: 1,
  stars: 0,
});
const BLUEPRINT = with1(DUSK, {
  top: [0.004, 0.01, 0.03],
  mid: [0.008, 0.03, 0.07],
  low: [0.02, 0.12, 0.2],
  haze: [0.012, 0.05, 0.09],
  sea: [0.002, 0.012, 0.022],
  sun: [0.2, 0.6, 1],
  shine: 0.12,
  cloud: 0.05,
  stars: 0.35,
});
const SPACE = with1(DUSK, {
  top: [0.002, 0.004, 0.018],
  mid: [0.004, 0.009, 0.034],
  low: [0.008, 0.02, 0.06],
  haze: [0.002, 0.004, 0.012],
  sea: [0, 0.002, 0.006],
  sun: [0.2, 0.4, 1],
  shine: 0,
  cloud: 0,
  stars: 1,
  milk: 1,
});
const VOID = with1(SPACE, {
  top: [0, 0, 0.001],
  mid: [0, 0, 0.002],
  low: [0.001, 0.001, 0.003],
  haze: [0.0008, 0.0008, 0.002],
  stars: 0,
  milk: 0,
});
const NIGHT = with1(DUSK, {
  top: [0.006, 0.008, 0.03],
  mid: [0.016, 0.014, 0.05],
  low: [0.07, 0.035, 0.05],
  haze: [0.03, 0.018, 0.03],
  shine: 0.05,
  rise: -0.06,
  cloud: 0.2,
  stars: 0.6,
});
/** The quiet way down from the stars to the sea. Dark, but never empty. */
const HUSH = with1(SPACE, {
  top: [0.004, 0.006, 0.026],
  mid: [0.01, 0.014, 0.05],
  low: [0.042, 0.05, 0.145],
  haze: [0.034, 0.044, 0.135],
  sea: [0.02, 0.05, 0.13],
});
const SUNRISE = with1(DUSK, {
  top: [0.035, 0.06, 0.2],
  mid: [0.21, 0.105, 0.2],
  low: [0.86, 0.32, 0.11],
  haze: [0.4, 0.165, 0.11],
  sea: [0.01, 0.03, 0.05],
  sun: [1, 0.56, 0.2],
  rise: 0.062,
  disc: 1,
  shine: 0.95,
  cloud: 0.9,
  stars: 0,
});

const KEYS: [number, Look][] = [
  [0, DUSK],
  [archiveAt(0.01), DUSK],
  [archiveAt(0.07), PASTEL],
  [archiveAt(0.3), PASTEL],
  [archiveAt(0.37), EDO],
  [archiveAt(0.415), EDO],
  [archiveAt(0.43), MEIJI],
  [archiveAt(0.455), MEIJI],
  [archiveAt(0.47), TODAY],
  [archiveAt(0.495), TODAY],
  [archiveAt(0.515), FUTURE],
  [archiveAt(0.69), FUTURE],
  [archiveAt(0.735), DUSK],
  [archiveAt(0.77), BLUEPRINT],
  [archiveAt(0.87), BLUEPRINT],
  [archiveAt(0.95), DUSK],
  [forgeAt(0.8), DUSK],
  [forgeAt(0.95), NIGHT],
  [crossingAt(0.14), SPACE],
  [crossingAt(0.9), SPACE],
  [signalAt(0.012), SPACE],
  [signalAt(0.06), HUSH],
  [signalAt(0.205), HUSH],
  // Once the light has reached the sea it is the only thing to look at.
  [signalAt(0.3), VOID],
  [signalAt(0.4), VOID],
  [signalAt(0.56), NIGHT],
  [signalAt(0.63), with1(SUNRISE, { rise: -0.03, disc: 1, shine: 0.7 })],
  [signalAt(0.8), SUNRISE],
  [signalAt(0.87), SUNRISE],
  [signalAt(0.8701), DUSK],
  [END, DUSK],
];

const COLOURS = ["top", "mid", "low", "haze", "sea", "sun"] as const;
const AMOUNTS = ["rise", "disc", "shine", "cloud", "stars", "milk"] as const;

/** The mixed look for this frame, shared by the sky, the water, the fog and the lights. */
export const palette = {
  top: new Color(),
  mid: new Color(),
  low: new Color(),
  haze: new Color(),
  sea: new Color(),
  sun: new Color(),
  rise: 0,
  disc: 0,
  shine: 0,
  cloud: 0,
  stars: 0,
  milk: 0,
  /** Where the sun stands. */
  way: new Vector3(0, 0.1, -1),
};

export function setPalette(story: number) {
  let i = KEYS.findIndex(([at]) => at > story);
  if (i < 0) i = KEYS.length - 1;
  const [a, from] = KEYS[Math.max(0, i - 1)] ?? [0, DUSK];
  const [b, to] = KEYS[i] ?? [1, DUSK];
  const x = b > a ? Math.min(1, Math.max(0, (story - a) / (b - a))) : 1;
  const k = x * x * (3 - 2 * x);
  for (const name of COLOURS) {
    const [p, q] = [from[name], to[name]];
    palette[name].setRGB(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k);
  }
  for (const name of AMOUNTS) palette[name] = from[name] + (to[name] - from[name]) * k;
  palette.way.set(0, palette.rise, -1).normalize();
}
setPalette(0);
/** Bright enough for the lights to need no help. */
export const daylight = () => (palette.low.r + palette.low.g + palette.low.b) / 3;
