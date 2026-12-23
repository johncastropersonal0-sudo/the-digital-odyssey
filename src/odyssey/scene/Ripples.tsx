import { useCallback, useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import {
  ClampToEdgeWrapping,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Plane,
  Raycaster,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from "three";
import { FORGE } from "../journey";
import { cross } from "./crossStage";
import { cursor } from "./cursor";
import { DOOR_Z } from "./Doorway";
import { door, swing } from "./doorStage";
import { MARKERS } from "./Gate";
import {
  BASIN_RADIUS,
  GREAT_RINGS,
  PILLAR_COUNT,
  pillarAngle,
  pillarRise,
  ringPose,
  stage,
} from "./forgeStage";
import { CALM, LITE } from "./quality";
import { ripple } from "./ripple";
import { splash } from "./glow";
import { signal } from "./signalStage";
import { useTick } from "./stone";

const TEXELS = LITE ? 160 : 256;
/** Where the pointer rests on the sea, for the glow that follows it. */
export const touch = { value: new Vector4(0, 0, 0, 0) };
const MAX_SOURCES = 30;
const STEP = 1 / 60;

/** Something that disturbs the water: a circle in the sea that bobs, and how hard. */
type Source = { x: number; z: number; radius: number; push: number; beat: number };

/** The wave equation on a grid. Red holds the height now, green the height one step ago. */
function waves() {
  return new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uLast: { value: null },
      uShift: { value: new Vector2() },
      uSpeed: { value: 0.08 },
      uPatch: ripple.uPatch,
      uSources: { value: Array.from({ length: MAX_SOURCES }, () => new Vector4()) },
      uCount: { value: 0 },
      uStir: { value: new Vector4() },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uLast;
      uniform vec2 uShift;
      uniform float uSpeed;
      uniform vec4 uPatch, uStir;
      uniform vec4 uSources[${MAX_SOURCES}];
      uniform int uCount;
      varying vec2 vUv;
      void main() {
        vec2 px = vec2(${(1 / TEXELS).toFixed(8)});
        vec2 at = vUv + uShift;
        vec2 here = texture2D(uLast, at).rg;
        float round4 = texture2D(uLast, at + vec2(px.x, 0.0)).r + texture2D(uLast, at - vec2(px.x, 0.0)).r
          + texture2D(uLast, at + vec2(0.0, px.y)).r + texture2D(uLast, at - vec2(0.0, px.y)).r;
        float corners = texture2D(uLast, at + px).r + texture2D(uLast, at - px).r
          + texture2D(uLast, at + vec2(px.x, -px.y)).r + texture2D(uLast, at + vec2(-px.x, px.y)).r;
        float pull = (round4 * 4.0 + corners - here.r * 20.0) / 6.0;
        float next = here.r * 2.0 - here.g + pull * uSpeed;
        vec2 world = uPatch.xy + (vUv - 0.5) * uPatch.z;
        float cell = uPatch.z * px.x;
        for (int i = 0; i < ${MAX_SOURCES}; i++) {
          if (i >= uCount) break;
          vec4 s = uSources[i];
          float d = (length(world - s.xy) - s.z) / (cell * 1.6);
          next += exp(-d * d) * s.w;
        }
        float d = length(world - uStir.xy) / (uStir.z);
        next += exp(-d * d) * uStir.w;
        // Calms down by itself, and quickly near the edge of the patch.
        vec2 rim = min(vUv, 1.0 - vUv);
        float inside = smoothstep(0.0, 0.09, min(rim.x, rim.y));
        bool lost = at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0;
        next *= mix(0.9, 0.9935, inside);
        gl_FragColor = lost ? vec4(0.0) : vec4(clamp(next, -2.0, 2.0), here.r, 0.0, 1.0);
      }`,
  });
}

/** Everything standing in or moving through the water at this moment. */
function gather(t: number, out: Source[]) {
  out.length = 0;
  const add = (x: number, z: number, radius: number, push: number, beat: number) => {
    if (out.length < MAX_SOURCES && push > 0.0001) out.push({ x, z, radius, push, beat });
  };
  if (stage.f > 0 && stage.f < 1) {
    // Pillars churn the water while they climb; the rings where they cut through its surface.
    const climbing = Math.sin(Math.PI * Math.min(1, stage.rise)) * 1.2;
    for (let i = 0; i < PILLAR_COUNT; i++) {
      const a = pillarAngle(i);
      const moving = pillarRise(i) > 0.01 ? 0.25 + climbing : 0;
      add(Math.sin(a) * BASIN_RADIUS, FORGE[2] + Math.cos(a) * BASIN_RADIUS, 6.2, moving, i * 1.7);
    }
    GREAT_RINGS.forEach((ring, i) => {
      const pose = ringPose(i, stage.unfold, stage.sink, stage.f);
      // Points of the tilted ring that lie at the water's height.
      const height = -(FORGE[1] + pose.y) / (ring.radius * Math.max(0.02, Math.cos(pose.x)));
      if (Math.abs(height) >= 1 || stage.unfold <= 0) return;
      const side = Math.sqrt(1 - height * height) * ring.radius;
      const back = height * ring.radius * Math.sin(pose.x);
      for (const s of [-1, 1]) {
        const x = s * side * Math.cos(pose.yaw) + back * Math.sin(pose.yaw);
        const z = -s * side * Math.sin(pose.yaw) + back * Math.cos(pose.yaw);
        add(x, FORGE[2] + z, 1.4, 1.1, i * 2.1 + s);
      }
    });
    // The instrument hums over the pool below it.
    add(FORGE[0], FORGE[2], 3.4, 0.5 + stage.heat * 0.35, 0);
    return;
  }
  // On the way to the gate: the marker stones, the gate's feet, and the doors as they swing.
  const live = 1 - Math.min(1, Math.max(0, (journeyZ - 30) / 20));
  MARKERS.forEach((mark, i) => {
    if (mark.z > journeyZ + 4) return;
    for (const side of [-1, 1]) add(side * 4.6, mark.z, 0.85, 0.42 * live, i * 1.9 + side);
  });
  for (const side of [-1, 1]) add(side * 10.5, DOOR_Z + 1, 6.4, 0.7, side);
  add(splash.x, splash.z, splash.radius, splash.push, 0);
  if (door.lift > 0.02 && door.lift < 0.9) {
    // Drops and stones let go of the sea, and rings run out from where each one left it.
    for (let i = 0; i < 9; i++) {
      add(Math.sin(i * 2.4) * (7 + i * 1.6), -82 - i * 7.5, 1.1, 1.3 * Math.sin(Math.PI * door.lift), i * 2.3);
    }
  }
  if (door.open > 0.01 && door.open < 0.99) {
    const [c, s] = [Math.cos(swing()), Math.sin(swing())];
    for (const side of [-1, 1]) add(side * (6.3 - 4.6 * c), DOOR_Z - 4.6 * s, 0.6, 1.6, t);
  }
}
let journeyZ = 44;

/** Ripples worked out live on the graphics card, spreading from whatever touches the water. */
export function Ripples() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const work = useMemo(() => {
    const target = () =>
      new WebGLRenderTarget(TEXELS, TEXELS, {
        type: HalfFloatType,
        format: RGBAFormat,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        wrapS: ClampToEdgeWrapping,
        wrapT: ClampToEdgeWrapping,
        depthBuffer: false,
      });
    const material = waves();
    const quad = new Mesh(new PlaneGeometry(1, 1), material);
    quad.frustumCulled = false;
    const scene = new Scene();
    scene.add(quad);
    return {
      pools: [target(), target()] as [WebGLRenderTarget, WebGLRenderTarget],
      material,
      quad,
      scene,
      eye: new OrthographicCamera(),
      ray: new Raycaster(),
      sea: new Plane(new Vector3(0, 1, 0), 0),
      touch: new Vector3(),
      ahead: new Vector3(),
      sources: [] as Source[],
    };
  }, []);
  useEffect(
    () => () => {
      work.pools.forEach((p) => p.dispose());
      work.material.dispose();
      work.quad.geometry.dispose();
      ripple.uRipple.value = null;
    },
    [work],
  );
  const state = useRef({ owed: 0, clock: 0, scene: "" });

  const tick = useCallback(
    (_t: number, delta: number) => {
      const s = state.current;
      const patch = ripple.uPatch.value;
      journeyZ = camera.position.z;
      if (cross.live || signal.g > 0) {
        patch.w = 0;
        return;
      }
      const inForge = stage.f > 0 && stage.f < 1;
      // The patch covers the Forge's whole basin there, and travels with the visitor elsewhere.
      const scene = inForge ? "forge" : "path";
      const width = inForge ? 136 : 76;
      camera.getWorldDirection(work.ahead);
      const cell = width / TEXELS;
      const snap = (v: number) => Math.round(v / cell) * cell;
      const reach = width * 0.4;
      const x = inForge ? FORGE[0] : snap(camera.position.x + work.ahead.x * reach);
      const z = inForge ? FORGE[2] : snap(camera.position.z + work.ahead.z * reach);
      const { uniforms } = work.material;
      const shift = uniforms["uShift"]?.value as Vector2;
      if (scene !== s.scene) {
        s.scene = scene;
        shift.set(9, 9); // off the old grid: start from still water
        patch.w = 0;
      } else {
        shift.set((x - patch.x) / width, (z - patch.y) / width);
      }
      patch.set(x, z, width, patch.w);
      patch.w += (1 - patch.w) * (1 - Math.exp(-delta * 1.4));

      s.owed = Math.min(s.owed + delta, STEP * 2.5);
      const last = gl.getRenderTarget();
      const auto = gl.autoClear;
      gl.autoClear = false;
      gather(s.clock, work.sources);
      camera.updateMatrixWorld();
      const list = uniforms["uSources"]?.value as Vector4[];
      const stir = uniforms["uStir"]?.value as Vector4;
      work.ray.setFromCamera(new Vector2(cursor.value.x, cursor.value.y), camera);
      const hit = work.ray.ray.intersectPlane(work.sea, work.touch);
      if (hit) touch.value.set(hit.x, hit.z, cursor.value.z * (door.turn > 0 ? 0 : 1), 1);
      else touch.value.z = 0;
      const moved = hit ? Math.hypot(hit.x - stir.x, hit.z - stir.y) : 0;
      while (s.owed >= STEP) {
        s.owed -= STEP;
        s.clock += STEP;
        work.sources.forEach((source, i) => {
          // Each source breathes at its own moment, so the circles cross and weave.
          const swell = Math.sin(s.clock * (inForge ? 6.2 : 7.4) + source.beat);
          const rest = 0.55 + 0.45 * Math.sin(s.clock * 0.6 + source.beat * 1.3);
          list[i]?.set(source.x, source.z, source.radius, source.push * swell * rest * 0.012);
        });
        if (uniforms["uCount"]) uniforms["uCount"].value = work.sources.length;
        if (uniforms["uSpeed"]) uniforms["uSpeed"].value = inForge ? 0.1 : 0.075;
        if (hit) {
          const push = CALM ? 0 : Math.min(0.05, moved * 0.03) * Math.sin(s.clock * 9);
          stir.set(hit.x, hit.z, cell * 3.2, moved < 30 ? push : 0);
        } else stir.w = 0;
        const [from, to] = work.pools;
        if (uniforms["uLast"]) uniforms["uLast"].value = from.texture;
        gl.setRenderTarget(to);
        gl.render(work.scene, work.eye);
        work.pools.reverse();
        shift.set(0, 0);
        ripple.uRipple.value = to.texture;
      }
      gl.autoClear = auto;
      gl.setRenderTarget(last);
    },
    [camera, gl, work],
  );
  useTick(tick);
  return null;
}
