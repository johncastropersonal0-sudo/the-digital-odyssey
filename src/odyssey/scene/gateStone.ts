import { BufferAttribute, type BufferGeometry, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { stoneObelisk } from "./stone";

const TILE = 7; // matches the rock scan's scale on the other stonework
const CHAMFER = 0.18;
const BASE = -3;

/** Lays the rock scan flat on each face, so it keeps its real size on every block. */
export function projectUVs(g: BufferGeometry, offset: number) {
  const pos = g.getAttribute("position");
  const uv = new Float32Array(pos.count * 2);
  const [a, b, c, n, e] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.subVectors(c, b).cross(e.subVectors(a, b));
    const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    [a, b, c].forEach((p, k) => {
      const u = x >= y && x >= z ? p.z : p.x;
      const v = y > x && y >= z ? p.z : p.y;
      uv.set([u / TILE + offset, v / TILE + offset * 0.6], (i + k) * 2);
    });
  }
  g.setAttribute("uv", new BufferAttribute(uv, 2));
}

/** Every stone of the gate as one mesh: many chamfered blocks, one draw call. */
export function gateStone(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  let laid = 0;
  /** A block given by its size, its centre in x and z, and the height of its underside. */
  const block = (w: number, h: number, d: number, x: number, y: number, z = 0) => {
    const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(CHAMFER, Math.min(w, h, d) * 0.2));
    g.translate(x, y + h / 2, z);
    projectUVs(g, (laid++ % 11) * 0.137);
    parts.push(g);
  };
  /** A small repeatable wobble, so the courses do not look machine cut. */
  const wobble = (i: number) => (Math.sin(i * 12.9898) * 0.5 + 0.5) * 0.3;

  for (const side of [-1, 1]) {
    const x = side * 10;
    // Stepped plinth
    block(10.4, 4.4, 12.4, x, BASE);
    block(9, 1.6, 11, x, 1.4);
    block(8, 1.2, 10, x, 3);
    // Shaft in ten courses, joints alternating
    for (let row = 0; row < 10; row++) {
      const y = 4.2 + row * 3;
      const inset = wobble(row * 2 + (side + 1));
      if (row % 2 === 0) {
        for (const half of [-1, 1]) block(3.44, 2.88, 9 - inset, x + half * 1.76, y);
      } else {
        block(7 - inset, 2.88, 9 - wobble(row + 7), x, y);
      }
    }
    // Capital
    block(8, 1.2, 10, x, 34.2);
    block(9.2, 1.6, 11.2, x, 35.4);
    // Raised frame on the face the visitor approaches
    for (const edge of [-1, 1]) block(0.55, 25.4, 0.7, x + edge * 2.3, 6.4, 4.55);
    block(5.15, 0.55, 0.7, x, 6.4, 4.55);
    block(5.15, 0.55, 0.7, x, 31.25, 4.55);
    // Buttresses stepping down to the water
    block(3.4, 24, 7, side * 15.2, BASE);
    block(4, 1.1, 7.8, side * 15.2, 21);
    block(2.8, 14, 5.4, side * 18.1, BASE);
    block(3.4, 0.9, 6, side * 18.1, 11);
  }

  // Beam of seven jointed stones, the keystone standing proud
  for (let i = -3; i <= 3; i++) {
    if (i !== 0) block(4.18, 2.6, 9.6, i * 4.25 + Math.sign(i) * 0.1, 37);
  }
  block(4.2, 4.2, 10.8, 0, 36.9);
  // Row of small teeth under the cornice
  for (let i = -9; i <= 9; i++) {
    if (Math.abs(i) > 1) block(0.95, 1, 10.6, i * 1.65, 39.6);
  }
  block(30.6, 1, 9.2, 0, 39.6);
  // Cornice and crown
  block(33, 1.5, 11.4, 0, 40.6);
  block(35.4, 1.2, 12.4, 0, 42.1);
  block(23, 2.4, 8, 0, 43.3);
  block(24.4, 0.6, 9, 0, 45.7);
  block(12, 1.6, 6.6, 0, 46.3);
  block(13.4, 0.6, 7.6, 0, 47.9);
  for (const side of [-1, 1]) {
    const finial = stoneObelisk(0.12, 1, 5).toNonIndexed();
    finial.translate(side * 15.8, 45.8, 0);
    projectUVs(finial, 0.3);
    finial.clearGroups();
    parts.push(finial);
    block(2.4, 0.9, 2.4, side * 15.8, 43.3);
  }

  for (const g of parts) g.clearGroups();
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}
