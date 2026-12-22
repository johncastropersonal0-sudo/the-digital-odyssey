import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode, type BloomEffect } from "postprocessing";
import { Color, DefaultLoadingManager, type FogExp2 } from "three";
import { asset } from "../asset";
import type { Project } from "../content";
import { SKY_ROTATION } from "../journey";
import { Archive } from "./Archive";
import { Beacon } from "./Beacon";
import { Crucible } from "./Crucible";
import { Doorway } from "./Doorway";
import { Eruption } from "./Eruption";
import { Floor } from "./Floor";
import { Forge } from "./Forge";
import { stage } from "./forgeStage";
import { Gate } from "./Gate";
import { Genesis } from "./Genesis";
import { Haze } from "./Haze";
import { Motes } from "./Motes";
import { CALM, LITE } from "./quality";
import { Ripples } from "./Ripples";
import { Rocks } from "./Rocks";
import { signal } from "./signalStage";
import { Stepper } from "./Stepper";
import { useTick } from "./stone";
import { Transmission } from "./Transmission";
import { Water } from "./Water";

const HAZE = "#8f6a68";
const HAZE_DENSITY = 0.0021;
/** Smoke in the Forge: thicker air in the dark, tinted by the fire once it burns. */
const SMOKE = "#070406";
const FIRELIT = "#451405";
const SMOKE_DENSITY = 0.0088;
const SKY_GLOW = 0.12;
const AMBIENT = 0.85;

/** Dims the whole world into the Forge's darkness and back, following the stage. */
function Mood() {
  const scene = useThree((s) => s.scene);
  const tones = useMemo(
    () => ({ dusk: new Color(HAZE), smoke: new Color(SMOKE), fire: new Color(FIRELIT) }),
    [],
  );
  useTick(
    useCallback(() => {
      scene.backgroundIntensity = SKY_GLOW * stage.sky;
      scene.environmentIntensity = AMBIENT * (0.04 + 0.96 * stage.sky);
      const fog = scene.fog as FogExp2 | null;
      if (!fog) return;
      const dark = 1 - stage.sky;
      fog.density =
        signal.g > 0 ? signal.air : HAZE_DENSITY + (SMOKE_DENSITY - HAZE_DENSITY) * dark * dark;
      fog.color
        .copy(tones.smoke)
        .lerp(tones.fire, Math.min(1, stage.flood / 560))
        .lerp(tones.dusk, stage.sky);
    }, [scene, tones]),
  );
  return null;
}

/** Lets the light bleed further while the Forge burns. */
function Pulse({ bloom }: { bloom: RefObject<BloomEffect | null> }) {
  useTick(
    useCallback(() => {
      if (bloom.current) bloom.current.intensity = stage.bloom;
    }, [bloom]),
  );
  return null;
}

/** Drawing sizes to fall back to, one after another, when the device cannot keep up. */
const FALLBACKS = [1.25, 1, 0.8];
const SLOW_FRAME = 1 / 34;

function Governor({ onStrain }: { onStrain: () => void }) {
  const tally = useRef({ time: 0, frames: 0 });
  useFrame((_, delta) => {
    const seen = tally.current;
    // A single long gap is a hidden tab or a loading hiccup, not a slow device.
    if (delta > 0.2) {
      seen.time = seen.frames = 0;
      return;
    }
    seen.time += delta;
    seen.frames += 1;
    if (seen.frames < 50) return;
    if (seen.time / seen.frames > SLOW_FRAME) onStrain();
    seen.time = seen.frames = 0;
  });
  return null;
}

/** Fires once the sky is in and frames have drawn with it. */
function Ready({ onReady }: { onReady: () => void }) {
  const scene = useThree((s) => s.scene);
  const frames = useRef(0);
  const done = useRef(false);
  useFrame(() => {
    if (done.current || !scene.environment) return;
    frames.current += 1;
    if (frames.current > 6) {
      done.current = true;
      onReady();
    }
  });
  return null;
}

export default function World({
  onReady,
  onLoad,
  onOpen,
}: {
  onReady: () => void;
  /** Share of the world's files that have arrived, 0..1. */
  onLoad: (share: number) => void;
  onOpen: (p: Project) => void;
}) {
  useEffect(() => () => void (document.body.style.cursor = ""), []);
  const [strain, setStrain] = useState(0);
  const strained = useCallback(() => setStrain((n) => Math.min(FALLBACKS.length, n + 1)), []);
  const sharpness = FALLBACKS[strain - 1];
  const bloom = useRef<BloomEffect>(null);
  useEffect(() => {
    DefaultLoadingManager.onProgress = (_url, loaded, total) => onLoad(loaded / total);
    return () => {
      DefaultLoadingManager.onProgress = () => {};
    };
  }, [onLoad]);
  return (
    <Canvas
      shadows
      dpr={sharpness ? Math.min(sharpness, window.devicePixelRatio) : [1, LITE ? 1.5 : 1.75]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      camera={{ fov: 50, near: 0.4, far: 1400, position: [0, 2.2, 44] }}
    >
      <fogExp2 attach="fog" args={[HAZE, HAZE_DENSITY]} />
      <Stepper />
      <Mood />
      <Pulse bloom={bloom} />
      {strain < FALLBACKS.length && <Governor onStrain={strained} />}
      <Suspense fallback={null}>
        <Environment
          files={asset("/hdri/dusk.hdr")}
          background
          backgroundRotation={[0, SKY_ROTATION, 0]}
          environmentRotation={[0, SKY_ROTATION, 0]}
          backgroundIntensity={SKY_GLOW}
          environmentIntensity={AMBIENT}
        />
        <Water />
        <Rocks />
        <Gate />
        <Doorway />
        <Archive onOpen={onOpen} />
        <Forge />
        <Crucible />
        <Floor />
        <Eruption />
        <Genesis />
        <Beacon />
        <Transmission />
        <Motes />
        <Ripples />
        <Ready onReady={onReady} />
      </Suspense>
      <EffectComposer multisampling={0}>
        {LITE || CALM || strain > 1 ? <></> : <Haze />}
        <Bloom
          ref={bloom}
          mipmapBlur
          luminanceThreshold={0.9}
          luminanceSmoothing={0.4}
          intensity={0.5}
          radius={0.7}
        />
        <Noise opacity={0.035} />
        <Vignette offset={0.25} darkness={0.62} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </Canvas>
  );
}
