import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Matrix4,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  type Group,
  type Sprite,
} from "three";
import { CRAFT } from "../content";
import { FORGE, journey } from "../journey";
import { forgeAt } from "../progress";
import { stage } from "./forgeStage";
import { AMBER, useTick } from "./stone";

/**
 * How each group in CRAFT travels: rings turn against each other, and roll tips a ring's axis
 * sideways as the visitor sees it. The tools ring runs diagonally, high on the left.
 */
const ORBITS = [
  { speed: 0.36, start: 0, roll: 0 },
  { speed: -0.3, start: Math.PI / 6, roll: -0.5 },
];
/** Tall screens get a tighter, taller whirl so the names stay in frame. */
// tilts: how far the front of each ring dips below its back.
const WIDE = { radius: 7.5, heights: [4.4, -2], label: 1, spread: 1, tilts: [0.24, 0.24] };
const TALL = { radius: 3.9, heights: [5.6, -2.4], label: 0.82, spread: 0.6, tilts: [0.85, 0.42] };

/** Camera distance the sizes above are drawn for; the whirl grows and shrinks around it. */
const FIT_DISTANCE = 19.3;
const SCROLL_SPIN = 14;
const TRAIL = 70;
/** Angle between two dots of a trail. */
const TRAIL_STEP = 0.018;
const SPARKS = 450;
/** Brighter than white, because the film-style tone mapping dims everything a little. */
const BRIGHT = new Color(1.22, 1.22, 1.22);

function smooth(from: number, to: number, x: number) {
  const k = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return k * k * (3 - 2 * k);
}

/** Regular weight on purpose: both fonts are bold already, and more would smear the first one. */
const LABEL_FONT = '400 56px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';

/** A name on a dark glass plate, edged in its ring's colour. */
function plate(text: string, color: string) {
  const canvas = document.createElement("canvas");
  const font = LABEL_FONT;
  const height = 128;
  const measure = canvas.getContext("2d");
  if (measure) measure.font = font;
  const width = Math.ceil((measure?.measureText(text).width ?? text.length * 30) + 104);
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d");
  if (g) {
    g.beginPath();
    // Older phones have no rounded rectangles; a square plate is fine there.
    if (g.roundRect) g.roundRect(6, 12, width - 12, height - 24, 52);
    else g.rect(6, 12, width - 12, height - 24);
    g.fillStyle = "rgba(14, 10, 18, 0.9)";
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = color;
    g.stroke();
    g.font = font;
    g.fillStyle = "#fff4e2";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, width / 2, height / 2 + 3);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, aspect: width / height };
}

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

/** Skills and tools whirling round the astrolabe, with light trails and rising sparks. */
export function Whirl() {
  const camera = useThree((s) => s.camera);
  const layout = useThree((s) => (s.size.width < s.size.height ? TALL : WIDE));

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
      CRAFT.flatMap((group, ring) =>
        group.items.map((text, i) => ({
          text,
          ring,
          at: (ORBITS[ring]?.start ?? 0) + (i / group.items.length) * Math.PI * 2,
          fontReady,
          ...plate(text, group.color),
        })),
      ),
    [fontReady],
  );
  useEffect(() => () => names.forEach((n) => n.texture.dispose()), [names]);

  const dot = useMemo(() => softDot(), []);
  const circles = useMemo(
    () =>
      layout.tilts.map((tilt) => {
        const g = new TorusGeometry(1, 0.0035, 6, 180);
        g.rotateX(Math.PI / 2);
        g.applyMatrix4(new Matrix4().set(1, 0, 0, 0, 0, 1, -tilt, 0, 0, 0, 1, 0, 0, 0, 0, 1));
        return g;
      }),
    [layout],
  );
  useEffect(() => () => circles.forEach((c) => c.dispose()), [circles]);
  const trails = useMemo(
    () =>
      points(names.length * TRAIL, (i) => {
        const group = CRAFT[names[Math.floor(i / TRAIL)]?.ring ?? 0];
        const fade = 1 - (i % TRAIL) / TRAIL;
        return new Color(group?.color ?? AMBER).multiplyScalar(0.8 * fade * fade);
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
  const rings = useRef<(Group | null)[]>([]);
  const turn = useRef(0);
  const spin = useRef(1);
  const held = useRef(-1);
  const centre = useMemo(() => new Vector3(...FORGE), []);

  const tick = useCallback(
    (t: number, delta: number) => {
      const group = whirl.current;
      if (!group) return;
      const p = journey.current;
      // Bursts out of the core on arrival, folds back in on leaving.
      const open = smooth(forgeAt(0.72), forgeAt(0.81), p) * (1 - smooth(0.86, 0.93, p));
      group.visible = open > 0.001 || stage.warming;
      if (!group.visible) {
        held.current = -1;
        return;
      }
      // The rings always lean towards the visitor, wherever the camera has swung to.
      group.rotation.y = Math.atan2(camera.position.x - FORGE[0], camera.position.z - FORGE[2]);

      const want =
        held.current >= 0 ? 0.03 : 1 + Math.min(6, Math.abs(journey.velocity) * SCROLL_SPIN);
      spin.current += (want - spin.current) * (1 - Math.exp(-delta * 4));
      turn.current += delta * spin.current;

      // Keep the whirl about the same size on screen as the camera closes in or pulls back.
      const reach = camera.position.distanceTo(centre) / FIT_DISTANCE;
      const fit = Math.min(1.45, Math.max(0.72, reach));
      const radius = layout.radius * open * fit;
      rings.current.forEach((ring, i) => {
        if (!ring) return;
        ring.scale.setScalar(Math.max(radius, 0.001));
        ring.position.y = (layout.heights[i] ?? 0) * open * fit;
        ring.rotation.z = ORBITS[i]?.roll ?? 0;
      });

      const tail = trails.getAttribute("position") as BufferAttribute;
      names.forEach((name, i) => {
        const orbit = ORBITS[name.ring];
        const sprite = sprites.current[i];
        if (!orbit || !sprite) return;
        const angle = name.at + turn.current * orbit.speed;
        const height = (layout.heights[name.ring] ?? 0) * open * fit;
        const z = Math.cos(angle) * radius;
        const tilt = layout.tilts[name.ring] ?? 0;
        const cos = Math.cos(orbit.roll);
        const sin = Math.sin(orbit.roll);
        const x = Math.sin(angle) * radius;
        const y = -tilt * z;
        sprite.position.set(x * cos - y * sin, height + x * sin + y * cos, z);
        const near = (Math.cos(angle) + 1) / 2;
        const size =
          layout.label * fit * (0.35 + 0.65 * open) * (held.current === i ? 1.3 : 1);
        sprite.scale.set(size * name.aspect, size, 1);
        // Names at the back dim instead of turning see-through, so nothing shows across the text.
        sprite.material.color.copy(BRIGHT).multiplyScalar(0.62 + 0.38 * near);
        sprite.material.opacity = open;
        for (let j = 0; j < TRAIL; j++) {
          const a = angle - Math.sign(orbit.speed) * j * TRAIL_STEP;
          const tz = Math.cos(a) * radius;
          const tx = Math.sin(a) * radius;
          const ty = -tilt * tz;
          tail.setXYZ(i * TRAIL + j, tx * cos - ty * sin, height + tx * sin + ty * cos, tz);
        }
      });
      tail.needsUpdate = true;

      const spark = sparks.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < SPARKS; i++) {
        // Fixed per-spark numbers from its index: where it starts and how fast it goes.
        const a = i * 2.39996;
        const rise = (i * 0.618 + t * (0.035 + (i % 7) * 0.006)) % 1;
        const r = (1.8 + (i % 23) * 0.3) * (1 - 0.45 * rise) * layout.spread * open;
        const swirl = a + turn.current * (0.25 + 2.2 / (2 + (i % 23)));
        spark.setXYZ(i, Math.sin(swirl) * r, (rise * 15 - 7) * open, Math.cos(swirl) * r);
      }
      spark.needsUpdate = true;
    },
    [camera, centre, layout, names, sparks, trails],
  );
  useTick(tick);

  return (
    <group position={FORGE}>
      <group ref={whirl} visible={false}>
        {names.map((name, i) => (
          <sprite
            key={name.text}
            // Over the orbit lines and hoops, so every name can be read all the way round.
            renderOrder={3}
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
            <spriteMaterial
              map={name.texture}
              transparent
              depthTest={false}
              depthWrite={false}
            />
          </sprite>
        ))}
        {CRAFT.map((group, i) => (
          <group
            key={group.name}
            ref={(g) => {
              rings.current[i] = g;
            }}
          >
            <mesh geometry={circles[i] as TorusGeometry}>
              <meshBasicMaterial
                color={group.color}
                transparent
                opacity={0.4}
                depthWrite={false}
                blending={AdditiveBlending}
              />
            </mesh>
          </group>
        ))}
        <points geometry={trails} frustumCulled={false}>
          <pointsMaterial
            map={dot}
            size={0.38}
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
