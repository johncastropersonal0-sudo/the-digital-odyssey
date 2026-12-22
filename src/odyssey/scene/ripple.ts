import { Vector4, type Texture } from "three";

/** What the water needs to know about the ripples: their heights and the patch of sea they cover. */
export const ripple = {
  uRipple: { value: null as Texture | null },
  /** Centre x and z, width of the patch in world units, and strength. */
  uPatch: { value: new Vector4(0, 0, 80, 0) },
};
