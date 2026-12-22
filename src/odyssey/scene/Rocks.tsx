import { Component, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import {
  Box3,
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type InstancedMesh,
  type Material,
  type Mesh,
} from "three";
import boulder from "@/assets/models/boulder_01.glb.asset.json";
import rockFace from "@/assets/models/rock_face_02.glb.asset.json";
import rock07 from "@/assets/models/rock_07.glb.asset.json";
import { FORGE, PANEL_SPOTS } from "../journey";
import { BASIN_RADIUS } from "./forgeStage";
import { useStone } from "./stone";
import { standInRock } from "./standInRock";

type Placement = {
  x: number;
  z: number;
  size: number;
  yaw: number;
  sink: number;
  tilt: number;
  /** Cap on how high the rock stands, whatever the shape of the model. */
  top?: number;
};

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sea stacks flanking the route; the corridor the camera uses stays clear. */
function scatter(seed: number, count: number, near: number, far: number, minSize: number, maxSize: number) {
  const r = rng(seed);
  const out: Placement[] = [];
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const dist = near + r() * (far - near);
    const size = Math.min(minSize + r() * (maxSize - minSize), (dist - 15) * 1.6);
    out.push({
      x: side * dist,
      z: 50 - ((i + r()) / count) * 470,
      size,
      yaw: r() * Math.PI * 2,
      sink: 0.12 + r() * 0.2,
      tilt: (r() - 0.5) * 0.25,
    });
  }
  return out;
}

/** Moves any rock that would stand in front of a project screen further out. */
function clearScreens(rocks: Placement[]) {
  return rocks.map((rock) => {
    for (const { position } of PANEL_SPOTS) {
      const [x, , z] = position;
      const reach = Math.abs(x) + 11 + rock.size / 2;
      const beside = Math.sign(rock.x) === Math.sign(x) && Math.abs(rock.z - z) < 14 + rock.size / 2;
      if (beside && Math.abs(rock.x) < reach) return { ...rock, x: Math.sign(x) * reach };
    }
    return rock;
  });
}

/** Keeps the Forge's basin open water, so the camera and the pillars have it to themselves. */
function clearBasin(rocks: Placement[]) {
  return rocks.map((rock) => {
    const reach = BASIN_RADIUS + 14 + rock.size / 2;
    const dz = rock.z - FORGE[2];
    if (Math.hypot(rock.x, dz) >= reach) return rock;
    return { ...rock, x: Math.sign(rock.x) * Math.sqrt(Math.max(0, reach * reach - dz * dz)) };
  });
}

const NEAR = clearBasin(clearScreens(scatter(11, 18, 24, 60, 9, 26)));
const MID = [
  ...clearBasin(scatter(23, 8, 55, 130, 30, 60)),
  // The outcrop the astrolabe floats above.
  { x: 0, z: -210, size: 15, yaw: 0.6, sink: 0.3, tilt: 0, top: 4 },
];
const FAR = scatter(37, 12, 120, 330, 60, 130);

type Source = { geometry: BufferGeometry; material: Material };

/** Rocks from a scanned model. */
function Scan({ url, placements }: { url: string; placements: Placement[] }) {
  const { scene } = useGLTF(url);
  const source = useMemo(() => {
    let found: Mesh | undefined;
    scene.traverse((o) => {
      const m = o as Mesh;
      if (!found && m.isMesh) found = m;
    });
    return found ? { geometry: found.geometry, material: found.material as Material } : null;
  }, [scene]);
  return source ? <Field model={source} placements={placements} /> : null;
}

/** The same rocks from a simple shape, when the scan did not arrive. */
function StandIn({ placements }: { placements: Placement[] }) {
  const material = useStone();
  const geometry = useMemo(() => standInRock(), []);
  const source = useMemo(() => ({ geometry, material }), [geometry, material]);
  return <Field model={source} placements={placements} />;
}

class ScanBoundary extends Component<{ fallback: ReactNode; children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Field({ model, placements }: { model: Source; placements: Placement[] }) {
  const ref = useRef<InstancedMesh>(null);

  const source = useMemo(() => {
    const { geometry, material } = model;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox ?? new Box3();
    const dims = box.getSize(new Vector3());
    return {
      geometry,
      material,
      center: box.getCenter(new Vector3()),
      minY: box.min.y,
      unit: 1 / Math.max(dims.x, dims.y, dims.z, 0.0001),
      height: dims.y,
    };
  }, [model]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    const recentre = new Matrix4().makeTranslation(-source.center.x, -source.minY, -source.center.z);
    const q = new Quaternion();
    const e = new Euler();
    placements.forEach((p, i) => {
      const s = p.size * source.unit;
      e.set(p.tilt, p.yaw, p.tilt * 0.5);
      q.setFromEuler(e);
      const tall = source.height * s * (1.25 - p.sink);
      const squash = p.top ? Math.min(1, p.top / tall) : 1;
      m.compose(
        new Vector3(p.x, -p.sink * source.height * s * squash, p.z),
        q,
        new Vector3(s, s * 1.25 * squash, s),
      );
      m.multiply(recentre);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [placements, source]);

  return (
    <instancedMesh
      ref={ref}
      args={[source.geometry, source.material, placements.length]}
      castShadow
      receiveShadow
    />
  );
}

const FIELDS = [
  { url: rock07.url, placements: NEAR },
  { url: boulder.url, placements: MID },
  { url: rockFace.url, placements: FAR },
];

export function Rocks() {
  return FIELDS.map(({ url, placements }) => (
    <ScanBoundary key={url} fallback={<StandIn placements={placements} />}>
      <Scan url={url} placements={placements} />
    </ScanBoundary>
  ));
}
