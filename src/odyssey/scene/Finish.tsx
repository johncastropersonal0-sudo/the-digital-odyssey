import { useCallback, useEffect, useMemo } from "react";
import { Effect } from "postprocessing";
import { Uniform } from "three";
import { CALM } from "./quality";
import { useTick } from "./stone";

/**
 * Hides the steps between neighbouring shades in a smooth sky and layers a whisper of organic
 * 35mm film grain over midtones and shadows so dusk gradients read like cinema instead of WebGL.
 */
class SmoothShades extends Effect {
  constructor() {
    super(
      "SmoothShades",
      /* glsl */ `
      uniform float uGrain;
      uniform float uClock;
      float spread(vec2 at) {
        return fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715))));
      }
      float grain(vec2 at, float t) {
        vec2 cell = floor(at * 0.85) + vec2(t * 11.7, t * 7.3);
        return fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        float a = spread(gl_FragCoord.xy);
        // The nudge is one screen step, measured where the picture is still in linear light.
        vec3 slope = 2.27 * pow(max(inputColor.rgb, vec3(0.0004)), vec3(0.56));
        float luma = dot(inputColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float weight = mix(1.0, 0.35, smoothstep(0.08, 0.85, luma));
        float film = grain(gl_FragCoord.xy, uClock) * uGrain * weight;
        outputColor = vec4(inputColor.rgb + (a - 0.5) / 255.0 * slope + film, inputColor.a);
      }`,
      {
        uniforms: new Map<string, Uniform>([
          ["uGrain", new Uniform(CALM ? 0 : 0.011)],
          ["uClock", new Uniform(0)],
        ]),
      },
    );
  }
}

export function Finish() {
  const effect = useMemo(() => new SmoothShades(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  const tick = useCallback(() => {
    const clock = effect.uniforms.get("uClock");
    if (!clock || CALM) return;
    // Update slowly (~18fps feel) so the grain breathes organically like celluloid.
    clock.value = Math.floor(performance.now() / 56) % 97;
  }, [effect]);
  useTick(tick);
  return <primitive object={effect} dispose={null} />;
}
