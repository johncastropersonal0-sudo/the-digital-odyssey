import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { AUTHOR, LETTERBOX, mailAddress } from "./content";
import { launches } from "./scene/launches";
import { GREETING } from "./season";
import { paper } from "./sound";

type State = "writing" | "folding" | "holding" | "flying" | "sent" | "handed" | "lost";
const STAMPS = ["an idea", "a request for help", "just hi", ...(GREETING ? [GREETING] : [])];
const FOLDS = 1150;
const FLIGHT = 1.9;
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Words = { name: string; email: string; message: string; about: string; trap: string };

/** Tries again by itself when the connection drops or the service is busy. A clear "no" is not asked twice. */
async function deliver(words: Words) {
  for (let turn = 0; ; turn++) {
    try {
      return await post(words);
    } catch (e) {
      const again = e instanceof TypeError || (e instanceof Error && e.message === "busy");
      if (!again || turn >= 3) throw e;
      await new Promise((next) => setTimeout(next, 900 * 2 ** turn));
    }
  }
}

/** Straight into the inbox. The service answers "success" as a word, even when it could not deliver. */
async function post(words: Words) {
  const answer = await fetch(`${LETTERBOX}${mailAddress()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      _subject: `${words.about ? `${words.about}: ` : ""}a letter from ${words.name || "your portfolio"}`,
      _template: "table",
      _captcha: "false",
      _honey: words.trap,
      name: words.name || "somebody without a name",
      ...(words.email ? { email: words.email } : {}),
      ...(words.about ? { about: words.about } : {}),
      message: words.message,
    }),
  });
  if (answer.status >= 500 || answer.status === 429) throw new Error("busy");
  const said: { success?: unknown } = await answer.json();
  if (!answer.ok || String(said.success) !== "true") throw new Error("not delivered");
}

/** The folded letter: it hangs in the air, is thrown by hand, and finds its own way to the tower. */
function Plane({ onThrow, onLand }: { onThrow: () => void; onLand: () => void }) {
  const body = useRef<HTMLDivElement>(null);
  const trail = useRef<SVGPolylineElement>(null);
  const [hint, setHint] = useState("grab it and throw it");
  const [gone, setGone] = useState(false);
  const run = useRef({ x: 0, y: 0, vx: 0, vy: 0, held: false, flying: 0, turn: -14, seen: [] as [number, number, number][], path: [] as string[], over: false });

  const launch = useCallback(
    (vx: number, vy: number) => {
      const s = run.current;
      if (s.flying) return;
      const speed = Math.hypot(vx, vy) || 1;
      const kept = Math.min(1700, Math.max(750, speed)) / speed;
      s.vx = vx * kept;
      s.vy = vy * kept;
      s.held = false;
      s.flying = 0.0001;
      setGone(true);
      paper.burst(0.7, 0.24, 900, 3200, 0, 0.05);
      onThrow();
    },
    [onThrow],
  );

  useEffect(() => {
    const s = run.current;
    let next = 0;
    let last = performance.now();
    s.x = window.innerWidth / 2;
    s.y = window.innerHeight * 0.56;
    const draw = (now: number) => {
      next = requestAnimationFrame(draw);
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const [w, h] = [window.innerWidth, window.innerHeight];
      let size = 1;
      if (s.flying) {
        s.flying += dt;
        const k = Math.min(1, s.flying / FLIGHT);
        // First it goes where it was thrown. Then the light on the tower pulls it in.
        const [tx, ty] = [w * 0.5, h * 0.33];
        const left = Math.max(0.05, FLIGHT - s.flying);
        const pull = 1 - Math.exp(-dt * (0.6 + 15 * k * k));
        s.vx += ((tx - s.x) / left - s.vx) * pull;
        s.vy += ((ty - s.y) / left - s.vy) * pull;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        size = 0.03 + 0.97 * (1 - k) ** 1.5;
        s.path.push(`${s.x.toFixed(1)},${s.y.toFixed(1)}`);
        if (trail.current) {
          trail.current.setAttribute("points", s.path.join(" "));
          trail.current.style.opacity = String(0.85 * (1 - k * k));
        }
        if (k >= 1 && !s.over) {
          s.over = true;
          cancelAnimationFrame(next);
          onLand();
          return;
        }
      } else if (!s.held) {
        // Hanging in the air, always finding its way back to the middle.
        const [hx, hy] = [w * 0.5 + Math.sin(now / 900) * 14, h * 0.56 + Math.sin(now / 620) * 10];
        s.vx += ((hx - s.x) * 26 - s.vx * 6) * dt;
        s.vy += ((hy - s.y) * 26 - s.vy * 6) * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      const fast = Math.hypot(s.vx, s.vy);
      const aim = s.flying || (s.held && fast > 120) ? (Math.atan2(s.vx, -s.vy) * 180) / Math.PI : -14 + Math.sin(now / 1100) * 6;
      s.turn += (((aim - s.turn + 540) % 360) - 180) * (1 - Math.exp(-dt * (s.flying ? 14 : 8)));
      if (body.current) {
        body.current.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%) rotate(${s.turn}deg) rotateX(${s.flying ? 34 : 18}deg) rotateY(${Math.sin(now / 700) * 16}deg) scale(${size})`;
      }
    };
    next = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(next);
  }, [onLand]);

  const move = (e: PointerEvent) => {
    const s = run.current;
    if (!s.held) return;
    const now = performance.now();
    s.seen.push([now, e.clientX, e.clientY]);
    while (s.seen.length > 2 && now - (s.seen[0]?.[0] ?? 0) > 90) s.seen.shift();
    const first = s.seen[0];
    if (first && now > first[0]) {
      s.vx = ((e.clientX - first[1]) / (now - first[0])) * 1000;
      s.vy = ((e.clientY - first[2]) / (now - first[0])) * 1000;
    }
    s.x = e.clientX;
    s.y = e.clientY;
  };
  const drop = () => {
    const s = run.current;
    if (!s.held) return;
    s.held = false;
    const rested = performance.now() - (s.seen.at(-1)?.[0] ?? 0) > 120;
    if (!rested && Math.hypot(s.vx, s.vy) > 320) launch(s.vx, s.vy);
    else setHint("a little harder");
  };

  return (
    <div className="plane-room">
      <svg aria-hidden className="plane-trail">
        <polyline ref={trail} />
      </svg>
      <div
        ref={body}
        className={`plane ${gone ? "is-gone" : ""}`}
        onPointerDown={(e) => {
          const s = run.current;
          if (s.flying) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          s.held = true;
          s.seen = [];
          s.vx = s.vy = 0;
        }}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        <i />
      </div>
      {!gone && (
        <div className="plane-hint">
          <p>{hint}</p>
          <button type="button" className="odyssey-button" autoFocus onClick={() => launch(520, -820)}>
            Throw it for me
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * A sheet of paper to write on. What is typed appears in his handwriting. It folds into a plane, the
 * visitor throws it at the tower, and it lands in his inbox. If the service cannot be reached, the
 * visitor's own email app takes over. Nothing of it is kept here.
 */
export function Letter({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const sheet = useRef<HTMLFormElement>(null);
  const [state, setState] = useState<State>("writing");
  const [words, setWords] = useState<Words>({ name: "", email: "", message: "", about: "", trap: "" });
  const [copied, setCopied] = useState(false);
  const [landed, setLanded] = useState(false);
  const result = useRef<Promise<State> | null>(null);
  const hush = useRef(0);
  const change = (part: Partial<Words>) => {
    setWords((old) => ({ ...old, ...part }));
    // The pencil is heard for as long as somebody types.
    paper.write(0.7);
    window.clearTimeout(hush.current);
    hush.current = window.setTimeout(() => paper.write(0), 110);
  };

  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    const root = document.documentElement;
    setState("writing");
    setCopied(false);
    setLanded(false);
    dialog?.showModal();
    root.style.overflow = "hidden";
    return () => {
      dialog?.close();
      root.style.overflow = "";
    };
  }, [open]);

  const letter = () => [words.message.trim(), words.name.trim(), words.email.trim()].filter(Boolean).join("\n\n");
  const mail = () =>
    `mailto:${mailAddress()}?subject=${encodeURIComponent(`${words.about ? `${words.about}: ` : ""}a letter from ${words.name.trim() || "your portfolio"}`)}&body=${encodeURIComponent(letter())}`;

  const away = useCallback(() => {
    result.current = deliver({ ...words, name: words.name.trim(), email: words.email.trim(), message: words.message.trim() }).then(
      () => "sent" as const,
      () => "lost" as const,
    );
    setState("flying");
  }, [words]);
  const arrive = useCallback(() => {
    setLanded(true);
    paper.tone(660, 1.8, 0.14, 0.02, 880);
    paper.tone(990, 2.2, 0.08, 0.06, 1320);
    void result.current?.then((how) => {
      if (how === "sent") {
        // One more light over the sea at the end of the journey.
        launches.waiting += 1;
        setWords({ name: "", email: "", message: "", about: "", trap: "" });
      }
      setTimeout(() => setState(how), 500);
    });
  }, []);
  const fold = () => {
    if (!words.message.trim() || state !== "writing") return;
    if (still()) {
      away();
      arrive();
      return;
    }
    setState("folding");
    paper.burst(0.35, 0.3, 1400, 2600, 0.6);
    setTimeout(() => paper.burst(0.3, 0.26, 1700, 900, 0.5), 480);
    setTimeout(() => setState((now) => (now === "folding" ? "holding" : now)), FOLDS);
  };
  /** The sheet leans a little towards the pointer. */
  const lean = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !sheet.current || state !== "writing") return;
    sheet.current.style.setProperty("--lean-y", `${((e.clientX / window.innerWidth - 0.5) * 9).toFixed(2)}deg`);
    sheet.current.style.setProperty("--lean-x", `${((0.5 - e.clientY / window.innerHeight) * 7).toFixed(2)}deg`);
  };

  const onPaper = state === "writing" || state === "folding";
  const inAir = state === "holding" || (state === "flying" && !still());
  return (
    <dialog
      ref={ref}
      aria-label={`Write to ${AUTHOR.short}`}
      className="letter"
      onPointerMove={lean}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && onPaper && !words.message.trim()) onClose();
      }}
    >
      {open && onPaper && (
        <form
          ref={sheet}
          className={`letter-sheet ${state === "folding" ? "is-folding" : ""}`}
          onSubmit={(e) => {
            e.preventDefault();
            fold();
          }}
        >
          {words.about && (
            <span key={words.about} aria-hidden className="letter-mark">
              {words.about}
            </span>
          )}
          <h2 className="letter-hello">hi {AUTHOR.short.toLowerCase()}.</h2>
          <textarea
            className="letter-words"
            aria-label="Your message"
            placeholder="write anything. it turns into my handwriting."
            required
            autoFocus
            maxLength={1500}
            value={words.message}
            onChange={(e) => change({ message: e.target.value })}
          />
          <div className="letter-from">
            <input aria-label="Your name" placeholder="your name" autoComplete="name" maxLength={60} value={words.name} onChange={(e) => change({ name: e.target.value })} />
            <input
              type="email"
              aria-label="Your email, if you want an answer"
              placeholder="your email"
              autoComplete="email"
              maxLength={120}
              value={words.email}
              onChange={(e) => change({ email: e.target.value })}
            />
          </div>
          <input className="letter-trap" tabIndex={-1} aria-hidden autoComplete="off" value={words.trap} onChange={(e) => change({ trap: e.target.value })} />
          <fieldset className="letter-stamps">
            <legend>Stamp it</legend>
            {STAMPS.map((about) => (
              <button
                key={about}
                type="button"
                aria-pressed={words.about === about}
                onClick={() => {
                  setWords((old) => ({ ...old, about: old.about === about ? "" : about }));
                  paper.hit(0.9);
                }}
              >
                {about}
              </button>
            ))}
          </fieldset>
          <div className="letter-buttons">
            <button type="submit" className="letter-send">
              Fold it into a plane
            </button>
            <button type="button" className="letter-back" onClick={onClose}>
              Not now
            </button>
          </div>
        </form>
      )}
      {open && inAir && !landed && <Plane onThrow={away} onLand={arrive} />}
      {open && landed && <span aria-hidden className="letter-spark" />}
      {open && landed && state === "flying" && (
        <p className="letter-wait" role="status">
          delivering...
        </p>
      )}
      {open && (state === "sent" || state === "lost" || state === "handed") && (
        <div className="letter-after" role="status">
          <p className="letter-done">{state === "sent" ? "got it. thank you." : "one last step."}</p>
          <p className="text-lg leading-relaxed">
            {state === "sent"
              ? "Your letter is on its way to my inbox. A light for it will rise at the end of the journey."
              : "Your letter is ready. Press the button and it goes from your own email."}
          </p>
          {state !== "sent" && (
            <p className="text-base">
              My address is <span className="select-all">{mailAddress()}</span>
            </p>
          )}
          {state === "sent" && <p className="letter-sign">{AUTHOR.short}</p>}
          <div className="flex flex-wrap justify-center gap-3">
            {state !== "sent" && (
              <>
                <a href={mail()} className="odyssey-button odyssey-button-solid">
                  Send it now
                </a>
                <button
                  type="button"
                  className="odyssey-button"
                  onClick={() => {
                    navigator.clipboard
                      ?.writeText(letter())
                      .then(() => setCopied(true))
                      .catch(() => {});
                  }}
                >
                  {copied ? "Copied" : "Copy my letter"}
                </button>
              </>
            )}
            <button type="button" className="odyssey-button" onClick={onClose}>
              Back to the journey
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
