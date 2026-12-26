import { HAND, PATHS } from "./letters";

/** Who is holding the pen: the real hand, and the three stages in which it falls apart. */
export type Hand = "own" | "gloria" | "reenie" | "rock";
const FONT: Record<Hand | "patrick", string> = {
  own: "Odyssey Own Hand",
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

/** How a line is written, so that no two of them feel the same. */
export type How = "careful" | "rush" | "trail" | "stall" | "twice" | "fix" | "under" | "press";
export type Manner = {
  how?: How;
  /** 1 is slow and thinking, 3 is scribbling. */
  pace?: number;
  /** How far the hand has come apart, 0..2. */
  mess?: number;
  seed?: number;
};

type Point = { x: number; y: number; r: number; t: number };
type Stroke = { points: Point[]; /** Not part of a font's letter: scratches, lines, words gone over again. */ free: boolean };
type Shape = { font: string; char: string; size: number; bold: number; x: number; y: number; turn: number };
export type Line = {
  strokes: Stroke[];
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

/** Puts a sentence on the line and works out when the pen is where. 1 is the height of a small letter. */
export function compose(text: string, hand: Hand, { how = "careful", pace = 1, mess = 0, seed = 1 }: Manner = {}): Line {
  const base = LOOK[hand];
  // The real hand is shown as it is on the paper: nothing is bent, moved or made thicker.
  const loose = hand === "own" ? 0 : 1 + mess;
  const look =
    hand === "own" ? base : { ...base, tilt: base.tilt * loose, slide: base.slide * loose, uneven: base.uneven * loose };
  const speed = 6.2 * pace * (how === "rush" ? 1.7 : how === "press" ? 0.75 : 1);
  const lift = 0.13 / pace;
  const rest = 0.3 / pace;
  const strokes: Stroke[] = [];
  const shapes: Shape[] = [];
  const seen: Record<string, number> = {};
  const words: { from: number; to: number; x0: number; x1: number; letters: number }[] = [];
  let [x, slide, t] = [0, 0, 0];
  let at = { x: 0, y: 0 };
  let begun = { stroke: 0, x: 0, i: 0 };

  const put = (points: Point[], free: boolean, quick = 1) => {
    const first = points[0];
    if (!first) return;
    if (strokes.length) t += lift / quick + Math.min(0.25, (Math.hypot(first.x - at.x, first.y - at.y) / speed) * 0.35);
    // A hand slows down in the bends and at both ends of a stroke, and runs along the straight parts.
    points.forEach((p, k) => {
      const [a, b] = [points[Math.max(0, k - 2)] ?? p, points[Math.min(points.length - 1, k + 2)] ?? p];
      const [u, v] = [Math.atan2(p.y - a.y, p.x - a.x), Math.atan2(b.y - p.y, b.x - p.x)];
      const bend = k > 0 && k < points.length - 1 ? Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) : 0;
      const ends = Math.min(1, 0.45 + 0.2 * Math.min(k, points.length - 1 - k));
      const before = points[k - 1];
      if (before) t += (Math.hypot(p.x - before.x, p.y - before.y) * (1 + bend * 1.5)) / (speed * quick * ends);
      p.t = t;
    });
    at = points[points.length - 1] ?? at;
    strokes.push({ points, free });
  };
  const endWord = (i: number) => {
    if (strokes.length > begun.stroke) words.push({ from: begun.stroke, to: strokes.length, x0: begun.x, x1: x, letters: i - begun.i });
  };

  const letters = [...text];
  const solid = letters.map((c, i) => (/[a-zA-Z]/.test(c) ? i : -1)).filter((i) => i >= 0);
  const slip = how === "fix" ? (solid[Math.floor(solid.length * (0.35 + 0.3 * chance(seed * 3.1)))] ?? -1) : -1;
  const halt = how === "stall" || how === "careful" ? letters.lastIndexOf(" ", Math.floor(letters.length * 0.72)) : -1;

  const letter = (char: string, i: number, shrink: number) => {
    const luck = (k: number) => chance(i * 7.3 + k * 1.9 + seed * 13.7) - 0.5;
    let from: Hand | "patrick" = hand;
    let glyph;
    let ink = char;
    let scale = shrink * (1 + luck(1) * 2 * look.uneven);
    const trace = hand === "own";
    if (trace && HAND[char]) {
      // Written more than once on that sheet, so the same letter never comes out twice alike.
      const versions = [char, ...[2, 3, 4].map((n) => char + n)].filter((name) => HAND[name]);
      const n = (seen[char] = (seen[char] ?? -1) + 1);
      const name = versions[n % versions.length] ?? char;
      glyph = HAND[name];
      ink = name.length > 1 ? String.fromCharCode(0xe000 + char.charCodeAt(0) * 8 + Number(name[1])) : char;
      scale /= 100;
    } else {
      if (trace) from = "patrick";
      glyph = PATHS[from]?.[char];
      scale *= (trace ? 1.75 : look.size) / 1000;
    }
    if (!glyph) return 0;
    slide += luck(2) * look.slide * 1.6 + (hand === "gloria" ? 0.014 : 0) + (how === "trail" ? 0.03 : 0);
    const turn = luck(3) * 2 * look.tilt;
    const y = slide + luck(4) * look.slide;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const bold = (look.bold + (how === "press" && !trace ? 0.035 : 0)) * shrink;
    // His own letters are the ink from the photo itself: 5 units of that font are a hundredth of a small letter.
    shapes.push({ font: FONT[from], char: ink, size: from === "own" ? scale * 200 : scale * 1000, bold, x, y, turn });
    for (const flat of glyph.s) {
      const line: Point[] = [];
      for (let k = 0; k < flat.length; k += 3) {
        const [px, py] = [(flat[k] ?? 0) * scale, (flat[k + 1] ?? 0) * scale];
        const r = trace && from === "patrick" ? 0.1 * shrink : (flat[k + 2] ?? 0) * scale;
        line.push({ x: x + px * cos - py * sin, y: y + px * sin + py * cos, r: r + bold / 2, t: 0 });
      }
      put(line, false);
    }
    return glyph.w * scale + (trace ? (char === "'" ? 0.06 : 0.24) * shrink : luck(5) * 0.08 * loose);
  };

  letters.forEach((char, i) => {
    const shrink = how === "trail" ? 1.12 - 0.5 * (i / letters.length) ** 1.4 : 1;
    if (char === " ") {
      endWord(i);
      x += (hand === "own" ? 1.0 : look.size * (hand === "reenie" ? 0.27 : hand === "rock" ? 0.5 : 0.42)) * shrink;
      t += rest + (i === halt ? (how === "stall" ? 1.5 : 0.75) / pace : 0);
      begun = { stroke: strokes.length, x, i: i + 1 };
      return;
    }
    if (i === slip) {
      // The wrong letter first, then it is scratched out.
      const start = x;
      const wide = letter(char === "a" ? "o" : "a", i + 50, shrink) || letter("I", i + 50, shrink);
      x += wide;
      t += 0.22 / pace;
      const tall = hand === "rock" ? 1.9 : 1.05;
      const scratch: Point[] = [];
      for (let k = 0; k <= 9; k++) {
        const side = k % 2 ? 1 : 0;
        const [px, py] = [start - 0.12 + (wide + 0.2) * side, slide - tall + (tall + 0.05) * (k / 9)];
        const last = scratch[scratch.length - 1];
        for (let s = last ? 1 : 6; s <= 6; s++) {
          const f = s / 6;
          scratch.push({
            x: last ? last.x + (px - last.x) * f : px,
            y: (last ? last.y + (py - last.y) * f : py) + (chance(k * 5 + s + seed) - 0.5) * 0.05,
            r: 0.085,
            t: 0,
          });
        }
      }
      put(scratch, true, 2.2);
      t += 0.3 / pace;
      x += 0.12;
    }
    x += letter(char, i, shrink);
  });
  endWord(letters.length);

  if (how === "twice" || how === "under") {
    const word = [...words].sort((a, b) => b.letters - a.letters)[how === "twice" ? 0 : words.length > 2 ? 1 : 0];
    if (how === "twice" && word && hand !== "own") {
      // Over the same word again, and again, until it is black.
      t += 0.35 / pace;
      for (const shift of [0.05, -0.045]) {
        for (const { points } of strokes.slice(word.from, word.to)) {
          put(
            points.map((p, k) => ({ x: p.x + shift + (chance(k * 0.13 + seed) - 0.5) * 0.05, y: p.y - shift * 0.7, r: p.r * 1.05, t: 0 })),
            true,
            2,
          );
        }
      }
    }
    if (how === "under") {
      t += 0.25 / pace;
      const [a, b] = word && words.length > 2 ? [word.x0, word.x1] : [0, x];
      for (let n = 0; n < 3; n++) {
        const under: Point[] = [];
        const y = slide * 0.6 + 0.42 + n * 0.17 + (chance(seed + n) - 0.5) * 0.1;
        const [x0, x1] = [a - 0.2 + chance(seed * 2 + n) * 0.4, b + 0.2 - chance(seed * 5 + n) * 0.5];
        for (let k = 0; k <= 24; k++) {
          const f = n % 2 ? 1 - k / 24 : k / 24;
          under.push({ x: x0 + (x1 - x0) * f, y: y + Math.sin(f * 3.1 + n) * 0.07 - f * 0.1, r: 0.075 + 0.03 * Math.sin(f * 3), t: 0 });
        }
        put(under, true, 2.6);
      }
    }
  }
  return { strokes, shapes, width: x, time: t };
}

export type Ink = {
  /** For every point of the picture: how far it is from the ink (below 0: inside), when the pen passes, how hard it presses, how close to the middle of the line it is. */
  data: Float32Array;
  width: number;
  height: number;
  /** The part of the paper it covers, in heights of a small letter: left, top, right, bottom. */
  box: [number, number, number, number];
  time: number;
};

/** Distance to the nearest point that is set, exact and fast (Felzenszwalb and Huttenlocher). */
function* distances(grid: Float32Array, width: number, height: number): Generator<void, void> {
  const n = Math.max(width, height);
  const [f, z, v] = [new Float32Array(n), new Float32Array(n + 1), new Int32Array(n)];
  const pass = (start: number, step: number, length: number) => {
    for (let q = 0; q < length; q++) f[q] = grid[start + q * step] ?? 0;
    let k = 0;
    v[0] = 0;
    z[0] = -1e20;
    z[1] = 1e20;
    for (let q = 1; q < length; q++) {
      let s = 0;
      do {
        const r = v[k] ?? 0;
        s = ((f[q] ?? 0) + q * q - (f[r] ?? 0) - r * r) / (2 * q - 2 * r);
      } while (s <= (z[k] ?? 0) && --k > -1);
      v[++k] = q;
      z[k] = s;
      z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < length; q++) {
      while ((z[k + 1] ?? 0) < q) k++;
      const r = v[k] ?? 0;
      grid[start + q * step] = (f[r] ?? 0) + (q - r) * (q - r);
    }
  };
  for (let x = 0; x < width; x++) {
    pass(x, width, height);
    if (x % 16 === 0) yield;
  }
  for (let y = 0; y < height; y++) {
    pass(y * width, 1, width);
    if (y % 16 === 0) yield;
  }
}

/** Lays the ink of a line down in one go. */
export function bakeInk(line: Line, sharp: number, pad = 0.6): Ink {
  const work = baking(line, sharp, pad);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/**
 * Lays the ink of a line down once. Afterwards one number, the time, writes and unwrites it. It stops for
 * breath all the time, so that whoever asks can do it in small bites while pictures are being drawn.
 */
export function* baking(line: Line, sharp: number, pad = 0.6): Generator<void, Ink> {
  const points = line.strokes.flatMap((stroke) => stroke.points);
  const box: Ink["box"] = [
    Math.min(...points.map((p) => p.x - p.r)) - pad,
    Math.min(...points.map((p) => p.y - p.r)) - pad,
    Math.max(...points.map((p) => p.x + p.r)) + pad,
    Math.max(...points.map((p) => p.y + p.r)) + pad,
  ];
  const [left, top] = box;
  const width = Math.ceil((box[2] - left) * sharp);
  const height = Math.ceil((box[3] - top) * sharp);
  const size = width * height;
  const near = new Float32Array(size).fill(1e9);
  const strict = new Float32Array(size).fill(1e9);
  const late = new Float32Array(size);
  const cover = new Float32Array(size);
  const press = new Float32Array(size);
  for (const { points: stroke, free } of line.strokes) {
    let run = 0;
    for (let k = 0; k < stroke.length; k++) {
      const a = stroke[k];
      const b = stroke[k + 1] ?? a;
      if (!a || !b) continue;
      if (k % 3 === 0) yield;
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
        const wide = r * 1.5 + 2;
        for (let v = Math.max(0, Math.floor(y - wide)); v <= Math.min(height - 1, y + wide); v++) {
          for (let u = Math.max(0, Math.floor(x - wide)); u <= Math.min(width - 1, x + wide); u++) {
            const d = Math.hypot(u - x, v - y);
            const i = v * width + u;
            if (free) cover[i] = Math.max(cover[i] ?? 0, Math.min(1, Math.max(0, r - d + 0.5)));
            if (d < r * 1.12 + 0.7 && t < (strict[i] ?? 0)) strict[i] = t;
            if (d / r < (near[i] ?? 0)) {
              near[i] = d / r;
              late[i] = t;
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
      // Letters of a font show the font itself; letters of the real hand show their own trace.
      const drawn = g.getImageData(0, 0, width, height).data;
      for (let i = 0; i < size; i++) cover[i] = Math.max(cover[i] ?? 0, (drawn[i * 4 + 3] ?? 0) / 255);
    }
  }
  yield;
  const when = new Float32Array(size);
  for (let i = 0; i < size; i++) when[i] = (strict[i] ?? 0) < 1e8 ? (strict[i] ?? 0) : (near[i] ?? 0) < 1e8 ? (late[i] ?? 0) : -1;
  // Ink a little off the path (a spur, a blunt end) goes down together with the path beside it.
  let edge: number[] = [];
  for (let i = 0; i < size; i++) if ((when[i] ?? 0) >= 0) edge.push(i);
  for (let pass = 0; pass < 40 && edge.length; pass++) {
    const next: number[] = [];
    for (const i of edge) {
      for (const k of [i - 1, i + 1, i - width, i + width]) {
        if (k < 0 || k >= size || (when[k] ?? 0) >= 0 || (pass > 3 && !cover[k])) continue;
        when[k] = when[i] ?? 0;
        press[k] = press[i] ?? 0;
        next.push(k);
      }
    }
    edge = next;
    yield;
  }
  // How far every point is from the edge of the ink, with the soft edge taken into account.
  const [out, into] = [new Float32Array(size), new Float32Array(size)];
  for (let i = 0; i < size; i++) {
    const c = cover[i] ?? 0;
    const d = 0.5 - c;
    out[i] = c >= 0.999 ? 0 : c <= 0.001 ? 1e12 : Math.max(0, d) ** 2;
    into[i] = c >= 0.999 ? 1e12 : c <= 0.001 ? 0 : Math.max(0, -d) ** 2;
  }
  yield;
  yield* distances(out, width, height);
  yield* distances(into, width, height);
  const data = new Float32Array(size * 4);
  for (let i = 0; i < size; i++) {
    if (i % 60000 === 0) yield;
    data[i * 4] = (Math.sqrt(out[i] ?? 0) - Math.sqrt(into[i] ?? 0)) / sharp;
    data[i * 4 + 1] = (when[i] ?? 0) >= 0 ? (when[i] ?? 0) : line.time;
    data[i * 4 + 2] = press[i] ?? 0;
    data[i * 4 + 3] = Math.max(0, 1 - (near[i] ?? 1));
  }
  return { data, width, height, box, time: line.time };
}
