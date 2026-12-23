import { useCallback, useRef } from "react";
import type { HemisphereLight, PointLight } from "three";
import { BEACON, FORGE, GATE_Z } from "../journey";
import { door } from "./doorStage";
import { glow } from "./glow";
import { stage } from "./forgeStage";
import { palette } from "./palette";
import { signal } from "./signalStage";
import { AMBER, useTick } from "./stone";

/**
 * Every lamp in the world. They stay for good, whichever chapter is loaded: adding or removing a
 * light would make every material prepare itself again.
 */
export function Lights() {
  const gate = useRef<PointLight>(null);
  const core = useRef<PointLight>(null);
  const flood = useRef<PointLight>(null);
  const beacon = useRef<PointLight>(null);
  const film = useRef<PointLight>(null);
  const dome = useRef<HemisphereLight>(null);
  useTick(
    useCallback(() => {
      if (gate.current) gate.current.intensity = door.lamp;
      if (core.current) core.current.intensity = stage.lamp;
      if (flood.current) flood.current.intensity = stage.flood;
      if (film.current) {
        film.current.color.copy(glow.color);
        film.current.intensity = 8 * glow.power;
        film.current.position.copy(glow.at);
      }
      const l = beacon.current;
      if (l) {
        const finale = signal.g > 0;
        const lit = Math.max(0, (stage.sky - 0.3) / 0.7);
        // Its light has to carry across the whole sea for the look back over the journey.
        l.intensity = finale ? signal.lamp : 3000 * lit;
        l.distance = finale ? 1400 : 160;
        l.decay = finale ? 1 : 2;
      }
      const d = dome.current;
      if (d) {
        d.color.copy(palette.mid);
        d.groundColor.copy(palette.haze).multiplyScalar(0.5);
        d.intensity = 1.25 * stage.sky;
      }
    }, []),
  );
  return (
    <>
      <hemisphereLight ref={dome} intensity={0} />
      <pointLight ref={gate} color={AMBER} distance={64} decay={2} position={[0, 13, GATE_Z - 3]} />
      <pointLight ref={core} color={AMBER} distance={40} decay={2} position={FORGE} />
      <pointLight ref={flood} color={AMBER} distance={170} decay={1} position={FORGE} />
      <pointLight ref={film} distance={150} decay={0.45} />
      <pointLight ref={beacon} color={AMBER} position={[BEACON[0], 67, BEACON[2]]} />
    </>
  );
}
