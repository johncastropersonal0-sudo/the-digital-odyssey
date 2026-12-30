import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { Bloom, ChromaticAberration, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode, type BloomEffect, type ChromaticAberrationEffect } from "postprocessing";
import { Color, DefaultLoadingManager, Vector2, type FogExp2 } from "three";
import { asset } from "../asset";
import type { Project } from "../content";
import { journey } from "../journey";
import { archiveAt, crossingAt, END, forgeAt, loading, signalAt, thresholdAt } from "../progress";
import "./lean";
import { Archive } from "./Archive";
import { Aurora } from "./Aurora";
import { Beacon } from "./Beacon";
import { Chapter } from "./Chapter";
import { cross } from "./crossStage";
import { Crossing } from "./Crossing";
import { Crucible } from "./Crucible";
import { Doorway } from "./Doorway";
import { Eruption } from "./Eruption";
import { Finish } from "./Finish";
import { Fireworks } from "./Fireworks";
import { Floor } from "./Floor";
import { Forge } from "./Forge";
import { stage } from "./forgeStage";
import { Gate } from "./Gate";
import { Gem } from "./Gem";
import { Genesis } from "./Genesis";
import { glow } from "./glow";
import { Haze } from "./Haze";
import { Lanterns } from "./Lanterns";
import { OwnStar } from "./OwnStar";
import { Lights } from "./Lights";
import { Motes } from "./Motes";
import { CHRISTMAS, NEW_YEAR } from "../season";
import { Snow } from "./Snow";
import { Doubts } from "./page/Doubts";
import { palette } from "./palette";
import { CALM, FIRST_STEP, LITE, quality, SAMPLES, STEPS } from "./quality";
import { Ripples } from "./Ripples";
import { Rocks } from "./Rocks";
import { signal } from "./signalStage";
import { Sky } from "./Sky";
import { Stepper } from "./Stepper";
import { useTick } from "./stone";
import { Title } from "./Title";
import { smooth } from "./track";
import { Transmission } from "./Transmission";
import { Water } from "./Water";
import { Weightless } from "./Weightless";
import { Whirl } from "./Whirl";

const HAZE_DENSITY = 0.0023;
/** Smoke in the Forge: thicker air in the dark, tinted by the fire once it burns. */
const FIRELIT = "#451405";
const SMOKE_DENSITY = 0.0088;
/** Turns the sunset in the light map towards the way ahead. */
const LIGHT_TURN = 2.25;

/** Air and overall light for the whole world, following the story. */
function Mood() {
  const scene = useThree((s) => s.scene);
  const fire = useMemo(() => new Color(FIRELIT), []);
  const tone = useMemo(() => new Color(), []);
  useTick(
    useCallback(() => {
      const day = (palette.low.r + palette.low.g + palette.low.b) / 0.86;
      scene.environmentIntensity = 0.85 * (0.03 + 0.97 * stage.sky) * Math.min(1, Math.max(0.05, day));
      // A jump out of the Archive leaves no light of an open screen behind.
      if (WORK.every(([from, to]) => journey.current < from || journey.current > to)) glow.power = 0;
      const fog = scene.fog as FogExp2 | null;
      if (!fog) return;
      const dark = 1 - stage.sky;
      const descent = signal.g > 0 && signal.g < 0.32 ? 0.5 + 0.5 * smooth(0, 0.05, signal.g) - smooth(0.2, 0.3, signal.g) : 0;
      fog.density =
        signal.g > 0
          ? signal.out > 0
            ? HAZE_DENSITY
            : signal.air
          : cross.c > 0
            ? HAZE_DENSITY * (1 - 0.88 * cross.worlds)
            : HAZE_DENSITY * palette.thick + (SMOKE_DENSITY - HAZE_DENSITY) * dark * dark;
      fog.color
        .copy(palette.haze)
        // On the way down from the stars the air keeps its blue, so the sea is never a black hole.
        .multiplyScalar(Math.max(stage.sky, cross.live ? 0.5 : 0.015, descent))
        .lerp(fire, Math.min(1, stage.flood / 560))
        // An open screen colours the air around it.
        .lerp(tone.copy(glow.color).multiplyScalar(0.42), 0.45 * glow.power);
    }, [fire, scene, tone]),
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

/** Whispers a radial chromatic split when scrolling fast, returning to razor sharpness at rest. */
function VelocityShift({ lens }: { lens: RefObject<ChromaticAberrationEffect | null> }) {
  const smoothed = useRef(0);
  useTick(
    useCallback(() => {
      if (!lens.current) return;
      const target = Math.min(0.0022, Math.abs(journey.velocity) * 0.42);
      smoothed.current += (target - smoothed.current) * 0.14;
      const amount = smoothed.current < 0.00004 ? 0 : smoothed.current;
      lens.current.offset.set(amount, amount * 0.45);
    }, [lens]),
  );
  return null;
}

const SHARPEST = STEPS[0].sharp;
/** Longer than this and the movement no longer looks smooth. */
const SLOW_FRAME = 1 / 52;

/** Takes the quality down when the device falls behind, and up again when that was only a busy moment. */
function Governor({ level, onLevel }: { level: number; onLevel: (level: number) => void }) {
  const tally = useRef({ all: [] as number[], rest: 3, time: 0, slow: 0, good: 0, best: FIRST_STEP, tried: new Set<number>() });
  // On a battery that is nearly empty, browser and device slow down on purpose. The light world starts at once
  // then, instead of stuttering first.
  useEffect(() => {
    const ask = (navigator as Navigator & { getBattery?: () => Promise<EventTarget & { charging: boolean; level: number }> }).getBattery;
    if (!ask) return;
    let live = true;
    let off = () => {};
    void ask
      .call(navigator)
      .then((battery) => {
        if (!live) return;
        const look = () => {
          const low = !battery.charging && battery.level <= 0.2;
          tally.current.best = low ? STEPS.length - 1 : FIRST_STEP;
          if (low) onLevel(STEPS.length - 1);
        };
        look();
        battery.addEventListener("levelchange", look);
        battery.addEventListener("chargingchange", look);
        off = () => {
          battery.removeEventListener("levelchange", look);
          battery.removeEventListener("chargingchange", look);
        };
      })
      .catch(() => {});
    return () => {
      live = false;
      off();
    };
  }, [onLevel]);
  useFrame((_, delta) => {
    const seen = tally.current;
    // A long gap is a hidden tab or a hiccup, and a chapter being built is no sign of a slow device.
    if (delta > 0.2 || loading.count > 0 || quality.resting || quality.hidden) {
      seen.time = seen.all.length = 0;
      seen.rest = Math.max(seen.rest, 0.5);
      return;
    }
    // A moment to settle after the start and after each new chapter.
    seen.rest -= delta;
    if (seen.rest > 0) return;
    seen.time += delta;
    seen.all.push(delta);
    if (seen.time < 0.7 || seen.all.length < 12) return;
    // The usual frame counts. A few long ones among them say nothing about the device.
    const each = seen.all.sort((a, b) => a - b)[seen.all.length >> 1] ?? 0;
    const slow = each > SLOW_FRAME;
    if (each > 1 / 78) quality.steady = true;
    seen.time = seen.all.length = 0;
    seen.slow = slow ? seen.slow + 1 : 0;
    seen.good = slow ? 0 : seen.good + 1;
    if (seen.slow >= 2 && level < STEPS.length - 1) {
      // Once a step has proved too much after a second try, it is not tried again.
      if (seen.tried.has(level)) seen.best = level + 1;
      seen.tried.add(level);
      seen.slow = 0;
      onLevel(level + 1);
    } else if (seen.good >= 8 && level > seen.best) {
      seen.good = 0;
      onLevel(level - 1);
    }
  });
  return null;
}
/** Shortest time between two pictures, in milliseconds: at most 100 a second, or an even 60 to 80 if that is too much. */
const QUICK = 9.8;
const STEADY = 11.9;

/**
 * The site is open next to another window. Somebody may well be watching, so it only slows down to an even
 * 30 pictures a second. After some minutes without any sign of life it saves more.
 */
const RESTING = 31;
const RESTS_AFTER = 12000;
const ASLEEP = 66;
const ASLEEP_AFTER = 180000;

/**
 * Draws at one steady pace. Going as fast as a quick screen allows only heats a small computer up,
 * and once it is hot everything stutters.
 */
function Pace() {
  const advance = useThree((s) => s.advance);
  const clock = useThree((s) => s.clock);
  useEffect(() => {
    let next = 0;
    let last = 0;
    let time = clock.elapsedTime;
    let seen = 0;
    let gap = 1000;
    let used = performance.now();
    const use = () => void (used = performance.now());
    const signs = ["pointermove", "pointerdown", "wheel", "scroll", "touchstart", "keydown", "focus"] as const;
    signs.forEach((s) => window.addEventListener(s, use, { passive: true }));
    const draw = (now: number) => {
      next = requestAnimationFrame(draw);
      if (seen && now > seen) gap = Math.min(gap, now - seen);
      seen = now;
      const resting = !document.hasFocus() && now - used > RESTS_AFTER && !loading.count;
      quality.resting = resting;
      if (quality.hidden || resting) {
        const slow = quality.hidden || now - used > ASLEEP_AFTER;
        if (now - last < (slow ? ASLEEP : RESTING)) return;
      }
      if (last && now - last < (quality.steady && gap < 9 ? STEADY : QUICK)) return;
      time += last ? (now - last) / 1000 : 1 / 60;
      last = now;
      advance(time);
    };
    next = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(next);
      signs.forEach((s) => window.removeEventListener(s, use));
    };
  }, [advance, clock]);
  return null;
}

/** Fires once the first scene can be seen and a few frames have drawn. */
function Ready({ onReady }: { onReady: () => void }) {
  const frames = useRef(0);
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    frames.current += 1;
    if (frames.current > 4) {
      done.current = true;
      onReady();
    }
  });
  return null;
}

type Windows = [number, number][];
/** When each part of the world exists. Every chapter is built during the one before it. */
const SHORE: Windows = [
  [0, archiveAt(0.09)],
  [signalAt(0.45), END],
];
const TITLE: Windows = [[0, thresholdAt(0.4)]];
const FLIP: Windows = [[0.03, archiveAt(0.03)]];
const WORK: Windows = [[thresholdAt(0.3), forgeAt(0.04)]];
const FORGING: Windows = [[archiveAt(0.62), crossingAt(0.3)]];
const PILLARS: Windows = [
  [archiveAt(0.62), crossingAt(0.3)],
  [signalAt(0.2), signalAt(0.86)],
];
const MAKING: Windows = [[archiveAt(0.62), signalAt(0.02)]];
const SPACE: Windows = [[forgeAt(0.62), signalAt(0.06)]];
const FINALE: Windows = [[crossingAt(0.6), END]];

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
  const [level, setLevel] = useState(FIRST_STEP);
  const step = STEPS[level] ?? STEPS[0];
  quality.step = step;
  const bloom = useRef<BloomEffect>(null);
  const lens = useRef<ChromaticAberrationEffect>(null);
  const zeroOffset = useMemo(() => new Vector2(0, 0), []);
  // While the page of doubts fills the screen, nothing behind it is drawn.
  const [covered, setCovered] = useState(false);
  quality.covered = covered;
  useEffect(() => {
    DefaultLoadingManager.onProgress = (_url, loaded, total) => onLoad(loaded / total);
    return () => {
      DefaultLoadingManager.onProgress = () => {};
    };
  }, [onLoad]);
  // Nothing is drawn while the tab is out of sight.
  const [hidden, setHidden] = useState(() => (typeof document !== "undefined" ? document.hidden : false));
  useEffect(() => {
    const look = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  return (
    <Canvas
      shadows="percentage"
      frameloop="never"
      onCreated={({ gl }) => {
        // Asking about mistakes in a shader makes the page wait for the graphics card.
        gl.debug.checkShaderErrors = false;
      }}
      dpr={(Math.min(SHARPEST, window.devicePixelRatio) * step.sharp) / SHARPEST}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
      camera={{ fov: 50, near: 0.3, far: 2600, position: [0, 2.2, 44] }}
    >
      <fogExp2 attach="fog" args={["#26161a", HAZE_DENSITY]} />
      {!hidden && <Pace />}
      <Stepper />
      <Mood />
      <Lights />
      <Sky />
      <Pulse bloom={bloom} />
      {!CALM && !LITE && <VelocityShift lens={lens} />}
      <Governor level={level} onLevel={setLevel} />
      <Suspense fallback={null}>
        <Water />
        <Rocks />
        <Beacon />
        <Chapter during={TITLE}>
          <Aurora />
          <Title />
        </Chapter>
        <Chapter during={SHORE}>
          <Gate />
          <Doorway />
          <Gem />
        </Chapter>
        <Ready onReady={onReady} />
      </Suspense>
      <Suspense fallback={null}>
        <Environment files={asset("/hdri/dusk.hdr")} environmentRotation={[0, LIGHT_TURN, 0]} />
      </Suspense>
      <Chapter during={FLIP}>
        <Weightless />
      </Chapter>
      <Chapter during={WORK}>
        <Archive onOpen={onOpen} />
      </Chapter>
      <Chapter during={PILLARS}>
        <Crucible />
        <Floor />
      </Chapter>
      <Chapter during={FORGING}>
        <Forge />
        <Eruption />
        <Whirl />
      </Chapter>
      <Chapter during={MAKING}>
        <Genesis />
      </Chapter>
      <Chapter during={SPACE}>
        <Crossing />
      </Chapter>
      <Chapter during={SPACE}>
        <Doubts onCover={setCovered} />
      </Chapter>
      <Chapter during={FINALE}>
        <Transmission />
        <Lanterns />
        <OwnStar />
      </Chapter>
      <Motes />
      {CHRISTMAS && <Snow />}
      {NEW_YEAR && <Fireworks />}
      <Ripples />
      <EffectComposer multisampling={SAMPLES} enabled={!covered}>
        {CALM || LITE ? <></> : <Haze />}
        <Bloom
          ref={bloom}
          mipmapBlur
          luminanceThreshold={0.9}
          luminanceSmoothing={0.4}
          intensity={0.5}
          radius={0.7}
        />
        <Vignette offset={0.25} darkness={0.5} />
        {CALM || LITE ? <></> : <ChromaticAberration ref={lens} offset={zeroOffset} radialModulation modulationOffset={0.35} />}
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Finish />
      </EffectComposer>
    </Canvas>
  );
}
