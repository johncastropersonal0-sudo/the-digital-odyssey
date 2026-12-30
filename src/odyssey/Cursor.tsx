import { useEffect, useRef } from "react";
import { glow } from "./scene/glow";

type Mode = "idle" | "link" | "drag" | "throw" | "view" | "text";

const LABELS: Record<Mode, string> = {
  idle: "",
  link: "",
  drag: "Drag",
  throw: "Throw",
  view: "View",
  text: "",
};

function modeFor(target: EventTarget | null): Mode {
  if (!(target instanceof Element)) return "idle";
  if (target.closest("input:not([type='range']), textarea, [contenteditable='true']")) return "text";
  if (target.closest(".plane-room, [data-cursor='throw']")) return "throw";
  if (target.closest(".past-dial, .compare, [data-cursor='drag']")) return "drag";
  if (target.closest("[data-cursor='view']")) return "view";
  if (target.closest("a, button, [role='button'], summary")) return "link";
  return "idle";
}

/**
 * Quiet editorial ring cursor for fine pointers. It trails softly with compositor transforms,
 * tints subtly with the active project's light on the sea, and whispers contextual action hints.
 */
export function Cursor() {
  const ring = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = ring.current;
    const core = dot.current;
    const text = label.current;
    if (!root || !core || !text) return;
    document.documentElement.classList.add("has-custom-cursor");

    let tx = -100;
    let ty = -100;
    let rx = -100;
    let ry = -100;
    let seen = false;
    let pressed = false;
    let current: Mode = "idle";
    let frame = 0;

    const applyMode = (next: Mode) => {
      if (next === current) return;
      current = next;
      root.dataset["mode"] = next;
      text.textContent = LABELS[next];
    };

    let activeMag: HTMLElement | null = null;
    const clearMag = () => {
      if (activeMag) {
        activeMag.style.removeProperty("--mag-x");
        activeMag.style.removeProperty("--mag-y");
        activeMag = null;
      }
    };

    const onMove = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      if (!seen) {
        rx = tx;
        ry = ty;
        seen = true;
        root.classList.add("is-seen");
        core.classList.add("is-seen");
      }
      applyMode(modeFor(e.target));

      if (!calm && e.target instanceof Element) {
        const mag = e.target.closest<HTMLElement>(".odyssey-button, [data-magnetic]");
        if (mag !== activeMag) clearMag();
        if (mag) {
          const rect = mag.getBoundingClientRect();
          const ox = ((e.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width)) * 9;
          const oy = ((e.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height)) * 7;
          mag.style.setProperty("--mag-x", `${ox.toFixed(1)}px`);
          mag.style.setProperty("--mag-y", `${oy.toFixed(1)}px`);
          activeMag = mag;
        }
      }
    };
    const onDown = () => {
      pressed = true;
      root.classList.add("is-pressed");
    };
    const onUp = () => {
      pressed = false;
      root.classList.remove("is-pressed");
    };
    const onLeave = () => {
      clearMag();
      root.classList.remove("is-seen");
      core.classList.remove("is-seen");
    };
    const onEnter = () => {
      if (seen) {
        root.classList.add("is-seen");
        core.classList.add("is-seen");
      }
    };

    const tick = () => {
      const follow = calm ? 1 : 0.16;
      rx += (tx - rx) * follow;
      ry += (ty - ry) * follow;
      root.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0) scale(${pressed ? 0.86 : 1})`;
      core.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;

      // Subtly borrow the active project's sea-glow tint when inside the Archive.
      if (glow.power > 0.08) {
        root.style.setProperty("--cursor-tint", `#${glow.color.getHexString()}`);
      } else {
        root.style.removeProperty("--cursor-tint");
      }
      frame = requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    document.addEventListener("pointerenter", onEnter);
    frame = requestAnimationFrame(tick);

    return () => {
      clearMag();
      document.documentElement.classList.remove("has-custom-cursor");
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("pointerenter", onEnter);
    };
  }, []);

  return (
    <>
      <div ref={ring} aria-hidden className="odyssey-cursor" data-mode="idle">
        <span ref={label} className="odyssey-cursor-label" />
      </div>
      <div ref={dot} aria-hidden className="odyssey-cursor-dot" />
    </>
  );
}
