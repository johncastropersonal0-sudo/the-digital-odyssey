/** A deliberately untimed, local-only signal puzzle. */
export const SIGNAL_ORDER = ["Ember", "Orbit", "Beacon"] as const;
export type SignalName = (typeof SIGNAL_ORDER)[number];
export function alignSignal(progress: number, chosen: SignalName): number {
  if (progress >= SIGNAL_ORDER.length) return SIGNAL_ORDER.length;
  return chosen === SIGNAL_ORDER[progress] ? progress + 1 : chosen === SIGNAL_ORDER[0] ? 1 : 0;
}
