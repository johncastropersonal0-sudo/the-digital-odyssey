import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3, type DirectionalLight, type PerspectiveCamera } from "three";
import { JOURNEY_SCREENS, forgeAt, screensAt, storyAt } from "../progress";
import {
  SMOOTHING,
  SUN_DIR,
  emitProgress,
  journey,
  lookCurve,
  posCurve,
  runTicks,
  visibility,
} from "../journey";
import { forgeCamera, setStage, stage } from "./forgeStage";
import { CALM } from "./quality";

const SUN_COLOR = "#ffb27a";
const SUN_INTENSITY = 2.4;
const PARALLAX_X = 0.9;
const PARALLAX_Y = 0.45;

/** Frames drawn with every set piece switched on, while the loader still covers the screen. */
const WARM_UP = 5;

/** The one frame loop: scroll, camera, sun, then every registered tick. */
export function Stepper() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const sun = useRef<DirectionalLight>(null);
  const pos = useMemo(() => new Vector3(), []);
  const look = useMemo(() => new Vector3(), []);
  const frames = useRef(0);
  const sway = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const read = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      journey.target = max > 0 ? storyAt((window.scrollY / max) * JOURNEY_SCREENS) : 0;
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
    if (Math.abs(journey.target - journey.current) < 0.000005) journey.current = journey.target;
    // Measured in scrolling, so the Forge reacts as briskly as the quicker chapters.
    journey.velocity =
      (screensAt(journey.current) - screensAt(prev)) / JOURNEY_SCREENS / Math.max(delta, 0.001);
    const p = journey.current;
    if (state.scene.environment && frames.current <= WARM_UP) frames.current += 1;
    setStage(p, frames.current <= WARM_UP);

    if (stage.f > 0 && stage.f < 1) {
      forgeCamera(stage.f, pos, look);
    } else {
      posCurve.getPoint(p, pos);
      lookCurve.getPoint(p, look);
    }

    const k = 1 - Math.exp(-delta * 2);
    sway.current.x += (state.pointer.x - sway.current.x) * k;
    sway.current.y += (state.pointer.y - sway.current.y) * k;
    const t = state.clock.elapsedTime;
    camera.position.set(
      pos.x + sway.current.x * PARALLAX_X + Math.sin(t * 0.35) * 0.08,
      pos.y + sway.current.y * PARALLAX_Y + Math.sin(t * 0.5) * 0.06,
      pos.z,
    );
    if (stage.haze > 0.3 && !CALM) {
      // The ground shudders under the eruption: slow and heavy, never a rattle.
      const weight = (stage.haze - 0.3) * 0.2;
      camera.position.x += Math.sin(t * 7.3) * Math.sin(t * 2.1) * weight;
      camera.position.y += Math.sin(t * 8.9 + 1) * Math.sin(t * 2.7) * weight;
    }
    camera.lookAt(look);

    const fov = state.size.width < state.size.height ? 72 : 50;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    const light = sun.current;
    if (light) {
      light.intensity = SUN_INTENSITY * stage.sky;
      // Its shadows cannot be seen in the dark, so they are not redrawn there.
      light.shadow.autoUpdate = stage.sky > 0.2;
      light.position.copy(pos).addScaledVector(SUN_DIR, 140);
      light.target.position.copy(pos).addScaledVector(SUN_DIR, -10);
      light.target.updateMatrixWorld();
    }

    // Make room for the text: slide the picture right on wide screens, and up a little, so
    // captions do not sit over the project screens or the Forge's names.
    const archive = visibility(p, 0.29, 0.545, 0.05);
    const forgeRoom = visibility(p, forgeAt(0.69), 0.875, 0.025);
    const { width, height } = state.size;
    if (archive > 0 || forgeRoom > 0) {
      // A phone on its side has little height, so the names need to stand further from the text.
      const aside = height < 480 ? 0.2 : 0.08;
      const right = width > height ? width * (0.05 * archive + aside * forgeRoom) : 0;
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
