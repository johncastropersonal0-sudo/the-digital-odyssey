import { CanvasTexture, SRGBColorSpace } from "three";
import type { Craft } from "../content";
import { GLYPHS } from "./glyphs";

/** Regular weight on purpose: both fonts are bold already, and more would smear the first one. */
const FONT = '400 56px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
const HEIGHT = 128;
const ICON = 62;
/** Share of the picture's height that the plate itself covers. */
export const PLATE_FILL = (HEIGHT - 20) / HEIGHT;

/** An icon and a name on a dark glass plate, edged in its group's colour. */
export function plate(item: Craft, color: string) {
  const canvas = document.createElement("canvas");
  const measure = canvas.getContext("2d");
  if (measure) measure.font = FONT;
  const text = Math.ceil(measure?.measureText(item.name).width ?? item.name.length * 30);
  const width = 44 + ICON + 24 + text + 52;
  canvas.width = width;
  canvas.height = HEIGHT;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;

  const draw = (logo?: HTMLImageElement) => {
    const g = canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, width, HEIGHT);
    g.beginPath();
    // Older phones have no rounded rectangles; a square plate is fine there.
    if (g.roundRect) g.roundRect(6, 10, width - 12, HEIGHT - 20, 54);
    else g.rect(6, 10, width - 12, HEIGHT - 20);
    const glass = g.createLinearGradient(0, 10, 0, HEIGHT - 10);
    glass.addColorStop(0, "rgba(34, 26, 38, 0.94)");
    glass.addColorStop(1, "rgba(12, 9, 16, 0.94)");
    g.fillStyle = glass;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = color;
    g.stroke();
    if (logo) {
      const fit = Math.min(ICON / logo.width, ICON / logo.height);
      const [w, h] = [logo.width * fit, logo.height * fit];
      g.drawImage(logo, 44 + (ICON - w) / 2, (HEIGHT - h) / 2, w, h);
    } else {
      g.save();
      g.translate(44, (HEIGHT - ICON) / 2);
      g.scale(ICON / 24, ICON / 24);
      g.lineWidth = 1.7;
      g.lineCap = g.lineJoin = "round";
      g.strokeStyle = color;
      g.stroke(new Path2D(GLYPHS[item.icon]));
      g.restore();
    }
    g.font = FONT;
    g.fillStyle = "#fff4e2";
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText(item.name, 44 + ICON + 24, HEIGHT / 2 + 3);
    texture.needsUpdate = true;
  };
  draw();
  if (item.logo) {
    const logo = new Image();
    logo.onload = () => draw(logo);
    logo.src = item.logo;
  }
  return { texture, aspect: width / HEIGHT };
}
