import { useCallback, useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { BackSide, ShaderMaterial, SphereGeometry, type Mesh } from "three";
import { stage } from "./forgeStage";
import { noiseTexture } from "./noise";
import { palette } from "./palette";
import { useTick } from "./stone";

/** The sky every chapter shares: painted from the palette, so it can turn into any of them. */
function skyMaterial() {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      uTop: { value: palette.top },
      uMid: { value: palette.mid },
      uLow: { value: palette.low },
      uSun: { value: palette.sun },
      uWay: { value: palette.way },
      uDisc: { value: 0 },
      uShine: { value: 0 },
      uCloud: { value: 0 },
      uStars: { value: 0 },
      uMilk: { value: 0 },
      uDay: { value: 1 },
      uTime: { value: 0 },
      uNoise: { value: noiseTexture() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWay;
      void main() {
        vWay = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position.z = gl_Position.w * 0.99999;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uMid, uLow, uSun, uWay;
      uniform float uDisc, uShine, uCloud, uStars, uMilk, uDay, uTime;
      uniform sampler2D uNoise;
      varying vec3 vWay;
      float hash(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float stars(vec3 d, float size, float rare) {
        vec3 p = d * size;
        vec3 cell = floor(p);
        float luck = hash(cell);
        if (luck < rare) return 0.0;
        vec3 at = cell + 0.25 + 0.5 * vec3(hash(cell + 7.1), hash(cell + 3.7), hash(cell + 9.4));
        float far = length(p - at);
        float beat = 0.7 + 0.3 * sin(uTime * (0.6 + luck * 2.0) + luck * 300.0);
        return (1.0 - smoothstep(0.0, 0.24, far)) * beat * (luck - rare) / (1.0 - rare);
      }
      void main() {
        vec3 d = normalize(vWay);
        float up = d.y;
        vec3 color = mix(uLow, uMid, smoothstep(0.0, 0.26, up));
        color = mix(color, uTop, smoothstep(0.16, 0.85, up));
        color = mix(color, uLow * 0.55, (1.0 - smoothstep(-0.25, 0.0, up)));
        float toSun = max(0.0, dot(d, uWay));
        // Light pools along the horizon under the sun, and thins out above it.
        float flat1 = exp(-pow((up - uWay.y) * 4.6, 2.0));
        color += uSun * uShine * (pow(toSun, 9.0) * 0.35 * flat1 + pow(toSun, 60.0) * 0.45);
        if (uCloud > 0.01 && up > -0.02) {
          vec2 at = d.xz / (up + 0.22);
          float a = texture2D(uNoise, at * vec2(0.07, 0.19) + uTime * 0.0006).g;
          float b = texture2D(uNoise, at * vec2(0.19, 0.5) - uTime * 0.0009).g;
          float body = smoothstep(0.47, 0.78, a * 0.72 + b * 0.36) * smoothstep(0.0, 0.1, up) * (1.0 - smoothstep(0.3, 0.9, up));
          vec3 lit = mix(uMid * 0.75, uLow * 1.15 + uSun * uShine * 0.35, pow(toSun, 3.0) * 0.8 + 0.12);
          color = mix(color, lit, body * uCloud * 0.62);
        }
        color *= uDay;
        float disc = smoothstep(0.9983, 0.99885, toSun) * uDisc * smoothstep(-0.012, 0.012, up);
        color += uSun * disc * vec3(5.5, 5.0, 4.5) * uDay;
        if (uStars > 0.01) {
          float seen = smoothstep(-0.05, 0.25, up + uMilk);
          float light = stars(d, 120.0, 0.985) * 1.7 + stars(d, 210.0, 0.985) * 0.8 + stars(d, 60.0, 0.992) * 2.6;
          color += mix(vec3(1.0, 0.86, 0.7), vec3(0.7, 0.86, 1.0), hash(floor(d * 60.0))) * light * uStars * seen;
        }
        if (uMilk > 0.01) {
          float across = dot(d, normalize(vec3(0.42, 0.62, -0.35)));
          vec2 at = d.xy * 0.62 + d.z * vec2(0.31, -0.23);
          float a = texture2D(uNoise, at + 0.2).g;
          float b = texture2D(uNoise, at * 3.1 + a * 0.22).g;
          b = b * 0.65 + 0.35 * texture2D(uNoise, at * 8.3 - a * 0.2).g;
          float band = exp(-across * across * 9.0);
          float cloud = band * smoothstep(0.3, 0.85, a * 0.65 + b * 0.5);
          color += (vec3(0.012, 0.034, 0.12) * cloud + vec3(0.075, 0.03, 0.085) * cloud * cloud * b + vec3(0.004, 0.012, 0.03) * band * b) * uMilk;
        }
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
}

export function Sky() {
  const camera = useThree((s) => s.camera);
  const parts = useMemo(() => ({ ball: new SphereGeometry(1, 48, 32), paint: skyMaterial() }), []);
  useEffect(
    () => () => {
      parts.ball.dispose();
      parts.paint.dispose();
    },
    [parts],
  );
  const mesh = useRef<Mesh>(null);
  useTick(
    useCallback(
      (t: number) => {
        const u = parts.paint.uniforms;
        const values = {
          uDisc: palette.disc,
          uShine: palette.shine,
          uCloud: palette.cloud,
          uStars: palette.stars,
          uMilk: palette.milk,
          uDay: stage.sky,
          uTime: t,
        };
        for (const [name, value] of Object.entries(values)) {
          const uniform = u[name];
          if (uniform) uniform.value = value;
        }
        mesh.current?.position.copy(camera.position);
      },
      [camera, parts],
    ),
  );
  return (
    <mesh
      ref={mesh}
      geometry={parts.ball}
      material={parts.paint}
      frustumCulled={false}
      renderOrder={-100}
    />
  );
}
