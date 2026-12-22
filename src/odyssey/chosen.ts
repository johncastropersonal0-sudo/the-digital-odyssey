/** The skill the visitor picked in the Forge, shared by the 3D orbit and the page's card. */
export const chosen = { name: "" };
const listeners = new Set<(name: string) => void>();
export function choose(name: string) {
  chosen.name = name;
  listeners.forEach((fn) => fn(name));
}
export function onChosen(fn: (name: string) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
