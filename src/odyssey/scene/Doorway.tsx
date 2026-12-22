import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  PlaneGeometry,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Group,
  type Mesh,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GATE_Z } from "../journey";
import { LEAF, door, gap, swing } from "./doorStage";
import { set } from "./Eruption";
import { stage } from "./forgeStage";
import { projectUVs } from "./gateStone";
import { noiseTexture } from "./noise";
import { LITE } from "./quality";
import { signal } from "./signalStage";
import { useStone, useTick } from "./stone";

const TOP = 37;
/** The doors stand a little inside the passage, and swing away from the visitor. */
export const DOOR_Z = GATE_Z + 3;
const HINGE = 6.3;
/** Where the rays in the mist come from, far behind the doors. */
const SOURCE = new Vector3(0, 16, DOOR_Z - 25);
const MIST = { width: 58, height: 42, depth: 84 };

/** One carved leaf, hinged at x = 0 and reaching to x = LEAF. Its face looks at +z. */
function leafStone() {
  const parts: BufferGeometry[] = [];
  const slab = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.16);
    projectUVs(g, parts.length * 0.21);
    g.translate(x, y, z);
    parts.push(g);
  };
  const height = TOP + 2.4;
  const middle = TOP - height / 2 - 0.12;
  slab(LEAF, height, 0.9, LEAF / 2, middle, 0);
  // Raised borders and rails, so the slab reads as something built.
  slab(0.62, height, 0.5, 0.42, middle, 0.55);
  slab(0.5, height, 0.42, LEAF - 0.36, middle, 0.52);
  for (const y of [1.1, 8, 22, 29, TOP - 0.9]) slab(LEAF, 0.7, 0.44, LEAF / 2, y, 0.53);
  for (const r of [5.55, 3.05]) {
    const half = new TorusGeometry(r, r > 4 ? 0.3 : 0.2, 6, 48, Math.PI).toNonIndexed();
    half.rotateZ(Math.PI / 2);
    half.translate(LEAF, 15, 0.45);
    projectUVs(half, 0.4);
    parts.push(half);
  }
  for (const g of parts) g.clearGroups();
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

const light = { transparent: true, depthWrite: false, blending: AdditiveBlending };

/** Lines cut into the stone. They fill with light from the ground up as the visitor reads. */
function carving() {
  return new ShaderMaterial({
    ...light,
    uniforms: { uCharge: { value: 0 }, uTime: { value: 0 }, uGlow: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        // x is measured from the seam between the doors, so both leaves share one drawing.
        vAt = vec2(1.0 - uv.x, uv.y) * vec2(${LEAF.toFixed(2)}, ${TOP.toFixed(1)});
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uCharge, uTime, uGlow;
      varying vec2 vAt;
      float px;
      float line(float d, float w) { return smoothstep(w + px, w - px * 0.2, abs(d)); }
      float ring(vec2 c, float r, float w) { return line(length(vAt - c) - r, w); }
      void main() {
        px = fwidth(vAt.y) + 0.004;
        vec2 c = vec2(0.0, 15.0);
        vec2 q = vAt - c;
        float r = length(q);
        float turn = atan(q.y, q.x) / 6.28318;
        float ink = ring(c, 4.95, 0.05) + ring(c, 4.3, 0.035) + ring(c, 2.45, 0.05) + ring(c, 1.15, 0.045);
        // Fine graduation marks, like the rings of the instrument waiting further on.
        float mark = abs(fract(turn * 72.0) - 0.5);
        float major = step(0.5, fract(floor(turn * 72.0 + 0.5) / 6.0 + 0.999) * 1.2);
        ink += smoothstep(0.45, 0.5, mark) * step(4.3, r) * step(r, mix(4.95, 4.62, major)) * 0.8;
        // Three orbits, each with its own small world.
        for (int i = 0; i < 3; i++) {
          float a = 0.5 + float(i) * 1.05;
          vec2 e = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
          e.y *= 2.3;
          ink += line((length(e) - 3.95) * 0.7, 0.03) * 0.7;
        }
        ink += smoothstep(0.34 + px, 0.3, length(vAt - vec2(2.45, 15.0)));
        ink += smoothstep(0.24 + px, 0.2, length(vAt - vec2(3.4, 18.55)));
        ink += smoothstep(0.24 + px, 0.2, length(vAt - vec2(3.4, 11.45)));
        // The beacon's diamond in the middle, and lines running up and down from it.
        ink += line(abs(q.x) * 1.4 + abs(q.y) - 0.72, 0.05);
        ink += line(vAt.x - 4.55, 0.035) * step(8.8, abs(vAt.y - 18.5) - 0.4 + step(abs(vAt.y - 25.5), 2.6) * 9.0) * step(1.9, vAt.y) * step(vAt.y, 35.4);
        ink += ring(vec2(0.0, 25.5), 2.3, 0.045) + ring(vec2(0.0, 25.5), 1.5, 0.03);
        ink += ring(vec2(0.0, 32.4), 2.7, 0.045) + ring(vec2(0.0, 32.4), 1.9, 0.03);
        ink += ring(vec2(0.0, 4.5), 2.5, 0.045) + ring(vec2(0.0, 4.5), 1.6, 0.03);
        ink = min(ink, 1.0) * step(0.62, vAt.x + step(abs(vAt.y - 15.0), 5.4) + step(abs(vAt.y - 25.5), 2.6) + step(abs(vAt.y - 32.4), 3.0) + step(abs(vAt.y - 4.5), 2.8));
        float front = uCharge * 40.0 - 1.5;
        float lit = smoothstep(front + 1.4, front - 2.2, vAt.y);
        float edge = exp(-pow((vAt.y - front) / 0.9, 2.0)) * step(0.02, uCharge);
        float breath = 0.86 + 0.14 * sin(uTime * 1.4 - vAt.y * 0.35);
        vec3 amber = vec3(1.0, 0.56, 0.2);
        vec3 color = amber * ink * (0.07 + lit * 2.1 * breath) + vec3(1.0, 0.78, 0.5) * ink * edge * 3.0;
        // Light spilling out of the grooves onto the stone.
        float halo = exp(-abs(r - 4.6) * 1.5) + 0.7 * exp(-r * 0.8);
        color += amber * halo * lit * 0.055;
        gl_FragColor = vec4(color * uGlow, 1.0);
      }`,
  });
}

/** The brightness waiting behind the doors: a curtain of slow streaks, white in the middle. */
function curtain() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uNoise: { value: noiseTexture() },
      uTime: { value: 0 },
      uLight: { value: 1 },
      uVeil: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform float uTime, uLight, uVeil;
      varying vec2 vUv;
      void main() {
        float a = texture2D(uNoise, vec2(vUv.x * 0.9, vUv.y * 0.12 - uTime * 0.012)).g;
        float b = texture2D(uNoise, vec2(vUv.x * 2.3 + 0.4, vUv.y * 0.2 + uTime * 0.017)).g;
        float streaks = smoothstep(0.25, 0.85, a * 0.6 + b * 0.5);
        float middle = exp(-pow((vUv.x - 0.5) * 2.4, 2.0));
        float height = mix(1.15, 0.55, smoothstep(0.1, 1.0, vUv.y));
        float body = (0.55 + 0.75 * streaks) * (0.45 + 0.75 * middle) * height;
        vec3 color = mix(vec3(1.0, 0.5, 0.17), vec3(1.0, 0.86, 0.66), clamp(body * 0.8, 0.0, 1.0));
        gl_FragColor = vec4(color * body * uLight * 1.45, uVeil);
      }`,
  });
}

/** Shared by the mist and the dust in it: how much of the doorway's light reaches a point. */
export const BEAM = /* glsl */ `
  uniform float uGap, uPower;
  float beam(vec3 p) {
    float ahead = p.z - ${DOOR_Z.toFixed(1)};
    if (ahead < 0.0) return 0.0;
    float share = ahead / (p.z - ${SOURCE.z.toFixed(1)});
    vec2 at = mix(p.xy, vec2(0.0, ${SOURCE.y.toFixed(1)}), share);
    float soft = 0.1 + ahead * 0.006 + uGap * 0.12;
    float across = smoothstep(uGap + soft, max(0.0, uGap - soft), abs(at.x)) * min(1.0, uGap / (soft * 0.5) + 0.15);
    float up = smoothstep(${(TOP + 1).toFixed(1)}, ${(TOP - 5).toFixed(1)}, at.y);
    float reach = 1.0 / (1.0 + ahead * ahead * 0.0011);
    return across * up * reach * uPower;
  }`;
export const beam = { uGap: { value: 0 }, uPower: { value: 0 } };

/**
 * Real shafts of light: every pixel walks through the mist in front of the doors and adds up
 * the light that gets past them, so the rays widen as the doors swing.
 */
function mistMaterial() {
  return new ShaderMaterial({
    ...light,
    side: BackSide,
    depthTest: false,
    uniforms: { ...beam, uNoise: { value: noiseTexture() }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.0);
        vWorld = at.xyz;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      #define STEPS ${LITE ? 10 : 20}
      uniform sampler2D uNoise;
      uniform float uTime;
      varying vec3 vWorld;
      ${BEAM}
      const vec3 LOW = vec3(${(-MIST.width / 2).toFixed(1)}, -14.0, ${DOOR_Z.toFixed(1)});
      const vec3 HIGH = vec3(${(MIST.width / 2).toFixed(1)}, ${MIST.height.toFixed(1)}, ${(DOOR_Z + MIST.depth).toFixed(1)});
      void main() {
        vec3 way = normalize(vWorld - cameraPosition);
        vec3 a = (LOW - cameraPosition) / way;
        vec3 b = (HIGH - cameraPosition) / way;
        vec3 near3 = min(a, b);
        vec3 far3 = max(a, b);
        float from = max(0.6, max(near3.x, max(near3.y, near3.z)));
        float to = min(far3.x, min(far3.y, far3.z));
        if (to <= from) discard;
        float stride = (to - from) / float(STEPS);
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uTime * 0.7);
        float sum = 0.0;
        for (int i = 0; i < STEPS; i++) {
          vec3 p = cameraPosition + way * (from + (float(i) + jitter) * stride);
          // Below the surface the ray has met the water, and sees the same light mirrored.
          float under = step(p.y, 0.0);
          p.y = abs(p.y);
          float share = (p.z - ${DOOR_Z.toFixed(1)}) / (p.z - ${SOURCE.z.toFixed(1)});
          vec2 at = mix(p.xy, vec2(0.0, ${SOURCE.y.toFixed(1)}), share);
          float rays = texture2D(uNoise, at * vec2(0.055, 0.03) + uTime * vec2(0.004, 0.002)).g;
          float mist = texture2D(uNoise, p.xz * 0.014 + vec2(uTime * 0.006, p.y * 0.012)).g;
          sum += beam(p) * (0.12 + 1.6 * smoothstep(0.36, 0.7, rays)) * (0.35 + mist) * mix(1.0, 0.3, under);
        }
        float air = sum * stride * 0.034;
        vec3 color = mix(vec3(1.0, 0.5, 0.2), vec3(1.0, 0.8, 0.56), clamp(air * 0.7, 0.0, 1.0));
        gl_FragColor = vec4(color * air, 1.0);
      }`,
  });
}

/** A wash of warm light over the whole view, for the instant the visitor is inside it. */
function glareMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { uGlare: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = position.xy;
        gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uGlare;
      varying vec2 vAt;
      void main() {
        float middle = exp(-dot(vAt, vAt) * 2.2);
        vec3 color = mix(vec3(1.0, 0.5, 0.2), vec3(1.0, 0.8, 0.52), middle);
        gl_FragColor = vec4(color * (0.8 + 0.75 * middle), clamp(uGlare * (0.55 + 0.6 * middle), 0.0, 1.0));
      }`,
  });
}

/** The colossal doors, the light behind them, and the mist that light falls through. */
export function Doorway() {
  const stone = useStone();
  const parts = useMemo(
    () => ({
      leaf: leafStone(),
      face: new PlaneGeometry(LEAF, TOP),
      carving: carving(),
      sheet: new PlaneGeometry(13.6, TOP + 3.4),
      curtain: curtain(),
      box: new BoxGeometry(MIST.width, MIST.height + 14, MIST.depth),
      mist: mistMaterial(),
      wash: new PlaneGeometry(1, 1),
      glare: glareMaterial(),
    }),
    [],
  );
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);

  const leaves = useRef<(Group | null)[]>([]);
  const veil = useRef<Mesh>(null);
  const air = useRef<Mesh>(null);
  const wash = useRef<Mesh>(null);

  const tick = useCallback(
    (t: number) => {
      leaves.current.forEach((leaf) => {
        if (leaf) leaf.rotation.y = swing();
      });
      const early = door.t < 1 || stage.warming;
      beam.uGap.value = gap();
      beam.uPower.value = early ? door.light * (0.55 + 0.45 * (1 - stage.sky)) : 0;
      if (veil.current) veil.current.visible = early && door.veil > 0;
      set(parts.curtain, { uTime: t, uLight: 0.35 + door.light * 1.2, uVeil: door.veil });
      set(parts.carving, {
        uTime: t,
        uCharge: door.charge,
        uGlow: early ? 1 : signal.g > 0.4 ? 0.8 : 0,
      });
      if (air.current) air.current.visible = early;
      set(parts.mist, { uTime: t });
      const glare = Math.max(door.glare, signal.burst);
      if (wash.current) wash.current.visible = glare > 0.002 || stage.warming;
      set(parts.glare, { uGlare: glare });
    },
    [parts],
  );
  useTick(tick);

  return (
    <>
      <group position={[0, 0, DOOR_Z]}>
        {[-1, 1].map((side, i) => (
          <group key={side} position={[side * HINGE, 0, 0]} scale={[-side, 1, 1]}>
            <group
              ref={(g) => {
                leaves.current[i] = g;
              }}
            >
              <mesh geometry={parts.leaf} material={stone} castShadow receiveShadow />
              <mesh
                geometry={parts.face}
                material={parts.carving}
                position={[LEAF / 2, TOP / 2, 0.84]}
              />
            </group>
          </group>
        ))}
      </group>
      <mesh
        ref={veil}
        geometry={parts.sheet}
        material={parts.curtain}
        position={[0, TOP / 2 - 1.4, GATE_Z - 4.7]}
        renderOrder={-1}
      />
      <mesh
        ref={(m) => {
          air.current = m;
          // Only the visitor's own eye sees the mist; the water's reflection does without.
          m?.layers.set(1);
        }}
        geometry={parts.box}
        material={parts.mist}
        position={[0, MIST.height / 2 - 7, DOOR_Z + MIST.depth / 2]}
        renderOrder={4}
      />
      <mesh
        ref={(m) => {
          wash.current = m;
          m?.layers.set(1);
        }}
        geometry={parts.wash}
        material={parts.glare}
        frustumCulled={false}
        renderOrder={20}
      />
    </>
  );
}
