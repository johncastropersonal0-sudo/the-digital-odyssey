import { useCallback, useMemo } from "react";
import { useTexture } from "@react-three/drei";
import { RepeatWrapping, Vector2 } from "three";
import { useTick } from "./stone";

const WATER_SIZE = 2400;
const WATER_REPEAT = 110;
const DRIFT = 0.006;

export function Water() {
  const normal = useTexture("/textures/waternormals.jpg");
  const scale = useMemo(() => new Vector2(0.55, 0.55), []);
  useMemo(() => {
    normal.wrapS = normal.wrapT = RepeatWrapping;
    normal.repeat.set(WATER_REPEAT, WATER_REPEAT);
    normal.anisotropy = 8;
    normal.needsUpdate = true;
  }, [normal]);

  const tick = useCallback(
    (_t: number, delta: number) => {
      normal.offset.x += delta * DRIFT;
      normal.offset.y += delta * DRIFT * 0.6;
    },
    [normal],
  );
  useTick(tick);

  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, -160]} receiveShadow>
      <planeGeometry args={[WATER_SIZE, WATER_SIZE]} />
      <meshStandardMaterial
        color="#0a2630"
        roughness={0.06}
        metalness={0.75}
        normalMap={normal}
        normalScale={scale}
        envMapIntensity={1.15}
      />
    </mesh>
  );
}
