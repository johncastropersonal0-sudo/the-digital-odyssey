import { useCallback, useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  DataTexture,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  Vector2,
  type Group,
  type Mesh,
} from "three";
import { FORGE } from "../journey";
import { BASIN_RADIUS, stage } from "./forgeStage";
import { LITE } from "./quality";
import { useTick } from "./stone";

const SPARKS = LITE ? 520 : 1700;
const VEIN_RADIUS = BASIN_RADIUS * 1.5;
const TEXELS = 256;

/** Repeating texture made once in memory: cracks in red, soft clouds in green. */
function crackTexture() {
  const cells = 9;
  const random = (i: number) => {
    const n = Math.sin(i * 78.233 + 11.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const wrap = (i: number, n: number) => ((i % n) + n) % n;
  const cloud = (x: number, y: number, n: number, seed: number) => {
    const [ix, iy] = [Math.floor(x * n), Math.floor(y * n)];
    const [fx, fy] = [x * n - ix, y * n - iy];
    const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
    const at = (a: number, b: number) => random(wrap(a, n) + wrap(b, n) * n + seed);
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
    return top + (bottom - top) * sy;
  };
  const data = new Uint8Array(TEXELS * TEXELS * 4);
  for (let py = 0; py < TEXELS; py++) {
    for (let px = 0; px < TEXELS; px++) {
      const [u, v] = [px / TEXELS, py / TEXELS];
      const clouds =
        cloud(u, v, 4, 1) * 0.5 + cloud(u, v, 8, 90) * 0.3 + cloud(u, v, 16, 400) * 0.2;
      const [x, y] = [(u + (clouds - 0.5) * 0.05) * cells, (v + (clouds - 0.5) * 0.05) * cells];
      const [cx, cy] = [Math.floor(x), Math.floor(y)];
      // Distance to the border between the two nearest cells gives a crack.
      let [first, second] = [9, 9];
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const id = wrap(cx + i, cells) + wrap(cy + j, cells) * cells;
          const dx = cx + i + random(id) - x;
          const dy = cy + j + random(id + 500) - y;
          const d = Math.hypot(dx, dy);
          if (d < first) [first, second] = [d, first];
          else if (d < second) second = d;
        }
      }
      const o = (py * TEXELS + px) * 4;
      data[o] = Math.min(255, (second - first) * 420);
      data[o + 1] = clouds * 255;
      data[o + 3] = 255;
    }
  }
  const texture = new DataTexture(data, TEXELS, TEXELS);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

const additive = { transparent: true, depthWrite: false, blending: AdditiveBlending };

/** Molten veins racing out over the water behind a shock wave. */
function veinMaterial(noise: DataTexture) {
  return new ShaderMaterial({
    ...additive,
    uniforms: {
      uNoise: { value: noise },
      uTime: { value: 0 },
      uSpread: { value: 0 },
      uHeat: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = position.xy / ${VEIN_RADIUS.toFixed(1)};
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform float uTime, uSpread, uHeat;
      varying vec2 vAt;
      void main() {
        float r = length(vAt);
        float front = uSpread * 1.15;
        float inside = smoothstep(front, front - 0.14, r) * smoothstep(1.0, 0.62, r);
        vec2 swell = vec2(sin(uTime * 0.5 + vAt.y * 18.0), cos(uTime * 0.42 + vAt.x * 16.0)) * 0.006;
        // Bent by the clouds, and of uneven width, so they run like metal and not like paving.
        vec2 warp = texture2D(uNoise, vAt * 0.7 + 0.3).gg * 0.34 + texture2D(uNoise, vAt.yx * 1.9).gg * vec2(0.09, -0.09);
        vec2 big = texture2D(uNoise, vAt * 0.95 + warp + swell).rg;
        vec2 small = texture2D(uNoise, vAt.yx * 2.6 - warp - swell).rg;
        float clouds = texture2D(uNoise, vAt * 0.8 + uTime * 0.006).g;
        float wide = smoothstep(0.3, 0.7, clouds);
        float cracks = smoothstep(0.05 + 0.24 * wide, 0.0, big.r) * (0.35 + 0.65 * wide)
          + 0.5 * smoothstep(0.12, 0.0, small.r) * wide;
        float pulse = 0.7 + 0.3 * sin(uTime * 1.3 - r * 16.0 + clouds * 6.0);
        float ragged = front - 0.03 + (clouds - 0.5) * 0.07;
        float wave = exp(-pow((r - ragged) / 0.011, 2.0)) * step(0.001, uSpread) * smoothstep(1.05, 0.4, r) * (0.3 + wide);
        vec3 deep = vec3(1.0, 0.17, 0.02);
        vec3 hot = vec3(1.0, 0.66, 0.28);
        vec3 color = mix(deep, hot, clamp(cracks * uHeat * 0.35, 0.0, 1.0)) * cracks * pulse * inside;
        color += deep * inside * clouds * 0.1;
        color += hot * wave * 0.9;
        gl_FragColor = vec4(color * uHeat, 1.0);
      }`,
  });
}

/** Lit air round the core, with shafts of light turning slowly through it. */
function glowMaterial(noise: DataTexture) {
  return new ShaderMaterial({
    ...additive,
    uniforms: {
      uNoise: { value: noise },
      uTime: { value: 0 },
      uGlow: { value: 0 },
      uShafts: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      varying float vHeight;
      void main() {
        vAt = position.xy * 2.0;
        vHeight = (modelMatrix * vec4(position, 1.0)).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform float uTime, uGlow, uShafts;
      varying vec2 vAt;
      varying float vHeight;
      void main() {
        float r = length(vAt);
        if (r > 1.0) discard;
        // Thins out towards the water, which would otherwise cut it off in a hard line.
        float edge = smoothstep(1.0, 0.35, r) * smoothstep(0.0, 11.0, vHeight);
        float turn = atan(vAt.y, vAt.x) / 6.28318;
        float a = texture2D(uNoise, vec2(turn * 2.0, uTime * 0.008)).g;
        float b = texture2D(uNoise, vec2(turn * 5.0, 0.5 - uTime * 0.013)).g;
        float shafts = pow(smoothstep(0.38, 0.82, a * 0.6 + b * 0.5), 2.0);
        float body = exp(-r * 5.2) * 0.75 + exp(-r * r * 90.0) * 0.9;
        float light = body + shafts * exp(-r * 2.6) * uShafts * 0.75;
        vec3 color = mix(vec3(1.0, 0.2, 0.03), vec3(1.0, 0.6, 0.26), exp(-r * 6.5));
        gl_FragColor = vec4(color * light * edge * uGlow, 1.0);
      }`,
  });
}

/**
 * Sparks drawn as streaks along their own flight. Two thirds fly out in the one explosion, whose
 * clock is the scroll position; the rest keep pouring from the core in real time.
 */
function sparkMaterial() {
  return new ShaderMaterial({
    ...additive,
    side: DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uBlast: { value: 0 },
      uFlow: { value: 0 },
      uAspect: { value: 1 },
      uPixel: { value: new Vector2() },
    },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float uTime, uBlast, uFlow, uAspect;
      uniform vec2 uPixel;
      varying vec2 vAt;
      varying float vLight;
      vec3 flight(float t, vec3 way, float speed, float drag, float fall) {
        return way * speed * (1.0 - exp(-drag * t)) / drag - vec3(0.0, fall * t * t, 0.0);
      }
      void main() {
        bool blast = seed.w < 0.66;
        float turn = seed.x * 6.28318;
        float lift = blast ? mix(-0.25, 1.0, seed.y) : mix(0.25, 1.0, sqrt(seed.y));
        vec3 way = normalize(vec3(cos(turn) * sqrt(1.0 - lift * lift * 0.96), lift, sin(turn) * sqrt(1.0 - lift * lift * 0.96)));
        float life = blast ? mix(1.6, 5.0, seed.z) : mix(1.6, 3.4, seed.z);
        float t = blast ? uBlast : fract(uTime / life + seed.w * 37.0) * life;
        float speed = blast ? mix(16.0, 74.0, pow(fract(seed.w * 91.0), 1.7)) : mix(6.0, 19.0, fract(seed.w * 53.0));
        float drag = blast ? 1.15 : 0.8;
        float fall = blast ? 1.0 : 1.5;
        float on = blast ? step(0.0001, uBlast) : step(fract(seed.w * 17.0), uFlow);
        vec3 head = flight(t, way, speed, drag, fall);
        vec3 tail = flight(max(0.0, t - 0.09), way, speed, drag, fall);
        // A little curl, so the paths do not look ruled.
        float curl = sin(t * 2.2 + seed.x * 40.0) * 0.5 * t;
        head.xz += vec2(curl, -curl) * 0.5;
        tail.xz += vec2(curl, -curl) * 0.5;
        vec4 a = projectionMatrix * modelViewMatrix * vec4(tail, 1.0);
        vec4 b = projectionMatrix * modelViewMatrix * vec4(head, 1.0);
        float k = clamp(t / life, 0.0, 1.0);
        vLight = on * smoothstep(1.0, 0.45, k) * smoothstep(0.0, 0.04, t) * (0.6 + 0.4 * sin(uTime * 9.0 * seed.z + seed.x * 50.0));
        // Sparks that fly right past the visitor fade out before they smear across the view.
        vLight *= smoothstep(5.0, 13.0, b.w);
        vAt = position.xy * 2.0;
        if (vLight <= 0.001 || a.w < 1.0 || b.w < 1.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vec2 along = (b.xy / b.w - a.xy / a.w) * vec2(uAspect, 1.0);
        float len = length(along);
        vec2 dir = len > 0.00001 ? along / len : vec2(0.0, 1.0);
        float thick = max(mix(0.05, 0.16, seed.z) / b.w * 2.1, uPixel.y * 1.6);
        vec4 at = position.y > 0.0 ? b : a;
        vec2 shift = vec2(-dir.y, dir.x) * position.x * 2.0 * thick + dir * position.y * 2.0 * thick;
        at.xy += shift / vec2(uAspect, 1.0) * at.w;
        gl_Position = at;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt;
      varying float vLight;
      void main() {
        float across = smoothstep(1.0, 0.0, abs(vAt.x));
        float along = smoothstep(-1.0, 0.6, vAt.y) * smoothstep(1.0, 0.7, vAt.y);
        float light = across * across * along * vLight;
        gl_FragColor = vec4(mix(vec3(1.0, 0.24, 0.03), vec3(1.0, 0.64, 0.28), across * along) * light * 3.6, 1.0);
      }`,
  });
}

function sparkField() {
  const quad = new PlaneGeometry(1, 1);
  const g = new InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute("position", quad.getAttribute("position"));
  const seeds = new Float32Array(SPARKS * 4);
  // Evenly scattered numbers from four irrational steps: no clumps, and the same every visit.
  for (let i = 0; i < SPARKS; i++) {
    const steps = [0.8191725, 0.6710436, 0.5497005, 0.4503];
    seeds.set(
      steps.map((s, k) => (0.5 + s * (i + 1) + k * 0.13) % 1),
      i * 4,
    );
  }
  g.setAttribute("seed", new InstancedBufferAttribute(seeds, 4));
  g.instanceCount = SPARKS;
  return g;
}

const EMBERS = LITE ? 46 : 90;

/** A few embers drifting up through the dark on the way in. */
function emberField() {
  const g = new BufferGeometry();
  const position = new Float32Array(EMBERS * 3);
  const seeds = new Float32Array(EMBERS);
  for (let i = 0; i < EMBERS; i++) {
    const [a, b, c] = [0.8191725, 0.6710436, 0.5497005].map((s) => (0.5 + s * (i + 1)) % 1);
    position.set([((a ?? 0) - 0.5) * 46, (b ?? 0) * 17, -4 + (c ?? 0) * 66], i * 3);
    seeds[i] = (i * 0.4503) % 1;
  }
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setAttribute("seed", new BufferAttribute(seeds, 1));
  return g;
}

function emberMaterial() {
  return new ShaderMaterial({
    ...additive,
    uniforms: { uTime: { value: 0 }, uEmbers: { value: 0 }, uHeight: { value: 720 } },
    vertexShader: /* glsl */ `
      attribute float seed;
      uniform float uTime, uEmbers, uHeight;
      varying float vLight;
      void main() {
        vec3 at = position;
        at.y = mod(at.y + uTime * (0.25 + seed * 0.55), 17.0);
        at.x += sin(uTime * (0.3 + seed * 0.4) + seed * 40.0) * 1.3;
        at.z += cos(uTime * (0.24 + seed * 0.3) + seed * 70.0) * 1.1;
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = uHeight * (0.12 + seed * 0.14) / max(1.5, -view.z);
        float ends = smoothstep(0.0, 1.5, at.y) * smoothstep(17.0, 12.0, at.y);
        vLight = uEmbers * ends * (0.55 + 0.45 * sin(uTime * (1.5 + seed * 4.0) + seed * 90.0));
      }`,
    fragmentShader: /* glsl */ `
      varying float vLight;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float light = exp(-r * r * 26.0) * 1.6 + exp(-r * r * 5.0) * 0.16;
        gl_FragColor = vec4(mix(vec3(1.0, 0.26, 0.04), vec3(1.0, 0.7, 0.36), exp(-r * r * 20.0)) * light * vLight * smoothstep(1.0, 0.7, r) * 1.7, 1.0);
      }`,
  });
}

function set(material: ShaderMaterial, values: Record<string, number>) {
  for (const [name, value] of Object.entries(values)) {
    const uniform = material.uniforms[name];
    if (uniform) uniform.value = value;
  }
}

/** Everything that burns: glow and light shafts, sparks, and veins across the water. */
export function Eruption() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const parts = useMemo(() => {
    const noise = crackTexture();
    return {
      noise,
      veins: veinMaterial(noise),
      glow: glowMaterial(noise),
      sparks: sparkMaterial(),
      disc: new CircleGeometry(VEIN_RADIUS, 72),
      sheet: new PlaneGeometry(1, 1),
      field: sparkField(),
      embers: emberMaterial(),
      drift: emberField(),
    };
  }, []);
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);

  const all = useRef<Group>(null);
  const air = useRef<Mesh>(null);

  const tick = useCallback(
    (t: number) => {
      const group = all.current;
      if (!group) return;
      group.visible = stage.live;
      if (!group.visible) return;
      set(parts.veins, { uTime: t, uSpread: stage.spread, uHeat: stage.veins });
      set(parts.glow, {
        uTime: t,
        // A slow breath, so the far glow is alive even while the visitor holds still.
        uGlow: stage.glow * (0.88 + 0.12 * Math.sin(t * 1.7)),
        uShafts: stage.shafts,
      });
      set(parts.sparks, {
        uTime: t,
        uBlast: stage.blast,
        uFlow: stage.sparks,
        uAspect: size.width / size.height,
      });
      const pixel = parts.sparks.uniforms["uPixel"]?.value as Vector2 | undefined;
      pixel?.set(1 / size.width, 1 / size.height);
      set(parts.embers, {
        uTime: t,
        uEmbers: stage.embers,
        uHeight: size.height * gl.getPixelRatio(),
      });
      const sheet = air.current;
      if (sheet) {
        sheet.scale.setScalar(stage.reach);
        sheet.quaternion.copy(camera.quaternion);
      }
    },
    [camera, gl, parts, size],
  );
  useTick(tick);

  return (
    <group ref={all}>
      <mesh
        geometry={parts.disc}
        material={parts.veins}
        position={[FORGE[0], 0.14, FORGE[2]]}
        rotation-x={-Math.PI / 2}
        frustumCulled={false}
      />
      <points
        geometry={parts.drift}
        material={parts.embers}
        position={[FORGE[0], 0, FORGE[2]]}
        frustumCulled={false}
      />
      <group position={FORGE}>
        <mesh ref={air} geometry={parts.sheet} material={parts.glow} frustumCulled={false} />
        <mesh geometry={parts.field} material={parts.sparks} frustumCulled={false} />
      </group>
    </group>
  );
}
