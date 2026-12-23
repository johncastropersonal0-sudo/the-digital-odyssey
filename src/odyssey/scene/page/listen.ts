import { paper } from "../../sound";
import { AT, BEATS } from "./timeline";

/** Turns the way through the scene into sound. Only what happens forwards makes a noise; back is silent. */
export function listen(before: number, d: number, delta: number) {
  const step = d - before;
  const passed = (at: number) => before < at && d >= at;
  // The pencil is as loud as the lines that are being written at this moment, and as fast.
  let pen = 0;
  if (step > 0) {
    for (const b of BEATS) if (d > b.write && d < b.done) pen += 0.55;
    if (d > AT.quiet && d < AT.written) pen += 0.4;
    if (d > AT.ember && d < AT.said) pen += 0.22;
  }
  paper.write(pen ? Math.min(1, pen * Math.min(1.5, (step / Math.max(0.001, delta)) * 1.4 + 0.25)) : 0);
  if (step <= 0 || step > 1.5) return;
  for (const b of BEATS) if (passed(b.land)) paper.hit(b.hand === "rock" ? 1.4 : 0.8 + 0.3 * Math.random());
  if (passed(AT.last + 0.1)) paper.calm(0);
  if (passed(AT.stop + 0.12)) paper.thud();
  if (passed(AT.held + 0.05)) paper.rip(1.5, 0.3);
  if (passed(AT.burn + 0.1)) {
    paper.burst(2.6, 0.3, 300, 900, 0.5, 0.5);
    paper.burst(2.2, 0.12, 2600, 1800, 0.9, 0.4);
  }
  if (passed(AT.gold)) paper.swell();
  if (passed(AT.apart)) paper.calm(1);
}

/** The rips at Soft CD: only paper, and then quiet. */
export function listenToScrap(before: number, p: number, rips: number[], long: number[]) {
  if (p <= before || p - before > 0.2) return;
  rips.forEach((at, i) => {
    if (before < at + 0.004 && p >= at + 0.004) paper.rip(0.62 - i * 0.09 + (long[i] ?? 0), 0.42 - i * 0.03);
  });
}
