import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Matrix4, Vector3, type DirectionalLight, type PerspectiveCamera } from "three";
import { FORGE_SPAN, JOURNEY_SCREENS, forgeAt, screensAt, storyAt } from "../progress";
import { textColumn } from "../layout";
import { FORGE, SMOOTHING, emitProgress, journey, lookCurve, posCurve, runTicks, visibility } from "../journey";
import { cross, crossCamera } from "./crossStage";
import { moveCursor } from "./cursor";
import { door, doorCamera } from "./doorStage";
import { forgeCamera, setStage, stage } from "./forgeStage";
import { gemCamera } from "./diamond";
import { palette } from "./palette";
import { beat, CALM, LITE } from "./quality";
import { signal, signalCamera, spark } from "./signalStage";
import { smooth } from "./track";

const PARALLAX_X = 0.9;
const PARALLAX_Y = 0.45;
const UP = new Vector3(0, 1, 0);
const RIGHT = new Vector3(1, 0, 0);

/** 1 while the visitor is not scrolling. Sparks stop in the air then, and the camera drifts. */
export const rest = { value: 0, clock: 0 };

/** Places the camera for any moment of the story, before the pointer's small sway. */
export function direct(story: number, pos: Vector3, look: Vector3) {
  if (door.t > 0 && door.t < 1) doorCamera(door.t, pos, look);
  else if (stage.f > 0 && stage.f < 1) forgeCamera(stage.f, pos, look);
  else if (cross.live) crossCamera(cross.c, pos, look);
  else if (signal.g > 0) {
    signalCamera(signal.s, pos, look);
    // Through the silence the gaze never leaves the one point of light.
    if (!CALM) look.lerp(spark, 1 - smooth(0.225, 0.3, signal.s));
  } else {
    posCurve.getPoint(story, pos);
    lookCurve.getPoint(story, look);
  }
}

/** The one frame loop: scroll, camera, sun, then every registered tick. */
export function Stepper() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const sun = useRef<DirectionalLight>(null);
  const work = useMemo(
    () => ({ pos: new Vector3(), look: new Vector3(), up: new Vector3(), turn: new Matrix4() }),
    [],
  );
  const sway = useRef({ x: 0, y: 0, quiet: 0 });

  // Mist is on a layer of its own, which the water's mirror image leaves out.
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
    beat.frame += 1;
    const prev = journey.current;
    journey.current += (journey.target - journey.current) * (1 - Math.exp(-delta * SMOOTHING));
    if (Math.abs(journey.target - journey.current) < 0.0000002) journey.current = journey.target;
    // Measured in scrolling, so the slow chapters react as briskly as the quick ones.
    journey.velocity =
      (screensAt(journey.current) - screensAt(prev)) / JOURNEY_SCREENS / Math.max(delta, 0.001);
    const p = journey.current;
    setStage(p);

    const { pos, look, up, turn } = work;
    direct(p, pos, look);

    const s = sway.current;
    const moving = Math.abs(journey.velocity) > 0.0016;
    s.quiet = moving ? 0 : s.quiet + delta;
    rest.value += ((s.quiet > 0.35 ? 1 : 0) - rest.value) * (1 - Math.exp(-delta * 2.6));
    const inForge = stage.f > 0.3 && stage.f < 0.76 && !CALM ? 1 : 0;
    const frozen = rest.value * inForge;
    rest.clock += delta * (1 - 0.97 * frozen);
    const t = state.clock.elapsedTime;
    if (frozen > 0.001) {
      // Time stands still, and the visitor drifts round the hanging sparks.
      const [x, y, z] = FORGE;
      const angle = Math.sin(t * 0.21) * 0.16 * frozen;
      pos.sub(look.set(x, y, z)).applyAxisAngle(UP, angle).add(look);
      pos.y += Math.sin(t * 0.33) * 0.9 * frozen;
      const from = pos.clone();
      forgeCamera(stage.f, pos, look);
      pos.copy(from);
    }

    const k = 1 - Math.exp(-delta * 2);
    s.x += (state.pointer.x - s.x) * k;
    s.y += (state.pointer.y - s.y) * k;
    moveCursor(state.pointer.x, state.pointer.y, state.size.width / state.size.height, journey.velocity, delta);

    if (signal.out > 0) gemCamera(signal.out, pos, look, state.size.width / state.size.height);
    // High over the sea the same small sway would not be seen, so it grows with the view.
    const high = 1 + 14 * smooth(0.5, 0.66, signal.s) * (1 - smooth(0.74, 0.87, signal.s));
    const loose = signal.out > 0 ? smooth(0.5, 1, signal.out) : high;
    const calm = CALM ? 0.3 : 1;
    camera.position.set(
      pos.x + (s.x * PARALLAX_X + Math.sin(t * 0.35) * 0.08) * loose * calm,
      pos.y + (s.y * PARALLAX_Y + Math.sin(t * 0.5) * 0.06) * loose * calm,
      pos.z,
    );
    if (stage.haze > 0.3 && !CALM) {
      // The ground shudders under the eruption: slow and heavy, never a rattle.
      const weight = (stage.haze - 0.3) * 0.2 * (1 - frozen);
      camera.position.x += Math.sin(t * 7.3) * Math.sin(t * 2.1) * weight;
      camera.position.y += Math.sin(t * 8.9 + 1) * Math.sin(t * 2.7) * weight;
    }

    const flipping = door.t > 0 && door.t < 1 && door.turn > 0 && door.turn < 2;
    if (flipping) {
      // Gravity turns over: the visitor tips back in one slow circle, without ever rolling
      // sideways, until the sea hangs overhead and the temple stands on its head behind them.
      look.sub(camera.position).normalize();
      const angle = door.turn * Math.PI;
      look.applyAxisAngle(RIGHT, angle);
      up.set(0, 1, 0).applyAxisAngle(RIGHT, angle);
      turn.lookAt(work.pos.set(0, 0, 0), look, up);
      camera.quaternion.setFromRotationMatrix(turn);
    } else camera.lookAt(look);

    const fov = state.size.width < state.size.height ? 72 : 50;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    const light = sun.current;
    if (light) {
      light.color.copy(palette.sun);
      light.intensity = 4.2 * palette.shine * stage.sky;
      // Its shadows cannot be seen in the dark, so they are not redrawn there.
      light.shadow.autoUpdate = light.intensity > 0.5 && camera.position.y < 200 && (p !== prev || beat.frame % 2 === 1);
      direct(p, work.pos, look);
      const reach = up.copy(palette.way);
      reach.y = Math.max(0.16, reach.y);
      reach.normalize();
      light.position.copy(work.pos).addScaledVector(reach, 140);
      light.target.position.copy(work.pos).addScaledVector(reach, -10);
      light.target.updateMatrixWorld();
    }

    // Make room for the text: slide the picture right on wide screens, and up a little on tall
    // ones, so the caption does not sit over the skills in the Forge.
    const forgeRoom = visibility(p, forgeAt(0.72), FORGE_SPAN.to + 0.006, 0.022);
    const { width, height } = state.size;
    const tall = width < height;
    // On a tall screen the ending's text needs more height, so the beacon moves up to clear it.
    const ending = tall && signal.out <= 0 ? smooth(0.78, 0.88, signal.s) : 0;
    // The worlds of the Crossing stand a little above their words.
    const worlds = visibility(p, FORGE_SPAN.to + 0.03, 0.968, 0.01) * (cross.c < 0.78 ? 1 : 0);
    if (forgeRoom > 0 || ending > 0 || worlds > 0) {
      const right = (textColumn(width, height) / 2) * forgeRoom;
      const lift = height * ((tall ? 0.12 : 0) * forgeRoom + 0.11 * ending + (tall ? 0.13 : 0.09) * worlds);
      camera.setViewOffset(width, height, tall ? 0 : -right, lift, width, height);
    } else if (camera.view?.enabled) {
      camera.clearViewOffset();
    }

    runTicks(t, delta);
    emitProgress(p);
  });

  return (
    <directionalLight
      ref={sun}
      intensity={0}
      castShadow
      shadow-mapSize={LITE ? [1024, 1024] : [1536, 1536]}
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
