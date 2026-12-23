/**
 * How the sheet of paper is made, before it is ever shown: noise, fibres, printed lines and tear
 * stains. Everything is measured in lines of the ruled page (about 8 mm). */
export const NOISE = /* glsl */ `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    // f comes from i, so a point right on the grid can never end up in two squares at once.
    vec2 i = floor(p), f = clamp(p - i, 0.0, 1.0);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float sum = 0.0, size = 0.5;
    for (int i = 0; i < 6; i++) {
      sum += noise(p) * size;
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3;
      size *= 0.5;
    }
    return sum;
  }
  // Single fibres: long thin threads in every direction, pressed into each other.
  float threads(vec2 p) {
    float sum = 0.0;
    for (int i = 0; i < 7; i++) {
      float a = float(i) * 0.897 + 0.3;
      vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
      q.y += (noise(q * vec2(0.6, 0.6) + float(i) * 9.0) - 0.5) * 1.3;
      float n = noise(q * vec2(1.1, 13.0) + float(i) * 31.7);
      sum += smoothstep(0.7, 0.97, n) * (0.55 + 0.45 * noise(q * 2.0 + float(i)));
    }
    return sum;
  }`;

/**
 * One tear on paper. x: how damp it still is inside, y: the dried rim, z: how much the ink has run,
 * w: how far the paper has swollen.
 */
const STAIN = /* glsl */ `
  vec4 tear(vec2 p, vec2 at, float r, float seed, float dry) {
    vec2 q = p - at;
    if (dot(q, q) > r * r * 7.0) return vec4(0.0);
    // The water creeps along the fibres, so no side of it is like another.
    vec2 w = p + seed * 13.7;
    q += (vec2(fbm(w * 0.9 / r), fbm(w * 0.9 / r + 40.0)) - 0.5) * r * 1.15;
    q += (vec2(fbm(w * 3.6 / r), fbm(w * 3.6 / r + 70.0)) - 0.5) * r * 0.34;
    q += (vec2(noise(w * 26.0), noise(w * 26.0 + 9.0)) - 0.5) * 0.035;
    float d = length(q * vec2(1.0, 0.86 + 0.3 * hash(vec2(seed, 2.0)))) / r;
    float soft = mix(0.05, 0.26, smoothstep(0.3, 0.7, noise(w * 1.7 / r + 5.0)));
    float body = 1.0 - smoothstep(1.0 - soft, 1.0 + soft * 0.4, d);
    // What the water carried is left behind where it stopped, but only here and there.
    float patchy = smoothstep(0.36, 0.72, fbm(w * 2.3 / r + 21.0));
    float fine = 0.5 + 0.5 * noise(w * 17.0);
    float rim = exp(-pow((d - 1.0) / 0.022, 2.0)) * patchy * fine;
    rim += exp(-pow((d - 0.985) / 0.07, 2.0)) * 0.22 * (0.4 + patchy);
    rim += exp(-pow((d - 0.79) / 0.018, 2.0)) * 0.3 * smoothstep(0.52, 0.75, fbm(w * 1.9 / r + 55.0)) * fine;
    float damp = body * (0.62 + 0.38 * fbm(w * 1.4 / r + 3.0)) * mix(1.0, 0.62, dry);
    // The swelling is soft and wide, and knows nothing of the crisp edge.
    vec2 calm = (p - at) / r + (vec2(noise(w * 0.8 / r), noise(w * 0.8 / r + 40.0)) - 0.5) * 0.9;
    float far = dot(calm, calm);
    return vec4(damp, rim * dry, body, exp(-far * 0.6) * (1.0 - smoothstep(2.0, 5.5, far)));
  }`;

const COMMON = /* glsl */ `
  varying vec2 vAt;
  uniform vec4 uTears[TEARS];
  ${NOISE}
  ${STAIN}
  /** The four values of all tears together, and when the water gets to this spot (0..1). */
  vec4 tears(vec2 p, out float when) {
    vec4 all = vec4(0.0);
    when = 1.0;
    for (int i = 0; i < TEARS; i++) {
      vec2 q = p - uTears[i].xy;
      float r = uTears[i].z;
      if (dot(q, q) > r * r * 7.0) continue;
      vec4 one = tear(p, uTears[i].xy, r, float(i) + 3.0, 0.8);
      all = vec4(1.0 - (1.0 - all.x) * (1.0 - one.x), max(all.y, one.y), max(all.z, one.z), max(all.w, one.w));
      when = min(when, uTears[i].w + 0.07 * length(q) / r);
    }
    return all;
  }`;

/** The colour of the clean paper with its lines (as a square root, so 8 bits are enough), and when a tear reaches it. */
export const COLOUR = /* glsl */ `
  uniform float uMargin;
  ${COMMON}
  void main() {
    vec2 p = vAt;
    float when;
    vec4 wet = tears(p, when);
    float cloud = fbm(p * 0.8) * 0.6 + fbm(p * 3.1 + 8.0) * 0.4;
    float grain = noise(p * 95.0) * 0.5 + noise(p * 190.0) * 0.5;
    vec3 c = vec3(0.905, 0.882, 0.822) * (0.955 + 0.075 * cloud) * (0.975 + 0.05 * grain);
    c *= 1.0 + 0.012 * threads(p * 5.5);
    // A few darker specks and hairs from the pulp.
    c *= 1.0 - 0.2 * smoothstep(0.972, 0.99, noise(p * 21.0 + 3.0)) * noise(p * 60.0);
    float worn = 0.72 + 0.28 * noise(p * vec2(30.0, 60.0)) - 0.12 * noise(p * 5.0);
    float off = abs(fract(p.y + 0.5 + (noise(vec2(p.x * 0.4, floor(p.y))) - 0.5) * 0.012) - 0.5);
    // Where a tear fell, the printed lines have run into the paper and gone pale.
    float run = wet.z * (0.6 + 0.4 * noise(p * 6.0));
    float rule = (1.0 - smoothstep(0.0135, 0.02 + 0.06 * run, off)) * worn * mix(1.0, 0.42, run);
    c = mix(c, c * mix(vec3(0.63, 0.7, 0.8), vec3(0.76, 0.76, 0.755), run), rule);
    float side = abs(p.x - uMargin + (noise(vec2(p.y * 0.4, 3.0)) - 0.5) * 0.012);
    c = mix(c, c * vec3(0.87, 0.55, 0.53), (1.0 - smoothstep(0.0135, 0.02 + 0.06 * run, side)) * worn * mix(1.0, 0.5, run));
    gl_FragColor = vec4(sqrt(c), when);
  }`;

/** What the tears add: how damp, the dried rim, how far ink runs, how much it shines. */
export const WET = /* glsl */ `
  ${COMMON}
  void main() {
    float when;
    vec4 wet = tears(vAt, when);
    gl_FragColor = vec4(wet.xyz, wet.x * (0.35 + 0.65 * fbm(vAt * 1.6 + 2.0)));
  }`;

/** How steeply the paper rises: x and y when clean, z and w what the swelling adds. */
export const RELIEF = /* glsl */ `
  uniform float uStep;
  ${COMMON}
  float plain(vec2 p) {
    // The tooth of the paper, and the slow waves of a sheet that has been carried around.
    float h = threads(p * 5.5) * 0.00042 + noise(p * 46.0) * 0.00055 + noise(p * 97.0) * 0.00035;
    return h + (noise(p * 0.21 + 4.0) - 0.5) * 0.24 + (noise(p * 0.63 + 9.0) - 0.5) * 0.045;
  }
  float swollen(vec2 p) {
    float when;
    vec4 wet = tears(p, when);
    if (wet.w <= 0.0) return 0.0;
    // Paper swells where it was wet and dries in soft crooked folds that run out past the stain.
    vec2 q = p + (vec2(noise(p * 0.7), noise(p * 0.7 + 30.0)) - 0.5) * 1.5;
    float fold = 0.0;
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 0.83 + 0.4;
      vec2 r = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
      float wave = noise(r * vec2(0.5, 1.55) + float(i) * 11.0) - 0.5;
      // Rounded on top with a tighter crease here and there, as paper does.
      fold += (sqrt(wave * wave + 0.0035) * 1.5 + wave * 0.5) / (1.0 + float(i) * 0.35);
    }
    return wet.w * (fold * 0.088 + (noise(p * 3.3 + 12.0) - 0.5) * 0.013) + wet.y * 0.0016;
  }
  void main() {
    vec2 a = vAt + vec2(uStep, 0.0), b = vAt + vec2(0.0, uStep);
    gl_FragColor = vec4(
      (vec2(plain(a), plain(b)) - plain(vAt)) / uStep,
      (vec2(swollen(a), swollen(b)) - swollen(vAt)) / uStep);
  }`;

/** Soft noise in four sizes, that repeats at its edges, for everything that moves. */
export const GRAIN = /* glsl */ `
  varying vec2 vAt;
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float tile(vec2 p, float n) {
    vec2 i = floor(p), f = clamp(p - i, 0.0, 1.0);
    f = f * f * (3.0 - 2.0 * f);
    vec2 a = mod(i, n), b = mod(i + 1.0, n);
    return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
  }
  float layers(vec2 p, float n) {
    float sum = 0.0, size = 0.5;
    for (int i = 0; i < 5; i++) { sum += tile(p * n, n) * size; n *= 2.0; size *= 0.5; }
    return sum;
  }
  void main() {
    // Long fibres across one another for the wool of torn paper.
    float wool = smoothstep(0.62, 0.95, tile(vAt * vec2(12.0, 96.0), 96.0)) + smoothstep(0.62, 0.95, tile(vAt.yx * vec2(12.0, 96.0) + 7.0, 96.0));
    gl_FragColor = vec4(layers(vAt, 4.0), layers(vAt + 0.31, 12.0), tile(vAt * 128.0, 128.0), min(1.0, wool));
  }`;
