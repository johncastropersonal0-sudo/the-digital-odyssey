import { useTexture } from "@react-three/drei";
import {
  BoxGeometry,
  CylinderGeometry,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type BufferGeometry,
} from "three";
import { asset } from "../asset";
import { addTick } from "../journey";
import { useEffect } from "react";

const TILE = 7; // world units covered by one repeat of the rock scan

/** A box whose texture keeps its real-world scale on every face. */
export function stoneBox(w: number, h: number, d: number): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  const uv = g.getAttribute("uv");
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let face = 0; face < 6; face++) {
    const dim = dims[face] ?? [1, 1];
    for (let i = face * 4; i < face * 4 + 4; i++) {
      uv.setXY(i, (uv.getX(i) * dim[0]) / TILE + face * 0.37, (uv.getY(i) * dim[1]) / TILE);
    }
  }
  uv.needsUpdate = true;
  return g;
}

/** A four-sided tapered obelisk shaft. */
export function stoneObelisk(top: number, bottom: number, h: number): BufferGeometry {
  const g = new CylinderGeometry(top, bottom, h, 4, 1);
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * bottom * 5.6) / TILE, (uv.getY(i) * h) / TILE);
  }
  uv.needsUpdate = true;
  g.rotateY(Math.PI / 4);
  return g;
}

/** One stone for everything built, so the graphics card prepares it once. */
let shared: MeshStandardMaterial | undefined;
export function useStone() {
  const { map, normalMap, roughnessMap } = useTexture({
    map: asset("/textures/rock_diff.webp"),
    normalMap: asset("/textures/rock_nor.webp"),
    roughnessMap: asset("/textures/rock_rough.webp"),
  });
  if (!shared) {
    for (const t of [map, normalMap, roughnessMap]) {
      t.wrapS = t.wrapT = RepeatWrapping;
      t.anisotropy = 8;
      t.needsUpdate = true;
    }
    map.colorSpace = SRGBColorSpace;
    shared = new MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap,
      roughness: 1,
      metalness: 0,
      color: "#b9b4ad",
      envMapIntensity: 1.1,
    });
  }
  return shared;
}

/** Runs a per-frame function from the one stepper. */
export function useTick(fn: (time: number, delta: number) => void) {
  useEffect(() => addTick(fn), [fn]);
}

export const AMBER = "#ffb45e";
