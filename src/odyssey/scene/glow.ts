import { Color, Vector3 } from "three";

/** The light a project's screen throws on the sea, the stones and the air: its colour now, how strong, and where. */
export const glow = { color: new Color("#ffb45e"), power: 0, at: new Vector3(0, 5, -150) };

/** Something heavy meeting the sea, for the live ripples. */
export const splash = { x: 0, z: 0, radius: 1.6, push: 0 };

const from = new Color();
const to = new Color();
/** The film's own average colour at a moment, from the list measured when it was made. */
export function tint(colors: readonly string[], seconds: number, length: number, out: Color) {
  if (!colors.length) return out;
  const at = ((seconds / Math.max(0.1, length)) % 1) * colors.length;
  const i = Math.floor(at);
  from.set(colors[i % colors.length] ?? "#ffffff");
  to.set(colors[(i + 1) % colors.length] ?? "#ffffff");
  return out.copy(from.lerp(to, at - i));
}
