import { asset } from "./asset";
import { FORGE_SPAN, forgeAt } from "./progress";

export const AUTHOR = {
  name: "John Mark Castro Magsino",
  role: "Junior Developer",
  github: "https://github.com/johncastropersonal0-sudo",
};

export type Project = {
  id: string;
  title: string;
  kind: string;
  status: string;
  summary: string;
  detail: string[];
  tags: string[];
  image: string;
  /** Looping 16:9 clip shown on the project's screen; `image` stands in until it plays. */
  video: string;
  imageAlt: string;
  link?: { label: string; href: string };
  /** Scroll range (0..1) during which the caption shows. */
  range: [number, number];
};

export const PROJECTS: Project[] = [
  {
    id: "soft-cd",
    title: "Soft CD",
    kind: "3D study room",
    status: "In progress, phase 1",
    summary:
      "A cozy study room where almost everything reacts. Open the drawers, read the books, spin the CDs.",
    detail: [
      "Phase 1 is the room itself. Drawers slide open, books open to read, the lamp and monitor switch on and off, the chair spins, and a jelly buddy squashes when you touch it.",
      "Next on the list: a character you can walk around with, a timer, to-do list and notes for studying, music, and changing weather and time of day.",
    ],
    tags: ["React", "Three.js", "React Three Fiber"],
    image: asset("/projects/soft-cd.jpg"),
    video: asset("/projects/soft-cd.mp4"),
    imageAlt: "A pastel pink 3D study room with a desk, a lilac chair and a wide window",
    range: [0.3, 0.366],
  },
  {
    id: "time-travel",
    title: "Fushimi Inari Time Travel",
    kind: "First-person browser game",
    status: "Playable now, still in development",
    summary:
      "Wake with no memory on a mountain of shrine gates, and walk through four eras to recover a lost name.",
    detail: [
      "One mountain, climbed through the Edo period, the Meiji period, the present day and an imagined 2126. A fire guardian leads the way to clues, and each solved puzzle opens the next era.",
      "It plays in English and Japanese and needs a computer with a keyboard and mouse. It is a fan-made work of fiction, not connected to the shrine.",
    ],
    tags: ["Three.js", "TypeScript", "WebGL 2"],
    image: asset("/projects/time-travel.jpg"),
    video: asset("/projects/time-travel.mp4"),
    imageAlt: "A smiling fire spirit on stone steps beneath a tunnel of red shrine gates",
    link: {
      label: "Play the game",
      href: "https://johncastropersonal0-sudo.github.io/Time-Travel/",
    },
    range: [0.386, 0.45],
  },
  {
    id: "digital-odyssey",
    title: "The Digital Odyssey",
    kind: "3D portfolio",
    status: "In progress",
    summary: "The world you are travelling through right now.",
    detail: [
      "A portfolio built as a place. Scrolling moves a camera across the water, through the gate and on to the beacon, and the projects stand along the route.",
      "Made with Lovable and Claude, by directing AI tools step by step.",
    ],
    tags: ["React", "Three.js", "TanStack Start"],
    image: asset("/projects/digital-odyssey.jpg"),
    video: asset("/projects/digital-odyssey.mp4"),
    imageAlt: "A tall stone gate with glowing amber seams, standing in water at dusk",
    range: [0.47, 0.535],
  },
];

export type Chapter = { id: string; numeral: string; title: string; jump: number; start: number };

export const CHAPTERS: Chapter[] = [
  { id: "prologue", numeral: "0", title: "Prologue", jump: 0, start: 0 },
  { id: "threshold", numeral: "I", title: "The Threshold", jump: 0.17, start: 0.11 },
  { id: "archive", numeral: "II", title: "The Archive", jump: 0.333, start: 0.25 },
  {
    id: "forge",
    numeral: "III",
    title: "The Forge",
    jump: forgeAt(0.84),
    start: FORGE_SPAN.from + 0.005,
  },
  { id: "signal", numeral: "IV", title: "The Signal", jump: 1, start: 0.88 },
];

export const ABOUT =
  "I make interactive worlds for the browser. I'm interested in game development, artificial intelligence and prompt engineering, and I learn by building things and then making them better.";

/** Phrases of ABOUT that keep the accent colour. */
export const ABOUT_KEYS = [
  "interactive worlds",
  "game development",
  "artificial intelligence",
  "prompt engineering",
];

/** The one line spoken in the dark, before the Forge wakes. */
export const FORGE_LINE = "Every world starts as a spark.";

export const CRAFT = [
  {
    name: "What I do",
    color: "#ffb45e",
    items: [
      "Prompt engineering",
      "Game development",
      "Connecting AI tools",
      "Digital research",
      "Media editing",
      "Creative writing",
    ],
  },
  {
    name: "What I use",
    color: "#8fd0ff",
    items: ["Claude", "ChatGPT", "Gemini", "Antigravity", "Visual Studio Code", "Canva"],
  },
];
