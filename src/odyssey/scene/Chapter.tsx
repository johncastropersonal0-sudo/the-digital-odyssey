import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import { HalfFloatType, Texture, VideoTexture, WebGLRenderTarget, type Camera, type Group, type InstancedMesh, type Material, type Mesh, type Scene, type ShaderMaterial, type WebGLRenderer } from "three";
import { journey, loading } from "../progress";
import { useTick } from "./stone";

type Window = [from: number, to: number];
const inside = (windows: Window[], p: number) => windows.some(([a, b]) => p >= a && p <= b);

/** Every picture a part of the world is painted with. */
function picturesOf(group: Group) {
  const found = new Set<Texture>();
  const keep = (value: unknown) => {
    if (value instanceof Texture && !(value instanceof VideoTexture) && !value.isRenderTargetTexture && value.image) found.add(value);
  };
  group.traverse((o) => {
    const { material } = o as Mesh;
    for (const m of ([] as Material[]).concat(material ?? [])) {
      Object.values(m).forEach(keep);
      Object.values((m as ShaderMaterial).uniforms ?? {}).forEach((u) => keep(u.value));
    }
  });
  return [...found];
}

/** Hands the pictures to the graphics card one by one, so that no single frame has to wait for all. */
async function hand(gl: WebGLRenderer, pictures: Texture[], live: () => boolean) {
  for (const picture of pictures) {
    if (!live()) return;
    const image: unknown = picture.image;
    // Unpacked by the browser on the side, not while a frame is being drawn.
    if (image instanceof HTMLImageElement) await image.decode().catch(() => {});
    gl.initTexture(picture);
    await new Promise((next) => setTimeout(next, 12));
  }
}

/**
 * The world is drawn into a picture first, and only then onto the screen. Shaders have to be prepared
 * for exactly that, or every one of them is made a second time in the middle of a frame.
 */
const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });

/** One material after the other: all of them at once would hold up the pictures being drawn meanwhile. */
async function mix(gl: WebGLRenderer, group: Group, camera: Camera, scene: Scene, live: () => boolean) {
  const done = new Set<string>();
  const all: Mesh[] = [];
  group.traverse((o) => {
    const mesh = o as InstancedMesh;
    if (!mesh.material) return;
    const names = ([] as Material[]).concat(mesh.material).map((m) => m.uuid);
    const key = [o.type, mesh.isInstancedMesh, Boolean(mesh.instanceColor), ...names].join();
    if (!done.has(key)) all.push(mesh);
    done.add(key);
  });
  for (const mesh of all) {
    if (!live()) return;
    const before = gl.getRenderTarget();
    gl.setRenderTarget(target);
    const ready = gl.compileAsync(mesh, camera, scene);
    gl.setRenderTarget(before);
    await ready;
  }
}

/** Shaders are prepared off to the side, and the chapter only shows once they are ready. */
function Prepared({ children }: { children: ReactNode }) {
  const { gl, scene, camera } = useThree();
  const all = useRef<Group>(null);
  useEffect(() => {
    const group = all.current;
    if (!group) return;
    let live = true;
    const show = () => {
      if (live) group.visible = true;
    };
    mix(gl, group, camera, scene, () => live)
      .then(() => hand(gl, picturesOf(group), () => live))
      .then(show, show);
    return () => {
      live = false;
    };
  }, [camera, gl, scene]);
  return (
    <group ref={all} visible={false}>
      {children}
      <Waiting group={all} />
    </group>
  );
}

/** Counts as loading until its chapter can be seen. */
function Waiting({ group }: { group?: React.RefObject<Group | null> }) {
  const counted = useRef(true);
  useEffect(() => {
    loading.count += 1;
    counted.current = true;
    return () => {
      if (counted.current) loading.count -= 1;
    };
  }, []);
  useTick(
    useCallback(() => {
      if (!counted.current || !group?.current?.visible) return;
      counted.current = false;
      loading.count -= 1;
    }, [group]),
  );
  return null;
}

/**
 * Part of the world that exists only while the story is near it. The next chapter is built during
 * the one before, and the last one is taken down and its memory given back.
 */
export function Chapter({ during, children }: { during: Window[]; children: ReactNode }) {
  const [here, setHere] = useState(() => inside(during, journey.current));
  useTick(
    useCallback(() => {
      const now = inside(during, journey.current);
      setHere((old) => (old === now ? old : now));
    }, [during]),
  );
  if (!here) return null;
  return (
    <Suspense fallback={<Waiting />}>
      <Prepared>{children}</Prepared>
    </Suspense>
  );
}
