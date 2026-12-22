import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3, type DirectionalLight, type PerspectiveCamera } from "three";
import {
  FORGE,
  SMOOTHING,
  SUN_DIR,
  emitProgress,
  journey,
  lookCurve,
  posCurve,
  runTicks,
  visibility,
} from "../journey";

const SUN_COLOR = "#ffb27a";
const SUN_INTENSITY = 2.4;
const PARALLAX_X = 0.9;
const PARALLAX_Y = 0.45;

/** The one frame loop: scroll, camera, sun, then every registered tick. */
export function Stepper() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const sun = useRef<DirectionalLight>(null);
  const pos = useMemo(() => new Vector3(), []);
  const look = useMemo(() => new Vector3(), []);
  const forge = useMemo(() => new Vector3(...FORGE), []);
  const sway = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const read = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      journey.target = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, []);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const prev = journey.current;
    journey.current += (journey.target - journey.current) * (1 - Math.exp(-delta * SMOOTHING));
    if (Math.abs(journey.target - journey.current) < 0.00002) journey.current = journey.target;
    journey.velocity = (journey.current - prev) / Math.max(delta, 0.001);
    const p = journey.current;

    posCurve.getPoint(p, pos);
    lookCurve.getPoint(p, look);
    // Hold the gaze on the Forge while its names are whirling, so none slide off screen.
    look.lerp(forge, visibility(p, 0.64, 0.86, 0.06));

    const k = 1 - Math.exp(-delta * 2);
    sway.current.x += (state.pointer.x - sway.current.x) * k;
    sway.current.y += (state.pointer.y - sway.current.y) * k;
    const t = state.clock.elapsedTime;
    camera.position.set(
      pos.x + sway.current.x * PARALLAX_X + Math.sin(t * 0.35) * 0.08,
      pos.y + sway.current.y * PARALLAX_Y + Math.sin(t * 0.5) * 0.06,
      pos.z,
    );
    camera.lookAt(look);

    const fov = state.size.width < state.size.height ? 72 : 50;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    const light = sun.current;
    if (light) {
      light.position.copy(pos).addScaledVector(SUN_DIR, 140);
      light.target.position.copy(pos).addScaledVector(SUN_DIR, -10);
      light.target.updateMatrixWorld();
    }

    // Make room for the text: slide the picture right on wide screens, and up a little, so
    // captions do not sit over the project screens or the Forge's names.
    const archive = visibility(p, 0.29, 0.545, 0.05);
    const forgeRoom = visibility(p, 0.62, 0.86, 0.06);
    const { width, height } = state.size;
    if (archive > 0 || forgeRoom > 0) {
      const right = width > height ? width * (0.05 * archive + 0.08 * forgeRoom) : 0;
      const up = height * (0.07 * archive + 0.03 * forgeRoom);
      camera.setViewOffset(width, height, -right, up, width, height);
    } else if (camera.view?.enabled) {
      camera.clearViewOffset();
    }

    runTicks(t, delta);
    emitProgress(p);
  });

  return (
    <directionalLight
      ref={sun}
      color={SUN_COLOR}
      intensity={SUN_INTENSITY}
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-normalBias={0.08}
      shadow-camera-left={-70}
      shadow-camera-right={70}
      shadow-camera-top={70}
      shadow-camera-bottom={-70}
      shadow-camera-near={1}
      shadow-camera-far={320}
    />
  );
}
