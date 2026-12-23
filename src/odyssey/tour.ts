import { crossingAt, archiveAt, forgeAt, journey, JOURNEY_SCREENS, screensAt, signalAt, thresholdAt, travelTo } from "./progress";

/**
 * The one-minute route: the few moments that say who made this, what, how, and how to reach him. It
 * scrolls the same journey by itself, so nothing is left out of the long way.
 */
type Stop = { name: string; from: number; to: number; seconds: number };
export const STOPS: Stop[] = [
  { name: "Who I am", from: thresholdAt(0.625), to: thresholdAt(0.79), seconds: 9 },
  { name: "Soft CD", from: archiveAt(0.205), to: archiveAt(0.292), seconds: 8 },
  { name: "Fushimi Inari Time Travel", from: archiveAt(0.585), to: archiveAt(0.68), seconds: 8 },
  { name: "The Digital Odyssey", from: archiveAt(0.872), to: archiveAt(0.955), seconds: 8 },
  { name: "How I work", from: forgeAt(0.83), to: forgeAt(0.93), seconds: 8 },
  { name: "What I learned", from: crossingAt(0.345), to: crossingAt(0.41), seconds: 10 },
  { name: "Contact", from: signalAt(0.77), to: signalAt(0.77), seconds: 0 },
];

/** Which stop the tour is at, or -1 while there is none. */
type Listener = (stop: number) => void;
let tell: Listener = () => {};
export const onTour = (fn: Listener) => {
  tell = fn;
  return () => {
    tell = () => {};
    stopTour();
  };
};

let run = 0;
export function stopTour() {
  run += 1;
  tell(-1);
}

const put = (story: number) => {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo({ top: (screensAt(story) / JOURNEY_SCREENS) * max, behavior: "auto" });
};

export function startTour() {
  const mine = ++run;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const visit = (i: number) => {
    const stop = STOPS[i];
    if (!stop || mine !== run) return;
    tell(i);
    // With reduced motion it is a row of still pictures.
    const [from, to] = calm ? [(stop.from + stop.to) / 2, (stop.from + stop.to) / 2] : [stop.from, stop.to];
    travelTo(from, () => {
      if (mine !== run) return;
      if (i === STOPS.length - 1) {
        // The visitor is where they can write to him, and takes over from here.
        setTimeout(() => mine === run && stopTour(), 2500);
        return;
      }
      let spent = 0;
      let before = performance.now();
      const step = (now: number) => {
        if (mine !== run) return;
        // Time out of sight does not count.
        spent += Math.min(100, Math.max(0, now - before));
        before = now;
        const k = Math.min(1, spent / (stop.seconds * 1000));
        if (from !== to) {
          put(from + (to - from) * k);
          journey.target = from + (to - from) * k;
        }
        if (k < 1) requestAnimationFrame(step);
        else visit(i + 1);
      };
      requestAnimationFrame(step);
    });
  };
  visit(0);
}
