import { useCallback, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  type PointLight,
} from "three";
import { BEACON } from "../journey";
import { stage } from "./forgeStage";
import { AMBER, stoneObelisk, useStone, useTick } from "./stone";

const HEIGHT = 64;

export function Beacon() {
  const stone = useStone();
  const shaft = useMemo(() => stoneObelisk(1.4, 4.2, HEIGHT), []);
  const lamp = useRef<Mesh>(null);
  const beam = useRef<MeshBasicMaterial>(null);
  const light = useRef<PointLight>(null);

  const tick = useCallback((t: number, delta: number) => {
    const m = lamp.current;
    if (!m) return;
    m.rotation.y += delta * 0.6;
    m.scale.setScalar(1 + Math.sin(t * 1.6) * 0.08);
    // Goes out while the Forge has the darkness to itself.
    const lit = Math.max(0, (stage.sky - 0.3) / 0.7);
    (m.material as MeshStandardMaterial).emissiveIntensity = 9 * lit;
    if (beam.current) beam.current.opacity = 0.5 * lit;
    if (light.current) light.current.intensity = 3000 * lit;
  }, []);
  useTick(tick);

  return (
    <group position={BEACON}>
      <mesh geometry={shaft} material={stone} position={[0, HEIGHT / 2 - 4, 0]} castShadow />
      <mesh ref={lamp} position={[0, HEIGHT - 1.2, 0]}>
        <octahedronGeometry args={[2, 0]} />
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
      <pointLight
        ref={light}
        color={AMBER}
        intensity={3000}
        distance={160}
        decay={2}
        position={[0, HEIGHT, 0]}
      />
    </group>
  );
}
