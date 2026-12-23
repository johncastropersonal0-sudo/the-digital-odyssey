import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type Group,
  type PerspectiveCamera,
  type Sprite,
} from "three";
import { SKILLS } from "../content";
import { FORGE, journey } from "../journey";
import { textColumn } from "../layout";
import { forgeAt } from "../progress";
import { chosen, choose } from "../chosen";
import { cross } from "./crossStage";
import { set } from "./Eruption";
import { plate, PLATE_FILL } from "./plate";
import { quality } from "./quality";
import { useTick } from "./stone";
import { smooth } from "./track";

/** Names on the ring at any moment. */
const SEATS = 5;
const PACE = 0.2;
const SPARKS = 420;
/** Brighter than white, because the film-style tone mapping dims everything a little. */
const BRIGHT = new Color(1.22, 1.22, 1.22);
const TURN = Math.PI * 2;
/** The planet and its glowing air, as tall as it looks from here. */
const PLANET = 2.75;

/** The orbit itself: a band of light that brightens where the names travel. */
function orbitMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uShape: { value: new Vector3(1, 1, 0) } },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = position.xy * 2.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uShow;
      uniform vec3 uShape;
      varying vec2 vAt;
      void main() {
        // Distance to the ellipse, near enough for a thin line of even width.
        vec2 p = vAt * uShape.z;
        vec2 e = uShape.xy;
        float k = length(p / e);
        float d = abs(k - 1.0) * k / max(0.0001, length(p / (e * e)));
        float px = fwidth(p.y);
        float line = (1.0 - smoothstep(0.0, 0.02 + px, d)) * 0.8 + exp(-d * 3.2) * 0.12;
        float turn = atan(p.y / e.y, p.x / e.x);
        float run = 0.55 + 0.45 * sin(turn * 3.0 - uTime * 1.2);
        float front = mix(0.45, 1.0, (1.0 - smoothstep(-0.6, 0.4, p.y / e.y)));
        gl_FragColor = vec4(mix(vec3(1.0, 0.62, 0.3), vec3(0.45, 0.78, 1.0), 0.5 + 0.5 * sin(turn)) * line * run * front * uShow, 1.0);
      }`,
  });
}

/**
 * Skills riding one tilted orbit, five at a time. The orbit passes under the planet in front and
 * over it behind, so no name ever covers it, and whenever a name goes round the far side the next
 * one in the list takes its seat.
 */
export function Whirl() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const canvas = useThree((s) => s.gl.domElement);

  // Draw the plates again once the site font has arrived.
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let live = true;
    document.fonts
      ?.load('500 56px "Odyssey Sans"')
      .then(() => live && setFontReady(true))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const plates = useMemo(
    () => SKILLS.map((skill) => ({ skill, fontReady, ...plate(skill, skill.color) })),
    [fontReady],
  );
  useEffect(() => () => plates.forEach((n) => n.texture.dispose()), [plates]);

  const parts = useMemo(() => {
    const dust = new BufferGeometry();
    const seeds = new Float32Array(SPARKS * 3);
    for (let i = 0; i < SPARKS; i++) {
      seeds.set([(i * 0.8191725) % 1, (i * 0.6710436) % 1, (i * 0.5497005) % 1], i * 3);
    }
    dust.setAttribute("position", new BufferAttribute(seeds, 3));
    const glint = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uShow: { value: 0 },
        uHeight: { value: 900 },
        uShape: { value: new Vector3(1, 1, 0) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime, uShow, uHeight;
        uniform vec3 uShape;
        varying float vLight;
        void main() {
          float a = position.x * 6.28318 + uTime * (0.12 + position.y * 0.2);
          float r = 0.94 + position.z * 0.12;
          vec4 view = modelViewMatrix * vec4(sin(a) * uShape.x * r, -cos(a) * uShape.y * r, cos(a) * 2.0, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp(uHeight * 0.1 * (0.5 + position.y) / max(1.0, -view.z) * 2.0, 1.4, 14.0);
          vLight = uShow * (0.4 + 0.6 * sin(uTime * (1.0 + position.y * 3.0) + position.x * 90.0));
        }`,
      fragmentShader: /* glsl */ `
        varying float vLight;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * exp(-r * r * 6.0) * (1.0 - smoothstep(0.7, 1.0, r)) * max(0.0, vLight) * 1.6, 1.0);
        }`,
    });
    return { sheet: new PlaneGeometry(1, 1), orbit: orbitMaterial(), dust, glint };
  }, []);
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);

  const whirl = useRef<Group>(null);
  const sprites = useRef<(Sprite | null)[]>([]);
  /** Which skill sits in each seat, and the next one waiting its turn. */
  const seats = useRef(Array.from({ length: SEATS }, (_, i) => i));
  const queue = useRef(SEATS % SKILLS.length);
  const turn = useRef(0.62);
  const speed = useRef(PACE);
  const laps = useRef<number[]>([]);
  const ease = useRef<number[]>(Array.from({ length: SEATS }, () => 0));
  const height = useRef<number[]>([]);
  const held = useRef(-1);
  const drag = useRef<{ x: number; far: number } | null>(null);
  const centre = useMemo(() => new Vector3(...FORGE), []);

  // Dragging anywhere in the scene spins the orbit, with some weight to it.
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (whirl.current?.visible) drag.current = { x: e.clientX, far: 0 };
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const by = e.clientX - d.x;
      d.x = e.clientX;
      d.far += Math.abs(by);
      turn.current += by * 0.0046;
      speed.current = speed.current * 0.6 + by * 0.0046 * 60 * 0.4;
    };
    const up = () => {
      // The click that ends a real drag is not a choice.
      setTimeout(() => (drag.current = null), 0);
    };
    canvas.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [canvas]);

  useTick(
    useCallback(
      (t: number, delta: number) => {
        const group = whirl.current;
        if (!group) return;
        const p = journey.current;
        const open = smooth(forgeAt(0.735), forgeAt(0.81), p) * (1 - smooth(0.0, 0.05, cross.c));
        group.visible = open > 0.001;
        if (!group.visible) {
          held.current = -1;
          if (chosen.name && (p < forgeAt(0.7) || cross.c > 0.04)) choose("");
          return;
        }
        const want =
          held.current >= 0 || chosen.name ? 0 : PACE + Math.min(2.4, Math.abs(journey.velocity) * 5);
        speed.current += (want - speed.current) * (1 - Math.exp(-delta * (drag.current ? 0.4 : 1.8)));
        turn.current += delta * (drag.current && drag.current.far > 3 ? 0 : speed.current);

        // Lay everything out on a flat pane through the planet's centre, facing the camera.
        const away = camera.position.distanceTo(centre);
        group.quaternion.copy(camera.quaternion);
        const tall = 2 * away * Math.tan((camera.fov * Math.PI) / 360);
        const wide = (tall * size.width) / size.height;
        const upright = size.width < size.height;
        const text = textColumn(size.width, size.height) / size.width;
        const room = ((1 - text) * wide) / 2 - (upright ? 0.3 : (92 / size.height) * tall);
        const high = upright ? 1.2 : 1.32;
        const a = Math.min(8.2, Math.max(2.2, room * (upright ? 0.62 : 0.74))) * open;
        const b = (upright ? 6.3 : 4.75) * open;

        const spots = seats.current.map((_, seat) => {
          const angle = turn.current + (seat / SEATS) * TURN;
          // Passing the far side hands the seat to the next skill in line.
          const lap = Math.floor((angle + Math.PI) / TURN);
          const last = laps.current[seat];
          if (last !== undefined && last !== lap) {
            seats.current[seat] = queue.current;
            do queue.current = (queue.current + 1) % SKILLS.length;
            while (seats.current.includes(queue.current));
            ease.current[seat] = 0;
          }
          laps.current[seat] = lap;
          ease.current[seat] = Math.min(1, (ease.current[seat] ?? 0) + delta * 1.4);
          const near = (Math.cos(angle) + 1) / 2;
          return { x: Math.sin(angle) * a, y: -Math.cos(angle) * b, z: Math.cos(angle) * 2, near };
        });
        // Names that would touch slide apart, up and down, before anything is drawn.
        const half = seats.current.map((index) => ((plates[index]?.aspect ?? 5) * high) / 2);
        const plateHalf = (high * PLATE_FILL) / 2;
        const clear = PLANET + plateHalf + 0.12;
        for (let round = 0; round < 6; round++) {
          spots.forEach((s, i) => {
            // Over the planet or under it, never across it.
            const beside = Math.min(Math.max(0, room - (half[i] ?? 3)), Math.abs(s.x)) - (half[i] ?? 3);
            if (beside > PLANET || Math.abs(s.y) > clear) return;
            s.y = s.y >= 0 ? clear : -clear;
          });
          for (let i = 0; i < SEATS; i++) {
            for (let j = i + 1; j < SEATS; j++) {
              const [s, o] = [spots[i], spots[j]];
              if (!s || !o) continue;
              const across = (half[i] ?? 3) + (half[j] ?? 3) + 0.25 - Math.abs(s.x - o.x);
              const down = high * PLATE_FILL + 0.14 - Math.abs(s.y - o.y);
              if (across <= 0 || down <= 0) continue;
              const way = s.y >= o.y ? 1 : -1;
              s.y += (way * down) / 2;
              o.y -= (way * down) / 2;
            }
          }
        }
        seats.current.forEach((index, seat) => {
          const sprite = sprites.current[seat];
          const own = plates[index];
          const s = spots[seat];
          if (!sprite || !own || !s) return;
          if (sprite.material.map !== own.texture) {
            sprite.material.map = own.texture;
            sprite.material.needsUpdate = true;
          }
          // Keep the whole name inside the space beside the text.
          const edge = Math.max(0, room - (half[seat] ?? 3));
          const x = Math.min(edge, Math.max(-edge, s.x));
          const k = (away - s.z) / away;
          // Slides to its place; while it changes sides it goes round behind the planet, unseen.
          const was = height.current[seat] ?? s.y;
          const now = ease.current[seat] === 0 ? s.y : was + (s.y - was) * (1 - Math.exp(-delta * 5));
          height.current[seat] = now;
          s.y = now;
          const beside = Math.abs(x) - (half[seat] ?? 3) > PLANET ? 1 : 0;
          const seen = Math.max(beside, smooth(clear - 0.95, clear - 0.25, Math.abs(now)));
          const mine = own.skill.name === chosen.name;
          sprite.position.set(x * k, s.y * k, s.z);
          const grown = high * (0.86 + 0.14 * s.near) * k * (held.current === seat || mine ? 1.1 : 1) * (0.4 + 0.6 * open);
          sprite.scale.set(grown * own.aspect, grown, 1);
          sprite.renderOrder = 3 + s.near + (mine ? 2 : 0);
          sprite.material.color.copy(BRIGHT).multiplyScalar(mine ? 1.2 : 0.66 + 0.34 * s.near);
          sprite.material.opacity = open * (ease.current[seat] ?? 1) * seen;
          sprite.visible = seen > 0.02;
        });
        const reach = Math.max(a, b) * 1.5;
        for (const m of [parts.orbit, parts.glint]) {
          (m.uniforms["uShape"]?.value as Vector3 | undefined)?.set(a, b, reach);
          set(m, { uTime: t, uShow: open });
        }
        set(parts.glint, { uHeight: size.height * quality.step.sharp });
        const sheet = group.children[0];
        sheet?.scale.setScalar(reach * 2);
      },
      [camera, centre, parts, plates, size],
    ),
  );

  return (
    <group position={FORGE}>
      <group ref={whirl} visible={false}>
        <mesh geometry={parts.sheet} material={parts.orbit} frustumCulled={false} renderOrder={2} />
        <points geometry={parts.dust} material={parts.glint} frustumCulled={false} />
        {seats.current.map((_, seat) => (
          <sprite
            key={seat}
            frustumCulled={false}
            ref={(s) => {
              sprites.current[seat] = s;
            }}
            onPointerOver={() => {
              if (!whirl.current?.visible) return;
              held.current = seat;
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              if (held.current === seat) held.current = -1;
              document.body.style.cursor = "";
            }}
            onClick={(e) => {
              e.stopPropagation();
              if ((drag.current?.far ?? 0) > 6) return;
              const skill = SKILLS[seats.current[seat] ?? 0];
              if (skill && whirl.current?.visible) choose(chosen.name === skill.name ? "" : skill.name);
            }}
          >
            <spriteMaterial transparent depthTest={false} depthWrite={false} />
          </sprite>
        ))}
      </group>
    </group>
  );
}
