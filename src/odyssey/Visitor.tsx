import { useEffect, useRef, useState } from "react";
import { onProgress } from "./progress";
import { visitor } from "./scene/page/visitor";

/**
 * The one empty line on the page of doubts. What is written here goes into the picture and burns with
 * the rest. It never leaves this browser, is kept nowhere, and nobody has to write anything.
 */
export function Visitor() {
  const form = useRef<HTMLFormElement>(null);
  const [text, setText] = useState("");
  const words = useRef("");
  words.current = text;
  const shown = useRef(false);
  const give = () => {
    if (!words.current.trim()) return;
    visitor.send(words.current);
    setText("");
  };
  useEffect(
    () =>
      onProgress(() => {
        const el = form.current;
        if (!el) return;
        if (visitor.show !== shown.current) {
          shown.current = visitor.show;
          el.classList.toggle("is-on", visitor.show);
          el.inert = !visitor.show;
          // Scrolled on with something still on the line: it goes with the others.
          if (!visitor.show) {
            give();
            (document.activeElement as HTMLElement | null)?.blur?.();
          }
        }
        if (!visitor.show) return;
        el.style.left = `${visitor.x}%`;
        el.style.top = `${visitor.y}%`;
        el.style.width = `${visitor.wide}%`;
        el.style.setProperty("--line", `${visitor.size}svh`);
      }),
    [],
  );
  return (
    <form
      ref={form}
      inert
      autoComplete="off"
      className="visitor"
      onSubmit={(e) => {
        e.preventDefault();
        give();
      }}
    >
      <input
        aria-label="what's yours? One doubt of your own. Only you can see this."
        placeholder="what's yours?"
        maxLength={40}
        value={text}
        spellCheck={false}
        autoCapitalize="none"
        autoComplete="off"
        enterKeyHint="done"
        onChange={(e) => setText(e.target.value)}
      />
      <span aria-hidden>only you can see this</span>
    </form>
  );
}
