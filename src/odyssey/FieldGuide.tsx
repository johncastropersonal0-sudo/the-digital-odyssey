import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { alignSignal, SIGNAL_ORDER } from "./experiment";
import { isSoundOn, onSoundChange, setSound } from "./sound";
import { stopTour } from "./tour";

type Guide = "notes" | "comfort" | "experiment" | null;

/** Optional marginalia: nothing interrupts the camera route or starts on a timer. */
export function FieldGuide({ reading, canEnter, onReading, onJourney }: {
  reading: boolean; canEnter: boolean; onReading: () => void; onJourney: () => void;
}) {
  const [panel, setPanel] = useState<Guide>(null);
  const [large, setLarge] = useState(false);
  const [contrast, setContrast] = useState(false);
  const [sound, setOn] = useState(false);
  const [started, setStarted] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => { setOn(isSoundOn()); return onSoundChange(setOn); }, []);
  useEffect(() => {
    document.documentElement.dataset["comfortType"] = large ? "large" : "normal";
    document.documentElement.dataset["comfortContrast"] = contrast ? "high" : "normal";
    return () => {
      delete document.documentElement.dataset["comfortType"];
      delete document.documentElement.dataset["comfortContrast"];
    };
  }, [large, contrast]);
  const show = (next: Guide) => { stopTour(); setPanel(next); };
  const done = progress === SIGNAL_ORDER.length;
  return <>
    <aside className="field-tools" aria-label="Optional journey tools">
      <button type="button" onClick={() => show("notes")}>Field notes <span aria-hidden>↗</span></button>
      <button type="button" onClick={() => show("comfort")}>Comfort</button>
    </aside>
    <Dialog open={panel !== null} onOpenChange={(open) => { if (!open) setPanel(null); }}>
      <DialogContent className="field-sheet">
        <p className="field-kicker">The Digital Odyssey · Optional layers</p>
        <DialogTitle className="font-display text-3xl font-normal md:text-4xl">
          {panel === "comfort" ? "Make yourself comfortable." : panel === "experiment" ? "A small signal experiment." : "Beyond the scenery."}
        </DialogTitle>
        <DialogDescription>
          {panel === "comfort" ? "Your choices apply to this visit. No account, no saved preferences." : panel === "experiment" ? "An optional, untimed puzzle. Nothing is sent or saved. Close it whenever you like." : "A showcase and an invitation to ask for help—not an application for a job. The journey stays yours."}
        </DialogDescription>
        {panel === "notes" && <div className="field-sections">
          <section>
            <p className="field-kicker">01 · Director’s notebook</p>
            <h3>How this world is directed</h3>
            <p>These are observations of the current implementation, not invented quotes or personal recollections.</p>
            <dl className="field-decisions">
              <div><dt>One journey, two ways in</dt><dd>The camera follows scrolling. A reading view keeps the project stories available without 3D.</dd></div>
              <div><dt>Make room for the words</dt><dd>The camera framing adjusts in the Forge and at the ending so the scene and captions share the screen.</dd></div>
              <div><dt>Prepare what comes next</dt><dd>Chapters mount near their part of the story and prepare their pictures and materials before appearing.</dd></div>
            </dl>
            <p className="field-footnote">Personal directing notes will appear only after the author confirms them.</p>
          </section>
          <section>
            <p className="field-kicker">02 · An invitation</p>
            <h3>Need a hand with an idea?</h3>
            <p>You don’t need a polished brief to ask for help. Describe what you’re trying to make, where you’re stuck, and what would help you move forward.</p>
            <p className="field-footnote">Specific services, availability, and a contact address are awaiting the author’s confirmation. No promise of a particular service is implied.</p>
          </section>
          <section>
            <p className="field-kicker">03 · Play, only if you want to</p>
            <h3>Bring a signal into alignment</h3>
            <p>Three points of light. One sequence. No countdown, score, or pressure—and no need to play to continue exploring.</p>
            <button type="button" className="odyssey-button" onClick={() => { setStarted(false); setProgress(0); show("experiment"); }}>Open the optional experiment</button>
          </section>
          <section>
            <p className="field-kicker">04 · Development journal</p>
            <h3>Current implementation notes</h3>
            <p>A fixed, undated snapshot of what can be checked in this site—not a reconstructed development history.</p>
            <ol className="field-journal">
              <li><strong>Access without the spectacle</strong><p>The reading view is selected for a reduced-motion preference or when 3D is unavailable.</p></li>
              <li><strong>Visitors remain in control</strong><p>Sound is opt-in at the entrance. The one-minute tour has an End tour control and stops when a visitor takes over.</p></li>
              <li><strong>The story remains available</strong><p>Each selected project also has its own case-study page, outside the scroll-driven world.</p></li>
            </ol>
            <p className="field-footnote">Dated personal entries and reflections are awaiting the author’s notes.</p>
          </section>
          <section>
            <p className="field-kicker">05 · Evidence, not adjectives</p>
            <h3>Look at what the showcase does</h3>
            <p>These examples are visible in this site. They demonstrate the work, without claiming who wrote every line or inventing results.</p>
            <dl className="field-decisions">
              <div><dt>Interactive storytelling</dt><dd>Scroll-driven camera movement, chapter navigation, and captions tied to story progress.</dd></div>
              <div><dt>Consideration for visitors</dt><dd>A non-3D reading view, keyboard chapter shortcuts, and optional sound.</dd></div>
              <div><dt>Project communication</dt><dd>Case studies distinguish status, role, tools, the problem, and the change.</dd></div>
            </dl>
            <Link className="odyssey-button" to="/projects/$id" params={{ id: "digital-odyssey" }}>Inspect this project’s case study</Link>
            <p className="field-footnote">No new performance figures, client claims, or personal skill ratings are asserted here.</p>
          </section>
          <section>
            <p className="field-kicker">06 · Visitor comfort</p>
            <h3>Take the quieter path</h3>
            <p>Read without 3D, mute the sound, enlarge the text, or give reading panels stronger contrast.</p>
            <button type="button" className="odyssey-button" onClick={() => show("comfort")}>Open comfort settings</button>
          </section>
        </div>}
        {panel === "comfort" && <div className="field-sections">
          <div className="comfort-row"><div><strong>Read without 3D</strong><p>No moving camera or 3D effects. All project stories remain available.</p></div><button type="button" className="odyssey-button" aria-pressed={reading} disabled={reading && !canEnter} onClick={() => { if (reading) onJourney(); else { stopTour(); setSound(false); onReading(); } }}>{reading ? "Return to the journey" : "Use reading view"}</button></div>
          {reading && !canEnter && <p>Your device cannot display the 3D journey. The reading view stays available.</p>}
          <div className="comfort-row"><div><strong>Sound</strong><p>Only on when you choose it.</p></div><button type="button" className="odyssey-button" aria-pressed={sound} onClick={() => setSound(!sound)}>{sound ? "Mute sound" : "Enable sound"}</button></div>
          <div className="comfort-row"><div><strong>Larger reading text</strong><p>Enlarges reading text and these notes.</p></div><button type="button" className="odyssey-button" aria-pressed={large} onClick={() => setLarge(!large)}>{large ? "Use standard text" : "Use larger text"}</button></div>
          <div className="comfort-row"><div><strong>Stronger panel contrast</strong><p>Makes text panels opaque for easier reading.</p></div><button type="button" className="odyssey-button" aria-pressed={contrast} onClick={() => setContrast(!contrast)}>{contrast ? "Use original contrast" : "Use stronger contrast"}</button></div>
          <button type="button" className="link" onClick={() => { setLarge(false); setContrast(false); setSound(false); }}>Reset text, contrast and sound</button>
        </div>}
        {panel === "experiment" && <div className="field-experiment">
          <p>Light the points in order: <strong>Ember → Orbit → Beacon.</strong> A different point restarts the sequence; Ember always begins a new attempt.</p>
          {!started ? <button type="button" className="odyssey-button odyssey-button-solid" onClick={() => setStarted(true)}>Start experiment</button> : <>
            <div className="signal-points" aria-label="Signal points">{["Orbit", "Beacon", "Ember"].map((name) => <button type="button" key={name} disabled={done} className={SIGNAL_ORDER.slice(0, progress).includes(name as (typeof SIGNAL_ORDER)[number]) ? "is-lit" : ""} onClick={() => setProgress((old) => alignSignal(old, name as (typeof SIGNAL_ORDER)[number]))}><span aria-hidden>✧</span>{name}</button>)}</div>
            <p role="status">{done ? "Signal aligned. You brought the three lights together." : `${progress} of 3 aligned. Next: ${SIGNAL_ORDER[progress]}.`}</p>
            <button type="button" className="odyssey-button" onClick={() => setProgress(0)}>Restart experiment</button>
          </>}
          <button type="button" className="link" onClick={() => setPanel(null)}>Back to exploring</button>
        </div>}
      </DialogContent>
    </Dialog>
  </>;
}
