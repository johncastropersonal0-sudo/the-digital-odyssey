/** Noise, paper and tear stains. Everything is measured in lines of the ruled page (about 8 mm). */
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
  uniform vec4 uTears[TEARS];
  ${NOISE}
  ${STAIN}
  vec4 tears(vec2 p) {
    vec4 all = vec4(0.0);
    for (int i = 0; i < TEARS; i++) {
      // Fresh ones are still wet, older ones have dried.
      float dry = fract(uTears[i].w);
      vec4 one = tear(p, uTears[i].xy, uTears[i].z, floor(uTears[i].w), dry);
      all = vec4(1.0 - (1.0 - all.x) * (1.0 - one.x), max(all.y, one.y), max(all.z, one.z), max(all.w, one.w));
    }
    return all;
  }`;

/** First picture: the colour of the paper with its lines, and in alpha how rough it is. */
export const COLOUR = /* glsl */ `
  varying vec2 vAt;
  uniform float uMargin;
  ${COMMON}
  void main() {
    vec2 p = vAt;
    vec4 wet = tears(p);
    float cloud = fbm(p * 0.8) * 0.6 + fbm(p * 3.1 + 8.0) * 0.4;
    float grain = noise(p * 95.0) * 0.5 + noise(p * 190.0) * 0.5;
    vec3 c = vec3(0.905, 0.882, 0.822) * (0.955 + 0.075 * cloud) * (0.975 + 0.05 * grain);
    float thread = threads(p * 5.5);
    c *= 1.0 + 0.012 * thread;
    // A few darker specks and hairs from the pulp.
    c *= 1.0 - 0.2 * smoothstep(0.972, 0.99, noise(p * 21.0 + 3.0)) * noise(p * 60.0);
    // The printed lines. Where it got wet they have run into the paper too, and gone grey.
    float run = wet.z * (0.6 + 0.4 * noise(p * 6.0));
    float worn = 0.72 + 0.28 * noise(p * vec2(30.0, 60.0)) - 0.12 * noise(p * 5.0);
    float off = abs(fract(p.y + 0.5 + (noise(vec2(p.x * 0.4, floor(p.y))) - 0.5) * 0.012) - 0.5);
    float thin = 0.0135, wide = mix(0.006, 0.07, run);
    float rule = (1.0 - smoothstep(thin, thin + wide, off)) * worn * mix(1.0, 0.42, run);
    c = mix(c, c * mix(vec3(0.63, 0.7, 0.8), vec3(0.76, 0.76, 0.755), run), rule);
    float side = abs(p.x - uMargin + (noise(vec2(p.y * 0.4, 3.0)) - 0.5) * 0.012);
    c = mix(c, c * vec3(0.87, 0.55, 0.53), (1.0 - smoothstep(thin, thin + wide, side)) * worn * mix(1.0, 0.5, run));
    // Damp paper is a little darker and warmer. The rim is only a breath of brown.
    c *= mix(vec3(1.0), vec3(0.85, 0.79, 0.69), wet.x);
    c *= mix(vec3(1.0), vec3(0.7, 0.6, 0.47), min(1.0, wet.y * 0.8));
    gl_FragColor = vec4(c, 1.0);
  }`;

/** Second picture: x and y how steeply the paper rises, z how far ink runs there, w how wet it still shines. */
export const RELIEF = /* glsl */ `
  varying vec2 vAt;
  uniform float uStep;
  ${COMMON}
  float high(vec2 p, vec4 wet) {
    // The tooth of the paper, and the slow waves of a sheet that has been carried around.
    float h = threads(p * 5.5) * 0.00042 + noise(p * 46.0) * 0.00055 + noise(p * 97.0) * 0.00035;
    h += (noise(p * 0.21 + 4.0) - 0.5) * 0.24 + (noise(p * 0.63 + 9.0) - 0.5) * 0.045;
    // Paper swells where it was wet and dries in soft crooked folds that run out past the stain.
    float swell = wet.w;
    vec2 q = p + (vec2(noise(p * 0.7), noise(p * 0.7 + 30.0)) - 0.5) * 1.5;
    float fold = 0.0;
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 0.83 + 0.4;
      vec2 r = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
      float wave = noise(r * vec2(0.5, 1.55) + float(i) * 11.0) - 0.5;
      // Rounded on top with a tighter crease here and there, as paper does.
      fold += (sqrt(wave * wave + 0.0035) * 1.5 + wave * 0.5) / (1.0 + float(i) * 0.35);
    }
    h += swell * (fold * 0.088 + (noise(p * 3.3 + 12.0) - 0.5) * 0.013);
    h += wet.y * 0.0016;
    return h;
  }
  void main() {
    vec2 p = vAt;
    vec4 wet = tears(p);
    float h = high(p, wet);
    vec2 a = p + vec2(uStep, 0.0), b = p + vec2(0.0, uStep);
    vec2 rise = (vec2(high(a, tears(a)), high(b, tears(b))) - h) / uStep;
    gl_FragColor = vec4(rise, wet.z, wet.x * (0.35 + 0.65 * fbm(p * 1.6 + 2.0)));
  }`;
