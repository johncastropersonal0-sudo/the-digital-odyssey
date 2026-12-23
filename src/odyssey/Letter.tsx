import { useEffect, useRef, useState } from "react";
import { AUTHOR, LETTERBOX, mailAddress } from "./content";
import { launches } from "./scene/launches";

type State = "writing" | "folding" | "sent" | "handed" | "lost";
/** How long the sheet takes to fold itself and fly out of sight. */
const FLIGHT = 2100;
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Straight into the inbox, through the form service set in content.ts. */
async function post(words: { name: string; email: string; message: string }) {
  const body = new FormData();
  body.set("access_key", LETTERBOX.key);
  body.set("subject", `A letter from ${words.name || "a visitor"} on your portfolio`);
  body.set("from_name", words.name || "Portfolio visitor");
  body.set("name", words.name);
  if (words.email) body.set("email", words.email);
  body.set("message", words.message);
  const answer = await fetch(LETTERBOX.url, { method: "POST", body, headers: { Accept: "application/json" } });
  if (!answer.ok) throw new Error(String(answer.status));
}

/**
 * A sheet of paper to write on. When it is sent it folds into a paper plane and flies towards the
 * tower. It goes straight to the inbox if a letterbox is set up, and otherwise into the visitor's own
 * email app. Nothing of it is kept here.
 */
export function Letter({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<State>("writing");
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [copied, setCopied] = useState(false);
  const direct = Boolean(LETTERBOX.key);

  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    const root = document.documentElement;
    setState("writing");
    setCopied(false);
    dialog?.showModal();
    root.style.overflow = "hidden";
    return () => {
      dialog?.close();
      root.style.overflow = "";
    };
  }, [open]);

  const letter = () => `${message.trim()}${name.trim() ? `\n\n${name.trim()}` : ""}`;
  const mail = () =>
    `mailto:${mailAddress()}?subject=${encodeURIComponent(`A letter from ${name.trim() || "your portfolio"}`)}&body=${encodeURIComponent(letter())}`;

  const send = async () => {
    if (!message.trim() || state === "folding") return;
    setState("folding");
    const flight = new Promise((done) => setTimeout(done, still() ? 450 : FLIGHT));
    let next: State = "handed";
    if (direct) {
      next = await post({ name: name.trim(), email: email.trim(), message: message.trim() }).then(
        () => "sent" as const,
        () => "lost" as const,
      );
    }
    await flight;
    if (next === "handed") window.location.href = mail();
    if (next === "sent") {
      // One more light over the sea at the end of the journey.
      launches.waiting += 1;
      setMessage("");
    }
    setState(next);
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="letter-title"
      className="letter"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !message.trim()) onClose();
      }}
    >
      {open && (state === "writing" || state === "folding") && (
        <form
          className={`letter-sheet ${state === "folding" ? "is-folding" : ""}`}
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <h2 id="letter-title" className="letter-hello">
            hi {AUTHOR.name.toLowerCase()}.
          </h2>
          <textarea
            className="letter-words"
            aria-label="Your message"
            placeholder="write anything"
            required
            autoFocus
            maxLength={1500}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <div className="letter-from">
            <input aria-label="Your name" placeholder="your name" autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            {direct && (
              <input
                type="email"
                aria-label="Your email, so I can write back"
                placeholder="your email"
                autoComplete="email"
                required
                maxLength={120}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </div>
          <div className="letter-buttons">
            <button type="submit" className="letter-send">
              Send it to me
            </button>
            <button type="button" className="letter-back" onClick={onClose}>
              Not now
            </button>
          </div>
        </form>
      )}
      {open && state !== "writing" && state !== "folding" && (
        <div className="letter-after" role="status">
          <p className="letter-done">{state === "sent" ? "it's on its way." : "almost there."}</p>
          <p className="text-lg leading-relaxed">
            {state === "sent"
              ? "Your letter is in my inbox. Thank you for writing."
              : state === "lost"
                ? "The letter could not be sent from here. You can send it from your own email instead."
                : "Your letter is waiting in your email app. Press send there."}
          </p>
          {state !== "sent" && (
            <p className="text-base">
              Nothing opened? Write to <span className="select-all">{mailAddress()}</span>
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-3">
            {state === "lost" && (
              <a href={mail()} className="odyssey-button odyssey-button-solid">
                Open my email
              </a>
            )}
            {state !== "sent" && (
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
