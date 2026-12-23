import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import { Texture, VideoTexture, type Group, type Material, type Mesh, type ShaderMaterial, type WebGLRenderer } from "three";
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

/** Hands the pictures to the graphics card a few at a time, so that no single frame has to wait for all. */
async function hand(gl: WebGLRenderer, pictures: Texture[], live: () => boolean) {
  while (pictures.length && live()) {
    const from = performance.now();
    while (pictures.length && performance.now() - from < 3) gl.initTexture(pictures.pop() as Texture);
    await new Promise((next) => setTimeout(next, 12));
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
    gl.compileAsync(group, camera, scene)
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
