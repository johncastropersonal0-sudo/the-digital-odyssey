import { useCallback, useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  InstancedBufferAttribute,
  Matrix4,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PROJECTS, type Project } from "../content";
import { ARCHIVE, journey, shareOf } from "../progress";
import { set } from "./Eruption";
import { eraAt, eraPaint, land, landAt, TIMES, trim } from "./eras";
import { gateStone } from "./gateStone";
import { noiseTexture } from "./noise";
import { CALM, LITE } from "./quality";
import { reflected } from "./reflected";
import { seaRock } from "./seaRock";
import { Spill } from "./Spill";
import { useStone, useTick } from "./stone";
import { smooth } from "./track";
import { Wall } from "./Wall";

/** How far a project's world has come up, and how far its image in the water runs ahead of it (0: not at all). */
function useWorld(rise: [number, number], sink: [number, number], early: number, place: (k: number) => void) {
  const group = useRef<Group>(null);
  const now = useRef({ k: 0, sea: 0 });
  useTick(
    useCallback(() => {
      const a = shareOf(ARCHIVE, journey.current);
      const gone = 1 - smooth(sink[0], sink[1], a);
      const k = smooth(rise[0], rise[1], a) * gone;
      now.current = { k, sea: early > 0 ? Math.max(k, smooth(rise[0] - early, rise[0] - early * 0.3, a) * gone) : k };
      if (group.current) {
        group.current.visible = k > 0.001;
        if (k > 0.001) place(k);
      }
    }, [early, place, rise, sink]),
  );
  useEffect(() => {
    // The sea may show the next world while the air above it is still empty.
    const me = {
      before: () => {
        const g = group.current;
        if (!g || now.current.sea <= now.current.k + 0.001) return;
        g.visible = true;
        place(now.current.sea);
      },
      after: () => {
        const g = group.current;
        if (!g) return;
        g.visible = now.current.k > 0.001;
        if (g.visible) place(now.current.k);
      },
    };
    reflected.add(me);
    return () => void reflected.delete(me);
  }, [place]);
  return group;
}

const pick = (i: number, k: number) => {
  const n = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return n - Math.floor(n);
};
const PASTELS = ["#e9b7cf", "#cdb3e6", "#b8c6f0", "#f4cdb8", "#bfe0dc", "#f2d9e6"];
const HOMES = LITE ? 46 : 92;

/** Soft CD's world: a small pastel city, its lilac house, and a glass lift that never stops. */
function SoftWorld() {
  const parts = useMemo(() => {
    const paint = new MeshStandardMaterial({ color: "#ffffff", roughness: 0.78 });
    paint.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;\nvarying vec3 vSide;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec3 grown = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vSpot = (position + vec3(0.0, 0.5, 0.0)) * grown;
          vSide = normal;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;\nvarying vec3 vSide;")
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `#include <emissivemap_fragment>
          // Rows of windows, some of them lit.
          vec2 wall = abs(vSide.x) > 0.5 ? vSpot.zy : vSpot.xy;
          vec2 cell = wall / vec2(1.5, 1.9);
          vec2 f = abs(fract(cell) - 0.5);
          vec2 soft = fwidth(cell);
          float pane = (1.0 - smoothstep(0.3 - soft.x, 0.3 + soft.x, f.x)) * (1.0 - smoothstep(0.3 - soft.y, 0.3 + soft.y, f.y)) * step(abs(vSide.y), 0.5);
          pane *= (1.0 - smoothstep(0.3, 0.9, max(soft.x, soft.y)));
          float lit = step(0.62, fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.36, 0.62), pane * 0.75);
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * pane * lit * 0.55;`,
        );
    };
    const box = new BoxGeometry(1, 1, 1);
    const leaf = new SphereGeometry(1, 14, 10);
    const homes = Array.from({ length: HOMES }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      const far = pick(i, 1);
      return {
        x: side * (19 + far * 74 + pick(i, 2) * 8),
        z: -176 - far * 80 - pick(i, 3) * 40,
        w: 4.4 + pick(i, 4) * 4.4,
        h: 5 + Math.pow(pick(i, 5), 1.7) * (15 + far * 34),
        color: new Color(PASTELS[Math.floor(pick(i, 6) * PASTELS.length)]),
        late: far * 0.4 + pick(i, 7) * 0.2,
      };
    });
    const trees = Array.from({ length: 26 }, (_, i) => ({
      x: (i % 2 ? 1 : -1) * (11 + pick(i, 11) * 14),
      z: -156 - pick(i, 12) * 30,
      r: 0.7 + pick(i, 13) * 0.8,
    }));
    return {
      paint,
      box,
      leaf,
      homes,
      trees,
      green: new MeshStandardMaterial({ color: "#7fc49a", roughness: 0.9 }),
      glass: new MeshPhysicalMaterial({
        color: "#dcecff",
        transparent: true,
        opacity: 0.24,
        roughness: 0.04,
        metalness: 0.1,
        side: 2,
      }),
      frame: new MeshStandardMaterial({ color: "#7d6f94", metalness: 0.5, roughness: 0.4 }),
      cab: new MeshStandardMaterial({
        color: "#ffd9ec",
        emissive: "#ff9ecb",
        emissiveIntensity: 0.7,
      }),
      lilac: new MeshStandardMaterial({ color: "#c7aee0", roughness: 0.8 }),
      trim: new MeshStandardMaterial({ color: "#fff1ea", roughness: 0.7 }),
      pane: new MeshStandardMaterial({ color: "#ffd9a8", emissive: "#ffb870", emissiveIntensity: 0.9 }),
      post: new CylinderGeometry(0.12, 0.12, 1, 8),
    };
  }, []);
  useEffect(
    () => () => {
      Object.values(parts).forEach((part) => "dispose" in part && part.dispose());
    },
    [parts],
  );
  const towers = useRef<InstancedMesh>(null);
  const crowns = useRef<InstancedMesh>(null);
  const house = useRef<Group>(null);
  const cab = useRef<Group>(null);
  const m = useMemo(() => new Matrix4(), []);
  const place = useCallback(
    (k: number) => {
      parts.homes.forEach((o, i) => {
        const up = smooth(o.late, o.late + 0.42, k);
        m.makeScale(o.w, o.h, o.w).setPosition(o.x, o.h / 2 - 1 - (1 - up) * (o.h + 3), o.z);
        towers.current?.setMatrixAt(i, m);
      });
      parts.trees.forEach((o, i) => {
        const up = smooth(0.45 + (i % 7) * 0.05, 0.75 + (i % 7) * 0.04, k);
        m.makeScale(o.r * up, o.r * 1.12 * up, o.r * up).setPosition(o.x, o.r * 0.9 * up, o.z);
        crowns.current?.setMatrixAt(i, m);
      });
      if (towers.current) towers.current.instanceMatrix.needsUpdate = true;
      if (crowns.current) crowns.current.instanceMatrix.needsUpdate = true;
      if (house.current) house.current.position.y = -30 * (1 - smooth(0.25, 0.85, k));
    },
    [m, parts],
  );
  // The town is only mirrored once it really stands there.
  const group = useWorld(RISE_SOFT, SINK_SOFT, 0, place);
  useEffect(() => {
    parts.homes.forEach((o, i) => towers.current?.setColorAt(i, o.color));
    if (towers.current?.instanceColor) towers.current.instanceColor.needsUpdate = true;
  }, [parts]);
  useTick(
    useCallback((t: number) => {
      if (cab.current) cab.current.position.y = 2.4 + (0.5 - 0.5 * Math.cos(t * 0.42)) * 21;
    }, []),
  );
  return (
    <group ref={group} visible={false}>
      <instancedMesh ref={towers} args={[parts.box, parts.paint, HOMES]} frustumCulled={false} castShadow />
      <instancedMesh ref={crowns} args={[parts.leaf, parts.green, 26]} frustumCulled={false} />
      <group ref={house} position={[0, 0, 0]}>
        {/* The house: two floors, a flat roof and warm windows */}
        <group position={[-17, 0, -176]}>
          <mesh geometry={parts.box} material={parts.lilac} position={[0, 4.6, 0]} scale={[13, 9.4, 9]} castShadow />
          {[0.3, 4.8, 9.4].map((y) => (
            <mesh key={y} geometry={parts.box} material={parts.trim} position={[0, y, 0]} scale={[13.6, 0.5, 9.6]} />
          ))}
          {[-4, 0, 4].flatMap((x) =>
            [2.6, 7.2].map((y) => (
              <mesh key={`${x}${y}`} geometry={parts.box} material={parts.pane} position={[x, y, 4.52]} scale={[2.3, 2.2, 0.1]} />
            )),
          )}
        </group>
        {/* The glass lift */}
        <group position={[13.5, 0, -170]}>
          {[-1, 1].flatMap((x) =>
            [-1, 1].map((z) => (
              <mesh key={`${x}${z}`} geometry={parts.post} material={parts.frame} position={[x * 2.2, 14, z * 2.2]} scale={[1.6, 29, 1.6]} />
            )),
          )}
          {[0.5, 7.5, 14.5, 21.5, 28.4].map((y) => (
            <mesh key={y} geometry={parts.box} material={parts.frame} position={[0, y, 0]} scale={[4.8, 0.22, 4.8]} />
          ))}
          <mesh geometry={parts.box} material={parts.glass} position={[0, 14.4, 0]} scale={[4.4, 28, 4.4]} />
          <group ref={cab}>
            <mesh geometry={parts.box} material={parts.cab} scale={[3.4, 3.4, 3.4]} />
          </group>
        </group>
      </group>
    </group>
  );
}
const RISE_SOFT: [number, number] = [0.035, 0.15];
const SINK_SOFT: [number, number] = [0.31, 0.37];

const GATES = LITE ? 18 : 30;
const STRIDE = 6.4;

/** One shrine gate: two leaning posts on dark feet, a straight beam, and a curved one on top. */
function torii() {
  const parts: BufferGeometry[] = [];
  const add = (g: BufferGeometry, dark: number) => {
    const flat = g.index ? g.toNonIndexed() : g;
    const count = flat.getAttribute("position").count;
    flat.setAttribute("color", new BufferAttribute(new Float32Array(count * 3).fill(dark), 3));
    flat.clearGroups();
    parts.push(flat);
  };
  for (const side of [-1, 1]) {
    const post = new CylinderGeometry(0.36, 0.42, 9.4, 18);
    post.rotateZ(side * 0.035);
    post.translate(side * 3.5, 3.7, 0);
    add(post, 1);
    const foot = new CylinderGeometry(0.5, 0.52, 1.8, 18);
    foot.translate(side * 3.66, 0, 0);
    add(foot, 0.06);
  }
  const tie = new BoxGeometry(9, 0.6, 0.42);
  tie.translate(0, 6.6, 0);
  add(tie, 1);
  const crest = new BoxGeometry(0.5, 0.95, 0.5);
  crest.translate(0, 7.35, 0);
  add(crest, 0.16);
  for (const [w, h, y, dark] of [
    [10.6, 0.56, 8.1, 1],
    [11.4, 0.44, 8.6, 0.1],
  ] as const) {
    const beam = new BoxGeometry(w, h, 0.62, 18, 1, 1);
    const at = beam.getAttribute("position");
    // The ends sweep upwards.
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + Math.pow(Math.abs(at.getX(i)) / 5.7, 3) * 0.62);
    beam.computeVertexNormals();
    beam.translate(0, y, 0);
    add(beam, dark);
  }
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

/** What grows on one gate: vines hanging from its beams, ivy up its posts, reeds at its feet. */
function growth() {
  const position: number[] = [];
  const root: number[] = [];
  const color: number[] = [];
  const normal: number[] = [];
  let n = 0;
  /** One leaf: a long diamond of two triangles, folded a little along its middle. */
  const leaf = (x: number, y: number, z: number, long: number, wide: number, turn: number, tip: number, late: number) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const [up, out] = [Math.sin(tip) * long, Math.cos(tip) * long];
    const end = [s * out, up, c * out] as const;
    const side = [c * wide, 0, -s * wide] as const;
    const mid = [end[0] * 0.45, end[1] * 0.45 + wide * 0.3, end[2] * 0.45] as const;
    const left = mid.map((v, i) => v - (side[i] ?? 0)) as [number, number, number];
    const right = mid.map((v, i) => v + (side[i] ?? 0)) as [number, number, number];
    const shade = 0.35 + pick(n, 5) * 0.85;
    const dry = pick(n, 6) > 0.9 ? 1 : 0;
    const paint = [0.075 + dry * 0.2, 0.17 + dry * 0.01, 0.018].map((v) => v * shade);
    for (const corner of [[0, 0, 0], left, right, right, left, end] as const) {
      position.push(...corner);
      root.push(x, y, z, late);
      color.push(...paint);
      normal.push(s * 0.4, 0.85, c * 0.4);
    }
    n += 1;
  };
  const strands = LITE ? 14 : 30;
  for (let i = 0; i < strands; i++) {
    const x = (pick(i, 41) - 0.5) * 9.6;
    const top = pick(i, 42) > 0.45 ? 7.9 : 6.3;
    const long = 0.8 + Math.pow(pick(i, 43), 1.7) * 4.4;
    const z = (pick(i, 44) - 0.5) * 0.7;
    for (let d = 0; d < long; d += LITE ? 0.2 : 0.11) {
      leaf(x + Math.sin(d * 2 + i) * 0.12, top - d, z + Math.cos(d * 1.6 + i) * 0.1, 0.17 + pick(n, 1) * 0.13, 0.05, pick(n, 2) * 6.3, -0.5 - pick(n, 3) * 0.7, 0.4 + (d / long) * 0.6);
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < (LITE ? 60 : 170); i++) {
      // Ivy winds round the post, thick below and thin above.
      const y = Math.pow(pick(i, 51 + side), 1.6) * 7.6;
      const a = y * 1.5 + pick(i, 53 + side) * 2.4;
      const r = 0.46;
      leaf(side * (3.5 + (3.7 - y) * 0.035) + Math.sin(a) * r, y, Math.cos(a) * r, 0.15 + pick(n, 1) * 0.12, 0.075, a, 0.1 - pick(n, 3) * 0.7, (y / 7.6) * 0.8);
    }
    for (let i = 0; i < (LITE ? 14 : 30); i++) {
      const a = pick(i, 61 + side) * 6.3;
      const r = 0.5 + pick(i, 63 + side) * 1.3;
      leaf(side * 3.7 + Math.sin(a) * r, -0.3, Math.cos(a) * r, 0.9 + pick(n, 1) * 1.5, 0.028, a, 1.05 + pick(n, 3) * 0.4, pick(n, 4) * 0.4);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(color), 3));
  g.setAttribute("root", new BufferAttribute(new Float32Array(root), 4));
  return g;
}

/** How far the path has run. */
const runAt = (a: number) => Math.max(0, a - 0.33) * 460;
const FIRST_RUN = runAt(0.34);

/** Fushimi Inari's world: gates closing round the visitor, and four times passing between them. */
function GateWorld() {
  const camera = useThree((s) => s.camera);
  const parts = useMemo(() => {
    const paint = new MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.46,
      envMapIntensity: 0.4,
      vertexColors: true,
    });
    const flow = { uTime: { value: 0 }, uNoise: { value: noiseTexture() } };
    paint.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, flow);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float era;\nvarying vec3 vSpot;\nvarying vec3 vUp;\nvarying float vOwn;\nvarying float vEra;")
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvSpot = position;\nvUp = normal;\nvOwn = fract(float(gl_InstanceID) * 0.618);\nvEra = era;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vSpot;\nvarying vec3 vUp;\nvarying float vOwn;\nvarying float vEra;\nuniform sampler2D uNoise;",
        )
        .replace(
          "#include <color_fragment>",
          /* glsl */ `
          float meiji = clamp(vEra, 0.0, 1.0), today = clamp(vEra - 1.0, 0.0, 1.0), wild = clamp(vEra - 2.0, 0.0, 1.0);
          float dark = vColor.r;
          vec2 at = vec2(vSpot.x * 0.8 + vSpot.z * 1.7, vSpot.y) * 0.11 + vOwn;
          float big = texture2D(uNoise, at).g;
          float mid = texture2D(uNoise, at * 4.1 + 0.4).g;
          float fine = texture2D(uNoise, vec2(at.x * 23.0, at.y * 5.0)).g;
          float flake = big * 0.5 + mid * 0.36 + fine * 0.2;
          // Edo: bare timber gone silver and brown, with the last of an old red in its hollows.
          float grain = texture2D(uNoise, vec2(vSpot.x * 0.9 + vSpot.z * 1.3 + vOwn * 7.0, vSpot.y * 0.05 + vSpot.x * 0.04)).g;
          vec3 timber = mix(vec3(0.035, 0.02, 0.01), vec3(0.17, 0.105, 0.055), smoothstep(0.25, 0.75, grain * 0.7 + fine * 0.3));
          timber = mix(timber, vec3(0.17, 0.026, 0.01), smoothstep(0.52, 0.6, big * 0.6 + mid * 0.4) * 0.55);
          // Meiji: lacquer so dark that it is nearly black. Today: fresh, even red with black feet and crown.
          vec3 lacquer = vec3(0.036, 0.007, 0.006);
          vec3 fresh = vec3(0.86, 0.04, 0.008) * dark;
          vec3 last = vec3(0.262, 0.018, 0.007) * dark;
          diffuseColor.rgb = mix(mix(mix(timber, lacquer, meiji), fresh, today), last, wild);
          // The future: the red has flaked down to grey wood, and moss is climbing over the rest.
          float worn = smoothstep(0.47, 0.51, flake) * wild;
          vec3 wood = mix(vec3(0.045, 0.03, 0.017), vec3(0.15, 0.108, 0.062), fine);
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.5 + 0.5 * mid, wild), wood, worn);
          float climb = (1.0 - smoothstep(-1.0, 8.5, vSpot.y)) * 0.32 + max(0.0, vUp.y) * 0.6 + 0.04;
          float moss = smoothstep(0.6, 0.7, big * 0.36 + mid * 0.3 + fine * 0.2 + climb) * wild;
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.03, 0.07, 0.01), vec3(0.17, 0.27, 0.035), fine), moss);`,
        )
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(mix(0.92, 0.2, clamp(vEra, 0.0, 1.0)), 0.4, clamp(vEra - 1.0, 0.0, 1.0)), 0.95, clamp(vEra - 2.0, 0.0, 1.0));");
    };
    const leaves = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      side: DoubleSide,
    });
    leaves.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, flow);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 root;\nattribute float era;\nuniform float uTime;")
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `
          // Each leaf unfolds from its own spot, the lowest and nearest first, and then sways.
          float grown = smoothstep(root.w * 0.6, root.w * 0.6 + 0.4, clamp(era - 2.0, 0.0, 1.0));
          // The ones about to brush past the visitor fold away, so none ever fills the view.
          float away = length((modelViewMatrix * instanceMatrix * vec4(root.xyz, 1.0)).xyz);
          grown *= smoothstep(2.6, 7.0, away);
          vec3 transformed = root.xyz + position * grown;
          float loose = clamp((8.0 - root.y) * 0.12, 0.0, 1.0);
          transformed.x += sin(uTime * 0.9 + root.y * 0.7 + float(gl_InstanceID)) * 0.07 * loose;
          transformed.z += cos(uTime * 0.7 + root.x + float(gl_InstanceID)) * 0.05 * loose;`,
        );
    };
    // Every gate knows for itself which time it has reached.
    const era = new InstancedBufferAttribute(new Float32Array(GATES), 1).setUsage(DynamicDrawUsage);
    const shapes = { gate: torii(), growth: growth() };
    const trims = TIMES.map((time, i) => ({ shape: trim(time), skin: eraPaint(i) }));
    [shapes.gate, shapes.growth, ...trims.map((one) => one.shape)].forEach((g) => g.setAttribute("era", era));
    return { ...shapes, paint, leaves, flow, era, trims, lands: TIMES.map(land), ground: eraPaint() };
  }, []);
  useEffect(
    () => () => {
      parts.gate.dispose();
      parts.growth.dispose();
      parts.paint.dispose();
      parts.leaves.dispose();
      parts.ground.dispose();
      parts.lands.forEach((shape) => shape.dispose());
      parts.trims.forEach(({ shape, skin }) => {
        shape.dispose();
        skin.dispose();
      });
    },
    [parts],
  );
  const gates = useRef<InstancedMesh>(null);
  const plants = useRef<InstancedMesh>(null);
  const dress = useRef<(InstancedMesh | null)[]>([]);
  const places = useRef<(Mesh | null)[]>([]);
  const train = useRef<Mesh>(null);
  const lean = useMemo(() => ({ q: new Quaternion(), e: new Euler(), s: new Vector3(), at: new Vector3() }), []);
  const m = useMemo(() => new Matrix4(), []);
  const place = useCallback(
    (k: number) => {
      const mesh = gates.current;
      if (!mesh) return;
      const a = shareOf(ARCHIVE, journey.current);
      // The path runs on under the visitor, faster than they really move.
      const run = runAt(a);
      // When the film opens, the gates grow wide and frame it instead of crossing it.
      const wide = 1 + 3.6 * smooth(0.555, 0.6, a);
      for (let i = 0; i < GATES; i++) {
        const far = (((i * STRIDE - run) % (GATES * STRIDE)) + GATES * STRIDE) % (GATES * STRIDE);
        // The first gates would rise straight through the visitor's eyes, so those wait until they
        // come round again from the far end.
        const first = (((i * STRIDE - FIRST_RUN) % (GATES * STRIDE)) + GATES * STRIDE) % (GATES * STRIDE);
        const early = first < 24 && run - FIRST_RUN < first;
        const up = early ? 0 : smooth(0, 1, Math.min(1, Math.max(0, k * 2 - (far / (GATES * STRIDE)) * 0.9)));
        // Once nobody looks after them, they lean and settle, a few of them badly.
        const time = eraAt(a, far / (GATES * STRIDE));
        const wild = Math.max(0, time - 2);
        parts.era.setX(i, time);
        const bad = pick(i, 31) > 0.8 ? 2.4 : 1;
        const tip = (pick(i, 32) - 0.5) * 0.075 * bad * wild;
        lean.q.setFromEuler(lean.e.set((pick(i, 33) - 0.5) * 0.09 * wild, (pick(i, 34) - 0.5) * 0.16 * wild, tip));
        lean.s.set(wide, wide * 0.92, 1 + (wide - 1) * 0.4);
        lean.at.set(
          0,
          -11 * wide * (1 - up) - pick(i, 35) * 0.8 * bad * wild,
          camera.position.z + 3 - far * (1 + (wide - 1) * 0.35),
        );
        m.compose(lean.at, lean.q, lean.s);
        mesh.setMatrixAt(i, m);
        plants.current?.setMatrixAt(i, m);
        dress.current.forEach((one) => one?.setMatrixAt(i, m));
      }
      parts.era.needsUpdate = true;
      const [here, ahead] = [eraAt(a), eraAt(a, 1)];
      if (plants.current) {
        plants.current.visible = ahead > 2.01;
        plants.current.instanceMatrix.needsUpdate = true;
      }
      dress.current.forEach((one, i) => {
        if (!one) return;
        one.visible = here < i + 0.6 && ahead > i - 0.6;
        one.instanceMatrix.needsUpdate = true;
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    [camera, lean, m, parts],
  );
  const group = useWorld(RISE_GATE, SINK_GATE, 0, place);
  useTick(
    useCallback(
      (t: number) => {
        const a = shareOf(ARCHIVE, journey.current);
        // The land of each time comes up out of the sea and goes back into it.
        places.current.forEach((one, i) => {
          if (!one) return;
          const up = landAt(a, i);
          one.visible = up > 0.001;
          one.position.y = -(DEPTHS[i] ?? 50) * (1 - up);
        });
        if (train.current) {
          const way = CALM ? 0.36 : (t * 0.045) % 1;
          train.current.position.x = -170 + way * 340;
        }
        parts.flow.uTime.value = t;
      },
      [parts],
    ),
  );
  return (
    <group ref={group} visible={false}>
      <instancedMesh ref={gates} args={[parts.gate, parts.paint, GATES]} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh ref={plants} args={[parts.growth, parts.leaves, GATES]} frustumCulled={false} visible={false} />
      {parts.trims.map(({ shape, skin }, i) => (
        <instancedMesh
          key={TIMES[i] ?? i}
          ref={(one) => {
            dress.current[i] = one;
          }}
          args={[shape, skin, GATES]}
          frustumCulled={false}
          visible={false}
        />
      ))}
      {parts.lands.map((shape, i) => (
        <mesh
          key={TIMES[i] ?? i}
          ref={(one) => {
            places.current[i] = one;
          }}
          geometry={shape}
          material={parts.ground}
          frustumCulled={false}
          visible={false}
        >
          {TIMES[i] === "today" && (
            <mesh ref={train} position={[0, 12.7, -222]}>
              <boxGeometry args={[58, 2.7, 2.8]} />
              <meshStandardMaterial color="#f4f7fa" roughness={0.3} />
              <mesh position={[0, 0.35, 0]}>
                <boxGeometry args={[56, 0.75, 2.86]} />
                <meshStandardMaterial color="#0d2236" roughness={0.1} />
              </mesh>
              <mesh position={[0, -0.5, 0]}>
                <boxGeometry args={[58.05, 0.24, 2.86]} />
                <meshStandardMaterial color="#1f6fe0" roughness={0.4} />
              </mesh>
            </mesh>
          )}
        </mesh>
      ))}
    </group>
  );
}
/** How far below the sea each land waits. */
const DEPTHS = [86, 60, 78];
const RISE_GATE: [number, number] = [0.34, 0.398];
const SINK_GATE: [number, number] = [0.695, 0.745];

/** This site's own world: the stone peels away to the lines it is made of, then comes back. */
function WireWorld() {
  const stone = useStone();
  const parts = useMemo(() => {
    const flow = { uPeel: { value: 0 }, uBuild: { value: 0 }, uTime: { value: 0 } };
    const skin = stone.clone();
    skin.side = 2;
    skin.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, flow);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute vec3 corner;\nvarying vec3 vCorner;\nvarying vec3 vPlace;",
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vCorner = corner;
          #ifdef USE_INSTANCING
            vPlace = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          #else
            vPlace = (modelMatrix * vec4(position, 1.0)).xyz;
          #endif`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vCorner;\nvarying vec3 vPlace;\nuniform float uPeel, uBuild, uTime;",
        )
        .replace(
          "#include <map_fragment>",
          /* glsl */ `#include <map_fragment>
          // The peel runs from the top down, and the stone is laid again from the ground up.
          float ragged = sin(vPlace.x * 1.7) * 0.5 + sin(vPlace.z * 2.3 + vPlace.y) * 0.5;
          float bare = max(
            smoothstep(0.0, 1.2, vPlace.y - (50.0 - uPeel * 56.0) + ragged) - 0.0,
            0.0) * step(0.001, uPeel) * smoothstep(-0.2, 1.0, vPlace.y - (uBuild * 56.0 - 4.0) + ragged);
          vec3 d = fwidth(vCorner);
          vec3 near3 = smoothstep(vec3(0.0), d * 1.3, vCorner);
          // Where the triangles are too small to see, their lines fade instead of piling up.
          float dense = max(d.x, max(d.y, d.z));
          float wire = (1.0 - min(near3.x, min(near3.y, near3.z))) * clamp(1.35 - dense * 3.4, 0.0, 1.0);
          if (bare > 0.5 && wire < 0.12) discard;`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `#include <emissivemap_fragment>
          float front = exp(-pow((vPlace.y - (50.0 - uPeel * 56.0)) / 0.9, 2.0)) * step(0.001, uPeel) * step(uPeel, 0.999)
            + exp(-pow((vPlace.y - (uBuild * 56.0 - 4.0)) / 0.9, 2.0)) * step(0.001, uBuild) * step(uBuild, 0.999);
          if (bare > 0.5) {
            diffuseColor.rgb = vec3(0.0);
            totalEmissiveRadiance = vec3(0.16, 0.62, 0.95) * wire * (0.7 + 0.3 * sin(vPlace.y * 0.6 - uTime * 2.0));
          }
          totalEmissiveRadiance += vec3(0.5, 0.9, 1.0) * front * 2.2;`,
        );
    };
    const cornered = (g: BufferGeometry) => {
      const flat = g.index ? g.toNonIndexed() : g;
      const count = flat.getAttribute("position").count;
      const corner = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) corner[i * 3 + (i % 3)] = 1;
      flat.setAttribute("corner", new BufferAttribute(corner, 3));
      return flat;
    };
    const grid = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uShow: { value: 0 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vAt = (modelMatrix * vec4(position, 1.0)).xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uShow, uTime;
        varying vec2 vAt;
        void main() {
          vec2 cell = vAt / 5.0;
          vec2 w = fwidth(cell);
          vec2 f = abs(fract(cell - 0.5) - 0.5);
          vec2 line2 = (1.0 - smoothstep(vec2(0.0), w * 1.4, f)) * clamp(1.4 - w * 2.2, 0.0, 1.0);
          float line = max(line2.x, line2.y);
          float far = length(vAt - vec2(0.0, -150.0));
          float front = uShow * 260.0;
          float seen = (1.0 - smoothstep(front - 30.0, front, far)) * (1.0 - smoothstep(60.0, 240.0, far));
          float pulse = 0.65 + 0.35 * sin(far * 0.16 - uTime * 2.2);
          gl_FragColor = vec4(vec3(0.14, 0.56, 0.9) * line * pulse, line * seen * 0.7);
        }`,
    });
    return {
      flow,
      skin,
      grid,
      temple: cornered(gateStone()),
      rock: cornered(seaRock(3)),
      disc: new CircleGeometry(260, 64),
    };
  }, [stone]);
  useEffect(
    () => () => {
      [parts.skin, parts.grid, parts.temple, parts.rock, parts.disc].forEach((part) => part.dispose());
    },
    [parts],
  );
  const body = useRef<Group>(null);
  const place = useCallback((k: number) => {
    if (body.current) body.current.position.y = -52 * (1 - k);
  }, []);
  const group = useWorld(RISE_WIRE, SINK_WIRE, 0.045, place);
  useTick(
    useCallback(
      (t: number) => {
        const a = shareOf(ARCHIVE, journey.current);
        parts.flow.uPeel.value = smooth(0.765, 0.825, a);
        parts.flow.uBuild.value = smooth(0.915, 0.965, a);
        parts.flow.uTime.value = t;
        set(parts.grid, {
          uShow: smooth(0.765, 0.83, a) * (1 - smooth(0.92, 0.97, a)),
          uTime: t,
        });
      },
      [parts],
    ),
  );
  return (
    <group ref={group} visible={false}>
      <group ref={body}>
        <mesh geometry={parts.temple} material={parts.skin} position={[0, 0, -196]} />
        {(
          [
            [-34, -176, 24, 0.4],
            [36, -182, 30, 2.1],
            [-52, -214, 36, 4.2],
            [58, -226, 40, 5.3],
          ] as const
        ).map(([x, z, r, turn]) => (
          <mesh key={x} geometry={parts.rock} material={parts.skin} position={[x, -4, z]} rotation-y={turn} scale={[r, r * 1.05, r]} />
        ))}
      </group>
      <mesh geometry={parts.disc} material={parts.grid} rotation-x={-Math.PI / 2} position={[0, 0.22, -150]} />
    </group>
  );
}
const RISE_WIRE: [number, number] = [0.72, 0.775];
const SINK_WIRE: [number, number] = [0.975, 1];

/** Three projects, each taking over the sea and the sky in its turn. */
export function Archive({ onOpen }: { onOpen: (p: Project) => void }) {
  return (
    <>
      <SoftWorld />
      <GateWorld />
      <WireWorld />
      {PROJECTS.map((project) => (
        <Wall key={project.id} project={project} onOpen={onOpen} />
      ))}
      <Spill />
    </>
  );
}
