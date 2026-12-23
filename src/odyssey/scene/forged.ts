import {
  CanvasTexture,
  CircleGeometry,
  LatheGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Skill } from "../content";
import { GLYPHS } from "./glyphs";

/**
 * The pieces on the sphere of skills. All of them are the same thin disc of dark glass in a hairline
 * of metal, about two units across and facing +z. A skill has a fine drawing engraved in gold, a tool
 * has its name engraved in silver.
 */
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
 * How metal and glass look from every side, painted on a ball. The Forge is dark, and with this the
 * pieces catch the light without a single extra lamp.
 */
export function sheen(kind: "metal" | "glass") {
  const { g, texture } = canvas2d(256, 256);
  if (!g) return texture;
  const paint = (x: number, y: number, r0: number, r1: number, stops: [number, string][]) => {
    const wash = g.createRadialGradient(x, y, r0, x, y, r1);
    stops.forEach(([at, color]) => wash.addColorStop(at, color));
    g.fillStyle = wash;
    g.fillRect(0, 0, 256, 256);
  };
  if (kind === "metal") {
    const sky = g.createLinearGradient(40, 0, 200, 256);
    const steps: [number, string][] = [[0, "#ffffff"], [0.3, "#d8d4ce"], [0.5, "#6d665f"], [0.58, "#38322e"], [0.72, "#b9aea2"], [1, "#4a4038"]];
    steps.forEach(([at, color]) => sky.addColorStop(at, color));
    g.fillStyle = sky;
    g.fillRect(0, 0, 256, 256);
  } else {
    g.fillStyle = "#0b0810";
    g.fillRect(0, 0, 256, 256);
    // One wide, soft window of light across the face.
    const window2 = g.createLinearGradient(70, 60, 180, 190);
    window2.addColorStop(0, "rgba(150, 140, 185, 0.34)");
    window2.addColorStop(0.42, "rgba(90, 80, 120, 0.13)");
    window2.addColorStop(0.46, "rgba(60, 50, 85, 0.05)");
    window2.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = window2;
    g.fillRect(0, 0, 256, 256);
    // Its edge gathers the fire below and the night above.
    paint(128, 100, 84, 150, [[0, "rgba(255, 150, 70, 0)"], [1, "rgba(255, 158, 84, 0.85)"]]);
    paint(128, 160, 96, 172, [[0, "rgba(150, 175, 255, 0)"], [1, "rgba(150, 175, 255, 0.5)"]]);
  }
  texture.needsUpdate = true;
  return texture;
}

/** The rim: one fine wire, and a second one, finer still, just inside it. */
export function rim(): BufferGeometry {
  const wires = [new TorusGeometry(0.975, 0.021, 14, 128), new TorusGeometry(0.885, 0.0055, 8, 128).translate(0, 0, 0.05)];
  const one = mergeGeometries(wires);
  wires.forEach((wire) => wire.dispose());
  return one;
}

/** A lens, thin at the edge and barely thicker in the middle. */
export function lens(): BufferGeometry {
  const side = (sign: number) =>
    Array.from({ length: 17 }, (_, i) => {
      const r = (i / 16) * 0.965;
      return new Vector2(r, sign * (0.012 + 0.062 * Math.sqrt(1 - (r / 0.99) ** 2)));
    });
  // A lathe turns round y; the piece looks along z.
  return new LatheGeometry([...side(-1), ...side(1).reverse()], 96).rotateX(Math.PI / 2);
}

/** Where the engraving lies on the glass. */
export const face = () => new CircleGeometry(0.86, 64).translate(0, 0, 0.082);

const TITLE = (px: number) => `${px}px "Odyssey Title", Georgia, serif`;
const METAL = { gold: ["#fff3d6", "#e2b36c"], silver: ["#ffffff", "#b9c4d8"] } as const;
export const metalOf = (skill: Skill) => (skill.icon ? "gold" : "silver");

/** Splits a name into two lines of about the same length. */
function halves(name: string) {
  const words = name.split(" ");
  if (words.length < 3) return words;
  return [words.slice(0, 1).join(" "), words.slice(1).join(" ")];
}

/** What is engraved: a line drawing for a skill, with its name if there is `room`, and the name for a tool. */
export function engraving(skill: Skill, room: boolean) {
  const SIZE = 768;
  const { g, texture } = canvas2d(SIZE, SIZE);
  if (!g) return texture;
  const mid = SIZE / 2;
  const ink = g.createLinearGradient(0, mid - 190, 0, mid + 190);
  METAL[metalOf(skill)].forEach((color, i) => ink.addColorStop(i, color));
  g.fillStyle = g.strokeStyle = ink;

  // An official logo takes the place of the name once there is one.
  if (skill.logo) {
    const logo = new Image();
    logo.onload = () => {
      const fit = Math.min(400 / logo.width, 400 / logo.height);
      g.fillStyle = "#fbf7ef";
      g.fillRect(0, 0, SIZE, SIZE);
      g.drawImage(logo, mid - (logo.width * fit) / 2, mid - (logo.height * fit) / 2, logo.width * fit, logo.height * fit);
      texture.needsUpdate = true;
    };
    logo.src = skill.logo;
  } else if (skill.icon) {
    const wide = room ? 260 : 400;
    const names = room ? halves(skill.name) : [];
    g.save();
    g.translate(mid - wide / 2, (room ? 262 : mid) - wide / 2);
    g.scale(wide / 24, wide / 24);
    g.lineCap = g.lineJoin = "round";
    g.lineWidth = room ? 0.9 : 0.78;
    // The gradient above is measured in canvas pixels, so it is made again for the drawing's own scale.
    const own = g.createLinearGradient(0, 2, 0, 22);
    METAL.gold.forEach((color, i) => own.addColorStop(i, color));
    g.strokeStyle = own;
    g.stroke(new Path2D(GLYPHS[skill.icon]));
    g.restore();
    g.fillStyle = "#fff4e2";
    g.font = TITLE(100);
    const px = Math.min(104, (100 * 480) / Math.max(1, ...names.map((line) => g.measureText(line).width)));
    g.font = TITLE(px);
    g.textAlign = "center";
    g.textBaseline = "middle";
    names.forEach((line, i) => g.fillText(line, mid, 462 + i * 92));
  } else {
    const lines = skill.name.split(" ");
    g.font = TITLE(100);
    const widest = Math.max(...lines.map((line) => g.measureText(line).width));
    const px = Math.min(lines.length > 1 ? 150 : 200, (100 * (lines.length > 1 ? 430 : 590)) / widest);
    g.font = TITLE(px);
    g.textAlign = "center";
    g.textBaseline = "middle";
    lines.forEach((line, i) => g.fillText(line, mid, mid + (i - (lines.length - 1) / 2) * px * 0.98 + px * 0.03));
  }
  texture.needsUpdate = true;
  return texture;
}

/** A name on its own: the site's letters with nothing behind them but a soft shadow. */
export function caption(skill: Skill) {
  const PX = 74;
  const measure = document.createElement("canvas").getContext("2d");
  if (measure) measure.font = TITLE(PX);
  const text = Math.ceil(measure?.measureText(skill.name).width ?? skill.name.length * 34);
  const [width, height] = [text + 90, 128];
  const { g, texture } = canvas2d(width, height);
  if (g) {
    g.font = TITLE(PX);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#fff4e2";
    g.shadowColor = "rgba(8, 4, 10, 0.95)";
    // Three thin coats make one shadow that is dark at the letters and gone a little further out.
    for (const blur of [26, 14, 6]) {
      g.shadowBlur = blur;
      g.fillText(skill.name, width / 2, height / 2 + 2);
    }
  }
  return { texture, aspect: width / height };
}
