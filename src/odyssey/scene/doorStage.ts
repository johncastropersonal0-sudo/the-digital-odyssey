import { ARCHIVE, PROLOGUE, THRESHOLD, shareOf, typing } from "../progress";
import { CALM } from "./quality";
import { cameraPath, ease, smooth, type Key, type Track } from "./track";

/**
 * The Threshold over t = 0..1: dusk drains away and mist settles (to 0.16), the paragraph types
 * itself while light climbs the carved doors (to 0.6), then they swing open and the visitor is
 * drawn through the light (to 1).
 */
// prettier-ignore
const TRACKS = {
  sky: [[0, 1], [0.15, 0.06], [0.6, 0.045], [0.8, 0.1], [0.9, 0.5], [1, 1]],
  /** Strength of the light behind the doors, and of its rays in the mist. */
  light: [[0, 0.35], [0.12, 0.6], [0.55, 1], [0.7, 1.35], [0.86, 1.8], [0.95, 0.4], [1, 0]],
  /** How far the doors have swung, and the thin gap they leave before that. */
  open: [[0, 0], [0.56, 0], [0.7, 0.45], [0.82, 1], [1, 1]],
  leak: [[0, 0.05], [0.16, 0.09], [0.55, 0.13], [1, 0.13]],
  /** The curtain of light in the doorway, and the glare as the visitor passes through it. */
  veil: [[0, 1], [0.86, 1], [0.95, 0], [1, 0]],
  glare: [[0, 0], [0.78, 0], [0.9, 0.9], [0.915, 0.86], [0.975, 0.12], [1, 0]],
} satisfies Record<string, Track>;

type Door = Record<keyof typeof TRACKS, number> & {
  t: number;
  /** How far the light has climbed the carving, 0..1: it follows the typing. */
  charge: number;
};
const NAMES = Object.keys(TRACKS) as (keyof typeof TRACKS)[];
export const door = { t: 0, charge: 0 } as Door;

/** The doors part a little by themselves the moment the last letter lands. */
let nudge = 0;

export function setDoor(story: number, delta: number) {
  door.t = shareOf(THRESHOLD, story);
  for (const name of NAMES) door[name] = ease(TRACKS[name], door.t);
  const here = smooth(0.1, 0.2, door.t);
  const pace = 1 - Math.exp(-delta * 2.2);
  // Scrolling on without waiting for the words opens them just the same.
  const charge = Math.max(typing.share, smooth(0.5, 0.66, door.t)) * here;
  door.charge += (charge - door.charge) * pace;
  nudge += ((typing.share >= 1 ? here : 0) - nudge) * (1 - Math.exp(-delta * 0.9));
  door.open = Math.max(door.open, nudge * 0.3);
  door.light += nudge * 0.25 * (1 - smooth(0.7, 0.9, door.t));
  if (CALM) door.glare *= 0.45;
}
setDoor(0, 0);

/** The doors' angle, and half the width of the gap between them, in world units. */
export const LEAF = 6.24;
export const swing = () => door.open * 1.62;
export const gap = () => LEAF * (1 - Math.cos(Math.min(swing(), Math.PI / 2))) + door.leak;

// prettier-ignore
const WAY: Key[] = [
  [0.17, [0, 1.95, 9], [0, 11.4, -60]],
  [0.56, [0, 1.85, -6], [0, 10.6, -60]],
  [0.7, [0, 2.2, -19], [0, 10.4, -62]],
  [0.84, [0, 3.2, -43], [0, 8, -80]],
  [0.92, [0, 3.4, -58.5], [-0.6, 5.6, -92]],
];
const [PROLOGUE_END, ARCHIVE_START] = [THRESHOLD.from, THRESHOLD.to];
export const doorCamera = cameraPath(
  THRESHOLD,
  WAY,
  { story: PROLOGUE_END, pace: PROLOGUE },
  { story: ARCHIVE_START, pace: ARCHIVE },
);
