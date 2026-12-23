/**
 * The skill the visitor picked in the Forge, shared by the 3D sphere and the page's card, and the
 * one that only has the keyboard's focus for now.
 */
export const chosen = { name: "", peek: "" };
const listeners = new Set<(name: string) => void>();
export function choose(name: string) {
  chosen.name = name;
  listeners.forEach((fn) => fn(name));
}
export function onChosen(fn: (name: string) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
