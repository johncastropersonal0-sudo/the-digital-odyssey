import { useEffect, useMemo } from "react";
import { Effect } from "postprocessing";

/**
 * Hides the steps between neighbouring shades in a smooth sky. It nudges each pixel by less than
 * one step of the screen's own colours, which the eye reads as an even gradient, not as grain.
 */
class SmoothShades extends Effect {
  constructor() {
    super(
      "SmoothShades",
      /* glsl */ `
      float spread(vec2 at) {
        return fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715))));
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        float a = spread(gl_FragCoord.xy);
        // The nudge is one screen step, measured where the picture is still in linear light.
        vec3 slope = 2.27 * pow(max(inputColor.rgb, vec3(0.0004)), vec3(0.56));
        outputColor = vec4(inputColor.rgb + (a - 0.5) / 255.0 * slope, inputColor.a);
      }`,
    );
  }
}

export function Finish() {
  const effect = useMemo(() => new SmoothShades(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  return <primitive object={effect} dispose={null} />;
}
