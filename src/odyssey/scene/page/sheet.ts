import {
  CustomBlending,
  DataTexture,
  DoubleSide,
  FloatType,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import type { Ink } from "../../hand/write";
import { COLOUR, NOISE, RELIEF } from "./surface";

/** A tear: x, y, radius (in lines), and seed + dryness (0.05 fresh .. 0.95 long dry). */
export type Tear = [number, number, number, number];
/** left, top, right, bottom in lines. y grows downwards, like on a page. */
export type Area = [number, number, number, number];
export type Paper = { colour: WebGLRenderTarget; relief: WebGLRenderTarget; area: Area; dispose: () => void };

/** Works the paper out once, as two pictures, so showing it afterwards costs next to nothing. */
export function bakePaper(gl: WebGLRenderer, area: Area, tears: Tear[], sharp: number, margin = -99): Paper {
  const [w, h] = [Math.round((area[2] - area[0]) * sharp), Math.round((area[3] - area[1]) * sharp)];
  const all = tears.length ? tears : ([[0, -999, 1, 1]] as Tear[]);
  const [scene, lens, sheet] = [new Scene(), new OrthographicCamera(-1, 1, 1, -1, 0, 1), new PlaneGeometry(2, 2)];
  const make = (code: string) => {
    const target = new WebGLRenderTarget(w, h, {
      type: HalfFloatType,
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: LinearFilter,
    });
    const paint = new ShaderMaterial({
      defines: { TEARS: all.length },
      uniforms: {
        uArea: { value: new Vector4(...area) },
        uMargin: { value: margin },
        uStep: { value: 1 / sharp },
        uTears: { value: all.map((one) => new Vector4(...one)) },
      },
      vertexShader: /* glsl */ `
        uniform vec4 uArea;
        varying vec2 vAt;
        void main() {
          vAt = vec2(mix(uArea.x, uArea.z, uv.x), mix(uArea.w, uArea.y, uv.y));
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: code,
      depthTest: false,
    });
    const mesh = new Mesh(sheet, paint);
    scene.add(mesh);
    const last = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.render(scene, lens);
    gl.setRenderTarget(last);
    scene.remove(mesh);
    paint.dispose();
    return target;
  };
  const [colour, relief] = [make(COLOUR), make(RELIEF)];
  sheet.dispose();
  return { colour, relief, area, dispose: () => [colour, relief].forEach((one) => one.dispose()) };
}

/** Ink on the page: where the line starts, how large a small letter is, and its slant. */
export type Written = { ink: Ink; x: number; y: number; size: number; turn?: number };

export function inkTexture(ink: Ink) {
  const map = new DataTexture(ink.data, ink.width, ink.height, RGBAFormat, FloatType);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

const LIGHT = /* glsl */ `
  uniform vec3 uLight;
  vec3 lit(vec3 c, vec3 n, vec3 v, float gloss, float shine) {
    vec3 l = normalize(uLight);
    float front = dot(n, l);
    // A warm lamp low on one side, and the cool dark of space filling the rest.
    vec3 light = vec3(1.0, 0.93, 0.82) * 1.2 * smoothstep(-0.35, 1.0, front) + vec3(0.2, 0.21, 0.27) * (0.75 + 0.25 * n.z);
    vec3 h = normalize(l + v);
    float spec = pow(max(0.0, dot(n, h)), gloss) * shine;
    return c * light + vec3(1.0, 0.95, 0.88) * spec;
  }
  vec3 finish(vec3 c) {
    c = max(c, 0.0);
    c = c * (1.0 + c * 0.06) / (1.0 + c * 0.32) * 1.16;
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }`;

export type PageOptions = {
  paper: Paper;
  lines: Written[];
  /** A piece torn out of the page, and the half of it that this sheet shows. */
  piece?: { rip: "left" | "right" | "whole" };
  stop?: { x: number; y: number; r: number };
  dark?: number;
};

/** The material of a written page: paper, stains, ink that is still wet, and torn edges. */
export function pageMaterial({ paper, lines, piece, stop }: PageOptions) {
  const n = lines.length;
  const read = lines
    .map(
      (_, i) => /* glsl */ `
      {
        vec2 q = p - uPlace${i}.xy;
        q = mat2(uSpin${i}.x, -uSpin${i}.y, uSpin${i}.y, uSpin${i}.x) * q / uPlace${i}.z;
        vec2 at = (q - uBox${i}.xy) / (uBox${i}.zw - uBox${i}.xy);
        if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) {
          vec4 s = texture2D(uInk${i}, at);
          float age = uTime[${i}] - s.g;
          float here = s.r * smoothstep(-0.012, 0.012, age);
          if (here > ink.x) ink = vec4(here, s.b, exp(-max(0.0, age) * 1.05), s.a);
        }
      }`,
    )
    .join("\n");
  const uniforms: Record<string, { value: unknown }> = {
    uColour: { value: paper.colour.texture },
    uRelief: { value: paper.relief.texture },
    uArea: { value: new Vector4(...paper.area) },
    uTexel: { value: new Vector2(1 / paper.colour.width, 1 / paper.colour.height) },
    uSharp: { value: paper.colour.width / (paper.area[2] - paper.area[0]) },
    uLight: { value: new Vector3(-0.72, 0.5, 0.52) },
    uTime: { value: lines.map(() => 1e3) },
    uDim: { value: 1 },
    uStop: { value: new Vector3(stop?.x ?? 0, stop?.y ?? -999, stop?.r ?? 1) },
    /** How far the pen has been pushed in, and how far the ink has soaked out. */
    uPress: { value: 0 },
    uSoak: { value: 0 },
    /** How far down the tear has run, how far the halves have come apart, and how tight they are pulled. */
    uFront: { value: 99 },
    uApart: { value: 0 },
    uPull: { value: 0 },
    /** How far the halves are still bent by the hands that tore them. */
    uBend: { value: 1 },
    uShade: { value: 0 },
    uPath: { value: 0 },
  };
  lines.forEach((one, i) => {
    uniforms[`uInk${i}`] = { value: inkTexture(one.ink) };
    uniforms[`uBox${i}`] = { value: new Vector4(...one.ink.box) };
    uniforms[`uPlace${i}`] = { value: new Vector3(one.x, one.y, one.size) };
    uniforms[`uSpin${i}`] = { value: new Vector2(Math.cos(one.turn ?? 0), Math.sin(one.turn ?? 0)) };
  });
  const side = piece?.rip === "left" ? -1 : piece?.rip === "right" ? 1 : 0;
  return new ShaderMaterial({
    side: DoubleSide,
    transparent: Boolean(piece),
    // Colour already carries its coverage, so torn edges never get a dark seam.
    ...(piece
      ? { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true }
      : {}),
    defines: { LINES: Math.max(1, n), ...(piece ? { PIECE: 1, SIDE: side.toFixed(1) } : {}) },
    uniforms,
    vertexShader: /* glsl */ `
      uniform vec4 uArea;
      uniform float uFront, uApart, uPull, uBend;
      varying vec2 vAt;
      varying vec3 vWorld;
      varying float vOpen;
      ${NOISE}
      void main() {
        vAt = vec2(mix(uArea.x, uArea.z, uv.x), mix(uArea.w, uArea.y, uv.y));
        vec3 at = position;
        vOpen = 0.0;
        #ifdef PIECE
          vec2 mid = 0.5 * (uArea.xy + uArea.zw);
          vec2 q = vAt - mid;
          // A sheet never hangs perfectly flat.
          at.z += (noise(vAt * 0.55 + 3.0) - 0.5) * 0.5 + 0.035 * q.x * q.x * (1.0 - uPull * 0.8);
          // Pulled tight: fine folds run from hand to hand.
          at.z += (noise(vec2(q.x * 0.16 + 5.0, q.y * 2.1 + q.x * 0.12)) - 0.5) * 0.075 * uPull;
          at.x *= 1.0 + 0.012 * uPull;
          // Above the end of the tear, each half swings out round it; one towards the eye, one away.
          float up = max(0.0, uFront - vAt.y);
          float open = pow(up, 1.45) * uBend;
          vOpen = open;
          at.x += SIDE * open * 0.1;
          at.z += SIDE * open * 0.12 * (0.55 + 0.45 * smoothstep(3.5, 0.0, abs(q.x)));
          at.y -= open * 0.02;
          at.x += SIDE * uApart;
        #endif
        vec4 world = modelMatrix * vec4(at, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uColour, uRelief;
      uniform vec4 uArea;
      uniform vec2 uTexel;
      uniform vec3 uStop;
      uniform float uTime[LINES];
      uniform float uDim, uPress, uSoak, uSharp, uFront, uShade;
      varying vec2 vAt;
      varying vec3 vWorld;
      varying float vOpen;
      ${lines.map((_, i) => `uniform sampler2D uInk${i};\nuniform vec4 uBox${i};\nuniform vec3 uPlace${i};\nuniform vec2 uSpin${i};`).join("\n")}
      ${NOISE}
      ${LIGHT}
      vec4 inkAt(vec2 p) {
        vec4 ink = vec4(0.0);
        ${read}
        return ink;
      }
      vec2 place(vec2 p) {
        return vec2((p.x - uArea.x) / (uArea.z - uArea.x), (uArea.w - p.y) / (uArea.w - uArea.y));
      }
      // The heavy full stop: x how black, y how deep, z how wet.
      vec3 dot1(vec2 p) {
        vec2 q = (p - uStop.xy) / uStop.z;
        float r = length(q);
        if (uPress <= 0.0 || r > 2.4) return vec3(0.0);
        vec2 way = q / max(r, 0.001);
        float grow = 0.2 + 0.8 * sqrt(uPress);
        // Pressed by hand, so never a true circle.
        float rim = grow * (0.94 + 0.3 * (fbm(way * 1.1 + 4.0) - 0.5) + 0.06 * (noise(p * 21.0) - 0.5));
        // The ink then creeps from fibre to fibre: ragged where it runs far, and thinner the further it gets.
        vec2 astray = mat2(0.8, 0.6, -0.6, 0.8) * p + (vec2(fbm(p * 6.0), fbm(p * 6.0 + 30.0)) - 0.5) * 0.3;
        float ragged = (fbm(astray * 13.0) - 0.47) * 0.62 + (noise(astray * 61.0) - 0.5) * 0.09 + (threads(p * 6.0) - 0.8) * 0.045;
        float far = r - rim - uSoak * (0.05 + ragged * smoothstep(rim * 0.7, rim * 1.02, r));
        float black = 1.0 - smoothstep(-0.03, 0.035 + 0.12 * uSoak, far);
        // Beyond that the paper only turns a little grey.
        black = max(black, 0.34 * uSoak * exp(-max(0.0, far) * 7.0) * step(0.0, far) * fbm(astray * 5.0) * 1.6);
        float bowl = -exp(-pow(r / 1.3, 2.0)) * 0.08 * uPress * (1.0 - smoothstep(1.2, 2.35, r));
        return vec3(black * (1.0 - smoothstep(1.8, 2.35, r)), bowl, 1.0 - smoothstep(rim - 0.25, rim, r));
      }
      float high(vec2 p) {
        vec4 ink = inkAt(p);
        // The pen leaves a groove; wet ink stands a little proud in it.
        return dot1(p).y + ink.x * (ink.z * 0.013 * sqrt(ink.w) - 0.007 * ink.y) * (1.0 - 0.85 * texture2D(uRelief, place(p)).z);
      }
      #ifdef PIECE
        float jag(float t, float seed) {
          return (fbm(vec2(t * 0.7, seed)) - 0.5) * 1.1 + (fbm(vec2(t * 3.6, seed + 5.0)) - 0.5) * 0.3 + (noise(vec2(t * 31.0, seed + 9.0)) - 0.5) * 0.045;
        }
        // Where the piece came off the page: an uneven edge along the top and down the left.
        float outside(vec2 p) {
          float top = p.y - (uArea.y + 0.62 + jag(p.x, 2.0) * 0.62 + 0.05 * abs(p.x - uArea.x - 3.0));
          float left = p.x - (uArea.x + 0.72 + jag(p.y, 11.0) * 0.72 + 0.08 * (uArea.w - p.y));
          return min(top, left);
        }
        // The other two sides are the page's own clean corner.
        float clean(vec2 p) {
          return min(uArea.z - 0.34 - p.x + (noise(p * 3.0) - 0.5) * 0.012, uArea.w - 0.34 - p.y + (noise(p * 3.0 + 7.0) - 0.5) * 0.012);
        }
      #endif
      uniform float uPath;
      void main() {
        vec2 p = vAt;
        vec2 at = place(p);
        vec3 c = texture2D(uColour, at).rgb;
        vec4 relief = texture2D(uRelief, at);
        float alpha = 1.0, core = 0.0;
        #ifdef PIECE
          float px = 0.75 * max(length(dFdx(p)), length(dFdy(p)));
          float edge = outside(p);
          float white = 0.05 + 0.15 * smoothstep(0.3, 0.75, fbm(p * 1.3 + 7.0)) + 0.05 * noise(p * 9.0);
          float whole = 1.0;
          if (SIDE != 0.0) {
            // The rip, straight through the word: it wanders, and one half keeps more of the white.
            float path = uPath + (p.y - 0.5 * (uArea.y + uArea.w)) * -0.17 + jag(p.y, 23.0) * 0.55;
            float s = (p.x - path) * SIDE;
            float more = 0.04 + 0.17 * smoothstep(0.35, 0.7, fbm(vec2(p.y * 1.5, 41.0))) + 0.05 * noise(p * 8.0);
            float mine = SIDE < 0.0 ? more : 0.03 + 0.05 * noise(p * 6.0 + 3.0);
            // Below the end of the tear the paper is still whole: there the halves overlap unseen.
            float loose = smoothstep(0.0, 0.12, uFront - p.y);
            if (loose <= 0.0) whole = smoothstep(-px, px, s + 0.05);
            else {
              float open = s + (SIDE < 0.0 ? more * 0.86 : 0.0) + 0.05 * (1.0 - loose);
              if (open < edge) {
                edge = open;
                white = mine * loose;
              }
            }
          }
          // Loose fibres stand out of a torn edge.
          float hair = threads(p * 9.0) * 0.022 + (noise(p * 34.0) - 0.5) * 0.02;
          alpha = smoothstep(-px, px, edge + hair - 0.012) * smoothstep(-px, px, clean(p)) * whole;
          core = 1.0 - smoothstep(-0.012, 0.02, edge - white - (fbm(p * 9.0) - 0.5) * 0.05);
          if (alpha < 0.004) discard;
        #endif
        vec4 ink = inkAt(p);
        // Where a tear soaked the page, the ink has let go and run along the fibres, pale and grey.
        float run = relief.z;
        float wash = 0.0, soaked = ink.x;
        if (run > 0.01) {
          vec2 lean = vec2(noise(p * 9.0), noise(p * 9.0 + 20.0)) - 0.5;
          float soft = 0.0;
          for (int i = 0; i < 18; i++) {
            float a = float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 18.0) * (0.04 + 0.15 * noise(p * 5.0 + 3.0));
            float w = 1.0 - 0.6 * r / 0.19;
            wash += inkAt(p + vec2(cos(a), sin(a)) * r + lean * 0.1).x * w;
            soft += w;
          }
          soaked = mix(ink.x, smoothstep(0.1, 0.8, wash / soft), run * 0.9);
          wash = pow(wash / soft, 0.7) * run * (0.5 + 0.6 * fbm(p * 7.0));
        }
        vec3 stop = dot1(p);
        float gone = 1.0 - core;
        // Light falls on what the paper really looks like close up.
        float e = 1.0 / uSharp;
        float h = high(p), hx = high(p + vec2(e, 0.0)) - h + relief.x * e, hy = high(p + vec2(0.0, e)) - h + relief.y * e;
        #ifdef PIECE
          vec3 flat1 = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
          if (flat1.z < 0.0) flat1 = -flat1;
          // The torn inside is soft and woolly.
          float wool = fbm(p * 12.0);
          hx += (fbm((p + vec2(0.02, 0.0)) * 12.0) - wool) * core * e * 2.6;
          hy += (fbm((p + vec2(0.0, 0.02)) * 12.0) - wool) * core * e * 2.6;
        #else
          vec3 flat1 = vec3(0.0, 0.0, 1.0);
        #endif
        vec3 n = normalize(flat1 + vec3(-hx, hy, 0.0) * uSharp * 1.0);
        vec3 v = normalize(cameraPosition - vWorld);

        float dry = mix(1.0, 0.93 + 0.07 * noise(p * 60.0), 1.0 - ink.z);
        float black = soaked * (0.93 + 0.07 * ink.y) * dry * mix(1.0, 0.86, run);
        c = mix(c, c * vec3(0.5, 0.5, 0.515), min(0.85, wash) * gone);
        vec3 tint = mix(vec3(0.012, 0.015, 0.03), vec3(0.12, 0.12, 0.127), run * 0.5);
        c = mix(c, tint, black * gone * 0.985);
        c = mix(c, vec3(0.006, 0.0065, 0.009), stop.x * gone);
        c = mix(c, vec3(1.02, 1.01, 0.99) * (0.92 + 0.14 * fbm(p * 26.0)), core);

        float wetInk = ink.x * ink.z * gone;
        float damp = relief.w * gone * 0.05;
        float shine = max(max(wetInk * 0.5 * smoothstep(0.03, 0.25, ink.w), damp), stop.z * (0.05 + 0.3 * (1.0 - uSoak)));
        vec3 light = lit(c, n, v, mix(18.0, 34.0, max(wetInk, stop.z)), shine);
        #ifdef PIECE
          // The half that is behind lies in the shadow of the one in front.
          light *= 1.0 - uShade * exp(-max(0.0, edge) * 1.6) * smoothstep(0.0, 0.7, vOpen + uShade * 0.2) * step(SIDE, 0.0);
        #endif
        gl_FragColor = vec4(finish(light * uDim), 1.0) * alpha;
      }`,
  });
}
