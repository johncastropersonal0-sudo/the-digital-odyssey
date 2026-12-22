import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Matrix4, type InstancedMesh, type PointLight } from "three";
import { GATE_Z } from "../journey";
import { door } from "./doorStage";
import { gateStone } from "./gateStone";
import { AMBER, stoneBox, useStone, useTick } from "./stone";

/** Face of each pillar that looks into the passage, just proud of the stone. */
const INNER = 6.46;
const SEAM_GLOW = 5;

/** Marker stones lining the processional way to the gate. */
export const MARKERS = Array.from({ length: 10 }, (_, i) => ({
  z: 34 - i * 8.5,
  h: 2.2 + (i % 3) * 0.7 + i * 0.25,
}));

export function Gate() {
  const stone = useStone();
  const gate = useMemo(() => gateStone(), []);
  useEffect(() => () => gate.dispose(), [gate]);
  const post = useMemo(() => stoneBox(0.9, 1, 0.9), []);
  const posts = useRef<InstancedMesh>(null);
  const caps = useRef<InstancedMesh>(null);

  // The lamp in the passage: shut away behind the doors at first, then pouring out between them.
  const lamp = useRef<PointLight>(null);
  useTick(
    useCallback(() => {
      if (lamp.current) lamp.current.intensity = 260 + 1500 * door.open * (0.6 + 0.4 * door.light);
    }, []),
  );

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
    for (const mesh of [posts.current, caps.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, []);

  return (
    <group>
      <instancedMesh
        ref={posts}
        args={[post, undefined, MARKERS.length * 2]}
        material={stone}
        castShadow
        receiveShadow
      />
      <instancedMesh ref={caps} args={[undefined, undefined, MARKERS.length * 2]}>
        <boxGeometry args={[0.5, 0.1, 0.5]} />
        <meshStandardMaterial color="#1a0d02" emissive={AMBER} emissiveIntensity={SEAM_GLOW} />
      </instancedMesh>

      <group position={[0, 0, GATE_Z]}>
        <mesh geometry={gate} material={stone} castShadow receiveShadow />
        {[-1, 1].map((side) => (
          <group key={side}>
            {[-2.4, 0, 2.4].map((z) => (
              <Inlay
                key={z}
                size={[0.1, z === 0 ? 28 : 20, 0.14]}
                position={[side * INNER, z === 0 ? 19 : 17, z]}
              />
            ))}
            {/* Line set inside the frame on the approach face */}
            <Inlay size={[0.14, 20, 0.1]} position={[side * 10, 19, 4.56]} />
          </group>
        ))}
        <Inlay size={[11, 0.1, 0.14]} position={[0, 36.86, 0]} />
        {/* The beacon's diamond, carried on the keystone */}
        <mesh position={[0, 39, 5.45]} scale={[1, 1.4, 0.2]}>
          <octahedronGeometry args={[1.1]} />
          <meshStandardMaterial color="#1a0d02" emissive={AMBER} emissiveIntensity={SEAM_GLOW} />
        </mesh>
        <pointLight
          ref={lamp}
          color={AMBER}
          intensity={260}
          distance={64}
          decay={2}
          position={[0, 13, -3]}
        />
      </group>
    </group>
  );
}

function Inlay({
  size,
  position,
}: {
  size: [number, number, number];
  position: [number, number, number];
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color="#1a0d02" emissive={AMBER} emissiveIntensity={SEAM_GLOW} />
    </mesh>
  );
}
