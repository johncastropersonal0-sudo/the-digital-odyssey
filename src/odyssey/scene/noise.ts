import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from "three";

const TEXELS = 256;

/** Repeating texture made once in memory: cracks in red, soft clouds in green. */
function crackTexture() {
  const cells = 9;
  const random = (i: number) => {
    const n = Math.sin(i * 78.233 + 11.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const wrap = (i: number, n: number) => ((i % n) + n) % n;
  const cloud = (x: number, y: number, n: number, seed: number) => {
    const [ix, iy] = [Math.floor(x * n), Math.floor(y * n)];
    const [fx, fy] = [x * n - ix, y * n - iy];
    const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
    const at = (a: number, b: number) => random(wrap(a, n) + wrap(b, n) * n + seed);
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
    return top + (bottom - top) * sy;
  };
  const data = new Uint8Array(TEXELS * TEXELS * 4);
  for (let py = 0; py < TEXELS; py++) {
    for (let px = 0; px < TEXELS; px++) {
      const [u, v] = [px / TEXELS, py / TEXELS];
      const clouds =
        cloud(u, v, 4, 1) * 0.5 + cloud(u, v, 8, 90) * 0.3 + cloud(u, v, 16, 400) * 0.2;
      const [x, y] = [(u + (clouds - 0.5) * 0.05) * cells, (v + (clouds - 0.5) * 0.05) * cells];
      const [cx, cy] = [Math.floor(x), Math.floor(y)];
      // Distance to the border between the two nearest cells gives a crack.
      let [first, second] = [9, 9];
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const id = wrap(cx + i, cells) + wrap(cy + j, cells) * cells;
          const dx = cx + i + random(id) - x;
          const dy = cy + j + random(id + 500) - y;
          const d = Math.hypot(dx, dy);
          if (d < first) [first, second] = [d, first];
          else if (d < second) second = d;
        }
      }
      const o = (py * TEXELS + px) * 4;
      data[o] = Math.min(255, (second - first) * 420);
      data[o + 1] = clouds * 255;
      data[o + 3] = 255;
    }
  }
  const texture = new DataTexture(data, TEXELS, TEXELS);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

let made: DataTexture | undefined;
/** The one noise texture that every light, flame and mist shader shares. */
export function noiseTexture() {
  made ??= crackTexture();
  return made;
}
