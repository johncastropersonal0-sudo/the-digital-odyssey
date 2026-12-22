import { useLayoutEffect, useMemo, useRef } from "react";
import { Matrix4, type InstancedMesh } from "three";
import { GATE_Z } from "../journey";
import { AMBER, stoneBox, useStone } from "./stone";

const PILLAR = { w: 7, h: 40, d: 9, x: 10 };
const LINTEL = { w: 34, h: 6, d: 10 };
const SEAM_GLOW = 5;

/** Marker stones lining the processional way to the gate. */
const MARKERS = Array.from({ length: 10 }, (_, i) => ({
  z: 34 - i * 8.5,
  h: 2.2 + (i % 3) * 0.7 + i * 0.25,
}));

export function Gate() {
  const stone = useStone();
  const pillar = useMemo(() => stoneBox(PILLAR.w, PILLAR.h, PILLAR.d), []);
  const lintel = useMemo(() => stoneBox(LINTEL.w, LINTEL.h, LINTEL.d), []);
  const post = useMemo(() => stoneBox(0.9, 1, 0.9), []);
  const posts = useRef<InstancedMesh>(null);
  const caps = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const m = new Matrix4();
    MARKERS.forEach((mk, i) => {
      [-1, 1].forEach((side, j) => {
        const x = side * 4.6;
        m.makeScale(1, mk.h + 2, 1).setPosition(x, (mk.h + 2) / 2 - 2, mk.z);
        posts.current?.setMatrixAt(i * 2 + j, m);
        m.makeScale(1, 1, 1).setPosition(x, mk.h + 0.07, mk.z);
        caps.current?.setMatrixAt(i * 2 + j, m);
      });
    });
    if (posts.current) posts.current.instanceMatrix.needsUpdate = true;
    if (caps.current) caps.current.instanceMatrix.needsUpdate = true;
  }, []);

  const inner = PILLAR.x - PILLAR.w / 2 - 0.04;
  return (
    <group>
      <instancedMesh ref={posts} args={[post, stone, MARKERS.length * 2]} castShadow receiveShadow />
      <instancedMesh ref={caps} args={[undefined, undefined, MARKERS.length * 2]}>
        <boxGeometry args={[0.5, 0.1, 0.5]} />
        <meshStandardMaterial color="#1a0d02" emissive={AMBER} emissiveIntensity={SEAM_GLOW} />
      </instancedMesh>

      <group position={[0, 0, GATE_Z]}>
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh
              geometry={pillar}
              material={stone}
              position={[side * PILLAR.x, PILLAR.h / 2 - 3, 0]}
              castShadow
              receiveShadow
            />
            {[-2.4, 0, 2.4].map((z) => (
              <mesh key={z} position={[side * inner, 15, z]}>
                <boxGeometry args={[0.1, z === 0 ? 30 : 22, 0.14]} />
                <meshStandardMaterial color="#1a0d02" emissive={AMBER} emissiveIntensity={SEAM_GLOW} />
              </mesh>
            ))}
          </group>
        ))}
        <mesh
          geometry={lintel}
          material={stone}
          position={[0, PILLAR.h - 3 + LINTEL.h / 2, 0]}
          castShadow
          receiveShadow
        />
        <mesh position={[0, PILLAR.h - 3 - 0.04, 0]}>
          <boxGeometry args={[11, 0.1, 0.14]} />
          <meshStandardMaterial color="#1a0d02" emissive={AMBER} emissiveIntensity={SEAM_GLOW} />
        </mesh>
        <pointLight color={AMBER} intensity={900} distance={60} decay={2} position={[0, 14, 0]} />
      </group>
    </group>
  );
}
