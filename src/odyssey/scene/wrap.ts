import { Color, DoubleSide, ShaderMaterial, Vector2, Vector3, type Texture } from "three";
import { FILMED } from "./film";

/** Light spills this far past the picture: sideways in radians, up and down as a share of its height. */
export const WING = 0.42;
export const RIM = 0.16;
/** Every film is 16:9, and so is every screen: the curve is as long as the picture is wide. */
export const SHAPE = 16 / 9;
/** How many screens deep the tunnel can be seen. */
const DEPTH = 5;

/**
 * A project's screen: a curved sheet round the visitor. It opens from one line of light; the picture
 * sits on it without stretching, and its own light runs on past the edges.
 */
export function wrapMaterial(image: Texture) {
  return new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    uniforms: {
      uFilm: { value: image },
      /** Where the visitor's eye is: the middle of the curve. */
      uAxis: { value: new Vector3() },
      uRadius: { value: 14 },
      /** How much of the curve the picture covers, in radians, and where its middle is. */
      uArc: { value: 1.1 },
      uMid: { value: 1 },
      uOpen: { value: 0 },
      /** The ripple of light that wakes the screen: 0 asleep, 1 fully awake. */
      uWake: { value: 0 },
      uLight: { value: 1 },
      uGlow: { value: new Color("#ffb45e") },
      uTime: { value: 0 },
      /** Something breaks through here: place on the picture, and how strongly. */
      uBreak: { value: new Vector3() },
      /** The tunnel: how far the inner screens have grown, how deep the visitor has flown, and where it bends. */
      uTunnel: { value: 0 },
      uFly: { value: 0 },
      uExit: { value: 0 },
      uLean: { value: new Vector2() },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uAxis;
      uniform float uRadius, uArc, uMid, uOpen;
      varying vec2 vAt;
      void main() {
        vec2 side = uv - 0.5;
        // A line of light runs out over the sea first, and then the screen opens from it.
        float wide = smoothstep(0.0, 0.55, uOpen);
        float high = mix(0.004, 1.0, smoothstep(0.38, 1.0, uOpen));
        float whole = uArc + ${(2 * WING).toFixed(3)};
        float tall = uArc * uRadius / ${SHAPE.toFixed(4)};
        vAt = vec2(side.x * whole / uArc, side.y * ${(1 + 2 * RIM).toFixed(3)}) + 0.5;
        float a = side.x * whole * wide;
        vec3 at = uAxis + vec3(sin(a), 0.0, -cos(a)) * uRadius;
        at.y = uAxis.y + uMid + (vAt.y - 0.5) * tall * high;
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uFilm;
      uniform vec3 uGlow, uBreak;
      uniform vec2 uLean;
      uniform float uOpen, uWake, uLight, uTime, uTunnel, uFly, uExit;
      varying vec2 vAt;
      ${FILMED}
      vec3 film(vec2 at) {
        return filmed(texture2D(uFilm, clamp(at, 0.001, 0.999)).rgb);
      }
      /** The screen inside the screen inside the screen, a few times over. */
      vec3 tunnel(vec2 at) {
        const float S = 0.42;
        float window = S * uTunnel;
        vec2 off = uLean * 0.05;
        // The flight heads for the one point that every screen in the row shares.
        float left = pow(S, uFly);
        vec2 q = (at - 0.5) * left + off / (1.0 - window) * (1.0 - left);
        float deep = 0.0;
        // The size of one screen pixel, measured in the frame that is looked at.
        float px = max(fwidth(at.y), fwidth(at.x)) * left;
        for (int i = 0; i < ${DEPTH - 1}; i++) {
          vec2 inner = (q - off) / window;
          if (max(abs(inner.x), abs(inner.y)) >= 0.5) break;
          q = inner;
          px /= window;
          deep += 1.0;
        }
        vec3 color;
        if (deep > 1.5) {
          // Far down the picture is tiny: a few samples keep it from flickering.
          vec2 w = vec2(clamp(px * 0.3, 0.0008, 0.03));
          color = 0.25 * (film(q + 0.5 + w) + film(q + 0.5 - w) + film(q + 0.5 + vec2(w.x, -w.y)) + film(q + 0.5 + vec2(-w.x, w.y)));
        } else color = film(q + 0.5);
        // Each frame throws a shadow behind it and carries one slim line of light.
        vec2 to = abs(q - uLean * 0.05) - 0.5 * window;
        float gap = max(to.x, to.y);
        color *= mix(1.0, 0.3 + 0.7 * smoothstep(0.0, 0.16, gap), uTunnel * step(deep, ${(DEPTH - 1.5).toFixed(1)}));
        float edge = 0.5 - max(abs(q.x), abs(q.y));
        float line = deep > 0.5 ? 1.0 - smoothstep(0.0035, 0.0045 + px * 1.6, edge) : 0.0;
        return color * pow(0.93, deep) + mix(uGlow, vec3(1.0, 0.62, 0.28), 0.6) * line * 1.8;
      }
      void main() {
        vec2 wide = vec2(${SHAPE.toFixed(4)}, 1.0);
        vec2 p = (vAt - 0.5) * wide;
        float px = max(fwidth(p.y), 0.0002);
        // Distance to the picture's edge, with softly rounded corners. Negative is inside.
        vec2 c = abs(p) - wide * 0.5 + 0.022;
        float out2 = length(max(c, 0.0)) + min(max(c.x, c.y), 0.0) - 0.022;
        float r = length(p);
        float front = uWake * 1.32;
        float awake = 1.0 - smoothstep(front - 0.05, front + 0.01, r);
        // Three rings, each weaker than the last, that bend the picture as they pass.
        float d = (front - r) / 0.055;
        float ring = exp(-d * d) + 0.45 * exp(-(d - 3.2) * (d - 3.2)) + 0.2 * exp(-(d - 6.4) * (d - 6.4));
        ring *= 1.0 - smoothstep(0.72, 1.0, uWake);
        vec2 way = p / max(r, 0.001) / wide;
        vec2 at = vAt + way * ring * 0.018;
        // A second ripple, where something drives out of the picture.
        vec2 b = (vAt - uBreak.xy) * wide;
        float near = length(b);
        float splash = sin(near * 46.0 - uTime * 9.0) * exp(-near * 7.0) * uBreak.z;
        at += b / max(near, 0.001) / wide * splash * 0.02;

        vec3 color = uTunnel > 0.001 ? tunnel(at) : film(at);
        // Asleep it is dark glass with a little of its colour in it, brighter where the light comes from.
        vec3 glass = uGlow * (0.02 + 0.1 * exp(-r * r * 5.0)) + vec3(0.002, 0.003, 0.006);
        color = mix(glass, color, awake);
        // While it opens, the light it opened from clings to its upper and lower edge.
        color += uGlow * (0.25 + 2.0 * exp(-(0.5 - abs(p.y)) * 9.0)) * (1.0 - smoothstep(0.45, 0.95, uOpen));
        color += mix(uGlow, vec3(1.0), 0.35) * ring * 1.5 * step(0.001, uWake);
        color += uGlow * (abs(splash) * 0.7 + exp(-near * 11.0) * uBreak.z * 0.55);
        // The slim line round the picture takes on the picture's own light.
        vec3 amber = mix(vec3(1.0, 0.56, 0.2), uGlow, 0.4);
        color += amber * (1.0 - smoothstep(0.0, 0.0045 + px, abs(out2 + 0.003))) * (0.5 + 1.6 * awake);

        // Past the edge: the picture's light, soft, running on round the visitor.
        float past = max(out2, 0.0);
        vec2 back = abs(1.0 - abs(1.0 - vAt));
        vec3 soft = vec3(0.0);
        if (out2 > 0.0 && out2 < 0.75) {
          for (int i = 0; i < 6; i++) {
            float a = float(i) * 1.047 + 0.3;
            soft += film(back + vec2(cos(a) * 0.09, sin(a) * 0.15) * (0.5 + 0.5 * fract(float(i) * 0.618)));
          }
          soft /= 6.0;
        }
        vec3 halo = (soft * 0.32 + uGlow * 0.16) * (0.15 + 0.85 * smoothstep(0.1, 0.8, uWake));
        float inside = 1.0 - smoothstep(-px, px, out2);
        float alpha = mix(0.8 * smoothstep(0.0, 0.7, uWake) * exp(-past * 5.2) * (1.0 - smoothstep(0.45, 0.74, past)), 1.0, inside);
        alpha *= mix(1.0, smoothstep(0.0, 0.09, vAt.y + ${RIM.toFixed(2)}) * smoothstep(0.0, 0.09, 1.0 + ${RIM.toFixed(2)} - vAt.y), 1.0 - inside);
        color = mix(halo, color * uLight, inside);

        // The way out of the tunnel: the last screen opens from its middle.
        if (uExit > 0.0) {
          float hole = r / (uExit * 1.35);
          alpha *= smoothstep(0.94, 1.0, hole);
          color += mix(uGlow, vec3(1.0, 0.8, 0.5), 0.5) * exp(-max(hole - 1.0, 0.0) * 26.0) * 1.6 * (1.0 - uExit);
        }
        alpha *= smoothstep(0.0, 0.12, uOpen);
        if (alpha < 0.012) discard;
        gl_FragColor = vec4(color, alpha);
      }`,
  });
}
