import { useCallback, useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  ShaderMaterial,
  SphereGeometry,
  type Group,
  type Points,
} from "three";
import { FORGE } from "../journey";
import { gallery } from "./gallery";
import { cross, planet } from "./crossStage";
import { cursor, SHY } from "./cursor";
import { set } from "./Eruption";
import { stage } from "./forgeStage";
import { CALM, LITE, quality } from "./quality";
import { rest } from "./Stepper";
import { useTick } from "./stone";

/** Small enough to float inside the instrument's innermost ring. */
const RADIUS = 2.35;
const SPARKS = LITE ? 4200 : 17000;

function cloud() {
  const g = new BufferGeometry();
  const seed = new Float32Array(SPARKS * 4);
  const steps = [0.8566749, 0.7338919, 0.6287067, 0.5385973];
  for (let i = 0; i < SPARKS; i++) {
    seed.set(
      steps.map((s) => (0.5 + s * (i + 1)) % 1),
      i * 4,
    );
  }
  // Points need a position attribute; the shader works everything out from the seed instead.
  g.setAttribute("position", new BufferAttribute(new Float32Array(SPARKS * 3), 3));
  g.setAttribute("seed", new BufferAttribute(seed, 4));
  return g;
}

/**
 * The sparks of the explosion, stopped in mid-air. Then they turn into one great wheel, wind
 * inwards, and settle on the surface of a new world.
 */
function cloudMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uBlast: { value: 0 },
      uGather: { value: 0 },
      uHush: { value: 0 },
      uDust: { value: 0 },
      uHeight: { value: 900 },
      uCursor: cursor,
    },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float uTime, uBlast, uGather, uHush, uDust, uHeight;
      varying float vLight;
      varying vec3 vColor;
      ${SHY}
      mat3 lean(float a) {
        return mat3(1.0, 0.0, 0.0, 0.0, cos(a), sin(a), 0.0, -sin(a), cos(a));
      }
      void main() {
        // Where the blast has thrown this spark by now.
        float turn = seed.x * 6.28318;
        float lift = mix(-0.32, 0.92, seed.y);
        float flat1 = sqrt(1.0 - lift * lift);
        float far = mix(6.0, 66.0, pow(seed.z, 0.85));
        float flown = (1.0 - exp(-1.15 * uBlast)) / 0.968;
        vec3 at = vec3(cos(turn) * flat1, lift, sin(turn) * flat1) * far * flown;
        at.y -= 0.42 * uBlast * uBlast * (0.4 + seed.w);
        at.xz += vec2(sin(seed.w * 60.0 + far * 0.2), cos(seed.w * 47.0 + far * 0.17)) * 1.6 * flown;
        at.y = max(at.y, -10.2 + seed.w * 1.4);

        // The wheel is tipped towards the visitor.
        mat3 tip = lean(0.36);
        vec3 p = at * tip;
        float late = 0.46 * smoothstep(0.0, 60.0, far) + 0.12 * seed.w;
        float k = clamp((uGather - late) / 0.42, 0.0, 1.0);
        k = k * k * (3.0 - 2.0 * k);
        bool belt = seed.w > 0.72;
        float homeY = belt ? (seed.y - 0.5) * 0.24 : (seed.y * 2.0 - 1.0) * ${RADIUS.toFixed(2)};
        float homeR = belt ? mix(3.4, 12.0, pow(fract(seed.w * 57.0), 1.6)) : sqrt(max(0.0, ${(RADIUS * RADIUS).toFixed(3)} - homeY * homeY));
        float r = mix(length(p.xz), homeR, k);
        float a = atan(p.z, p.x) + k * (1.1 + 15.0 / (2.6 + r)) + uTime * 0.5 * k / (1.0 + r * 0.24);
        // Two loose arms, so the wheel reads as a spiral while it winds in.
        a += 0.35 * sin(2.0 * a + log(r + 1.0) * 5.0) * k * (1.0 - k) * 4.0;
        float y = mix(p.y * pow(1.0 - k, 1.7), homeY, smoothstep(0.62, 1.0, k));
        at = tip * vec3(cos(a) * r, y, sin(a) * r);

        vec4 view = modelViewMatrix * vec4(at, 1.0);
        float away = -view.z;
        gl_Position = shy(projectionMatrix * view, 1.0);
        float size = mix(0.05, 0.17, pow(seed.w, 4.0)) * mix(1.0, 0.72, k);
        float px = uHeight * size / max(0.6, away) * 2.1;
        // Close sparks open into soft discs, like lights out of focus.
        float blur = (1.0 - smoothstep(3.0, 13.0, away));
        gl_PointSize = clamp(px * (1.0 + 2.2 * blur), 1.6, uHeight * 0.045);
        float live = smoothstep(0.05, 0.5, uBlast) * smoothstep(1.4, 3.4, away);
        float flicker = 0.62 + 0.38 * sin(uTime * (2.0 + seed.z * 5.0) * (1.0 - uHush) + seed.x * 90.0);
        vLight = uDust * live * flicker * mix(1.0, 0.16, blur) * mix(0.8, 1.5, k);
        // Settled sparks give their light to the world itself.
        if (!belt) vLight *= 1.0 - 0.85 * smoothstep(0.86, 1.0, k);
        vec3 hot = mix(vec3(1.0, 0.33, 0.06), vec3(1.0, 0.72, 0.36), seed.z);
        vec3 still = mix(vec3(1.0, 0.86, 0.7), vec3(0.62, 0.86, 1.0), step(0.55, fract(seed.w * 13.0)));
        vColor = mix(mix(hot, still, uHush * 0.75), vec3(1.0, 0.7, 0.36), k * (1.0 - uHush) * 0.6);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLight;
      varying vec3 vColor;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float light = exp(-r * r * 7.0) + exp(-r * r * 2.0) * 0.14;
        gl_FragColor = vec4(vColor * light * vLight * (1.0 - smoothstep(0.75, 1.0, r)) * 1.6, 1.0);
      }`,
  });
}

export const NOISE = /* glsl */ `
  float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float grain(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float hills(vec3 p) {
    float sum = 0.0, much = 0.5;
    for (int i = 0; i < 5; i++) { sum += grain(p) * much; p = p * 2.03 + 11.7; much *= 0.5; }
    return sum / 0.97;
  }`;

/** A planet that starts as white-hot metal and cools into seas, coasts, clouds and small lights. */
function worldMaterial() {
  return new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uBirth: { value: 0 }, uGlow: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vPlace;
      varying vec3 vNormal2;
      varying vec3 vWorld;
      void main() {
        vPlace = normalize(position);
        vNormal2 = normalize(mat3(modelMatrix) * normal);
        vec4 at = modelMatrix * vec4(position, 1.0);
        vWorld = at.xyz;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uBirth, uGlow;
      varying vec3 vPlace;
      varying vec3 vNormal2;
      varying vec3 vWorld;
      ${NOISE}
      void main() {
        vec3 p = normalize(vPlace);
        vec3 n = normalize(vNormal2);
        vec3 v = normalize(cameraPosition - vWorld);
        float facing = clamp(dot(n, v), 0.0, 1.0);
        float height = hills(p * 1.9 + 4.2);
        float fine = hills(p * 6.5 + 1.3);
        float land = smoothstep(0.505, 0.53, height + (fine - 0.5) * 0.16);
        // The light comes over the visitor's shoulder, from the upper left.
        float day = smoothstep(-0.15, 0.75, dot(n, normalize(v * 0.55 + vec3(-0.75, 0.7, 0.0))));

        vec3 sea = mix(vec3(0.004, 0.05, 0.08), vec3(0.02, 0.34, 0.4), smoothstep(0.3, 0.52, height));
        vec3 ground = mix(vec3(0.05, 0.13, 0.07), vec3(0.42, 0.27, 0.12), smoothstep(0.52, 0.68, height + (fine - 0.5) * 0.3));
        ground = mix(ground, vec3(0.75, 0.72, 0.66), smoothstep(0.68, 0.75, height));
        float shine = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(-0.6, 0.62, 0.0) + v * 0.4))), 26.0);
        vec3 color = mix(sea * 1.5 + vec3(1.0, 0.75, 0.5) * shine * 0.7, ground, land) * (0.12 + 1.35 * day);
        // Shallow seas glow, and small lights come on where people would live.
        color += vec3(0.05, 0.62, 0.66) * smoothstep(0.42, 0.51, height) * (1.0 - land) * 0.35;
        float towns = smoothstep(0.72, 0.8, grain(p * 34.0)) * smoothstep(0.45, 0.6, grain(p * 7.0 + 3.0));
        color += vec3(1.0, 0.62, 0.26) * towns * land * mix(2.6, 0.4, day);
        float cloud = smoothstep(0.52, 0.72, hills(p * vec3(2.6, 4.2, 2.6) + vec3(uTime * 0.02, 0.0, 7.0)));
        color = mix(color, vec3(0.95, 0.9, 0.85) * (0.14 + 1.05 * day), cloud * 0.72);

        // Newborn: a bright skin of metal, cracking and cooling from the high ground down.
        float cracks = 1.0 - smoothstep(0.0, 0.05, abs(fine - 0.5));
        vec3 molten = mix(vec3(1.0, 0.2, 0.03), vec3(1.0, 0.72, 0.36), smoothstep(0.35, 0.65, fine)) * (0.9 + cracks * 1.6);
        float cool = smoothstep(0.32, 0.86, uBirth + (height - 0.5) * 0.7);
        vec3 crust = vec3(0.05, 0.02, 0.015) + vec3(1.0, 0.3, 0.06) * cracks * 1.7;
        color = mix(mix(molten * 1.5, crust, smoothstep(0.0, 0.5, cool)), color, smoothstep(0.45, 1.0, cool));

        float air = pow(1.0 - facing, 2.6);
        color += mix(vec3(1.0, 0.5, 0.2), vec3(0.36, 0.8, 1.0), smoothstep(0.4, 1.0, uBirth)) * air * (0.7 + 0.8 * day);
        gl_FragColor = vec4(color * uGlow, 1.0);
      }`,
  });
}

/** The thin shell of glowing air round the world. */
function airMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: BackSide,
    blending: AdditiveBlending,
    uniforms: { uBirth: { value: 0 }, uGlow: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal2;
      varying vec3 vWorld;
      void main() {
        vNormal2 = normalize(mat3(modelMatrix) * normal);
        vec4 at = modelMatrix * vec4(position, 1.0);
        vWorld = at.xyz;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uBirth, uGlow;
      varying vec3 vNormal2;
      varying vec3 vWorld;
      void main() {
        float depth = clamp(-dot(normalize(vNormal2), normalize(cameraPosition - vWorld)), 0.0, 1.0);
        float light = pow(depth, 3.2) * 1.5;
        vec3 color = mix(vec3(1.0, 0.45, 0.14), vec3(0.32, 0.74, 1.0), smoothstep(0.4, 1.0, uBirth));
        gl_FragColor = vec4(color * light * uGlow, 1.0);
      }`,
  });
}

/** Creation: frozen sparks winding together into a small living world. */
export function Genesis() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const parts = useMemo(
    () => ({
      cloud: cloud(),
      sparks: cloudMaterial(),
      ball: new SphereGeometry(RADIUS, 96, 64),
      shell: new SphereGeometry(RADIUS * 1.32, 64, 40),
      world: worldMaterial(),
      air: airMaterial(),
    }),
    [],
  );
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  const globe = useRef<Group>(null);
  const wheel = useRef<Points>(null);

  const tick = useCallback(
    (t: number, delta: number) => {
      const g = globe.current;
      if (g) {
        const grown = Math.min(1, Math.max(0, (stage.birth - 0.02) / 0.4));
        const scale = grown * (2 - grown) * planet.size * (1 - 0.34 * gallery());
        g.visible = scale > 0.001;
        g.scale.setScalar(Math.max(0.001, scale));
        g.rotation.y += delta * 0.09;
        // From here it leaves for the sky: see crossStage.ts.
        g.position.copy(planet.at);
        g.position.y += Math.sin(t * 0.7) * 0.12;
        const glow = 1 + stage.glow * 0.5 + cross.thrust * 0.4 + (1 - planet.size) * 0.6 * cross.join;
        set(parts.world, { uTime: t, uBirth: stage.birth, uGlow: glow });
        set(parts.air, { uBirth: stage.birth, uGlow: glow });
      }
      const w = wheel.current;
      if (!w) return;
      w.visible = (stage.live && stage.dust > 0.001);
      parts.cloud.setDrawRange(0, Math.floor(SPARKS * quality.step.dust));
      set(parts.sparks, {
        uTime: rest.clock,
        // Without motion there is no explosion: the sparks fade up where they hang.
        uBlast: CALM ? 3 : stage.blast,
        uGather: stage.gather,
        uHush: stage.hush,
        uDust: stage.dust,
        uHeight: size.height * gl.getPixelRatio(),
      });
    },
    [gl, parts, size],
  );
  useTick(tick);

  return (
    <>
      <group ref={globe} rotation={[0.32, 0, 0.2]}>
        <mesh geometry={parts.ball} material={parts.world} />
        <mesh geometry={parts.shell} material={parts.air} />
      </group>
      <points
        ref={wheel}
        geometry={parts.cloud}
        material={parts.sparks}
        position={FORGE}
        frustumCulled={false}
      />
    </>
  );
}
