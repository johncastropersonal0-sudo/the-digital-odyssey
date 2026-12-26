import { BufferAttribute, BufferGeometry, MeshStandardMaterial, type Shape, type Vector2 } from "three";

/** Points round the mound, from its back edge over the top to its front edge. */
const ROUND = 8;
const STEP = 0.014;
/** How much of an edge has to look up before snow stays on it. */
const HOLDS = 0.42;

/** A small, smooth, repeatable unevenness. */
const lump = (s: number) => 0.5 + 0.25 * Math.sin(s * 23.1 + 1.3) + 0.15 * Math.sin(s * 51.7 + 4.1) + 0.1 * Math.sin(s * 97.3);

type Edge = { x: number; y: number; up: number };

/** The outline in even steps, each with how far its outside looks up. */
function walk(points: Vector2[], hole: boolean): Edge[] {
  const out: Edge[] = [];
  let area = 0;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length] ?? a;
    area += a.x * b.y - b.x * a.y;
  });
  const side = (area > 0 ? 1 : -1) * (hole ? -1 : 1);
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length] ?? a;
    const far = Math.hypot(b.x - a.x, b.y - a.y);
    if (far < 1e-6) return;
    const n = Math.max(1, Math.round(far / STEP));
    for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n, up: (-(b.x - a.x) / far) * side });
  });
  return out;
}

/** The runs of an outline on which snow can lie. */
function ledges(edges: Edge[]) {
  const start = edges.findIndex((e) => e.up < HOLDS);
  const runs: Edge[][] = [];
  if (start < 0) return runs;
  let run: Edge[] = [];
  for (let i = 0; i <= edges.length; i++) {
    const e = edges[(start + i) % edges.length];
    if (e && e.up >= HOLDS && i < edges.length) run.push(e);
    else {
      if (run.length > 2) runs.push(run);
      run = [];
    }
  }
  return runs;
}

/**
 * Snow lying on carved letters: one mound for every edge that looks up, as deep as the stone. Each point
 * knows where it starts and how far it rises, so the snow can pile up while somebody watches.
 */
export function snowCaps(blocks: { shapes: Shape[]; x: number; y: number }[], depth: number, size: number) {
  const base: number[] = [];
  const rise: number[] = [];
  const seed: number[] = [];
  const index: number[] = [];
  let count = 0;
  for (const { shapes, x, y } of blocks) {
    for (const shape of shapes) {
      const { shape: outside, holes } = shape.extractPoints(5);
      const lines = [walk(outside, false), ...holes.map((h) => walk(h, true))];
      lines.forEach((edges, inner) => {
        for (const run of ledges(edges)) {
          const long = run.length * STEP;
          // Too short to hold any, or down where the waves would take it.
          if (long < 0.03 || y + (run[0]?.y ?? 0) < -1) continue;
          // Wide ledges carry more, and inside a letter less gets through.
          const tall = Math.min(0.062, 0.018 + long * 0.2) * (inner ? 0.55 : 1);
          const fall = (Math.sin((run[0]?.x ?? 0) * 91 + (x + y) * 37) * 0.5 + 0.5) * 0.34;
          run.forEach((e, i) => {
            const end = Math.min(1, Math.min(i, run.length - 1 - i) / Math.max(1.5, Math.min(5, run.length * 0.24)));
            const round = Math.sqrt(1 - (1 - end) ** 2);
            const here = tall * round * (0.62 + 0.62 * lump(x + e.x + e.y * 1.7)) * Math.min(1, (e.up - HOLDS + 0.22) * 1.9);
            for (let k = 0; k < ROUND; k++) {
              const turn = (k / (ROUND - 1)) * Math.PI;
              const z = -Math.cos(turn) * (depth / 2 + 0.028 + 0.012 * lump(e.x * 2 + y));
              base.push((x + e.x) * size, (y + e.y - 0.012) * size, z * size);
              rise.push(0, (here * Math.sin(turn) ** 0.62 + 0.004) * size, 0);
              seed.push(lump(x * 3 + e.x * 1.3) * 0.5, fall);
            }
            if (i) {
              for (let k = 0; k < ROUND - 1; k++) {
                const [a, b, c, d] = [count + (i - 1) * ROUND + k, count + (i - 1) * ROUND + k + 1, count + i * ROUND + k, count + i * ROUND + k + 1];
                index.push(a, b, c, b, d, c);
              }
            }
          });
          count += run.length * ROUND;
        }
      });
    }
  }
  const g = new BufferGeometry();
  // The light is worked out for the full height, then only the starting place is kept.
  g.setAttribute("position", new BufferAttribute(new Float32Array(base.map((v, i) => v + (rise[i] ?? 0))), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // Every mound looks up, whichever way round its outline was drawn.
  const n = g.getAttribute("normal");
  for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  g.setAttribute("position", new BufferAttribute(new Float32Array(base), 3));
  g.setAttribute("rise", new BufferAttribute(new Float32Array(rise), 3));
  g.setAttribute("seed", new BufferAttribute(new Float32Array(seed), 2));
  return g;
}

/** Soft, cold white. uLies is how much has fallen so far, uSlide how far it has come off again. */
export function snowMaterial() {
  const flow = { uLies: { value: 0 }, uSlide: { value: 0 } };
  const skin = new MeshStandardMaterial({ color: "#eef0ff", roughness: 0.92, metalness: 0, side: 2 });
  skin.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, flow);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 rise;\nattribute vec2 seed;\nuniform float uLies, uSlide;\nvarying vec3 vUpright;")
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        float lies = smoothstep(0.0, 1.0, clamp(uLies * 1.5 - seed.x, 0.0, 1.0));
        float off = clamp((uSlide - seed.y) / 0.62, 0.0, 1.0);
        transformed += rise * lies * (1.0 - 0.6 * off);
        // It comes away in one piece, tips forward and drops into the sea.
        transformed.y -= off * off * 17.0;
        transformed.z += sqrt(off) * 0.9 + off * 1.6;
        transformed.x += off * off * sin(seed.y * 40.0) * 1.4;
        vUpright = normal;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vUpright;")
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        // Snow glows with whatever sky there is: violet from above, the last of the sun from the front.
        vec3 stands = normalize(vUpright);
        totalEmissiveRadiance += mix(vec3(0.2, 0.17, 0.3), vec3(0.52, 0.5, 0.66), clamp(stands.y, 0.0, 1.0)) * 0.72;
        totalEmissiveRadiance += vec3(0.42, 0.27, 0.24) * max(0.0, stands.z) * 0.4;`,
      );
  };
  return { skin, flow };
}
