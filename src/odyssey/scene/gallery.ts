import { journey } from "../journey";
import { forgeAt } from "../progress";
import { cross } from "./crossStage";
import { smooth } from "./track";

/**
 * 1 while the skills circle the new world. The world and its rings draw together then, so there is
 * open air between them and the discs, and grow back as it lifts off.
 */
export const gallery = () =>
  smooth(forgeAt(0.72), forgeAt(0.8), journey.current) * (1 - smooth(0, 0.07, cross.c));
