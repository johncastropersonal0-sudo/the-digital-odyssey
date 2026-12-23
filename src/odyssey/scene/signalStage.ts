import { Vector3 } from "three";
import { BEACON } from "../journey";
import { SIGNAL, shareOf } from "../progress";
import { NEXT } from "./crossStage";
import { CALM } from "./quality";
import { cameraPath, ease, smooth, type Key, type Track } from "./track";

/**
 * The finale. Its keys run over 0..1 of the part before the last reveal: silence (to 0.25), transmission (to 0.47), connection (to 0.72) and
 * the invitation. It begins in the dark that the
 * Crossing leaves behind, and ends outside the diamond that held it all.
 */
// prettier-ignore
const TRACKS = {
  sky: [[0, 0], [0.5, 0], [0.63, 0.06], [0.7, 0.3], [0.8, 0.8], [0.9, 1], [1, 1]],
  /** Thickness of the air. It clears so the whole journey can be seen from above. */
  air: [[0, 0.0003], [0.12, 0.0012], [0.3, 0.0016], [0.5, 0.0013], [0.7, 0.0011], [0.86, 0.0018], [1, 0.0018]],
  /** The one point of light leaving its last place in the sky for the beacon. */
  leave: [[0, 0], [0.03, 0], [0.225, 1], [1, 1]],
  point: [[0, 1], [0.6, 1], [0.68, 0], [1, 0]],
  /** Radius of the light spreading over the sea, in world units, and its brightness. */
  reach: [[0, 0], [0.235, 0], [0.31, 150], [0.4, 520], [0.5, 1250], [1, 1500]],
  waves: [[0, 0], [0.235, 0], [0.27, 1], [0.5, 0.8], [0.66, 1], [0.8, 0.3], [1, 0.22]],
  sea: [[0, 0], [0.235, 0], [0.3, 1], [0.6, 1], [0.66, 1.7], [0.8, 0.8], [1, 0.6]],
  /** Beams racing in from the horizon: how far they have come, and how bright they burn. */
  race: [[0, 0], [0.475, 0], [0.63, 1], [1, 1]],
  beams: [[0, 0], [0.47, 0], [0.52, 0.8], [0.63, 1.3], [0.68, 1], [0.78, 0.12], [0.86, 0], [1, 0]],
  /** The beacon itself: its great column, and the halos stacked round it. */
  tower: [[0, 0], [0.61, 0], [0.665, 1.25], [0.72, 1], [0.83, 0.24], [1, 0.2]],
  climb: [[0, 0], [0.6, 0], [0.69, 1], [1, 1]],
  halos: [[0, 0], [0.62, 0], [0.7, 1], [0.76, 0.9], [0.85, 0.14], [1, 0.1]],
  glow: [[0, 0], [0.24, 0], [0.3, 0.14], [0.47, 0.2], [0.61, 0.4], [0.655, 1.5], [0.74, 0.8], [0.86, 0.34], [1, 0.34]],
  spread: [[0, 60], [0.5, 110], [0.655, 900], [0.76, 620], [0.86, 210], [1, 210]],
  lamp: [[0, 0], [0.24, 0], [0.3, 120], [0.6, 260], [0.655, 2600], [0.74, 1500], [0.86, 420], [1, 420]],
  burst: [[0, 0], [0.615, 0], [0.648, 0.5], [0.7, 0], [1, 0]],
  bloom: [[0, 0.5], [0.3, 0.6], [0.65, 0.95], [0.75, 0.7], [0.88, 0.5], [1, 0.5]],
} satisfies Record<string, Track>;

/** The share of the Signal played inside; after it the view pulls out of the diamond. */
export const INSIDE = 0.84;

type Signal = Record<keyof typeof TRACKS, number> & {
  g: number;
  /** The same moment on the scale of the keys above, and how far the view has pulled out. */
  s: number;
  out: number;
  /** The great set pieces are drawn. */
  live: boolean;
};
const NAMES = Object.keys(TRACKS) as (keyof typeof TRACKS)[];
export const signal = { g: 0, live: true } as Signal;

export const LAMP_HEIGHT = 62.8;
const LAST = new Vector3(...NEXT);
const LAMP = new Vector3(BEACON[0], LAMP_HEIGHT, BEACON[2]);
/** Where the single point of light is: it glides down from the sky to the top of the beacon. */
export const spark = new Vector3().copy(LAST);

const CALM_LANDING = 0.12;
const scratch = new Vector3();

export function setSignal(story: number) {
  signal.g = shareOf(SIGNAL, story);
  signal.live = signal.g > 0;
  signal.s = Math.min(1, signal.g / INSIDE);
  signal.out = Math.max(0, (signal.g - INSIDE) / (1 - INSIDE));
  for (const name of NAMES) signal[name] = ease(TRACKS[name], signal.s);
  spark.lerpVectors(LAST, LAMP, signal.leave);
  if (CALM) {
    // The view sinks to the sea in one short, straight glide, with the light in the middle of it.
    if (signal.s < CALM_LANDING) {
      signalCamera(signal.s, scratch, spark);
      spark.y += (LAMP_HEIGHT - 50) * (signal.s / CALM_LANDING);
      signal.leave = 0;
    } else {
      spark.copy(LAMP);
      signal.leave = 1;
    }
    // No race and no burst: the beams and the beacon fade up where they stand.
    signal.race = smooth(0.4, 0.42, signal.s);
    signal.burst = 0;
    signal.beams *= 0.45;
    signal.tower *= 0.6;
    signal.reach = 1500 * smooth(0.2, 0.24, signal.s);
    signal.glow = Math.min(signal.glow, 0.7);
  }
}

// The gaze stays on the point of light through the silence, so it never leaves the middle.
// prettier-ignore
const FAR_OUT: Key[] = [
  [0, [0, NEXT[1], NEXT[2] + 30], NEXT],
  [0.05, [0, NEXT[1] - 6, NEXT[2] + 60], NEXT],
  [0.225, [0, 68, -318], [0, 62.8, -380]],
  [0.3, [0, 78, -290], [0, 53, -380]],
  [0.46, [0, 104, -214], [0, 46, -380]],
  [0.55, [14, 118, -120], [0, 66, -380]],
  [0.68, [30, 132, 132], [0, 122, -380]],
  [0.74, [26, 124, 118], [0, 118, -380]],
  [0.8, [9, 108, -70], [0, 84, -380]],
  [0.88, [0, 21, -270], [0, 40, -380]],
  [1, [0, 17, -284], [0, 39, -380]],
];
// prettier-ignore
const STEADY: Key[] = [
  [0, [0, NEXT[1], NEXT[2] + 30], NEXT],
  [CALM_LANDING, [0, 30, -250], [0, 50, -380]],
  [0.87, [0, 19, -276], [0, 39, -380]],
  [1, [0, 17, -284], [0, 39, -380]],
];
export const signalCamera = cameraPath(SIGNAL, CALM ? STEADY : FAR_OUT, null, null);
setSignal(0);
