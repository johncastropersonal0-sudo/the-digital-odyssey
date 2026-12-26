import { useCallback, useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, Vector3 } from "three";
import { BEACON } from "../journey";
import { starSpot } from "../progress";
import { set } from "./Eruption";
import { visitor } from "./page/visitor";
import { CALM } from "./quality";
import { signal } from "./signalStage";
import { useTick } from "./stone";
import { smooth } from "./track";

const at = new Vector3();

/**
 * Whoever wrote a doubt of their own and let it burn finds it again at the end: the brightest star over the
 * beacon. The words are gone, only the light is left. Without one, nothing is there.
 */
export function OwnStar() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera);
  const parts = useMemo(() => {
    const field = new BufferGeometry();
    field.setAttribute("position", new BufferAttribute(new Float32Array(3), 3));
    const light = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uLit: { value: 0 }, uHeight: { value: 900 } },
      vertexShader: /* glsl */ `
        uniform float uHeight;
        void main() {
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uHeight * 0.15;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uLit;
        void main() {
          vec2 p = (gl_PointCoord - 0.5) * 2.0;
          float r = length(p);
          float beat = 0.86 + 0.14 * sin(uTime * 1.7);
          float core = exp(-r * r * 900.0) * 3.0 + exp(-r * r * 90.0) * 0.8;
          float rays = exp(-abs(p.x) * 70.0) * exp(-abs(p.y) * 5.5) + exp(-abs(p.y) * 70.0) * exp(-abs(p.x) * 8.0);
          float halo = exp(-r * 5.0) * 0.16;
          float light = (core + rays * 0.75 * beat + halo) * (1.0 - smoothstep(0.7, 1.0, r)) * uLit;
          gl_FragColor = vec4(mix(vec3(1.0, 0.72, 0.36), vec3(1.0, 0.95, 0.86), min(1.0, core)) * light * 1.6, 1.0);
        }`,
    });
    return { field, light };
  }, []);
  useEffect(
    () => () => {
      parts.field.dispose();
      parts.light.dispose();
      starSpot.lit = 0;
    },
    [parts],
  );
  const tall = size.height > size.width;
  const place = useMemo<[number, number, number]>(() => [tall ? 100 : 400, tall ? 560 : 500, BEACON[2] - 700], [tall]);
  useTick(
    useCallback(
      (t: number) => {
        const lit = visitor.given ? smooth(0.86, 0.94, signal.s) : 0;
        parts.field.setDrawRange(0, lit > 0 ? 1 : 0);
        starSpot.lit = lit * (1 - smooth(0.02, 0.2, signal.out)) + smooth(0.75, 0.95, signal.out) * lit;
        if (!lit) return;
        set(parts.light, { uTime: CALM ? 0 : t, uLit: lit, uHeight: size.height * gl.getPixelRatio() });
        at.set(...place).project(camera);
        if (at.z > 1) starSpot.lit = 0;
        starSpot.x = (at.x * 0.5 + 0.5) * size.width;
        starSpot.y = (0.5 - at.y * 0.5) * size.height;
      },
      [camera, gl, parts, place, size],
    ),
  );
  return <points geometry={parts.field} material={parts.light} position={place} frustumCulled={false} />;
}
