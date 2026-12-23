import { CanvasTexture, SRGBColorSpace } from "three";
import type { Skill } from "../content";
import { GLYPHS } from "./glyphs";

const SIZE = 256;
const DISC = 102;
const FONT = '500 52px "Odyssey Sans", system-ui, sans-serif';

const surface = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return { canvas, texture };
};

/** One skill as a round, glossy, full-colour badge. An official logo sits on it once there is one. */
export function badge(item: Skill) {
  const { canvas, texture } = surface(SIZE, SIZE);
  const mid = SIZE / 2;
  const [light, deep] = item.look;
  const draw = (logo?: HTMLImageElement) => {
    const g = canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, SIZE, SIZE);
    // Its own light, just past the edge.
    const halo = g.createRadialGradient(mid, mid, DISC * 0.9, mid, mid, mid);
    halo.addColorStop(0, `${light}99`);
    halo.addColorStop(1, `${light}00`);
    g.fillStyle = halo;
    g.fillRect(0, 0, SIZE, SIZE);

    const circle = (r: number) => {
      g.beginPath();
      g.arc(mid, mid, r, 0, Math.PI * 2);
    };
    const body = g.createLinearGradient(mid - DISC * 0.6, mid - DISC, mid + DISC * 0.6, mid + DISC);
    body.addColorStop(0, logo ? "#fffdf8" : light);
    body.addColorStop(1, logo ? "#e9e2d8" : deep);
    circle(DISC);
    g.fillStyle = body;
    g.fill();

    if (logo) {
      const room = DISC * 1.12;
      const fit = Math.min(room / logo.width, room / logo.height);
      const [w, h] = [logo.width * fit, logo.height * fit];
      g.drawImage(logo, mid - w / 2, mid - h / 2, w, h);
    } else {
      const wide = DISC * 1.16;
      g.save();
      g.translate(mid - wide / 2, mid - wide / 2);
      g.scale(wide / 24, wide / 24);
      const path = new Path2D(GLYPHS[item.icon]);
      g.lineCap = g.lineJoin = "round";
      g.shadowColor = "rgba(20, 8, 30, 0.45)";
      g.shadowBlur = 8;
      g.shadowOffsetY = 4;
      g.fillStyle = "rgba(255, 255, 255, 0.2)";
      g.fill(path);
      g.lineWidth = 1.9;
      g.strokeStyle = "#ffffff";
      g.stroke(path);
      g.restore();
      // The soft shine of a glass button.
      g.save();
      circle(DISC);
      g.clip();
      const shine = g.createLinearGradient(0, mid - DISC, 0, mid);
      shine.addColorStop(0, "rgba(255, 255, 255, 0.42)");
      shine.addColorStop(1, "rgba(255, 255, 255, 0)");
      g.fillStyle = shine;
      g.beginPath();
      g.ellipse(mid, mid - DISC * 0.62, DISC * 0.92, DISC * 0.6, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    circle(DISC - 3);
    g.lineWidth = 6;
    g.strokeStyle = "rgba(255, 255, 255, 0.55)";
    g.stroke();
    texture.needsUpdate = true;
  };
  draw();
  if (item.logo) {
    const logo = new Image();
    logo.onload = () => draw(logo);
    logo.src = item.logo;
  }
  return texture;
}

/** The name of a skill on dark glass, shown only when somebody asks for it. */
export function nameplate(item: Skill) {
  const measure = document.createElement("canvas").getContext("2d");
  if (measure) measure.font = FONT;
  const text = Math.ceil(measure?.measureText(item.name).width ?? item.name.length * 28);
  const [width, height] = [text + 84, 104];
  const { canvas, texture } = surface(width, height);
  const g = canvas.getContext("2d");
  if (g) {
    g.beginPath();
    // Older phones have no rounded rectangles; a square plate is fine there.
    if (g.roundRect) g.roundRect(5, 5, width - 10, height - 10, 47);
    else g.rect(5, 5, width - 10, height - 10);
    g.fillStyle = "rgba(14, 10, 19, 0.94)";
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = item.look[0];
    g.stroke();
    g.font = FONT;
    g.fillStyle = "#fff4e2";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(item.name, width / 2, height / 2 + 3);
  }
  return { texture, aspect: width / height };
}
