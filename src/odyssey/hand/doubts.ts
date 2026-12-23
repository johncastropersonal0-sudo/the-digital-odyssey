import type { Hand, How } from "./write";

type Said = { text: string; hand: Hand; how: How; red?: boolean; /** Also there on a phone. */ small?: boolean };
/** Every doubt in the order it came, how it was written, and by which stage of the hand. */
// prettier-ignore
export const DOUBTS: Said[] = [
  { text: "i can't do it", hand: "own", how: "careful", small: true },
  { text: "it's too hard", hand: "own", how: "twice", small: true },
  { text: "i'm too tired", hand: "own", how: "trail" },
  { text: "maybe later", hand: "own", how: "stall", small: true },
  { text: "i don't get this", hand: "own", how: "fix" },
  { text: "it looks weird", hand: "own", how: "rush" },
  { text: "is it even good?", hand: "own", how: "under", small: true },
  { text: "what if nobody likes it", hand: "own", how: "press" },
  { text: "why won't it work??", hand: "gloria", how: "rush" },
  { text: "it's broken AGAIN", hand: "gloria", how: "under", red: true },
  { text: "this is taking forever", hand: "gloria", how: "trail" },
  { text: "i'll never finish", hand: "gloria", how: "careful", small: true },
  { text: "it worked yesterday!!", hand: "gloria", how: "rush" },
  { text: "maybe i should quit", hand: "gloria", how: "stall", small: true },
  { text: "i have no idea what i'm doing", hand: "gloria", how: "fix" },
  { text: "everyone else is better", hand: "gloria", how: "twice" },
  { text: "START OVER??", hand: "rock", how: "press", small: true },
  { text: "one bug fixed, five more", hand: "gloria", how: "rush" },
  { text: "what if they laugh", hand: "reenie", how: "trail", red: true },
  { text: "I'M STUCK", hand: "rock", how: "under", small: true },
  { text: "it's too big for me", hand: "reenie", how: "stall" },
  { text: "i'll do it tomorrow", hand: "reenie", how: "rush" },
  { text: "i messed it up", hand: "reenie", how: "fix", small: true },
  { text: "my brain hurts", hand: "reenie", how: "twice", small: true },
  { text: "why is it lagging", hand: "reenie", how: "careful" },
  { text: "i fixed it and it broke", hand: "reenie", how: "rush" },
  { text: "WHERE IS THE BUG", hand: "rock", how: "press", red: true, small: true },
  { text: "it's not like i imagined", hand: "reenie", how: "trail" },
  { text: "so many errors", hand: "reenie", how: "twice" },
  { text: "i can't focus", hand: "reenie", how: "rush" },
  { text: "just one thing. please work", hand: "reenie", how: "fix" },
  { text: "it's still not done", hand: "reenie", how: "under" },
  { text: "I DON'T KNOW HOW", hand: "rock", how: "press", small: true },
  { text: "too many ideas", hand: "reenie", how: "rush" },
  { text: "why did i start this", hand: "reenie", how: "stall", small: true },
];

/** How the hand comes apart from the first doubt to the last. */
export const paceOf = (i: number) => (i < 4 ? 1 : 1 + 1.9 * Math.min(1, (i - 3) / 22));
export const messOf = (i: number) => (i < 4 ? 0.15 : i < 8 ? 0.4 + (i - 4) * 0.08 : 0.1 + 0.42 * Math.min(1, (i - 8) / 20));
