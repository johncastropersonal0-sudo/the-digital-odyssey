import { ShaderChunk } from "three";

/**
 * Most of the lamps in this world are out most of the time. As it comes, every stone still works out
 * the light of each of them for every single pixel. With this it skips the ones that are dark.
 */
const lamp = "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );";
const [points = "", ...rest] = ShaderChunk.lights_fragment_begin.split(lamp);
if (rest.length && points.includes("getPointLightInfo")) {
  ShaderChunk.lights_fragment_begin = `${points}if ( directLight.visible ) { ${lamp} }${rest.join(lamp)}`;
}
