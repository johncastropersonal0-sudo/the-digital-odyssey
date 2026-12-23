import { HAND, PATHS } from "./letters";

/** Who is holding the pen: the real hand, and the three stages in which it falls apart. */
export type Hand = "own" | "gloria" | "reenie" | "rock";
const FONT: Record<Hand | "patrick", string> = {
  own: "Odyssey Hand 1",
  patrick: "Odyssey Hand 1",
  gloria: "Odyssey Hand 2",
  reenie: "Odyssey Hand 3",
  rock: "Odyssey Hand 4",
};

/** Size of the font for a small letter of height 1, extra thickness, and how far the hand has lost its line. */
const LOOK: Record<Hand, { size: number; bold: number; tilt: number; slide: number; uneven: number }> = {
  own: { size: 1, bold: 0, tilt: 0, slide: 0, uneven: 0 },
  gloria: { size: 1.72, bold: 0, tilt: 0.075, slide: 0.055, uneven: 0.04 },
  reenie: { size: 3.5, bold: 0.028, tilt: 0.12, slide: 0.16, uneven: 0.13 },
  rock: { size: 1.55, bold: 0.012, tilt: 0.05, slide: 0.08, uneven: 0.05 },
};

export type Pen = {
  /** Units a second on a straight line, where 1 is the height of a small letter. */
  speed: number;
  /** Seconds the pen is off the paper between two strokes, and between two words. */
  lift: number;
  rest: number;
  /** Seconds of standing still before the word with this number. */
  pause?: Record<number, number>;
};
export const SLOW: Pen = { speed: 6.2, lift: 0.13, rest: 0.3 };
export const QUICK: Pen = { speed: 15, lift: 0.045, rest: 0.08 };

type Point = { x: number; y: number; r: number; t: number };
type Shape = { font: string; char: string; size: number; bold: number; x: number; y: number; turn: number };
export type Line = {
  strokes: Point[][];
  /** Letters of a font, whose real outline is shown along the strokes. */
  shapes: Shape[];
  width: number;
  /** Seconds the writing takes. */
  time: number;
};

const chance = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Puts a sentence on the line and works out when the pen is where. */
export function compose(text: string, hand: Hand, pen: Pen, seed = 1): Line {
  const look = LOOK[hand];
  const strokes: Point[][] = [];
  const shapes: Shape[] = [];
  const seen: Record<string, number> = {};
  let x = 0;
  let slide = 0;
  let t = 0;
  let word = 0;
  let at = { x: 0, y: 0 };
  [...text].forEach((char, i) => {
    if (char === " ") {
      word += 1;
      x += hand === "own" ? 1.0 : look.size * (hand === "reenie" ? 0.2 : 0.34);
      t += pen.rest + (pen.pause?.[word] ?? 0);
      return;
    }
    const luck = (k: number) => chance(i * 7.3 + k * 1.9 + seed * 13.7) - 0.5;
    let glyph;
    let scale;
    let drawn = false;
    let from = hand as Hand | "patrick";
    if (hand === "own" && HAND[char]) {
      // Written more than once on that sheet, so the same letter never comes out twice alike.
      const versions = [char, ...[2, 3, 4].map((n) => char + n)].filter((name) => HAND[name]);
      const n = (seen[char] = (seen[char] ?? -1) + 1);
      glyph = HAND[versions[n % versions.length] ?? char];
      scale = 1 / 100;
    } else {
      if (hand === "own") from = "patrick";
      glyph = PATHS[from]?.[char];
      scale = (hand === "own" ? 1.75 : look.size * (1 + luck(1) * 2 * look.uneven)) / 1000;
      drawn = hand !== "own";
    }
    if (!glyph) return;
    slide += luck(2) * look.slide * 1.6 + (hand === "gloria" ? 0.014 : 0);
    const turn = luck(3) * 2 * look.tilt;
    const y = slide + luck(4) * look.slide;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    if (drawn) shapes.push({ font: FONT[from], char, size: scale * 1000, bold: look.bold, x, y, turn });
    for (const flat of glyph.s) {
      const line: Point[] = [];
      for (let k = 0; k < flat.length; k += 3) {
        const [px, py] = [(flat[k] ?? 0) * scale, (flat[k + 1] ?? 0) * scale];
        line.push({ x: x + px * cos - py * sin, y: y + px * sin + py * cos, r: hand === "own" && from === "patrick" ? 0.1 : (flat[k + 2] ?? 0) * scale + look.bold / 2, t: 0 });
      }
      const first = line[0];
      if (!first) continue;
      const hop = Math.hypot(first.x - at.x, first.y - at.y);
      t += strokes.length ? pen.lift + Math.min(0.25, (hop / pen.speed) * 0.35) : 0;
      // A hand slows down in the bends and at both ends of a stroke, and runs along the straight parts.
      line.forEach((p, k) => {
        const [a, b] = [line[Math.max(0, k - 2)] ?? p, line[Math.min(line.length - 1, k + 2)] ?? p];
        const [u, v] = [Math.atan2(p.y - a.y, p.x - a.x), Math.atan2(b.y - p.y, b.x - p.x)];
        const bend = k > 0 && k < line.length - 1 ? Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) : 0;
        const ends = Math.min(1, 0.45 + 0.2 * Math.min(k, line.length - 1 - k));
        const before = line[k - 1];
        if (before) t += Math.hypot(p.x - before.x, p.y - before.y) / (pen.speed * ends * (1 / (1 + bend * 1.5)));
        p.t = t;
      });
      at = line[line.length - 1] ?? at;
      strokes.push(line);
    }
    x += glyph.w * scale + (hand === "own" ? (char === "'" ? 0.06 : 0.25 + luck(5) * 0.1) : 0);
  });
  return { strokes, shapes, width: x, time: t };
}

export type Ink = {
  /** For every point of the picture: how much ink ends up there, when the pen passes (seconds), how hard it presses, how close to the middle of the line it is. */
  data: Float32Array;
  width: number;
  height: number;
  /** The part of the paper it covers, in heights of a small letter: left, top, right, bottom. */
  box: [number, number, number, number];
  time: number;
};

/** Lays the ink of a line down once. Afterwards one number, the time, writes and unwrites it. */
export function bakeInk(line: Line, sharp: number): Ink {
  const points = line.strokes.flat();
  const pad = 0.6;
  const box: Ink["box"] = [
    Math.min(...points.map((p) => p.x - p.r)) - pad,
    Math.min(...points.map((p) => p.y - p.r)) - pad,
    Math.max(...points.map((p) => p.x + p.r)) + pad,
    Math.max(...points.map((p) => p.y + p.r)) + pad,
  ];
  const [left, top] = box;
  const width = Math.ceil((box[2] - left) * sharp);
  const height = Math.ceil((box[3] - top) * sharp);
  const data = new Float32Array(width * height * 4);
  const near = new Float32Array(width * height).fill(1e9);
  const strict = new Float32Array(width * height).fill(1e9);
  const loose = new Float32Array(width * height);
  const cover = new Float32Array(width * height);
  const press = new Float32Array(width * height);
  for (const stroke of line.strokes) {
    let run = 0;
    for (let k = 0; k < stroke.length; k++) {
      const a = stroke[k];
      const b = stroke[k + 1] ?? a;
      if (!a || !b) continue;
      const long = Math.hypot(b.x - a.x, b.y - a.y) * sharp;
      const steps = Math.max(1, Math.ceil(long));
      for (let s = 0; s < steps; s++) {
        const f = s / steps;
        const [x, y] = [(a.x + (b.x - a.x) * f - left) * sharp, (a.y + (b.y - a.y) * f - top) * sharp];
        const r = (a.r + (b.r - a.r) * f) * sharp;
        const t = a.t + (b.t - a.t) * f;
        run += long / steps;
        // The pen lands heavily and lifts off lightly.
        const force = Math.min(1, 0.72 + 0.28 * Math.exp(-run / (r * 3)) + 0.08 * Math.sin(run / (r * 5) + k * 0.1));
        const wide = r * 1.9 + 2;
        for (let v = Math.max(0, Math.floor(y - wide)); v <= Math.min(height - 1, y + wide); v++) {
          for (let u = Math.max(0, Math.floor(x - wide)); u <= Math.min(width - 1, x + wide); u++) {
            const d = Math.hypot(u - x, v - y);
            const i = v * width + u;
            const own = Math.min(1, Math.max(0, r - d + 0.5));
            if (own > (cover[i] ?? 0)) cover[i] = own;
            if (d < r * 1.12 + 0.7 && t < (strict[i] ?? 0)) strict[i] = t;
            if (d / r < (near[i] ?? 0)) {
              near[i] = d / r;
              loose[i] = t;
              press[i] = force;
            }
          }
        }
      }
    }
  }
  if (line.shapes.length) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    if (g) {
      g.lineJoin = "round";
      for (const one of line.shapes) {
        g.setTransform(1, 0, 0, 1, (one.x - left) * sharp, (one.y - top) * sharp);
        g.rotate(one.turn);
        g.font = `${one.size * sharp}px "${one.font}"`;
        g.fillText(one.char, 0, 0);
        g.lineWidth = one.bold * sharp;
        if (one.bold) g.strokeText(one.char, 0, 0);
      }
      const drawn = g.getImageData(0, 0, width, height).data;
      // Letters of a font show the font itself; letters of the real hand show their own trace.
      for (let i = 0; i < cover.length; i++) cover[i] = (drawn[i * 4 + 3] ?? 0) / 255;
    }
  }
  // Ink a little off the path (a spur, a blunt end) goes down together with the path beside it.
  for (let pass = 0; pass < 60; pass++) {
    let open = false;
    for (let i = 0; i < cover.length; i++) {
      if (!cover[i] || (near[i] ?? 0) < 1e8) continue;
      const beside = [i - 1, i + 1, i - width, i + width].find((k) => (near[k] ?? 1e9) < 1e8);
      if (beside === undefined) open = true;
      else {
        near[i] = near[beside] ?? 0;
        loose[i] = (strict[beside] ?? 1e9) < 1e8 ? (strict[beside] ?? 0) : (loose[beside] ?? 0);
        press[i] = press[beside] ?? 0;
      }
    }
    if (!open) break;
  }
  for (let i = 0; i < cover.length; i++) {
    const early = strict[i] ?? 1e9;
    data[i * 4] = cover[i] ?? 0;
    data[i * 4 + 1] = early < 1e8 ? early : (near[i] ?? 0) < 1e8 ? (loose[i] ?? 0) : 1e4;
    data[i * 4 + 2] = press[i] ?? 0;
    data[i * 4 + 3] = Math.max(0, 1 - (near[i] ?? 1));
  }
  return { data, width, height, box, time: line.time };
}
