import { Vector3 } from "three";

/** Camera keyframes: the moment in the story, where the camera is, and what it looks at. */
const KEYS: [number, [number, number, number], [number, number, number]][] = [
  [0, [0, 2.5, 46], [0, 8.6, -60]],
  [0.05, [0, 2.2, 33], [0, 9.5, -60]],
  [0.09, [0, 1.95, 19], [0, 11, -60]],
  [0.16, [0, 2.2, -20], [0, 11, -60]],
  [0.3, [0, 4.4, -122], [0, 6.2, -180]],
  [0.43, [0, 4.6, -129], [0, 6.4, -190]],
  [0.56, [0, 4.8, -137], [0, 8.6, -210]],
  [0.7, [15, 9, -198], [0, 11, -210]],
  [0.86, [10.5, 14.2, -225], [0, 11, -210]],
  [1, [0, 20, -250], [0, 11, -300]],
];

const v = (p: [number, number, number]) => new Vector3(p[0], p[1], p[2]);

/** A gentle curve through keys that sit at their own moments. */
function through(which: 1 | 2) {
  return {
    getPoint(p: number, out = new Vector3()) {
      let i = KEYS.findIndex(([at]) => at > p);
      if (i < 0) i = KEYS.length - 1;
      i = Math.max(1, i);
      const key = (n: number) => KEYS[Math.min(KEYS.length - 1, Math.max(0, n))] ?? KEYS[0];
      const [a, b] = [key(i - 1), key(i)];
      const [before, after] = [key(i - 2), key(i + 1)];
      if (!a || !b || !before || !after) return out;
      const h = b[0] - a[0];
      const k = Math.min(1, Math.max(0, (p - a[0]) / h));
      const slope = (m: typeof a, n: typeof a) =>
        v(n[which]).sub(v(m[which])).multiplyScalar(h / Math.max(0.0001, n[0] - m[0]));
      const [k2, k3] = [k * k, k * k * k];
      return out
        .copy(v(a[which]).multiplyScalar(2 * k3 - 3 * k2 + 1))
        .addScaledVector(slope(before, b), k3 - 2 * k2 + k)
        .addScaledVector(v(b[which]), 3 * k2 - 2 * k3)
        .addScaledVector(slope(a, after), k3 - k2);
    },
  };
}
export const posCurve = through(1);
export const lookCurve = through(2);

export const GATE_Z = -60;
export const FORGE: [number, number, number] = [0, 11, -210];
export const BEACON: [number, number, number] = [0, 0, -380];

export { emitProgress, journey, onProgress, visibility } from "./progress";

export const SMOOTHING = 2.6;

type Tick = (time: number, delta: number) => void;
const ticks = new Set<Tick>();
export function addTick(fn: Tick) {
  ticks.add(fn);
  return () => {
    ticks.delete(fn);
  };
}
export function runTicks(time: number, delta: number) {
  ticks.forEach((fn) => fn(time, delta));
}
