import { Suspense, useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Sparkles } from "@react-three/drei";
import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { DefaultLoadingManager } from "three";
import type { Project } from "../content";
import { SKY_ROTATION } from "../journey";
import { Archive } from "./Archive";
import { Beacon } from "./Beacon";
import { Forge } from "./Forge";
import { Gate } from "./Gate";
import { Rocks } from "./Rocks";
import { Stepper } from "./Stepper";
import { Water } from "./Water";

const HAZE = "#8f6a68";
const HAZE_DENSITY = 0.0021;

/** Fires once the sky is in and frames have drawn with it. */
function Ready({ onReady }: { onReady: () => void }) {
  const scene = useThree((s) => s.scene);
  const frames = useRef(0);
  const done = useRef(false);
  useFrame(() => {
    if (done.current || !scene.environment) return;
    frames.current += 1;
    if (frames.current > 3) {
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
  useEffect(() => {
    DefaultLoadingManager.onProgress = (_url, loaded, total) => onLoad(loaded / total);
    return () => {
      DefaultLoadingManager.onProgress = () => {};
    };
  }, [onLoad]);
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      camera={{ fov: 50, near: 0.4, far: 1400, position: [0, 2.2, 44] }}
    >
      <fogExp2 attach="fog" args={[HAZE, HAZE_DENSITY]} />
      <Stepper />
      <Suspense fallback={null}>
        <Environment
          files="/hdri/dusk.hdr"
          background
          backgroundRotation={[0, SKY_ROTATION, 0]}
          environmentRotation={[0, SKY_ROTATION, 0]}
          backgroundIntensity={0.12}
          environmentIntensity={0.85}
        />
        <Water />
        <Rocks />
        <Gate />
        <Archive onOpen={onOpen} />
        <Forge />
        <Beacon />
        <Ready onReady={onReady} />
      </Suspense>
      <Sparkles
        count={500}
        scale={[70, 22, 460]}
        position={[0, 11, -160]}
        size={5}
        speed={0.25}
        opacity={0.7}
        color="#ffd9a0"
      />
      <EffectComposer multisampling={0}>
        <Bloom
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
