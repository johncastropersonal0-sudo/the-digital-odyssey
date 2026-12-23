import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  LineBasicMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type Group,
  type PerspectiveCamera,
  type Sprite,
} from "three";
import { chosen, choose } from "../chosen";
import { SKILLS } from "../content";
import { FORGE, journey } from "../journey";
import { textColumn } from "../layout";
import { forgeAt } from "../progress";
import { badge, nameplate } from "./badge";
import { cross } from "./crossStage";
import { set } from "./Eruption";
import { CALM, quality } from "./quality";
import { useTick } from "./stone";
import { smooth } from "./track";

/** Turns per second of the whole sphere, in radians. Barely there with reduced motion. */
const PACE = CALM ? 0.05 : 0.24;
const SPARKS = 360;
/** Brighter than white, because the film-style tone mapping dims everything a little. */
const BRIGHT = new Color(1.3, 1.3, 1.3);
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const AXIS = new Vector3(0.28, 1, 0.12).normalize();
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
/** Where a skill comes to rest when it is asked for: facing the visitor, a little above the middle. */
const FRONT = new Vector3(0, 0.12, 1).normalize();

/** Even places on a sphere, one for every skill. */
const PLACES = SKILLS.map((_, i) => {
  const y = 1 - (2 * (i + 0.5)) / SKILLS.length;
  const r = Math.sqrt(1 - y * y);
  return new Vector3(Math.cos(i * GOLDEN) * r, y, Math.sin(i * GOLDEN) * r);
});

/** Three thin hoops, so the eye reads the badges as one sphere. */
function hoops() {
  const at: number[] = [];
  const turn = new Quaternion();
  const p = new Vector3();
  for (let i = 0; i < 3; i++) {
    turn.setFromAxisAngle(new Vector3(Math.cos(i * 2.1), 0.35, Math.sin(i * 2.1)).normalize(), Math.PI / 2 - 0.3 * i);
    for (let j = 0; j < 160; j++) {
      for (const k of [j, j + 1]) {
        const a = (k / 160) * Math.PI * 2;
        p.set(Math.cos(a), 0, Math.sin(a)).applyQuaternion(turn);
        at.push(p.x, p.y, p.z);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  return g;
}

/**
 * Every skill and tool as a full-colour badge on one slowly turning sphere round the planet. It can
 * be spun by hand. A name appears only for the badge under the pointer, tapped, or focused.
 */
export function Whirl() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const canvas = useThree((s) => s.gl.domElement);

  // Draw the names again once the site font has arrived.
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let live = true;
    document.fonts
      ?.load('500 52px "Odyssey Sans"')
      .then(() => live && setFontReady(true))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const badges = useMemo(() => SKILLS.map(badge), []);
  useEffect(() => () => badges.forEach((t) => t.dispose()), [badges]);
  const names = useMemo(() => SKILLS.map((skill) => ({ fontReady, ...nameplate(skill) })), [fontReady]);
  useEffect(() => () => names.forEach((n) => n.texture.dispose()), [names]);

  const parts = useMemo(() => {
    const dust = new BufferGeometry();
    const seeds = new Float32Array(SPARKS * 3);
    for (let i = 0; i < SPARKS; i++) {
      const y = 1 - 2 * ((i * 0.8191725) % 1);
      const a = i * 2.399;
      const r = Math.sqrt(1 - y * y);
      const far = 0.96 + ((i * 0.6710436) % 1) * 0.1;
      seeds.set([Math.cos(a) * r * far, y * far, Math.sin(a) * r * far], i * 3);
    }
    dust.setAttribute("position", new BufferAttribute(seeds, 3));
    const glint = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uHeight: { value: 900 } },
      vertexShader: /* glsl */ `
        uniform float uTime, uShow, uHeight;
        varying float vLight;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * view;
          float own = fract(position.x * 57.0 + position.y * 31.0);
          gl_PointSize = clamp(uHeight * 0.1 * (0.5 + own) / max(1.0, -view.z) * 1.8, 1.4, 12.0);
          vLight = uShow * (0.4 + 0.6 * sin(uTime * (0.8 + own * 2.0) + own * 60.0));
        }`,
      fragmentShader: /* glsl */ `
        varying float vLight;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * exp(-r * r * 6.0) * (1.0 - smoothstep(0.7, 1.0, r)) * max(0.0, vLight) * 1.6, 1.0);
        }`,
    });
    const wire = new LineBasicMaterial({
      color: "#ffb45e",
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    return { dust, glint, hoop: hoops(), wire };
  }, []);
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);

  const whirl = useRef<Group>(null);
  const shell = useRef<Group>(null);
  const sprites = useRef<(Sprite | null)[]>([]);
  const label = useRef<Sprite>(null);
  const held = useRef(-1);
  const drag = useRef<{ x: number; y: number; far: number; mouse: boolean } | null>(null);
  const work = useMemo(
    () => ({
      spin: new Quaternion().setFromAxisAngle(X, 0.3),
      step: new Quaternion(),
      still: new Quaternion(),
      speed: PACE,
      push: { x: 0, y: 0 },
      grow: SKILLS.map(() => 1),
      at: new Vector3(),
      centre: new Vector3(...FORGE),
      named: -1,
      shown: 0,
    }),
    [],
  );

  // Dragging anywhere in the scene spins the sphere, with some weight to it. On a touch screen
  // only sideways: up and down still scrolls the page.
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (whirl.current?.visible) {
        drag.current = { x: e.clientX, y: e.clientY, far: 0, mouse: e.pointerType === "mouse" };
      }
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const [x, y] = [e.clientX - d.x, d.mouse ? e.clientY - d.y : 0];
      d.x = e.clientX;
      d.y = e.clientY;
      d.far += Math.hypot(x, y);
      work.push.x += x * 0.0062;
      work.push.y += y * 0.0062;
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
  }, [canvas, work]);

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
          work.shown = 0;
          if (chosen.name && (p < forgeAt(0.7) || cross.c > 0.04)) choose("");
          return;
        }
        const { spin, step, still, push, at, centre } = work;
        const asked = SKILLS.findIndex((s) => s.name === (chosen.peek || chosen.name));

        // It turns by itself until a hand, a pointer or the keyboard takes over.
        const want =
          held.current >= 0 || asked >= 0 || drag.current
            ? 0
            : PACE + (CALM ? 0 : Math.min(2, Math.abs(journey.velocity) * 4));
        work.speed += (want - work.speed) * (1 - Math.exp(-delta * 3));
        spin.premultiply(step.setFromAxisAngle(AXIS, work.speed * delta));
        const give = 1 - Math.exp(-delta * 9);
        spin.premultiply(step.setFromAxisAngle(Y, push.x * give));
        spin.premultiply(step.setFromAxisAngle(X, push.y * give));
        push.x *= 1 - give;
        push.y *= 1 - give;
        const place = PLACES[asked];
        if (place && !drag.current) {
          // The one that was asked for comes round to the front.
          step.setFromUnitVectors(at.copy(place).applyQuaternion(spin), FRONT);
          spin.premultiply(still.identity().slerp(step, 1 - Math.exp(-delta * 5)));
        }
        spin.normalize();

        // As large as the free part of the view allows, always facing the camera.
        const away = camera.position.distanceTo(centre);
        group.quaternion.copy(camera.quaternion);
        const tall = 2 * away * Math.tan((camera.fov * Math.PI) / 360);
        const wide = (tall * size.width) / size.height;
        const upright = size.width < size.height;
        const text = textColumn(size.width, size.height) / size.width;
        const room = ((1 - text) * wide) / 2 - (upright ? 0.2 : (84 / size.height) * tall);
        const base = upright ? 1.85 : 2.2;
        const radius = Math.min(5.8, room - base * 0.5, tall / 2 - base * 0.95) * (0.3 + 0.7 * open);
        shell.current?.quaternion.copy(spin);
        shell.current?.scale.setScalar(radius);

        const named = held.current >= 0 ? held.current : asked;
        PLACES.forEach((spot, i) => {
          const sprite = sprites.current[i];
          if (!sprite) return;
          at.copy(spot).applyQuaternion(spin);
          const near = (at.z + 1) / 2;
          sprite.position.copy(at).multiplyScalar(radius);
          const grow = named === i ? 1.28 : 1;
          work.grow[i] = (work.grow[i] ?? 1) + (grow - (work.grow[i] ?? 1)) * (1 - Math.exp(-delta * 10));
          sprite.scale.setScalar(base * (0.72 + 0.28 * near) * (work.grow[i] ?? 1) * (0.2 + 0.8 * open));
          sprite.renderOrder = 4 + near + (named === i ? 2 : 0);
          sprite.material.color.copy(BRIGHT).multiplyScalar(0.42 + 0.58 * smooth(0.1, 0.75, near));
          sprite.material.opacity = open;
        });

        const plate = label.current;
        if (plate) {
          if (named >= 0) work.named = named;
          work.shown += ((named >= 0 ? 1 : 0) - work.shown) * (1 - Math.exp(-delta * 12));
          const own = names[work.named];
          const over = sprites.current[work.named];
          plate.visible = work.shown > 0.02 && Boolean(own && over);
          if (plate.visible && own && over) {
            if (plate.material.map !== own.texture) {
              plate.material.map = own.texture;
              plate.material.needsUpdate = true;
            }
            const k = (away - over.position.z) / away;
            const high = (upright ? 0.86 : 0.8) * k;
            // Under its badge, and never past the edge of the view.
            const edge = Math.max(0, room * k - (high * own.aspect) / 2);
            plate.position.set(
              Math.min(edge, Math.max(-edge, over.position.x)),
              over.position.y - over.scale.y * 0.5 - high * 0.42,
              over.position.z,
            );
            plate.scale.set(high * own.aspect, high, 1);
            plate.material.color.copy(BRIGHT);
            plate.material.opacity = work.shown * open;
          }
        }
        parts.wire.opacity = 0.2 * open;
        set(parts.glint, { uTime: t, uShow: open, uHeight: size.height * quality.step.sharp });
      },
      [camera, names, parts, size, work],
    ),
  );

  return (
    <group position={FORGE}>
      <group ref={whirl} visible={false}>
        <group ref={shell}>
          <points geometry={parts.dust} material={parts.glint} frustumCulled={false} />
          <lineSegments geometry={parts.hoop} material={parts.wire} frustumCulled={false} />
        </group>
        {SKILLS.map((skill, i) => (
          <sprite
            key={skill.name}
            frustumCulled={false}
            ref={(s) => {
              sprites.current[i] = s;
            }}
            onPointerOver={(e) => {
              if (!whirl.current?.visible) return;
              e.stopPropagation();
              held.current = i;
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              if (held.current === i) held.current = -1;
              document.body.style.cursor = "";
            }}
            onClick={(e) => {
              e.stopPropagation();
              if ((drag.current?.far ?? 0) > 6) return;
              if (whirl.current?.visible) choose(chosen.name === skill.name ? "" : skill.name);
            }}
          >
            <spriteMaterial map={badges[i] ?? null} transparent depthWrite={false} fog={false} />
          </sprite>
        ))}
        <sprite ref={label} frustumCulled={false} renderOrder={9} raycast={() => null} visible={false}>
          <spriteMaterial transparent depthTest={false} depthWrite={false} fog={false} />
        </sprite>
      </group>
    </group>
  );
}
