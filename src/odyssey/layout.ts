/** Width in pixels that the Forge's caption keeps for itself on the left of a wide screen. */
export function textColumn(width: number, height: number) {
  if (width < height || width < 640) return 0;
  const inset = width < 768 ? 24 : 56;
  return Math.min(width * 0.38, inset + 368);
}
