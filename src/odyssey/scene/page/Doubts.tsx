import { useCallback, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { journey, loading, SCRAPPED, shareOf } from "../../progress";
import { early } from "../crossStage";
import { CALM } from "../quality";
import { listen, listenToScrap } from "./listen";
import { makeStage, play, playScrap, TEAR, turnedAt, type Stage } from "./stage";
import { paper } from "../../sound";
import { AT, screensIn } from "./timeline";
import { visitor } from "./visitor";

/**
 * The page of doubts, in front of everything else. It has a scene of its own, so while the paper fills
 * the screen the world behind it is not drawn at all.
 */
export function Doubts({ onCover }: { onCover: (covered: boolean) => void }) {
  const { gl } = useThree();
  const stage = useRef<Stage | null>(null);
  const covered = useRef(false);
  const sway = useMemo(() => ({ x: 0, y: 0 }), []);
  const heard = useRef({ d: -9, p: 0, live: false });

  useEffect(() => {
    let live = true;
    loading.count += 1;
    const names = ["Own Hand", "Hand 1", "Hand 2", "Hand 3", "Hand 4"].map((n) => document.fonts.load(`20px "Odyssey ${n}"`));
    Promise.allSettled(names).then(() => {
      if (!live) return;
      stage.current = makeStage(gl);
    });
    visitor.send = (text) => {
      stage.current?.invite(text);
      if (text.trim()) visitor.given = true;
    };
    let counted = true;
    const wait = window.setInterval(() => {
      if (!stage.current?.ready || !counted) return;
      counted = false;
      loading.count -= 1;
      window.clearInterval(wait);
    }, 100);
    return () => {
      live = false;
      window.clearInterval(wait);
      if (counted) loading.count -= 1;
      visitor.send = () => {};
      visitor.show = false;
      stage.current?.dispose();
      stage.current = null;
      if (covered.current) onCover((covered.current = false));
    };
  }, [gl, onCover]);

  useFrame(
    useCallback(
      (state, delta) => {
        const s = stage.current;
        const d = screensIn(journey.current);
        const near = d > -3 && d < AT.end + 1;
        if (s && !s.ready) s.build(near ? 24 : 5);
        const live = Boolean(s?.ready) && d > 0 && d < AT.end;
        const hide = live && d > AT.arrive && d < AT.apart + 0.2;
        if (hide !== covered.current) onCover((covered.current = hide));
        // Later on, the scrap comes back to Soft CD's early picture.
        const p = shareOf(SCRAPPED, journey.current);
        early.turned = turnedAt(p);
        const h = heard.current;
        if (p > 0 && p < 1) listenToScrap(h.p, p, TEAR.rip, TEAR.long);
        if (live) listen(h.d, d, Math.min(delta, 0.1));
        else if (h.live) {
          paper.write(0);
          paper.calm(1);
        }
        heard.current = { d, p, live };
        if (s?.ready && p > 0 && p < 1 && early.high > 0) {
          const { width, height } = state.size;
          playScrap(s, p, state.clock.elapsedTime, width / height, early);
          const clear = gl.autoClear;
          gl.setRenderTarget(null);
          gl.autoClear = false;
          gl.render(s.later, s.lens);
          gl.autoClear = clear;
        }
        if (!live || !s) {
          visitor.show = false;
          return;
        }
        const k = 1 - Math.exp(-delta * 3);
        sway.x += ((CALM ? 0 : state.pointer.x) - sway.x) * k;
        sway.y += ((CALM ? 0 : state.pointer.y) - sway.y) * k;
        const { width, height } = state.size;
        if (!play(s, d, state.clock.elapsedTime, sway, width / height, height * gl.getPixelRatio())) return;
        const clear = gl.autoClear;
        gl.setRenderTarget(null);
        gl.autoClear = false;
        if (hide) gl.clear();
        gl.render(s.scene, s.eye);
        gl.autoClear = clear;
      },
      [gl, onCover, sway],
    ),
    2,
  );
  return null;
}
