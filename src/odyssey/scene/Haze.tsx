import { useCallback, useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { Effect } from "postprocessing";
import { Uniform, Vector2, Vector3 } from "three";
import { FORGE } from "../journey";
import { stage } from "./forgeStage";
import { useTick } from "./stone";

/** Bends the finished picture like hot air, most strongly round the core and above it. */
class HeatHaze extends Effect {
  constructor() {
    super(
      "HeatHaze",
      /* glsl */ `
      uniform float uStrength, uAspect;
      uniform vec2 uCore;
      void mainUv(inout vec2 uv) {
        vec2 away = uv - uCore;
        away.x *= uAspect;
        away.y *= away.y > 0.0 ? 0.55 : 1.3;
        float near = exp(-dot(away, away) * 3.2) * uStrength;
        float rise = uv.y * 46.0 - time * 3.4;
        vec2 bend = vec2(
          sin(rise + sin(uv.x * 23.0 + time * 1.1) * 1.8) + 0.5 * sin(rise * 2.1 + uv.x * 17.0),
          0.6 * cos(rise * 0.8 + uv.x * 31.0)
        );
        uv += bend * near * 0.0014;
      }`,
      {
        uniforms: new Map<string, Uniform>([
          ["uStrength", new Uniform(0)],
          ["uAspect", new Uniform(1)],
          ["uCore", new Uniform(new Vector2(0.5, 0.5))],
        ]),
      },
    );
  }
}

export function Haze() {
  const camera = useThree((s) => s.camera);
  const effect = useMemo(() => new HeatHaze(), []);
  const core = useMemo(() => new Vector3(), []);
  useEffect(() => () => effect.dispose(), [effect]);

  const tick = useCallback(() => {
    const strength = effect.uniforms.get("uStrength");
    const middle = effect.uniforms.get("uCore");
    const aspect = effect.uniforms.get("uAspect");
    if (!strength || !middle || !aspect) return;
    strength.value = stage.haze;
    if (!stage.haze) return;
    core.set(...FORGE).project(camera);
    (middle.value as Vector2).set(core.x / 2 + 0.5, core.y / 2 + 0.5);
    aspect.value = window.innerWidth / window.innerHeight;
  }, [camera, core, effect]);
  useTick(tick);

  return <primitive object={effect} dispose={null} />;
}
