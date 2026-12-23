import { useCallback, useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial } from "three";
import { cross } from "./crossStage";
import { cursor, rush, SHY } from "./cursor";
import { door } from "./doorStage";
import { BEAM, beam } from "./Doorway";
import { set } from "./Eruption";
import { stage } from "./forgeStage";
import { LITE, quality } from "./quality";
import { signal } from "./signalStage";
import { useTick } from "./stone";

const COUNT = LITE ? 1300 : 5200;
/** The dust fills a box that travels with the visitor, so it is dense everywhere. */
const BOX = [92, 40, 104] as const;

function dust() {
  const g = new BufferGeometry();
  const at = new Float32Array(COUNT * 3);
  const seed = new Float32Array(COUNT * 2);
  for (let i = 0; i < COUNT; i++) {
    const [a, b, c] = [0.8191725, 0.6710436, 0.5497005].map((s) => (0.5 + s * (i + 1)) % 1);
    at.set([a ?? 0, b ?? 0, c ?? 0], i * 3);
    seed.set([(i * 0.4503) % 1, (i * 0.7548777) % 1], i * 2);
  }
  g.setAttribute("position", new BufferAttribute(at, 3));
  g.setAttribute("seed", new BufferAttribute(seed, 2));
  return g;
}

function dustMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      ...beam,
      uCursor: cursor,
      uRush: rush,
      uTime: { value: 0 },
      uFlow: { value: 0 },
      uBase: { value: 1 },
      uHeight: { value: 900 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 seed;
      uniform float uTime, uFlow, uBase, uHeight, uRush;
      varying float vLight;
      varying float vHeat;
      ${SHY}
      ${BEAM}
      void main() {
        vec3 box = vec3(${BOX.map((n) => n.toFixed(1)).join(", ")});
        vec3 at = position * box;
        // Slow air, a current streaming out of the doorway, and a gust from the scrolling.
        at += vec3(sin(uTime * 0.11 + seed.x * 40.0) * 1.6, uTime * (0.12 + seed.y * 0.22), uTime * 0.1 + uFlow * (0.6 + seed.x));
        at.x += sin(uTime * (0.3 + seed.y * 0.4) + seed.x * 90.0) * 0.5;
        vec3 centre = vec3(cameraPosition.x, 0.0, cameraPosition.z - box.z * 0.42);
        at.xz = mod(at.xz - centre.xz, box.xz) - box.xz * 0.5 + centre.xz;
        at.y = mod(at.y, box.y) + 0.15;
        vec4 view = viewMatrix * vec4(at, 1.0);
        view.xyz += normalize(view.xyz + 0.001) * uRush * (0.6 + seed.x * 1.8);
        float away = -view.z;
        float lit = beam(at);
        float ends = smoothstep(1.2, 4.0, away) * smoothstep(box.z * 0.92, box.z * 0.5, away) * smoothstep(box.y, box.y * 0.7, at.y);
        float twinkle = 0.55 + 0.45 * sin(uTime * (0.8 + seed.y * 2.4) + seed.x * 120.0);
        // Thin the crowd out where nothing lights it.
        float chosen = step(seed.y, 0.16 + 0.1 * uBase);
        vLight = ends * twinkle * (uBase * 0.62 * chosen + lit * 1.15);
        vHeat = clamp(lit, 0.0, 1.0);
        gl_Position = shy(projectionMatrix * view, 1.0);
        float size = mix(0.045, 0.12, pow(seed.x, 3.0));
        gl_PointSize = clamp(uHeight * size * (1.0 + 0.5 * vHeat) / max(0.5, away) * 1.9, 1.5, uHeight * 0.03);
        // Dust right in front of the eye goes soft and faint instead of sharp.
        vLight *= mix(0.3, 1.0, smoothstep(3.0, 11.0, away));
        if (vLight < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLight;
      varying float vHeat;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float light = exp(-r * r * 9.0) + exp(-r * r * 2.4) * 0.18;
        vec3 color = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.82, 0.6), vHeat);
        gl_FragColor = vec4(color * light * vLight * (1.0 - smoothstep(0.7, 1.0, r)) * 1.5, 1.0);
      }`,
  });
}

/** Thousands of specks in the air. They catch the doorway's light and shy from the pointer. */
export function Motes() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const parts = useMemo(() => ({ field: dust(), glow: dustMaterial() }), []);
  useEffect(
    () => () => {
      parts.field.dispose();
      parts.glow.dispose();
    },
    [parts],
  );
  const flow = useMemo(() => ({ far: 0 }), []);
  const tick = useCallback(
    (t: number, delta: number) => {
      const near = door.t > 0 && door.t < 1 ? door.light : 0;
      parts.field.setDrawRange(0, Math.floor(COUNT * quality.step.dust));
      flow.far += delta * (0.5 + near * 2.6);
      set(parts.glow, {
        uTime: t,
        uFlow: flow.far,
        // Nothing drifts through the Signal's total darkness.
        uBase: cross.live ? 0 : stage.sky * (signal.g > 0 ? 0.6 : 0.85),
        uHeight: size.height * gl.getPixelRatio(),
      });
    },
    [flow, gl, parts, size],
  );
  useTick(tick);
  return <points geometry={parts.field} material={parts.glow} frustumCulled={false} />;
}
