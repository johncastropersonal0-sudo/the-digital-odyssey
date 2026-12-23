import { asset } from "./asset";

/**
 * Every project film comes in three sizes and two formats: AV1, which is sharper for its weight,
 * and H.264, which everything can play. This picks the one that suits the device in use.
 */
const SIZES = [
  { name: "1440", w: 2560, h: 1440, av1: "av01.0.13M.08", avc: "avc1.640033" },
  { name: "1080", w: 1920, h: 1080, av1: "av01.0.09M.08", avc: "avc1.64002a" },
  { name: "720", w: 1280, h: 720, av1: "av01.0.08M.08", avc: "avc1.640020" },
] as const;
type Size = (typeof SIZES)[number];

const film = (id: string, size: Size, format: "av1" | "avc") =>
  asset(`/projects/${id}-${size.name}${format === "av1" ? ".av1" : ""}.mp4`);

/** The biggest size worth sending: no more than the screen can show, and gentle on slow links. */
function wanted(): number {
  const link = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (link?.saveData || /2g|3g/.test(link?.effectiveType ?? "")) return 2;
  const dots = Math.max(window.innerWidth, window.innerHeight) * window.devicePixelRatio;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  if (touch) return Math.min(window.innerWidth, window.innerHeight) < 600 ? 2 : 1;
  // Only computers with a large, dense screen and plenty of cores get the largest one.
  const cores = navigator.hardwareConcurrency ?? 4;
  // A smaller computer draws the world at about the size of the smallest film, which spares it the work.
  if (cores < 8) return dots >= 2400 ? 1 : 2;
  return dots >= 2400 ? 0 : dots > 1400 ? 1 : 2;
}

async function runsWell(type: string, size: Size) {
  const ask = navigator.mediaCapabilities?.decodingInfo;
  if (!ask) return true;
  try {
    const can = await navigator.mediaCapabilities.decodingInfo({
      type: "file",
      video: { contentType: type, width: size.w, height: size.h, bitrate: 6_000_000, framerate: 60 },
    });
    return can.supported && can.smooth && can.powerEfficient;
  } catch {
    return true;
  }
}

const chosen = new Map<string, Promise<string>>();

/** The address of a project's film for this device. Asked once, then remembered. */
export function clipFor(id: string): Promise<string> {
  const known = chosen.get(id);
  if (known) return known;
  const pick = (async () => {
    const test = document.createElement("video");
    for (const size of SIZES.slice(wanted())) {
      const av1 = `video/mp4; codecs="${size.av1}"`;
      if (test.canPlayType(av1) && (await runsWell(av1, size))) return film(id, size, "av1");
      const avc = `video/mp4; codecs="${size.avc}"`;
      if (test.canPlayType(avc) && (await runsWell(avc, size))) return film(id, size, "avc");
    }
    return film(id, SIZES[2], "avc");
  })();
  chosen.set(id, pick);
  return pick;
}
