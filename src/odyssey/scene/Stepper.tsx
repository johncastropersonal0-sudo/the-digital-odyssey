import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3, type DirectionalLight, type PerspectiveCamera } from "three";
import { FORGE_SPAN, JOURNEY_SCREENS, forgeAt, screensAt, storyAt } from "../progress";
import { textColumn } from "../layout";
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
import { moveCursor } from "./cursor";
import { door, doorCamera } from "./doorStage";
import { forgeCamera, setStage, stage } from "./forgeStage";
import { CALM } from "./quality";
import { signal, signalCamera, spark } from "./signalStage";
import { smooth } from "./track";

const UP = new Vector3(0, 1, 0);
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

  // Mist and glare are on a layer of their own, which the water's mirror image leaves out.
  useEffect(() => camera.layers.enable(1), [camera]);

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
    setStage(p, frames.current <= WARM_UP, delta);

    if (door.t > 0 && door.t < 1) {
      doorCamera(door.t, pos, look);
    } else if (stage.f > 0 && stage.f < 1) {
      forgeCamera(stage.f, pos, look);
    } else if (signal.g > 0) {
      signalCamera(signal.g, pos, look);
      // Through the silence the gaze never leaves the one point of light.
      const fixed = smooth(0.03, 0.085, signal.g) * (1 - smooth(0.225, 0.3, signal.g));
      if (!CALM) look.lerp(spark, fixed);
    } else {
      posCurve.getPoint(p, pos);
      lookCurve.getPoint(p, look);
      // Inside a curved screen the pointer turns the visitor's head a little, to look round it.
      const inside = visibility(p, 0.3, 0.55, 0.02) * (CALM ? 0 : 1);
      look.sub(pos).applyAxisAngle(UP, -sway.current.x * 0.13 * inside).add(pos);
    }

    const k = 1 - Math.exp(-delta * 2);
    sway.current.x += (state.pointer.x - sway.current.x) * k;
    sway.current.y += (state.pointer.y - sway.current.y) * k;
    moveCursor(
      state.pointer.x,
      state.pointer.y,
      state.size.width / state.size.height,
      journey.velocity,
      delta,
    );
    const t = state.clock.elapsedTime;
    // High over the sea the same small sway would not be seen, so it grows with the view.
    const far = 1 + 14 * smooth(0.5, 0.66, signal.g) * (1 - smooth(0.74, 0.87, signal.g));
    camera.position.set(
      pos.x + (sway.current.x * PARALLAX_X + Math.sin(t * 0.35) * 0.08) * far,
      pos.y + (sway.current.y * PARALLAX_Y + Math.sin(t * 0.5) * 0.06) * far,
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
    // the caption does not sit over the Forge's names.
    const forgeRoom = visibility(p, forgeAt(0.72), FORGE_SPAN.to + 0.006, 0.022);
    const { width, height } = state.size;
    // On a tall screen the ending's text needs more height, so the beacon moves up to clear it.
    const ending = width < height ? smooth(0.78, 0.88, signal.g) : 0;
    if (forgeRoom > 0 || ending > 0) {
      const right = (textColumn(width, height) / 2) * forgeRoom;
      const up = height * ((width > height ? 0 : 0.12) * forgeRoom + 0.11 * ending);
      camera.setViewOffset(width, height, width > height ? -right : 0, up, width, height);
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
