import { useCallback, useMemo, useRef, useState } from "react";
import { useTexture } from "@react-three/drei";
import { SRGBColorSpace, type MeshStandardMaterial, type Group } from "three";
import { PROJECTS, type Project } from "../content";
import { PANEL_SPOTS } from "../journey";
import { AMBER, stoneBox, useStone, useTick } from "./stone";

const SCREEN = { w: 7.2, h: 5.4 };
const SLAB = { w: 8.4, h: 6.8, d: 0.7 };
const REST_GLOW = 0.78;
const HOVER_GLOW = 1.2;

function Panel({
  project,
  spot,
  onOpen,
}: {
  project: Project;
  spot: (typeof PANEL_SPOTS)[number];
  onOpen: (p: Project) => void;
}) {
  const stone = useStone();
  const image = useTexture(project.image);
  useMemo(() => {
    image.colorSpace = SRGBColorSpace;
    image.anisotropy = 8;
    image.needsUpdate = true;
  }, [image]);
  const slab = useMemo(() => stoneBox(SLAB.w, SLAB.h, SLAB.d), []);
  const plinth = useMemo(() => stoneBox(1.6, spot.position[1] + 4, 1.6), [spot]);
  const [hovered, setHovered] = useState(false);
  const screen = useRef<MeshStandardMaterial>(null);
  const body = useRef<Group>(null);
  const yaw = Math.atan2(spot.viewer[0] - spot.position[0], spot.viewer[2] - spot.position[2]);

  const tick = useCallback(
    (_t: number, delta: number) => {
      const k = 1 - Math.exp(-delta * 6);
      const mat = screen.current;
      if (mat) {
        mat.emissiveIntensity += ((hovered ? HOVER_GLOW : REST_GLOW) - mat.emissiveIntensity) * k;
      }
      const g = body.current;
      if (g) {
        const s = g.scale.x + ((hovered ? 1.04 : 1) - g.scale.x) * k;
        g.scale.setScalar(s);
      }
    },
    [hovered],
  );
  useTick(tick);

  return (
    <group position={spot.position} rotation-y={yaw}>
      <mesh
        geometry={plinth}
        material={stone}
        position={[0, -SLAB.h / 2 - (spot.position[1] + 4) / 2 + 0.2, -0.2]}
        castShadow
        receiveShadow
      />
      <group ref={body}>
        <mesh geometry={slab} material={stone} castShadow receiveShadow />
        <mesh
          position={[0, 0.2, SLAB.d / 2 + 0.02]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setHovered(false);
            document.body.style.cursor = "";
          }}
          onClick={(e) => {
            e.stopPropagation();
            onOpen(project);
          }}
        >
          <planeGeometry args={[SCREEN.w, SCREEN.h]} />
          <meshStandardMaterial
            ref={screen}
            color="#050505"
            roughness={0.35}
            metalness={0}
            envMapIntensity={0.25}
            emissive="#ffffff"
            emissiveMap={image}
            emissiveIntensity={REST_GLOW}
          />
        </mesh>
        <mesh position={[0, -SLAB.h / 2 + 0.32, SLAB.d / 2 + 0.02]}>
          <boxGeometry args={[SCREEN.w, 0.05, 0.04]} />
          <meshStandardMaterial color="#1a0d02" emissive={AMBER} emissiveIntensity={4} />
        </mesh>
      </group>
      <pointLight color={AMBER} intensity={60} distance={18} decay={2} position={[0, -2.6, 2.5]} />
    </group>
  );
}

export function Archive({ onOpen }: { onOpen: (p: Project) => void }) {
  return (
    <>
      {PROJECTS.map((project, i) => {
        const spot = PANEL_SPOTS[i];
        return spot ? (
          <Panel key={project.id} project={project} spot={spot} onOpen={onOpen} />
        ) : null;
      })}
    </>
  );
}
