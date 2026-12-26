import type { Glyph } from "./scene/glyphs";
import { asset } from "./asset";
import {
  archiveAt,
  CROSSING,
  crossingAt,
  END,
  FORGE_SPAN,
  forgeAt,
  SIGNAL,
  signalAt,
  thresholdAt,
} from "./progress";

export const AUTHOR = {
  name: "John Mark",
  /** What he likes to be called. */
  short: "JM",
  role: "Junior Developer",
  /** The one sentence to remember. */
  line: "I dream up worlds and direct AI to build them.",
  github: "https://github.com/johncastropersonal0-sudo",
  /**
   * The one place the email address is set. Kept in two parts and only joined in the browser, so
   * simple address harvesters miss it.
   */
  mail: ["johncastropersonal0", "gmail.com"],
};
export const mailAddress = () => AUTHOR.mail.join("@");
export const mailLink = () =>
  `mailto:${mailAddress()}?subject=${encodeURIComponent("Hello from your portfolio")}`;

/**
 * Letters from the first screen go through this service straight to the address above. The very first
 * one makes it send a link to that address, which has to be clicked once.
 */
export const LETTERBOX = "https://formsubmit.co/ajax/";

type Range = [from: number, to: number];

export type Project = {
  id: string;
  title: string;
  kind: string;
  status: string;
  /** One or two sentences on what it is. */
  summary: string;
  role: string;
  tags: string[];
  /** What was built, for the project's own page. */
  built: string[];
  /** What changed, in figures from the project itself. */
  proof: { from: string; to: string; what: string }[];
  problem: string;
  solution: string;
  /** The first picture of the project's film. The film itself is found by `id`: see clips.ts. */
  image: string;
  imageAlt: string;
  link?: { label: string; href: string };
  /** A real picture of an early version, from this project's own history. */
  early?: { image: string; alt: string };
  /** What it taught, one short line. Each is backed by the project's own notes or code. */
  /** Three stills from its film. */
  moments: { image: string; alt: string; text: string }[];
  /** What he really said while directing it, and what came of it. */
  directed: { said: string; did: string }[];
  lesson: string;
  /** When its words show, and when its film is open, in story progress. */
  range: Range;
  wall: Range;
  /** When the Crossing passes it. */
  passing: Range;
};

export const PROJECTS: Project[] = [
  {
    id: "soft-cd",
    title: "Soft CD",
    kind: "Cozy 3D browser world",
    status: "In progress",
    summary:
      "A pastel two-floor house in a little city. Ride the glass elevator, pick a book, then go for a drive.",
    role: "Idea, art direction and testing. Built with Claude Code.",
    tags: ["React", "Three.js", "React Three Fiber"],
    built: [
      "It began as one study room and grew into a whole house. You walk around as Mimi, take the glass elevator between floors, sit down in the library or the living room, and step outside to drive the car or ride the scooter round the block.",
      "Every texture is painted in code, so the app needs no image files, and the time of day and the weather change around you.",
    ],
    proof: [{ from: "1 study room", to: "a two-floor house", what: "The world you can walk through" }],
    problem:
      "Once the room became a house, its own walls got in the way: from outside you could not see the character you were moving.",
    solution:
      "It works like a dollhouse now. A wall stops drawing while it stands between you and Mimi, and the upper floor lifts away when she is downstairs.",
    image: asset("/projects/soft-cd.webp"),
    imageAlt: "Mimi, with pink pigtails and a beret, driving an open car past a lilac house",
    early: {
      image: asset("/early/soft-cd.webp"),
      alt: "The first version: a single pastel study room with a desk and a lilac chair",
    },
    moments: [
      { image: asset("/projects/soft-cd-1.webp"), alt: "Mimi drives a pink open car down an empty city street", text: "Out for a drive" },
      { image: asset("/projects/soft-cd-2.webp"), alt: "Mimi stands in a glass elevator on the outside of the house", text: "The glass elevator" },
      { image: asset("/projects/soft-cd-3.webp"), alt: "Mimi at a wooden table between shelves of pastel books", text: "The library" },
    ],
    directed: [],
    lesson: "Bigger is only better if you can still see what matters.",
    range: [archiveAt(0.12), archiveAt(0.315)],
    wall: [archiveAt(0.185), archiveAt(0.315)],
    passing: [crossingAt(0.31), crossingAt(0.435)],
  },
  {
    id: "time-travel",
    title: "Fushimi Inari Time Travel",
    kind: "First-person browser game",
    status: "Playable now, still in development",
    summary:
      "Wake with no memory on a mountain of shrine gates, and walk through four eras to recover a lost name.",
    role: "Idea, story direction and play testing. Built with Claude Code.",
    tags: ["Three.js", "TypeScript", "WebGL 2"],
    built: [
      "One mountain, climbed through the Edo period, the Meiji period, the present day and an imagined 2126. A fire guardian leads the way to clues, and each solved puzzle opens the next era.",
      "It plays in English and Japanese and needs a computer with a keyboard and mouse. It is a fan-made work of fiction, not connected to the shrine.",
    ],
    proof: [
      { from: "25", to: "64 to 82", what: "Frames a second in the heaviest view, on the same laptop" },
      { from: "4.87 million", to: "1.39 million", what: "Points the graphics card has to draw there" },
    ],
    problem:
      "The graphics card was doing three to four times more work than the picture needed. The heaviest view ran at 25 frames a second.",
    solution:
      "Identical points were shared, so 4.87 million became 1.39 million, trees behind you are no longer drawn, and the screen effects became a single step. That view now runs at 64 to 82 frames a second on the same laptop.",
    image: asset("/projects/time-travel.webp"),
    imageAlt: "A smiling fire spirit leading the way up stone steps, through a tunnel of red shrine gates",
    link: {
      label: "Play the game",
      href: "https://johncastropersonal0-sudo.github.io/Time-Travel/",
    },
    moments: [
      { image: asset("/projects/time-travel-1.webp"), alt: "Stone steps under red gates, lit by lanterns, with a fire spirit waiting", text: "The climb begins" },
      { image: asset("/projects/time-travel-2.webp"), alt: "Red gates close together, one behind the other, far up the mountain", text: "Gate after gate" },
      { image: asset("/projects/time-travel-3.webp"), alt: "Broken, rusty gates overgrown with grass, and a spirit burning blue", text: "The reclaimed future" },
    ],
    directed: [
      { said: "they should be reclaimed by nature", did: "The gates of the far future stopped being sleek and shiny. In the film above they are broken, rusty and overgrown." },
      { said: "make the modern, Edo, and Meiji distinguishable", did: "In the 3D world of this portfolio, every era now has its own gates, its own light and its own surroundings." },
    ],
    lesson: "Before removing beauty, find out what is really slow.",
    range: [archiveAt(0.509), archiveAt(0.7)],
    wall: [archiveAt(0.565), archiveAt(0.7)],
    passing: [crossingAt(0.48), crossingAt(0.605)],
  },
  {
    id: "digital-odyssey",
    title: "The Digital Odyssey",
    kind: "3D portfolio",
    status: "In progress",
    summary: "The world you are travelling through right now, down to the lines it is made of.",
    role: "Idea, direction and testing. Built with Lovable and Claude.",
    tags: ["React", "Three.js", "TanStack Start"],
    built: [
      "A portfolio built as a place. Scrolling moves one camera through great doors that turn gravity over, past the projects, into a forge, out among unfinished worlds, and home to a beacon at sunrise.",
      "Sky, sea, stone and sparks are drawn by the browser as you go. Each chapter is built just before you reach it and taken down behind you.",
    ],
    proof: [{ from: "1 stone gate", to: "6 chapters", what: "From the first version to the journey today" }],
    problem: "The skills in the Forge floated in front of each other, and some could not be read.",
    solution:
      "Now each one is engraved on its own glass disc. The discs glide round the planet instead of passing in front of it, and the one you pick turns to face you.",
    image: asset("/projects/digital-odyssey.webp"),
    imageAlt: "The Digital Odyssey, carved in stone above dark water, cracking open with golden light",
    early: {
      image: asset("/early/digital-odyssey.webp"),
      alt: "The first version: a plain stone gate standing on a grey sea",
    },
    moments: [
      { image: asset("/projects/digital-odyssey-1.webp"), alt: "Rocks and drops of water float above the sea between open stone doors", text: "Gravity lets go" },
      { image: asset("/projects/digital-odyssey-2.webp"), alt: "A small planet rises from a stream of light between dark pillars", text: "The Forge makes a world" },
      { image: asset("/projects/digital-odyssey-3.webp"), alt: "A sunrise with a beam of light, seen through a diamond", text: "Sunrise in a diamond" },
    ],
    directed: [
      { said: "I just want the text to flash on the screen while scrolling", did: "A whole screen with five answers to choose from became one line that flashes past." },
      { said: "there is too much to scroll and read", did: "The page of doubts went from 34 screens of scrolling to 10." },
      { said: "WHY IS THE Y SO MUCH TALLER", did: "Every capital letter in the handwriting now stands on one line, at one height." },
    ],
    lesson: "If nobody can read it, it is not finished, however good it looks.",
    range: [archiveAt(0.765), archiveAt(0.985)],
    wall: [archiveAt(0.855), archiveAt(0.98)],
    passing: [crossingAt(0.64), crossingAt(0.765)],
  },
];

export const projectBy = (id: string | undefined) => PROJECTS.find((p) => p.id === id);
/** The address of a project's own page. */
export const projectLink = (id: string) => asset(`/projects/${id}`);

/** Shown while the gates pass: which time the visitor is walking through. */
export const ERAS: { range: Range; name: string; when: string }[] = [
  { range: [archiveAt(0.378), archiveAt(0.424)], name: "Edo", when: "1603 to 1868" },
  { range: [archiveAt(0.43), archiveAt(0.465)], name: "Meiji", when: "1868 to 1912" },
  { range: [archiveAt(0.471), archiveAt(0.507)], name: "Today", when: "The same path now" },
  { range: [archiveAt(0.513), archiveAt(0.565)], name: "Reclaimed Future", when: "An imagined 2126" },
];

export type Chapter = {
  id: string;
  numeral: string;
  title: string;
  plain: string;
  jump: number;
  start: number;
};

export const CHAPTERS: Chapter[] = [
  { id: "prologue", numeral: "0", title: "Prologue", plain: "Welcome", jump: 0, start: 0 },
  {
    id: "threshold",
    numeral: "I",
    title: "The Threshold",
    plain: "Who I am",
    jump: thresholdAt(0.7),
    start: thresholdAt(0.04),
  },
  {
    id: "archive",
    numeral: "II",
    title: "The Archive",
    plain: "What I made",
    jump: archiveAt(0.03),
    start: thresholdAt(0.96),
  },
  {
    id: "forge",
    numeral: "III",
    title: "The Forge",
    plain: "How I work",
    jump: forgeAt(0.86),
    start: FORGE_SPAN.from + 0.004,
  },
  {
    id: "crossing",
    numeral: "IV",
    title: "The Crossing",
    plain: "What I learned",
    jump: crossingAt(0.148),
    start: CROSSING.from + 0.004,
  },
  {
    id: "signal",
    numeral: "V",
    title: "The Signal",
    plain: "Contact",
    jump: signalAt(0.77),
    start: SIGNAL.from + 0.002,
  },
];
export const WORK = archiveAt(0.03);
export const CONTACT = signalAt(0.77);

export const ABOUT =
  "I make interactive worlds for the browser. I'm interested in game development, artificial intelligence and prompt engineering, and I learn by building things and then making them better.";
/** Phrases of ABOUT that keep the accent colour. */
export const ABOUT_KEYS = [
  "interactive worlds",
  "game development,",
  "artificial intelligence",
  "prompt engineering,",
];

/** Lines that stand alone in the picture, each for its own stretch of the story. */
export const STORY: { range: Range; lines: string[]; quiet?: boolean }[] = [
  { range: [forgeAt(0.055), forgeAt(0.145)], lines: ["I start with a spark: one idea."] },
  { range: [forgeAt(0.185), forgeAt(0.325)], lines: ["I give it a place to grow."] },
  { range: [forgeAt(0.385), forgeAt(0.5)], lines: ["I direct the AI, test, and try again."] },
  { range: [forgeAt(0.545), forgeAt(0.695)], lines: ["Until, one night, something holds."] },
  {
    range: [crossingAt(0.178), crossingAt(0.29)],
    lines: ["Not every world worked.", "Every one taught me something."],
  },
  {
    range: [crossingAt(0.79), crossingAt(0.875)],
    lines: ["I dreamed it. I directed it.", "AI helped me build it."],
    quiet: true,
  },
  { range: [crossingAt(0.905), crossingAt(0.985)], lines: ["The next one."] },
  { range: [signalAt(0.055), signalAt(0.17)], lines: ["Every world starts as a small signal."] },
  {
    range: [signalAt(0.24), signalAt(0.38)],
    lines: [
      "An idea. A late night. A quiet \u201cwhat if?\u201d",
      "Then you send it out and hope it reaches someone.",
    ],
  },
  { range: [signalAt(0.55), signalAt(0.645)], lines: ["If you made it this far, it reached you."] },
  {
    range: [signalAt(0.945), END],
    lines: ["The whole journey was in here."],
  },
];

export const INVITATION = {
  range: [signalAt(0.7), signalAt(0.855)] as Range,
  title: "Let\u2019s make something people remember.",
  body: "Have a project, an opportunity, or an idea that sounds a little impossible? I\u2019d love to hear about it. You don\u2019t need a perfect brief. A simple hello is enough.",
  button: "Send me a signal",
  launch: "Launch a light",
  goodbye: "Thank you for exploring my world. Now tell me about yours.",
};

export type Skill = {
  name: string;
  /** The fine drawing engraved for a skill. A tool has none: its name is engraved instead. */
  icon?: Glyph;
  color: string;
  group: "What I bring" | "My toolbox";
  /** Where it was used. Only things the projects themselves can show. */
  used: string;
  /**
   * Shows a brand's official logo on the glass instead of the name. Download it from that company's brand page, put
   * the file in public/icons, and name it here: logo: asset("/icons/claude.svg").
   */
  logo?: string;
};

const BRING = { color: "#ffb45e", group: "What I bring" } as const;
const TOOL = { color: "#8fd0ff", group: "My toolbox" } as const;
const ELSEWHERE = "Not in these three projects. Ask me where I use it.";
export const SKILLS: Skill[] = [
  {
    name: "Prompt engineering",
    icon: "prompt",
    ...BRING,
    used: "All three projects. I direct AI tools step by step, test what comes back, and ask again.",
  },
  {
    name: "Claude",
    ...TOOL,
    used: "All three projects. It writes the code I ask for and helps me find what is wrong with it.",
  },
  {
    name: "Game development",
    icon: "gamepad",
    ...BRING,
    used: "Fushimi Inari Time Travel, a first-person game in four eras, and Soft CD, a house you can walk through.",
  },
  { name: "Gemini", ...TOOL, used: ELSEWHERE },
  {
    name: "Connecting AI tools",
    icon: "nodes",
    ...BRING,
    used: "The Digital Odyssey. Lovable, GitHub and Claude all work on the same site.",
  },
  {
    name: "Antigravity",
    ...TOOL,
    used: "Fushimi Inari Time Travel. The project was worked on there.",
  },
  {
    name: "Digital research",
    icon: "lens",
    ...BRING,
    used: "Fushimi Inari Time Travel. Its notes separate what is documented from what is imagined.",
  },
  { name: "ChatGPT", ...TOOL, used: ELSEWHERE },
  {
    name: "Creative writing",
    icon: "pen",
    ...BRING,
    used: "The story of Fushimi Inari Time Travel: a lost name, a fire guardian and four eras.",
  },
  { name: "Visual Studio Code", ...TOOL, used: ELSEWHERE },
  { name: "Media editing", icon: "clapper", ...BRING, used: ELSEWHERE },
  { name: "Canva", ...TOOL, used: ELSEWHERE },
];
export const GROUPS = [BRING, TOOL].map(({ group, color }) => ({
  name: group,
  color,
  items: SKILLS.filter((s) => s.group === group),
}));
