import { useCallback, useEffect, useMemo, useRef } from "react";
import { useTexture } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  NoColorSpace,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  type Group,
  type Mesh,
  type PerspectiveCamera,
} from "three";
import { PROJECTS, type Project } from "../content";
import { cross, early as turning, NEXT, planet, WORLDS } from "./crossStage";
import { cursor, SHY } from "./cursor";
import { set } from "./Eruption";
import { FILMED } from "./film";
import { NOISE } from "./Genesis";
import { LITE } from "./quality";
import { useTick } from "./stone";
import { smooth } from "./track";

const FIRE = LITE ? 900 : 2600;
const RADIUS = 5.4;
/** Sea, land and light of each unfinished world, in the colours of its project. */
const TINTS = [
  ["#8a5fae", "#f3b6d2", "#ffd9ec"],
  ["#5b1410", "#e2482a", "#ffc27a"],
  ["#1c2434", "#8b8177", "#ffb45e"],
] as const;

/** A world that was never finished: part of it is land and sea, the rest still only lines. */
function unfinished(tint: readonly [string, string, string]) {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uShow: { value: 0 },
      uDone: { value: 0.52 },
      uSea: { value: new Color(tint[0]) },
      uLand: { value: new Color(tint[1]) },
      uLight: { value: new Color(tint[2]) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vPlace;
      varying vec3 vNormal2;
      varying vec3 vWorld;
      void main() {
        vPlace = normalize(position);
        vNormal2 = normalize(mat3(modelMatrix) * normal);
        vec4 at = modelMatrix * vec4(position, 1.0);
        vWorld = at.xyz;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uShow, uDone;
      uniform vec3 uSea, uLand, uLight;
      varying vec3 vPlace;
      varying vec3 vNormal2;
      varying vec3 vWorld;
      ${NOISE}
      void main() {
        vec3 p = normalize(vPlace);
        vec3 n = normalize(vNormal2) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 v = normalize(cameraPosition - vWorld);
        float height = hills(p * 2.1 + 9.0);
        float edge = p.x * 0.55 + p.y * 0.25 + (height - 0.5) * 1.1 + (uDone - 0.5) * 2.0;
        float day = smoothstep(-0.2, 0.8, dot(n, normalize(vec3(-0.6, 0.55, 0.62))));
        float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.6);
        vec3 color;
        if (edge > 0.0) {
          if (!gl_FrontFacing) {
            color = uLight * 0.05;
          } else {
            float land = smoothstep(0.5, 0.53, height);
            color = mix(uSea * 0.95, uLand * (0.7 + 0.7 * hills(p * 8.0)), land) * (0.3 + 1.2 * day);
            color += uLight * rim * (0.3 + 0.6 * day);
          }
          color += uLight * (1.0 - smoothstep(0.0, 0.05, edge)) * 2.2;
        } else {
          // Lines of latitude and longitude where the surface was never laid.
          vec2 grid = vec2(atan(p.z, p.x) / 6.2831853 * 24.0, asin(clamp(p.y, -1.0, 1.0)) / 3.1415927 * 14.0);
          vec2 w = fwidth(grid);
          w.x = min(w.x, 0.5);
          vec2 f = abs(fract(grid) - 0.5);
          float line = max(smoothstep(0.5 - w.x * 1.2, 0.5, f.x), smoothstep(0.5 - w.y * 1.2, 0.5, f.y));
          if (line < 0.08) discard;
          color = uLight * line * (gl_FrontFacing ? 0.9 : 0.28);
        }
        gl_FragColor = vec4(color * uShow, 1.0);
      }`,
  });
}

function plateMaterial(sketch: boolean) {
  return new ShaderMaterial({
    transparent: true,
    side: DoubleSide,
    uniforms: {
      uPicture: { value: null },
      /** What it turns into, and how far it has. */
      uSecond: { value: null },
      uTurn: { value: 0 },
      uShow: { value: 0 },
      uSketch: { value: sketch ? 1 : 0 },
      uSize: { value: new Vector2(1.6, 0.9) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 at = position;
        // A gentle bow towards the visitor.
        at.z += (uv.x - 0.5) * (uv.x - 0.5) * 1.1;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPicture, uSecond;
      uniform float uShow, uSketch, uTurn;
      varying vec2 vUv;
      ${FILMED}
      void main() {
        vec2 edge = min(vUv, 1.0 - vUv) * vec2(1.6, 0.9);
        float near = min(edge.x, edge.y);
        float px = max(fwidth(vUv.y) * 0.9, 0.0005);
        vec3 color = filmed(texture2D(uPicture, vUv).rgb);
        if (uTurn > 0.0) color = mix(color, filmed(texture2D(uSecond, vUv).rgb), uTurn);
        vec3 line = mix(vec3(1.0, 0.62, 0.3), vec3(0.4, 0.74, 1.0), uSketch * (1.0 - uTurn));
        color = mix(color, line * 1.5, 1.0 - smoothstep(0.006, 0.006 + px * 1.5, near));
        gl_FragColor = vec4(color, uShow * smoothstep(0.0, px * 1.5, near));
      }`,
  });
}

/** A few words on a small dark label under a picture. */
function label(text: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 80;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  const draw = () => {
    const g = canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, 512, 80);
    g.font = '500 40px "Odyssey Sans", system-ui, sans-serif';
    g.fillStyle = "#fff4e2";
    g.textBaseline = "middle";
    g.fillText(text, 4, 42);
    texture.needsUpdate = true;
  };
  draw();
  document.fonts?.load('40px "Odyssey Sans"').then(draw).catch(() => {});
  return texture;
}

/** The label under a picture. It can turn into a second one together with the picture. */
function tagMaterial(text: CanvasTexture, second?: CanvasTexture) {
  const skin = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uText: { value: text }, uSecond: { value: second ?? text }, uShow: { value: 0 }, uTurn: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uText, uSecond;
      uniform float uShow, uTurn;
      varying vec2 vUv;
      void main() {
        gl_FragColor = mix(texture2D(uText, vUv), texture2D(uSecond, vUv), uTurn) * vec4(1.0, 1.0, 1.0, uShow);
      }`,
  });
  skin.addEventListener("dispose", () => [text, second].forEach((one) => one?.dispose()));
  return skin;
}

function Unfinished({ project, index }: { project: Project; index: number }) {
  const size = useThree((s) => s.size);
  const spot = WORLDS[index] ?? WORLDS[0];
  const early = project.early;
  const pictures = useTexture(early ? [early.image, project.image] : [project.image]);
  const parts = useMemo(() => {
    for (const t of pictures) {
      t.colorSpace = NoColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
    }
    return {
      ball: new SphereGeometry(RADIUS, 72, 48),
      world: unfinished(TINTS[index] ?? TINTS[0]),
      sheet: new PlaneGeometry(1.6, 0.9, 24, 1),
      tag: new PlaneGeometry(1.6, 0.25),
      then: plateMaterial(true),
      now: plateMaterial(false),
      thenTagSkin: tagMaterial(label("First version"), index === 0 ? label("Today") : undefined),
      nowTagSkin: tagMaterial(label(index === 0 && project.early ? "First version" : "Today")),
    };
  }, [index, pictures, project.early]);
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  const ball = useRef<Mesh>(null);
  const all = useRef<Group>(null);
  const first = useRef<Group>(null);
  const camera = useThree((s) => s.camera);
  const spotted = useMemo(() => new Vector3(), []);
  // The first world is where the last doubt is torn up, and its early picture turns into today's.
  const healed = index === 0 && Boolean(early);
  const tall = size.width < size.height;

  useTick(
    useCallback(
      (t: number, delta: number) => {
        if (all.current) all.current.visible = cross.worlds > 0.001;
        if (ball.current) {
          ball.current.rotation.y += delta * 0.07;
          // Seen from far away they grow a little, so the constellation can be read.
          ball.current.scale.setScalar(1 + 1.5 * smooth(0.75, 0.8, cross.c) * (1 - smooth(0.86, 0.9, cross.c)));
        }
        // The pictures come up when the visitor is in front of this world, and leave with them.
        const middle = [0.375, 0.545, 0.71][index] ?? 0.375;
        const show = smooth(middle - 0.08, middle - 0.035, cross.c) * (1 - smooth(middle + 0.045, middle + 0.075, cross.c));
        set(parts.world, { uTime: t, uShow: cross.worlds, uDone: 0.5 + 0.12 * smooth(0.76, 0.88, cross.c) });
        const last = pictures[pictures.length - 1];
        const before = early ? pictures[0] : undefined;
        if (parts.then.uniforms["uPicture"]) parts.then.uniforms["uPicture"].value = before ?? last;
        if (parts.now.uniforms["uPicture"]) parts.now.uniforms["uPicture"].value = healed ? before : last;
        const turned = healed ? turning.turned : 0;
        if (parts.then.uniforms["uSecond"]) parts.then.uniforms["uSecond"].value = last;
        set(parts.then, { uShow: show, uTurn: turned });
        // The other picture only joins once the story of the first one has been told.
        set(parts.now, { uShow: healed ? show * smooth(0.6, 1, turned) : show, uSketch: healed ? 1 : 0 });
        // A picture nobody can see must not stand in front of anything either.
        parts.now.visible = parts.nowTagSkin.visible = Number(parts.now.uniforms["uShow"]?.value ?? 0) > 0.002;
        parts.then.visible = parts.thenTagSkin.visible = show > 0.002;
        set(parts.thenTagSkin, { uShow: show, uTurn: turned });
        set(parts.nowTagSkin, { uShow: Number(parts.now.uniforms["uShow"]?.value ?? 0) });
        if (healed && first.current && show > 0) {
          // Until it is healed there is only this one picture, so it stands large and in the middle.
          const [then, alone] = tall ? [[-1, -2, 9], [0, -3.4, 9]] : [[1.6, 4.1, 4], [4.4, 1.5, 5]];
          const k = 1 - turned * turned * (3 - 2 * turned);
          const big = (tall ? 3.7 : 6.4) * (1 + (tall ? 0.12 : 0.62) * k);
          first.current.position.set(
            (then[0] ?? 0) + ((alone[0] ?? 0) - (then[0] ?? 0)) * k,
            (then[1] ?? 0) + ((alone[1] ?? 0) - (then[1] ?? 0)) * k,
            (then[2] ?? 0) + ((alone[2] ?? 0) - (then[2] ?? 0)) * k,
          );
          first.current.scale.setScalar(big);
          first.current.updateWorldMatrix(true, false);
          const e = first.current.matrixWorld.elements;
          spotted.set(0, 0, 0).applyMatrix4(first.current.matrixWorld);
          const far = spotted.distanceTo(camera.position);
          spotted.project(camera);
          const lens = camera as PerspectiveCamera;
          turning.x = spotted.x;
          turning.y = spotted.y;
          turning.high = (0.9 * Math.hypot(e[4] ?? 0, e[5] ?? 0, e[6] ?? 0)) / (2 * far * Math.tan((lens.fov * Math.PI) / 360));
        }
      },
      [camera, early, healed, index, parts, pictures, spotted, tall],
    ),
  );

  // Side by side on a wide screen, one under the other on a tall one.
  const flip = index === 1 ? -1 : 1;
  // On the wide layout everything stands a little to the left, clear of the chapter menu, and gets
  // smaller on squarer windows so that nothing is cut off.
  const aspect = size.width / size.height;
  const left = tall ? 0 : flip === 1 ? -2.7 : -0.6;
  const fit = tall ? Math.min(1, size.height / 800) : Math.min(1, aspect / 1.68);
  const plates = tall
    ? { then: [-1, -2, 9], now: [-1, -6.3, 9], big: 3.7, ball: [0, 5.2, 0] }
    : { then: [flip * 1.6, 4.1, 4], now: [flip * 7.4, -1.75, 6], big: 6.4, ball: [-flip * 9.5, 0.6, 0] };
  const pair = [
    ...(early ? [{ at: plates.then, skin: parts.then, tag: parts.thenTagSkin }] : []),
    { at: early ? plates.now : tall ? [1.3, -4.2, 9] : [flip * 5.4, 0.4, 5], skin: parts.now, tag: parts.nowTagSkin },
  ];
  return (
    <group ref={all} position={[left, spot[1] - 0.6, spot[2]]} scale={fit} visible={false}>
      <mesh ref={ball} geometry={parts.ball} material={parts.world} position={plates.ball as [number, number, number]} rotation={[0.25, 0.4, 0.1]} />
      {pair.map(({ at, skin, tag }, i) => (
        <group key={i} ref={i === 0 ? first : undefined} position={at as [number, number, number]} rotation-y={tall ? 0 : -flip * 0.12} scale={plates.big * (early || tall ? 1 : 1.25)}>
          <mesh geometry={parts.sheet} material={skin} renderOrder={3} />
          <mesh geometry={parts.tag} material={tag} position={[0.02, -0.58, 0.02]} renderOrder={4} />
        </group>
      ))}
    </group>
  );
}

/** Fire and sparks streaming down behind the climbing world. */
function wakeMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uThrust: { value: 0 }, uHeight: { value: 900 }, uCursor: cursor },
    vertexShader: /* glsl */ `
      uniform float uTime, uThrust, uHeight;
      varying float vLight;
      varying float vAge;
      ${SHY}
      void main() {
        float age = fract(uTime * (0.35 + position.z * 0.5) + position.x);
        float turn = position.y * 6.28318;
        float wide = (0.5 + age * 5.0 * position.z) * 0.9;
        vec3 at = vec3(cos(turn) * wide, -1.6 - age * age * 46.0 * (0.4 + uThrust), sin(turn) * wide);
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = shy(projectionMatrix * view, 0.6);
        gl_PointSize = clamp(uHeight * mix(0.34, 0.08, age) / max(1.0, -view.z) * 1.8, 1.4, uHeight * 0.05);
        vLight = uThrust * (1.0 - age) * (1.0 - age) * smoothstep(1.0, 5.0, -view.z);
        vAge = age;
      }`,
    fragmentShader: /* glsl */ `
      varying float vLight;
      varying float vAge;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        vec3 color = mix(vec3(1.0, 0.78, 0.5), vec3(1.0, 0.3, 0.06), smoothstep(0.0, 0.5, vAge));
        gl_FragColor = vec4(color * exp(-r * r * 4.5) * (1.0 - smoothstep(0.7, 1.0, r)) * vLight * 1.5, 1.0);
      }`,
  });
}

/** One bright thread from world to world. It is drawn by the travelling world as it passes. */
function threadMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uJoin: { value: 0 }, uShow: { value: 1 }, uAspect: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 from;
      attribute vec3 to;
      attribute vec2 along;
      uniform float uAspect;
      varying vec2 vAlong;
      void main() {
        vAlong = along;
        vec4 a = projectionMatrix * viewMatrix * vec4(from, 1.0);
        vec4 b = projectionMatrix * viewMatrix * vec4(to, 1.0);
        float n = 0.5;
        float s = position.x;
        float cut0 = a.w < n ? (n - a.w) / (b.w - a.w) : 0.0;
        float cut1 = b.w < n ? (n - a.w) / (b.w - a.w) : 1.0;
        if (a.w < n && b.w < n) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        s = clamp(s, cut0, cut1);
        vec4 at = mix(a, b, s);
        vec2 way = (b.xy / max(b.w, n) - a.xy / max(a.w, n)) * vec2(uAspect, 1.0);
        way = normalize(way + 0.00001);
        float thick = clamp(1.1 / at.w, 0.003, 0.02);
        at.xy += vec2(-way.y, way.x) / vec2(uAspect, 1.0) * position.y * thick * at.w;
        gl_Position = at;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uJoin, uShow;
      varying vec2 vAlong;
      void main() {
        if (vAlong.x > uJoin) discard;
        float across = 1.0 - abs(vAlong.y);
        float head = exp(-(uJoin - vAlong.x) * 14.0) * 2.0 * step(uJoin, 2.99);
        float pulse = 0.65 + 0.35 * sin(vAlong.x * 30.0 - uTime * 3.0);
        float light = pow(across, 4.0) * 1.6 + across * across * 0.3;
        gl_FragColor = vec4(vec3(1.0, 0.74, 0.44) * light * (pulse + head) * uShow, 1.0);
      }`,
  });
}

function thread(tall: boolean) {
  // On a tall screen the worlds hang above their pictures instead of beside them.
  const stops = [...WORLDS.map(([x, y, z]) => [tall ? 0 : x, tall ? y + 4.6 : y, z]), NEXT];
  const [position, from, to, along]: number[][] = [[], [], [], []];
  const index: number[] = [];
  const cuts = 20;
  for (let i = 0; i < stops.length - 1; i++) {
    const [a, b] = [stops[i], stops[i + 1]];
    if (!a || !b) continue;
    for (let j = 0; j <= cuts; j++) {
      for (const side of [-1, 1]) {
        position?.push(j / cuts, side, 0);
        from?.push(...a);
        to?.push(...b);
        along?.push(i + j / cuts, side);
      }
      if (j < cuts) {
        const o = (i * (cuts + 1) + j) * 2;
        index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(position ?? []), 3));
  g.setAttribute("from", new BufferAttribute(new Float32Array(from ?? []), 3));
  g.setAttribute("to", new BufferAttribute(new Float32Array(to ?? []), 3));
  g.setAttribute("along", new BufferAttribute(new Float32Array(along ?? []), 2));
  g.setIndex(index);
  return g;
}

/** The world after these: only an outline of light round a dark ball, waiting. */
function unlitMaterial() {
  return new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uClose: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal2;
      varying vec3 vWorld;
      varying vec3 vPlace;
      void main() {
        vPlace = normalize(position);
        vNormal2 = normalize(mat3(modelMatrix) * normal);
        vec4 at = modelMatrix * vec4(position, 1.0);
        vWorld = at.xyz;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uShow, uClose;
      varying vec3 vNormal2;
      varying vec3 vWorld;
      varying vec3 vPlace;
      ${NOISE}
      void main() {
        vec3 n = normalize(vNormal2);
        float facing = clamp(dot(n, normalize(cameraPosition - vWorld)), 0.0, 1.0);
        float rim = pow(1.0 - facing, 3.2);
        float side = 0.35 + 0.65 * smoothstep(-0.4, 0.9, dot(n, normalize(vec3(-0.5, 0.7, 0.4))));
        float ground = hills(normalize(vPlace) * 2.4);
        vec3 color = vec3(0.006, 0.008, 0.014) * (0.5 + ground) + vec3(1.0, 0.72, 0.42) * rim * side * 0.9;
        // One small light, somewhere on the dark side.
        float lamp = (1.0 - smoothstep(0.0, 0.045, length(normalize(vPlace) - normalize(vec3(0.24, -0.12, 0.96)))));
        color += vec3(1.0, 0.7, 0.4) * lamp * (1.4 + 0.6 * sin(uTime * 1.8));
        color += vec3(1.0, 0.8, 0.55) * uClose * uClose * 5.0;
        gl_FragColor = vec4(color * uShow, 1.0);
      }`,
  });
}

/** From the Forge into the sky: three unfinished worlds, the thread between them, and the next. */
export function Crossing() {
  const { gl, size } = useThree();
  const tall = size.width < size.height;
  const parts = useMemo(() => {
    const seeds = new Float32Array(FIRE * 3);
    for (let i = 0; i < FIRE; i++) {
      seeds.set([(i * 0.8191725) % 1, (i * 0.6710436) % 1, (i * 0.5497005) % 1], i * 3);
    }
    const fire = new BufferGeometry();
    fire.setAttribute("position", new BufferAttribute(seeds, 3));
    return {
      fire,
      wake: wakeMaterial(),
      line: thread(tall),
      glow: threadMaterial(),
      ball: new SphereGeometry(6.4, 72, 48),
      unlit: unlitMaterial(),
    };
  }, [tall]);
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  const wake = useRef<Group>(null);
  const next = useRef<Mesh>(null);
  const line = useRef<Mesh>(null);
  useTick(
    useCallback(
      (t: number) => {
        if (wake.current) {
          wake.current.visible = cross.live && cross.thrust > 0.002;
          wake.current.position.copy(planet.at);
          wake.current.scale.setScalar(1.35);
        }
        set(parts.wake, { uTime: t, uThrust: cross.thrust, uHeight: size.height * gl.getPixelRatio() });
        if (line.current) line.current.visible = cross.join > 0 && cross.close < 1;
        set(parts.glow, {
          uTime: t,
          uJoin: cross.join,
          uShow: 1 - smooth(0.87, 0.92, cross.c),
          uAspect: size.width / size.height,
        });
        if (next.current) {
          next.current.visible = cross.c > 0.5 && cross.close < 0.999;
          next.current.scale.setScalar(Math.max(0.001, 1 - cross.close));
          next.current.rotation.y = 0.15 * Math.sin(t * 0.2);
        }
        set(parts.unlit, { uTime: t, uShow: 1, uClose: cross.close });
      },
      [gl, parts, size],
    ),
  );
  return (
    <>
      {PROJECTS.map((project, i) => (
        <Unfinished key={project.id} project={project} index={i} />
      ))}
      <group ref={wake} visible={false}>
        <points geometry={parts.fire} material={parts.wake} frustumCulled={false} />
      </group>
      <mesh ref={line} geometry={parts.line} material={parts.glow} frustumCulled={false} visible={false} />
      <mesh ref={next} geometry={parts.ball} material={parts.unlit} position={NEXT} visible={false} />
    </>
  );
}
