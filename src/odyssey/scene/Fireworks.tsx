import { useCallback, useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, ShaderMaterial, Vector3 } from "three";
import { HAND } from "../hand/letters";
import { journey, prologueAt } from "../progress";
import { paper } from "../sound";
import { set } from "./Eruption";
import { CALM, LITE, quality } from "./quality";
import { useTick } from "./stone";

/** The light of the newest burst, as it falls on the title. */
export const blaze = { value: new Color(0, 0, 0) };

const POOL = LITE ? 6500 : 15000;
const STARS = LITE ? 74 : 120;
/** Points behind every star that make its streak. */
const TAIL = LITE ? 5 : 8;
const WORDS = ["Happy", "New", "Year"];
const DOTS = LITE ? 1500 : 2600;
/** Seconds from one message to the next. */
const ROUND = 21;

const PAINT = ["#ffc46b", "#ff7a59", "#ff5f8d", "#b79bff", "#7fd4ff", "#ffe9c4", "#8ff0b4"].map((c) => new Color(c));
const GOLD = new Color("#ffbe62");

const any = (from: number, to: number) => from + Math.random() * (to - from);

const LIGHT = /* glsl */ `
  varying vec4 vTint;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float core = exp(-r * r * 9.0);
    float halo = exp(-r * r * 2.6) * 0.3 * (1.0 - smoothstep(0.7, 1.0, r));
    float light = (core + halo) * vTint.a;
    // Bright enough to stand out before the evening sky as well as the dark one.
    gl_FragColor = vec4((vTint.rgb + core * 0.14) * light * 2.2, min(1.0, light * 0.8));
  }`;

/** Shells that climb, burst and rain down. Everything about a spark is written once, when its shell leaves. */
function shells() {
  const field = new BufferGeometry();
  const make = (n: number, fill = 0) => new BufferAttribute(new Float32Array(POOL * n).fill(fill), n).setUsage(DynamicDrawUsage);
  const all = { from: make(4, -999), push: make(4), tint: make(4), look: make(3) };
  field.setAttribute("position", new BufferAttribute(new Float32Array(POOL * 3), 3));
  for (const [name, a] of Object.entries(all)) field.setAttribute(name, a);
  const sparks = new ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uHeight: { value: 900 } },
    vertexShader: /* glsl */ `
      // from: where and when. push: the throw and how long it burns. tint: colour and how far behind the star.
      // look: size, kind (0 star, 1 climbing shell, 2 flash), how long the air lets it run.
      attribute vec4 from, push, tint;
      attribute vec3 look;
      uniform float uTime, uShow, uHeight;
      varying vec4 vTint;
      void main() {
        float age = uTime - from.w - tint.a;
        float k = age / push.w;
        vec3 at = from.xyz;
        float light;
        if (look.y > 1.5) {
          light = (1.0 - k) * (1.0 - k) * 0.5;
        } else if (look.y > 0.5) {
          at += push.xyz * k * (2.0 - k);
          at.x += sin(age * 9.0 + from.x) * 0.25 * k;
          light = (0.75 - 0.35 * k) * (1.0 - tint.a / 0.42);
        } else {
          float slowed = look.z * (1.0 - exp(-age / look.z));
          at += push.xyz * slowed;
          at.y -= 6.5 * look.z * (age - slowed);
          light = pow(max(0.0, 1.0 - k), 1.25) * (1.0 - tint.a / 0.46);
          // The last of it crackles.
          float own = fract(sin(dot(push.xyz, vec3(12.98, 78.23, 37.71))) * 43758.5);
          light *= mix(1.0, 0.45 + 0.9 * step(0.45, fract(own * 9.0 + age * (5.0 + own * 5.0))), smoothstep(0.5, 0.8, k));
        }
        vec4 view = viewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(uHeight * look.x * 1.07 / max(1.0, -view.z) * (1.0 - tint.a), 1.6, uHeight * 0.55);
        float white = look.y > 0.5 ? 0.0 : exp(-age * 7.0);
        // Sparks go out on the water.
        vTint = vec4(mix(tint.rgb, vec3(1.0, 0.95, 0.86), white * 0.8), light * uShow * step(0.0, age) * step(k, 1.0) * smoothstep(0.0, 1.0, at.y));
        if (vTint.a < 0.012) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: LIGHT,
  });
  let next = 0;
  let first = -1;
  let count = 0;
  const spark = (x: number, y: number, z: number, when: number, vx: number, vy: number, vz: number, life: number, c: Color, lag: number, size: number, kind: number, hold: number) => {
    all.from.setXYZW(next, x, y, z, when);
    all.push.setXYZW(next, vx, vy, vz, life);
    all.tint.setXYZW(next, c.r, c.g, c.b, lag);
    all.look.setXYZ(next, size, kind, hold);
    if (first < 0) first = next;
    count++;
    next = (next + 1) % POOL;
  };
  return {
    field,
    sparks,
    /** A shell that bursts there after a while. Returns when. */
    launch(x: number, y: number, z: number, t: number, large = 1, paint?: Color) {
      const climb = 0.95 + Math.random() * 0.25;
      const foot = x * 0.86 + any(-4, 4);
      for (let i = 0; i < 44; i++) spark(foot, 0.5, z, t, x - foot, y - 0.5, 0, climb, GOLD, (i / 44) * 0.4, 1.3, 1, 1);
      const when = t + climb;
      const kind = Math.random();
      const c = paint ?? PAINT[Math.floor(Math.random() * PAINT.length)] ?? GOLD;
      const other = Math.random() < 0.45 ? (PAINT[Math.floor(Math.random() * PAINT.length)] ?? c) : c;
      spark(x, y, z, when, 0, 0, 0, 0.42, c, 0, 34 * large, 2, 1);
      const [tilt, turn] = [any(-0.7, 0.7), any(0, 3)];
      const willow = kind > 0.78;
      for (let i = 0; i < STARS; i++) {
        let [dx, dy, dz] = [0, 0, 0];
        const ring = kind < 0.2 && i > STARS * 0.45;
        if (ring) {
          const a = (i / STARS) * 40;
          [dx, dy, dz] = [Math.cos(a), Math.sin(a) * Math.sin(tilt), Math.sin(a) * Math.cos(tilt)];
          [dx, dy] = [dx * Math.cos(turn * 0.3) - dy * Math.sin(turn * 0.3), dx * Math.sin(turn * 0.3) + dy * Math.cos(turn * 0.3)];
        } else {
          // Even all round, like the stars packed inside a shell.
          dy = 1 - (2 * (i + 0.5)) / STARS;
          const flat = Math.sqrt(1 - dy * dy);
          [dx, dz] = [Math.cos(i * 2.39996 + turn) * flat, Math.sin(i * 2.39996 + turn) * flat];
        }
        const inner = !ring && (kind < 0.2 || i % 3 === 0);
        const fast = (willow ? 21 : ring ? 34 : inner ? 17 : 31) * large * any(0.9, 1.1);
        const life = willow ? any(2.5, 3.4) : any(1.5, 2.3);
        for (let k = 0; k < TAIL; k++) spark(x, y, z, when, dx * fast, dy * fast, dz * fast, life, willow ? GOLD : inner ? other : c, (k / TAIL) * (willow ? 0.4 : 0.24), 1.25, 0, willow ? 0.95 : 0.62);
      }
      return { when, c, large };
    },
    /** Sends only what is new to the graphics card. Ranges stay noted until they have really been sent. */
    send() {
      if (first < 0) return;
      for (const a of Object.values(all)) {
        const n = a.itemSize;
        if (count >= POOL) a.addUpdateRange(0, POOL * n);
        else {
          a.addUpdateRange(first * n, Math.min(count, POOL - first) * n);
          if (first + count > POOL) a.addUpdateRange(0, (first + count - POOL) * n);
        }
        a.needsUpdate = true;
      }
      first = -1;
      count = 0;
    },
  };
}

/** The wish, written with sparks along the strokes of the same pen as the rest of the handwriting. */
function wish() {
  const lines: { x: number; y: number; word: number }[][] = [];
  const middle: number[] = [];
  let pen = 0;
  WORDS.forEach((word, n) => {
    const start = pen;
    for (const c of word) {
      const glyph = HAND[c];
      if (!glyph) continue;
      for (const s of glyph.s) {
        const line: { x: number; y: number; word: number }[] = [];
        for (let i = 0; i < s.length; i += 3) line.push({ x: pen + (s[i] ?? 0), y: -(s[i + 1] ?? 0), word: n });
        lines.push(line);
      }
      pen += glyph.w;
    }
    middle.push((start + pen) / 2);
    pen += 46;
  });
  const wide = pen - 46;
  const long = lines.reduce((sum, l) => sum + l.reduce((far, b, i) => far + (i ? Math.hypot(b.x - (l[i - 1]?.x ?? 0), b.y - (l[i - 1]?.y ?? 0)) : 0), 0), 0);
  const goal: number[] = [];
  const seed: number[] = [];
  const step = long / DOTS;
  for (const l of lines) {
    let left = 0;
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]];
      if (!a || !b) continue;
      const far = Math.hypot(b.x - a.x, b.y - a.y);
      while (left < far) {
        const k = left / far;
        // One unit is the whole width.
        goal.push((a.x + (b.x - a.x) * k + any(-1.4, 1.4) - wide / 2) / wide, (a.y + (b.y - a.y) * k + any(-1.4, 1.4) - 50) / wide, ((middle[b.word] ?? 0) - wide / 2) / wide);
        seed.push(Math.random(), Math.random(), b.word);
        left += step;
      }
      left -= far;
    }
  }
  const field = new BufferGeometry();
  field.setAttribute("position", new BufferAttribute(new Float32Array(goal), 3));
  field.setAttribute("seed", new BufferAttribute(new Float32Array(seed), 3));
  const sparks = new ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uWord: { value: -1 }, uShow: { value: 0 }, uHeight: { value: 900 }, uWide: { value: 50 } },
    vertexShader: /* glsl */ `
      attribute vec3 seed;
      uniform float uTime, uWord, uShow, uHeight, uWide;
      varying vec4 vTint;
      void main() {
        float age = uWord - seed.z * 0.5;
        // Out of the middle of its burst, and into its place in the word.
        float there = 1.0 - exp(-age * (2.6 + seed.x * 1.6));
        vec2 at = mix(vec2(position.z, 0.02), position.xy, there);
        at += vec2(cos(seed.x * 60.0), sin(seed.x * 60.0)) * 0.05 * seed.y * there * (1.0 - there);
        at *= uWide;
        // After a while they let go, one by one.
        float loose = max(0.0, age - 5.2 - seed.y * 1.6);
        at.y -= loose * loose * 2.6;
        at.x += loose * (seed.x - 0.5) * 2.2;
        vec4 view = modelViewMatrix * vec4(at, 0.0, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(uHeight * uWide * 0.0132 * mix(0.75, 1.35, seed.y) * 1.07 / max(1.0, -view.z), 2.4, 40.0);
        float light = step(0.0, age) * (1.0 - smoothstep(0.0, 1.5, loose)) * (0.74 + 0.26 * sin(uTime * (3.0 + seed.x * 6.0) + seed.y * 60.0));
        vec3 gold = mix(vec3(1.0, 0.5, 0.14), vec3(1.0, 0.72, 0.36), seed.x);
        vTint = vec4(mix(gold, vec3(1.0, 0.96, 0.9), exp(-age * 1.6) * 0.8), light * uShow * 0.62);
        if (vTint.a < 0.012) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: LIGHT,
  });
  return { field, sparks };
}

const ray = new Vector3();

/** New Year over the sea at the opening. A click or a tap in the sky sends up one more. */
export function Fireworks() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera);
  const parts = useMemo(() => ({ ...shells(), wish: wish() }), []);
  useEffect(
    () => () => {
      parts.field.dispose();
      parts.sparks.dispose();
      parts.wish.field.dispose();
      parts.wish.sparks.dispose();
      blaze.value.setRGB(0, 0, 0);
    },
    [parts],
  );
  const state = useRef({ t: 0, next: 1.2, round: 0.4, word: 99, climbing: [] as { when: number; c: Color; large: number }[] });
  const asked = useRef<{ x: number; y: number }[]>([]);
  const last = useRef(0);
  useEffect(() => {
    if (CALM) return;
    const click = (e: MouseEvent) => {
      const on = e.target as Element | null;
      if (on?.closest("a, button, input, textarea, select, label, form, dialog, [role=dialog], nav")) return;
      if (journey.current > prologueAt(0.5) || e.timeStamp - last.current < 340) return;
      last.current = e.timeStamp;
      asked.current.push({ x: (e.clientX / window.innerWidth) * 2 - 1, y: 1 - (e.clientY / window.innerHeight) * 2 });
    };
    window.addEventListener("click", click);
    return () => window.removeEventListener("click", click);
  }, []);

  const tall = size.height > size.width;
  // The wish fits over the title on every screen.
  const wide = Math.min(58, (size.width / size.height) * 98);
  useTick(
    useCallback(
      (_: number, delta: number) => {
        const s = state.current;
        const [start, end] = [prologueAt(0.5), prologueAt(0.9)];
        const show = 1 - Math.min(1, Math.max(0, (journey.current - start) / (end - start)));
        parts.field.setDrawRange(0, show > 0 && !CALM ? POOL : 0);
        parts.wish.field.setDrawRange(0, show > 0 ? Infinity : 0);
        blaze.value.multiplyScalar(Math.exp(-delta * 4.2));
        if (show <= 0) return;
        s.t += delta;
        s.word += delta;
        const send = (x: number, y: number, z: number, large = 1, paint?: Color) => s.climbing.push(parts.launch(x, y, z, s.t, large, paint));
        if (!CALM && show > 0.6) {
          s.round -= delta;
          if (s.round <= 0) {
            // Three shells side by side, one for every word.
            s.round = ROUND;
            s.next = 1.9;
            s.word = -1.1;
            [-0.32, 0.05, 0.33].forEach((x) => send(x * wide, tall ? 46 : 39, -42, 0.55, GOLD));
          }
          s.next -= delta;
          if (s.next <= 0) {
            s.next = any(0.42, 0.95) * (quality.step.dust < 0.5 ? 1.5 : 1);
            const side = Math.random() < 0.5 ? -1 : 1;
            const far = any(-105, -55);
            const deep = 44 - far;
            const edge = (size.width / size.height) * 0.45;
            // While the wish is up they stay beside it. Afterwards the whole sky is theirs.
            const busy = s.word < 6.5 && !tall;
            const over = busy ? any(0.56, 0.9) : any(0, 0.92);
            send(side * over * edge * deep, 2 + deep * (tall ? any(0.34, 0.66) : any(over < 0.55 ? 0.36 : 0.24, 0.44)), far, any(0.8, 1.45) * (tall ? 0.7 : 1));
          }
          for (const a of asked.current) {
            ray.set(a.x, a.y, 0.5).unproject(camera).sub(camera.position);
            const k = (-70 - camera.position.z) / ray.z;
            send(camera.position.x + ray.x * k, Math.max(12, camera.position.y + ray.y * k), -70, tall ? 0.75 : 1.05);
          }
        }
        asked.current.length = 0;
        for (const shell of [...s.climbing]) {
          if (shell.when > s.t) continue;
          s.climbing.splice(s.climbing.indexOf(shell), 1);
          blaze.value.lerp(shell.c, 0.75 * Math.min(1, shell.large));
          // Far away over the water, and only if the sound is on.
          paper.tone(any(58, 74), 1.5, 0.3 * shell.large, 0.012, 32);
          paper.burst(0.7, 0.13 * shell.large, 420, 70, 0.5);
        }
        parts.send();
        const high = size.height * gl.getPixelRatio();
        set(parts.sparks, { uTime: s.t, uShow: show, uHeight: high });
        set(parts.wish.sparks, { uTime: CALM ? 0 : s.t, uWord: CALM ? 4 : s.word, uShow: show, uHeight: high, uWide: wide });
      },
      [camera, gl, parts, size, tall, wide],
    ),
  );
  return (
    <>
      <points geometry={parts.field} material={parts.sparks} frustumCulled={false} />
      <points geometry={parts.wish.field} material={parts.wish.sparks} position={[0, tall ? 43 : 37, -40]} frustumCulled={false} />
    </>
  );
}
