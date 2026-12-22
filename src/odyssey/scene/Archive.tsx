import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTexture } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import {
  BoxGeometry,
  BufferAttribute,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Matrix4,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Group,
  type InstancedMesh,
  type Mesh,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PROJECTS, type Project } from "../content";
import { ARCHIVE, journey, shareOf } from "../progress";
import { cursor } from "./cursor";
import { set } from "./Eruption";
import { gateStone } from "./gateStone";
import { LITE } from "./quality";
import { reflected } from "./reflected";
import { seaRock } from "./seaRock";
import { useStone, useTick } from "./stone";
import { smooth } from "./track";
import { useClip } from "./useClip";
import { wrapMaterial } from "./wrap";

const SCREEN = { w: 18, h: 10.125 };
/** How far the wall stands from the visitor, and where its edges fall on a level gaze. */
const REACH = 13.5;
const WIDE = { low: -0.09, high: 0.34, arc: 1.62, back: 0 };
/** A tall screen sees less of the curve, so its wall bends tighter and sits higher. */
const TALL = { low: 0.04, high: 0.5, arc: 2.1, back: 0.62 };

/** A project's film on a curved wall that unrolls out of the sea and runs round the visitor. */
function Wall({ project, onOpen }: { project: Project; onOpen: (p: Project) => void }) {
  const image = useTexture(project.image);
  useMemo(() => {
    image.colorSpace = NoColorSpace;
    image.needsUpdate = true;
  }, [image]);
  const [from, to] = project.wall;
  const clip = useClip(project.video, from - 0.012, to + 0.012);
  const parts = useMemo(
    () => ({ sheet: new PlaneGeometry(SCREEN.w, SCREEN.h, 128, 1), wall: wrapMaterial(image) }),
    [image],
  );
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  useEffect(() => {
    if (parts.wall.uniforms["uFilm"]) parts.wall.uniforms["uFilm"].value = clip ?? image;
  }, [clip, image, parts]);

  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const [hovered, setHovered] = useState(false);
  const mesh = useRef<Mesh>(null);
  const open = useRef(0);

  useTick(
    useCallback(
      (t: number, delta: number) => {
        const p = journey.current;
        const want = smooth(from, from + 0.007, p) * (1 - smooth(to - 0.006, to, p));
        open.current += (want - open.current) * (1 - Math.exp(-delta * 5));
        const m = mesh.current;
        if (!m) return;
        m.visible = open.current > 0.004;
        if (!m.visible) return;
        const shape = size.width < size.height ? TALL : WIDE;
        const { uniforms } = parts.wall;
        const back = REACH * shape.back;
        const { x, y, z } = camera.position;
        (uniforms["uPanel"]?.value as Matrix4 | undefined)?.makeTranslation(x, -7, z - 17);
        // The wall travels with the visitor, so it surrounds them wherever they drift.
        (uniforms["uAxis"]?.value as Vector3 | undefined)?.set(x, y, z - back);
        (uniforms["uSpan"]?.value as Vector2 | undefined)?.set(
          shape.low * REACH,
          shape.high * REACH,
        );
        set(parts.wall, {
          uFace: Math.PI,
          uRadius: REACH - back,
          uArc: shape.arc,
          uOpen: open.current,
          uTime: t,
          uGlow: hovered ? 1.06 : 1,
          uDrift: cursor.value.x * 0.012,
        });
      },
      [camera, from, hovered, parts, size, to],
    ),
  );

  return (
    <mesh
      ref={mesh}
      geometry={parts.sheet}
      material={parts.wall}
      frustumCulled={false}
      renderOrder={2}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "";
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onOpen(project);
      }}
    />
  );
}

/** How far a project's world has come up, and how far its image in the water runs ahead of it. */
function useWorld(rise: [number, number], sink: [number, number], early: number, place: (k: number) => void) {
  const group = useRef<Group>(null);
  const now = useRef({ k: 0, sea: 0 });
  useTick(
    useCallback(() => {
      const a = shareOf(ARCHIVE, journey.current);
      const gone = 1 - smooth(sink[0], sink[1], a);
      const k = smooth(rise[0], rise[1], a) * gone;
      now.current = { k, sea: Math.max(k, smooth(rise[0] - early, rise[0] - early * 0.3, a) * gone) };
      if (group.current) {
        group.current.visible = k > 0.001;
        if (k > 0.001) place(k);
      }
    }, [early, place, rise, sink]),
  );
  useEffect(() => {
    // The sea shows the next world while the air above it is still empty.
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
          float pane = smoothstep(0.3 + soft.x, 0.3 - soft.x, f.x) * smoothstep(0.3 + soft.y, 0.3 - soft.y, f.y) * step(abs(vSide.y), 0.5);
          pane *= smoothstep(0.9, 0.3, max(soft.x, soft.y));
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
  const group = useWorld(RISE_SOFT, SINK_SOFT, 0.05, place);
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

const LACQUER: [number, string, string, number][] = [
  // when, paint, glow, strength of the glow
  [0.41, "#c2361a", "#ff5a1e", 0.05],
  [0.44, "#8f3a28", "#ffb060", 0.02],
  [0.48, "#e23a1c", "#ff6a30", 0.03],
  [0.52, "#10131f", "#2fe6ff", 1.6],
];

/** Fushimi Inari's world: gates closing round the visitor, and four eras passing between them. */
function GateWorld() {
  const camera = useThree((s) => s.camera);
  const parts = useMemo(() => {
    const paint = new MeshStandardMaterial({
      color: "#c2361a",
      roughness: 0.42,
      vertexColors: true,
      emissiveIntensity: 0,
    });
    const flow = { uNeon: { value: 0 }, uTime: { value: 0 } };
    paint.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, flow);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;\nuniform float uNeon, uTime;")
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `#include <emissivemap_fragment>
          // In 2126 light runs through the old gates in thin lines.
          float upright = step(vSpot.y, 6.2);
          float slot = mix(abs(vSpot.y - 8.35), abs(abs(vSpot.x) - 3.5 - (3.7 - vSpot.y) * 0.035), upright);
          float strip = smoothstep(0.075, 0.03, slot) * step(0.0, normal.z + 0.2);
          float run = 0.6 + 0.4 * sin(vSpot.y * 2.2 - uTime * 2.4);
          totalEmissiveRadiance *= mix(1.0, 0.02 + strip * run * 2.2, uNeon);`,
        );
    };
    return { gate: torii(), paint, flow, colors: LACQUER.map(([, a, b]) => [new Color(a), new Color(b)] as const) };
  }, []);
  useEffect(
    () => () => {
      parts.gate.dispose();
      parts.paint.dispose();
    },
    [parts],
  );
  const gates = useRef<InstancedMesh>(null);
  const m = useMemo(() => new Matrix4(), []);
  const place = useCallback(
    (k: number) => {
      const mesh = gates.current;
      if (!mesh) return;
      const a = shareOf(ARCHIVE, journey.current);
      // The path runs on under the visitor, faster than they really move.
      const run = Math.max(0, a - 0.33) * 460;
      // When the film opens, the gates grow wide and frame it instead of crossing it.
      const wide = 1 + 3.6 * smooth(0.555, 0.6, a);
      for (let i = 0; i < GATES; i++) {
        const far = (((i * STRIDE - run) % (GATES * STRIDE)) + GATES * STRIDE) % (GATES * STRIDE);
        const up = smooth(0, 1, Math.min(1, Math.max(0, k * 2 - (far / (GATES * STRIDE)) * 0.9)));
        m.makeScale(wide, wide * 0.92, 1 + (wide - 1) * 0.4);
        m.setPosition(0, -11 * wide * (1 - up), camera.position.z + 3 - far * (1 + (wide - 1) * 0.35));
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [camera, m],
  );
  const group = useWorld(RISE_GATE, SINK_GATE, 0.05, place);
  useTick(
    useCallback(
      (t: number) => {
        const a = shareOf(ARCHIVE, journey.current);
        let i = LACQUER.findIndex(([at]) => at > a);
        if (i < 0) i = LACQUER.length - 1;
        const j = Math.max(0, i - 1);
        const [from, to] = [LACQUER[j], LACQUER[i]];
        const [ca, cb] = [parts.colors[j], parts.colors[i]];
        if (!from || !to || !ca || !cb) return;
        const k = i === j ? 0 : smooth(from[0] + 0.012, to[0], a);
        parts.paint.color.lerpColors(ca[0], cb[0], k);
        parts.paint.emissive.lerpColors(ca[1], cb[1], k);
        parts.paint.emissiveIntensity = from[3] + (to[3] - from[3]) * k;
        parts.flow.uNeon.value = i === LACQUER.length - 1 ? k : 0;
        parts.flow.uTime.value = t;
      },
      [parts],
    ),
  );
  return (
    <group ref={group} visible={false}>
      <instancedMesh ref={gates} args={[parts.gate, parts.paint, GATES]} frustumCulled={false} castShadow receiveShadow />
    </group>
  );
}
const RISE_GATE: [number, number] = [0.345, 0.42];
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
          vec2 line2 = smoothstep(w * 1.4, vec2(0.0), f) * clamp(1.4 - w * 2.2, 0.0, 1.0);
          float line = max(line2.x, line2.y);
          float far = length(vAt - vec2(0.0, -150.0));
          float front = uShow * 260.0;
          float seen = smoothstep(front, front - 30.0, far) * smoothstep(240.0, 60.0, far);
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
    </>
  );
}
