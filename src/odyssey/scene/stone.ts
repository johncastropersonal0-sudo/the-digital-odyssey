import { useMemo } from "react";
import { useTexture } from "@react-three/drei";
import {
  BoxGeometry,
  CylinderGeometry,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type BufferGeometry,
} from "three";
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

export function useStone() {
  const maps = useTexture({
    map: "/textures/rock_diff.jpg",
    normalMap: "/textures/rock_nor.jpg",
    roughnessMap: "/textures/rock_rough.jpg",
  });
  return useMemo(() => {
    for (const t of [maps.map, maps.normalMap, maps.roughnessMap]) {
      t.wrapS = t.wrapT = RepeatWrapping;
      t.anisotropy = 8;
      t.needsUpdate = true;
    }
    maps.map.colorSpace = SRGBColorSpace;
    return new MeshStandardMaterial({
      map: maps.map,
      normalMap: maps.normalMap,
      roughnessMap: maps.roughnessMap,
      roughness: 1,
      metalness: 0,
      color: "#b9b4ad",
      envMapIntensity: 1.1,
    });
  }, [maps]);
}

/** Runs a per-frame function from the one stepper. */
export function useTick(fn: (time: number, delta: number) => void) {
  useEffect(() => addTick(fn), [fn]);
}

export const AMBER = "#ffb45e";
