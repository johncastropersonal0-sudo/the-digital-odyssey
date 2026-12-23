import { useCallback, useEffect, useMemo, useRef } from "react";
import { LatheGeometry, Vector2, type BufferGeometry, type Group } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FORGE } from "../journey";
import { PILLAR_COUNT, pillarAngle, stage } from "./forgeStage";
import { projectUVs } from "./gateStone";
import { noiseTexture } from "./noise";
import { useStone, useTick } from "./stone";

/** Rings of stone with open water between them, joined by a causeway to every pillar. */
const TERRACES = [
  { from: 7.6, to: 14.2 },
  { from: 18.6, to: 25.4 },
  { from: 30.4, to: 40.2 },
];
/** Where the metal runs: the middle of each ring, and along each causeway. */
const CHANNELS = [10.9, 22, 35.3];
const TOP = 0.5;
const SUNK = -4.5;
const DEEP = 3.4;

function floorStone() {
  const parts: BufferGeometry[] = [];
  for (const { from, to } of TERRACES) {
    // prettier-ignore
    const edge: [number, number][] = [
      [from, -DEEP], [from, -0.24], [from + 0.24, 0], [to - 0.24, 0], [to, -0.24], [to, -DEEP],
    ];
    const g = new LatheGeometry(
      edge.flatMap(([r, y]) => [new Vector2(r, y), new Vector2(r, y)]),
      144,
    ).toNonIndexed();
    projectUVs(g, from * 0.13);
    parts.push(g);
  }
  for (let i = 0; i < PILLAR_COUNT; i++) {
    const [near, far] = [8.4, 45];
    const g = new RoundedBoxGeometry(3.3, DEEP, far - near, 1, 0.16);
    projectUVs(g, i * 0.17);
    g.translate(0, -DEEP / 2 - 0.05, (near + far) / 2);
    g.rotateY(pillarAngle(i));
    parts.push(g);
  }
  for (const g of parts) g.clearGroups();
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

/** The Forge's floor. It climbs out of the sea, and molten light runs through cuts in the stone. */
export function Floor() {
  const stone = useStone();
  const parts = useMemo(() => {
    const flow = {
      uRun: { value: 0 },
      uHeat: { value: 0 },
      uTime: { value: 0 },
      uNoise: { value: noiseTexture() },
    };
    const material = stone.clone();
    material.color.set("#8f8a86");
    material.roughness = 0.72;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, flow);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vLaid;\nvarying float vTop;")
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvLaid = position;\nvTop = normal.y;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `#include <common>
          varying vec3 vLaid;
          varying float vTop;
          uniform float uRun, uHeat, uTime;
          uniform sampler2D uNoise;
          /** Distance from the middle of the nearest channel. */
          float channel(vec2 at) {
            float r = length(at);
            float d = min(abs(r - ${CHANNELS[0]?.toFixed(1)}), min(abs(r - ${CHANNELS[1]?.toFixed(1)}), abs(r - ${CHANNELS[2]?.toFixed(1)})));
            float slice = 6.2831853 / ${PILLAR_COUNT.toFixed(1)};
            float a = mod(atan(at.x, at.y), slice) - slice * 0.5;
            d = min(d, abs(r * sin(a)));
            // Short teeth on the outer ring, like marks on a dial.
            float tooth = 6.2831853 / 96.0;
            float b = mod(atan(at.x, at.y), tooth) - tooth * 0.5;
            return min(d, max(abs(r * sin(b)) + 0.16, abs(r - 37.4) - 0.9));
          }`,
        )
        .replace(
          "#include <map_fragment>",
          /* glsl */ `#include <map_fragment>
          float cut = channel(vLaid.xz);
          float face = smoothstep(0.5, 0.9, vTop);
          diffuseColor.rgb *= mix(1.0, 0.22 + 0.78 * smoothstep(0.26, 0.42, cut), face);`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `#include <emissivemap_fragment>
          float far = length(vLaid.xz);
          float front = uRun * 54.0;
          float noise = texture2D(uNoise, vLaid.xz * 0.045 + uTime * 0.004).g;
          float filled = (1.0 - smoothstep(front - 2.6, front + 0.4, far + (noise - 0.5) * 3.0));
          float stream = texture2D(uNoise, vec2(atan(vLaid.x, vLaid.z) * 1.6, far * 0.09 - uTime * 0.05)).g;
          float metal = (1.0 - smoothstep(0.06, 0.33, cut)) * (0.45 + 1.1 * smoothstep(0.3, 0.7, stream));
          float spill = exp(-cut * cut * 1.4) * 0.12;
          float head = exp(-pow((far - front) / 1.1, 2.0)) * (1.0 - smoothstep(0.1, 0.4, cut)) * step(0.001, uRun);
          vec3 molten = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.6, 0.24), clamp(metal * (0.35 + uHeat * 0.3), 0.0, 1.0));
          totalEmissiveRadiance += face * uHeat * (molten * metal * 2.0 + vec3(1.0, 0.24, 0.05) * spill) * filled;
          totalEmissiveRadiance += face * uHeat * vec3(1.0, 0.72, 0.4) * head * 2.0;`,
        );
    };
    return { geometry: floorStone(), material, flow };
  }, [stone]);
  useEffect(
    () => () => {
      parts.geometry.dispose();
      parts.material.dispose();
    },
    [parts],
  );

  const body = useRef<Group>(null);
  const tick = useCallback(
    (t: number) => {
      const g = body.current;
      if (!g) return;
      g.visible = stage.standing && (stage.floor > 0);
      if (!g.visible) return;
      g.position.y = SUNK + (TOP - SUNK) * stage.floor;
      parts.flow.uRun.value = stage.run;
      parts.flow.uHeat.value = stage.embersLeft;
      parts.flow.uTime.value = t;
    },
    [parts],
  );
  useTick(tick);

  return (
    <group ref={body} position={[FORGE[0], SUNK, FORGE[2]]} visible={false}>
      <mesh geometry={parts.geometry} material={parts.material} frustumCulled={false} />
    </group>
  );
}
