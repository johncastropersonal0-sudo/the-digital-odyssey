import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import { HalfFloatType, Texture, VideoTexture, WebGLRenderTarget, type Camera, type Group, type InstancedMesh, type Light, type Material, type Mesh, type Object3D, type Scene, type ShaderMaterial, type WebGLRenderer } from "three";
import { journey, loading } from "../progress";
import { SAMPLES } from "./quality";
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

/** Lets the page draw again as soon as a job has taken a few milliseconds of the current frame. */
function pauses() {
  let from = performance.now();
  return async () => {
    if (performance.now() - from < 3) return;
    await new Promise((next) => setTimeout(next, 10));
    from = performance.now();
  };
}

/** Hands the pictures to the graphics card one by one, so that no single frame has to wait for all. */
async function hand(gl: WebGLRenderer, pictures: Texture[], live: () => boolean) {
  const pause = pauses();
  for (const picture of pictures) {
    if (!live()) return;
    const image: unknown = picture.image;
    // Unpacked by the browser on the side, not while a frame is being drawn.
    if (image instanceof HTMLImageElement) await image.decode().catch(() => {});
    gl.initTexture(picture);
    await pause();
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

const WARM = 31;
/**
 * Draws every part once where nobody sees it. The graphics card finishes its preparations only when
 * something is really drawn, which would otherwise freeze the moment the visitor first sees it.
 */
async function warm(gl: WebGLRenderer, group: Group, camera: Camera, scene: Scene, live: () => boolean) {
  const eye = camera.clone();
  eye.layers.set(WARM);
  const plain = new WebGLRenderTarget(4, 4, { type: HalfFloatType });
  const smooth = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: SAMPLES });
  const done = new Set<string>();
  const all: Object3D[] = [];
  group.traverse((o) => {
    const { material, geometry } = o as Mesh;
    if (!material) return;
    const key = [o.type, geometry?.uuid, ...([] as Material[]).concat(material).map((m) => m.uuid)].join();
    if (!done.has(key)) all.push(o);
    done.add(key);
  });
  const pause = pauses();
  for (const part of all) {
    if (!live()) break;
    // Every lamp has to count, or the shaders would be made for a darker world.
    const lamps: (Light & { shadow?: { needsUpdate: boolean } })[] = [];
    scene.traverse((o) => {
      if (!(o as Light).isLight) return;
      o.layers.enable(WARM);
      if (o.castShadow) lamps.push(o as Light);
    });
    const shades = part.castShadow;
    const hidden: Object3D[] = [];
    for (let o: Object3D | null = part; o; o = o.parent) {
      if (o.visible) continue;
      o.visible = true;
      hidden.push(o);
    }
    const { frustumCulled, onBeforeRender } = part;
    const mask = part.layers.mask;
    const shadows = gl.shadowMap.autoUpdate;
    const before = gl.getRenderTarget();
    part.frustumCulled = false;
    part.layers.enable(WARM);
    gl.shadowMap.autoUpdate = shades;
    if (shades) lamps.forEach((lamp) => lamp.shadow && (lamp.shadow.needsUpdate = true));
    try {
      for (const where of [smooth, plain]) {
        gl.setRenderTarget(where);
        gl.render(scene, eye);
      }
    } finally {
      gl.setRenderTarget(before);
      gl.shadowMap.autoUpdate = shadows;
      part.layers.mask = mask;
      part.frustumCulled = frustumCulled;
      part.onBeforeRender = onBeforeRender;
      for (const o of hidden) o.visible = false;
      // The real shadows are drawn again before anything can be seen without them.
      if (shades) lamps.forEach((lamp) => lamp.shadow && (lamp.shadow.needsUpdate = true));
    }
    await pause();
  }
  plain.dispose();
  smooth.dispose();
}

/** Chapters get ready one after the other, never two at once. */
let line: Promise<unknown> = Promise.resolve();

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
    const still = () => live;
    if (loading.urgent) {
      // Somebody is waiting: everything at once, and no picture is being drawn that could stutter.
      const before = gl.getRenderTarget();
      gl.setRenderTarget(target);
      const ready = gl.compileAsync(group, camera, scene);
      gl.setRenderTarget(before);
      ready.then(show, show);
    } else {
      line = line
        .then(() => mix(gl, group, camera, scene, still))
        .then(() => hand(gl, picturesOf(group), still))
        .then(() => warm(gl, group, camera, scene, still))
        .then(show, show);
    }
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
