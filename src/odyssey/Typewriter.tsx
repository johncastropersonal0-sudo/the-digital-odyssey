import { useEffect, useMemo, useRef } from "react";
import { onProgress, typing, visibility } from "./progress";
import { LetterSparks } from "./letterSparks";

type Run = { text: string; key: boolean };

/** Splits a text into runs, marking the phrases that keep the accent colour. */
export function accentRuns(text: string, phrases: string[]): Run[] {
  let runs: Run[] = [{ text, key: false }];
  for (const phrase of phrases) {
    runs = runs.flatMap((run) => {
      const at = run.key ? -1 : run.text.indexOf(phrase);
      if (at < 0) return [run];
      return [
        { text: run.text.slice(0, at), key: false },
        { text: phrase, key: true },
        { text: run.text.slice(at + phrase.length), key: false },
      ].filter((r) => r.text);
    });
  }
  return runs;
}

/** The finished paragraph, for the page without 3D and for reduced motion. */
export function AccentText({ text, phrases }: { text: string; phrases: string[] }) {
  return accentRuns(text, phrases).map((run, i) => (
    <span key={i} className={run.key ? "type-key" : undefined}>
      {run.text}
    </span>
  ));
}

const FULL_STOP = 460;
const COMMA = 210;
/** Longest wait to catch up on after a slow frame or a trip to another tab. */
const MAX_LAG = 400;
const CURSOR_LINGERS = 1800;
/** The cursor blinks alone for a moment before the first letter. */
const START_DELAY = 650;

/** Milliseconds before the next letter: a slightly uneven hand that rests at punctuation. */
function restAfter(letter: string, index: number) {
  if (letter === ".") return FULL_STOP;
  if (letter === ",") return COMMA;
  const uneven = Math.sin(index * 12.9898) * 0.5 + 0.5;
  return (letter === " " ? 34 : 22) + uneven * 20;
}

/**
 * A paragraph that types itself while the journey is between `range`. Every letter is laid out
 * from the start and only becomes visible, so nothing on the page moves while it types.
 */
export function Typewriter({
  text,
  phrases,
  range,
  className,
}: {
  text: string;
  phrases: string[];
  range: [number, number];
  className: string;
}) {
  const page = useRef<HTMLParagraphElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const runs = useMemo(() => accentRuns(text, phrases), [text, phrases]);
  const still = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const [from, to] = range;

  useEffect(() => {
    if (still) {
      // Everything is there at once, so the doors need not wait for it.
      typing.share = 1;
      return;
    }
    const sparks = canvas.current ? new LetterSparks(canvas.current) : null;
    const letters = Array.from(page.current?.querySelectorAll<HTMLElement>("[data-letter]") ?? []);
    let next = 0;
    let due = 0;
    let finished = 0;
    const moveCursor = () => {
      const mark = cursor.current;
      const after = letters[next - 1];
      const spot = after ?? letters[0];
      if (!mark || !spot) return;
      const x = spot.offsetLeft + (after ? spot.offsetWidth + 1 : 0);
      mark.style.transform = `translate(${x}px, ${spot.offsetTop}px)`;
    };
    moveCursor();

    const stop = onProgress((p) => {
      sparks?.draw();
      if (finished < 0 || visibility(p, from, to) < 0.4) return;
      const now = performance.now();
      if (!due) due = now + START_DELAY;
      if (next >= letters.length) {
        if (now - finished > CURSOR_LINGERS) {
          cursor.current?.classList.add("is-done");
          finished = -1;
        }
        return;
      }
      // Coming back after a break carries on from here, without a rush of letters.
      due = Math.max(due, now - MAX_LAG);
      const before = next;
      while (now >= due && next < letters.length) {
        const letter = letters[next];
        letter?.classList.add("is-typed");
        if (letter && letter.textContent !== " ") {
          sparks?.burst(
            letter.offsetLeft + letter.offsetWidth / 2,
            letter.offsetTop + letter.offsetHeight * 0.55,
          );
        }
        due += restAfter(letter?.textContent ?? "", next);
        next += 1;
      }
      if (next !== before) moveCursor();
      typing.share = next / letters.length;
      if (next >= letters.length) finished = now;
    });
    return () => {
      stop();
      typing.share = 0;
    };
  }, [from, runs, still, to]);

  if (still) {
    return (
      <p className={className}>
        <AccentText text={text} phrases={phrases} />
      </p>
    );
  }
  return (
    <>
      <p className="sr-only">{text}</p>
      <p ref={page} aria-hidden className={`relative ${className}`}>
        {runs.map((run, i) => (
          <span key={i} className={run.key ? "type-key" : undefined}>
            {Array.from(run.text, (letter, j) => (
              <span key={j} data-letter className="type-letter">
                {letter}
              </span>
            ))}
          </span>
        ))}
        <span ref={cursor} className="type-cursor" />
        <canvas ref={canvas} className="pointer-events-none absolute" />
      </p>
    </>
  );
}
