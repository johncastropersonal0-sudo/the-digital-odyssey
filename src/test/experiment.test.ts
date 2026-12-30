import { describe, expect, it } from "vitest";
import { alignSignal } from "@/odyssey/experiment";
describe("Optional signal experiment", () => {
  it("aligns only in the announced Ember, Orbit, Beacon order", () => {
    expect(alignSignal(alignSignal(alignSignal(0, "Ember"), "Orbit"), "Beacon")).toBe(3);
  });
  it("restarts the sequence after a wrong point", () => { expect(alignSignal(1, "Beacon")).toBe(0); });
  it("Ember begins a new attempt at any unfinished step", () => { expect(alignSignal(2, "Ember")).toBe(1); });
  it("keeps a completed signal aligned", () => { expect(alignSignal(3, "Orbit")).toBe(3); });
});
