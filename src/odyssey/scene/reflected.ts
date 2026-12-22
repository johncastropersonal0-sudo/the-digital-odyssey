/**
 * Things that look different in the water than above it. `before` runs just before the mirror
 * image is drawn and `after` right behind it, so a world can already lie in the sea while the
 * air above is still empty.
 */
export type Reflected = { before: () => void; after: () => void };
export const reflected = new Set<Reflected>();
