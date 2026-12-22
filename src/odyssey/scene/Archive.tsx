import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTexture } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import {
  NoColorSpace,
  PlaneGeometry,
  Vector2,
  Vector3,
  type Matrix4,
  type Mesh,
  type PerspectiveCamera,
} from "three";
import { PROJECTS, type Project } from "../content";
import { journey, PANEL_SPOTS } from "../journey";
import { cursor } from "./cursor";
import { set } from "./Eruption";
import { stage } from "./forgeStage";
import { AMBER, stoneBox, useStone, useTick } from "./stone";
import { smooth } from "./track";
import { useClip } from "./useClip";
import { wrapMaterial } from "./wrap";

const SCREEN = { w: 18, h: 10.125 };
const SLAB = { w: 18.8, h: 11.5, d: 0.8 };
/** How far the wall stands from the visitor, and where its edges fall on a level gaze. */
const REACH = 13.5;
const WIDE = { low: -0.155, high: 0.44, arc: 1.62, back: 0 };
/** A tall screen sees less of the curve, so its wall bends tighter and sits higher. */
const TALL = { low: -0.02, high: 0.56, arc: 2.1, back: 0.62 };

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
    image.colorSpace = NoColorSpace;
    image.needsUpdate = true;
  }, [image]);
  const clip = useClip(project.video, (project.range[0] + project.range[1]) / 2);
  const parts = useMemo(
    () => ({
      slab: stoneBox(SLAB.w, SLAB.h, SLAB.d),
      plinth: stoneBox(2.8, spot.position[1] + 4, 2),
      sheet: new PlaneGeometry(SCREEN.w, SCREEN.h, 128, 1),
      wall: wrapMaterial(image),
    }),
    [image, spot],
  );
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  useEffect(() => {
    if (parts.wall.uniforms["uFilm"]) parts.wall.uniforms["uFilm"].value = clip ?? image;
  }, [clip, image, parts]);

  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const [hovered, setHovered] = useState(false);
  const place = useRef<Mesh>(null);
  const open = useRef(0);

  const dx = spot.viewer[0] - spot.position[0];
  const dz = spot.viewer[2] - spot.position[2];
  const yaw = Math.atan2(dx, dz);
  // Shrink the whole panel where the window is too narrow to hold it.
  const fit = useThree((s) => {
    const halfWidth =
      Math.hypot(dx, dz) * Math.tan(((s.size.width < s.size.height ? 72 : 50) * Math.PI) / 360);
    return Math.min(1, (halfWidth * (s.size.width / s.size.height) * 2 * 0.94) / SLAB.w);
  });

  const tick = useCallback(
    (t: number, delta: number) => {
      const p = journey.current;
      // The screen rolls out as the visitor arrives, and back into its frame as they move on.
      const [from, to] = project.range;
      const want = smooth(from - 0.018, from + 0.006, p) * (1 - smooth(to - 0.004, to + 0.016, p));
      open.current += (want - open.current) * (1 - Math.exp(-delta * 4));
      const shape = size.width < size.height ? TALL : WIDE;
      const { uniforms } = parts.wall;
      const flat = place.current;
      if (flat) (uniforms["uPanel"]?.value as Matrix4 | undefined)?.copy(flat.matrixWorld);
      // The wall travels with the visitor, so it surrounds them wherever they drift.
      const back = REACH * shape.back;
      const face = yaw + Math.PI;
      (uniforms["uAxis"]?.value as Vector3 | undefined)?.set(
        camera.position.x + Math.sin(face) * back,
        camera.position.y,
        camera.position.z + Math.cos(face) * back,
      );
      (uniforms["uSpan"]?.value as Vector2 | undefined)?.set(shape.low * REACH, shape.high * REACH);
      set(parts.wall, {
        uFace: face,
        uRadius: REACH - back,
        uArc: shape.arc,
        uOpen: stage.warming ? 0.5 : open.current,
        uTime: t,
        uGlow: (0.25 + 0.75 * stage.sky) * (hovered ? 1.08 : 1),
        uDrift: cursor.value.x * 0.012,
      });
    },
    [camera, hovered, parts, project, size, yaw],
  );
  useTick(tick);

  return (
    <group position={spot.position} rotation-y={yaw}>
      <mesh
        geometry={parts.plinth}
        material={stone}
        position={[0, (-SLAB.h * fit) / 2 - (spot.position[1] + 4) / 2 + 0.2, -0.3]}
        castShadow
        receiveShadow
      />
      <group scale={fit}>
        <mesh geometry={parts.slab} material={stone} castShadow receiveShadow />
        <mesh
          ref={place}
          geometry={parts.sheet}
          material={parts.wall}
          position={[0, 0.3, SLAB.d / 2 + 0.03]}
          frustumCulled={false}
          onPointerOver={(e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            setHovered(true);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setHovered(false);
            document.body.style.cursor = "";
          }}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            onOpen(project);
          }}
        />
        <mesh position={[0, -SLAB.h / 2 + 0.34, SLAB.d / 2 + 0.02]}>
          <boxGeometry args={[SCREEN.w, 0.07, 0.04]} />
          <meshStandardMaterial color="#1a0d02" emissive={AMBER} emissiveIntensity={4} />
        </mesh>
      </group>
      <pointLight
        color={AMBER}
        intensity={90}
        distance={24}
        decay={2}
        position={[0, (-SLAB.h * fit) / 2 + 0.8, 3]}
      />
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
