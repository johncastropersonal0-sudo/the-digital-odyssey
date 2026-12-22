import { useState } from "react";
import { INVITATION, mailAddress, mailLink } from "./content";

/** Opens the visitor's email app, and shows the address for anyone who does not have one. */
export function MailButton() {
  const [address, setAddress] = useState("");
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard
      ?.writeText(address)
      .then(() => setCopied(true))
      .catch(() => {});
  };
  return (
    <div className="pointer-events-auto mt-[clamp(0.8rem,2.4svh,1.75rem)] flex flex-col items-center gap-2">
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
      {address && (
        <p className="flex flex-wrap items-center justify-center gap-x-3 text-base" role="status">
          <span className="select-all">{address}</span>
          <button
            type="button"
            onClick={copy}
            className="min-h-9 cursor-pointer font-rounded text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {copied ? "Copied" : "Copy the address"}
          </button>
        </p>
      )}
    </div>
  );
}
