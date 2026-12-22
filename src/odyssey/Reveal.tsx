import { useEffect, useRef, useState, type CSSProperties } from "react";
import { onProgress, visibility } from "./progress";

type Run = { text: string; key: boolean };

/** Splits a text into runs, marking the phrases that keep the accent colour. */
function accentRuns(text: string, phrases: string[]): Run[] {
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

/** The text at rest, with its key phrases in the accent colour. */
export function AccentText({ text, phrases }: { text: string; phrases: string[] }) {
  return accentRuns(text, phrases).map((run, i) => (
    <span key={i} className={run.key ? "text-primary" : undefined}>
      {run.text}
    </span>
  ));
}

/**
 * The one way text arrives on this site: word after word, out of a soft glow. It plays when the
 * story enters `range`, and is ready to play again once the story has left it.
 */
export function Reveal({
  text,
  range,
  phrases = [],
  delay = 0,
}: {
  text: string;
  range: [number, number];
  phrases?: string[];
  /** Seconds to wait before the first word. */
  delay?: number;
}) {
  const [on, setOn] = useState(false);
  const last = useRef(false);
  const [from, to] = range;
  useEffect(
    () =>
      onProgress((p) => {
        const now = visibility(p, from, to, 0.001) > 0;
        if (now !== last.current) setOn((last.current = now));
      }),
    [from, to],
  );
  let index = 0;
  return (
    <span className={`reveal ${on ? "is-on" : ""}`}>
      {accentRuns(text, phrases).map((run, i) =>
        run.text.split(/(\s+)/).map((word, j) =>
          word.trim() ? (
            <span
              key={`${i}-${j}`}
              className={`reveal-word ${run.key ? "text-primary" : ""}`}
              style={{ "--wait": `${(delay + index++ * 0.055).toFixed(3)}s` } as CSSProperties}
            >
              {word}
            </span>
          ) : (
            word
          ),
        ),
      )}
    </span>
  );
}
