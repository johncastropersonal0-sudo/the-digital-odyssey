import {
  BoxGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Form, Skill } from "../content";

/**
 * Everything on the sphere of skills is made here, about two units across and facing +z: a coin with
 * its name in the site's own lettering for every tool, and a small object for every skill.
 */
export type Stuff = "gold" | "enamel" | "pale" | "glass";
export type Forged = Partial<Record<Stuff, BufferGeometry>>;

const canvas2d = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return { g: canvas.getContext("2d"), texture };
};

/**
 * How metal and enamel look from every side, painted on a ball. The Forge is dark, and with this the
 * pieces still shine as if a fire burned in front of them, without a single extra lamp.
 */
export function sheen(kind: "gold" | "enamel") {
  const { g, texture } = canvas2d(256, 256);
  if (!g) return texture;
  const paint = (x: number, y: number, r: number, stops: [number, string][]) => {
    const wash = g.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([at, color]) => wash.addColorStop(at, color));
    g.fillStyle = wash;
    g.fillRect(0, 0, 256, 256);
  };
  if (kind === "gold") {
    paint(98, 78, 215, [[0, "#fff3cf"], [0.16, "#fbd285"], [0.42, "#c98a3a"], [0.7, "#6e3b12"], [1, "#2b1206"]]);
    // The dark line of the horizon and the fire under it.
    const band = g.createLinearGradient(0, 118, 0, 214);
    band.addColorStop(0, "rgba(60, 26, 6, 0)");
    band.addColorStop(0.3, "rgba(60, 26, 6, 0.6)");
    band.addColorStop(0.55, "rgba(255, 150, 60, 0.55)");
    band.addColorStop(1, "rgba(120, 50, 10, 0)");
    g.fillStyle = band;
    g.fillRect(0, 0, 256, 256);
  } else {
    paint(118, 104, 170, [[0, "#ffffff"], [0.45, "#d6d6d6"], [0.75, "#7d7a80"], [1, "#2c2630"]]);
    paint(150, 236, 90, [[0, "rgba(255, 176, 96, 0.75)"], [1, "rgba(255, 150, 60, 0)"]]);
  }
  const flash = kind === "gold" ? "255, 232, 176" : "255, 255, 255";
  paint(82, 56, 32, [[0, `rgba(${flash}, 0.95)`], [0.5, `rgba(${flash}, 0.5)`], [1, `rgba(${flash}, 0)`]]);
  texture.needsUpdate = true;
  return texture;
}

const weld = (list: BufferGeometry[]) => {
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  flat.forEach((g) => g.clearGroups());
  const one = mergeGeometries(flat);
  [...list, ...flat].forEach((g) => g.dispose());
  return one;
};
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, turn = 0) =>
  new BoxGeometry(w, h, d).rotateZ(turn).translate(x, y, z);
const ball = (r: number, x: number, y: number, z: number) => new SphereGeometry(r, 28, 20).translate(x, y, z);
/** A flat round piece facing the visitor. */
const disc = (r: number, d: number, x = 0, y = 0, z = 0) =>
  new CylinderGeometry(r * 0.9, r, d, 28).rotateX(Math.PI / 2).translate(x, y, z);
const thick = (shape: Shape, depth: number, bevel: number) =>
  new ExtrudeGeometry(shape, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 20 })
    .translate(0, 0, -depth / 2);
const rounded = (w: number, h: number, r: number) => {
  const s = new Shape();
  const [x, y] = [w / 2, h / 2];
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r);
  s.quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
};
/** A straight rod between two points of the picture plane. */
const rod = (r: number, [ax, ay]: [number, number], [bx, by]: [number, number], z = 0) =>
  new CylinderGeometry(r, r, Math.hypot(bx - ax, by - ay), 12)
    .rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2)
    .translate((ax + bx) / 2, (ay + by) / 2, z);

/** A heavy coin: a beaded gold rim round a domed face of enamel. */
function coin(): Forged {
  const ring = [[0.79, -0.1], [0.82, -0.16], [0.95, -0.16], [1, -0.1], [1, 0.1], [0.95, 0.17], [0.83, 0.17], [0.79, 0.11], [0.79, -0.1]];
  const dome = Array.from({ length: 13 }, (_, i) => {
    const r = (i / 12) * 0.8;
    return new Vector2(r, 0.13 - 0.09 * (r / 0.8) ** 2);
  });
  const back = [[0, -0.12], [0.8, -0.12]];
  const points = (list: number[][]) => list.map(([x = 0, y = 0]) => new Vector2(x, y));
  // A lathe turns round y; the coin looks along z.
  const face = (p: Vector2[]) => new LatheGeometry(p, 72).rotateX(Math.PI / 2);
  return {
    gold: weld([
      face(points(ring)),
      face(points(back)),
      new TorusGeometry(0.735, 0.014, 8, 72).translate(0, 0, 0.055),
      ...Array.from({ length: 40 }, (_, i) => {
        const a = (i / 40) * Math.PI * 2;
        return new SphereGeometry(0.036, 8, 6).translate(Math.cos(a) * 0.89, Math.sin(a) * 0.89, 0.17);
      }),
    ]),
    enamel: face(dome.reverse()),
  };
}

const FORMS: Record<Form, () => Forged> = {
  gamepad: () => {
    const s = new Shape();
    s.moveTo(-0.42, 0.46).bezierCurveTo(-0.2, 0.52, 0.2, 0.52, 0.42, 0.46);
    s.bezierCurveTo(0.82, 0.5, 0.92, 0.1, 0.98, -0.34).bezierCurveTo(1.02, -0.72, 0.68, -0.74, 0.5, -0.42);
    s.bezierCurveTo(0.4, -0.24, 0.28, -0.22, 0, -0.22).bezierCurveTo(-0.28, -0.22, -0.4, -0.24, -0.5, -0.42);
    s.bezierCurveTo(-0.68, -0.74, -1.02, -0.72, -0.98, -0.34).bezierCurveTo(-0.92, 0.1, -0.82, 0.5, -0.42, 0.46);
    return {
      enamel: thick(s, 0.2, 0.12),
      gold: weld([
        box(0.36, 0.12, 0.1, -0.52, 0.16, 0.25),
        box(0.12, 0.36, 0.1, -0.52, 0.16, 0.25),
        disc(0.15, 0.12, -0.23, -0.06, 0.26),
        disc(0.15, 0.12, 0.23, -0.06, 0.26),
        new TorusGeometry(0.1, 0.022, 8, 28).translate(0, 0.24, 0.23),
      ]),
      pale: weld([[0.52, 0.32], [0.52, 0], [0.36, 0.16], [0.68, 0.16]].map(([x = 0, y = 0]) => disc(0.075, 0.12, x, y, 0.25))),
    };
  },
  book: () => {
    // Half a book from its side: the pages swell up beside the spine and lie flat at the edge.
    const leaf = new Shape();
    leaf.moveTo(0, 0).lineTo(0.92, 0).lineTo(0.92, 0.1).bezierCurveTo(0.7, 0.2, 0.3, 0.36, 0, 0.14);
    const pages = new ExtrudeGeometry(leaf, { depth: 1.22, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, -0.61);
    const other = pages.clone().rotateY(Math.PI);
    const lines = [-0.38, -0.2, -0.02, 0.16].flatMap((z, i) =>
      [-1, 1].map((side) => box(i === 3 ? 0.36 : 0.56, 0.02, 0.045, side * (i === 3 ? 0.4 : 0.5), 0.255, z, side * -0.2)),
    );
    const lay = (g: BufferGeometry) => g.rotateX(0.95).translate(0, -0.1, 0);
    return {
      pale: lay(weld([pages, other])),
      enamel: lay(weld([box(1.02, 0.07, 1.38, 0.51, -0.05), box(1.02, 0.07, 1.38, -0.51, -0.05)])),
      gold: lay(
        weld([
          ...lines,
          new CylinderGeometry(0.075, 0.075, 1.4, 16).rotateX(Math.PI / 2).translate(0, -0.05, 0),
          box(0.09, 0.02, 0.62, 0.06, 0.2, 0.52),
          ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(0.16, 0.1, 0.16, x * 0.96, -0.05, z * 0.62))),
        ]),
      ),
    };
  },
  lens: () => {
    const tip = (g: BufferGeometry) => g.rotateZ(Math.PI / 4).scale(0.94, 0.94, 0.94).translate(-0.34, 0.34, 0);
    return {
      gold: tip(
        weld([
          new TorusGeometry(0.6, 0.095, 18, 64),
          new CylinderGeometry(0.1, 0.1, 0.24, 20).translate(0, -0.78, 0),
          new CylinderGeometry(0.15, 0.15, 0.09, 24).translate(0, -0.9, 0),
          ball(0.13, 0, -1.6, 0),
        ]),
      ),
      enamel: tip(new CapsuleGeometry(0.125, 0.5, 8, 24).translate(0, -1.24, 0)),
      glass: tip(new SphereGeometry(0.6, 36, 18).scale(1, 1, 0.24)),
    };
  },
  links: () => {
    const nodes: [number, number, number][] = [[-0.68, -0.46, 0.27], [0.72, -0.3, 0.23], [0.12, 0.72, 0.29]];
    const heart: [number, number] = [0.02, -0.02];
    return {
      enamel: weld(nodes.map(([x, y, r]) => ball(r, x, y, 0))),
      pale: ball(0.2, heart[0], heart[1], 0),
      gold: weld([
        ...nodes.map(([x, y]) => rod(0.05, [x, y], heart)),
        ...nodes.map(([x, y], i) => rod(0.026, [x, y], [nodes[(i + 1) % 3]?.[0] ?? 0, nodes[(i + 1) % 3]?.[1] ?? 0])),
        ...nodes.map(([x, y, r], i) =>
          new TorusGeometry(r + 0.075, 0.026, 10, 48).rotateX(1.15).rotateZ(i * 1.1).translate(x, y, 0),
        ),
      ]),
    };
  },
  clapper: () => {
    const play = new Shape().moveTo(-0.17, 0.24).lineTo(0.27, 0).lineTo(-0.17, -0.24).lineTo(-0.17, 0.24);
    const stripe = (x: number) => {
      const s = new Shape().moveTo(-0.17, -0.105).lineTo(0.03, -0.105).lineTo(0.17, 0.105).lineTo(-0.03, 0.105).lineTo(-0.17, -0.105);
      return new ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: false }).translate(x, 0, -0.12);
    };
    const stripes = () => weld([-0.62, -0.2, 0.22, 0.64].map(stripe));
    const lift = (g: BufferGeometry) => g.translate(0.84, 0, 0).rotateZ(-0.32).translate(-0.84, 0.62, 0);
    return {
      enamel: weld([
        thick(rounded(1.6, 0.98, 0.08), 0.12, 0.04).translate(0, -0.3, 0),
        box(1.68, 0.21, 0.2, 0, 0.36),
        lift(box(1.68, 0.21, 0.2)),
      ]),
      pale: weld([stripes().translate(0, 0.36, 0), lift(stripes())]),
      gold: weld([
        thick(play, 0.06, 0.03).translate(-0.02, -0.32, 0.15),
        new TorusGeometry(0.37, 0.028, 10, 48).translate(0, -0.32, 0.12),
        disc(0.09, 0.34, -0.78, 0.48),
      ]),
    };
  },
  prompt: () => ({
    enamel: thick(rounded(1.66, 1.2, 0.18), 0.14, 0.05),
    gold: weld([
      box(1.5, 0.035, 0.05, 0, 0.36, 0.13),
      ...[-0.68, -0.52, -0.36].map((x) => ball(0.055, x, 0.5, 0.12)),
      ...frame(),
    ]),
    pale: weld([
      box(0.42, 0.115, 0.1, -0.41, 0.06, 0.15, -0.68),
      box(0.42, 0.115, 0.1, -0.41, -0.19, 0.15, 0.68),
      box(0.56, 0.115, 0.1, 0.2, -0.29, 0.15),
    ]),
  }),
};

/** A thin rail round the slab of the prompt. */
function frame() {
  const [x, y, r] = [0.88, 0.65, 0.032];
  return [
    rod(r, [-x + 0.18, y], [x - 0.18, y]),
    rod(r, [-x + 0.18, -y], [x - 0.18, -y]),
    rod(r, [-x, -y + 0.18], [-x, y - 0.18]),
    rod(r, [x, -y + 0.18], [x, y - 0.18]),
    ...([[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const).map(([sx, sy, q]) =>
      new TorusGeometry(0.18, r, 10, 14, Math.PI / 2).rotateZ((q * Math.PI) / 2).translate(sx * (x - 0.18), sy * (y - 0.18), 0),
    ),
  ];
}

export const forge = (skill: Skill): Forged => (skill.form ? FORMS[skill.form]() : coin());

/** How far each piece reaches down, so its name can sit right under it. */
export const FOOT: Record<Form | "coin", number> = {
  coin: 1.02,
  gamepad: 0.78,
  book: 0.72,
  lens: 0.8,
  links: 0.84,
  clapper: 0.88,
  prompt: 0.74,
};

/** Where the lettering lies on a coin. */
export const coinFace = () => new CircleGeometry(0.7, 48).translate(0, 0, 0.15);

/** The name of a tool, struck into its coin: pale gold letters between two small diamonds. */
export function lettering(skill: Skill) {
  const SIZE = 512;
  const { g, texture } = canvas2d(SIZE, SIZE);
  if (!g) return texture;
  const mid = SIZE / 2;
  // An official logo takes the place of the name once there is one.
  if (skill.logo) {
    const logo = new Image();
    logo.onload = () => {
      const fit = Math.min(330 / logo.width, 330 / logo.height);
      g.fillStyle = "#fffaf0";
      g.fillRect(0, 0, SIZE, SIZE);
      g.drawImage(logo, mid - (logo.width * fit) / 2, mid - (logo.height * fit) / 2, logo.width * fit, logo.height * fit);
      texture.needsUpdate = true;
    };
    logo.src = skill.logo;
    return texture;
  }
  const lines = skill.name.split(" ");
  const font = (px: number) => `${px}px "Odyssey Title", Georgia, serif`;
  g.font = font(100);
  const widest = Math.max(...lines.map((line) => g.measureText(line).width));
  const px = Math.min(lines.length > 1 ? 138 : 176, (100 * (lines.length > 1 ? 380 : 456)) / widest);
  g.font = font(px);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  const ink = g.createLinearGradient(0, mid - 150, 0, mid + 150);
  ink.addColorStop(0, "#fffdf2");
  ink.addColorStop(1, "#ffd993");
  const cut = (draw: () => void) => {
    g.save();
    g.shadowColor = "rgba(20, 6, 10, 0.85)";
    g.shadowBlur = 9;
    g.shadowOffsetY = 5;
    draw();
    g.restore();
    draw();
  };
  g.fillStyle = g.strokeStyle = ink;
  g.lineWidth = px * 0.035;
  const step = px * 0.92;
  lines.forEach((line, i) => {
    const y = mid + (i - (lines.length - 1) / 2) * step + px * 0.04;
    cut(() => {
      g.fillText(line, mid, y);
      g.strokeText(line, mid, y);
    });
  });
  const away = lines.length > 1 ? 212 : 132;
  for (const y of [mid - away, mid + away]) {
    cut(() => {
      g.beginPath();
      g.moveTo(mid, y - 17);
      g.lineTo(mid + 13, y);
      g.lineTo(mid, y + 17);
      g.lineTo(mid - 13, y);
      g.fill();
    });
  }
  texture.needsUpdate = true;
  return texture;
}

const SANS = '500 52px "Odyssey Sans", system-ui, sans-serif';
/** The name of a skill on dark glass. */
export function nameplate(skill: Skill) {
  const measure = document.createElement("canvas").getContext("2d");
  if (measure) measure.font = SANS;
  const text = Math.ceil(measure?.measureText(skill.name).width ?? skill.name.length * 28);
  const [width, height] = [text + 84, 104];
  const { g, texture } = canvas2d(width, height);
  if (g) {
    g.beginPath();
    // Older phones have no rounded rectangles; a square plate is fine there.
    if (g.roundRect) g.roundRect(5, 5, width - 10, height - 10, 47);
    else g.rect(5, 5, width - 10, height - 10);
    g.fillStyle = "rgba(14, 10, 19, 0.86)";
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = "rgba(255, 190, 110, 0.7)";
    g.stroke();
    g.font = SANS;
    g.fillStyle = "#fff4e2";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(skill.name, width / 2, height / 2 + 3);
  }
  return { texture, aspect: width / height };
}
