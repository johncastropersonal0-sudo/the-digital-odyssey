import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTexture } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import {
  Color,
  NoColorSpace,
  PlaneGeometry,
  Vector2,
  Vector3,
  type Intersection,
  type Mesh,
  type PerspectiveCamera,
  type Raycaster,
} from "three";
import type { Project } from "../content";
import { GLOWS } from "../glows";
import { journey } from "../journey";
import { cursor } from "./cursor";
import { set } from "./Eruption";
import { glow, tint } from "./glow";
import { CALM } from "./quality";
import { useTick } from "./stone";
import { smooth } from "./track";
import { useClip } from "./useClip";
import { SHAPE, wrapMaterial } from "./wrap";

/** How far the screen stands from the visitor. */
export const REACH = 13.5;
/** Where the open screen is, for the things that come out of it. */
export const screen = { id: "", open: 0, wake: 0, arc: 1.1, tall: 8, mid: 1, eye: new Vector3() };
/** Something that breaks through the picture: where on it (0..1), and how strongly. */
export const breach = { x: 0.5, y: 0.5, power: 0 };

/** A project's film on a curved screen that unrolls out of the sea and stands round the visitor. */
export function Wall({ project, onOpen }: { project: Project; onOpen: (p: Project) => void }) {
  const image = useTexture(project.image);
  const most = useThree((s) => s.gl.capabilities.getMaxAnisotropy());
  useMemo(() => {
    image.colorSpace = NoColorSpace;
    image.anisotropy = Math.min(16, most);
    image.needsUpdate = true;
  }, [image, most]);
  const [from, to] = project.wall;
  const { texture, player } = useClip(project.id, from - 0.04, to + 0.008);
  const parts = useMemo(
    () => ({ sheet: new PlaneGeometry(1, 1, 128, 2), wall: wrapMaterial(image) }),
    [image],
  );
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  useEffect(() => {
    if (parts.wall.uniforms["uFilm"]) parts.wall.uniforms["uFilm"].value = texture ?? image;
  }, [image, parts, texture]);

  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const [hovered, setHovered] = useState(false);
  const mesh = useRef<Mesh>(null);
  const now = useRef({ open: 0, wake: 0 });
  const work = useMemo(() => ({ gaze: new Vector3(), light: new Color() }), []);
  const deep = project.id === "digital-odyssey";

  // The sheet is only bent on the graphics card, so the pointer is tested against the curve itself.
  const touch = useCallback(
    (ray: Raycaster, found: Intersection[]) => {
      const m = mesh.current;
      if (!m?.visible || screen.id !== project.id || screen.open < 0.7) return;
      const { direction } = ray.ray;
      const flat = Math.hypot(direction.x, direction.z);
      if (flat < 0.05 || Math.abs(Math.atan2(direction.x, -direction.z)) > screen.arc / 2) return;
      if (Math.abs((direction.y / flat) * REACH - screen.mid) > screen.tall / 2) return;
      const distance = REACH / flat;
      found.push({ distance, point: ray.ray.at(distance, new Vector3()), object: m });
    },
    [project.id],
  );

  useTick(
    useCallback(
      (t: number, delta: number) => {
        const p = journey.current;
        const s = now.current;
        const want = smooth(from, from + 0.007, p) * (1 - smooth(to - 0.006, to, p));
        s.open += (want - s.open) * (1 - Math.exp(-delta * 5));
        // The ripple starts once the screen stands, and the film with it.
        const up = s.open > 0.72 && want > 0.5;
        s.wake = up ? Math.min(1, s.wake + delta / (CALM ? 0.5 : 1.5)) : Math.max(0, s.wake - delta * 1.6);
        if (up) player.current?.start();
        else if (s.open < 0.02) player.current?.stop();
        const m = mesh.current;
        if (!m) return;
        m.visible = s.open > 0.004;
        if (!m.visible) {
          if (screen.id === project.id) {
            screen.id = "";
            screen.open = screen.wake = glow.power = 0;
          }
          return;
        }

        // As large as the view allows, always in the film's own shape, clear of the words below it.
        const upward = Math.tan((camera.fov * Math.PI) / 360);
        const across = Math.atan(upward * (size.width / size.height));
        const tall = size.width < size.height;
        const share = (p - from) / (to - from);
        const fly = deep && !CALM ? smooth(0.4, 0.86, share) : 0;
        const fit = tall ? across * 2.04 : Math.min(1.13, across * 1.62, upward * 1.24 * SHAPE);
        const arc = fit * (1 + (tall ? 2.2 : 1.35) * fly);
        const { gaze, light } = work;
        camera.getWorldDirection(gaze);
        const pitch = gaze.y / Math.max(0.2, Math.hypot(gaze.x, gaze.z));
        const mid = REACH * (pitch + (tall ? 0.2 : 0.068) * (1 - fly));
        const { x, y, z } = camera.position;
        const { uniforms } = parts.wall;
        // The screen travels with the visitor, so it surrounds them wherever they drift.
        (uniforms["uAxis"]?.value as Vector3 | undefined)?.set(x, y, z);

        const film = GLOWS[project.id];
        const video = player.current?.video;
        if (film) tint(film.colors, texture && video ? video.currentTime : 0, film.length, light);
        // Its first colour is right from the start; after that it follows the film softly.
        if (s.open < 0.05) (uniforms["uGlow"]?.value as Color | undefined)?.copy(light);
        (uniforms["uGlow"]?.value as Color | undefined)?.lerp(light, 1 - Math.exp(-delta * 5));
        const bend = uniforms["uLean"]?.value as Vector2 | undefined;
        bend?.set(
          cursor.value.x * 0.8 + Math.sin(t * 0.5) * 0.35,
          cursor.value.y * 0.8 + Math.cos(t * 0.37) * 0.3,
        );
        const broken = project.id === "soft-cd" ? breach.power : 0;
        (uniforms["uBreak"]?.value as Vector3 | undefined)?.set(breach.x, breach.y, broken);
        set(parts.wall, {
          uRadius: REACH,
          uArc: arc,
          uMid: mid,
          uOpen: s.open,
          uWake: s.wake,
          uTime: t,
          uLight: hovered ? 1.08 : 1,
          uTunnel: deep && !CALM ? smooth(0.2, 0.44, share) : 0,
          uFly: fly * 3,
          uExit: deep && !CALM ? smooth(0.82, 0.97, share) : 0,
        });
        Object.assign(screen, { id: project.id, open: s.open, wake: s.wake, arc, mid, tall: (arc * REACH) / SHAPE });
        screen.eye.set(x, y, z);
        glow.color.copy((uniforms["uGlow"]?.value as Color | undefined) ?? light);
        glow.power = s.open * smooth(0, 0.8, s.wake) * (1 - 0.85 * (deep ? smooth(0.86, 0.97, share) : 0));
        // A little above the picture, so nothing that passes in front of it is scorched.
        glow.at.set(x, y + mid + 5, z - REACH * 0.9);
      },
      [camera, deep, from, hovered, parts, player, project.id, size, texture, to, work],
    ),
  );

  return (
    <mesh
      ref={mesh}
      geometry={parts.sheet}
      material={parts.wall}
      frustumCulled={false}
      renderOrder={2}
      raycast={touch}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "";
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onOpen(project);
      }}
    />
  );
}
