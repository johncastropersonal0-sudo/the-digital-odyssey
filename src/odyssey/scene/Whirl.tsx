import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Vector3,
  type Group,
  type PerspectiveCamera,
  type Sprite,
} from "three";
import { CRAFT } from "../content";
import { FORGE, journey } from "../journey";
import { textColumn } from "../layout";
import { forgeAt } from "../progress";
import { stage } from "./forgeStage";
import { plate, PLATE_FILL } from "./plate";
import { signal } from "./signalStage";
import { AMBER, useTick } from "./stone";
import { smooth } from "./track";

/**
 * The names wind round the new world like a helix. Every name keeps a height of its own, and is
 * placed by where it falls on the screen, so no name can ever cover another.
 */
const GAP = 1.03;
/** How much smaller a name is at the back of its orbit. */
const FAR_SIZE = 0.8;
const SCROLL_SPIN = 14;
const TRAIL = 84;
/** Angle between two dots of a trail. */
const TRAIL_STEP = 0.016;
const SPARKS = 450;
/** Brighter than white, because the film-style tone mapping dims everything a little. */
const BRIGHT = new Color(1.22, 1.22, 1.22);

/** A soft round dot, so sparks and trails do not show as squares. */
function softDot() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  if (g) {
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "rgba(255,255,255,1)");
    fade.addColorStop(0.35, "rgba(255,255,255,0.6)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

function points(count: number, colorAt: (i: number) => Color) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colorAt(i).toArray(colors, i * 3);
  g.setAttribute("color", new BufferAttribute(colors, 3));
  return g;
}

/** Both groups take turns from top to bottom, so their colours weave through each other. */
const LANES = Array.from({ length: Math.max(...CRAFT.map((g) => g.items.length)) }, (_, i) =>
  CRAFT.flatMap((group, side) => {
    const item = group.items[i];
    return item ? [{ item, side, color: group.color }] : [];
  }),
).flat();

/** Skills and tools whirling round the new world, with light trails and rising sparks. */
export function Whirl() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);

  // Draw the plates again once the site font has arrived.
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let live = true;
    document.fonts
      ?.load('56px "Nunito"')
      .then(() => live && setFontReady(true))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const names = useMemo(
    () =>
      LANES.map(({ item, side, color }, i) => ({
        text: item.name,
        color,
        // Neighbours turn against each other, each at a slightly different pace.
        speed: (side ? -1 : 1) * (0.26 + ((i * 0.618) % 1) * 0.1),
        at: i * 2.39996,
        fontReady,
        ...plate(item, color),
      })),
    [fontReady],
  );
  useEffect(() => () => names.forEach((n) => n.texture.dispose()), [names]);

  const dot = useMemo(() => softDot(), []);
  const trails = useMemo(
    () =>
      points(names.length * TRAIL, (i) => {
        const fade = 1 - (i % TRAIL) / TRAIL;
        return new Color(names[Math.floor(i / TRAIL)]?.color ?? AMBER).multiplyScalar(
          0.85 * fade * fade,
        );
      }),
    [names],
  );
  const sparks = useMemo(
    () => points(SPARKS, (i) => new Color(AMBER).multiplyScalar(0.7 + ((i * 7) % 10) / 6)),
    [],
  );
  useEffect(
    () => () => {
      dot.dispose();
      sparks.dispose();
    },
    [dot, sparks],
  );
  useEffect(() => () => trails.dispose(), [trails]);

  const whirl = useRef<Group>(null);
  const sprites = useRef<(Sprite | null)[]>([]);
  const turn = useRef(0);
  const spin = useRef(1);
  const held = useRef(-1);
  const work = useMemo(
    () => ({ centre: new Vector3(...FORGE), at: new Vector3() }),
    [],
  );

  const tick = useCallback(
    (t: number, delta: number) => {
      const group = whirl.current;
      if (!group) return;
      const p = journey.current;
      // Bursts out of the world on arrival, folds back in on leaving.
      const open = smooth(forgeAt(0.735), forgeAt(0.81), p) * (1 - smooth(0, 0.035, signal.g));
      group.visible = open > 0.001 || stage.warming;
      if (!group.visible) {
        held.current = -1;
        return;
      }
      const want =
        held.current >= 0 ? 0.03 : 1 + Math.min(6, Math.abs(journey.velocity) * SCROLL_SPIN);
      spin.current += (want - spin.current) * (1 - Math.exp(-delta * 4));
      turn.current += delta * spin.current;

      // Lay everything out on a flat pane through the world's centre, facing the camera.
      const away = camera.position.distanceTo(work.centre);
      group.quaternion.copy(camera.quaternion);
      const tall = 2 * away * Math.tan((camera.fov * Math.PI) / 360);
      const wide = (tall * size.width) / size.height;
      const text = textColumn(size.width, size.height) / size.width;
      const upright = size.width < size.height;
      // A phone keeps the lower part of the screen for the caption.
      const room = tall * (upright ? 0.54 : 0.86);
      const step = Math.min(room / names.length, upright ? 1.32 : 1.3);
      const plateSize = step / (GAP * PLATE_FILL);
      // Keeps clear of the chapter numbers down the right edge.
      const side = ((1 - text) * wide) / 2 - (upright ? 0.15 : (72 / size.height) * tall);

      const tail = trails.getAttribute("position") as BufferAttribute;
      /** Puts a point of the pane at its depth on the orbit, without moving it on screen. */
      const place = (x: number, y: number, z: number) => {
        const k = (away - z) / away;
        return work.at.set(x * k, y * k, z);
      };
      names.forEach((name, i) => {
        const sprite = sprites.current[i];
        if (!sprite) return;
        const lane = ((names.length - 1) / 2 - i) * step * open;
        const middle = 1 - Math.abs(i / (names.length - 1) - 0.5) * 2;
        const half = (plateSize * name.aspect) / 2;
        const reach = Math.max(0.2, Math.min(7.4, side - half) * (0.72 + 0.28 * middle)) * open;
        const deep = 6.6 * open;
        const angle = name.at + turn.current * name.speed;
        const near = (Math.cos(angle) + 1) / 2;
        const grown =
          plateSize *
          (0.3 + 0.7 * open) *
          (FAR_SIZE + (1 - FAR_SIZE) * near) *
          (held.current === i ? 1.12 : 1);
        const z = Math.cos(angle) * deep;
        sprite.position.copy(place(Math.sin(angle) * reach, lane, z));
        const k = ((away - z) / away) * grown;
        sprite.scale.set(k * name.aspect, k, 1);
        sprite.renderOrder = held.current === i ? 5 : 3 + near;
        // Names at the back dim instead of turning see-through, so they can always be read.
        sprite.material.color.copy(BRIGHT).multiplyScalar(0.55 + 0.45 * near);
        sprite.material.opacity = open;
        for (let j = 0; j < TRAIL; j++) {
          const a = angle - Math.sign(name.speed) * j * TRAIL_STEP;
          const at = place(Math.sin(a) * reach, lane, Math.cos(a) * deep);
          tail.setXYZ(i * TRAIL + j, at.x, at.y, at.z);
        }
      });
      tail.needsUpdate = true;

      const spark = sparks.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < SPARKS; i++) {
        // Fixed per-spark numbers from its index: where it starts and how fast it goes.
        const a = i * 2.39996;
        const rise = (i * 0.618 + t * (0.035 + (i % 7) * 0.006)) % 1;
        const r = (2.8 + (i % 23) * 0.26) * (1 - 0.35 * rise) * (upright ? 0.6 : 1) * open;
        const swirl = a + turn.current * (0.25 + 2.2 / (2 + (i % 23)));
        spark.setXYZ(i, Math.sin(swirl) * r, (rise * 16 - 8) * open, Math.cos(swirl) * r);
      }
      spark.needsUpdate = true;
    },
    [camera, names, size, sparks, trails, work],
  );
  useTick(tick);

  return (
    <group position={FORGE}>
      <group ref={whirl} visible={false}>
        {names.map((name, i) => (
          <sprite
            key={name.text}
            frustumCulled={false}
            ref={(s) => {
              sprites.current[i] = s;
            }}
            onPointerOver={() => {
              if (whirl.current?.visible) held.current = i;
            }}
            onPointerOut={() => {
              if (held.current === i) held.current = -1;
            }}
          >
            <spriteMaterial map={name.texture} transparent depthTest={false} depthWrite={false} />
          </sprite>
        ))}
        <points geometry={trails} frustumCulled={false} renderOrder={2}>
          <pointsMaterial
            map={dot}
            size={0.3}
            vertexColors
            transparent
            depthWrite={false}
            blending={AdditiveBlending}
          />
        </points>
        <points geometry={sparks} frustumCulled={false}>
          <pointsMaterial
            map={dot}
            size={0.17}
            vertexColors
            transparent
            depthWrite={false}
            blending={AdditiveBlending}
          />
        </points>
      </group>
    </group>
  );
}
