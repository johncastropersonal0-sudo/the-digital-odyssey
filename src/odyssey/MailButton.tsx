import { useEffect, useRef, useState } from "react";
import { INVITATION, mailAddress, mailLink } from "./content";
import { launches } from "./scene/launches";

/** Opens the visitor's email app, and shows the address for anyone who does not have one. */
export function MailButton({ launch = false }: { launch?: boolean }) {
  const [address, setAddress] = useState("");
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = () => {
    navigator.clipboard
      ?.writeText(address)
      .then(() => {
        setCopied(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), 2200);
      })
      .catch(() => {});
  };
  return (
    <div className="pointer-events-auto mt-[clamp(0.7rem,2svh,1.5rem)] flex flex-col items-center gap-2">
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          className="odyssey-button odyssey-button-solid px-7 text-lg"
          onClick={() => {
            setAddress(mailAddress());
            window.location.href = mailLink();
          }}
        >
          {INVITATION.button}
        </button>
        {launch && (
          <button
            type="button"
            className="odyssey-button px-6 text-lg"
            onClick={() => {
              launches.waiting += 1;
              setSent((n) => n + 1);
            }}
          >
            {INVITATION.launch}
          </button>
        )}
      </div>
      <p className="sr-only" role="status">
        {sent ? `${sent} ${sent === 1 ? "light" : "lights"} in the sky` : ""}
      </p>
      {address && (
        <p className="flex flex-wrap items-center justify-center gap-x-3 text-base" role="status">
          <span className="select-all">{address}</span>
          <button type="button" onClick={copy} className="link">
            {copied ? "Copied" : "Copy the address"}
          </button>
        </p>
      )}
    </div>
  );
}
