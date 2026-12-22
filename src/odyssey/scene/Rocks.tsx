import { useLayoutEffect, useMemo, useRef } from "react";
import {
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
  type InstancedMesh,
} from "three";
import { FORGE } from "../journey";
import { BASIN_RADIUS } from "./forgeStage";
import { seaRock } from "./seaRock";
import { useStone } from "./stone";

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

/** Keeps the Forge's basin open water, so the camera and the pillars have it to themselves. */
function clearBasin(rocks: Placement[]) {
  return rocks.map((rock) => {
    const reach = BASIN_RADIUS + 14 + rock.size / 2;
    const dz = rock.z - FORGE[2];
    if (Math.hypot(rock.x, dz) >= reach) return rock;
    return { ...rock, x: Math.sign(rock.x) * Math.sqrt(Math.max(0, reach * reach - dz * dz)) };
  });
}

const NEAR = clearBasin(scatter(11, 18, 30, 66, 9, 26));
const MID = [
  ...clearBasin(scatter(23, 8, 55, 130, 30, 60)),
  // The outcrop the astrolabe floats above.
  { x: 0, z: -210, size: 15, yaw: 0.6, sink: 0.3, tilt: 0, top: 4 },
];
const FAR = scatter(37, 12, 120, 330, 60, 130);

/** One field of rocks: a single carved shape, turned and sized differently each time. */
function Field({ seed, placements }: { seed: number; placements: Placement[] }) {
  const ref = useRef<InstancedMesh>(null);
  const stone = useStone();
  const shape = useMemo(() => seaRock(seed), [seed]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    const q = new Quaternion();
    const e = new Euler();
    placements.forEach((p, i) => {
      // The shape is one unit tall and stands on zero.
      q.setFromEuler(e.set(p.tilt, p.yaw, p.tilt * 0.5));
      const tall = p.top ?? p.size * 1.05;
      m.compose(new Vector3(p.x, -p.sink * tall, p.z), q, new Vector3(p.size, tall, p.size));
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [placements]);

  return (
    <instancedMesh ref={ref} args={[shape, stone, placements.length]} castShadow receiveShadow />
  );
}

export function Rocks() {
  return (
    <>
      <Field seed={3} placements={NEAR} />
      <Field seed={7} placements={MID} />
      <Field seed={5} placements={FAR} />
    </>
  );
}
