import { useCallback, useRef } from "react";
import type { Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial } from "three";
import { FORGE, journey } from "../journey";
import { forgeAt } from "../progress";
import { stage } from "./forgeStage";
import { AMBER, useTick } from "./stone";
import { smooth } from "./track";

const RINGS = [
  { r: 6.4, tube: 0.16, axis: [1, 0, 0.2], speed: 0.16 },
  { r: 5.5, tube: 0.13, axis: [0.3, 1, 0], speed: -0.22 },
  { r: 4.6, tube: 0.11, axis: [0, 0.4, 1], speed: 0.3 },
  { r: 3.7, tube: 0.09, axis: [1, 1, 0], speed: -0.4 },
  { r: 2.8, tube: 0.07, axis: [0.2, 0.3, 1], speed: 0.55 },
] as const;
/** How much a fast scroll spins the rings up. */
const SCROLL_SPIN = 14;

export function Forge() {
  const rings = useRef<(Group | null)[]>([]);
  const brass = useRef<Group>(null);
  const core = useRef<Mesh>(null);
  const beads = useRef<(MeshStandardMaterial | null)[]>([]);
  const spin = useRef(1);

  const tick = useCallback((t: number, delta: number) => {
    // The astrolabe wakes as the visitor arrives: faster rings and a beating core.
    const awake = Math.min(1, stage.heat);
    const want = 1 + stage.heat * 1.6 + Math.min(6, Math.abs(journey.velocity) * SCROLL_SPIN);
    spin.current += (want - spin.current) * (1 - Math.exp(-delta * 3));
    // Once the skills circle the new world, the brass rings draw in and stay inside their sphere.
    const inside = smooth(forgeAt(0.72), forgeAt(0.8), journey.current);
    brass.current?.scale.setScalar(1 - (window.innerWidth < window.innerHeight ? 0.46 : 0.3) * inside);
    RINGS.forEach((ring, i) => {
      const g = rings.current[i];
      if (!g) return;
      const a = ring.speed * delta * spin.current;
      g.rotation.x += a * ring.axis[0];
      g.rotation.y += a * ring.axis[1];
      g.rotation.z += a * ring.axis[2];
    });
    if (core.current) {
      core.current.rotation.y += delta * 0.25;
      core.current.rotation.x += delta * 0.1;
      core.current.position.y = Math.sin(t * 0.7) * 0.25;
      const beat = awake * (0.5 + 0.5 * Math.sin(t * 2.6));
      core.current.scale.setScalar(Math.max(0.001, stage.kernel * (1 + beat * 0.12)));
      core.current.visible = stage.kernel > 0;
      (core.current.material as MeshPhysicalMaterial).emissiveIntensity =
        stage.core * (1 + beat * 0.5);
    }
    // The beads on the rings go dim with the core, then light up with it.
    const bead = Math.min(6, stage.core * 3.75);
    beads.current.forEach((m) => {
      if (m) m.emissiveIntensity = bead;
    });
  }, []);
  useTick(tick);

  return (
    <>
      <group position={FORGE}>
        <group ref={brass}>
        {RINGS.map((ring, i) => (
          <group
            key={ring.r}
            ref={(g) => {
              rings.current[i] = g;
            }}
            rotation={[i * 0.7, i * 1.1, i * 0.4]}
          >
            <mesh castShadow>
              <torusGeometry args={[ring.r, ring.tube, 20, 160]} />
              <meshStandardMaterial color="#c79a55" metalness={1} roughness={0.28} envMapIntensity={1.4} />
            </mesh>
            <mesh position={[ring.r, 0, 0]}>
              <sphereGeometry args={[ring.tube * 2.2, 20, 20]} />
              <meshStandardMaterial
                ref={(m) => {
                  beads.current[i] = m;
                }}
                color="#1a0d02"
                emissive={AMBER}
                emissiveIntensity={6}
              />
            </mesh>
          </group>
        ))}
        </group>
        <mesh ref={core} castShadow>
          <icosahedronGeometry args={[1.5, 0]} />
          <meshPhysicalMaterial
            color="#2a1606"
            emissive={AMBER}
            emissiveIntensity={1.6}
            roughness={0.15}
            metalness={0.2}
            clearcoat={1}
            flatShading
          />
        </mesh>
      </group>
    </>
  );
}
