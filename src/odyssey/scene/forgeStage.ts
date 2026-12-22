import { FORGE } from "../journey";
import { ARCHIVE, FORGE_SPAN, SIGNAL, shareOf } from "../progress";
import { door, setDoor } from "./doorStage";
import { CALM } from "./quality";
import { setSignal, signal } from "./signalStage";
import { cameraPath, ease, smooth, type Key, type Track } from "./track";

/**
 * The Forge plays out in five stages over f = 0..1, driven only by scrolling: approach (to 0.15),
 * awakening (to 0.37), ignition (to 0.5), creation (to 0.73) and reveal.
 * The scene starts from daylight and hands its last darkness on to the Signal.
 */
// prettier-ignore
const TRACKS = {
  /** Daylight: sky, sun and reflections. Near darkness from 0.07. */
  sky: [[0, 1], [0.07, 0.035], [0.2, 0.03], [0.375, 0.025], [0.42, 0.035], [0.5, 0.02], [0.72, 0.03], [0.82, 0.14], [0.92, 0.2], [1, 0.2]],
  /** Brightness of the core. It holds its breath at 0.374, just before it goes. */
  core: [[0, 1.6], [0.065, 0.12], [0.125, 0.22], [0.2, 0.8], [0.315, 3], [0.35, 3.6], [0.374, 0.5], [0.41, 11], [0.49, 6], [0.53, 0.9], [0.62, 0.9], [0.7, 1.6], [1, 1.2]],
  /** Size of that core. The new world takes its place. */
  kernel: [[0, 1], [0.48, 1], [0.54, 0], [1, 0]],
  /** The lamp inside the astrolabe, which only reaches the nearest rocks. */
  lamp: [[0, 500], [0.065, 5], [0.125, 9], [0.2, 90], [0.335, 420], [0.374, 70], [0.415, 900], [0.48, 640], [0.53, 90], [0.62, 160], [0.7, 520], [0.8, 300], [1, 240]],
  /** The light that spills over the whole basin. */
  flood: [[0, 0], [0.125, 0], [0.18, 70], [0.27, 190], [0.35, 330], [0.374, 26], [0.415, 560], [0.48, 380], [0.53, 34], [0.62, 48], [0.7, 170], [0.8, 84], [0.92, 44], [1, 30]],
  /** Glow in the air round the core: strength, size and light shafts. */
  glow: [[0, 0], [0.04, 0.16], [0.085, 0.5], [0.15, 0.56], [0.335, 0.66], [0.374, 0.28], [0.412, 1.15], [0.48, 0.7], [0.53, 0.1], [0.6, 0.22], [0.69, 0.8], [0.75, 0.24], [0.84, 0.09], [1, 0.06]],
  reach: [[0, 14], [0.125, 20], [0.335, 74], [0.374, 26], [0.42, 190], [0.5, 140], [0.56, 44], [0.69, 84], [0.8, 60], [1, 50]],
  shafts: [[0, 0], [0.17, 0], [0.335, 0.5], [0.374, 0.1], [0.42, 1], [0.49, 0.6], [0.53, 0.05], [0.69, 0.55], [0.78, 0.1], [1, 0]],
  /** The floor and the pillars climbing out of the water; great rings swinging open, then sinking. */
  floor: [[0, 0], [0.1, 0], [0.29, 1], [1, 1]],
  rise: [[0, 0], [0.125, 0], [0.36, 1], [1, 1]],
  unfold: [[0, 0], [0.175, 0], [0.366, 1], [1, 1]],
  sink: [[0, 0], [0.66, 0], [0.77, 1], [1, 1]],
  /** Molten metal: how far it has run through the floor and up the pillars, and how hot it burns. */
  run: [[0, 0], [0.2, 0], [0.36, 0.3], [0.378, 0.32], [0.45, 1], [1, 1]],
  climb: [[0, 0], [0.21, 0], [0.36, 0.34], [0.378, 0.36], [0.43, 1], [1, 1]],
  heat: [[0, 0], [0.21, 0.5], [0.345, 1.1], [0.374, 0.35], [0.418, 3], [0.49, 1.7], [0.53, 0.3], [0.66, 0.34], [0.8, 0.24], [1, 0.12]],
  /** Molten veins racing over the water, and the shock wave at their edge. */
  spread: [[0, 0], [0.375, 0], [0.455, 1], [1, 1]],
  veins: [[0, 0], [0.375, 0], [0.395, 2.6], [0.48, 1.4], [0.53, 0.16], [0.8, 0.08], [1, 0]],
  /** Seconds since the explosion. The clock stops at 0.51 and every spark hangs in the air. */
  blast: [[0, 0], [0.377, 0], [0.437, 1.6], [0.51, 3], [1, 3]],
  streaks: [[0, 1], [0.49, 1], [0.545, 0], [1, 0]],
  sparks: [[0, 0], [0.17, 0], [0.335, 0.35], [0.374, 0.08], [0.412, 1], [0.47, 0.6], [0.5, 0], [1, 0]],
  /** The hush while time stands still; the sparks swirling together; the world they become. */
  hush: [[0, 0], [0.46, 0], [0.52, 1], [0.575, 1], [0.66, 0], [1, 0]],
  gather: [[0, 0], [0.55, 0], [0.7, 1], [1, 1]],
  birth: [[0, 0], [0.635, 0], [0.745, 1], [1, 1]],
  dust: [[0, 0], [0.39, 0], [0.45, 0.9], [0.52, 1.25], [0.68, 1.35], [0.76, 0.5], [0.85, 0], [1, 0]],
  embers: [[0, 0], [0.025, 0.2], [0.075, 1], [0.335, 1], [0.45, 0.5], [0.5, 0.1], [0.8, 0.25], [1, 0]],
  haze: [[0, 0], [0.22, 0], [0.345, 0.35], [0.374, 0.12], [0.412, 1], [0.48, 0.5], [0.51, 0], [1, 0]],
  bloom: [[0, 0.5], [0.2, 0.7], [0.374, 0.5], [0.412, 0.85], [0.5, 0.7], [0.55, 0.6], [0.69, 0.8], [0.78, 0.5], [1, 0.5]],
} satisfies Record<string, Track>;

type Stage = Record<keyof typeof TRACKS, number> & {
  /** Position inside the Forge, 0..1; 0 before it and 1 after it. */
  f: number;
  /** The first frames, behind the loader: everything is drawn once, so nothing loads mid-scene. */
  warming: boolean;
  /** Heat left in the floor and pillars. They glow again for the last look back. */
  embersLeft: number;
  /** The pillars still stand after the Forge, for the look back over the journey. */
  standing: boolean;
  /** The big set pieces are drawn. */
  live: boolean;
};

const NAMES = Object.keys(TRACKS) as (keyof typeof TRACKS)[];

export const stage = { f: 0, live: true, warming: true } as Stage;

/** Call once a frame, before anything that draws. Sets all three big scenes. */
export function setStage(story: number, warming: boolean, delta = 0) {
  setDoor(story, delta);
  setSignal(story, warming);
  stage.f = shareOf(FORGE_SPAN, story);
  stage.warming = warming;
  stage.live = warming || (stage.f > 0 && stage.f < 1);
  stage.standing = warming || stage.f > 0;
  for (const name of NAMES) stage[name] = ease(TRACKS[name], stage.f);
  if (CALM) {
    // No explosion and no shaking air: the light simply swells and settles.
    stage.blast = 0;
    stage.haze = 0;
    stage.sparks *= 0.25;
    stage.glow = Math.min(stage.glow, 0.7);
    stage.shafts *= 0.4;
  }
  if (stage.f <= 0) stage.sky = door.sky;
  if (signal.g > 0) {
    // The fires go out behind the visitor, until only one point of light is left.
    const left = 1 - smooth(0, 0.07, signal.g);
    for (const name of ["core", "lamp", "flood", "glow", "heat"] as const) stage[name] *= left;
    stage.sky = signal.sky;
    stage.bloom = signal.bloom;
  }
  stage.embersLeft = Math.max(stage.heat, 0.7 * smooth(0.6, 0.7, signal.g));
}
setStage(0, true);

export const PILLAR_COUNT = 12;
export const BASIN_RADIUS = 48;

/** Where pillar i stands round the core; the way in is between the first and the last. */
export const pillarAngle = (i: number) => ((i + 0.5) / PILLAR_COUNT) * Math.PI * 2;

/** How far pillar i has risen, 0..1. The two at the entrance lead, the far side follows. */
export function pillarRise(i: number) {
  const back = (1 - Math.cos(pillarAngle(i))) / 2;
  const k = Math.min(1, Math.max(0, stage.rise * 1.55 - back * 0.55));
  return k * k * (3 - 2 * k);
}

/** The great rings lie flat under the water, then lift and tip open round the core. */
export const GREAT_RINGS = [
  { radius: 25.5, tip: [0.42, 0.3], drift: 0.9 },
  { radius: 31, tip: [-0.6, 0.3], drift: -0.7 },
  { radius: 37, tip: [-1, -0.75], drift: 0.5 },
] as const;

/** Enough to take the widest ring, standing on edge, right under the water. */
const SINK_DEPTH = 56;

/** Height above the core's centre and Euler angles of a great ring. */
export function ringPose(i: number, open: number, sink: number, f: number) {
  const ring = GREAT_RINGS[i] ?? GREAT_RINGS[0];
  // Each ring starts a little after the one inside it.
  const k = Math.min(1, Math.max(0, open * 1.4 - i * 0.2));
  const e = k * k * (3 - 2 * k);
  const turn = (f - 0.5) * ring.drift;
  return {
    y: (-FORGE[1] - 4) * (1 - e) - SINK_DEPTH * sink,
    x: (Math.PI / 2) * (1 - e) + (ring.tip[0] + turn * 0.35) * e,
    yaw: (ring.tip[1] + turn) * e,
  };
}

/** The visitor's way through the Forge, in world units. It joins the main path before and after. */
// prettier-ignore
const SWEEP: Key[] = [
  [0.065, [-0.6, 4.1, -148], [0, 9.6, -210]],
  [0.11, [0, 3.6, -156], [0, 10.6, -210]],
  [0.155, [0.2, 3.5, -158.5], [0, 11, -210]],
  [0.24, [-5, 3.7, -167], [1, 25, -214]],
  [0.31, [-13, 4, -175], [2, 29, -216]],
  [0.366, [-19, 4.4, -181.5], [0, 13, -210]],
  [0.41, [-15.5, 6.5, -180.5], [0, 14, -210]],
  [0.452, [-3, 13.5, -183], [0, 13, -210]],
  [0.5, [13, 17.5, -181], [0, 11.5, -210]],
  [0.56, [22, 16.5, -184], [0, 11, -210]],
  [0.64, [27, 15.5, -193], [0, 11, -210]],
  [0.7, [23, 14, -197.5], [0, 11, -210]],
  [0.77, [17, 11.4, -199.5], [0, 11, -210]],
  [0.83, [15.4, 10.6, -201], [0, 11, -210]],
  [0.94, [14, 11.8, -207], [0, 11, -210]],
];
/** With reduced motion the visitor just moves in slowly, facing the core all the way. */
// prettier-ignore
const STRAIGHT: Key[] = [
  [0.2, [0, 4, -160], [0, 11, -210]],
  [0.5, [8, 10, -176], [0, 12, -210]],
  [0.77, [17, 11.4, -199.5], [0, 11, -210]],
  [0.94, [14, 11.8, -207], [0, 11, -210]],
];
export const forgeCamera = cameraPath(
  FORGE_SPAN,
  CALM ? STRAIGHT : SWEEP,
  { story: FORGE_SPAN.from, pace: ARCHIVE },
  { story: SIGNAL.from, pace: { ...FORGE_SPAN, screens: 26 }, gaze: FORGE },
);
