import { useEffect, useRef, useState, type ReactNode } from "react";
import { Gamepad2, Github, Mail } from "lucide-react";
import { AUTHOR, PROJECTS, mailLink } from "./content";
import { lampSpot, onProgress, signalAt } from "./progress";

const GAME = PROJECTS.find((p) => p.link)?.link;

type Satellite = { name: string; href: string; icon: ReactNode; web: boolean };
const LINKS: Satellite[] = [
  { name: "GitHub", href: AUTHOR.github, icon: <Github />, web: true },
  { name: "Email", href: "", icon: <Mail />, web: false },
  ...(GAME ? [{ name: "Time Travel", href: GAME.href, icon: <Gamepad2 />, web: true }] : []),
];

/** Seconds for one trip round the beacon. */
const ORBIT = 46;

/**
 * The site's links, circling the beacon's lamp. The link itself stays under the pointer: while
 * one is hovered or focused the whole orbit waits, and only the picture inside it jumps.
 */
export function Satellites() {
  const items = useRef<(HTMLAnchorElement | null)[]>([]);
  const list = useRef<HTMLUListElement>(null);
  const held = useRef(false);
  const [tapped, setTapped] = useState("");

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let turn = 0.35;
    let pace = 1;
    let last = performance.now();
    return onProgress((p) => {
      const now = performance.now();
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (p < signalAt(0.8)) return;
      pace += ((held.current || calm ? 0 : 1) - pace) * (1 - Math.exp(-delta * 6));
      turn += ((Math.PI * 2) / ORBIT) * delta * pace;
      const [w, h] = [window.innerWidth, window.innerHeight];
      const wide = Math.min(w * 0.36, h * 0.42, 300);
      // Stay above the heading, however tall the text is on this screen.
      const heading = list.current?.parentElement?.querySelector("h2")?.getBoundingClientRect().top;
      const room = (heading ?? h * 0.6) - lampSpot.y - 46;
      const tall = Math.max(8, Math.min(wide * 0.36, room));
      items.current.forEach((el, i) => {
        if (!el) return;
        const a = turn + (i / LINKS.length) * Math.PI * 2;
        const x = lampSpot.x + Math.sin(a) * wide;
        const y = lampSpot.y + Math.cos(a) * tall;
        const near = (Math.cos(a) + 1) / 2;
        el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(0.86 + near * 0.14).toFixed(3)})`;
        el.style.zIndex = near > 0.5 ? "2" : "1";
      });
    });
  }, []);

  const hold = (on: boolean) => () => {
    held.current = on;
  };

  return (
    <ul ref={list} aria-label="Links">
      {LINKS.map((link, i) => (
        <li key={link.name}>
          <a
            ref={(el) => {
              items.current[i] = el;
            }}
            // The address is only joined when it is needed, to keep it away from harvesters.
            href={link.href || "#email"}
            onClick={(e) => {
              setTapped(link.name);
              if (link.web) return;
              e.preventDefault();
              window.location.href = mailLink();
            }}
            onAnimationEnd={() => setTapped("")}
            onPointerEnter={hold(true)}
            onPointerLeave={hold(false)}
            onFocus={hold(true)}
            onBlur={hold(false)}
            {...(link.web ? { target: "_blank", rel: "noreferrer" } : {})}
            className={`satellite pointer-events-auto absolute top-0 left-0 ${tapped === link.name ? "is-tapped" : ""}`}
          >
            <span className="satellite-ring" aria-hidden />
            <span className="satellite-icon" aria-hidden>
              {link.icon}
            </span>
            <span className="satellite-name font-play">{link.name}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
