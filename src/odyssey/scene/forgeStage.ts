import { Vector3 } from "three";
import { FORGE, lookCurve, posCurve } from "../journey";
import { FORGE_PACE, FORGE_SPAN } from "../progress";
import { CALM } from "./quality";

/**
 * The Forge plays out in four stages over f = 0..1, driven only by scrolling:
 * approach (to 0.24), awakening (to 0.49), ignition (to 0.72) and reveal.
 * Each track lists [f, value] keys; the value eases from one key to the next. Tracks start and
 * end at the scene's resting look, so the chapters on either side are untouched.
 */
type Track = readonly (readonly [f: number, value: number])[];

// prettier-ignore
const TRACKS = {
  /** Daylight: sky, sun and reflections. Near darkness from 0.11. */
  sky: [[0, 1], [0.11, 0.035], [0.3, 0.03], [0.49, 0.025], [0.56, 0.035], [0.7, 0.05], [0.8, 0.16], [0.9, 0.24], [1, 1]],
  /** Brightness of the core. It holds its breath at 0.495, just before it goes. */
  core: [[0, 1.6], [0.1, 0.12], [0.2, 0.22], [0.3, 0.8], [0.42, 3], [0.465, 3.6], [0.497, 0.5], [0.54, 11], [0.66, 7], [0.79, 1.1], [0.92, 1.1], [1, 1.6]],
  /** The lamp inside the astrolabe, which only reaches the nearest rocks. */
  lamp: [[0, 500], [0.1, 5], [0.2, 9], [0.3, 90], [0.45, 420], [0.497, 70], [0.55, 900], [0.68, 640], [0.8, 260], [1, 500]],
  /** The light that spills over the whole basin. */
  flood: [[0, 0], [0.2, 0], [0.28, 70], [0.38, 190], [0.465, 330], [0.497, 26], [0.55, 560], [0.66, 380], [0.79, 88], [0.92, 40], [1, 0]],
  /** Glow in the air round the core: strength, size and light shafts. */
  glow: [[0, 0], [0.06, 0.16], [0.13, 0.5], [0.23, 0.56], [0.45, 0.66], [0.497, 0.28], [0.545, 1.15], [0.67, 0.66], [0.79, 0.13], [0.92, 0.08], [1, 0]],
  reach: [[0, 14], [0.2, 20], [0.45, 74], [0.497, 26], [0.555, 190], [0.7, 150], [0.82, 90], [1, 60]],
  shafts: [[0, 0], [0.26, 0], [0.45, 0.5], [0.497, 0.1], [0.56, 1], [0.68, 0.7], [0.8, 0.12], [1, 0]],
  /** Pillars climbing out of the water; great rings swinging open, then sinking to clear the view. */
  rise: [[0, 0], [0.2, 0], [0.47, 1], [0.9, 1], [1, 0]],
  unfold: [[0, 0], [0.27, 0], [0.485, 1], [1, 1]],
  sink: [[0, 0], [0.66, 0], [0.79, 1], [1, 1]],
  /** Molten metal: how far it has climbed the pillars, and how hot it burns. */
  climb: [[0, 0], [0.31, 0], [0.47, 0.34], [0.5, 0.36], [0.575, 1], [0.92, 1], [1, 1]],
  heat: [[0, 0], [0.31, 0.5], [0.46, 1.1], [0.497, 0.35], [0.55, 3], [0.66, 2], [0.79, 0.26], [0.92, 0.16], [1, 0]],
  /** Molten veins racing over the water, and the shock wave at their edge. */
  spread: [[0, 0], [0.497, 0], [0.6, 1], [1, 1]],
  veins: [[0, 0], [0.497, 0], [0.525, 2.6], [0.65, 1.5], [0.77, 0.16], [0.9, 0.06], [1, 0]],
  /** Seconds since the explosion, and how hard the core keeps throwing sparks. */
  blast: [[0, 0], [0.5, 0], [0.58, 1.6], [0.74, 5], [1, 5]],
  sparks: [[0, 0], [0.26, 0], [0.45, 0.35], [0.497, 0.08], [0.55, 1], [0.68, 0.7], [0.8, 0.06], [0.92, 0.03], [1, 0]],
  embers: [[0, 0], [0.04, 0.2], [0.12, 1], [0.45, 1], [0.6, 0.5], [0.8, 0.25], [1, 0]],
  haze: [[0, 0], [0.32, 0], [0.46, 0.35], [0.497, 0.12], [0.55, 1], [0.67, 0.6], [0.77, 0], [1, 0]],
  bloom: [[0, 0.5], [0.3, 0.7], [0.497, 0.5], [0.55, 0.85], [0.66, 0.7], [0.78, 0.5], [1, 0.5]],
} satisfies Record<string, Track>;

type Stage = Record<keyof typeof TRACKS, number> & {
  /** Position inside the Forge, 0..1; 0 before it and 1 after it. */
  f: number;
  /** The first frames, behind the loader: everything is drawn once, so nothing loads mid-scene. */
  warming: boolean;
  /** The big set pieces are drawn. */
  live: boolean;
};

function ease(keys: Track, f: number) {
  const next = keys.findIndex(([at]) => at > f);
  if (next < 0) return keys[keys.length - 1]?.[1] ?? 0;
  const [a, from] = keys[Math.max(0, next - 1)] ?? [0, 0];
  const [b, to] = keys[next] ?? [1, 0];
  const k = b > a ? Math.min(1, Math.max(0, (f - a) / (b - a))) : 1;
  return from + (to - from) * k * k * (3 - 2 * k);
}

const NAMES = Object.keys(TRACKS) as (keyof typeof TRACKS)[];

export const stage = { f: 0, live: true, warming: true } as Stage;

/** Call once a frame, before anything that draws the Forge. */
export function setStage(story: number, warming: boolean) {
  const f = (story - FORGE_SPAN.from) / (FORGE_SPAN.to - FORGE_SPAN.from);
  stage.f = Math.min(1, Math.max(0, f));
  stage.warming = warming;
  stage.live = warming || (stage.f > 0 && stage.f < 1);
  for (const name of NAMES) stage[name] = ease(TRACKS[name], stage.f);
  if (CALM) {
    // No explosion and no shaking air: the light simply swells and settles.
    stage.blast = 0;
    stage.haze = 0;
    stage.sparks *= 0.25;
    stage.glow = Math.min(stage.glow, 0.7);
    stage.shafts *= 0.4;
  }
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

type Key = [f: number, at: [number, number, number], look: [number, number, number]];

/** The visitor's way through the Forge, in world units. Both ends join the main path. */
const SWEEP: Key[] = [
  [0.1, [-0.6, 4.1, -148], [0, 9.6, -210]],
  [0.17, [0, 3.4, -156], [0, 10.6, -210]],
  [0.235, [0.2, 3.1, -158.5], [0, 11, -210]],
  [0.34, [-5, 2.9, -167], [1, 25, -214]],
  [0.42, [-14, 3, -175], [2, 29, -216]],
  [0.49, [-20.5, 3.4, -181.5], [0, 13, -210]],
  [0.545, [-17, 6, -174.5], [0, 14, -210]],
  [0.605, [0, 13.5, -172], [0, 15, -210]],
  [0.665, [17.5, 17.5, -178], [0, 12, -210]],
  [0.735, [21.5, 12.5, -189], [0, 11, -210]],
  [0.8, [15.6, 9.2, -198.4], [0, 11, -210]],
  [0.92, [14, 11.6, -212.5], [0, 11, -210]],
];
/** With reduced motion the visitor just moves in slowly, facing the core all the way. */
const STRAIGHT: Key[] = [
  [0.24, [0, 4, -160], [0, 11, -210]],
  [0.55, [8, 8, -174], [0, 13, -210]],
  [0.8, [15.6, 9.2, -198.4], [0, 11, -210]],
  [0.92, [14, 11.6, -212.5], [0, 11, -210]],
];

/**
 * A smooth curve through keys at uneven times that never overshoots, so a held shot really
 * holds. The first and last slopes match the main path's speed.
 */
function curve(ts: number[], vs: number[], first: number, last: number) {
  const n = ts.length;
  const at = (list: number[], i: number) => list[i] ?? 0;
  const rate = (i: number) => (at(vs, i + 1) - at(vs, i)) / (at(ts, i + 1) - at(ts, i));
  const slopes = vs.map((_, i) => {
    if (i === 0) return first;
    if (i === n - 1) return last;
    const [a, b] = [rate(i - 1), rate(i)];
    if (a * b <= 0) return 0;
    const [h0, h1] = [at(ts, i) - at(ts, i - 1), at(ts, i + 1) - at(ts, i)];
    const [w0, w1] = [2 * h1 + h0, h1 + 2 * h0];
    return (w0 + w1) / (w0 / a + w1 / b);
  });
  return (t: number) => {
    let i = 0;
    while (i < n - 2 && t > at(ts, i + 1)) i++;
    const h = at(ts, i + 1) - at(ts, i);
    const k = Math.min(1, Math.max(0, (t - at(ts, i)) / h));
    const [k2, k3] = [k * k, k * k * k];
    return (
      (2 * k3 - 3 * k2 + 1) * at(vs, i) +
      (k3 - 2 * k2 + k) * h * at(slopes, i) +
      (3 * k2 - 2 * k3) * at(vs, i + 1) +
      (k3 - k2) * h * at(slopes, i + 1)
    );
  };
}

function buildPath() {
  const { from, to } = FORGE_SPAN;
  const step = 0.002;
  const ends = [posCurve, lookCurve].map((main) => {
    const speed = (p: number) =>
      main
        .getPoint(p + step)
        .sub(main.getPoint(p - step))
        .multiplyScalar(((to - from) * FORGE_PACE) / (2 * step));
    return { a: main.getPoint(from), b: main.getPoint(to), va: speed(from), vb: speed(to) };
  });
  const keys = CALM ? STRAIGHT : SWEEP;
  const ts = [0, ...keys.map((k) => k[0]), 1];
  return ends.map(({ a, b, va, vb }, which) =>
    ([0, 1, 2] as const).map((axis) =>
      curve(
        ts,
        [
          a.getComponent(axis),
          ...keys.map((k) => (which === 0 ? k[1] : k[2])[axis]),
          b.getComponent(axis),
        ],
        va.getComponent(axis),
        vb.getComponent(axis),
      ),
    ),
  );
}
const path = buildPath();

/** Places the camera and its gaze for a point of the Forge sequence. */
export function forgeCamera(f: number, position: Vector3, look: Vector3) {
  [position, look].forEach((target, which) => {
    path[which]?.forEach((axis, i) => target.setComponent(i, axis(f)));
  });
}
