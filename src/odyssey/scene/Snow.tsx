import { useCallback, useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { BufferAttribute, BufferGeometry, ShaderMaterial } from "three";
import { journey, prologueAt } from "../progress";
import { set } from "./Eruption";
import { CALM, LITE, quality } from "./quality";
import { useTick } from "./stone";

const COUNT = LITE ? 2400 : 4200;
const BOX = [64, 30, 62] as const;

/** Soft snow over the sea at the opening, on the festive days only. It ends where the journey begins. */
export function Snow() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const parts = useMemo(() => {
    const field = new BufferGeometry();
    const at = new Float32Array(COUNT * 3);
    const seed = new Float32Array(COUNT * 2);
    // Scattered without any order. Evenly spread numbers would line up into rows in the distance.
    let last = 20261224;
    const any = () => (last = (last * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < COUNT; i++) {
      at.set([any(), any(), any()], i * 3);
      seed.set([any(), any()], i * 2);
    }
    field.setAttribute("position", new BufferAttribute(at, 3));
    field.setAttribute("seed", new BufferAttribute(seed, 2));
    const flakes = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uHeight: { value: 900 } },
      vertexShader: /* glsl */ `
        attribute vec2 seed;
        uniform float uTime, uShow, uHeight;
        varying float vLight;
        void main() {
          vec3 box = vec3(${BOX.map((n) => n.toFixed(1)).join(", ")});
          vec3 at = position * box;
          // Every flake has its own weight, and rocks a little on its way down.
          at.y -= uTime * (0.55 + seed.x * 0.75);
          at.x += uTime * 0.28 + sin(uTime * (0.5 + seed.y * 0.7) + seed.x * 60.0) * 0.45;
          at.z += cos(uTime * (0.4 + seed.x * 0.6) + seed.y * 60.0) * 0.35;
          vec2 centre = vec2(cameraPosition.x, cameraPosition.z - box.z * 0.46);
          at.xz = mod(at.xz - centre, box.xz) - box.xz * 0.5 + centre;
          at.y = mod(at.y, box.y);
          vec4 view = viewMatrix * vec4(at, 1.0);
          float away = -view.z;
          vLight = uShow * smoothstep(1.6, 5.0, away) * smoothstep(box.z * 0.95, box.z * 0.45, away);
          // It melts into the water, and appears out of nothing high up.
          vLight *= smoothstep(0.0, 0.7, at.y) * smoothstep(box.y, box.y * 0.85, at.y);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp(uHeight * mix(0.075, 0.2, seed.y * seed.y) / max(0.5, away) * 1.7, 2.2, uHeight * 0.034);
          if (vLight < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vLight;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(0.93, 0.9, 1.0), smoothstep(1.0, 0.15, r) * vLight * 0.95);
        }`,
    });
    return { field, flakes };
  }, []);
  useEffect(
    () => () => {
      parts.field.dispose();
      parts.flakes.dispose();
    },
    [parts],
  );
  const tick = useCallback(
    (t: number) => {
      const end = prologueAt(0.98);
      const start = prologueAt(0.62);
      const show = 1 - Math.min(1, Math.max(0, (journey.current - start) / (end - start)));
      parts.field.setDrawRange(0, show > 0 ? Math.floor(COUNT * Math.max(0.7, quality.step.dust)) : 0);
      set(parts.flakes, { uTime: CALM ? 40 : t + 40, uShow: show, uHeight: size.height * gl.getPixelRatio() });
    },
    [gl, parts, size],
  );
  useTick(tick);
  return <points geometry={parts.field} material={parts.flakes} frustumCulled={false} />;
}
