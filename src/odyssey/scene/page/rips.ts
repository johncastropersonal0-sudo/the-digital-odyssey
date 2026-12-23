/** How the scrap is torn to pieces: in half, then the halves on top of each other again, five times. */
type P = [number, number];
export type Bit = {
  /** On which side of each rip this piece lies. */
  sides: number[];
  /** Each rip that made it: a point on it, and the direction across it. */
  rips: [number, number, number, number][];
  /** A number for each rip, so that no two torn edges are alike. */
  seeds: number[];
  /** The middle of the paper it was part of, before the first rip and after each. */
  middles: P[];
  /** Its own part of the scrap. */
  box: [number, number, number, number];
};

const WIDE = 8.4;
const TALL = 4.9;
export const RIPS = 5;
/** Where the first rip crosses the word, and the heavy full stop another one goes through. */
const THROUGH_WORD: P = [5.3, 2.75];

const luck = (n: number) => {
  const s = Math.sin(n * 53.3 + 9.7) * 43758.5453;
  return s - Math.floor(s);
};
const middle = (shape: P[]): P => {
  let [area, x, y] = [0, 0, 0];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length] ?? a;
    const c = a[0] * b[1] - b[0] * a[1];
    area += c;
    x += (a[0] + b[0]) * c;
    y += (a[1] + b[1]) * c;
  });
  return area ? [x / (3 * area), y / (3 * area)] : (shape[0] ?? [0, 0]);
};
/** The part of a shape on one side of a line. */
const cut = (shape: P[], [px, py, nx, ny]: [number, number, number, number], side: number): P[] => {
  const far = ([x, y]: P) => ((x - px) * nx + (y - py) * ny) * side;
  const out: P[] = [];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length] ?? a;
    const [da, db] = [far(a), far(b)];
    if (da >= 0) out.push(a);
    if (da * db < 0) {
      const k = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
    }
  });
  return out;
};

export function tearUp(stop: P): Bit[] {
  const bits: Bit[] = [];
  const go = (shape: P[], level: number, made: Omit<Bit, "box" | "middles">, middles: P[], id: number) => {
    const xs = shape.map((p) => p[0]);
    const ys = shape.map((p) => p[1]);
    const box: Bit["box"] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (level === RIPS) {
      bits.push({ ...made, middles, box });
      return;
    }
    const c = middle(shape);
    // Torn across the longer way, never quite straight, never quite in the middle.
    const upright = level === 0 || (level % 2 === 0 ? box[2] - box[0] > (box[3] - box[1]) * 0.8 : box[2] - box[0] > (box[3] - box[1]) * 1.5);
    const angle = (upright ? 0 : Math.PI / 2) + (luck(id * 3.1 + level) - 0.5) * (level ? 0.75 : 0.34);
    const [nx, ny] = [Math.cos(angle), Math.sin(angle)];
    let [px, py]: P = [c[0] + (luck(id * 7.7) - 0.5) * 0.35, c[1] + (luck(id * 9.1) - 0.5) * 0.3];
    if (level === 0) [px, py] = THROUGH_WORD;
    const [x0, y0, x1, y1] = box;
    if (level === 1 && stop[0] > x0 && stop[0] < x1 && stop[1] > y0 && stop[1] < y1) [px, py] = stop;
    const rip: [number, number, number, number] = [px, py, nx, ny];
    for (const side of [-1, 1]) {
      const part = cut(shape, rip, side);
      if (part.length < 3) continue;
      go(
        part,
        level + 1,
        { sides: [...made.sides, side], rips: [...made.rips, rip], seeds: [...made.seeds, 7 + luck(id * 1.7 + level) * 40] },
        [...middles, middle(part)],
        id * 2 + (side > 0 ? 1 : 0),
      );
    }
  };
  const whole: P[] = [[0.7, 0.6], [WIDE, 0.6], [WIDE, TALL], [0.7, TALL]];
  go(whole, 0, { sides: [], rips: [], seeds: [] }, [middle(whole)], 1);
  return bits;
}
