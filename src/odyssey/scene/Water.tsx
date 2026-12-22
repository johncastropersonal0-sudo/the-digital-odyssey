import { useCallback, useEffect, useMemo } from "react";
import { useTexture } from "@react-three/drei";
import { HalfFloatType, PlaneGeometry, RepeatWrapping, type Texture } from "three";
import { Water as Mirror } from "three/examples/jsm/objects/Water.js";
import { SUN_DIR } from "../journey";
import { useTick } from "./stone";

const WATER_SIZE = 2400;
const WAVE_SCALE = 4.5;
const WAVE_SPEED = 0.45;

/** Water that mirrors the sky, stones and lights. The scene is drawn a second time for it. */
export function Water() {
  const normals = useTexture("/textures/waternormals.jpg");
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
      sunColor: 0xffb27a,
      waterColor: 0x04141c,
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
    },
    [water],
  );
  useTick(tick);

  return <primitive object={water} />;
}
