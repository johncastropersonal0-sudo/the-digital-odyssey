import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTexture } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { SRGBColorSpace, VideoTexture, type Group, type MeshBasicMaterial } from "three";
import { PROJECTS, type Project } from "../content";
import { journey, PANEL_SPOTS } from "../journey";
import { FORGE_SPAN } from "../progress";
import { AMBER, stoneBox, useStone, useTick } from "./stone";

const SCREEN = { w: 18, h: 10.125 };
const SLAB = { w: 18.8, h: 11.5, d: 0.8 };
const REST_GLOW = 0.85;
const HOVER_GLOW = 1.1;
/** How close (in scroll progress) the visitor must be for a clip to play. */
const PLAY_WITHIN = 0.11;

/**
 * The project's clip as a texture. It only downloads and plays while the visitor is close,
 * and is null until there are frames to show.
 */
function useClip(src: string, at: number) {
  const [texture, setTexture] = useState<VideoTexture | null>(null);
  const player = useRef<{ video: HTMLVideoElement; wanted: boolean } | null>(null);

  // Made and torn down in one effect: React re-runs effects in development, and a disposed
  // video texture stops receiving frames, so it must never be reused.
  useEffect(() => {
    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "none";
    video.src = src;
    const clip = new VideoTexture(video);
    clip.colorSpace = SRGBColorSpace;
    const show = () => setTexture(clip);
    video.addEventListener("playing", show);
    player.current = { video, wanted: false };
    return () => {
      video.removeEventListener("playing", show);
      video.pause();
      clip.dispose();
      player.current = null;
      setTexture(null);
    };
  }, [src]);

  const tick = useCallback(() => {
    const clip = player.current;
    if (!clip) return;
    const near = Math.abs(journey.current - at) < PLAY_WITHIN && journey.current < FORGE_SPAN.from;
    if (near === clip.wanted) return;
    clip.wanted = near;
    // Some phones refuse to autoplay (low power mode); the still picture stays up then.
    if (near) clip.video.play().catch(() => {});
    else clip.video.pause();
  }, [at]);
  useTick(tick);

  return texture;
}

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
  const clip = useClip(project.video, (project.range[0] + project.range[1]) / 2);
  const slab = useMemo(() => stoneBox(SLAB.w, SLAB.h, SLAB.d), []);
  const plinth = useMemo(() => stoneBox(2.8, spot.position[1] + 4, 2), [spot]);
  const [hovered, setHovered] = useState(false);
  const screen = useRef<MeshBasicMaterial>(null);
  const body = useRef<Group>(null);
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
    (_t: number, delta: number) => {
      const k = 1 - Math.exp(-delta * 6);
      const mat = screen.current;
      if (mat) mat.color.setScalar(mat.color.r + ((hovered ? HOVER_GLOW : REST_GLOW) - mat.color.r) * k);
      const g = body.current;
      if (g) {
        const s = g.scale.x + ((hovered ? 1.03 : 1) * fit - g.scale.x) * k;
        g.scale.setScalar(s);
      }
    },
    [fit, hovered],
  );
  useTick(tick);

  return (
    <group position={spot.position} rotation-y={yaw}>
      <mesh
        geometry={plinth}
        material={stone}
        position={[0, (-SLAB.h * fit) / 2 - (spot.position[1] + 4) / 2 + 0.2, -0.3]}
        castShadow
        receiveShadow
      />
      <group ref={body} scale={fit}>
        <mesh geometry={slab} material={stone} castShadow receiveShadow />
        <mesh
          position={[0, 0.3, SLAB.d / 2 + 0.02]}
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
          {/* Unlit, so the clip keeps its own colours. A new material when the source changes. */}
          <meshBasicMaterial
            key={clip ? "clip" : "still"}
            ref={screen}
            map={clip ?? image}
            color={[REST_GLOW, REST_GLOW, REST_GLOW]}
          />
        </mesh>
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
