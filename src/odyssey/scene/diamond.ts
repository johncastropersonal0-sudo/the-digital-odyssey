import { Vector3 } from "three";
import { GATE_Z } from "../journey";
import { smooth } from "./track";

/** The diamond on the temple's keystone, in world units. */
export const GEM = { x: 0, y: 39, z: GATE_Z + 5.45, wide: 1.1, tall: 1.54, deep: 0.22 };
const NEAR = 0.78;
const FAR = new Vector3(0, 7.5, 34);
const start = new Vector3();

/** How close the view has to be for the diamond to fill a screen of this shape. */
export const filling = (aspect: number) => {
  const lens = Math.tan(((aspect < 1 ? 72 : 50) * Math.PI) / 360);
  return Math.min(1.6, (NEAR / (aspect / GEM.wide + 1 / GEM.tall)) * (1 / lens)) + GEM.deep;
};

/** Pulls back from the face of the diamond until the whole temple stands in view again. */
export function gemCamera(out: number, pos: Vector3, look: Vector3, aspect: number) {
  // A narrow screen has to stand further back to see the whole temple.
  FAR.z = aspect < 1 ? 52 : 34;
  const near = filling(aspect);
  start.set(GEM.x, GEM.y, GEM.z + near);
  const k = smooth(0.04, 0.96, out);
  // Distances multiply instead of adding, so the pull feels even from a hand's width to a mile.
  const whole = FAR.z - GEM.z;
  const far = near * Math.pow(whole / near, k);
  const share = (far - near) / (whole - near);
  pos.lerpVectors(start, FAR, share);
  look.set(0, GEM.y + (15 - GEM.y) * smooth(0.45, 1, k) * share, GEM.z - 1);
  look.y = Math.min(look.y, GEM.y);
}
