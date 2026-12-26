import { useCallback, useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshLambertMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
} from "three";
import { set } from "./Eruption";
import { useTick } from "./stone";

const FOOT = 3;
const TOP = 62;
const ROWS = 54;
const BAUBLES = 130;
const GARLAND = 460;
const LOOSE = 240;

/** How far the branches reach at a height (0 at the foot, 1 at the tip). */
const reach = (u: number) => 15.5 * (1 - u) ** 0.92 + 0.5;

function chance(from: number) {
  let last = from;
  return () => (last = (last * 48271) % 2147483647) / 2147483647;
}

/** One fir branch with fresh snow on it, drawn once. */
function branchPicture() {
  const c = document.createElement("canvas");
  [c.width, c.height] = [256, 512];
  const x = c.getContext("2d");
  const any = chance(77123);
  const line = (ax: number, ay: number, bx: number, by: number) => {
    x?.beginPath();
    x?.moveTo(ax, ay);
    x?.lineTo(bx, by);
    x?.stroke();
  };
  if (x) {
    x.lineCap = "round";
    const twigs: [number, number, number, number][] = [[128, 510, 128, 14]];
    for (let i = 0; i < 15; i++) {
      const y = 492 - i * 31;
      const long = 118 * Math.min(1, 0.45 + i * 0.16) * (1 - (i / 15) ** 1.6 * 0.8);
      for (const s of [-1, 1]) twigs.push([128, y, 128 + s * long, y - long * (0.62 + any() * 0.2)]);
    }
    for (const [ax, ay, bx, by] of twigs) {
      const far = Math.hypot(bx - ax, by - ay);
      const [dx, dy] = [(bx - ax) / far, (by - ay) / far];
      for (let d = 0; d < far; d += 2.1) {
        for (const s of [-1, 1]) {
          const n = 17 + any() * 9;
          const lean = 0.75 + any() * 0.4;
          const [px, py] = [ax + dx * d, ay + dy * d];
          x.strokeStyle = `hsl(${146 + any() * 22} ${42 + any() * 18}% ${11 + any() * 17}%)`;
          x.lineWidth = 2.2;
          line(px, py, px + (dx * lean - dy * s) * n * 0.72, py + (dy * lean + dx * s) * n * 0.72);
        }
      }
    }
    // The snow lies along the twigs, in patches.
    for (const [ax, ay, bx, by] of twigs) {
      const far = Math.hypot(bx - ax, by - ay);
      for (let d = far * 0.12; d < far; d += 4) {
        if (any() < 0.8) continue;
        const k = d / far;
        x.fillStyle = `rgb(${222 + any() * 22} ${226 + any() * 20} 248)`;
        x.beginPath();
        x.arc(ax + (bx - ax) * k + any() * 7 - 3.5, ay + (by - ay) * k + any() * 7 - 3.5, 1.6 + any() * 3.8, 0, 7);
        x.fill();
      }
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Every branch in one piece: rows that hang a little and lift again at the tips. */
function branches() {
  const any = chance(4242);
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  let count = 0;
  for (let row = 0; row < ROWS; row++) {
    const u = row / (ROWS - 1);
    const n = Math.round(9 + 11 * (1 - u));
    for (let i = 0; i < n; i++) {
      const turn = ((i + (row % 2) * 0.5 + any() * 0.5) / n) * Math.PI * 2;
      const long = reach(u) * (0.9 + any() * 0.3);
      const wide = Math.max(1.7, long * 0.36);
      const y = FOOT + (TOP - FOOT - 1.5) * u + any() * 1.1;
      const [ox, oz] = [Math.cos(turn), Math.sin(turn)];
      const shade = 0.8 + any() * 0.4;
      for (let k = 0; k <= 5; k++) {
        const v = k / 5;
        const out = long * (0.06 + 0.94 * v);
        const hang = -long * (0.5 * v - 0.2 * v * v * v);
        for (const s of [-1, 0, 1]) {
          const side = s * wide;
          position.push(ox * out - oz * side, y + hang - Math.abs(s) * wide * 0.3, oz * out + ox * side);
          const [nx, ny, nz] = [ox * 0.75 - oz * s * 0.5, 0.75, oz * 0.75 + ox * s * 0.5];
          const l = Math.hypot(nx, ny, nz);
          normal.push(nx / l, ny / l, nz / l);
          uv.push(0.5 + s * 0.5, v);
          // Little light finds its way in to the trunk.
          const lit = shade * (0.16 + 0.84 * v ** 1.2);
          color.push(lit, lit, lit);
        }
        if (k) {
          for (const s of [0, 1]) {
            const [a, b] = [count + (k - 1) * 3 + s, count + k * 3 + s];
            index.push(a, b, a + 1, a + 1, b, b + 1);
          }
        }
      }
      count += 18;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute("color", new BufferAttribute(new Float32Array(color), 3));
  g.setIndex(index);
  return g;
}

/** A spiral of warm lights from the foot to the star, and coloured ones between them. */
function lights() {
  const any = chance(90210);
  const position: number[] = [];
  const color: number[] = [];
  const seed: number[] = [];
  const paint = ["#ff4a33", "#ffd27a", "#ff4a33", "#fff0d8", "#59d08a"].map((c) => new Color(c));
  const warm = new Color("#ffbf6b");
  for (let i = 0; i < GARLAND + LOOSE; i++) {
    const wound = i < GARLAND;
    // Even steps along the string, though the rounds get shorter towards the top.
    const u = wound ? 1 - Math.sqrt(1 - (i / GARLAND) * 0.995) : 1 - Math.sqrt(any());
    const turn = wound ? u * 7.5 * Math.PI * 2 : any() * Math.PI * 2;
    const r = reach(u) * (wound ? 0.99 : 0.9 + any() * 0.16);
    const y = FOOT + (TOP - FOOT - 1.5) * u - r * 0.27 + (wound ? Math.sin(turn * 5) * 0.35 : any());
    position.push(Math.cos(turn) * r, y, Math.sin(turn) * r);
    const c = wound ? warm : (paint[i % paint.length] ?? warm);
    color.push(c.r, c.g, c.b);
    seed.push(u, any(), wound ? 1 : 1.5);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute("tint", new BufferAttribute(new Float32Array(color), 3));
  g.setAttribute("seed", new BufferAttribute(new Float32Array(seed), 3));
  return g;
}

function baubles() {
  const any = chance(1225);
  const mesh = new InstancedMesh(new SphereGeometry(1, 14, 10), new MeshStandardMaterial({ roughness: 0.22, metalness: 0.75, emissive: "#ff7a3a", emissiveIntensity: 0.04 }), BAUBLES);
  const at = new Matrix4();
  const paint = ["#c4182a", "#e0a23a", "#c4182a", "#e9e2d8"].map((c) => new Color(c));
  for (let i = 0; i < BAUBLES; i++) {
    const u = 1 - Math.sqrt(1 - ((i + 0.5) / BAUBLES) * 0.94);
    const turn = i * 2.39996;
    const r = reach(u) * 1.0;
    const s = 0.42 + any() * 0.34;
    at.makeScale(s, s, s).setPosition(Math.cos(turn) * r, FOOT + (TOP - FOOT - 1.5) * u - r * 0.33 - s, Math.sin(turn) * r);
    mesh.setMatrixAt(i, at);
    mesh.setColorAt(i, paint[i % paint.length] ?? new Color("#c4182a"));
  }
  mesh.frustumCulled = false;
  return mesh;
}

/** A star with five points, thick in the middle. */
export function starShape(r: number) {
  const position: number[] = [];
  const rim = Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const far = i % 2 ? r * 0.42 : r;
    return [Math.cos(a) * far, Math.sin(a) * far, 0] as const;
  });
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % 10] ?? a;
    position.push(...a, ...b, 0, 0, r * 0.3, ...b, ...a, 0, 0, -r * 0.3);
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  g.computeVertexNormals();
  return g;
}

/** How bright its lights are, and how far up the tree they have come on. The tower sets this. */
export const tree = { lit: 1, up: 1 };

/** On the festive days the signal tower is a Christmas tree. */
export function Tree() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const parts = useMemo(() => {
    const picture = branchPicture();
const needles = new MeshLambertMaterial({ map: picture, emissiveMap: picture, emissive: "#ffb070", alphaTest: 0.36, side: 2, vertexColors: true, color: "#9fd0b0" });
    // It is far away, but it has to stay green: only part of the haze reaches it.
    needles.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <fog_fragment>",
        `#ifdef USE_FOG
          float haze = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze * 0.4);
        #endif`,
      );
    };
    const heart = new MeshLambertMaterial({ color: "#07140d" });
    heart.onBeforeCompile = needles.onBeforeCompile;
    const snow = new MeshStandardMaterial({ color: "#e6e8fb", roughness: 0.95 });
    const profile = Array.from({ length: 14 }, (_, i) => new Vector2(reach(i / 13) * 0.4 * (1 - 0.5 * (i / 13)) + (i % 2) * 0.3, FOOT - 1 + ((TOP - FOOT - 2) * i) / 13));
    const drift = Array.from({ length: 9 }, (_, i) => new Vector2(15 * Math.sin((i / 8) * Math.PI * 0.5) + 0.01, 1.9 * Math.cos((i / 8) * Math.PI * 0.5) - 0.35));
    const glow = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uLit: { value: 1 }, uUp: { value: 1 }, uHeight: { value: 900 } },
      vertexShader: /* glsl */ `
        attribute vec3 tint, seed;
        uniform float uTime, uLit, uUp, uHeight;
        varying vec3 vTint;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          view.xyz *= 0.985;
          gl_Position = projectionMatrix * view;
          float large = uHeight * 1.7 * seed.z / max(1.0, -view.z);
          gl_PointSize = clamp(large, 2.6, uHeight * 0.05);
          float on = smoothstep(seed.x - 0.02, seed.x + 0.03, uUp * 1.05);
          float blink = 0.72 + 0.28 * sin(uTime * (0.8 + seed.y * 1.9) + seed.y * 70.0);
          // Far away the lights share a point, so each gives less.
          vTint = tint * on * blink * uLit * mix(0.2, 1.0, clamp(large / 9.0, 0.0, 1.0));
          if (uLit * on < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vTint;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float core = exp(-r * r * 26.0);
          float halo = exp(-r * r * 4.0) * 0.22 * (1.0 - smoothstep(0.7, 1.0, r));
          gl_FragColor = vec4(vTint * halo * 1.6 + mix(vTint, vec3(length(vTint) * 0.7), 0.35) * core * 2.6, 1.0);
        }`,
    });
    return { picture, needles, heart, snow, glow, all: branches(), core: new LatheGeometry(profile, 14), hill: new LatheGeometry([...drift].reverse(), 36), lamps: lights(), balls: baubles() };
  }, []);
  useEffect(
    () => () => {
      parts.picture.dispose();
      for (const m of [parts.needles, parts.heart, parts.snow, parts.glow]) m.dispose();
      for (const g of [parts.all, parts.core, parts.hill, parts.lamps, parts.balls.geometry]) g.dispose();
      parts.balls.dispose();
      (parts.balls.material as MeshStandardMaterial).dispose();
    },
    [parts],
  );
  useTick(
    useCallback(
      (t: number) => {
        set(parts.glow, { uTime: t, uLit: tree.lit, uUp: tree.up, uHeight: size.height * gl.getPixelRatio() });
        parts.needles.emissiveIntensity = 0.05 + 0.22 * tree.lit * tree.up;
        (parts.balls.material as MeshStandardMaterial).emissiveIntensity = 0.12 * tree.lit * tree.up;
      },
      [gl, parts, size],
    ),
  );
  return (
    <group>
      <mesh geometry={parts.core} material={parts.heart} />
      <mesh geometry={parts.all} material={parts.needles} />
      <mesh geometry={parts.hill} material={parts.snow} />
      <primitive object={parts.balls} />
      <points geometry={parts.lamps} material={parts.glow} frustumCulled={false} />
    </group>
  );
}
