import { useCallback, useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  RingGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Group,
  type Mesh,
} from "three";
import { BEACON } from "../journey";
import { lampSpot } from "../progress";
import { cursor, SHY } from "./cursor";
import { glowMaterial, set } from "./Eruption";
import { stage } from "./forgeStage";
import { noiseTexture } from "./noise";
import { LITE } from "./quality";
import { LAMP_HEIGHT, signal, spark } from "./signalStage";
import { useTick } from "./stone";
import { smooth } from "./track";

const SEA = 1500;
const LIGHTS = LITE ? 6000 : 26000;
const BEAMS = LITE ? 40 : 84;
const COLUMN = 1900;
const additive = { transparent: true, depthWrite: false, blending: AdditiveBlending };

/** The single point of light: always the same size on screen, beating like a slow heart. */
function pointMaterial() {
  return new ShaderMaterial({
    ...additive,
    uniforms: { uLight: { value: 0 }, uBeat: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = position.xy * 2.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLight, uBeat;
      varying vec2 vAt;
      void main() {
        float r = length(vAt);
        float core = exp(-r * r * 1500.0) * 5.0;
        float glow = exp(-r * 15.0) * (0.55 + 0.6 * uBeat) + exp(-r * 4.6) * 0.055 * (0.4 + uBeat);
        // A thin ring leaves with every beat.
        float ring = exp(-pow((r - (1.0 - uBeat) * 0.62) / 0.012, 2.0)) * uBeat * 0.16;
        vec3 color = mix(vec3(1.0, 0.6, 0.28), vec3(1.0, 0.93, 0.82), exp(-r * 26.0));
        gl_FragColor = vec4(color * (core + glow + ring) * uLight * smoothstep(1.0, 0.7, r), 1.0);
      }`,
  });
}

/** Thousands of small lights asleep on the sea and in the air above it. */
function sleepers() {
  const g = new BufferGeometry();
  const at = new Float32Array(LIGHTS * 3);
  const seed = new Float32Array(LIGHTS * 2);
  for (let i = 0; i < LIGHTS; i++) {
    // Truly scattered: evenly stepped numbers would show as spiral arms from high above.
    const [a, b, c] = [12.9898, 78.233, 39.425].map((s) => {
      const n = Math.sin((i + 1) * s) * 43758.5453;
      return n - Math.floor(n);
    });
    const turn = (a ?? 0) * Math.PI * 2;
    const r = 16 + Math.pow(b ?? 0, 0.72) * (SEA - 140);
    const high = i % 4 === 0;
    const y = high ? 4 + Math.pow(c ?? 0, 2.4) * 210 : 0.5 + (c ?? 0) * 2.2;
    at.set([Math.sin(turn) * r, y, Math.cos(turn) * r], i * 3);
    seed.set([(i * 0.4503) % 1, (i * 0.7548777) % 1], i * 2);
  }
  g.setAttribute("position", new BufferAttribute(at, 3));
  g.setAttribute("seed", new BufferAttribute(seed, 2));
  return g;
}

function sleeperMaterial() {
  return new ShaderMaterial({
    ...additive,
    uniforms: {
      uTime: { value: 0 },
      uReach: { value: 0 },
      uShock: { value: 0 },
      uSea: { value: 0 },
      uHeight: { value: 900 },
      uCursor: cursor,
    },
    vertexShader: /* glsl */ `
      attribute vec2 seed;
      uniform float uTime, uReach, uShock, uSea, uHeight;
      varying float vLight;
      varying vec3 vColor;
      ${SHY}
      void main() {
        float r = length(position.xz);
        float awake = smoothstep(uReach, uReach - 26.0 - r * 0.05, r) * step(1.0, uReach);
        float front = exp(-pow((r - uReach + 10.0) / (12.0 + r * 0.035), 2.0));
        float shock = exp(-pow((r - uShock) / (18.0 + r * 0.05), 2.0)) * step(1.0, uShock);
        // Every ring that passes makes them brighten again.
        float swell = pow(0.5 + 0.5 * sin(r * 0.075 - uTime * 1.9), 8.0);
        vec3 at = position;
        at.y += awake * (0.6 + seed.x * 2.0) * sin(uTime * (0.3 + seed.y * 0.5) + seed.x * 60.0) + front * 5.0 + shock * 9.0;
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        float away = -view.z;
        gl_Position = shy(projectionMatrix * view, 1.0);
        float size = mix(0.5, 1.5, pow(seed.x, 4.0)) * (1.0 + front * 1.2 + shock * 1.4);
        gl_PointSize = clamp(uHeight * size / max(1.0, away) * 1.5, 1.5, 15.0);
        float twinkle = 0.5 + 0.5 * sin(uTime * (0.7 + seed.y * 2.6) + seed.x * 140.0);
        vLight = uSea * awake * (0.2 + 0.42 * twinkle + 0.9 * swell + 2.6 * front + 3.0 * shock);
        vLight *= smoothstep(2.0, 14.0, away) * mix(1.0, 0.5, smoothstep(500.0, 1400.0, away));
        vec3 warm = vec3(1.0, 0.66, 0.34);
        vec3 cool = vec3(0.34, 0.76, 0.95);
        vColor = mix(warm, cool, smoothstep(0.35, 0.9, seed.y + r * 0.0002) * 0.85);
        vColor = mix(vColor, vec3(1.0, 0.86, 0.66), clamp(front + shock, 0.0, 1.0));
        if (vLight < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLight;
      varying vec3 vColor;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor * (exp(-r * r * 5.0)) * smoothstep(1.0, 0.75, r) * vLight * 1.6, 1.0);
      }`,
  });
}

/** Rings of light running out over the water. */
function waveMaterial() {
  return new ShaderMaterial({
    ...additive,
    uniforms: {
      uNoise: { value: noiseTexture() },
      uTime: { value: 0 },
      uReach: { value: 0 },
      uShock: { value: 0 },
      uWaves: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform float uTime, uReach, uShock, uWaves;
      varying vec2 vAt;
      void main() {
        float r = length(vAt);
        float awake = smoothstep(uReach + 2.0, uReach - 20.0 - r * 0.05, r) * step(1.0, uReach);
        float rough = texture2D(uNoise, vAt * 0.012 + uTime * 0.004).g;
        float bent = r + (rough - 0.5) * 3.5;
        float phase = bent * 0.075 - uTime * 1.9;
        float thin = clamp(1.0 - fwidth(phase) * 0.55, 0.0, 1.0);
        float ring = pow(0.5 + 0.5 * sin(phase), 26.0) * thin;
        float broken = 0.35 + 0.9 * smoothstep(0.3, 0.7, texture2D(uNoise, vec2(atan(vAt.y, vAt.x) * 1.9, r * 0.006)).g);
        float fall = exp(-r * 0.0032) + 0.07;
        float front = exp(-pow((bent - uReach) / (2.2 + r * 0.014), 2.0)) * step(1.0, uReach);
        float shock = exp(-pow((bent - uShock) / (4.0 + r * 0.02), 2.0)) * step(1.0, uShock);
        float pool = exp(-r * 0.026) * 0.5;
        vec3 amber = vec3(1.0, 0.6, 0.28);
        vec3 color = amber * (ring * broken * fall * 0.75 + pool * 0.35) * awake;
        color += vec3(1.0, 0.8, 0.56) * (front * (0.35 + fall) + shock * 1.6);
        gl_FragColor = vec4(color * uWaves * smoothstep(${SEA.toFixed(1)}, ${(SEA * 0.7).toFixed(1)}, r), 1.0);
      }`,
  });
}

/** Beams from every direction. Each is a ribbon from far away to wherever its head has got to. */
function beamField() {
  const quad = new PlaneGeometry(1, 1, 1, 24);
  const g = new InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute("position", quad.getAttribute("position"));
  const from = new Float32Array(BEAMS * 4);
  for (let i = 0; i < BEAMS; i++) {
    const [a, b, c] = [0.7548777, 0.5698403, 0.3247].map((s) => (0.5 + s * (i + 1)) % 1);
    const turn = ((i + (a ?? 0) * 0.8) / BEAMS) * Math.PI * 2;
    const r = 900 + (b ?? 0) * 700;
    const y = 6 + Math.pow(c ?? 0, 1.8) * 760;
    from.set([Math.sin(turn) * r, y, Math.cos(turn) * r, (i * 0.618) % 1], i * 4);
  }
  g.setAttribute("start", new InstancedBufferAttribute(from, 4));
  g.instanceCount = BEAMS;
  return g;
}

function beamMaterial() {
  return new ShaderMaterial({
    ...additive,
    side: DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uRace: { value: 0 },
      uBeams: { value: 0 },
      uAspect: { value: 1 },
      uPixel: { value: new Vector2() },
    },
    vertexShader: /* glsl */ `
      attribute vec4 start;
      uniform float uTime, uRace, uBeams, uAspect;
      uniform vec2 uPixel;
      varying vec2 vAt;
      varying float vHead;
      varying float vSeed;
      void main() {
        float k = clamp((uRace - start.w * 0.42) / 0.58, 0.0, 1.0);
        k = pow(k, 2.3);
        vec3 goal = vec3(0.0, ${LAMP_HEIGHT.toFixed(1)}, 0.0);
        float along = position.y + 0.5;
        vAt = vec2(position.x * 2.0, along);
        vHead = k;
        vSeed = start.w;
        vec4 a = projectionMatrix * modelViewMatrix * vec4(start.xyz, 1.0);
        vec4 b = projectionMatrix * modelViewMatrix * vec4(mix(start.xyz, goal, max(k, 0.0001)), 1.0);
        // Beams that begin behind the visitor are cut where they come into view.
        float nearest = 1.0;
        if (a.w < nearest && b.w < nearest) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float cut0 = 0.0, cut1 = 1.0;
        if (a.w < nearest) cut0 = (nearest - a.w) / (b.w - a.w);
        if (b.w < nearest) cut1 = (nearest - a.w) / (b.w - a.w);
        float s = mix(cut0, cut1, along);
        vAt.y = s;
        vec4 at = mix(a, b, s);
        vec4 a2 = mix(a, b, cut0);
        vec4 b2 = mix(a, b, cut1);
        vec2 way = (b2.xy / b2.w - a2.xy / a2.w) * vec2(uAspect, 1.0);
        way = length(way) > 0.00001 ? normalize(way) : vec2(0.0, 1.0);
        float thick = clamp(3.2 / at.w, uPixel.y * 1.6, 0.03);
        at.xy += vec2(-way.y, way.x) / vec2(uAspect, 1.0) * position.x * 2.0 * thick * at.w;
        gl_Position = at;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uBeams;
      varying vec2 vAt;
      varying float vHead;
      varying float vSeed;
      void main() {
        if (vHead <= 0.0001) discard;
        float across = 1.0 - abs(vAt.x);
        float line = pow(across, 3.0) + 0.25 * across * across;
        float behind = (1.0 - vAt.y) * vHead;
        float head = exp(-behind * 26.0) * smoothstep(1.0, 0.9, vHead) * 3.0;
        float body = 0.18 + 0.82 * exp(-behind * 2.4);
        float pulse = 0.7 + 0.5 * pow(0.5 + 0.5 * sin(vAt.y * vHead * 60.0 - uTime * 9.0 + vSeed * 40.0), 6.0);
        vec3 color = mix(vec3(1.0, 0.55, 0.22), vec3(0.62, 0.86, 1.0), step(0.72, fract(vSeed * 7.0)) * 0.8);
        color = mix(color, vec3(1.0, 0.92, 0.8), clamp(head * 0.4, 0.0, 1.0));
        gl_FragColor = vec4(color * line * (body * pulse + head) * uBeams * smoothstep(0.0, 0.12, vAt.y), 1.0);
      }`,
  });
}

/** The beacon itself once every beam has locked on: a column of light with no visible end. */
function columnMaterial() {
  return new ShaderMaterial({
    ...additive,
    side: DoubleSide,
    uniforms: {
      uNoise: { value: noiseTexture() },
      uTime: { value: 0 },
      uTower: { value: 0 },
      uClimb: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = vec2(position.x * 2.0, position.y + 0.5);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform float uTime, uTower, uClimb;
      varying vec2 vAt;
      void main() {
        float y = vAt.y;
        float x = abs(vAt.x);
        float a = texture2D(uNoise, vec2(vAt.x * 0.22 + 0.5, y * 2.6 - uTime * 0.16)).g;
        float b = texture2D(uNoise, vec2(vAt.x * 0.6 + 0.2, y * 5.0 - uTime * 0.3)).g;
        float core = exp(-x * x * 900.0) * 2.4;
        float body = exp(-x * x * 90.0) * (0.35 + 0.9 * smoothstep(0.3, 0.75, a * 0.6 + b * 0.45));
        float haze = exp(-x * 5.0) * 0.16;
        float up = smoothstep(uClimb, uClimb - 0.08, y) * smoothstep(1.0, 0.35, y);
        float foot = smoothstep(0.0, 0.012, y);
        vec3 color = mix(vec3(1.0, 0.54, 0.2), vec3(1.0, 0.9, 0.74), clamp(core + body * 0.4, 0.0, 1.0));
        gl_FragColor = vec4(color * (core + body + haze) * up * foot * uTower * smoothstep(1.0, 0.8, x), 1.0);
      }`,
  });
}

/** Great dials of light stacked round the column, far taller than anything built below. */
const HALOS = Array.from({ length: LITE ? 5 : 8 }, (_, i) => ({
  y: 118 + i * 58 + i * i * 5,
  r: 44 + ((i * 37) % 52),
  tilt: ((i * 0.618) % 1) * 0.22 - 0.11,
  spin: (i % 2 ? -1 : 1) * (0.05 + ((i * 0.29) % 0.06)),
}));

function haloMaterial() {
  return new ShaderMaterial({
    ...additive,
    side: DoubleSide,
    uniforms: { uHalos: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uHalos;
      varying vec2 vAt;
      void main() {
        float r = length(vAt);
        float turn = atan(vAt.y, vAt.x) / 6.2831853 + 0.5;
        float rim = smoothstep(0.03, 0.0, abs(r - 0.97)) + 0.6 * smoothstep(0.012, 0.0, abs(r - 0.86));
        float mark = step(0.8, fract(turn * 90.0)) * step(0.88, r) * step(r, 0.94) * 0.5;
        float blocks = step(0.62, fract(turn * 9.0)) * step(0.79, r) * step(r, 0.835) * 0.7;
        gl_FragColor = vec4(vec3(1.0, 0.68, 0.36) * (rim + mark + blocks) * uHalos * 1.3, 1.0);
      }`,
  });
}

/** Silence, transmission, connection and invitation: everything that shines in the finale. */
export function Transmission() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const parts = useMemo(
    () => ({
      sheet: new PlaneGeometry(1, 1),
      point: pointMaterial(),
      glow: glowMaterial(noiseTexture()),
      sleepers: sleepers(),
      lights: sleeperMaterial(),
      disc: new CircleGeometry(SEA, 96),
      waves: waveMaterial(),
      beams: beamField(),
      beam: beamMaterial(),
      column: columnMaterial(),
      ring: new RingGeometry(0.76, 1, 128),
      halo: haloMaterial(),
    }),
    [],
  );
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);

  const all = useRef<Group>(null);
  const point = useRef<Mesh>(null);
  const glow = useRef<Mesh>(null);
  const column = useRef<Mesh>(null);
  const halos = useRef<(Group | null)[]>([]);
  const at = useMemo(() => new Vector3(), []);

  const tick = useCallback(
    (t: number) => {
      const group = all.current;
      if (!group) return;
      group.visible = signal.live;
      if (!group.visible) return;
      const shock = 1700 * Math.pow(smooth(0.628, 0.735, signal.g), 1.4);
      const high = size.height * gl.getPixelRatio();

      const dot = point.current;
      if (dot) {
        dot.visible = signal.point > 0 || stage.warming;
        dot.position.copy(spark);
        dot.quaternion.copy(camera.quaternion);
        dot.scale.setScalar(camera.position.distanceTo(spark) * 0.62);
        // Two quick beats, then a rest.
        const beat = (t * 0.62) % 1;
        const pulse = Math.exp(-beat * 5) + 0.6 * Math.exp(-Math.abs(beat - 0.2) * 16);
        set(parts.point, { uLight: signal.point * (0.75 + 0.35 * pulse), uBeat: Math.min(1, pulse) });
      }
      const air = glow.current;
      if (air) {
        air.visible = signal.glow > 0.001 || stage.warming;
        air.scale.setScalar(signal.spread);
        air.quaternion.copy(camera.quaternion);
        set(parts.glow, {
          uTime: t,
          uGlow: signal.glow * (0.9 + 0.1 * Math.sin(t * 1.3)),
          uShafts: 0.35 + 0.65 * signal.tower,
        });
      }
      set(parts.lights, {
        uTime: t,
        uReach: signal.reach,
        uShock: shock,
        uSea: signal.sea,
        uHeight: high,
      });
      set(parts.waves, { uTime: t, uReach: signal.reach, uShock: shock, uWaves: signal.waves });
      set(parts.beam, {
        uTime: t,
        uRace: signal.race,
        uBeams: signal.beams,
        uAspect: size.width / size.height,
      });
      (parts.beam.uniforms["uPixel"]?.value as Vector2 | undefined)?.set(
        1 / size.width,
        1 / size.height,
      );
      const tower = column.current;
      if (tower) {
        tower.visible = signal.tower > 0.001 || stage.warming;
        tower.rotation.y = Math.atan2(camera.position.x - BEACON[0], camera.position.z - BEACON[2]);
        set(parts.column, { uTime: t, uTower: signal.tower, uClimb: signal.climb * 1.1 });
      }
      halos.current.forEach((halo, i) => {
        const own = HALOS[i];
        if (!halo || !own) return;
        const k = smooth(i / HALOS.length / 1.6, i / HALOS.length / 1.6 + 0.38, signal.climb);
        halo.visible = (signal.halos > 0.001 && k > 0) || stage.warming;
        halo.scale.setScalar(own.r * (0.15 + 0.85 * k));
        const spin = halo.children[0];
        if (spin) spin.rotation.z = t * own.spin;
      });
      set(parts.halo, { uHalos: signal.halos });

      at.set(BEACON[0], LAMP_HEIGHT, BEACON[2]).project(camera);
      lampSpot.x = (at.x * 0.5 + 0.5) * size.width;
      lampSpot.y = (0.5 - at.y * 0.5) * size.height;
    },
    [at, camera, gl, parts, size],
  );
  useTick(tick);

  return (
    <group ref={all}>
      <mesh ref={point} geometry={parts.sheet} material={parts.point} frustumCulled={false} />
      <mesh
        ref={glow}
        geometry={parts.sheet}
        material={parts.glow}
        position={[BEACON[0], LAMP_HEIGHT, BEACON[2]]}
        frustumCulled={false}
      />
      <group position={BEACON}>
        <points geometry={parts.sleepers} material={parts.lights} frustumCulled={false} />
        <mesh
          geometry={parts.disc}
          material={parts.waves}
          position={[0, 0.25, 0]}
          rotation-x={-Math.PI / 2}
          frustumCulled={false}
        />
        <mesh geometry={parts.beams} material={parts.beam} frustumCulled={false} />
        <mesh
          ref={column}
          geometry={parts.sheet}
          material={parts.column}
          position={[0, COLUMN / 2 + 1, 0]}
          scale={[150, COLUMN, 1]}
          frustumCulled={false}
        />
        {HALOS.map((halo, i) => (
          <group
            key={halo.y}
            ref={(g) => {
              halos.current[i] = g;
            }}
            position={[0, halo.y, 0]}
            rotation={[-Math.PI / 2 + halo.tilt, halo.tilt * 0.7, 0]}
          >
            <mesh geometry={parts.ring} material={parts.halo} frustumCulled={false} />
          </group>
        ))}
      </group>
    </group>
  );
}
