import {
  Matrix3,
  AdditiveBlending,
  CustomBlending,
  DataTexture,
  DoubleSide,
  HalfFloatType,
  LinearFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RGBAFormat,
  ShaderMaterial,
  DataUtils,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import type { Ink } from "../../hand/write";
import type { Maps } from "./maps";
import { RIPS, type Bit } from "./rips";

/** The ink of a line as a picture for the graphics card, made in small bites. */
export function* inkTexture(ink: Ink): Generator<void, DataTexture> {
  const half = new Uint16Array(ink.data.length);
  for (let i = 0; i < half.length; i++) {
    if (i % 100000 === 0) yield;
    half[i] = DataUtils.toHalfFloat(ink.data[i] ?? 0);
  }
  const map = new DataTexture(half, ink.width, ink.height, RGBAFormat, HalfFloatType);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Everything on the page is blended with its colour already carrying its coverage, so no edge ever gets a dark seam. */
const LAID = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
  premultipliedAlpha: true,
} as const;

/** Values every paper material shares, so they change in one place. */
export function sharedUniforms(maps: Maps) {
  return {
    uColour: { value: maps.colour.texture },
    uWet: { value: maps.wet.texture },
    uRelief: { value: maps.relief.texture },
    uGrain: { value: maps.grain.texture },
    uPage: { value: new Vector2(maps.width, maps.height) },
    uSharp: { value: maps.sharp },
    /** How many of the tears have fallen, 0..1.3 (the rest of the way is drying). */
    uCried: { value: 0 },
    uDim: { value: 1 },
    /** How far the page has burned away, 0..1. */
    uBurn: { value: 0 },
  };
}
export type Shared = ReturnType<typeof sharedUniforms>;

const PAPER = /* glsl */ `
  uniform sampler2D uColour, uWet, uRelief, uGrain;
  uniform vec2 uPage;
  uniform float uSharp, uCried, uDim, uBurn;
  const vec3 LAMP = vec3(-0.706, 0.49, 0.51);
  vec2 place(vec2 p) { return vec2(p.x / uPage.x, 1.0 - p.y / uPage.y); }
  vec4 grain(vec2 p) { return texture2D(uGrain, p * 0.125); }
  struct Sheet { vec3 color; vec2 rise; float run; float shine; };
  /** The paper at a spot of the page, with whatever has been cried on it so far. */
  Sheet sheet(vec2 p) {
    vec2 at = place(p);
    vec4 c = texture2D(uColour, at);
    vec4 wet = texture2D(uWet, at);
    vec4 rise = texture2D(uRelief, at);
    float here = smoothstep(c.a, c.a + 0.05, uCried);
    float dry = smoothstep(c.a + 0.08, c.a + 0.3, uCried);
    vec3 color = c.rgb * c.rgb;
    color *= mix(vec3(1.0), vec3(0.85, 0.79, 0.69), wet.x * here * (1.15 - 0.15 * dry));
    color *= mix(vec3(1.0), vec3(0.7, 0.6, 0.47), min(1.0, wet.y * dry * 0.8));
    return Sheet(color, rise.xy + rise.zw * here, wet.z * here, wet.w * here * (1.0 - 0.8 * dry));
  }
  vec3 lit(vec3 c, vec3 n, float gloss, float shine) {
    // A warm lamp low on one side, and the cool dark of space filling the rest.
    vec3 light = vec3(1.0, 0.93, 0.82) * 1.2 * smoothstep(-0.35, 1.0, dot(n, LAMP)) + vec3(0.2, 0.21, 0.27) * (0.75 + 0.25 * n.z);
    vec3 h = normalize(LAMP + vec3(0.0, 0.0, 1.0));
    return c * light + vec3(1.0, 0.95, 0.88) * pow(max(0.0, dot(n, h)), gloss) * shine;
  }
  vec3 finish(vec3 c) {
    c = max(c * uDim, 0.0);
    c = c * (1.0 + c * 0.06) / (1.0 + c * 0.32) * 1.16;
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }
  /** The fire eats inwards from two sides: below 0 the paper is gone. */
  float unburned(vec2 p) {
    vec2 q = p / uPage;
    float from = min(length((q - vec2(0.86, 1.0)) * vec2(uPage.x / uPage.y, 1.0)), length((q - vec2(0.12, 0.1)) * vec2(uPage.x / uPage.y, 1.0)) + 0.16);
    vec4 g = grain(p * 0.9), f = grain(p * 3.3 + 2.0);
    return from + (g.r - 0.5) * 0.55 + (f.r - 0.5) * 0.13 - uBurn * 2.1 + 0.25;
  }
  vec3 scorch(vec3 color, float left) {
    color *= mix(vec3(0.045, 0.028, 0.02), vec3(1.0), smoothstep(0.0, 0.16, left));
    color = mix(color, color * vec3(0.86, 0.66, 0.42), exp(-left * 5.0) * smoothstep(0.02, 0.1, uBurn));
    return color;
  }
  vec3 embers(float left, vec2 p) {
    float flame = exp(-pow((left - 0.012) / 0.014, 2.0)) * (0.35 + 1.3 * grain(p * 7.0).b);
    return vec3(1.0, 0.36, 0.07) * flame * 1.7 * smoothstep(0.0, 0.05, uBurn);
  }`;

const INK = /* glsl */ `
  uniform sampler2D uInk;
  uniform vec4 uBox;
  uniform vec3 uPlace;
  uniform vec2 uSpin;
  uniform float uTime;
  /** From a spot of the page to the units of the writing (1 is the height of a small letter). */
  vec2 toLine(vec2 p) {
    vec2 q = p - uPlace.xy;
    return vec2(q.x * uSpin.x + q.y * uSpin.y, -q.x * uSpin.y + q.y * uSpin.x) / uPlace.z;
  }
  vec2 inBox(vec2 q) { return (q - uBox.xy) / (uBox.zw - uBox.xy); }`;

const inkUniforms = (map: DataTexture, ink: Ink, place: [number, number, number], turn: number) => ({
  uInk: { value: map },
  uBox: { value: new Vector4(...ink.box) },
  uPlace: { value: new Vector3(...place) },
  uSpin: { value: new Vector2(Math.cos(turn), Math.sin(turn)) },
  uTime: { value: 0 },
});

/** Torn paper: where the scrap with the last doubt comes off, and what the torn edges look like. */
const TORN = /* glsl */ `
  uniform vec4 uScrap;
  const vec2 PIECE = vec2(8.4, 4.9);
  /** Units of the scrap: it is a corner of the page, drawn at its own size. */
  vec2 toScrap(vec2 p) { return PIECE - (uPage - p) / uScrap.x; }
  vec4 tex(vec2 p) { return texture2D(uGrain, p); }
  float jag(float t, float seed) {
    return (tex(vec2(t * 0.033, seed * 0.137)).r - 0.5) * 1.35 + (tex(vec2(t * 0.17, seed * 0.171 + 0.4)).r - 0.5) * 0.3 + (tex(vec2(t * 0.24, seed * 0.09)).b - 0.5) * 0.045;
  }
  /** Above 0 inside the scrap. */
  float outside(vec2 p) {
    float top = p.y - (0.62 + jag(p.x, 2.0) * 0.5 + 0.05 * abs(p.x - 3.0));
    float left = p.x - (0.72 + jag(p.y, 5.0) * 0.6 + 0.08 * (PIECE.y - p.y));
    return min(top, left);
  }
  /** How far along the tear a spot lies: it starts on the right and ends at the bottom. */
  float along(vec2 p) { return (PIECE.x - p.x) + 0.8 * p.y; }
  float wool(vec2 p) { return tex(p * 0.11).a * 0.03 + (tex(p * 0.27).b - 0.5) * 0.02; }`;

/** The sheet itself, with the heavy full stop, the hole the scrap leaves, and the fire. */
export function pageMaterial(shared: Shared, map: DataTexture, ink: Ink, place: [number, number, number], scrap: number, murmur: { map: DataTexture; ink: Ink } | null = null, quiet: [number, number, number, number] = [0, 0, 0, 0]) {
  return new ShaderMaterial({
    ...LAID,
    uniforms: {
      ...shared,
      ...inkUniforms(map, ink, place, 0),
      uScrap: { value: new Vector4(scrap, 0, 0, 0) },
      uStop: { value: new Vector3(0, -999, 1) },
      uPress: { value: 0 },
      uSoak: { value: 0 },
      uRip: { value: -1 },
      /** The same doubts again and again, small and pale, on every line behind the others. */
      uMurmur: { value: murmur?.map ?? null },
      uMurmurBox: { value: new Vector4(...(murmur?.ink.box ?? [0, 0, 1, 1])) },
      uFill: { value: 0 },
      uQuiet: { value: new Vector4(...quiet) },
      uFade: { value: 1 },
      uTime2: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform vec2 uPage;
      uniform float uTime2;
      varying vec2 vAt;
      void main() {
        vAt = vec2(uv.x, 1.0 - uv.y) * uPage;
        vec3 at = position;
        at.z += uTime2 * (sin(uv.x * 5.0 + uv.y * 2.0) * 0.9 + sin(uv.y * 6.0 - uv.x * 3.0) * 0.5);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${PAPER}
      ${INK}
      ${TORN}
      ${STOP}
      uniform float uRip, uFade, uFill;
      uniform sampler2D uMurmur;
      uniform vec4 uMurmurBox, uQuiet;
      varying vec2 vAt;
      /** Row after row fills up from the left, some sooner than others. */
      float murmur(vec2 p, float px) {
        float wander = (tex(vec2(p.x * 0.02, 0.7)).r - 0.5) * 0.3;
        float row = floor(p.y / 0.78 + 0.35 + wander);
        float r1 = fract(sin(row * 12.9898) * 43758.5453), r2 = fract(sin(row * 78.233) * 12543.123);
        float begin = 0.06 + 0.62 * r1;
        float far = (uFill - begin) / 0.3 * (uPage.x + 2.0);
        if (p.x > far) return 0.0;
        const float SIZE = 0.25;
        vec2 q = vec2(p.x, (fract(p.y / 0.78 + 0.35 + wander) - 0.75) * 0.78) / SIZE;
        float wide = uMurmurBox.z - uMurmurBox.x - 1.2;
        q.x = mod(q.x + r2 * wide, wide) + uMurmurBox.x + 0.6;
        vec4 s = texture2D(uMurmur, (q - uMurmurBox.xy) / (uMurmurBox.zw - uMurmurBox.xy));
        float soft = max(px / SIZE * 0.8, 0.02);
        float ink = 1.0 - smoothstep(-soft, soft, s.r);
        // Never where the last doubt will stand, nor on the visitor's line.
        vec2 corner = uPage - p;
        float free = smoothstep(0.0, 1.4, max(corner.x - uScrap.x * 8.2, corner.y - uScrap.x * 4.6));
        float line = max(uQuiet.x - p.x, max(p.x - uQuiet.z, max(uQuiet.y - p.y, p.y - uQuiet.w)));
        return ink * free * smoothstep(0.0, 0.5, line) * (0.38 + 0.2 * r2) * smoothstep(0.0, 0.6, far - p.x);
      }
      void main() {
        vec2 p = vAt;
        float px = max(length(dFdx(p)), length(dFdy(p)));
        float alpha = smoothstep(0.0, 1.5 * px, min(min(p.x, uPage.x - p.x), min(p.y, uPage.y - p.y)));
        Sheet s = sheet(p);
        vec2 q = inBox(toLine(p));
        vec3 ink = vec3(0.0);
        float core = 0.0;
        vec2 sp = toScrap(p);
        vec3 stop = vec3(0.0);
        if (sp.x > -0.6 && sp.y > -0.6) {
          ink = written(q, s.run);
          stop = blot(sp);
          if (uRip > 0.0) {
            float edge = -outside(sp) + 0.02;
            float loose = smoothstep(uRip, uRip - 0.25, along(sp));
            float white = 0.05 + 0.1 * smoothstep(0.35, 0.7, tex(sp * 0.05 + 0.3).r);
            alpha *= mix(1.0, smoothstep(-px, px, (edge + wool(sp)) * uScrap.x), loose);
            core = loose * (1.0 - smoothstep(-0.012, 0.02, edge - white - (tex(sp * 0.3).g - 0.5) * 0.06));
          }
        }
        float left = 1.0;
        if (uBurn > 0.0) {
          left = unburned(p);
          alpha *= smoothstep(-0.004, 0.004, left);
        }
        if (alpha < 0.003) discard;
        vec3 n = normalize(vec3(-s.rise.x - ink.y - stop.y, s.rise.y + ink.z + stop.z, 1.0));
        vec3 paper = uFill > 0.0 ? mix(s.color, vec3(0.05, 0.053, 0.07), murmur(p, px)) : s.color;
        vec3 c = mix(paper, vec3(0.013, 0.016, 0.031), ink.x);
        c = mix(c, vec3(0.006, 0.0065, 0.009), stop.x);
        c = mix(c, vec3(1.0, 0.99, 0.97) * (0.9 + 0.16 * tex(sp * 0.4).g), core);
        vec3 color = lit(uBurn > 0.0 ? scorch(c, left) : c, n, 18.0, s.shine * 0.05);
        // The middle of the sheet is where the lamp is; it falls off to the sides.
        vec2 far = (p / uPage - 0.5) * vec2(1.0, 0.8);
        color *= 1.04 - 0.5 * dot(far, far);
        vec3 out1 = finish(color) + (uBurn > 0.0 ? embers(left, p) : vec3(0.0));
        gl_FragColor = vec4(out1, 1.0) * alpha * uFade;
      }`,
  });
}

/** Writing that stays on the page, and the full stop after it. */
const STOP = /* glsl */ `
  uniform vec3 uStop;
  uniform float uPress, uSoak;
  /** x: how black; y and z: the slope of the groove the pen left. */
  vec3 written(vec2 at, float run) {
    if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) return vec3(0.0);
    vec4 s = texture2D(uInk, at);
    float soft = max(fwidth(s.r) * 0.75, 0.004) + run * 0.09;
    float here = (1.0 - smoothstep(-soft, soft, s.r + run * 0.02)) * smoothstep(0.0, 0.03, uTime - s.g);
    return vec3(here * (0.965 - 0.3 * run), 0.0, 0.0);
  }
  vec3 blot(vec2 p) {
    vec2 q = (p - uStop.xy) / uStop.z;
    float r = length(q);
    if (uPress <= 0.0 || r > 2.4) return vec3(0.0);
    vec2 way = q / max(r, 0.001);
    float grow = 0.2 + 0.8 * sqrt(uPress);
    // Pressed by hand, so never a true circle.
    float rim = grow * (0.94 + 0.36 * (tex(way * 0.13 + 0.4).r - 0.5) + 0.06 * (tex(p * 0.16).b - 0.5));
    // The ink then creeps from fibre to fibre: ragged where it runs far, and thinner the further it gets.
    vec2 astray = p + (vec2(tex(p * 0.6).r, tex(p * 0.6 + 0.4).r) - 0.5) * 0.3;
    float ragged = (tex(astray * 0.98).r - 0.47) * 0.8 + (tex(astray * 0.45).b - 0.5) * 0.1;
    float far = r - rim - uSoak * (0.05 + ragged * smoothstep(rim * 0.7, rim * 1.02, r));
    float black = 1.0 - smoothstep(-0.03, 0.035 + 0.12 * uSoak, far);
    black = max(black, 0.3 * uSoak * exp(-max(0.0, far) * 7.0) * step(0.0, far) * tex(astray * 0.4).r * 1.6);
    float dent = 0.16 * uPress * r * exp(-pow(r / 1.3, 2.0)) * (1.0 - smoothstep(1.2, 2.35, r)) / uStop.z;
    return vec3(black * (1.0 - smoothstep(1.8, 2.35, r)), way * dent * 0.55);
  }`;

export const LAYERS = 6;

/**
 * One doubt. First only ink on the page; then it comes off as a thick piece of paper cut round the
 * words, made of a few layers on top of each other.
 */
export function doubtMaterial(shared: Shared, map: DataTexture, ink: Ink, place: [number, number, number], turn: number, red: boolean) {
  return new ShaderMaterial({
    ...LAID,
    uniforms: {
      ...shared,
      ...inkUniforms(map, ink, place, turn),
      /** 0: ink on the page, 1: a piece of its own. */
      uCut: { value: 0 },
      uFade: { value: 1 },
      uTint: { value: red ? new Vector3(0.17, 0.007, 0.009) : new Vector3(0.013, 0.016, 0.031) },
      uTilt: { value: new Vector3(0, 0, 1) },
    },
    vertexShader: /* glsl */ `
      uniform vec4 uBox;
      uniform float uCut;
      varying vec2 vLine;
      varying float vLayer;
      void main() {
        vLine = vec2(mix(uBox.x, uBox.z, uv.x), mix(uBox.w, uBox.y, uv.y));
        vLayer = float(gl_InstanceID) / ${(LAYERS - 1).toFixed(1)};
        vec3 at = vec3(vLine.x, -vLine.y, vLayer * 0.17 * uCut);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${PAPER}
      ${INK}
      uniform float uCut, uFade;
      uniform vec3 uTint, uTilt;
      varying vec2 vLine;
      varying float vLayer;
      void main() {
        bool top = vLayer > 0.99;
        if (!top && uCut <= 0.0) discard;
        vec4 s = texture2D(uInk, inBox(vLine));
        // Where this spot was on the page: the piece keeps its lines and its stains.
        vec2 p = uPlace.xy + vec2(vLine.x * uSpin.x - vLine.y * uSpin.y, vLine.x * uSpin.y + vLine.y * uSpin.x) * uPlace.z;
        vec4 g = grain(p * 2.2);
        float px = max(fwidth(vLine.x), fwidth(vLine.y));
        // Cut out quickly and not very well.
        float rim = 0.3 + (grain(p * 0.7).r - 0.5) * 0.22 + (g.b - 0.5) * 0.03;
        float piece = (1.0 - smoothstep(-px, px, s.r - rim)) * uCut;
        if (!top) {
          if (piece < 0.01) discard;
          vec3 side = vec3(0.93, 0.9, 0.84) * (0.42 + 0.3 * vLayer) * (0.9 + 0.2 * g.b);
          gl_FragColor = vec4(finish(side), 1.0) * piece * uFade;
          return;
        }
        Sheet sh = sheet(clamp(p, vec2(0.0), uPage));
        float soft = max(px * 0.8, 0.012) + sh.run * 0.045;
        float age = uTime - s.g;
        float here = (1.0 - smoothstep(-soft, soft, s.r)) * smoothstep(0.0, 0.03, age);
        float wet = exp(-max(0.0, age) * 1.6) * here;
        float black = here * (0.93 + 0.07 * s.b) * (0.95 + 0.1 * g.b) * (1.0 - 0.05 * sh.run);
        if (piece < 0.01 && black < 0.01) discard;
        vec3 n = normalize(uTilt + vec3(-sh.rise.x, sh.rise.y, 0.0));
        vec3 c = mix(sh.color, uTint * (1.0 + 2.0 * sh.run), min(1.0, black));
        // The cut edge catches the light.
        float edge = smoothstep(rim - 0.045, rim - 0.01, s.r) * uCut;
        vec3 color = lit(c, n, 24.0, wet * 0.28 * smoothstep(0.03, 0.3, s.a)) * (1.0 + 0.22 * edge);
        vec3 shown = finish(color);
        float alpha = max(piece, black * (1.0 - uCut));
        if (uBurn > 0.0 && uCut < 0.5) alpha *= smoothstep(0.0, 0.03, unburned(p));
        gl_FragColor = vec4(mix(finish(lit(uTint, n, 24.0, wet * 0.28 * smoothstep(0.03, 0.3, s.a))), shown, uCut), 1.0) * alpha * uFade;
      }`,
  });
}

/** The soft shadow of a doubt on the page: wider and paler the higher it is. */
export function shadowMaterial(map: DataTexture, ink: Ink) {
  return new ShaderMaterial({
    ...LAID,
    uniforms: {
      uInk: { value: map },
      uBox: { value: new Vector4(...ink.box) },
      uHigh: { value: 0 },
      uDark: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform vec4 uBox;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(mix(uBox.x, uBox.z, uv.x), -mix(uBox.w, uBox.y, uv.y), 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uInk;
      uniform float uHigh, uDark;
      varying vec2 vUv;
      void main() {
        float d = texture2D(uInk, vec2(vUv.x, 1.0 - vUv.y)).r - 0.27;
        float soft = 0.05 + 0.42 * uHigh;
        vec2 rim = min(vUv, 1.0 - vUv);
        float a = (1.0 - smoothstep(-soft, soft * 0.8, d)) * uDark * smoothstep(0.0, 0.06, min(rim.x, rim.y * 2.0));
        gl_FragColor = vec4(vec3(0.05, 0.035, 0.03) * a, a);
      }`,
  });
}

/**
 * The scrap with the last doubt, or one piece of it. The page's own paper, its writing, and its stop.
 */
export function scrapMaterial(shared: Shared, map: DataTexture, ink: Ink, place: [number, number, number], scrap: number, bit?: Bit) {
  return new ShaderMaterial({
    ...LAID,
    side: DoubleSide,
    defines: bit ? { PIECES: 1 } : {},
    uniforms: {
      ...shared,
      uDim: { value: 0.9 },
      uBurn: { value: 0 },
      ...inkUniforms(map, ink, place, 0),
      uTime: { value: 1e4 },
      uScrap: { value: new Vector4(scrap, 0, 0, 0) },
      uStop: { value: new Vector3(0, -999, 1) },
      uPress: { value: 1 },
      uSoak: { value: 1 },
      /** How far the tear out of the page has come. */
      uRip: { value: 99 },
      uPull: { value: 0 },
      uFade: { value: 1 },
      uShade: { value: 1 },
      uSides: { value: bit?.sides ?? [0, 0, 0, 0, 0] },
      uSeeds: { value: bit?.seeds ?? [0, 0, 0, 0, 0] },
      /** The part of the scrap that this mesh shows. */
      uPart: { value: new Vector4(...(bit ? [bit.box[0] - 0.5, bit.box[1] - 0.5, bit.box[2] + 0.5, bit.box[3] + 0.5] : [0, 0, 8.4, 4.9])) },
      /** Each rip: a point on it, and the direction across it. */
      uRips: { value: bit ? bit.rips.map((rip) => new Vector4(...rip)) : Array.from({ length: RIPS }, () => new Vector4()) },
      /** How far each rip has run, 0..1. */
      uTorn: { value: [0, 0, 0, 0, 0] },
      uBend: { value: 1 },
    },
    vertexShader: /* glsl */ `
      uniform vec4 uScrap, uPart;
      uniform float uRip, uPull, uBend, uSides[${RIPS}], uTorn[${RIPS}];
      uniform vec4 uRips[${RIPS}];
      varying vec2 vAt;
      varying vec3 vWorld;
      const vec2 PIECE = vec2(8.4, 4.9);
      void main() {
        vAt = clamp(mix(uPart.xy, uPart.zw, vec2(uv.x, 1.0 - uv.y)), vec2(0.0), PIECE);
        vec3 at = vec3(vAt.x - PIECE.x * 0.5, PIECE.y * 0.5 - vAt.y, 0.0);
        // Coming off the page, it lifts where it is already loose.
        float open = max(0.0, uRip - ((PIECE.x - vAt.x) + 0.8 * vAt.y));
        at.z += min(1.0, uBend) * pow(min(open, 9.0), 1.5) * 0.09 * step(uRip, 50.0);
        // A small piece of paper never hangs perfectly flat.
        at.z += (sin(vAt.x * 0.9 + 1.0) * 0.12 + sin(vAt.y * 1.4 + vAt.x * 0.5) * 0.08) * uBend * (1.0 - 0.8 * uPull);
        at.z += sin(vAt.y * 9.0 + sin(vAt.x * 0.7) * 1.4) * 0.007 * uPull;
        #ifdef PIECES
          for (int i = 0; i < ${RIPS}; i++) {
            // While a rip runs, its two sides swing apart above the place it has reached.
            vec2 q = vAt - uRips[i].xy;
            float down = dot(q, vec2(-uRips[i].w, uRips[i].z)) / 6.0 + 0.5;
            float gap = max(0.0, uTorn[i] * 1.25 - down);
            float s = gap * gap * uSides[i] * step(uTorn[i], 0.999);
            at.xy += vec2(uRips[i].z, -uRips[i].w) * s * 0.9;
            at.z += s * 0.7;
          }
        #endif
        vec4 world = modelMatrix * vec4(at, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${PAPER}
      ${INK}
      ${TORN}
      ${STOP}
      uniform float uFade, uShade, uSides[${RIPS}], uTorn[${RIPS}], uSeeds[${RIPS}];
      uniform vec4 uRips[${RIPS}];
      varying vec2 vAt;
      varying vec3 vWorld;
      void main() {
        vec2 sp = vAt;
        vec2 p = uPage - (PIECE - sp) * uScrap.x;
        float px = 0.75 * max(length(dFdx(sp)), length(dFdy(sp)));
        float edge = outside(sp);
        float white = 0.05 + 0.13 * smoothstep(0.35, 0.7, tex(sp * 0.05).r) + 0.05 * tex(sp * 0.07).b;
        float whole = 1.0;
        #ifdef PIECES
          for (int i = 0; i < ${RIPS}; i++) {
            if (uSides[i] == 0.0) continue;
            vec2 q = sp - uRips[i].xy;
            float t = dot(q, vec2(-uRips[i].w, uRips[i].z));
            float s = (dot(q, uRips[i].zw) + jag(t, uSeeds[i]) * 0.42) * uSides[i];
            float more = 0.03 + 0.13 * smoothstep(0.35, 0.7, tex(vec2(t * 0.1, 0.3 + float(i) * 0.13)).r);
            float mine = uSides[i] < 0.0 ? more : 0.035;
            float loose = smoothstep(0.0, 0.02, uTorn[i] * 1.25 - (t / 6.0 + 0.5));
            if (loose <= 0.0) whole *= smoothstep(-px, px, s + 0.03);
            else {
              float open = s + (uSides[i] < 0.0 ? more * 0.85 : 0.0) + 0.03 * (1.0 - loose);
              if (open < edge) { edge = open; white = mine * loose; }
            }
          }
        #endif
        vec2 rim = PIECE - sp;
        float alpha = smoothstep(-px, px, edge + wool(sp) - 0.012) * smoothstep(0.0, 2.0 * px, min(rim.x, rim.y)) * whole;
        if (alpha < 0.004) discard;
        float core = 1.0 - smoothstep(-0.012, 0.02, edge - white - (tex(sp * 0.3).g - 0.5) * 0.06);
        Sheet s = sheet(p);
        vec3 ink = written(inBox(toLine(p)), s.run);
        vec3 stop = blot(sp);
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        bool back = !gl_FrontFacing;
        if (n.z < 0.0) n = -n;
        n = normalize(n + vec3(-s.rise.x - stop.y, s.rise.y + stop.z, 0.0) * (back ? -0.6 : 1.0));
        vec3 c = back ? s.color * 0.97 : mix(mix(s.color, vec3(0.013, 0.016, 0.031), ink.x), vec3(0.006, 0.0065, 0.009), stop.x);
        c = mix(c, vec3(1.02, 1.01, 0.99) * (0.88 + 0.2 * tex(sp * 0.4).g), core);
        gl_FragColor = vec4(finish(lit(c, n, 18.0, 0.0) * uShade), 1.0) * alpha * uFade;
      }`,
  });
}

/** Writing made of light, in the dark: the quiet line after the fire, and the gold. */
export function lightMaterial(shared: Shared, map: DataTexture, ink: Ink, gold: boolean) {
  return new ShaderMaterial({
    ...LAID,
    defines: gold ? { GOLD: 1 } : {},
    uniforms: {
      uGrain: shared.uGrain,
      ...inkUniforms(map, ink, [0, 0, 1], 0),
      uShow: { value: 0 },
      uClock: { value: 0 },
      /** The ember that lights the quiet line, in the units of the writing. */
      uEmber: { value: new Vector3(0, 0, 1) },
      uHeat: { value: 0 },
      /** For the solid gold: where the eye is as the words see it, the lamp, and how the words are turned. */
      uEye: { value: new Vector3(0, 0, 9) },
      uLamp: { value: new Vector2() },
      uTurn: { value: new Matrix3() },
    },
    vertexShader: /* glsl */ `
      uniform vec4 uBox;
      varying vec2 vLine;
      varying vec3 vSolid;
      void main() {
        vLine = vec2(mix(uBox.x, uBox.z, uv.x), mix(uBox.w, uBox.y, uv.y));
        vSolid = vec3(vLine.x, -vLine.y, 0.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vSolid, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${INK}
      uniform sampler2D uGrain;
      uniform float uShow, uClock, uHeat;
      uniform vec3 uEmber;
      varying vec2 vLine;
      varying vec3 vSolid;
      #ifdef GOLD
        uniform vec3 uEye;
        uniform vec2 uLamp;
        uniform mat3 uTurn;
        /** Distance to the letters on their front, with y upwards. */
        float flat2(vec2 p) { return textureLod(uInk, inBox(vec2(p.x, -p.y)), 0.0).r; }
      #endif
      void main() {
        vec2 at = inBox(vLine);
        vec4 s = texture2D(uInk, at);
        float px = max(fwidth(vLine.x), fwidth(vLine.y));
        #ifdef GOLD
          // The words are solid: a ray goes through every pixel until it meets the gold.
          const float DEEP = 0.85, BEND = 0.06;
          vec3 way = normalize(vSolid - uEye);
          float gone = max(0.0, (0.05 - vSolid.z) / min(-0.05, way.z)), least = 9.0;
          vec3 p = vSolid;
          vec3 closest = vSolid;
          bool met = false;
          for (int i = 0; i < 44; i++) {
            float q = flat2(p.xy) - 0.02 + BEND;
            float h = abs(p.z + DEEP * 0.5) - DEEP * 0.5 + BEND;
            float off = min(max(q, h), 0.0) + length(max(vec2(q, h), 0.0)) - BEND;
            if (off < least) { least = off; closest = p; }
            if (off < 0.0025) { met = true; break; }
            p += way * max(0.004, off * 0.85);
            if (p.z < -DEEP - 0.1) break;
          }
          if (!met) p = closest;
          float body = met ? 1.0 : 1.0 - smoothstep(0.0, px * 1.4, least);
          // Which way the gold faces there, from a softened copy of the letter: smooth as poured metal.
          float mid = 0.0;
          vec2 slope = vec2(0.0);
          for (int i = -1; i <= 1; i++) {
            for (int j = -1; j <= 1; j++) {
              vec2 o = vec2(float(i), float(j));
              float w = exp(-dot(o, o) * 0.4);
              float r = flat2(p.xy + o * 0.045);
              mid += r * w;
              slope += o * r * w;
            }
          }
          mid /= 5.48;
          float q = mid - 0.02 + BEND, h = abs(p.z + DEEP * 0.5) - DEEP * 0.5 + BEND;
          vec3 n = vec3(normalize(slope + 1e-5) * max(q, 0.0), sign(p.z + DEEP * 0.5) * max(h, 0.0));
          n = normalize(uTurn * normalize(n + vec3(0.0, 0.0, 1e-4)));
          vec3 look = normalize(uTurn * way);
          vec3 back = reflect(look, n);
          // The room it stands in: warm below, one wide lamp above, one tall lamp that follows the pointer.
          float up = 0.5 + 0.5 * back.y;
          vec3 room = mix(vec3(0.16, 0.05, 0.008), vec3(0.95, 0.6, 0.2), smoothstep(0.15, 0.75, up));
          room += vec3(1.0, 0.72, 0.34) * smoothstep(0.45, 0.8, back.y) * smoothstep(-0.5, 0.5, back.z + 0.4) * 1.1;
          vec3 lamp = normalize(vec3(uLamp.x * 1.3 - 0.45, 0.35 + uLamp.y * 0.6, 0.85));
          float aim = max(0.0, dot(back, lamp));
          room += vec3(1.0, 0.84, 0.54) * (pow(aim, 22.0) * 1.5 + pow(aim, 4.0) * 0.28);
          float face = max(0.0, dot(n, -look));
          // The front is bright, the sides are deep amber: that is what makes the thickness easy to see.
          float front = smoothstep(0.55, 0.95, (n * uTurn).z);
          vec3 metal = mix(vec3(0.8, 0.4, 0.1), vec3(0.8, 0.56, 0.26), front) * room + mix(vec3(0.17, 0.052, 0.006), vec3(0.34, 0.17, 0.03), front) * (0.4 + 0.6 * face);
          // A band of light passes over it now and then, and the sides sink into their own shade.
          metal += vec3(1.0, 0.86, 0.55) * 0.5 * exp(-pow((p.x * 0.12 + p.y * 0.1 - mod(uClock * 0.35, 4.0) + 0.6) * 2.4, 2.0)) * (0.35 + 0.65 * face);
          metal *= mix(0.42, 1.0, smoothstep(-DEEP, -0.04, p.z));
          metal = mix(metal, vec3(1.0, 0.93, 0.76), uHeat * 0.9);
          float d = max(0.0, flat2(vSolid.xy) - 0.02);
          float glow = exp(-d * 3.4) * 0.42 + exp(-d * 11.0) * 0.4;
          vec2 rim = min(vLine - uBox.xy, uBox.zw - vLine);
          glow *= smoothstep(0.0, 0.9, min(rim.x, rim.y));
          vec3 halo = vec3(1.0, 0.44, 0.09) * glow * (0.75 + 1.1 * uHeat + 0.12 * sin(uClock * 2.1));
          vec3 color = mix(halo, metal, body);
          gl_FragColor = vec4(color * uShow, body * uShow);
        #else
          // The light of one ember, so it is brighter near it.
          float here = (1.0 - smoothstep(-px, px, s.r)) * smoothstep(0.0, 0.05, uTime - s.g);
          float fresh = exp(-max(0.0, uTime - s.g) * 1.4);
          float near = 1.0 / (1.0 + dot(vLine - uEmber.xy, vLine - uEmber.xy) * 0.012);
          vec3 color = mix(vec3(0.86, 0.72, 0.56), vec3(1.0, 0.6, 0.24), fresh) * (0.42 + 0.6 * near) * (0.88 + 0.12 * texture2D(uGrain, vLine * 0.5).b);
          float halo = exp(-max(0.0, s.r) * 7.0) * 0.12 * smoothstep(0.0, 0.05, uTime - s.g);
          gl_FragColor = vec4((color * here + vec3(1.0, 0.5, 0.2) * halo) * uShow, here * uShow);
        #endif
      }`,
  });
}

/** Everything that burns, flies or glows as a point: embers of the page and sparks of the gold. */
export function sparkMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uFly: { value: 0 }, uHeight: { value: 900 }, uKind: { value: 0 }, uShow: { value: 1 }, uSpan: { value: new Vector2(1, 1) }, uClock: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float uFly, uHeight, uKind, uShow, uClock;
      uniform vec2 uSpan;
      varying vec3 vColor;
      void main() {
        vec3 at = position;
        float light = 0.0, size = 0.0;
        if (uKind < 0.5) {
          // Embers rise from wherever the fire is, and turn as they go.
          float t = clamp((uFly - seed.x * 0.72) / 0.42, 0.0, 1.0);
          at.x += (seed.y - 0.5) * 9.0 * t + sin(t * 9.0 + seed.z * 40.0) * 0.5;
          at.y += t * (4.0 + 9.0 * seed.z);
          at.z += t * t * 14.0 * seed.w;
          light = step(0.001, t) * (1.0 - t) * (0.55 + 0.45 * sin(uClock * 9.0 + seed.w * 60.0));
          size = 0.05 + 0.11 * seed.y * seed.y;
        } else {
          // The gold comes apart into sparks, and they go ahead to show the way.
          float t = max(0.0, uFly - seed.x * 0.25);
          vec3 burst = vec3(seed.y - 0.5, seed.z - 0.5, seed.w - 0.2) * vec3(7.0, 5.0, 9.0);
          at += burst * t * (1.6 - 0.6 * t);
          at = mix(at, vec3(-uSpan.x * 0.12 + (seed.y - 0.5) * 3.0, uSpan.y * 0.12 + (seed.z - 0.5) * 2.0, -60.0), smoothstep(0.35, 1.25, t) * 0.9);
          light = smoothstep(0.0, 0.03, uFly) * (1.0 - smoothstep(0.75, 1.15, t)) * (0.6 + 0.4 * sin(uClock * 12.0 + seed.w * 90.0));
          size = 0.05 + 0.1 * seed.w * seed.w;
        }
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(uHeight * size * 3.0 / max(0.3, -view.z), 1.0, uHeight * 0.06);
        if (light < 0.004 || view.z > -0.4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vColor = mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.82, 0.5), uKind * 0.6 + 0.4 * seed.z) * light * uShow * 1.5;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor * exp(-r * r * 4.0) * (1.0 - smoothstep(0.75, 1.0, r)), 1.0);
      }`,
  });
}

/** The dark round the page: a few far stars and the breath of warmth of the ember, so it is never just black. */
export function darkMaterial() {
  return new ShaderMaterial({
    ...LAID,
    uniforms: { uShow: { value: 0 }, uEmber: { value: new Vector4(0.5, 0.5, 0, 1) }, uClock: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uShow, uClock, uAspect;
      uniform vec4 uEmber;
      varying vec2 vUv;
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      void main() {
        vec2 p = vUv * vec2(uAspect, 1.0);
        vec3 color = vec3(0.012, 0.011, 0.02) + vec3(0.02, 0.012, 0.03) * exp(-dot(p - vec2(uAspect * 0.62, 0.6), p - vec2(uAspect * 0.62, 0.6)) * 3.0);
        vec2 cell = floor(p * 26.0), f = fract(p * 26.0) - 0.5;
        float h = hash(cell);
        float star = exp(-dot(f - (vec2(hash(cell + 7.0), hash(cell + 13.0)) - 0.5) * 0.7, f - (vec2(hash(cell + 7.0), hash(cell + 13.0)) - 0.5) * 0.7) * 900.0);
        color += vec3(0.7, 0.78, 1.0) * star * step(0.82, h) * (0.25 + 0.5 * hash(cell + 3.0));
        // The ember.
        vec2 e = p - uEmber.xy * vec2(uAspect, 1.0);
        float r = length(e) / uEmber.w;
        float beat = 0.86 + 0.09 * sin(uClock * 2.3) + 0.05 * sin(uClock * 7.1);
        color += (vec3(1.0, 0.62, 0.28) * exp(-r * r * 9000.0) * 1.6 + vec3(1.0, 0.32, 0.07) * (exp(-r * 42.0) * 0.55 + exp(-r * 9.0) * 0.1)) * uEmber.z * beat;
        gl_FragColor = vec4(color, 1.0) * uShow;
      }`,
  });
}
