import { IcosahedronGeometry, type BufferGeometry } from "three";

/** A simple weathered rock, for when a scanned model cannot be loaded. */
export function standInRock(): BufferGeometry {
  const g = new IcosahedronGeometry(1, 12);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const bump =
      1 +
      0.18 * Math.sin(x * 5 + y * 3) +
      0.12 * Math.sin(z * 9 + x * 4) +
      0.06 * Math.sin(y * 17 + z * 13);
    p.setXYZ(i, x * bump, y * bump * 1.2, z * bump);
  }
  g.computeVertexNormals();
  return g;
}
