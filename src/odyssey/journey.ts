import { CatmullRomCurve3, Vector3 } from "three";

/** Camera keyframes, evenly spaced over scroll progress 0..1. */
const POS: [number, number, number][] = [
  [0, 2.2, 44],
  [0, 1.9, 20],
  [-2.5, 2.6, -18],
  [0, 3, -54],
  [4, 3.6, -78],
  [-4, 4, -100],
  [4, 4.4, -122],
  [-4, 4.8, -144],
  [0, 6, -174],
  [15, 9, -198],
  [13, 13, -218],
  [4, 17, -240],
  [0, 22, -264],
];

const LOOK: [number, number, number][] = [
  [0, 8, -60],
  [0, 9, -60],
  [0, 11, -60],
  [0, 5, -100],
  [-10, 4.6, -94],
  [10, 5, -116],
  [-10, 5.4, -138],
  [10, 5.8, -160],
  [0, 11, -210],
  [0, 11, -210],
  [-2, 11, -214],
  [0, 22, -320],
  [0, 38, -380],
];

const v = (p: [number, number, number]) => new Vector3(p[0], p[1], p[2]);

export const posCurve = new CatmullRomCurve3(POS.map(v), false, "catmullrom", 0.5);
export const lookCurve = new CatmullRomCurve3(LOOK.map(v), false, "catmullrom", 0.5);

/** Where each project panel stands, and where the camera views it from. */
export const PANEL_SPOTS = [4, 5, 6, 7].map((i) => ({
  position: LOOK[i] as [number, number, number],
  viewer: POS[i] as [number, number, number],
}));

export const GATE_Z = -60;
export const FORGE: [number, number, number] = [0, 11, -210];
export const BEACON: [number, number, number] = [0, 0, -380];

/** Rotation that puts the sky's sun straight ahead of the journey (-Z). */
export const SKY_ROTATION = 2.25;
export const SUN_DIR = new Vector3(0, 0.19, -0.98).normalize();

/** Shared scroll state: written by the scroll listener and the stepper. */
export const journey = { target: 0, current: 0, velocity: 0 };

export const SMOOTHING = 2.6;

type Listener = (progress: number) => void;
const listeners = new Set<Listener>();
export function onProgress(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function emitProgress(p: number) {
  listeners.forEach((fn) => fn(p));
}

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

/** 0..1 visibility of a caption shown between a and b, with soft edges. */
export function visibility(p: number, a: number, b: number, fade = 0.02) {
  const fin = a <= 0 ? 1 : (p - a) / fade;
  const fout = b >= 1 ? 1 : (b - p) / fade;
  return Math.max(0, Math.min(1, fin, fout));
}
