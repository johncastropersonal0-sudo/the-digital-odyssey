import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  LatheGeometry,
  Matrix4,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type Group,
  type Mesh,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PROJECTS } from "../content";
import { journey } from "../journey";
import { set } from "./Eruption";
import { glow, splash } from "./glow";
import { CALM, LITE } from "./quality";
import { useTick } from "./stone";
import { smooth } from "./track";
import { breach, REACH, screen } from "./Wall";

/** Simple shapes, each painted one colour and put in its place, melted into one. */
function build() {
  const list: BufferGeometry[] = [];
  const m = new Matrix4();
  const c = new Color();
  const put = (
    g: BufferGeometry,
    color: string,
    at: [number, number, number] = [0, 0, 0],
    turn: [number, number, number] = [0, 0, 0],
    size: [number, number, number] = [1, 1, 1],
  ) => {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.scale(...size);
    flat.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]);
    flat.applyMatrix4(m.makeTranslation(...at));
    c.set(color);
    const n = flat.getAttribute("position").count;
    const paint = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) paint.set([c.r, c.g, c.b], i * 3);
    flat.setAttribute("color", new BufferAttribute(paint, 3));
    flat.deleteAttribute("uv");
    flat.clearGroups();
    list.push(flat);
    if (flat !== g) g.dispose();
  };
  const done = () => {
    const all = mergeGeometries(list);
    list.forEach((g) => g.dispose());
    return all;
  };
  return { put, done };
}

/** Soft CD's own convertible, with Mimi at the wheel: the same parts and measures as in the project. */
function cruiser() {
  const body = build();
  const pink = "#d8648f";
  body.put(new BoxGeometry(1.7, 0.42, 3.9), pink, [0, 0.55, 0]);
  body.put(new BoxGeometry(1.62, 0.16, 1.2), pink, [0, 0.72, 1.35]);
  body.put(new BoxGeometry(1.62, 0.28, 0.9), pink, [0, 0.86, -1.5]);

  const rest = build();
  for (const x of [-0.82, 0.82]) rest.put(new BoxGeometry(0.06, 0.34, 0.06), "#e8e6ee", [x, 0.93, 0.3]);
  for (const x of [0.4, -0.4]) {
    rest.put(new BoxGeometry(0.55, 0.14, 0.55), "#6a4a5a", [x, 0.76, -0.15]);
    rest.put(new BoxGeometry(0.55, 0.46, 0.12), "#6a4a5a", [x, 1.0, -0.45]);
  }
  rest.put(new TorusGeometry(0.16, 0.018, 8, 28), "#2b2630", [0.4, 1.02, 0.45], [0.7, 0, 0]);
  for (const z of [2, -2]) rest.put(new BoxGeometry(1.8, 0.1, 0.14), "#eceaf2", [0, 0.42, z]);

  // Mimi, sitting on the left seat.
  const [sx, sy, sz, k] = [0.4, 0.42, -0.15, 1.15];
  const at = (x: number, y: number, z: number): [number, number, number] => [sx + x * k, sy + y * k, sz + z * k];
  const S: [number, number, number] = [k, k, k];
  const skin = "#ffd9c4";
  const hair = "#ff9dbd";
  const lilac = "#cdb6ec";
  rest.put(new LatheGeometry([[0.1, 0.27], [0.17, 0.16], [0.225, 0]].map(([x, y]) => new Vector2(x, y)), 28), lilac, at(0, 0.3, 0), [0, 0, 0], S);
  rest.put(new CylinderGeometry(0.07, 0.115, 0.19, 24), lilac, at(0, 0.61, 0), [0, 0, 0], S);
  rest.put(new TorusGeometry(0.068, 0.02, 8, 28), "#fffaf6", at(0, 0.695, 0), [Math.PI / 2, 0, 0], S);
  rest.put(new CylinderGeometry(0.042, 0.048, 0.09, 14), skin, at(0, 0.735, 0), [0, 0, 0], S);
  rest.put(new SphereGeometry(0.208, 32, 24), skin, at(0, 0.955, 0), [0, 0, 0], [1.03 * k, 0.95 * k, 0.96 * k]);
  rest.put(new SphereGeometry(0.22, 32, 24), hair, at(0, 0.983, -0.052), [0, 0, 0], [1.1 * k, 1.05 * k, 0.98 * k]);
  rest.put(new SphereGeometry(0.21, 28, 10, 0, Math.PI * 2, 0, 1.12), "#ffabc8", at(0, 0.975, 0.02), [0.32, 0, 0], [1.08 * k, 1.02 * k, 1.02 * k]);
  rest.put(new SphereGeometry(0.21, 32, 16), "#ff8fb4", at(0.01, 1.165, -0.012), [-0.06, 0, -0.1], [1.12 * k, 0.4 * k, 1.12 * k]);
  rest.put(new CapsuleGeometry(0.012, 0.026, 4, 8), "#ff8fb4", at(0, 1.27, 0), [0, 0, 0], S);
  for (const s of [-1, 1]) {
    rest.put(new SphereGeometry(0.07, 18, 24), "#f78bb0", at(s * 0.3, 0.8, -0.05), [0.12, 0, s * 0.16], [k, 3 * k, k]);
    rest.put(new TorusGeometry(0.042, 0.02, 8, 20), "#b394dc", at(s * 0.235, 0.985, -0.02), [Math.PI / 2, s * 0.8, 0], S);
    rest.put(new SphereGeometry(0.036, 14, 10), "#b394dc", at(s * 0.32, 0.575, -0.06), [0, 0, 0], S);
    rest.put(new SphereGeometry(0.054, 20, 16), "#ffffff", at(s * 0.083, 0.943, 0.18), [0, s * 0.3, 0], [k, 1.16 * k, 0.4 * k]);
    rest.put(new SphereGeometry(0.036, 18, 14), "#3f74b8", at(s * 0.08, 0.94, 0.194), [0, s * 0.3, 0], [k, 1.12 * k, 0.34 * k]);
    rest.put(new SphereGeometry(0.019, 14, 12), "#141226", at(s * 0.079, 0.94, 0.204), [0, s * 0.3, 0], [k, 1.12 * k, 0.3 * k]);
    rest.put(new SphereGeometry(0.009, 8, 8), "#ffffff", at(s * 0.079 + 0.012, 0.957, 0.211), [0, 0, 0], S);
    rest.put(new CapsuleGeometry(0.026, 0.3, 6, 12), skin, at(s * 0.13, 0.6, 0.18), [Math.PI / 2 - 0.35, s * -0.1, 0], S);
  }
  const glass = new BoxGeometry(1.5, 0.62, 0.012);
  glass.rotateX(0.9 - Math.PI / 2 + Math.PI / 2);
  glass.translate(0, 0.98, 0.35);

  const lamps = build();
  for (const x of [-0.6, 0.6]) {
    lamps.put(new SphereGeometry(0.1, 16, 12), "#fff3cf", [x, 0.68, 1.98]);
    lamps.put(new SphereGeometry(0.1, 16, 12), "#ff5a6a", [x, 0.72, -1.97]);
  }
  const wheel = build();
  const quarter: [number, number, number] = [0, 0, Math.PI / 2];
  wheel.put(new CylinderGeometry(0.36, 0.36, 0.26, 28), "#26232b", [0, 0, 0], quarter);
  wheel.put(new CylinderGeometry(0.22, 0.22, 0.28, 24), "#eceaf2", [0, 0, 0], quarter);
  return { body: body.done(), rest: rest.done(), lamps: lamps.done(), wheel: wheel.done(), glass };
}

const WHEELS = [
  [-0.88, 1.3],
  [0.88, 1.3],
  [-0.88, -1.3],
  [0.88, -1.3],
] as const;
const SOFT = PROJECTS[0];
const BIG = 1.35;

/** The car drives out of Soft CD's screen, hangs in the air like a dream, and swings past the visitor. */
function Escape() {
  const parts = useMemo(
    () => ({
      ...cruiser(),
      paint: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1, clearcoat: 0.35, clearcoatRoughness: 0.2, envMapIntensity: 0.5 }),
      plain: new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: DoubleSide }),
      light: new MeshStandardMaterial({ vertexColors: true, emissive: "#ffd9a0", emissiveIntensity: 1.6 }),
      clear: new MeshPhysicalMaterial({ color: "#cdeeff", transparent: true, opacity: 0.26, roughness: 0.02, metalness: 0.4, depthWrite: false }),
    }),
    [],
  );
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  const car = useRef<Group>(null);
  const wheels = useRef<(Mesh | null)[]>([]);
  // Beside the visitor, in steps from the screen: behind the picture, through it, and past.
  const path = useMemo(
    () =>
      new CatmullRomCurve3(
        [
          [2, 0, -19],
          [2.3, 0, -15],
          [2.6, 0, -12],
          [2.9, 0, -9.4],
          [3.9, 0, -6.6],
          [6, 0, -4],
          [9.6, 0, -1.6],
        ].map(([x, y, z]) => new Vector3(x, y, z)),
      ),
    [],
  );
  const now = useRef({ s: 0, at: new Vector3(), next: new Vector3(), roll: 0, wide: 1 });
  useTick(
    useCallback(
      (t: number, delta: number) => {
        const g = car.current;
        if (!g || !SOFT) return;
        const [from, to] = SOFT.wall;
        const share = (journey.current - from) / (to - from);
        const live = screen.id === SOFT.id && screen.wake > 0.6 && !CALM;
        const n = now.current;
        const want = live ? smooth(0.22, 0.97, share) : 0;
        const before = n.s;
        n.s += (want - n.s) * (1 - Math.exp(-delta * 3.2));
        g.visible = live && n.s > 0.012 && n.s < 0.995;
        breach.power = live ? Math.exp(-Math.pow((n.s - 0.24) / 0.1, 2)) : 0;
        splash.push = 0;
        if (!g.visible) return;
        const { eye, arc, tall, mid } = screen;
        // On a narrow screen it keeps closer to the middle.
        n.wide += (Math.min(1, arc / 0.95) - n.wide) * 0.2;
        const place = (s: number, out: Vector3) => {
          path.getPoint(Math.min(1, s), out);
          out.x *= n.wide;
          // It leaves through the lower middle of the picture, wherever that is, with one soft hop.
          const hop = Math.sin(Math.PI * Math.min(1, Math.max(0, (s - 0.18) / 0.4)));
          out.y = eye.y + mid - tall * 0.3 + 0.55 * hop - 0.75 * smooth(0.5, 0.95, s);
          // On a phone the picture is small, so it passes lower and leaves the film in view.
          out.y -= (1 - n.wide) * 6.5 * smooth(0.26, 0.5, s);
          out.x += eye.x;
          out.z += eye.z;
          return out;
        };
        place(n.s, n.at);
        place(n.s + 0.012, n.next);
        g.position.copy(n.at);
        const free = smooth(0.3, 0.42, n.s);
        g.lookAt(n.next);
        // It floats a little, and leans into the turn.
        g.position.y += Math.sin(t * 1.8) * 0.06 * free;
        g.rotateZ(-0.16 * smooth(0.5, 0.75, n.s) + Math.sin(t * 1.4) * 0.015 * free);
        const moved = (n.s - before) * path.getLength();
        n.roll += (moved + delta * 1.2) / 0.36 / BIG;
        wheels.current.forEach((w) => w && (w.rotation.x = n.roll));
        // Its place on the picture, for the ring of light it leaves there.
        const angle = Math.atan2(2.45 * n.wide, REACH);
        breach.x = 0.5 + angle / arc;
        breach.y = 0.27;
        // The sea below feels it pass.
        splash.x = n.at.x;
        splash.z = n.at.z;
        splash.push = free * (0.8 + Math.min(3, Math.abs(moved / Math.max(delta, 0.001)) * 0.5));
      },
      [path],
    ),
  );
  return (
    <group ref={car} visible={false} scale={BIG}>
      <mesh geometry={parts.body} material={parts.paint} castShadow />
      <mesh geometry={parts.rest} material={parts.plain} castShadow />
      <mesh geometry={parts.lamps} material={parts.light} />
      <mesh geometry={parts.glass} material={parts.clear} />
      {WHEELS.map(([x, z], i) => (
        <mesh key={i} ref={(w) => void (wheels.current[i] = w)} geometry={parts.wheel} material={parts.plain} position={[x, 0.36, z]} />
      ))}
    </group>
  );
}

const LEAVES = LITE ? 90 : 220;

/** Leaves that blow out of Fushimi Inari's picture, round the visitor, and away. */
function Leaves() {
  const parts = useMemo(() => {
    const corner: number[] = [];
    const seed: number[] = [];
    // A pointed leaf, folded along its middle.
    const shape = [
      [0, 0, 0], [0.42, 0.5, 0.12], [0, 0.62, 0],
      [0.42, 0.5, 0.12], [0, 1.3, 0.05], [0, 0.62, 0],
      [0, 0, 0], [0, 0.62, 0], [-0.42, 0.5, 0.12],
      [-0.42, 0.5, 0.12], [0, 0.62, 0], [0, 1.3, 0.05],
    ] as const;
    for (let i = 0; i < LEAVES; i++) {
      const s = [0.618, 0.414, 0.732, 0.267].map((k, j) => ((i + 1) * k + j * 0.13) % 1);
      for (const [x, y, z] of shape) {
        corner.push(x, y - 0.6, z);
        seed.push(...s);
      }
    }
    const leaf = new BufferGeometry();
    leaf.setAttribute("position", new BufferAttribute(new Float32Array(corner), 3));
    leaf.setAttribute("seed", new BufferAttribute(new Float32Array(seed), 4));
    const skin = new ShaderMaterial({
      side: DoubleSide,
      uniforms: {
        uEye: { value: new Vector3() },
        uGlow: { value: new Color() },
        uArc: { value: 1 },
        uMid: { value: 1 },
        uTall: { value: 8 },
        uOn: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 seed;
        uniform vec3 uEye;
        uniform float uArc, uMid, uTall, uOn, uTime;
        varying vec3 vPaint;
        varying float vShade;
        mat3 spin(vec3 a, float r) {
          float c = cos(r), s = sin(r), o = 1.0 - c;
          return mat3(o*a.x*a.x+c, o*a.x*a.y-a.z*s, o*a.z*a.x+a.y*s, o*a.x*a.y+a.z*s, o*a.y*a.y+c, o*a.y*a.z-a.x*s, o*a.z*a.x-a.y*s, o*a.y*a.z+a.x*s, o*a.z*a.z+c);
        }
        void main() {
          float life = fract(uTime * (0.055 + 0.05 * seed.x) + seed.y);
          // Each one starts on the picture, mostly near its sides, and is carried past the visitor.
          float side = seed.z * 2.0 - 1.0;
          side = sign(side) * mix(abs(side), 1.0, 0.3);
          float a = side * 0.5 * uArc * (1.0 + life * 1.5) + 0.09 * sin(uTime * 0.8 + seed.w * 20.0) * life;
          float r = mix(${(REACH - 0.15).toFixed(2)}, 1.2, pow(life, 1.35));
          float y = uMid + (seed.w - 0.36) * uTall * 0.9 - life * life * 4.2 + 0.3 * sin(uTime * 1.6 + seed.x * 30.0) * life;
          vec3 at = uEye + vec3(sin(a) * r, max(y, 0.1 - uEye.y), -cos(a) * r);
          float grown = smoothstep(0.0, 0.07, life) * (1.0 - smoothstep(0.86, 1.0, life)) * uOn;
          mat3 turn = spin(normalize(seed.xyz - 0.5 + 0.01), uTime * (1.2 + seed.w * 2.0) + seed.y * 6.3);
          vec3 n = turn * normalize(vec3(position.x * 0.5, 0.0, 1.0));
          vShade = 0.42 + 0.58 * abs(n.y * 0.7 + n.x * 0.4);
          vec3 maple = mix(vec3(0.62, 0.045, 0.015), vec3(0.85, 0.24, 0.02), seed.w);
          vec3 green = mix(vec3(0.05, 0.16, 0.02), vec3(0.17, 0.32, 0.03), seed.x);
          vPaint = seed.y > 0.5 ? maple : green;
          gl_Position = projectionMatrix * viewMatrix * vec4(at + turn * position * (0.13 + 0.1 * seed.x) * grown, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uGlow;
        varying vec3 vPaint;
        varying float vShade;
        void main() {
          gl_FragColor = vec4(vPaint * vShade * (0.75 + uGlow * 0.9), 1.0);
        }`,
    });
    return { leaf, skin };
  }, []);
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  const mesh = useRef<Mesh>(null);
  const on = useRef(0);
  useTick(
    useCallback(
      (t: number, delta: number) => {
        const want = screen.id === "time-travel" && screen.wake > 0.55 && screen.open > 0.8 && !CALM ? 1 : 0;
        on.current += (want - on.current) * (1 - Math.exp(-delta * 2.2));
        if (!mesh.current) return;
        mesh.current.visible = on.current > 0.01;
        if (!mesh.current.visible) return;
        (parts.skin.uniforms["uEye"]?.value as Vector3).copy(screen.eye);
        (parts.skin.uniforms["uGlow"]?.value as Color).copy(glow.color);
        set(parts.skin, { uArc: screen.arc, uMid: screen.mid, uTall: screen.tall, uOn: on.current, uTime: t });
      },
      [parts],
    ),
  );
  return <mesh ref={mesh} geometry={parts.leaf} material={parts.skin} frustumCulled={false} renderOrder={3} visible={false} />;
}

/** What does not stay inside the frames. */
export function Spill() {
  return (
    <>
      <Escape />
      <Leaves />
    </>
  );
}
