import {
  BoxGeometry,
  BufferAttribute,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  MeshStandardMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { LITE } from "./quality";
import { smooth } from "./track";

/**
 * The three times the gates pass through before the future. Each has its own dress for the gates
 * (`trim`) and its own land on both sides of the path (`land`). None of it copies a real building.
 */
export type Time = "edo" | "meiji" | "today";
export const TIMES: Time[] = ["edo", "meiji", "today"];

/** When one time gives way to the next, in shares of the Archive, and how long that takes. */
export const TURNS = [0.422, 0.462, 0.504];
const TURN = 0.012;

/** 0 Edo, 1 Meiji, 2 today, 3 the reclaimed future. The gates far ahead change first. */
export const eraAt = (a: number, far = 0) =>
  TURNS.reduce((sum, at) => sum + smooth(at, at + TURN, a + far * 0.008), 0);
/** How much of one time's land stands above the sea. */
export const landAt = (a: number, i: number) => {
  const from = i === 0 ? 0.352 : (TURNS[i - 1] ?? 0);
  const to = TURNS[i] ?? 1;
  return smooth(from, from + (i === 0 ? 0.034 : 0.016), a) * (1 - smooth(to - 0.004, to + 0.01, a));
};

type RGB = [number, number, number];
const rand = (i: number, k: number) => {
  const n = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

/** Collects coloured shapes into one mesh. `glow` makes a part shine; `pane` covers it with windows. */
function kit() {
  const list: BufferGeometry[] = [];
  const add = (shape: BufferGeometry, color: RGB, glow = 0, root?: RGB, pane = 0) => {
    const g = shape.index ? shape.toNonIndexed() : shape;
    if (g !== shape) shape.dispose();
    g.clearGroups();
    g.deleteAttribute("uv");
    const n = g.getAttribute("position").count;
    const fill = (size: number, value: number[]) => {
      const data = new Float32Array(n * size);
      for (let i = 0; i < n; i++) data.set(value, i * size);
      return new BufferAttribute(data, size);
    };
    g.setAttribute("color", fill(3, color));
    g.setAttribute("extra", fill(2, [glow, pane]));
    if (!root) g.computeBoundingBox();
    const middle = root ?? (g.boundingBox?.getCenter(new Vector3()).toArray() as RGB);
    g.setAttribute("root", fill(3, middle));
    list.push(g);
  };
  const done = () => {
    const one = mergeGeometries(list);
    list.forEach((g) => g.dispose());
    return one;
  };
  return { add, done };
}
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new BoxGeometry(w, h, d).translate(x, y, z);
const pole = (top: number, foot: number, h: number, x: number, y: number, z = 0, sides = 10) =>
  new CylinderGeometry(top, foot, h, sides).translate(x, y + h / 2, z);
/** A roof with four slopes. */
const roof = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).scale(w, h, d).translate(x, y + h / 2, z);
/** Wires hanging between points. */
const wire = (points: Vector3[], thick: number) => new TubeGeometry(new CatmullRomCurve3(points), points.length * 5, thick, 4);

const PAPER: RGB = [1, 0.5, 0.17];
const STRAW: RGB = [0.3, 0.17, 0.045];
const BRASS: RGB = [0.62, 0.27, 0.035];
const IRON: RGB = [0.018, 0.02, 0.022];
const STEEL: RGB = [0.5, 0.55, 0.6];

const TRIMS: Record<Time, () => BufferGeometry> = {
  // Straw rope with paper streamers, and paper lamps along the path.
  edo: () => {
    const { add, done } = kit();
    const sag = (x: number) => 6.3 - 0.5 * (1 - (x / 3.4) ** 2);
    for (const phase of [0, Math.PI]) {
      const steps = LITE ? 26 : 44;
      const strand = Array.from({ length: steps + 1 }, (_, i) => {
        const x = -3.4 + (6.8 * i) / steps;
        const turn = x * 5.4 + phase;
        const wide = 0.07 + 0.05 * (1 - (x / 3.4) ** 2);
        return new Vector3(x, sag(x) + Math.sin(turn) * wide, 0.12 + Math.cos(turn) * wide);
      });
      add(new TubeGeometry(new CatmullRomCurve3(strand), steps * 2, 0.095, 7), STRAW);
    }
    for (const x of [-2.5, -0.85, 0.85, 2.5]) {
      add(new ConeGeometry(0.1, 0.55, 8).translate(x, sag(x) - 0.34, 0.12), STRAW, 0, [x, sag(x), 0.12]);
    }
    for (const x of [-1.7, -0.02, 1.7]) {
      // One streamer: four slips of white paper, each a little to the side of the last.
      for (let i = 0; i < 4; i++) {
        add(box(0.13, 0.19, 0.015, x + (i % 2 ? 0.07 : -0.03), sag(x) - 0.22 - i * 0.16, 0.16), [0.72, 0.7, 0.64], 0.1, [x, sag(x), 0.16]);
      }
    }
    for (const side of [-1, 1]) {
      const x = side * 5.3;
      add(box(0.16, 3.2, 0.16, x, 0.4), [0.07, 0.045, 0.025]);
      add(box(0.62, 0.86, 0.62, x, 2.4), PAPER, 1.25);
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        add(box(0.06, 0.94, 0.06, x + dx * 0.31, 2.4, dz * 0.31), [0.05, 0.03, 0.02]);
      }
      add(roof(1.15, 0.42, 1.15, x, 2.84, 0), [0.06, 0.04, 0.025]);
    }
    return done();
  },
  // Brass on dark lacquer, and gas lamps on iron posts.
  meiji: () => {
    const { add, done } = kit();
    for (const side of [-1, 1]) {
      for (const [y, h] of [[1.15, 0.34], [5.7, 0.22], [7.3, 0.26]] as const) {
        add(new CylinderGeometry(0.47, 0.48, h, 18).translate(side * (3.5 + (3.7 - y) * 0.035), y, 0), BRASS, 0.12);
      }
      add(box(0.5, 0.74, 0.54, side * 4.42, 6.6), BRASS, 0.12);
      add(box(0.36, 1.06, 0.72, side * 5.55, 8.98), BRASS, 0.12);
      const x = side * 5.4;
      add(pole(0.06, 0.1, 4.2, x, -1), IRON);
      add(pole(0.17, 0.24, 0.7, x, -1), IRON);
      add(box(0.9, 0.05, 0.05, x, 2.85), IRON);
      add(new CylinderGeometry(0.3, 0.19, 0.66, 6).translate(x, 3.55, 0), [1, 0.62, 0.2], 1.7);
      add(new ConeGeometry(0.42, 0.34, 6).translate(x, 4.05, 0), IRON);
      add(new SphereGeometry(0.07, 8, 6).translate(x, 4.28, 0), BRASS, 0.12);
    }
    add(box(0.58, 0.58, 0.58, 0, 7.35), BRASS, 0.12);
    return done();
  },
  // A line of white light under the beam, handrails, and slim lamps.
  today: () => {
    const { add, done } = kit();
    add(box(6.4, 0.07, 0.16, 0, 6.25), [0.86, 0.95, 1], 2.2);
    for (const side of [-1, 1]) {
      add(box(0.07, 0.07, 6.4, side * 4.75, 1.05), STEEL);
      add(box(0.05, 0.05, 6.4, side * 4.75, 0.55), STEEL);
      add(pole(0.045, 0.045, 2.1, side * 4.75, -1), STEEL);
      const x = side * 6;
      add(pole(0.05, 0.08, 6.6, x, -1), STEEL);
      add(box(1.5, 0.07, 0.12, x - side * 0.7, 5.58), STEEL);
      add(box(0.8, 0.05, 0.2, x - side * 1.05, 5.52), [0.9, 0.96, 1], 1.8);
    }
    return done();
  },
};
export const trim = (time: Time) => TRIMS[time]();

const LANDS: Record<Time, () => BufferGeometry> = {
  // Thatched houses among pines, a pagoda, and mountains behind.
  edo: () => {
    const { add, done } = kit();
    const house = (x: number, z: number, s: number) => {
      add(box(8 * s, 2.7 * s, 6 * s, x, 0.6 * s, z), [0.045, 0.03, 0.02]);
      for (const dx of [-2.3, 0.2, 2.5]) add(box(1.4 * s, 1.25 * s, 0.1, x + dx * s, 0.7 * s, z + 3.05 * s), PAPER, 1.1);
      add(roof(11.4 * s, 5 * s, 9.2 * s, x, 1.8 * s, z), [0.05, 0.027, 0.011]);
      add(box(3.4 * s, 0.4 * s, 0.7 * s, x, 6.3 * s, z), [0.05, 0.035, 0.022]);
    };
    const pine = (x: number, z: number, s: number) => {
      add(pole(0.13 * s, 0.28 * s, 7 * s, x, -1, z, 6), [0.045, 0.03, 0.022]);
      for (let i = 0; i < 4; i++) {
        const r = (2.5 - i * 0.48) * s;
        add(new SphereGeometry(1, 9, 6).scale(r, 0.62 * s, r * 0.9).translate(x + (rand(i, x) - 0.5) * 1.5 * s, (2.9 + i * 1.25) * s, z), [0.016, 0.04, 0.03]);
      }
    };
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      const row = Math.floor(i / 2);
      house(side * (17 + row * 5.6 + rand(i, 1) * 4), -152 - row * 15 - rand(i, 2) * 6, 0.86 + rand(i, 3) * 0.3);
    }
    for (let i = 0; i < 22; i++) pine((i % 2 ? 1 : -1) * (12.5 + rand(i, 4) * 44), -148 - rand(i, 5) * 90, 0.8 + rand(i, 6) * 0.9);
    // The pagoda: five roofs, each smaller than the one below, and a mast.
    const [px, pz] = [-31, -196];
    for (let i = 0; i < 5; i++) {
      const [w, y] = [9.4 - i * 1.15, 1 + i * 5.1];
      add(box(w * 0.7, 3.4, w * 0.7, px, y + 0.5, pz), [0.12, 0.024, 0.014]);
      add(box(w * 0.3, 1.5, 0.1, px, y + 0.4, pz + w * 0.35 + 0.05), PAPER, 1.1);
      add(roof(w * 1.75, 2.3, w * 1.75, px, y + 2.1, pz), [0.035, 0.042, 0.05]);
    }
    add(pole(0.08, 0.2, 7.5, px, 27, pz, 6), [0.4, 0.27, 0.1]);
    for (let i = 0; i < 9; i++) {
      const h = 34 + rand(i, 7) * 46;
      add(new ConeGeometry(h * 1.25, h, 7).translate(-190 + i * 47 + rand(i, 8) * 20, h / 2 - 4, -345 - rand(i, 9) * 40), [0.05, 0.075, 0.11]);
    }
    return done();
  },
  // Brick halls with tall lit windows, a clock tower, chimneys, and telegraph wires.
  meiji: () => {
    const { add, done } = kit();
    const BRICK: RGB = [0.2, 0.036, 0.016];
    const STONE: RGB = [0.34, 0.24, 0.14];
    const LIT: RGB = [1, 0.5, 0.15];
    const hall = (side: number, x: number, z: number, long: number, h: number) => {
      const face = x - side * 6.05;
      add(box(12, h, long, x, h / 2 - 1, z), BRICK);
      for (const y of [1.2, h - 1.3]) add(box(12.3, 0.4, long + 0.3, x, y, z), STONE);
      add(new CylinderGeometry(0.01, 1, 1, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(7.4, 4, long + 0.6).translate(x, h - 0.2, z), [0.05, 0.05, 0.055]);
      const count = Math.floor(long / 4.6);
      for (let i = 0; i < count; i++) {
        const at = z - long / 2 + (i + 0.5) * (long / count);
        add(box(0.14, h * 0.42, 1.9, face, h * 0.42, at), LIT, 1.15);
        add(new CylinderGeometry(0.95, 0.95, 0.14, 16).rotateZ(Math.PI / 2).translate(face, h * 0.63, at), LIT, 1.15);
        add(box(0.2, h * 0.5, 0.12, face - side * 0.04, h * 0.45, at), STONE);
      }
      // The end that looks at the visitor.
      for (const dx of [-3.4, 0, 3.4]) {
        add(box(1.7, h * 0.4, 0.14, x + dx, h * 0.42, z + long / 2 + 0.05), LIT, 1.15);
        add(new CylinderGeometry(0.85, 0.85, 0.14, 16).rotateX(Math.PI / 2).translate(x + dx, h * 0.62, z + long / 2 + 0.05), LIT, 1.15);
      }
    };
    hall(-1, -24, -188, 52, 11);
    hall(1, 25, -178, 44, 9.5);
    hall(1, 44, -214, 40, 14);
    // The clock tower.
    const [cx, cz] = [-19.5, -157];
    add(box(5.4, 21, 5.4, cx, 9.5, cz), BRICK);
    for (const y of [4.4, 11.6, 19.6]) add(box(5.9, 0.5, 5.9, cx, y, cz), STONE);
    add(roof(6.8, 6.4, 6.8, cx, 20, cz), [0.04, 0.075, 0.07]);
    add(pole(0.05, 0.1, 2.6, cx, 26.2, cz, 6), BRASS);
    add(new CylinderGeometry(1.65, 1.65, 0.2, 32).rotateX(Math.PI / 2).translate(cx, 15.8, cz + 2.75), [1, 0.86, 0.62], 1.25);
    for (const [turn, long] of [[0.5, 1], [-1.9, 1.35]] as const) {
      add(new BoxGeometry(0.13, long, 0.08).translate(0, long / 2, 0).rotateZ(turn).translate(cx, 15.8, cz + 2.9), IRON);
    }
    for (const dx of [-1.3, 1.3]) add(box(0.9, 3, 0.12, cx + dx, 8, cz + 2.75), LIT, 1.15);
    // Chimneys and what they breathe out, drifting one way.
    for (const [x, z, h] of [[31, -160, 25], [54, -196, 34], [-46, -210, 31], [66, -228, 40]] as const) {
      add(pole(0.85, 1.6, h, x, -1, z, 14), BRICK);
      add(new CylinderGeometry(1.12, 1.02, 1, 14).translate(x, h - 1.2, z), STONE);
      for (let i = 0; i < 8; i++) {
        const r = 1.1 + i * 0.62;
        const shade = 0.13 + i * 0.022;
        add(new SphereGeometry(r, 9, 7).scale(1.35, 0.8, 1).translate(x + 1 + i * i * 0.36 + i * 0.8, h + 0.4 + i * 1.5, z), [shade * 1.25, shade * 0.86, shade * 0.6]);
      }
    }
    lines(add, 10.6, 16, 11, [0.045, 0.03, 0.022], 2);
    return done();
  },
  // Glass towers, concrete poles with their tangle of wires, and a railway on stilts.
  today: () => {
    const { add, done } = kit();
    const FACES: RGB[] = [[0.3, 0.42, 0.52], [0.62, 0.66, 0.7], [0.2, 0.33, 0.46], [0.74, 0.74, 0.72], [0.4, 0.5, 0.55]];
    const count = LITE ? 26 : 44;
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const far = i / count;
      const [w, d, h] = [7 + rand(i, 1) * 7, 7 + rand(i, 2) * 6, 15 + Math.pow(rand(i, 3), 1.5) * (22 + far * 46)];
      const [x, z] = [side * (21 + far * 88 + rand(i, 4) * 9), -166 - far * 118 - rand(i, 5) * 18];
      add(box(w, h, d, x, h / 2 - 1, z), FACES[i % FACES.length] ?? STEEL, 0, undefined, 1);
      add(box(w * 0.5, 1.6, d * 0.5, x, h - 0.4, z), [0.4, 0.42, 0.44]);
      if (i % 5 === 0) {
        // A lit board on the roof, colour only.
        const paint = ([[1, 0.16, 0.12], [0.1, 0.62, 1], [1, 0.82, 0.2]] as RGB[])[i % 3] ?? PAPER;
        add(box(w * 0.7, 2.6, 0.3, x, h + 1.6, z + d * 0.3), paint, 0.9);
      }
      if (rand(i, 6) > 0.72) {
        add(pole(0.08, 0.16, 8, x, h - 1, z, 5), STEEL);
        add(new SphereGeometry(0.3, 8, 6).translate(x, h + 7, z), [1, 0.1, 0.06], 3);
      }
    }
    // The railway: a long deck on piers, crossing behind the gates.
    add(box(260, 1.1, 5, 0, 10.4, -222), [0.56, 0.58, 0.6]);
    add(box(260, 1, 0.25, 0, 11.4, -219.6), [0.66, 0.68, 0.7]);
    for (let x = -120; x <= 120; x += 15) {
      if (Math.abs(x) > 8) add(box(1.8, 12, 3, x, 4.4, -222), [0.5, 0.52, 0.54]);
    }
    lines(add, 10.8, 20, 10, [0.42, 0.42, 0.41], 5);
    return done();
  },
};

/** Poles along both sides of the path, with wires from one to the next. */
function lines(add: ReturnType<typeof kit>["add"], x: number, step: number, h: number, color: RGB, arms: number) {
  const modern = arms > 2;
  for (const side of [-1, 1]) {
    const from = -134;
    const count = Math.ceil(124 / step);
    for (let i = 0; i <= count; i++) {
      const z = from - i * step;
      add(pole(0.12, 0.2, h + 1, side * x, -1, z, 8), color);
      for (let k = 0; k < Math.min(arms, 3); k++) add(box(2.5, 0.13, 0.13, side * x, h - 0.7 - k * 0.8, z), color);
      if (modern && i % 2 === 0) add(new CylinderGeometry(0.42, 0.42, 1.2, 12).translate(side * x + 0.6, h - 3.4, z), [0.5, 0.52, 0.53]);
    }
    for (let w = 0; w < (modern ? 6 : 4); w++) {
      const dx = [-1.1, 1.1, -0.45, 0.45, -1.1, 1.1][w] ?? 0;
      const y = h - 0.55 - Math.floor(w / 2) * 0.8;
      const points: Vector3[] = [];
      for (let i = 0; i < count; i++) {
        for (const [t, drop] of [[0, 0], [0.25, 0.5], [0.5, 0.68], [0.75, 0.5]] as const) {
          points.push(new Vector3(side * x + dx, y - drop, from - (i + t) * step));
        }
      }
      add(wire(points, 0.032), [0.02, 0.02, 0.022]);
    }
  }
}
export const land = (time: Time) => LANDS[time]();

/**
 * The paint for all of it. With `worn` it dresses the gates: each part grows out of its own middle
 * when its time comes and folds away again after it.
 */
export function eraPaint(worn?: number) {
  const skin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.94, envMapIntensity: 0.3 });
  skin.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec2 extra;
        attribute vec3 root;
        ${worn === undefined ? "" : "attribute float era;"}
        varying vec2 vExtra;
        varying vec3 vSpot, vSide;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vExtra = extra;
        vSpot = position;
        vSide = normal;
        ${
          worn === undefined
            ? ""
            : `float mine = 1.0 - smoothstep(0.1, 0.55, abs(era - ${worn.toFixed(1)}));
        // Lamps and rails beside the path sink into the sea; what is on the gate folds into itself.
        float beside = step(4.6, abs(root.x)) * step(root.y, ${worn === 1 ? "4.6" : "6.0"});
        // The paper streamers fold up just before the visitor walks under them.
        float near = mix(1.0, smoothstep(3.0, 8.0, -(modelViewMatrix * instanceMatrix * vec4(root, 1.0)).z), step(0.15, root.z) * ${worn === 0 ? "1.0" : "0.0"} * step(3.9, root.y));
        transformed = mix(root, position, mix(mine, 1.0, beside) * near);
        transformed.y -= (1.0 - mine) * beside * 9.0;`
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vExtra;\nvarying vec3 vSpot, vSide;")
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += vColor.rgb * vExtra.x;
        // Courses of thatch, tiles and brick: uneven bands that fade out with distance.
        vec3 course = vSpot * vec3(1.6, 5.2, 1.6);
        float rough = fract(sin(dot(floor(vec2(course.x + course.z + mod(floor(course.y), 2.0) * 0.5, course.y)), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= mix(1.0, 0.62 + 0.76 * rough, (1.0 - smoothstep(0.25, 0.9, fwidth(course.y))) * (1.0 - vExtra.y) * step(vExtra.x, 0.01));
        // Floors and windows of the towers. Far away they melt into one even tone.
        vec2 wall = abs(vSide.x) > 0.5 ? vSpot.zy : vSpot.xy;
        vec2 cell = wall / vec2(1.5, 2.2);
        vec2 f = abs(fract(cell) - 0.5);
        vec2 soft = fwidth(cell);
        float pane = (1.0 - smoothstep(0.38 - soft.x, 0.38 + soft.x, f.x)) * (1.0 - smoothstep(0.3 - soft.y, 0.3 + soft.y, f.y));
        pane = mix(pane, 0.45, smoothstep(0.35, 0.95, max(soft.x, soft.y))) * step(abs(vSide.y), 0.5) * vExtra.y;
        float own = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.13, 0.2) + own * vec3(0.05, 0.08, 0.1), pane * 0.85);
        // The sky in the glass.
        totalEmissiveRadiance += vec3(0.1, 0.2, 0.3) * pane * (0.35 + 0.65 * own);`,
      );
  };
  // Without this, materials that only differ in their time would share one program.
  skin.customProgramCacheKey = () => `era-${worn ?? "land"}`;
  return skin;
}
