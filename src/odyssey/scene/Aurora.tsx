import { useCallback, useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { AdditiveBlending, PlaneGeometry, ShaderMaterial } from "three";
import { journey, PROLOGUE, shareOf, THRESHOLD } from "../progress";
import { CALM } from "./quality";
import { useTick } from "./stone";
import { smooth } from "./track";

/**
 * Ultra-restrained atmospheric horizon rim behind the carved stone title. No ray stripes or loud
 * flares — just a whisper-soft warm-ivory separation veil that gently follows pointer parallax and
 * dissolves cleanly before entering the Archive.
 */
export function Aurora() {
  const pointer = useThree((s) => s.pointer);

  const { geometry, material } = useMemo(() => {
    const geometry = new PlaneGeometry(190, 56, 1, 1);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uFade: { value: 1 },
        uLook: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uFade;
        uniform float uLook;

        void main() {
          vec2 p = vUv - vec2(0.5 + uLook * 0.06, 0.12);
          float breath = 0.92 + 0.08 * sin(uTime * 0.45);
          // Smooth elliptical backlight to carve the stone silhouette cleanly against dusk.
          float core = exp(-pow(p.x * 2.9, 2.0) - pow(p.y * 2.6, 2.0));
          float band = exp(-pow(p.y * 9.5, 2.0)) * exp(-pow(p.x * 2.1, 2.0));
          float edge = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));

          vec3 rim = vec3(0.95, 0.84, 0.72);
          vec3 warm = vec3(0.92, 0.68, 0.45);
          vec3 color = mix(warm, rim, clamp(band * 1.4, 0.0, 1.0));

          float alpha = (core * 0.11 + band * 0.09) * edge * breath * uFade;
          if (alpha < 0.001) discard;
          gl_FragColor = vec4(color * alpha, alpha);
        }
      `,
    });
    return { geometry, material };
  }, []);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useTick(
    useCallback(
      (t: number) => {
        const a = shareOf(PROLOGUE, journey.current) + shareOf(THRESHOLD, journey.current) * 2.2;
        const fade = 1 - smooth(0.42, 1.2, a);
        const fadeU = material.uniforms["uFade"];
        const timeU = material.uniforms["uTime"];
        const lookU = material.uniforms["uLook"];
        if (fadeU) fadeU.value = fade;
        if (timeU) timeU.value = CALM ? 0 : t;
        if (lookU) lookU.value += (pointer.x - (lookU.value as number)) * 0.04;
      },
      [material, pointer],
    ),
  );

  return <mesh geometry={geometry} material={material} position={[0, 18, -36]} renderOrder={-1} />;
}
