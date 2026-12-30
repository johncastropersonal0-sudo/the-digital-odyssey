import { ARCHIVE, CROSSING, FORGE_SPAN, journey, shareOf, SIGNAL } from "./progress";

/**
 * Quiet music and sea, made by the browser itself: no sound file is ever downloaded. It is off
 * until the visitor asks for it.
 */
type Engine = { context: AudioContext; out: GainNode; /** The sea and the chord, without the paper. */ calm: GainNode; scratch: GainNode; tone: BiquadFilterNode; noise: AudioBuffer; stop: () => void };
let engine: Engine | null = null;
const soundListeners = new Set<(on: boolean) => void>();
export const isSoundOn = () => engine !== null;
export function onSoundChange(fn: (on: boolean) => void) {
  soundListeners.add(fn);
  fn(engine !== null);
  return () => {
    soundListeners.delete(fn);
  };
}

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
  const calm = new GainNode(context, { gain: 1 });
  calm.connect(out);
  // A pencil on paper: a thin band of hiss that is only as loud as the pen is fast.
  const hiss = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const grains = hiss.getChannelData(0);
  for (let i = 0; i < grains.length; i++) grains[i] = Math.random() * 2 - 1;
  const pencil = new AudioBufferSourceNode(context, { buffer: hiss, loop: true });
  const tone = new BiquadFilterNode(context, { type: "bandpass", frequency: 2600, Q: 0.9 });
  const scratch = new GainNode(context, { gain: 0 });
  pencil.connect(tone).connect(scratch).connect(out);
  pencil.start();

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
  noise.connect(shore).connect(sea).connect(calm);
  noise.start();
  swell.start();

  // The chord: four soft voices, each a pair slightly out of tune with itself.
  const warm = new BiquadFilterNode(context, { type: "lowpass", frequency: 700, Q: 0.4 });
  warm.connect(calm);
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
  // The Forge: warm low-mid ember rumble that swells as you enter the heat.
  const emberFilter = new BiquadFilterNode(context, { type: "lowpass", frequency: 140, Q: 0.7 });
  const emberGain = new GainNode(context, { gain: 0 });
  const emberSource = new AudioBufferSourceNode(context, { buffer, loop: true });
  emberSource.connect(emberFilter).connect(emberGain).connect(calm);
  emberSource.start();

  // The Crossing: high, silky altitude breeze as the sea falls far below.
  const windFilter = new BiquadFilterNode(context, { type: "bandpass", frequency: 980, Q: 0.55 });
  const windGain = new GainNode(context, { gain: 0 });
  const windSource = new AudioBufferSourceNode(context, { buffer: hiss, loop: true });
  windSource.connect(windFilter).connect(windGain).connect(calm);
  windSource.start();

  // The Archive: a glassy fifth shimmer hovering quietly over the project walls.
  const shimmerFilter = new BiquadFilterNode(context, { type: "lowpass", frequency: 1600, Q: 0.5 });
  const shimmerGain = new GainNode(context, { gain: 0 });
  const shimmerOsc = new OscillatorNode(context, { type: "sine", frequency: 523.25 });
  shimmerOsc.connect(shimmerFilter).connect(shimmerGain).connect(calm);
  shimmerOsc.start();

  const follow = window.setInterval(() => {
    const p = journey.current;
    const now = context.currentTime;
    chordAt(p).forEach((note, i) =>
      voices[i]?.pair.forEach((o) => o.frequency.setTargetAtTime(note, now, 1.4)),
    );
    const heat = Math.sin(Math.PI * shareOf(FORGE_SPAN, p));
    const away = shareOf(CROSSING, p) * (1 - shareOf(SIGNAL, p));
    const archive = Math.sin(Math.PI * shareOf(ARCHIVE, p));
    const speed = Math.min(1, Math.abs(journey.velocity) * 24);
    warm.frequency.setTargetAtTime(620 + heat * 900 + speed * 420, now, 0.5);
    sea.gain.setTargetAtTime(0.5 * (1 - 0.85 * away), now, 1);
    shore.frequency.setTargetAtTime(420 + Math.min(900, Math.abs(journey.velocity) * 30000), now, 0.25);
    emberGain.gain.setTargetAtTime(heat * 0.42, now, 0.55);
    emberFilter.frequency.setTargetAtTime(115 + heat * 120 + speed * 60, now, 0.4);
    windGain.gain.setTargetAtTime(away * 0.045 + speed * 0.025, now, 0.7);
    windFilter.frequency.setTargetAtTime(760 + away * 540 + speed * 600, now, 0.45);
    shimmerGain.gain.setTargetAtTime(archive * 0.018, now, 0.9);
  }, 200);
  return {
    context,
    out,
    calm,
    scratch,
    tone,
    noise: hiss,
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
  if (on && !engine) {
    engine = start();
    soundListeners.forEach((fn) => fn(true));
  } else if (!on && engine) {
    engine.stop();
    engine = null;
    soundListeners.forEach((fn) => fn(false));
  }
}

/** The sounds of the page of doubts. All of them are made here, and none of them is heard while the sound is off. */
export const paper = {
  /** The pencil: how fast it moves, 0..1. */
  write(speed: number) {
    if (!engine) return;
    const now = engine.context.currentTime;
    engine.scratch.gain.setTargetAtTime(Math.min(1, speed) * 0.11 * (0.75 + 0.5 * Math.random()), now, 0.025);
    engine.tone.frequency.setTargetAtTime(1900 + 1500 * Math.min(1, speed) + 500 * Math.random(), now, 0.03);
  },
  /** Everything but the paper goes quiet (0) or comes back (1). */
  calm(level: number) {
    engine?.calm.gain.setTargetAtTime(level, engine.context.currentTime, level ? 1.2 : 0.06);
  },
  /** One burst of noise, shaped in time and pitch. */
  burst(seconds: number, loud: number, from: number, to: number, rough = 0, soft = 0.004) {
    if (!engine) return;
    const { context, out, noise } = engine;
    const now = context.currentTime;
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    const band = new BiquadFilterNode(context, { type: "bandpass", frequency: from, Q: 0.6 });
    band.frequency.exponentialRampToValueAtTime(Math.max(40, to), now + seconds);
    const level = new GainNode(context, { gain: 0 });
    level.gain.linearRampToValueAtTime(loud, now + soft);
    if (rough) {
      // Fibre after fibre gives way.
      for (let t = 0.02; t < seconds; t += 0.012 + Math.random() * 0.03) {
        level.gain.linearRampToValueAtTime(loud * (1 - rough + rough * Math.random() * 1.6), now + t);
      }
    }
    level.gain.linearRampToValueAtTime(0.0001, now + seconds);
    source.connect(band).connect(level).connect(out);
    source.start(now, Math.random());
    source.stop(now + seconds + 0.05);
  },
  tone(note: number, seconds: number, loud: number, rise: number, to = note, type: OscillatorType = "sine") {
    if (!engine) return;
    const { context, out } = engine;
    const now = context.currentTime;
    const voice = new OscillatorNode(context, { frequency: note, type });
    voice.frequency.exponentialRampToValueAtTime(to, now + seconds * 0.6);
    const level = new GainNode(context, { gain: 0 });
    level.gain.linearRampToValueAtTime(loud, now + rise);
    level.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    voice.connect(level).connect(out);
    voice.start();
    voice.stop(now + seconds + 0.05);
  },
  hit(hard: number) {
    this.burst(0.09, 0.34 * hard, 1500, 260);
    this.tone(120, 0.12, 0.2 * hard, 0.004, 62);
  },
  thud() {
    this.tone(62, 2.6, 0.95, 0.012, 34);
    this.tone(93, 1.2, 0.25, 0.01, 46);
    this.burst(0.3, 0.16, 240, 60);
  },
  rip(seconds: number, loud = 0.42) {
    this.burst(seconds, loud, 1500, 4200, 0.85);
    this.burst(seconds, loud * 0.5, 700, 1300, 0.7);
  },
  swell() {
    [110, 164.81, 220, 277.18, 329.63, 440].forEach((note, i) => {
      this.tone(note * 0.998, 6.5, 0.15 - i * 0.012, 0.9 + i * 0.12, note, i < 2 ? "triangle" : "sine");
    });
  },
};

/** Whisper-quiet acoustic clicks for navigation and panels — completely silent while sound is off. */
export const ui = {
  tick() {
    paper.tone(587.33, 0.14, 0.022, 0.008, 659.25, "sine");
  },
  open() {
    paper.tone(329.63, 0.32, 0.028, 0.015, 493.88, "sine");
    paper.tone(659.25, 0.42, 0.014, 0.04, 659.25, "triangle");
  },
};
