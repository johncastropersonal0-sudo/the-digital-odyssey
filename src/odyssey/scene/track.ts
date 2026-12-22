import { Vector3 } from "three";
import { lookCurve, posCurve } from "../journey";
import type { Span } from "../progress";

/** [when, value] keys over a scene's 0..1; the value eases from one key to the next. */
export type Track = readonly (readonly [at: number, value: number])[];

export function ease(keys: Track, x: number) {
  const next = keys.findIndex(([at]) => at > x);
  if (next < 0) return keys[keys.length - 1]?.[1] ?? 0;
  const [a, from] = keys[Math.max(0, next - 1)] ?? [0, 0];
  const [b, to] = keys[next] ?? [1, 0];
  const k = b > a ? Math.min(1, Math.max(0, (x - a) / (b - a))) : 1;
  return from + (to - from) * k * k * (3 - 2 * k);
}

/** 0 before `from`, 1 after `to`, with soft ends. */
export function smooth(from: number, to: number, x: number) {
  const k = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return k * k * (3 - 2 * k);
}

/** Camera keys: when, where it is, and what it looks at, in world units. */
export type Key = [at: number, from: [number, number, number], look: [number, number, number]];

/**
 * A smooth curve through keys at uneven times that never overshoots, so a held shot really
 * holds. The first and last slopes match whatever comes before and after.
 */
export function curve(ts: number[], vs: number[], first: number, last: number) {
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

/** Where a scene's camera path meets its neighbour, and the neighbour's scrolling pace. */
export type Join = {
  story: number;
  pace: Span;
  /** Holds the gaze on this point across the join, instead of following the main path. */
  gaze?: [number, number, number];
};

type End = { at: Vector3; slope: Vector3 };
const STEP = 0.002;

/**
 * A camera path through `keys` that leaves and rejoins the main path without a jolt. An end
 * without a neighbour simply comes to rest on its last key.
 */
export function cameraPath(span: Span, keys: Key[], start: Join | null, finish: Join | null) {
  const ts = [...(start ? [0] : []), ...keys.map((k) => k[0]), ...(finish ? [1] : [])];
  const axes = [posCurve, lookCurve].map((main, which) => {
    const end = (join: Join | null): End | null => {
      if (!join) return null;
      const { story, pace, gaze } = join;
      if (gaze && which === 1) return { at: new Vector3(...gaze), slope: new Vector3() };
      const perScreen = (pace.to - pace.from) / pace.screens;
      const slope = main
        .getPoint(story + STEP)
        .sub(main.getPoint(story - STEP))
        .multiplyScalar((perScreen * span.screens) / (2 * STEP));
      return { at: main.getPoint(story), slope };
    };
    const [a, b] = [end(start), end(finish)];
    return ([0, 1, 2] as const).map((axis) =>
      curve(
        ts,
        [
          ...(a ? [a.at.getComponent(axis)] : []),
          ...keys.map((k) => (which === 0 ? k[1] : k[2])[axis]),
          ...(b ? [b.at.getComponent(axis)] : []),
        ],
        a?.slope.getComponent(axis) ?? 0,
        b?.slope.getComponent(axis) ?? 0,
      ),
    );
  });
  /** Places the camera and its gaze for a point of the scene. */
  return (x: number, position: Vector3, look: Vector3) => {
    [position, look].forEach((target, which) => {
      axes[which]?.forEach((axis, i) => target.setComponent(i, axis(x)));
    });
  };
}
