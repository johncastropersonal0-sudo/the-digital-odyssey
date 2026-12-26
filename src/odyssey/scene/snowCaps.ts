import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, MeshStandardMaterial, RedFormat, type Shape, type Vector2, Vector4 } from "three";
import { set } from "./Eruption";
import { powder } from "./powder";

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
function snowCaps(blocks: { shapes: Shape[]; x: number; y: number }[], depth: number, size: number) {
  const base: number[] = [];
  const rise: number[] = [];
  const seed: number[] = [];
  const index: number[] = [];
  /** Along the middle of every mound: x, y, how high it gets, when it comes loose. */
  const tops: number[] = [];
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
          const fall = (Math.sin((run[0]?.x ?? 0) * 91 + (x + y) * 37) * 0.5 + 0.5) * 0.45;
          run.forEach((e, i) => {
            const end = Math.min(1, Math.min(i, run.length - 1 - i) / Math.max(1.5, Math.min(5, run.length * 0.24)));
            const round = Math.sqrt(1 - (1 - end) ** 2);
            const here = tall * round * (0.62 + 0.62 * lump(x + e.x + e.y * 1.7)) * Math.min(1, (e.up - HOLDS + 0.22) * 1.9);
            // It crumbles from many small places, not as a piece.
            const own = Math.sin((x + e.x) * 151 + e.y * 83) * 0.5 + 0.5;
            const loose = fall + 0.33 * lump(x * 5 + e.x * 2.1 + e.y) + 0.22 * own;
            tops.push((x + e.x) * size, (y + e.y) * size, here * size, loose);
            for (let k = 0; k < ROUND; k++) {
              const turn = (k / (ROUND - 1)) * Math.PI;
              const z = -Math.cos(turn) * (depth / 2 + 0.028 + 0.012 * lump(e.x * 2 + y));
              base.push((x + e.x) * size, (y + e.y - 0.012) * size, z * size);
              rise.push(0, (here * Math.sin(turn) ** 0.62 + 0.004) * size, 0);
              seed.push(lump(x * 3 + e.x * 1.3) * 0.5, loose);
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
  return { g, tops: new Float32Array(tops) };
}

/** Where the snow was brushed off: a coarse map over the title, x and y from here to there. */
const FROM = [-27, -11] as const;
const WIDE = [54, 21] as const;
const CELLS = [216, 84] as const;

/** Soft, cold white. uLies is how much has fallen so far, uSlide how far it has come off again. */
function snowMaterial(swept: DataTexture) {
  const flow = {
    uLies: { value: 0 },
    uSlide: { value: 0 },
    uSwept: { value: swept },
    uOver: { value: new Vector4(...FROM, ...WIDE) },
  };
  const skin = new MeshStandardMaterial({ color: "#eef0ff", roughness: 0.92, metalness: 0, side: 2 });
  skin.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, flow);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 rise;\nattribute vec2 seed;\nuniform float uLies, uSlide;\nuniform vec4 uOver;\nuniform sampler2D uSwept;\nvarying vec3 vUpright, vLain;\nvarying float vOff;")
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        float lies = smoothstep(0.0, 1.0, clamp(uLies * 1.5 - seed.x, 0.0, 1.0));
        float swept = texture2D(uSwept, (position.xy - uOver.xy) / uOver.zw).r;
        // It crumbles where it lies. What leaves is powder, which flies by itself.
        vOff = max(swept, clamp((uSlide * 1.16 - seed.y) / 0.16, 0.0, 1.0));
        transformed += rise * lies * (1.0 - 0.92 * vOff);
        transformed.z *= 1.0 - 0.16 * vOff;
        vLain = position;
        vUpright = normal;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vUpright, vLain;\nvarying float vOff;")
      .replace(
        "#include <map_fragment>",
        /* glsl */ `#include <map_fragment>
        vec3 bit = floor(vLain * 9.0);
        float crumb = fract(sin(dot(bit, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float grit = 0.5 + 0.5 * sin(vLain.x * 7.0 + sin(vLain.z * 6.0) * 2.0);
        if (vOff > 0.02 && vOff * 1.12 > 0.25 + crumb * 0.45 + grit * 0.4) discard;`,
      )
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

/** How long a brushed place takes to be covered again, in seconds. */
const AGAIN = 24;

/** The snow on the letters: it lies, can be brushed off, comes back, and crumbles away at the end. */
export function lyingSnow(blocks: Parameters<typeof snowCaps>[0], depth: number, size: number) {
  const { g: caps, tops } = snowCaps(blocks, depth, size);
  const [nx, ny] = CELLS;
  const clear = new Float32Array(nx * ny);
  const picture = new Uint8Array(nx * ny);
  const swept = new DataTexture(picture, nx, ny, RedFormat);
  swept.minFilter = swept.magFilter = LinearFilter;
  swept.unpackAlignment = 1;
  swept.needsUpdate = true;
  const { skin, flow } = snowMaterial(swept);
  const dust = powder();
  /** The powder's own clock, in seconds. */
  let t = 0;
  let slid = 0;
  let busy = false;
  const rough = () => Math.random() - 0.5;
  const cell = (x: number, y: number) => {
    const i = Math.floor(((x - FROM[0]) / WIDE[0]) * nx);
    const j = Math.floor(((y - FROM[1]) / WIDE[1]) * ny);
    return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i;
  };
  const loosen = (i: number, n: number, vx: number, vy: number, late: number) => {
    const [x, y, high] = [tops[i] ?? 0, tops[i + 1] ?? 0, tops[i + 2] ?? 0];
    for (let k = 0; k < n; k++) {
      // Mostly powder, and a few crumbs that fall straight down.
      const weight = Math.random() ** 1.7;
      dust.throw(x + rough() * 0.16, y + high * Math.random(), rough() * depth * size, vx * (0.35 + Math.random() * 0.8) + rough() * 1.6, vy * (0.35 + Math.random() * 0.7) + Math.random() * 1.5, 0.5 + Math.random() * 2.4, t + Math.random() * late, weight);
    }
  };
  return {
    caps,
    skin,
    flow,
    dust,
    /** A hand moves over the letters, from one place to the next, at a speed. */
    brush(ax: number, ay: number, bx: number, by: number, wide: number, vx: number, vy: number) {
      const [dx, dy] = [bx - ax, by - ay];
      const long = dx * dx + dy * dy || 1;
      const near = (x: number, y: number) => {
        const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / long));
        return Math.hypot(x - ax - dx * k, y - ay - dy * k);
      };
      const thick = Math.min(1, flow.uLies.value * 1.4) * (1 - slid);
      for (let i = 0; i < tops.length; i += 4) {
        const [x, y] = [tops[i] ?? 0, tops[i + 1] ?? 0];
        if (near(x, y) > wide * 0.8) continue;
        const at = cell(x, y);
        const left = at < 0 ? 0 : (1 - (clear[at] ?? 1)) * thick;
        if (left > 0.12) loosen(i, Math.ceil(left * 16), vx, vy, 0.05);
      }
      const from = [Math.min(ax, bx) - wide, Math.min(ay, by) - wide] as const;
      const to = [Math.max(ax, bx) + wide, Math.max(ay, by) + wide] as const;
      for (let y = from[1]; y <= to[1]; y += WIDE[1] / ny) {
        for (let x = from[0]; x <= to[0]; x += WIDE[0] / nx) {
          const at = cell(x, y);
          if (at < 0) continue;
          clear[at] = Math.max(clear[at] ?? 0, Math.min(1, (1 - near(x, y) / wide) * 2.6));
        }
      }
      busy = true;
    },
    /** One moment: how much has fallen, and how far it should have come loose. */
    pass(delta: number, lies: number, slide: number) {
      t += delta;
      set(dust.grains, { uTime: t });
      flow.uLies.value = lies;
      // Never all at once, however fast somebody scrolls.
      const now = slide > slid ? Math.min(slide, slid + delta * 0.75) : Math.max(slide, slid - delta * 0.3);
      if (now > slid) {
        for (let i = 0; i < tops.length; i += 4) {
          const own = ((tops[i + 3] ?? 0) + 0.06) / 1.16;
          if (own <= slid || own > now) continue;
          const left = (1 - (clear[cell(tops[i] ?? 0, tops[i + 1] ?? 0)] ?? 0)) * Math.min(1, lies * 1.4);
          if (left > 0.12) loosen(i, Math.ceil(left * 9), 0, -0.4, 0.3);
        }
      }
      slid = now;
      flow.uSlide.value = slid;
      if (busy) {
        busy = false;
        for (let i = 0; i < clear.length; i++) {
          const was = clear[i] ?? 0;
          if (!was) continue;
          clear[i] = Math.max(0, was - delta / AGAIN);
          picture[i] = was * 255;
          busy = true;
        }
        swept.needsUpdate = true;
      }
      dust.send();
    },
    dispose() {
      caps.dispose();
      skin.dispose();
      swept.dispose();
      dust.field.dispose();
      dust.grains.dispose();
    },
  };
}
