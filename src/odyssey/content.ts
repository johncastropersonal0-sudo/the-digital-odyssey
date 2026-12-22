import lumen from "@/assets/projects/lumen.jpg.asset.json";
import tidewater from "@/assets/projects/tidewater.jpg.asset.json";
import halcyon from "@/assets/projects/halcyon.jpg.asset.json";
import vesper from "@/assets/projects/vesper.jpg.asset.json";

export const AUTHOR = {
  name: "Elio Maren",
  role: "Creative Developer",
  location: "Lisbon · Working worldwide",
  email: "hello@eliomaren.studio",
  links: [
    { label: "GitHub", href: "https://github.com/" },
    { label: "LinkedIn", href: "https://www.linkedin.com/" },
    { label: "Instagram", href: "https://www.instagram.com/" },
  ],
};

export type Project = {
  id: string;
  index: string;
  title: string;
  kind: string;
  year: string;
  client: string;
  summary: string;
  detail: string;
  tags: string[];
  image: string;
  /** Scroll range (0..1) during which the caption shows. */
  range: [number, number];
};

export const PROJECTS: Project[] = [
  {
    id: "lumen",
    index: "01",
    title: "Lumen Atlas",
    kind: "Interactive star map",
    year: "2026",
    client: "Serra Observatory",
    summary: "A living map of the night sky that 40,000 visitors a month steer with their hands.",
    detail:
      "A dome-sized star atlas driven by real ephemeris data. Visitors trace constellations in the air and the sky answers — rendered in real time across eleven blended projectors from a single browser tab.",
    tags: ["WebGL", "Projection mapping", "Realtime data"],
    image: lumen.url,
    range: [0.305, 0.372],
  },
  {
    id: "tidewater",
    index: "02",
    title: "Tidewater",
    kind: "Data film & site",
    year: "2025",
    client: "Atlantic Current Institute",
    summary: "Ten years of ocean current data, turned into a film you can scrub through.",
    detail:
      "A scroll-driven film that renders a decade of current measurements as light moving through water. Every frame is simulated live, so researchers can pause the story and read the actual numbers beneath it.",
    tags: ["GPU particles", "Scrollytelling", "Data design"],
    image: tidewater.url,
    range: [0.39, 0.456],
  },
  {
    id: "halcyon",
    index: "03",
    title: "Halcyon Engine",
    kind: "Realtime configurator",
    year: "2025",
    client: "Halcyon Motors",
    summary: "A showroom in the browser: an electric motorcycle, lit and built to order in real time.",
    detail:
      "A physically lit configurator that streams a 2 million polygon motorcycle to any phone in under three seconds. Paint, trim and lighting change instantly, and each build exports straight to the factory order.",
    tags: ["Three.js", "PBR pipeline", "Commerce"],
    image: halcyon.url,
    range: [0.472, 0.539],
  },
  {
    id: "vesper",
    index: "04",
    title: "Vesper Hall",
    kind: "Spatial concert",
    year: "2024",
    client: "Vesper Philharmonic",
    summary: "Six hundred hanging lights that move with the orchestra, conducted from a laptop.",
    detail:
      "A light instrument for a concert hall. The score drives six hundred suspended lamps through a browser-based control room, with a previsualisation so faithful the lighting was signed off before a single lamp was hung.",
    tags: ["Spatial audio", "Show control", "Previsualisation"],
    image: vesper.url,
    range: [0.555, 0.622],
  },
];

export type Chapter = { id: string; numeral: string; title: string; jump: number; start: number };

export const CHAPTERS: Chapter[] = [
  { id: "prologue", numeral: "0", title: "Prologue", jump: 0, start: 0 },
  { id: "threshold", numeral: "I", title: "The Threshold", jump: 0.185, start: 0.11 },
  { id: "archive", numeral: "II", title: "The Archive", jump: 0.28, start: 0.25 },
  { id: "forge", numeral: "III", title: "The Forge", jump: 0.73, start: 0.64 },
  { id: "signal", numeral: "IV", title: "The Signal", jump: 1, start: 0.86 },
];

export const CRAFT = [
  { name: "Realtime 3D", note: "Three.js, WebGL, WebGPU, shaders" },
  { name: "Motion & direction", note: "Camera, pacing, scroll narrative" },
  { name: "Interface engineering", note: "React, TypeScript, design systems" },
  { name: "Creative tooling", note: "Pipelines from Blender and Houdini to the browser" },
];
