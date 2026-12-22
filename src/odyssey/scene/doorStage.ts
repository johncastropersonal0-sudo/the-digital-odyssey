import { ARCHIVE, PROLOGUE, THRESHOLD, shareOf } from "../progress";
import { CALM } from "./quality";
import { cameraPath, ease, type Key, type Track } from "./track";

/**
 * The Threshold over t = 0..1: light climbs the carved doors and they open (to 0.4), the visitor
 * passes through, gravity turns over (0.44 to 0.62), everything hangs still while the About text
 * is read (to 0.8), then the turn completes and the sea is underfoot again (to 1).
 */
// prettier-ignore
const TRACKS = {
  sky: [[0, 1], [0.12, 0.34], [0.3, 0.3], [0.46, 0.8], [0.58, 1], [1, 1]],
  /** Strength of the light that leaks between the doors, and of its rays in the mist. */
  light: [[0, 0.35], [0.1, 0.8], [0.28, 1.3], [0.4, 0.9], [0.5, 0.12], [0.6, 0], [1, 0]],
  /** How far the doors have swung, and the thin gap they leave before that. */
  open: [[0, 0], [0.14, 0], [0.36, 1], [1, 1]],
  leak: [[0, 0.05], [0.1, 0.1], [1, 0.13]],
  /** The brightness waiting behind the doors. It thins into open sky as they part. */
  veil: [[0, 1], [0.2, 1], [0.36, 0], [1, 0]],
  charge: [[0, 0], [0.02, 0], [0.2, 1], [1, 1]],
  lamp: [[0, 260], [0.16, 300], [0.32, 1300], [0.5, 500], [1, 300]],
  /** The turn of the world, in half turns: one by the still moment, and one more after it. */
  turn: [[0, 0], [0.43, 0], [0.63, 1], [0.8, 1], [1, 2]],
  /** Stones and drops: how far they have left the sea, then how far they have fallen upward. */
  lift: [[0, 0], [0.24, 0], [0.62, 1], [1, 1]],
  fall: [[0, 0], [0.78, 0], [1, 1]],
} satisfies Record<string, Track>;

type Door = Record<keyof typeof TRACKS, number> & { t: number };
const NAMES = Object.keys(TRACKS) as (keyof typeof TRACKS)[];
export const door = { t: 0 } as Door;

export function setDoor(story: number) {
  door.t = shareOf(THRESHOLD, story);
  for (const name of NAMES) door[name] = ease(TRACKS[name], door.t);
  // With reduced motion the visitor never turns over; the sea and the stones still let go.
  if (CALM) door.turn = 0;
}
setDoor(0);

/** The doors' angle, and half the width of the gap between them, in world units. */
export const LEAF = 6.24;
export const swing = () => door.open * 1.62;
export const gap = () => LEAF * (1 - Math.cos(Math.min(swing(), Math.PI / 2))) + door.leak;

/** Where the visitor hangs while gravity rests. */
export const STILL = { y: 17, z: -121 };
// prettier-ignore
const WAY: Key[] = [
  [0.14, [0, 1.95, 7], [0, 11.4, -60]],
  [0.3, [0, 2.1, -22], [0, 10, -60]],
  [0.43, [0, 3.6, -56], [0, 7, -110]],
  [0.52, [0, 9, -84], [0, 11, -140]],
  [0.63, [0, 16, -112], [0, 16, -170]],
  [0.8, [0, STILL.y, STILL.z], [0, STILL.y - 0.5, -180]],
  [0.92, [0, 8.5, -121.5], [0, 7, -180]],
];
export const doorCamera = cameraPath(
  THRESHOLD,
  WAY,
  { story: THRESHOLD.from, pace: PROLOGUE },
  { story: THRESHOLD.to, pace: ARCHIVE },
);
