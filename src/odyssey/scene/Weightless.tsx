import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  Euler,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type InstancedMesh,
} from "three";
import { door, STILL } from "./doorStage";
import { LITE } from "./quality";
import { seaRock } from "./seaRock";
import { useStone, useTick } from "./stone";
import { smooth } from "./track";

const STONES = LITE ? 26 : 54;
const DROPS = LITE ? 150 : 420;
const pick = (i: number, k: number) => {
  const n = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

type Thing = { x: number; z: number; high: number; size: number; late: number; spin: number };
function scatter(count: number, seed: number, small: number, large: number): Thing[] {
  return Array.from({ length: count }, (_, i) => {
    const turn = pick(i, seed) * Math.PI * 2;
    // A ring of open air stays round the visitor, so nothing ever fills the view.
    const far = 9 + Math.pow(pick(i, seed + 1), 0.8) * 46;
    return {
      x: Math.sin(turn) * far,
      z: STILL.z + 24 + Math.cos(turn) * far * 1.1,
      high: 5 + pick(i, seed + 2) * 30,
      size: small + Math.pow(pick(i, seed + 3), 3) * (large - small),
      late: pick(i, seed + 4),
      spin: pick(i, seed + 5) - 0.5,
    };
  });
}

/** Stones and drops of the sea that float up, hang in the still moment, then fall into the sky. */
export function Weightless() {
  const stone = useStone();
  const parts = useMemo(
    () => ({
      rock: seaRock(11),
      ball: new SphereGeometry(0.5, 14, 10),
      water: new MeshStandardMaterial({
        color: "#9fc4d6",
        metalness: 0.94,
        roughness: 0.06,
        envMapIntensity: 1.6,
      }),
      stones: scatter(STONES, 1, 0.5, 4.6),
      drops: scatter(DROPS, 20, 0.1, 0.9),
    }),
    [],
  );
  useEffect(
    () => () => {
      parts.rock.dispose();
      parts.ball.dispose();
      parts.water.dispose();
    },
    [parts],
  );
  const rocks = useRef<InstancedMesh>(null);
  const beads = useRef<InstancedMesh>(null);
  const work = useMemo(
    () => ({ m: new Matrix4(), q: new Quaternion(), e: new Euler(), at: new Vector3(), s: new Vector3() }),
    [],
  );

  useTick(
    useCallback(
      (t: number) => {
        const on = door.t > 0.2 && door.t < 1;
        const lay = (mesh: InstancedMesh | null, things: Thing[], liquid: boolean) => {
          if (!mesh) return;
          mesh.visible = on;
          if (!on) return;
          things.forEach((o, i) => {
            const up = smooth(o.late * 0.4, 0.6 + o.late * 0.4, door.lift);
            const fall = Math.max(0, door.fall * 1.35 - o.late * 0.35);
            // Falling upward gathers speed like any fall.
            const y = -o.size * 0.7 + up * o.high + Math.sin(t * 0.6 + i) * 0.25 * up + fall * fall * 190;
            const turning = t * o.spin * 0.35 * up + o.late * 6;
            work.at.set(o.x, y, o.z);
            work.q.setFromEuler(work.e.set(turning, turning * 0.7 + i, o.spin * 2));
            // Drops wobble while they hang, and stretch when they fall.
            const wave = liquid ? Math.sin(t * 2.6 + i * 1.7) * 0.12 : 0;
            const long = liquid ? 1 + fall * 1.6 + (1 - up) * 0.9 : 1;
            const thin = liquid ? 1 / Math.sqrt(long) : 1;
            work.s.set(o.size * (thin + wave), o.size * long * (1 - wave), o.size * thin);
            if (liquid) work.q.identity();
            work.m.compose(work.at, work.q, work.s);
            mesh.setMatrixAt(i, work.m);
          });
          mesh.instanceMatrix.needsUpdate = true;
        };
        lay(rocks.current, parts.stones, false);
        lay(beads.current, parts.drops, true);
      },
      [parts, work],
    ),
  );

  return (
    <>
      <instancedMesh ref={rocks} args={[parts.rock, stone, STONES]} frustumCulled={false} castShadow />
      <instancedMesh ref={beads} args={[parts.ball, parts.water, DROPS]} frustumCulled={false} />
    </>
  );
}
