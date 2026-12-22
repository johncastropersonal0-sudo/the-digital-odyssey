import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  LatheGeometry,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  type Group,
  type InstancedMesh,
  type PointLight,
  type Texture,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FORGE } from "../journey";
import {
  BASIN_RADIUS,
  GREAT_RINGS,
  PILLAR_COUNT,
  pillarAngle,
  pillarRise,
  ringPose,
  stage,
} from "./forgeStage";
import { projectUVs } from "./gateStone";
import { AMBER, useStone, useTick } from "./stone";

const PILLAR_HEIGHT = 78;
const FOOT = -8;
const COURSES = 13;
/** How far a pillar's tip leans in over the basin. */
const LEAN = 17;

const lean = (y: number) => LEAN * Math.pow(Math.max(0, y) / PILLAR_HEIGHT, 2.1);
const width = (y: number) => 11.5 - 6.5 * (Math.max(0, y) / PILLAR_HEIGHT);
const depth = (y: number) => 9 - 4.6 * (Math.max(0, y) / PILLAR_HEIGHT);
/** Fixed pseudo-random numbers, so the stonework is the same on every visit. */
const chance = (i: number) => {
  const n = Math.sin(i * 127.1) * 43758.5453;
  return n - Math.floor(n);
};

/** One pillar: a rib of giant blocks curving in over the basin. Its inner face looks at +z. */
function pillarStone() {
  const parts: BufferGeometry[] = [];
  const height = (PILLAR_HEIGHT - FOOT) / COURSES;
  for (let i = 0; i < COURSES; i++) {
    const y = FOOT + (i + 0.5) * height;
    const pitch = Math.atan2(lean(y + 1) - lean(y - 1), 2);
    const lay = (w: number, h: number, d: number, x: number, z: number, seed: number) => {
      const g = new RoundedBoxGeometry(w, h, d, 1, 0.34);
      projectUVs(g, chance(seed) * 3);
      g.rotateX(pitch);
      g.translate(x, y, lean(y) + z);
      parts.push(g);
    };
    const [w, d] = [width(y), depth(y)];
    const rough = chance(i + 3) * 0.9 - 0.45;
    // Two halves with a gap down the middle, where the metal runs.
    for (const side of [-1, 1]) {
      const own = chance(i * 2 + side) * 0.7;
      lay(
        w / 2 - 0.35 + own * 0.4,
        height - 0.16,
        d + own,
        side * (w / 4 + 0.32),
        rough,
        i * 5 + side,
      );
    }
    // Backing stone behind the gap, and a buttress on every third course.
    lay(w * 0.5, height - 0.1, d * 0.72, 0, -d * 0.2, i * 7);
    if (i % 3 === 1 && i < COURSES - 3) {
      lay(w * 1.24, height * 0.34, d * 1.16, 0, rough, i * 11);
    }
  }
  for (const g of parts) g.clearGroups();
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

/** A ribbon following the pillar's inner face, wide enough to hold the seam and its glow. */
function seamRibbon() {
  const rows = 48;
  const position = new Float32Array((rows + 1) * 6);
  const uv = new Float32Array((rows + 1) * 4);
  const index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const y = FOOT + (i / rows) * (PILLAR_HEIGHT - FOOT);
    const half = width(y) * 0.62;
    const z = lean(y) + depth(y) / 2 + 0.75;
    position.set([-half, y, z, half, y, z], i * 6);
    uv.set([-1, i / rows, 1, i / rows], i * 4);
    if (i < rows) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

function seamMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uClimb: { value: 0 }, uHeat: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vSeed;
      void main() {
        vUv = uv;
        vSeed = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.11;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uClimb, uHeat;
      varying vec2 vUv;
      varying float vSeed;
      float wander(float y) {
        return sin(y * 31.0 + vSeed) * 0.05 + sin(y * 83.0 + vSeed * 2.3) * 0.03;
      }
      void main() {
        float y = vUv.y;
        float front = uClimb * 1.06;
        float filled = smoothstep(front, front - 0.05, y);
        if (filled <= 0.0 || uHeat <= 0.0) discard;
        float x = abs(vUv.x - wander(y));
        // Metal streams upwards in slow uneven pulses.
        float flow = 0.6 + 0.4 * sin(y * 42.0 - uTime * 1.6 + sin(y * 17.0 + vSeed) * 2.0);
        float thick = 0.05 + 0.025 * sin(y * 57.0 + vSeed * 1.7);
        float metal = smoothstep(thick, thick * 0.25, x) * (0.55 + 0.45 * flow);
        // Cracks branching off to the sides.
        float branch = abs(fract(y * 13.0 + vSeed + x * 0.9 * sign(vUv.x)) - 0.5);
        float cracks = smoothstep(0.022, 0.0, branch) * smoothstep(0.55, 0.08, x) * step(0.4, fract(floor(y * 13.0) * 0.618 + vSeed));
        float spill = exp(-x * x * 9.0) * smoothstep(1.0, 0.55, abs(vUv.x));
        float edge = exp(-pow((y - front + 0.03) / 0.025, 2.0));
        vec3 deep = vec3(1.0, 0.16, 0.02);
        vec3 hot = vec3(1.0, 0.62, 0.24);
        vec3 color = mix(deep, hot, clamp(metal * (0.4 + uHeat * 0.35), 0.0, 1.0)) * metal * 2.4;
        color += deep * cracks * 1.1 + deep * spill * (0.13 + 0.05 * flow);
        color += hot * edge * exp(-x * x * 90.0) * 0.8;
        gl_FragColor = vec4(color * uHeat * filled * smoothstep(1.0, 0.94, y), 1.0);
      }`,
  });
}

/** A flat-sided metal hoop with a raised lip, like the ring of a giant instrument. */
function hoop(radius: number) {
  // prettier-ignore
  const corners: [number, number][] = [
    [-0.62, -0.3], [-0.62, -1], [-0.5, -1.15], [0.5, -1.15], [0.62, -1], [0.62, -0.45], [0.4, -0.38],
    [0.4, 0.38], [0.62, 0.45], [0.62, 1], [0.5, 1.15], [-0.5, 1.15], [-0.62, 1], [-0.62, 0.3],
    [-0.4, 0.24], [-0.4, -0.24], [-0.62, -0.3],
  ];
  // Every corner twice, so its edges stay crisp instead of being shaded round.
  const g = new LatheGeometry(
    corners.flatMap(([r, y]) => [new Vector2(radius + r, y), new Vector2(radius + r, y)]),
    220,
  );
  g.rotateX(Math.PI / 2);
  // Fine graduation marks on both faces, longer every fifth and a block every thirtieth.
  const teeth: BufferGeometry[] = [g.toNonIndexed()];
  const marks = 240;
  for (let i = 0; i < marks; i++) {
    const block = i % 30 === 0;
    const long = i % 5 === 0;
    const tooth = new BoxGeometry(
      block ? 2 : long ? 0.95 : 0.5,
      block ? 1.1 : 0.09,
      block ? 1.7 : 2.44,
    ).toNonIndexed();
    tooth.translate(radius + (block ? 0 : long ? 0.05 : 0.28), 0, 0);
    tooth.rotateZ((i / marks) * Math.PI * 2);
    teeth.push(tooth);
  }
  for (const part of teeth) part.clearGroups();
  const merged = mergeGeometries(teeth);
  teeth.forEach((part) => part.dispose());
  g.dispose();
  return merged;
}

/** The rock scan's fine detail wrapped tightly round a ring, so the bronze looks hand worked. */
function wornMap(source: Texture | null) {
  if (!source) return null;
  const map = source.clone();
  map.repeat.set(110, 5);
  map.needsUpdate = true;
  return map;
}

const EMBER = new Color("#ff7a26");

/** The Forge's true size: a circle of pillars and three great rings, hidden until it wakes. */
export function Crucible() {
  const stone = useStone();
  const pillar = useMemo(() => pillarStone(), []);
  const ribbon = useMemo(() => seamRibbon(), []);
  const molten = useMemo(() => seamMaterial(), []);
  const hoops = useMemo(() => GREAT_RINGS.map((r) => hoop(r.radius)), []);
  const metal = useMemo(
    () =>
      new MeshStandardMaterial({
        color: "#7d6648",
        metalness: 0.95,
        roughness: 0.46,
        normalMap: wornMap(stone.normalMap),
        normalScale: new Vector2(0.22, 0.22),
        emissive: "#ff4a10",
        emissiveIntensity: 0,
      }),
    [stone],
  );
  const inlays = useMemo(
    () => GREAT_RINGS.map((r) => new TorusGeometry(r.radius - 0.42, 0.13, 6, 220)),
    [],
  );
  const inlay = useMemo(() => new MeshBasicMaterial({ color: EMBER, fog: false }), []);
  useEffect(
    () => () => {
      [metal.normalMap, pillar, ribbon, molten, metal, inlay, ...hoops, ...inlays].forEach(
        (thing) => thing?.dispose(),
      );
    },
    [hoops, inlay, inlays, metal, molten, pillar, ribbon],
  );

  const all = useRef<Group>(null);
  const stones = useRef<InstancedMesh>(null);
  const seams = useRef<InstancedMesh>(null);
  const rings = useRef<(Group | null)[]>([]);
  const work = useMemo(
    () => ({ m: new Matrix4(), at: new Vector3(), q: new Quaternion(), size: new Vector3() }),
    [],
  );
  const up = useMemo(() => new Vector3(0, 1, 0), []);

  const tick = useCallback(
    (t: number) => {
      const group = all.current;
      if (!group) return;
      group.visible = stage.standing;
      if (!group.visible) return;
      for (let i = 0; i < PILLAR_COUNT; i++) {
        const angle = pillarAngle(i);
        const tall = 0.86 + chance(i + 40) * 0.34;
        const sunk = (1 - pillarRise(i)) * (PILLAR_HEIGHT * tall + 6);
        work.at.set(Math.sin(angle) * BASIN_RADIUS, -sunk, Math.cos(angle) * BASIN_RADIUS);
        work.q.setFromAxisAngle(up, angle + Math.PI);
        work.size.set(1, tall, 1);
        work.m.compose(work.at, work.q, work.size);
        stones.current?.setMatrixAt(i, work.m);
        seams.current?.setMatrixAt(i, work.m);
      }
      for (const mesh of [stones.current, seams.current]) {
        if (mesh) mesh.instanceMatrix.needsUpdate = true;
      }
      const { uTime, uClimb, uHeat } = molten.uniforms;
      if (uTime) uTime.value = t;
      if (uClimb) uClimb.value = stage.climb;
      if (uHeat) uHeat.value = stage.embersLeft;

      // Molten metal fills the groove of each ring, and at the peak the bronze itself glows a little.
      metal.emissiveIntensity = Math.max(0, stage.heat - 1.4) * 0.07;
      inlay.color.copy(EMBER).multiplyScalar(0.02 + stage.heat * 1.5);
      rings.current.forEach((ring, i) => {
        if (!ring) return;
        ring.visible = stage.live && (stage.sink < 1 || stage.warming);
        const pose = ringPose(i, stage.unfold, stage.sink, stage.f);
        ring.position.y = FORGE[1] + pose.y;
        ring.rotation.set(pose.x, pose.yaw + Math.sin(t * 0.13 + i * 2) * 0.012, 0, "YXZ");
        const spin = ring.children[0];
        if (spin) spin.rotation.z = t * 0.02 * (i % 2 ? -1 : 1) + stage.f * (i % 2 ? -2.2 : 2.2);
      });
    },
    [inlay, metal, molten, up, work],
  );
  useTick(tick);

  return (
    <>
      <group ref={all} position={[FORGE[0], 0, FORGE[2]]}>
        <instancedMesh ref={stones} args={[pillar, stone, PILLAR_COUNT]} frustumCulled={false} />
        <instancedMesh ref={seams} args={[ribbon, molten, PILLAR_COUNT]} frustumCulled={false} />
        {hoops.map((geometry, i) => (
          <group
            key={GREAT_RINGS[i]?.radius}
            ref={(g) => {
              rings.current[i] = g;
            }}
          >
            <group>
              <mesh geometry={geometry} material={metal} frustumCulled={false} />
              <mesh geometry={inlays[i]} material={inlay} frustumCulled={false} />
            </group>
          </group>
        ))}
      </group>
      <Flood />
    </>
  );
}

/** Kept outside the hidden group: switching a light on and off makes every material rebuild. */
function Flood() {
  const light = useRef<PointLight>(null);
  useTick(
    useCallback(() => {
      if (light.current) light.current.intensity = stage.flood;
    }, []),
  );
  return (
    <pointLight ref={light} position={FORGE} color={AMBER} intensity={0} distance={170} decay={1} />
  );
}
