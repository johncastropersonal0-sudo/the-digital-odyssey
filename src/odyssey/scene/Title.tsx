import { useCallback, useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  ExtrudeGeometry,
  ShaderMaterial,
  ShapePath,
  Vector3,
  type Group,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { journey, PROLOGUE, shareOf, THRESHOLD } from "../progress";
import { cursor, SHY } from "./cursor";
import { set } from "./Eruption";
import { blaze } from "./Fireworks";
import { projectUVs } from "./gateStone";
import { CHRISTMAS } from "../season";
import { LETTERS } from "./letters";
import { noiseTexture } from "./noise";
import { CALM, LITE } from "./quality";
import { lyingSnow } from "./snowCaps";
import { useStone, useTick } from "./stone";
import { smooth } from "./track";

const LINES = ["The Digital", "Odyssey"];
const SIZE = 8;
const SPARKS = LITE ? 3500 : 11000;

/** One letter as an outline that can be cut out of stone. */
function shapeOf(d: string) {
  const path = new ShapePath();
  const parts = d.split(" ");
  const next = () => Number(parts.shift());
  while (parts.length) {
    const op = parts.shift();
    if (op === "m") path.moveTo(next(), next());
    else if (op === "l") path.lineTo(next(), next());
    else if (op === "q") path.quadraticCurveTo(next(), next(), next(), next());
  }
  return path.toShapes();
}

/** The title as carved blocks, standing in two lines, centred on x. */
function titleStone() {
  const blocks: BufferGeometry[] = [];
  LINES.forEach((line, row) => {
    const wide = [...line].reduce((sum, c) => sum + (LETTERS[c]?.w ?? 0.26), 0);
    let x = -wide / 2;
    for (const c of line) {
      const letter = LETTERS[c];
      if (letter) {
        const g = new ExtrudeGeometry(shapeOf(letter.d), {
          depth: 0.16,
          curveSegments: 5,
          bevelEnabled: true,
          bevelThickness: 0.022,
          bevelSize: 0.014,
          bevelSegments: 2,
        });
        g.translate(x, -row * 0.86, -0.08);
        g.scale(SIZE, SIZE, SIZE);
        g.clearGroups();
        projectUVs(g, blocks.length * 0.17);
        blocks.push(g);
      }
      x += letter?.w ?? 0.26;
    }
  });
  const merged = mergeGeometries(blocks);
  blocks.forEach((g) => g.dispose());
  return merged;
}

/** The snow on top of them, on the festive days. */
function titleSnow() {
  const blocks: Parameters<typeof lyingSnow>[0] = [];
  LINES.forEach((line, row) => {
    let x = -[...line].reduce((sum, c) => sum + (LETTERS[c]?.w ?? 0.26), 0) / 2;
    for (const c of line) {
      const letter = LETTERS[c];
      if (letter) blocks.push({ shapes: shapeOf(letter.d), x, y: -row * 0.86 });
      x += letter?.w ?? 0.26;
    }
  });
  return lyingSnow(blocks, 0.204, SIZE);
}

const ray = new Vector3();

/** How long it takes until the letters are covered, in seconds. */
const COVERED = 38;

/** Sparks that start all over the faces of the letters. */
function sparkSeeds(stone: BufferGeometry) {
  const at = stone.getAttribute("position");
  const triangles = Math.floor(at.count / 3);
  const sums = new Float32Array(triangles);
  let total = 0;
  for (let i = 0; i < triangles; i++) {
    const [a, b, c] = [i * 3, i * 3 + 1, i * 3 + 2];
    const [ux, uy] = [at.getX(b) - at.getX(a), at.getY(b) - at.getY(a)];
    const [vx, vy] = [at.getX(c) - at.getX(a), at.getY(c) - at.getY(a)];
    total += Math.abs(ux * vy - uy * vx) + 0.0001;
    sums[i] = total;
  }
  const position = new Float32Array(SPARKS * 3);
  const seed = new Float32Array(SPARKS * 3);
  let t = 0;
  for (let i = 0; i < SPARKS; i++) {
    const want = ((i + 0.5) / SPARKS) * total;
    while (t < triangles - 1 && (sums[t] ?? 0) < want) t++;
    let [u, v] = [(i * 0.7548777) % 1, (i * 0.5698403) % 1];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const mix = (get: (n: number) => number) =>
      get(t * 3) * (1 - u - v) + get(t * 3 + 1) * u + get(t * 3 + 2) * v;
    position.set([mix((n) => at.getX(n)), mix((n) => at.getY(n)), mix((n) => at.getZ(n))], i * 3);
    seed.set([(i * 0.8191725) % 1, (i * 0.6710436) % 1, (i * 0.5497005) % 1], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setAttribute("seed", new BufferAttribute(seed, 3));
  return g;
}

function burstMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uBurst: { value: 0 },
      uCrack: { value: 0 },
      uHeight: { value: 900 },
      uCursor: cursor,
    },
    vertexShader: /* glsl */ `
      attribute vec3 seed;
      uniform float uTime, uBurst, uCrack, uHeight;
      varying float vLight;
      ${SHY}
      void main() {
        // The break runs from the middle outwards.
        float late = clamp(abs(position.x) / 26.0, 0.0, 1.0) * 0.28 + seed.x * 0.12;
        float t = clamp((uBurst - late) / 0.6, 0.0, 1.0);
        vec3 way = normalize(vec3(position.x * 0.05 + (seed.x - 0.5) * 1.6, 0.35 + seed.y * 1.1, 0.5 + (seed.z - 0.3) * 1.7));
        float flown = (1.0 - exp(-2.6 * t)) * (7.0 + 30.0 * seed.y * seed.y);
        vec3 at = position + way * flown;
        at.y -= t * t * 5.0;
        at.xz += vec2(sin(uTime * 0.7 + seed.x * 40.0), cos(uTime * 0.6 + seed.z * 40.0)) * t * 1.3;
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = shy(projectionMatrix * view, 1.0);
        gl_PointSize = clamp(uHeight * mix(0.05, 0.15, seed.z * seed.z) / max(0.8, -view.z) * 2.0, 1.5, uHeight * 0.03);
        float lit = smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.45, 1.0, t));
        vLight = lit * (0.6 + 0.4 * sin(uTime * 7.0 * seed.y + seed.x * 80.0)) * smoothstep(1.0, 5.0, -view.z);
        if (vLight < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLight;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float light = exp(-r * r * 7.0) + exp(-r * r * 2.0) * 0.12;
        gl_FragColor = vec4(mix(vec3(1.0, 0.4, 0.1), vec3(1.0, 0.8, 0.5), exp(-r * r * 9.0)) * light * vLight * (1.0 - smoothstep(0.75, 1.0, r)) * 2.2, 1.0);
      }`,
  });
}

/** The title, carved out of stone and standing in the sea. It cracks with light, then is sparks. */
export function Title() {
  const stone = useStone();
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera);
  const parts = useMemo(() => {
    const letters = titleStone();
    const flow = { uCrack: { value: 0 }, uGone: { value: 0 }, uNoise: { value: noiseTexture() }, uBlaze: blaze };
    const skin = stone.clone();
    skin.color.set("#d9cfc6");
    skin.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, flow);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vCut;\nvarying vec3 vFace;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCut = position;\nvFace = normal;");
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `#include <common>
          varying vec3 vCut;
          varying vec3 vFace;
          uniform float uCrack, uGone;
          uniform vec3 uBlaze;
          uniform sampler2D uNoise;`,
        )
        .replace(
          "#include <map_fragment>",
          /* glsl */ `#include <map_fragment>
          vec2 cutAt = vCut.xy * 0.042 + vCut.z * 0.03;
          vec2 grain = texture2D(uNoise, cutAt * 0.7 + 0.31).rg;
          vec2 splits = texture2D(uNoise, cutAt + grain.g * 0.09).rg;
          float reach = clamp(abs(vCut.x) / 26.0, 0.0, 1.0) * 0.28;
          float loose = uGone * 1.45 - reach * 1.4 - splits.g * 0.35;
          if (loose > 0.06) discard;
          float gap2 = (1.0 - smoothstep(0.0, 0.02 + 0.2 * uCrack, splits.r)) * smoothstep(reach * 1.6, reach * 1.6 + 0.25, uCrack);
          diffuseColor.rgb *= 1.0 - 0.8 * gap2;`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `#include <emissivemap_fragment>
          // Lit softly from the visitor's side, as if by the lamps on the way in.
          float toward = max(0.0, vFace.z);
          float rock = dot(texture2D(map, vMapUv).rgb, vec3(0.45));
          totalEmissiveRadiance += vec3(1.0, 0.76, 0.6) * (0.17 + rock * rock * 5.2 + rock * 0.7) * (0.07 + 0.93 * pow(toward, 4.0)) * (0.75 + 0.05 * (vCut.y + 6.0)) * (1.0 - 0.7 * gap2);
          // Fireworks light the edges that look at the sky, and a little of the faces.
          totalEmissiveRadiance += uBlaze * (0.06 + rock) * (0.35 + 1.5 * max(0.0, vFace.y));
          totalEmissiveRadiance += vec3(1.0, 0.5, 0.14) * gap2 * (0.4 + 3.4 * uCrack);
          totalEmissiveRadiance += vec3(1.0, 0.62, 0.26) * smoothstep(-0.12, 0.05, loose) * step(0.001, uGone) * 4.0;`,
        );
    };
    return { letters, skin, flow, seeds: sparkSeeds(letters), burst: burstMaterial(), snow: CHRISTMAS ? titleSnow() : null };
  }, [stone]);
  useEffect(
    () => () => {
      parts.letters.dispose();
      parts.skin.dispose();
      parts.seeds.dispose();
      parts.burst.dispose();
      parts.snow?.dispose();
    },
    [parts],
  );
  const all = useRef<Group>(null);
  const block = useRef<Group>(null);
  const lies = useRef(0.12);

  // The way the mouse or the finger took since the last picture, on the screen.
  const way = useRef<{ x: number; y: number; at: number }[]>([]);
  const last = useRef<{ x: number; y: number; at: number } | null>(null);
  useEffect(() => {
    if (!parts.snow) return;
    const move = (e: PointerEvent) => {
      way.current.push({ x: (e.clientX / window.innerWidth) * 2 - 1, y: 1 - (e.clientY / window.innerHeight) * 2, at: e.timeStamp });
      if (way.current.length > 24) way.current.splice(1, 1);
    };
    // A finger starts somewhere new every time.
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") {
        last.current = null;
        way.current = [];
      }
      move(e);
    };
    const touch = (e: TouchEvent) => {
      const f = e.touches[0];
      if (f) move({ clientX: f.clientX, clientY: f.clientY, timeStamp: e.timeStamp } as PointerEvent);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("touchmove", touch, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("touchmove", touch);
    };
  }, [parts]);
  /** Brushes the snow off where the pointer passed over the letters. */
  const sweep = useCallback(
    (g: Group) => {
      const steps = way.current;
      if (!steps.length || !parts.snow) return;
      way.current = [];
      const onto = (p: { x: number; y: number }) => {
        ray.set(p.x, p.y, 0.5).unproject(camera).sub(camera.position);
        const far = (g.position.z - camera.position.z) / ray.z;
        return far > 0 && far < 1e4 ? [(camera.position.x + ray.x * far - g.position.x) / g.scale.x, (camera.position.y + ray.y * far - g.position.y) / g.scale.y] as const : null;
      };
      for (const step of steps) {
        const before = last.current ?? step;
        last.current = step;
        const [a, b] = [onto(before), onto(step)];
        if (!a || !b || (a[0] === b[0] && a[1] === b[1])) continue;
        const took = Math.max(0.008, (step.at - before.at) / 1000);
        const quick = Math.min(1, 15 / (Math.hypot(b[0] - a[0], b[1] - a[1]) / took));
        // After a pause it is a new stroke, not one long one.
        const start = took > 0.4 ? b : a;
        parts.snow.brush(start[0], start[1], b[0], b[1], size.width < 700 ? 2.2 : 1.4, ((b[0] - a[0]) / took) * quick, ((b[1] - a[1]) / took) * quick);
      }
    },
    [camera, parts, size],
  );

  useTick(
    useCallback(
      (t: number, delta: number) => {
        const g = all.current;
        if (!g) return;
        const p = journey.current;
        const a = shareOf(PROLOGUE, p) + shareOf(THRESHOLD, p) * 2.6;
        g.visible = a < 1.5;
        if (!g.visible) return;
        parts.flow.uCrack.value = smooth(0.16, 0.6, a);
        parts.flow.uGone.value = CALM ? smooth(0.5, 0.95, a) : smooth(0.52, 1.02, a);
        set(parts.burst, {
          uTime: t,
          uBurst: CALM ? 0 : smooth(0.5, 0.62, a) * 0.001 + Math.max(0, (a - 0.54) / 0.9),
          uCrack: parts.flow.uCrack.value,
          uHeight: size.height * gl.getPixelRatio(),
        });
        if (parts.snow) {
          // It keeps piling up while the title stands, and slides off as the stone begins to crack.
          if (a < 0.2) lies.current = Math.min(1, lies.current + delta / COVERED);
          sweep(g);
          parts.snow.pass(delta, CALM ? 0.85 : lies.current, smooth(0.2, 0.46, a));
          set(parts.snow.dust.grains, { uHeight: size.height * gl.getPixelRatio(), uFloor: -g.position.y / g.scale.y });
        }
        if (block.current) block.current.visible = a < 1.06;
        // Smoothly fit the carved stone letters across phone, portrait tablet, split-screen, and desktop aspects.
        const wide = size.width / Math.max(1, size.height);
        const fit = Math.min(1, Math.max(0.48, wide / 1.48));
        const tallShare = 1 - Math.min(1, Math.max(0, (wide - 0.6) / 0.85));
        g.scale.setScalar(fit);
        g.position.y = 8.7 + tallShare * 2.5 + Math.sin(t * 0.5) * 0.06;
      },
      [gl, parts, size, sweep],
    ),
  );

  return (
    <group ref={all} position={[0, 8.7, 8]}>
      <group ref={block}>
        <mesh geometry={parts.letters} material={parts.skin} castShadow receiveShadow />
        {parts.snow && <mesh geometry={parts.snow.caps} material={parts.snow.skin} receiveShadow frustumCulled={false} />}
      </group>
      {parts.snow && <points geometry={parts.snow.dust.field} material={parts.snow.dust.grains} frustumCulled={false} />}
      <points geometry={parts.seeds} material={parts.burst} frustumCulled={false} />
    </group>
  );
}
