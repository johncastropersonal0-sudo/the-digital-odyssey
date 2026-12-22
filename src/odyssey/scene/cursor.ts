import { Vector2, Vector4 } from "three";
import { CALM } from "./quality";

/**
 * The pointer as every particle system sees it: x and y on screen (-1..1), how strongly it
 * pushes (it fades when the pointer rests), and the screen's aspect. One shared uniform.
 */
export const cursor = { value: new Vector4(0, 0, 0, 1) };
/** How fast the journey is being scrolled, softened; particles stream with it. */
export const rush = { value: 0 };

const last = new Vector2();
export function moveCursor(x: number, y: number, aspect: number, velocity: number, delta: number) {
  const v = cursor.value;
  const moved = Math.min(1, last.distanceTo({ x, y }) * 14);
  last.set(x, y);
  const k = 1 - Math.exp(-delta * 7);
  v.x += (x - v.x) * k;
  v.y += (y - v.y) * k;
  v.z += ((CALM ? 0 : 0.35 + 0.65 * moved) - v.z) * (1 - Math.exp(-delta * (moved > v.z ? 9 : 0.8)));
  v.w = aspect;
  rush.value += (Math.max(-1, Math.min(1, velocity * 9)) - rush.value) * (1 - Math.exp(-delta * 4));
}

/** Moves a projected point gently away from the pointer. */
export const SHY = /* glsl */ `
  uniform vec4 uCursor;
  vec4 shy(vec4 at, float much) {
    vec2 wide = vec2(uCursor.w, 1.0);
    vec2 away = (at.xy / max(at.w, 0.001) - uCursor.xy) * wide;
    float near = exp(-dot(away, away) * 11.0) * uCursor.z * much;
    at.xy += normalize(away + 0.0001) / wide * near * 0.13 * at.w;
    return at;
  }`;
