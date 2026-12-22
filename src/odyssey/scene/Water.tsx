import { useCallback, useEffect, useMemo } from "react";
import { useTexture } from "@react-three/drei";
import { Color, HalfFloatType, PlaneGeometry, RepeatWrapping, type Texture } from "three";
import { Water as Mirror } from "three/examples/jsm/objects/Water.js";
import { asset } from "../asset";
import { SUN_DIR } from "../journey";
import { stage } from "./forgeStage";
import { ripple } from "./ripple";
import { useTick } from "./stone";

const WATER_SIZE = 2400;
const WAVE_SCALE = 4.5;
const WAVE_SPEED = 0.45;
const RIPPLE_TEXELS = 200;
const SUNLIGHT = new Color(0xffb27a);
const DEEP = new Color(0x04141c);

/** Water that mirrors the sky, stones and lights. The scene is drawn a second time for it. */
export function Water() {
  const normals = useTexture(asset("/textures/waternormals.jpg"));
  const water = useMemo(() => {
    normals.wrapS = normals.wrapT = RepeatWrapping;
    normals.needsUpdate = true;
    // A smaller reflection on phones keeps the second draw cheap.
    const resolution = window.innerWidth < 768 ? 384 : 768;
    const mirror = new Mirror(new PlaneGeometry(WATER_SIZE, WATER_SIZE), {
      textureWidth: resolution,
      textureHeight: resolution,
      waterNormals: normals,
      sunDirection: SUN_DIR.clone(),
      sunColor: SUNLIGHT,
      waterColor: DEEP,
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
    Object.assign(material.uniforms, ripple);
    material.fragmentShader = material.fragmentShader
      .replace(
        "uniform vec3 waterColor;",
        /* glsl */ `uniform vec3 waterColor;
        uniform sampler2D uRipple;
        uniform vec4 uPatch;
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
      );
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
    (_t: number, delta: number) => {
      const time = water.material.uniforms["time"];
      if (time) time.value += delta * WAVE_SPEED;
      const { sunColor, waterColor } = water.material.uniforms;
      (sunColor?.value as Color | undefined)?.copy(SUNLIGHT).multiplyScalar(stage.sky);
      (waterColor?.value as Color | undefined)?.copy(DEEP).multiplyScalar(0.2 + 0.8 * stage.sky);
    },
    [water],
  );
  useTick(tick);

  return <primitive object={water} />;
}
