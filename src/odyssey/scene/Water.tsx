import { useCallback, useEffect, useMemo } from "react";
import { useTexture } from "@react-three/drei";
import { Color, HalfFloatType, PlaneGeometry, RepeatWrapping, Vector4, type Texture, type Vector3 } from "three";
import { Water as Mirror } from "three/examples/jsm/objects/Water.js";
import { asset } from "../asset";
import { journey } from "../journey";
import { cross } from "./crossStage";
import { stage } from "./forgeStage";
import { palette } from "./palette";
import { quality } from "./quality";
import { reflected } from "./reflected";
import { ripple } from "./ripple";
import { touch } from "./Ripples";
import { signal } from "./signalStage";
import { useTick } from "./stone";

const WATER_SIZE = 2400;
const WAVE_SCALE = 4.5;
const WAVE_SPEED = 0.45;
const RIPPLE_TEXELS = 200;

/** Water that mirrors the sky, stones and lights. The scene is drawn a second time for it. */
export function Water() {
  const normals = useTexture(asset("/textures/waternormals.webp"));
  const water = useMemo(() => {
    normals.wrapS = normals.wrapT = RepeatWrapping;
    normals.needsUpdate = true;
    // A smaller reflection on phones keeps the second draw cheap.
    const resolution = window.innerWidth < 768 ? 448 : Math.round(896 * quality.step.mirror);
    const mirror = new Mirror(new PlaneGeometry(WATER_SIZE, WATER_SIZE), {
      textureWidth: resolution,
      textureHeight: resolution,
      waterNormals: normals,
      sunDirection: palette.way.clone(),
      sunColor: new Color(),
      waterColor: new Color(),
      distortionScale: 1.6,
      fog: true,
    });
    const { material } = mirror;
    // Full range, so dark reflections do not band and lamps can still bloom.
    const sampler = material.uniforms["mirrorSampler"];
    if (sampler) (sampler.value as Texture).type = HalfFloatType;
    const size = material.uniforms["size"];
    if (size) size.value = WAVE_SCALE;
    // The stock shader adds a flat grey to every reflection, which washes out a dusk scene.
    material.fragmentShader = material.fragmentShader.replace("vec3( 0.1 )", "vec3( 0.004 )");
    // Live ripples tilt the surface, so every reflection on it moves with them.
    Object.assign(material.uniforms, ripple, { uTouch: touch, uGlide: { value: new Vector4() } });
    material.fragmentShader = material.fragmentShader
      .replace(
        "uniform vec3 waterColor;",
        /* glsl */ `uniform vec3 waterColor;
        uniform sampler2D uRipple;
        uniform vec4 uPatch;
        uniform vec4 uTouch;
        uniform vec4 uGlide;
        /** The outline of something vast and slow: a body, a tail, and two long fins. */
        float giant(vec2 at) {
          vec2 q = at - uGlide.xy;
          float c = cos(uGlide.z), s = sin(uGlide.z);
          q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
          float bend = sin(q.y * 0.07 - time * 1.3) * 0.02 * (q.y + 20.0);
          q.x -= bend;
          float body = length(q * vec2(0.21, 0.052)) - 1.0;
          float tail = length((q - vec2(0.0, 24.0)) * vec2(0.115, 0.34)) - 1.0;
          vec2 f = vec2(abs(q.x) - 7.5, q.y + 5.0 - abs(q.x) * 0.75);
          float fins = length(f * vec2(0.16, 0.42)) - 1.0;
          return smoothstep(0.75, -0.55, min(body, min(tail, fins)));
        }
        vec3 rippled(vec2 at) {
          vec2 uv = (at - uPatch.xy) / uPatch.z + 0.5;
          vec2 rim = min(uv, 1.0 - uv);
          float inside = smoothstep(0.0, 0.12, min(rim.x, rim.y)) * uPatch.w;
          if (inside <= 0.0) return vec3(0.0);
          float px = 1.0 / ${RIPPLE_TEXELS.toFixed(1)};
          float l = texture2D(uRipple, uv - vec2(px, 0.0)).r;
          float r = texture2D(uRipple, uv + vec2(px, 0.0)).r;
          float d = texture2D(uRipple, uv - vec2(0.0, px)).r;
          float u = texture2D(uRipple, uv + vec2(0.0, px)).r;
          return vec3(l - r, d - u, (l + r + d + u) * 0.25) * inside;
        }`,
      )
      .replace(
        "vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );",
        /* glsl */ `vec3 wave = rippled(worldPosition.xz);
        vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) + vec3(wave.x, 0.0, wave.y) * 5.5 );`,
      )
      .replace(
        "vec3 outgoingLight = albedo;",
        /* glsl */ `vec3 outgoingLight = albedo;
        // Something swims under the visitor, and the sea lights up where the pointer rests.
        if (uGlide.w > 0.01) outgoingLight *= 1.0 - 0.72 * giant(worldPosition.xz + surfaceNormal.xz * 1.6) * uGlide.w;
        float close = length(worldPosition.xz - uTouch.xy + surfaceNormal.xz * 1.2);
        float shimmer = 0.55 + 0.9 * abs(wave.x + wave.y) * 14.0;
        outgoingLight += vec3(0.05, 0.42, 0.5) * exp(-close * close * 0.045) * uTouch.z * shimmer * 0.55 * smoothstep(90.0, 30.0, distance);`,
      );
    // The mirror image can show things a little before they are there: see reflected.ts.
    const draw = mirror.onBeforeRender;
    mirror.onBeforeRender = (...args: Parameters<typeof draw>) => {
      reflected.forEach((r) => r.before());
      draw.apply(mirror, args);
      reflected.forEach((r) => r.after());
    };
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.set(0, 0, -160);
    mirror.receiveShadow = true;
    return mirror;
  }, [normals]);

  useEffect(
    () => () => {
      water.geometry.dispose();
      water.material.dispose();
    },
    [water],
  );

  const tick = useCallback(
    (t: number, delta: number) => {
      const time = water.material.uniforms["time"];
      if (time) time.value += delta * WAVE_SPEED;
      const { sunColor, waterColor, sunDirection, uGlide } = water.material.uniforms;
      (sunColor?.value as Color | undefined)
        ?.copy(palette.sun)
        .multiplyScalar(palette.shine * 1.5 * stage.sky);
      (waterColor?.value as Color | undefined)
        ?.copy(palette.sea)
        .multiplyScalar(0.2 + 0.8 * stage.sky);
      (sunDirection?.value as Vector3 | undefined)?.copy(palette.way);
      // The great shadow passes only under the opening, on a long slow curve.
      const p = journey.current;
      const seen = Math.max(0, 1 - p / 0.13);
      const lap = t * 0.055;
      (uGlide?.value as Vector4 | undefined)?.set(
        Math.sin(lap) * 26,
        8 + Math.sin(lap * 2) * 10,
        Math.atan2(Math.cos(lap) * 26, Math.cos(lap * 2) * 20) * -1,
        Math.min(1, seen * 1.6),
      );
      water.visible = cross.c < 0.3 || signal.g > 0.02;
    },
    [water],
  );

  useTick(tick);

  return <primitive object={water} />;
}
