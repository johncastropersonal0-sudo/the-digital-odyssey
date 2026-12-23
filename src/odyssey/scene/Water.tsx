import { useCallback, useEffect, useMemo } from "react";
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import {
  Color,
  Frustum,
  HalfFloatType,
  Matrix4,
  PlaneGeometry,
  RepeatWrapping,
  Vector4,
  type Camera,
  type Group,
  type Scene,
  type Texture,
  type Vector3,
  type WebGLRenderer,
} from "three";
import { Water as Mirror } from "three/examples/jsm/objects/Water.js";
import { asset } from "../asset";
import { journey } from "../journey";
import { cross } from "./crossStage";
import { stage } from "./forgeStage";
import { palette } from "./palette";
import { beat, CALM, quality } from "./quality";
import { reflected } from "./reflected";
import { ripple } from "./ripple";
import { touch } from "./Ripples";
import { signal, spark } from "./signalStage";
import { useTick } from "./stone";
import { smooth } from "./track";

const WATER_SIZE = 2400;
const WAVE_SCALE = 4.5;
const WAVE_SPEED = 0.45;
const RIPPLE_TEXELS = 200;

const SURFACE = /* glsl */ `
  uniform sampler2D mirrorSampler;
  uniform sampler2D normalSampler;
  uniform float alpha, time, size, distortionScale;
  uniform vec3 sunColor, sunDirection, eye, waterColor;
  uniform sampler2D uRipple;
  uniform vec4 uPatch, uTouch, uGlide, uSpark;
  uniform float uRim;
  varying vec4 mirrorCoord;
  varying vec4 worldPosition;
  #include <common>
  #include <packing>
  #include <bsdfs>
  #include <fog_pars_fragment>
  #include <logdepthbuf_pars_fragment>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>

  /** Four sheets of small waves sliding over each other. */
  vec3 waves(vec2 at) {
    vec3 sum = texture2D(normalSampler, at / 103.0 + time * vec2(1.0 / 17.0, 1.0 / 29.0)).rgb
      + texture2D(normalSampler, at / 107.0 + time * vec2(1.0 / 19.0, -1.0 / 31.0)).rgb
      + texture2D(normalSampler, at / vec2(8907.0, 9803.0) + time * vec2(1.0 / 101.0, 1.0 / 97.0)).rgb
      + texture2D(normalSampler, at / vec2(1091.0, 1027.0) + time * vec2(-1.0 / 109.0, 1.0 / 113.0)).rgb;
    return sum * 0.5 - 1.0;
  }
  /** The outline of something vast and slow: a body, a tail, and two long fins. */
  float giant(vec2 at) {
    vec2 q = at - uGlide.xy;
    float c = cos(uGlide.z), s = sin(uGlide.z);
    q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    q.x -= sin(q.y * 0.07 - time * 1.3) * 0.02 * (q.y + 20.0);
    float body = length(q * vec2(0.21, 0.052)) - 1.0;
    float tail = length((q - vec2(0.0, 24.0)) * vec2(0.115, 0.34)) - 1.0;
    vec2 f = vec2(abs(q.x) - 7.5, q.y + 5.0 - abs(q.x) * 0.75);
    float fins = length(f * vec2(0.16, 0.42)) - 1.0;
    return 1.0 - smoothstep(-0.55, 0.75, min(body, min(tail, fins)));
  }
  /** Live ripples: how the surface tilts here, and how high it stands. */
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
  }

  void main() {
    #include <logdepthbuf_fragment>
    vec2 here = worldPosition.xz;
    vec3 wave = rippled(here);
    vec3 up = normalize(waves(here * size).xzy * vec3(1.5, 1.0, 1.5) + vec3(wave.x, 0.0, wave.y) * 5.5);
    vec3 toEye = eye - worldPosition.xyz;
    float far = length(toEye);
    vec3 look = toEye / far;

    // The sun: a broad sheen and a tight glitter.
    float glint = 2.0 * pow(max(dot(look, reflect(-sunDirection, up)), 0.0), 100.0);
    float sheen = 0.5 * max(dot(sunDirection, up), 0.0);

    // The mirror image, bent by every wave and ripple.
    vec2 bend = up.xz * (0.001 + 1.0 / far) * distortionScale;
    vec3 mirrored = texture2D(mirrorSampler, mirrorCoord.xy / mirrorCoord.w + bend).rgb;

    float facing = max(dot(look, up), 0.0);
    float shine = 0.3 + 0.7 * pow(1.0 - facing, 5.0);
    vec3 deep = (sunColor * sunColor * sheen * 0.3 + facing * waterColor) * getShadowMask();
    vec3 color = mix(deep, vec3(0.004) + mirrored * (0.9 + sunColor * glint), shine);

    // Something swims under the visitor, and the sea lights up where the pointer rests.
    if (uGlide.w > 0.01) color *= 1.0 - 0.72 * giant(here + up.xz * 1.6) * uGlide.w;
    float near = length(here - uTouch.xy + up.xz * 1.2);
    float shimmer = 0.55 + 0.9 * abs(wave.x + wave.y) * 14.0;
    color += vec3(0.05, 0.42, 0.5) * exp(-near * near * 0.045) * uTouch.z * shimmer * 0.55
      * (1.0 - smoothstep(30.0, 90.0, far));

    // The point of light on its way down glitters on the waves below it.
    if (uSpark.w > 0.0) {
      vec3 ray = normalize(uSpark.xyz - worldPosition.xyz);
      float mirrorLine = max(dot(look, reflect(-ray, normalize(up * vec3(2.2, 1.0, 2.2)))), 0.0);
      color += vec3(1.0, 0.62, 0.3) * (pow(mirrorLine, 90.0) * 1.6 + pow(mirrorLine, 14.0) * 0.12) * uSpark.w;
    }

    // Seen from high up, the sea has no edge: it thins out into the stars.
    float solid = 1.0 - uRim * smoothstep(520.0, 1150.0, length(here - vec2(0.0, -160.0)));
    gl_FragColor = vec4(color, alpha * solid);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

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
      // Reduced motion makes the sea slower and smoother. It never takes it away.
      distortionScale: CALM ? 1 : 1.6,
      fog: true,
    });
    const { material } = mirror;
    // Full range, so dark reflections do not band and lamps can still bloom.
    const sampler = material.uniforms["mirrorSampler"];
    if (sampler) (sampler.value as Texture).type = HalfFloatType;
    const size = material.uniforms["size"];
    if (size) size.value = WAVE_SCALE;
    Object.assign(material.uniforms, ripple, { uTouch: touch, uGlide: { value: new Vector4() }, uSpark: { value: new Vector4() }, uRim: { value: 0 } });
    // The surface is drawn by our own shader. Only the mirror picture comes from the library, so
    // an update there can no longer take the sea away.
    material.fragmentShader = SURFACE;
    // The mirror image can show things a little before they are there: see reflected.ts.
    const draw = mirror.onBeforeRender;
    mirror.onBeforeRender = () => {};
    // Drawn on its own before the real picture. In the middle of it, the things that are moved for
    // the mirror would stay moved for the visitor too, and jump about.
    const reflect = (gl: WebGLRenderer, scene: Scene, camera: Camera) => {
      reflected.forEach((r) => r.before());
      draw.call(mirror, gl, scene, camera, mirror.geometry, mirror.material, null as unknown as Group);
      reflected.forEach((r) => r.after());
    };
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.set(0, 0, -160);
    mirror.receiveShadow = true;
    // While its rim is see-through it is drawn before the other see-through things.
    mirror.renderOrder = -1;
    return Object.assign(mirror, { reflect });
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
      if (time) time.value += delta * WAVE_SPEED * (CALM ? 0.3 : 1);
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
      // Only on the way down to the Signal; from there on the sea is drawn as ever.
      const fall = signal.g > 0 ? 1 - smooth(0.2, 0.27, signal.g) : 0;
      const { uSpark, uRim } = water.material.uniforms;
      (uSpark?.value as Vector4 | undefined)?.set(spark.x, spark.y, spark.z, fall);
      if (uRim) uRim.value = fall;
      water.material.transparent = fall > 0;
    },
    [water],
  );

  useTick(tick);
  const view = useMemo(() => ({ frustum: new Frustum(), matrix: new Matrix4() }), []);
  useFrame(({ gl, scene, camera }) => {
    if (beat.frame % 2 || !water.visible || quality.covered) return;
    camera.updateMatrixWorld();
    water.updateMatrixWorld();
    view.frustum.setFromProjectionMatrix(view.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (view.frustum.intersectsObject(water)) water.reflect(gl, scene, camera);
  }, 0.5);

  return <primitive object={water} />;
}
