import { useCallback, useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial } from "three";
import { BEACON } from "../journey";
import { set } from "./Eruption";
import { launches } from "./launches";
import { signal } from "./signalStage";
import { useTick } from "./stone";

const MOST = 40;

/** Lights the visitor sends up. They live only in this tab, and nothing about them is stored. */
export function Lanterns() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const parts = useMemo(() => {
    const field = new BufferGeometry();
    // x: when it left (seconds), y: its own number, z: which side it rises on.
    field.setAttribute("position", new BufferAttribute(new Float32Array(MOST * 3).fill(-999), 3));
    const glow = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uHeight: { value: 900 } },
      vertexShader: /* glsl */ `
        uniform float uTime, uHeight;
        varying float vLight;
        void main() {
          float age = uTime - position.x;
          float up = 1.0 - exp(-age * 0.22);
          float turn = position.y * 2.4 + age * 0.1;
          // From the water in front of the visitor, round the tower, and on into the sky.
          vec3 low = vec3(position.z * (6.0 + fract(position.y * 0.37) * 10.0), 1.5, 74.0);
          vec3 high = vec3(sin(turn) * (18.0 + fract(position.y * 0.61) * 40.0), 60.0 + fract(position.y * 0.77) * 70.0 + age * 0.6, cos(turn) * 24.0);
          vec3 at = mix(low, high, up);
          at.x += sin(age * 0.8 + position.y) * 1.2;
          vec4 view = modelViewMatrix * vec4(at, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp(uHeight * 1.7 / max(1.0, -view.z), 4.0, uHeight * 0.09);
          vLight = position.x < -900.0 ? 0.0 : smoothstep(0.0, 0.5, age) * (0.8 + 0.2 * sin(uTime * 2.6 + position.y * 5.0));
        }`,
      fragmentShader: /* glsl */ `
        varying float vLight;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float light = exp(-r * r * 34.0) * 4.0 + exp(-r * r * 4.5) * 0.42;
          gl_FragColor = vec4(mix(vec3(1.0, 0.55, 0.22), vec3(1.0, 0.92, 0.78), exp(-r * r * 26.0)) * light * vLight * (1.0 - smoothstep(0.7, 1.0, r)), 1.0);
        }`,
    });
    return { field, glow };
  }, []);
  useEffect(
    () => () => {
      parts.field.dispose();
      parts.glow.dispose();
    },
    [parts],
  );
  useTick(
    useCallback(
      (t: number) => {
        const at = parts.field.getAttribute("position") as BufferAttribute;
        while (launches.waiting > 0) {
          launches.waiting -= 1;
          const n = launches.sent++;
          at.setXYZ(n % MOST, t, n + 1, n % 2 ? 1 : -1);
          at.needsUpdate = true;
        }
        set(parts.glow, { uTime: t, uHeight: size.height * gl.getPixelRatio() });
        parts.field.setDrawRange(0, signal.s > 0.6 && signal.out <= 0 ? MOST : 0);
      },
      [gl, parts, size],
    ),
  );
  return <points geometry={parts.field} material={parts.glow} position={BEACON} frustumCulled={false} />;
}
