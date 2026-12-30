import { Vector3 } from "three";
import { FORGE } from "../journey";
import { CROSSING, FORGE_SPAN, shareOf } from "../progress";
import { CALM } from "./quality";
import { cameraPath, curve, ease, smooth, type Key, type Track } from "./track";

type Spot = [number, number, number];
/** One place in the sky for every project, and the last one for whatever comes next. */
export const WORLDS: [Spot, Spot, Spot] = [
  [-9.5, 640.6, -420],
  [9.5, 700.6, -540],
  [-9.5, 760.6, -660],
];
export const NEXT: Spot = [0, 812, -790];

/**
 * The Crossing over c = 0..1: the new world lifts off from the Forge (to 0.2), three unfinished
 * worlds go by (to 0.76), light joins them all (to 0.88), and the unlit one waits at the end.
 */
// prettier-ignore
const TRACKS = {
  sky: [[0, 0.2], [0.07, 0.16], [0.2, 0], [1, 0]],
  /** Fire under the world as it climbs. */
  thrust: [[0, 0], [0.015, 0.2], [0.05, 1], [0.2, 1], [0.3, 0.35], [0.8, 0.3], [0.9, 0]],
  /** The line of light: 1 when it has reached the second world, 2 the third, 3 the last. */
  join: [[0, 0], [0.42, 0], [0.54, 1], [0.7, 2], [0.84, 3], [1, 3]],
  worlds: [[0, 0], [0.14, 0], [0.24, 1], [1, 1]],
  /** The unlit world closing down to a point. */
  close: [[0, 0], [0.93, 0], [1, 1]],
} satisfies Record<string, Track>;

type Cross = Record<keyof typeof TRACKS, number> & { c: number; live: boolean };
const NAMES = Object.keys(TRACKS) as (keyof typeof TRACKS)[];
export const cross = { c: 0 } as Cross;
/** Soft CD's early picture: 0 as it was, 1 as it is today. And where it hangs on the screen (-1..1), and how high. */
export const early = { turned: 0, x: 0, y: 0, high: 0 };
/** Where the travelling world is now, and how large. */
export const planet = { at: new Vector3(...FORGE), size: 1 };

/**
 * The way of the travelling world. While pictures are up it keeps well to the side they are not on,
 * next to the unfinished world, and it only changes sides in the dark moments between them.
 */
const ASPECT = typeof window === "undefined" ? 16 / 9 : window.innerWidth / Math.max(1, window.innerHeight);
const beside = ([x, y, z]: Spot, side: number): Spot =>
  ASPECT < 1.15 ? [0, y + 9.4, z - 24] : [x * 0.35 + side * 23.5 * ASPECT, y + 16.5, z - 40];
// prettier-ignore
const FLIGHT: [number, Spot][] = [
  [0, FORGE], [0.03, [0, 14, -210]], [0.09, [0, 90, -216]], [0.2, [2, 474, -292]],
  [0.25, [-16, 634, -430]], [0.285, beside(WORLDS[0], -1)], [0.45, beside(WORLDS[0], -1)],
  [0.475, beside(WORLDS[1], 1)], [0.62, beside(WORLDS[1], 1)],
  [0.65, beside(WORLDS[2], -1)], [0.79, beside(WORLDS[2], -1)],
  [0.84, [3, 808, -772]], [0.9, NEXT], [1, NEXT],
];
const route = ([0, 1, 2] as const).map((axis) =>
  curve(
    FLIGHT.map(([at]) => at),
    FLIGHT.map(([, spot]) => spot[axis]),
    0,
    0,
  ),
);

export function setCross(story: number) {
  cross.c = shareOf(CROSSING, story);
  cross.live = cross.c > 0 && cross.c < 1;
  for (const name of NAMES) cross[name] = ease(TRACKS[name], cross.c);
  route.forEach((axis, i) => planet.at.setComponent(i, axis(cross.c)));
  planet.size = (1 + 0.5 * smooth(0.02, 0.2, cross.c)) * (1 - smooth(0.84, 0.9, cross.c));
}
setCross(0);

const [W1, W2, W3] = WORLDS;
/** The camera's place in front of a world: a little below and close enough to read it. */
const facing = ([x, y, z]: Spot, back: number): Spot => [x * 0.35, y - 1.1, z + back];
// prettier-ignore
const CHASE: Key[] = [
  [0.03, [9, 11, -190], [0, 15, -210]],
  [0.09, [7, 58, -182], [0, 88, -216]],
  [0.2, [5, 458, -252], [2, 476, -300]],
  [0.27, facing(W1, 46), [0, 646, -430]],
  [0.33, facing(W1, 30), [0, 640, -420]],
  [0.41, facing(W1, 26), [0, 640, -420]],
  [0.5, facing(W2, 30), [0, 700, -540]],
  [0.57, facing(W2, 26), [0, 700, -540]],
  [0.665, facing(W3, 30), [0, 760, -660]],
  [0.74, facing(W3, 26), [0, 760, -660]],
  [0.8, [-236, 772, -604], [0, 727, -604]],
  [0.855, [-226, 780, -612], [0, 727, -612]],
  [0.92, [0, 812, -760], NEXT],
  [1, [0, 812, -760], NEXT],
];
// prettier-ignore
const GLIDE: Key[] = [
  [0.27, facing(W1, 30), [0, 640, -420]],
  [0.41, facing(W1, 26), [0, 640, -420]],
  [0.5, facing(W2, 30), [0, 700, -540]],
  [0.57, facing(W2, 26), [0, 700, -540]],
  [0.665, facing(W3, 30), [0, 760, -660]],
  [0.74, facing(W3, 26), [0, 760, -660]],
  [0.92, [0, 812, -760], NEXT],
  [1, [0, 812, -760], NEXT],
];
export const crossCamera = cameraPath(
  CROSSING,
  CALM ? GLIDE : CHASE,
  { story: CROSSING.from, pace: { ...FORGE_SPAN, screens: 26 }, gaze: FORGE },
  null,
);
