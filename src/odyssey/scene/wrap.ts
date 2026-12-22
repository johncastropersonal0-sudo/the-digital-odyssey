import { DoubleSide, Matrix4, ShaderMaterial, Vector2, Vector3, type Texture } from "three";
import { FILMED } from "./film";

/** The whole sweep of the unrolled screen, in radians: well past the edges of the visitor's view. */
const SWEEP = 3.9;

/**
 * A project's screen. Rolled up, it is a flat picture under the sea; open, it is a
 * curved wall of moving picture that runs round the visitor on both sides.
 */
export function wrapMaterial(image: Texture) {
  return new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    uniforms: {
      uFilm: { value: image },
      uPanel: { value: new Matrix4() },
      /** Middle of the curve, the direction it faces, and its radius. */
      uAxis: { value: new Vector3() },
      uFace: { value: 0 },
      uRadius: { value: 14 },
      /** Bottom and top edge, in world units from the visitor's eye. */
      uSpan: { value: new Vector2(-3, 6) },
      /** How much of the curve the picture itself covers, in radians. */
      uArc: { value: 1.5 },
      uOpen: { value: 0 },
      uGlow: { value: 1 },
      uTime: { value: 0 },
      uDrift: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform mat4 uPanel;
      uniform vec3 uAxis;
      uniform vec2 uSpan;
      uniform float uFace, uRadius, uArc, uOpen;
      varying vec2 vFilm;
      varying vec2 vUv;
      varying float vBent;
      varying float vTurn;
      void main() {
        vUv = uv;
        float side = uv.x - 0.5;
        // The middle opens first and the ends follow, like a ribbon let go.
        float k = clamp(uOpen * 1.45 - abs(side) * 0.9, 0.0, 1.0);
        k = k * k * (3.0 - 2.0 * k);
        vec3 flat3 = (uPanel * vec4(position, 1.0)).xyz;
        float a = side * ${SWEEP.toFixed(2)};
        vec3 ahead = vec3(sin(uFace), 0.0, cos(uFace));
        vec3 right = vec3(-cos(uFace), 0.0, sin(uFace));
        vec3 bent = uAxis + (ahead * cos(a) + right * sin(a)) * uRadius;
        bent.y = uAxis.y + mix(uSpan.x, uSpan.y, uv.y);
        vec3 at = mix(flat3, bent, k);
        vBent = k;
        vTurn = a / uArc;
        // The part of the film that fits the wall's wider shape.
        float shape = uArc * uRadius / (uSpan.y - uSpan.x);
        vec2 crop = vec2(min(1.0, shape / 1.7778), min(1.0, 1.7778 / shape));
        vec2 open2 = vec2(a / uArc * crop.x + 0.5, (uv.y - 0.5) * crop.y + 0.5);
        vFilm = mix(uv, open2, k);
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uFilm;
      uniform float uOpen, uGlow, uTime, uDrift;
      varying vec2 vFilm;
      varying vec2 vUv;
      varying float vBent;
      varying float vTurn;
      ${FILMED}
      vec3 film(vec2 at) {
        // Past the picture's own edge it carries on as its mirror image.
        at.x = 1.0 - abs(1.0 - mod(at.x, 2.0));
        return filmed(textureLod(uFilm, clamp(at, 0.002, 0.998), 0.0).rgb);
      }
      void main() {
        vec3 color = film(vFilm + vec2(uDrift * vBent, 0.0));
        color *= 1.0 - 0.7 * smoothstep(0.47, 0.85, abs(vTurn)) * vBent;
        // One slim line of light along the top and bottom, smoothed to the width of a pixel.
        float edge = min(vUv.y, 1.0 - vUv.y);
        float px = fwidth(vUv.y);
        vec3 amber = vec3(1.0, 0.56, 0.2);
        color *= smoothstep(0.008, 0.008 + px * 1.5 + 0.004, edge);
        color += amber * smoothstep(0.007 + px, 0.004, edge) * 2.4;
        color += amber * exp(-edge * 34.0) * 0.07 * vBent;
        float ends = smoothstep(0.0, 0.1, min(vUv.x, 1.0 - vUv.x));
        gl_FragColor = vec4(color * uGlow, mix(1.0, ends, vBent) * smoothstep(0.0, 0.12, uOpen));
      }`,
  });
}
