import { IcosahedronGeometry, type BufferGeometry } from "three";
import { projectUVs } from "./gateStone";

/** Smooth repeatable noise from a few crossed waves, enough to break up a shape. */
function rough(x: number, y: number, z: number, seed: number) {
  return (
    Math.sin(x * 2.1 + seed) * Math.cos(z * 1.9 - seed * 0.7) * 0.5 +
    Math.sin(y * 3.7 + x * 1.3 + seed * 1.9) * 0.28 +
    Math.sin(z * 6.1 + y * 4.3 + seed * 2.3) * Math.cos(x * 5.3) * 0.2 +
    Math.sin(x * 11.0 + z * 9.0 + y * 7.0 + seed) * 0.07
  );
}

/** A sea stack: upright, split by ledges, narrower at the top. One unit tall, standing on zero. */
export function seaRock(seed: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, 9);
  const at = g.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const bump = 1 + rough(x * 1.4, y * 1.4, z * 1.4, seed) * 0.42;
    // Layers of harder stone stand out as ledges.
    const layer = Math.floor((y + rough(x, y, z, seed + 4) * 0.16) * 5.5);
    const ledge = 1 + (((layer * 0.618 + seed * 0.37) % 1) - 0.5) * 0.17;
    const taper = 1 - Math.max(0, y) * 0.34;
    at.setXYZ(
      i,
      (x * bump * ledge * taper * 0.5) / 1.1,
      0.5 + (y * (1 + rough(x, z, y, seed + 9) * 0.2)) / 2,
      (z * bump * ledge * taper * 0.5) / 1.1,
    );
  }
  projectUVs(g, seed * 0.31);
  // Its texture is laid on at the size of the finished rock, about thirty units tall.
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 22, uv.getY(i) * 22);
  g.computeVertexNormals();
  // Neighbouring faces share their light, so the stone looks weathered and not cut.
  const normal = g.getAttribute("normal");
  const sums = new Map<string, [number, number, number]>();
  const key = (i: number) =>
    `${at.getX(i).toFixed(3)},${at.getY(i).toFixed(3)},${at.getZ(i).toFixed(3)}`;
  for (let i = 0; i < at.count; i++) {
    const sum = sums.get(key(i)) ?? [0, 0, 0];
    sum[0] += normal.getX(i);
    sum[1] += normal.getY(i);
    sum[2] += normal.getZ(i);
    sums.set(key(i), sum);
  }
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = sums.get(key(i)) ?? [0, 1, 0];
    const long = Math.hypot(x, y, z) || 1;
    normal.setXYZ(i, x / long, y / long, z / long);
  }
  return g;
}
