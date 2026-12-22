import { ARCHIVE, CROSSING, FORGE_SPAN, journey, shareOf, SIGNAL } from "./progress";

/**
 * Quiet music and sea, made by the browser itself: no sound file is ever downloaded. It is off
 * until the visitor asks for it.
 */
type Engine = { context: AudioContext; out: GainNode; stop: () => void };
let engine: Engine | null = null;

/** Notes of the slow chord under each chapter, in hertz. */
const CHORDS = {
  shore: [110, 164.81, 220, 277.18],
  work: [130.81, 196, 261.63, 329.63],
  forge: [82.41, 123.47, 164.81, 246.94],
  space: [98, 146.83, 220, 293.66],
  signal: [110, 164.81, 246.94, 329.63],
};
function chordAt(p: number) {
  if (p >= SIGNAL.from) return CHORDS.signal;
  if (p >= CROSSING.from) return CHORDS.space;
  if (p >= FORGE_SPAN.from) return CHORDS.forge;
  if (p >= ARCHIVE.from) return CHORDS.work;
  return CHORDS.shore;
}

function start(): Engine {
  const context = new AudioContext();
  const out = context.createGain();
  out.gain.value = 0;
  out.gain.linearRampToValueAtTime(0.5, context.currentTime + 2.5);
  out.connect(context.destination);

  // The sea: filtered noise that swells and falls.
  const length = context.sampleRate * 4;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) data[i] = last = last * 0.97 + (Math.random() * 2 - 1) * 0.03;
  const noise = new AudioBufferSourceNode(context, { buffer, loop: true });
  const shore = new BiquadFilterNode(context, { type: "lowpass", frequency: 520 });
  const sea = new GainNode(context, { gain: 0.5 });
  const swell = new OscillatorNode(context, { frequency: 0.09 });
  const depth = new GainNode(context, { gain: 0.24 });
  swell.connect(depth).connect(sea.gain);
  noise.connect(shore).connect(sea).connect(out);
  noise.start();
  swell.start();

  // The chord: four soft voices, each a pair slightly out of tune with itself.
  const warm = new BiquadFilterNode(context, { type: "lowpass", frequency: 700, Q: 0.4 });
  warm.connect(out);
  const voices = CHORDS.shore.map((note, i) => {
    const level = new GainNode(context, { gain: 0.05 });
    level.connect(warm);
    const pair = [-4, 4].map((detune) => {
      const o = new OscillatorNode(context, { type: i < 2 ? "triangle" : "sine", frequency: note, detune });
      o.connect(level);
      o.start();
      return o;
    });
    return { pair, level };
  });
  const follow = window.setInterval(() => {
    const p = journey.current;
    const now = context.currentTime;
    chordAt(p).forEach((note, i) =>
      voices[i]?.pair.forEach((o) => o.frequency.setTargetAtTime(note, now, 1.4)),
    );
    const heat = Math.sin(Math.PI * shareOf(FORGE_SPAN, p));
    const away = shareOf(CROSSING, p) * (1 - shareOf(SIGNAL, p));
    warm.frequency.setTargetAtTime(620 + heat * 900, now, 0.6);
    sea.gain.setTargetAtTime(0.5 * (1 - 0.85 * away), now, 1);
    shore.frequency.setTargetAtTime(420 + Math.min(900, Math.abs(journey.velocity) * 30000), now, 0.25);
  }, 200);
  return {
    context,
    out,
    stop: () => {
      window.clearInterval(follow);
      out.gain.cancelScheduledValues(context.currentTime);
      out.gain.setTargetAtTime(0, context.currentTime, 0.25);
      setTimeout(() => void context.close(), 1200);
    },
  };
}

/** Turns the sound on or off. Call it from a click: browsers only allow sound after one. */
export function setSound(on: boolean) {
  if (on && !engine) engine = start();
  else if (!on && engine) {
    engine.stop();
    engine = null;
  }
}
