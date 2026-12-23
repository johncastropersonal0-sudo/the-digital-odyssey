import { DOUBTS } from "../../hand/doubts";
import { PAGE } from "../../progress";
import { curve, smooth } from "../track";
import { TALL, WIDE, type Spot } from "./layout";

/** The scene of the doubts, measured in screens of scrolling from its beginning. Works both ways. */
const view = () => window.innerWidth / Math.max(1, window.innerHeight);
export const PHONE = view() < 1;
const REGION: [number, number] = PHONE ? [14, 27] : [32, 18];
const SPOTS: Spot[] = PHONE ? TALL : WIDE;

const ratio = Math.min(2.6, Math.max(0.42, view()));
const own = REGION[0] / REGION[1];
/** The sheet, in lines: the part that is written on, and enough empty paper round it to fill this screen. */
export const SHEET: [number, number] =
  ratio > own ? [REGION[1] * ratio + 1, REGION[1] + 1] : [REGION[0] + 1, REGION[0] / ratio + 1];
/** On a wider or taller screen the doubts move apart and grow a little, so they always reach every edge. */
const spread: [number, number] = [(SHEET[0] - 1) / REGION[0], (SHEET[1] - 1) / REGION[1]];
const larger = 1 + (spread[0] - 1) * 0.45;
const shift: [number, number] = [(SHEET[0] - REGION[0]) / 2, (SHEET[1] - REGION[1]) / 2];
/** Lines of the page that fit the height of the screen when all of it is seen. */
export const FULL = SHEET[1] - 1;

/** Size of the scrap in the corner, against the size it is drawn at. */
export const SCRAP = PHONE ? 0.86 : 0.8;
/** The last doubt: where it starts on the scrap, and how large it is. */
export const UGLY = { x: 1.75, y: 3, size: 0.62 };

export type Beat = {
  text: string;
  hand: (typeof DOUBTS)[number]["hand"];
  how: (typeof DOUBTS)[number]["how"];
  red: boolean;
  /** Number of the doubt in the whole list. */
  n: number;
  at: [number, number];
  size: number;
  turn: number;
  star: boolean;
  /** Writing begins, writing ends, the piece is in front of the visitor, it leaves, it lands. */
  write: number;
  done: number;
  near: number;
  leave: number;
  land: number;
};

const ARRIVE = 1.2;
/** The few doubts that fly up to be read one by one. The others pile up around them. */
const STARS = [0, 1, 2, 3, 13, 16, 19, 32];
let d = ARRIVE + 0.1;
export const BEATS: Beat[] = [];
let pause: [number, number] = [0, 0];
SPOTS.forEach(([n, x, y, size, turn], i) => {
  const doubt = DOUBTS[n];
  if (!doubt) return;
  const k = Math.min(1, Math.max(0, (n - 3) / 14));
  const star = STARS.includes(n);
  const long = 0.5 - 0.16 * k;
  // When the page is nearly full, one line stays free for the visitor.
  if (i === SPOTS.length - 3) {
    pause = [d + 0.2, d + 1.05];
    d += 1.15;
  }
  const write = d;
  const done = write + long;
  const near = done + (star ? 0.17 : 0.1);
  const leave = near + (star ? 0.24 : 0.02);
  BEATS.push({
    text: doubt.text,
    hand: doubt.hand,
    how: doubt.how,
    red: Boolean(doubt.red),
    n,
    at: [x * spread[0] + 0.5, y * spread[1] + 0.5],
    size: size * larger,
    turn,
    star,
    write,
    done,
    near,
    leave,
    land: leave + 0.1,
  });
  d += n < 4 ? 0.68 : star ? 0.3 : 0.17 - 0.07 * k;
});
const last = BEATS[BEATS.length - 1]?.land ?? d;

/** Every moment of the scene, in screens. */
export const AT = (() => {
  const quiet = last + 0.6;
  const written = quiet + 0.7;
  const stop = written + 0.25;
  const held = stop + 1.25;
  const ripped = held + 0.6;
  const gone = ripped + 0.6;
  const burn = gone - 0.25;
  const burned = burn + 1.05;
  const ember = burned + 0.2;
  const said = ember + 0.6;
  const gold = said + 0.5;
  const full = gold + 0.35;
  const apart = full + 0.8;
  return { arrive: ARRIVE, visitor: pause, last, quiet, written, stop, held, ripped, gone, burn, burned, ember, said, gold, full, apart, end: apart + 0.7 };
})();

/** Where the visitor's own doubt goes, in lines of the page. */
export const LINE: { x: number; y: number; wide: number; size: number } = PHONE
  ? { x: shift[0] + 1, y: 22 * spread[1] + 0.5, wide: 12, size: 0.6 }
  : { x: 1.5, y: 17 * spread[1] + 0.5, wide: 7.4, size: 0.46 };

/** The story's progress as screens into this scene. */
export const screensIn = (story: number) => ((story - PAGE.from) / (PAGE.to - PAGE.from)) * AT.end;
export const storyOf = (screens: number) => PAGE.from + (screens / AT.end) * (PAGE.to - PAGE.from);

const middle = (b: Beat, wide: number): [number, number] => [
  b.at[0] + (Math.cos(b.turn) * wide * b.size) / 2,
  b.at[1] + (Math.sin(b.turn) * wide * b.size) / 2,
];

/** The way of the eye over the page: close to the first words, then further away as they pile up. */
export function eyePath(widths: number[]) {
  const [w, h] = SHEET;
  const keys: [number, number, number, number][] = [];
  const add = (at: number, x: number, y: number, v: number) => {
    // Never look past the edge of the sheet.
    const [hx, hy] = [(v * view()) / 2 + 0.3, v / 2 + 0.3];
    keys.push([at, Math.min(w - hx, Math.max(hx, x)), Math.min(h - hy, Math.max(hy, y)), v]);
  };
  BEATS.forEach((b, i) => {
    if (i > 11) return;
    const wide = widths[i] ?? 8;
    const k = smooth(0, 1, i / 11);
    const least = Math.max(FULL * 0.46, (wide * b.size * 1.3) / view());
    const v = Math.min(FULL, least + (FULL - least) * k);
    const [x, y] = middle(b, wide);
    if (i === 0) add(AT.arrive - 0.15, x, y, v);
    add(b.write + (b.done - b.write) * 0.5, x, y, v);
  });
  add(BEATS[12]?.write ?? AT.last, w / 2, h / 2, FULL);
  // A moment to take all of it in.
  add(AT.last + 0.35, w / 2, h / 2, FULL);
  // The corner with the last doubt.
  const corner: [number, number] = [w - 4.1 * SCRAP, h - 2.35 * SCRAP];
  const close = Math.max(6.6 * SCRAP, (9.6 * SCRAP) / view());
  add(AT.quiet + 0.05, corner[0], corner[1], close * 1.25);
  add(AT.written, corner[0], corner[1], close * 1.16);
  add(AT.stop, corner[0], corner[1], close * 1.14);
  add(AT.held - 0.1, corner[0] + 0.5, corner[1], close * 0.92);
  add(AT.held + 0.2, corner[0], corner[1], close * 1.35);
  add(AT.gone, w / 2, h / 2, FULL);
  add(AT.end, w / 2, h / 2, FULL);
  const at = keys.map((key) => key[0]);
  return ([1, 2, 3] as const).map((axis) => curve(at, keys.map((key) => key[axis]), 0, 0));
}
