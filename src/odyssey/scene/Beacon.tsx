import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
} from "three";
import { BEACON } from "../journey";
import { CHRISTMAS } from "../season";
import { stage } from "./forgeStage";
import { noiseTexture } from "./noise";
import { signal } from "./signalStage";
import { AMBER, stoneObelisk, useStone, useTick } from "./stone";
import { smooth } from "./track";
import { starShape, Tree, tree } from "./Tree";

const HEIGHT = 64;

export function Beacon() {
  const stone = useStone();
  const parts = useMemo(() => {
    const flow = { uTime: { value: 0 }, uVeins: { value: 0 }, uNoise: { value: noiseTexture() } };
    const skin = stone.clone();
    skin.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, flow);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vCarve;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCarve = position;");
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vCarve;\nuniform float uTime, uVeins;\nuniform sampler2D uNoise;",
        )
        .replace(
          "#include <map_fragment>",
          /* glsl */ `#include <map_fragment>
          // Cut into every face: a tall frame, dials like the ones on the doors, and wild veins.
          float high = vCarve.y + ${(HEIGHT / 2).toFixed(1)};
          float half2 = mix(4.2, 1.4, high / ${HEIGHT.toFixed(1)}) * 0.7071;
          float side = abs(vCarve.x) > abs(vCarve.z) ? vCarve.z : vCarve.x;
          float px = fwidth(high) + 0.01;
          float cuts = (1.0 - smoothstep(0.03, 0.05 + px, abs(abs(side) - half2 * 0.74)));
          float step2 = mod(high, 9.0) - 4.5;
          float dial = length(vec2(side, step2));
          cuts += (1.0 - smoothstep(0.02, 0.05 + px, abs(dial - half2 * 0.5))) + (1.0 - smoothstep(0.02, 0.04 + px, abs(dial - half2 * 0.32)));
          cuts += (1.0 - smoothstep(0.02, 0.04 + px, abs(abs(step2) - 4.45))) * step(abs(side), half2 * 0.74);
          float vein = (1.0 - smoothstep(0.0, 0.1, texture2D(uNoise, vec2(side * 0.05 + 0.3, high * 0.035)).r)) * step(half2 * 0.5, dial);
          float etched = clamp(cuts + vein * 0.7, 0.0, 1.0);
          diffuseColor.rgb *= 1.0 - 0.65 * etched;`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `#include <emissivemap_fragment>
          float surge = 0.55 + 0.45 * sin(high * 0.42 - uTime * 2.1);
          totalEmissiveRadiance += vec3(1.0, 0.52, 0.18) * etched * uVeins * surge * 1.9;`,
        );
    };
    return { flow, skin, shaft: stoneObelisk(1.4, 4.2, HEIGHT), star: CHRISTMAS ? starShape(3.6) : null };
  }, [stone]);
  useEffect(
    () => () => {
      parts.skin.dispose();
      parts.shaft.dispose();
      parts.star?.dispose();
    },
    [parts],
  );
  const lamp = useRef<Mesh>(null);
  const beam = useRef<MeshBasicMaterial>(null);

  const tick = useCallback((t: number, delta: number) => {
    const m = lamp.current;
    if (!m) return;
    // The star only sways, so it never shows its thin side.
    if (CHRISTMAS) m.rotation.y = Math.sin(t * 0.5) * 0.45;
    else m.rotation.y += delta * 0.6;
    const finale = signal.g > 0;
    m.scale.setScalar(1 + Math.sin(t * 1.6) * 0.08);
    // Goes out while the Forge has the darkness to itself. In the Signal it is the heart of it all.
    const lit = finale ? Math.max(0.24, Math.min(1.2, signal.lamp / 380)) : Math.max(0, (stage.sky - 0.3) / 0.7);
    (m.material as MeshStandardMaterial).emissiveIntensity = 9 * lit;
    m.visible = !finale || (signal.leave >= 1 && signal.lamp > 6);
    parts.flow.uTime.value = t;
    parts.flow.uVeins.value = finale ? smooth(0.3, 0.62, signal.s) : 0.35 * lit;
    // On the tree the lights come on from the foot upwards, when the signal reaches it.
    tree.lit = finale ? smooth(0.26, 0.34, signal.s) : lit;
    tree.up = finale ? smooth(0.28, 0.62, signal.s) : 1;
    if (beam.current) beam.current.opacity = finale ? 0 : 0.5 * lit;
  }, [parts]);
  useTick(tick);

  return (
    <group position={BEACON}>
      {CHRISTMAS ? <Tree /> : <mesh geometry={parts.shaft} material={parts.skin} position={[0, HEIGHT / 2 - 4, 0]} castShadow />}
      <mesh ref={lamp} position={[0, HEIGHT - 1.2, 0]}>
        {parts.star ? <primitive object={parts.star} attach="geometry" /> : <octahedronGeometry args={[2, 0]} />}
        <meshStandardMaterial color="#1a0d02" emissive={AMBER} emissiveIntensity={9} flatShading />
      </mesh>
      <mesh position={[0, HEIGHT + 150, 0]}>
        <cylinderGeometry args={[0.12, 0.5, 300, 12, 1, true]} />
        <meshBasicMaterial
          ref={beam}
          color={AMBER}
          transparent
          opacity={0.5}
          blending={AdditiveBlending}
          depthWrite={false}
          fog={false}
        />
      </mesh>
    </group>
  );
}
