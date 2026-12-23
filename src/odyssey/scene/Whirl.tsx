import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshMatcapMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type CanvasTexture,
  type PerspectiveCamera,
} from "three";
import { chosen, choose } from "../chosen";
import { SKILLS, type Skill } from "../content";
import { FORGE, journey } from "../journey";
import { textColumn } from "../layout";
import { forgeAt } from "../progress";
import { cross } from "./crossStage";
import { set } from "./Eruption";
import { caption, engraving, face, lens, metalOf, rim, sheen } from "./forged";
import { CALM, quality } from "./quality";
import { useTick } from "./stone";
import { smooth } from "./track";

/** Turns per second of the whole sphere, in radians. Barely there with reduced motion. */
const PACE = CALM ? 0.05 : 0.24;
const SPARKS = 190;
/** Brighter than white, because the film-style tone mapping dims everything a little. */
const LIFT = 1.3;
/** Fresh from the fire. The metal cools down to its own colour as the sphere opens. */
const MOLTEN = new Color(3, 0.85, 0.16);
const WHITE = new Color("#ffffff");
const METALS = { gold: new Color("#f0bd72"), silver: new Color("#dfe6f4") };
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const AXIS = new Vector3(0.28, 1, 0.12).normalize();
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
/** Where a skill comes to rest when it is asked for: facing the visitor, a little above the middle. */
const FRONT = new Vector3(0, 0.12, 1).normalize();

/** Even places on a sphere, one for every skill, with a little less round the middle, where the world is. */
const PLACES = SKILLS.map((_, i) => {
  const even = 1 - (2 * (i + 0.5)) / SKILLS.length;
  const y = Math.sign(even) * (0.17 + 0.8 * Math.abs(even));
  const r = Math.sqrt(1 - y * y);
  return new Vector3(Math.cos(i * GOLDEN) * r, y, Math.sin(i * GOLDEN) * r);
});

/** Three thin hoops, so the eye reads the pieces as one sphere. */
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

type Piece = {
  group: Group;
  /** Rim, glass and engraving, each with its own colour. Only metal glows when it is hot. */
  skins: { skin: MeshMatcapMaterial | MeshBasicMaterial; own: Color; metal: boolean }[];
  /** The name in large letters, for the piece that is asked for. On a phone every skill shows it. */
  plate: Mesh<PlaneGeometry, MeshBasicMaterial>;
  aspect: number;
};
type Kit = Record<"metal" | "glass", CanvasTexture> & Record<"rim" | "lens" | "face", BufferGeometry>;

/** Puts one piece together, ready to be moved about. */
function build(skill: Skill, kit: Kit, room: boolean): Piece {
  const group = new Group();
  const metal = new MeshMatcapMaterial({ matcap: kit.metal, fog: false });
  const glass = new MeshMatcapMaterial({ matcap: kit.glass, fog: false });
  const ink = new MeshBasicMaterial({ map: engraving(skill, room), transparent: true, depthWrite: false, fog: false });
  const skins: Piece["skins"] = [
    { skin: metal, own: METALS[metalOf(skill)], metal: true },
    { skin: glass, own: WHITE, metal: false },
    { skin: ink, own: WHITE, metal: true },
  ];
  [kit.rim, kit.lens, kit.face].forEach((geometry, i) => {
    const mesh = new Mesh(geometry, skins[i]?.skin);
    mesh.raycast = () => {};
    mesh.renderOrder = i === 2 ? 5 : 0;
    group.add(mesh);
  });
  const { texture, aspect } = caption(skill);
  const plate = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, fog: false }),
  );
  plate.raycast = () => {};
  plate.renderOrder = 6;
  return { group, skins, plate, aspect };
}

function melt({ skins, plate }: Piece) {
  skins.forEach(({ skin }) => {
    if (skin instanceof MeshBasicMaterial) skin.map?.dispose();
    skin.dispose();
  });
  plate.geometry.dispose();
  plate.material.map?.dispose();
  plate.material.dispose();
}

/**
 * Every skill and tool as a thin disc of engraved dark glass, on one slowly turning sphere round the planet. It can be spun by hand.
 */
export function Whirl() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const canvas = useThree((s) => s.gl.domElement);

  // Made again once the site's own letters have arrived.
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all(['500 52px "Odyssey Sans"', '100px "Odyssey Title"'].map((font) => document.fonts?.load(font)))
      .then(() => live && setFontReady(true))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const kit = useMemo<Kit>(
    () => ({ metal: sheen("metal"), glass: sheen("glass"), rim: rim(), lens: lens(), face: face() }),
    [],
  );
  useEffect(() => () => Object.values(kit).forEach((part) => part.dispose()), [kit]);
  // On a tall, narrow screen the discs are small: there the name stands under the drawing instead.
  const wideEnough = size.width >= size.height;
  const pieces = useMemo(() => SKILLS.map((skill) => ({ fontReady, ...build(skill, kit, wideEnough) })), [fontReady, kit, wideEnough]);
  useEffect(() => () => pieces.forEach(melt), [pieces]);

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
  const places = useRef<(Group | null)[]>([]);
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
      shown: SKILLS.map(() => 0),
      free: SKILLS.map(() => 1),
      at: new Vector3(),
      reach: new Vector3(),
      centre: new Vector3(...FORGE),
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
          if (chosen.name && (p < forgeAt(0.7) || cross.c > 0.04)) choose("");
          return;
        }
        const { spin, step, still, push, at, centre, reach } = work;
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
        const base = upright ? 2 : 2.35;
        // Wide and high, but not so deep: the near discs would grow and hang over the world.
        const bloom = 0.3 + 0.7 * open;
        reach.x = Math.min(8.4, room - base * 0.5) * bloom;
        reach.y = Math.min(upright ? 6.1 : 7.2, tall / 2 - base * (upright ? 1.45 : 0.8)) * bloom;
        reach.z = Math.min(5, reach.x) * bloom;
        shell.current?.quaternion.copy(spin);
        // The sparks and hoops keep just inside, so they never cross the lettering.
        shell.current?.scale.copy(reach).multiplyScalar(0.8);

        const named = held.current >= 0 ? held.current : asked;
        const hot = 1 - smooth(0.45, 0.98, open);
        PLACES.forEach((spot, i) => {
          const place = places.current[i];
          const piece = pieces[i];
          if (!place || !piece) return;
          at.copy(spot).applyQuaternion(spin);
          const near = (at.z + 1) / 2;
          place.position.copy(at).multiply(reach);
          const mine = named === i;
          const ease = 1 - Math.exp(-delta * 10);
          // A disc on the near side glides round the world in an arc instead of passing in front of it.
          // Only the one that was asked for comes to the middle.
          work.free[i] = (work.free[i] ?? 1) + ((asked === i ? 0 : 1) - (work.free[i] ?? 1)) * (1 - Math.exp(-delta * 4));
          const { x: px, y: py } = place.position;
          const clear = (upright ? 2.7 : 3.5) * open * smooth(-0.25, 0.35, at.z) * (work.free[i] ?? 1);
          const from = Math.max(0.05, Math.hypot(px, py));
          const around = (from ** 4 + clear ** 4) ** 0.25 / from;
          place.position.x *= around;
          place.position.y *= around;
          work.grow[i] = (work.grow[i] ?? 1) + ((mine ? 1.16 : 1) - (work.grow[i] ?? 1)) * ease;
          const across = (base / 2) * (0.76 + 0.24 * near) * (work.grow[i] ?? 1) * smooth(0, 1, open);
          place.scale.setScalar(Math.max(0.001, across));
          // It leans with the sphere and sways a little, so its thickness can be seen. The one that was
          // asked for turns to face the visitor.
          const lean = mine ? 0.25 : 1;
          const sway = CALM ? 0 : Math.sin(t * 0.6 + i * 1.9) * 0.07;
          piece.group.rotation.set(-at.y * 0.3 * lean, (at.x * 0.42 + sway) * lean, 0);
          const light = LIFT * (0.34 + 0.66 * smooth(0.15, 0.75, near)) * (mine ? 1.2 : 1);
          for (const { skin, own, metal } of piece.skins) {
            skin.color.copy(own).multiplyScalar(light);
            if (metal) skin.color.lerp(MOLTEN, hot);
          }

          // The name comes out large only where the disc itself does not say it well: far away, or on a
          // phone, where a skill has room for its drawing alone.
          const bare = upright && Boolean(SKILLS[i]?.icon);
          const want = mine && (bare || near < 0.45) ? 1 : bare ? smooth(0.6, 0.8, near) : 0;
          work.shown[i] = (work.shown[i] ?? 0) + (want - (work.shown[i] ?? 0)) * ease;
          const seen = (work.shown[i] ?? 0) * smooth(0.6, 1, open);
          const { plate, aspect } = piece;
          plate.visible = seen > 0.02;
          if (plate.visible) {
            const high = ((upright ? 0.8 : 0.74) * (0.86 + 0.14 * near) * (mine ? 1.12 : 1)) / Math.max(0.001, across);
            // Under its piece, and never past the edge of the view.
            const k = (away - place.position.z) / away;
            const edge = Math.max(0, (room * k - (high * across * aspect) / 2));
            const x = Math.min(edge, Math.max(-edge, place.position.x));
            plate.position.set((x - place.position.x) / Math.max(0.001, across), -1.0 - high * 0.42, 0.3);
            plate.scale.set(high * aspect, high, 1);
            plate.material.color.setScalar(light);
            plate.material.opacity = seen;
          }
        });

        parts.wire.opacity = 0.2 * open;
        set(parts.glint, { uTime: t, uShow: open, uHeight: size.height * quality.step.sharp });
      },
      [camera, parts, pieces, size, work],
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
          <group
            key={skill.name}
            ref={(g) => {
              places.current[i] = g;
            }}
          >
            <primitive object={pieces[i]?.group ?? new Group()} dispose={null} />
            {pieces[i] && <primitive object={pieces[i].plate} dispose={null} />}
            {/* Never drawn: a generous round target for the pointer and for fingers. */}
            <mesh
              visible={false}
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
              <sphereGeometry args={[1, 12, 8]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
