import { asset } from "./asset";
import { FORGE_SPAN, SIGNAL, forgeAt, signalAt, thresholdAt } from "./progress";
import type { Glyph } from "./scene/glyphs";

export const AUTHOR = {
  name: "John Mark Castro Magsino",
  role: "Junior Developer",
  github: "https://github.com/johncastropersonal0-sudo",
  /** Kept in two parts and only joined in the browser, so simple address harvesters miss it. */
  mail: ["johncastropersonal0", "gmail.com"],
};
export const mailAddress = () => AUTHOR.mail.join("@");
export const mailLink = () => `mailto:${mailAddress()}?subject=${encodeURIComponent("Hello from your portfolio")}`;

export type Project = {
  id: string;
  title: string;
  kind: string;
  status: string;
  summary: string;
  detail: string[];
  tags: string[];
  image: string;
  /** Looping 16:9 clip for the project's curved screen and its own page; `image` stands in until it plays. */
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
    kind: "Cozy 3D browser world",
    status: "In progress",
    summary:
      "A pastel two-floor house in a little city. Ride the glass elevator, pick a book, then go for a drive.",
    detail: [
      "It began as one study room and grew into a whole house. You walk around as Mimi, take the glass elevator between floors, sit down in the library or the living room, and step outside to drive the car or ride the scooter round the block.",
      "It is still being built. The aim is a cozy place to study in, with the time of day and the weather changing around you.",
    ],
    tags: ["React", "Three.js", "React Three Fiber"],
    image: asset("/projects/soft-cd.jpg"),
    video: asset("/projects/soft-cd.mp4"),
    imageAlt: "A character with pink pigtails driving an open car past a lilac two-floor house",
    range: [0.306, 0.366],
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
      "A portfolio built as a place. Scrolling moves a camera across the water, through the great doors, past the projects and into the forge, and on to the beacon.",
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
  {
    id: "threshold",
    numeral: "I",
    title: "The Threshold",
    jump: thresholdAt(0.3),
    start: thresholdAt(0.08),
  },
  { id: "archive", numeral: "II", title: "The Archive", jump: 0.333, start: thresholdAt(0.95) },
  {
    id: "forge",
    numeral: "III",
    title: "The Forge",
    jump: forgeAt(0.86),
    start: FORGE_SPAN.from + 0.005,
  },
  { id: "signal", numeral: "IV", title: "The Signal", jump: 1, start: SIGNAL.from + 0.004 },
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

/** The story told through the Forge, one line for each stage. [first and last moment, words] */
export const FORGE_LINES: { range: [number, number]; text: string }[] = [
  { range: [forgeAt(0.055), forgeAt(0.145)], text: "Every world starts as a spark." },
  { range: [forgeAt(0.185), forgeAt(0.325)], text: "It needs a place to grow." },
  { range: [forgeAt(0.385), forgeAt(0.5)], text: "Then heat, and a lot of tries." },
  { range: [forgeAt(0.545), forgeAt(0.695)], text: "Until, one night, something holds." },
];

/** The finale. Each part of it belongs to one stage of scene/signalStage.ts. */
export const SIGNAL_LINES: { range: [number, number]; lines: string[] }[] = [
  { range: [signalAt(0.1), signalAt(0.225)], lines: ["Every world starts as a small signal."] },
  {
    range: [signalAt(0.29), signalAt(0.455)],
    lines: [
      "An idea. A late night. A quiet \u201cwhat if?\u201d",
      "Then you send it out and hope it reaches someone.",
    ],
  },
  {
    range: [signalAt(0.655), signalAt(0.775)],
    lines: ["If you made it this far, it reached you."],
  },
];

export const INVITATION = {
  title: "Let\u2019s make something people remember.",
  body: "Have a project, an opportunity, or an idea that sounds a little impossible? I\u2019d love to hear about it. You don\u2019t need a perfect brief. A simple hello is enough.",
  button: "Send me a signal",
  goodbye: "Thank you for exploring my world. Now tell me about yours.",
};

export type Craft = {
  name: string;
  /** One of the site's own line icons. */
  icon: Glyph;
  /**
   * Shows a brand's official icon instead. Download it from that company's brand page, put the
   * file in public/icons, and name it here: logo: asset("/icons/claude.svg").
   */
  logo?: string;
};

export const CRAFT: { name: string; color: string; items: Craft[] }[] = [
  {
    name: "What I bring",
    color: "#ffb45e",
    items: [
      { name: "Prompt engineering", icon: "prompt" },
      { name: "Game development", icon: "gamepad" },
      { name: "Connecting AI tools", icon: "nodes" },
      { name: "Digital research", icon: "lens" },
      { name: "Media editing", icon: "clapper" },
      { name: "Creative writing", icon: "pen" },
    ],
  },
  {
    name: "My toolbox",
    color: "#8fd0ff",
    items: [
      { name: "Claude", icon: "talk" },
      { name: "ChatGPT", icon: "dots" },
      { name: "Gemini", icon: "senses" },
      { name: "Antigravity", icon: "lift" },
      { name: "Visual Studio Code", icon: "brackets" },
      { name: "Canva", icon: "palette" },
    ],
  },
];
