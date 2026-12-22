import { useCallback, useEffect, useRef, useState } from "react";
import { VideoTexture } from "three";
import { journey } from "../journey";
import { FORGE_SPAN } from "../progress";
import { useTick } from "./stone";

/** How close (in story progress) the visitor must be for a clip to play. */
const PLAY_WITHIN = 0.075;

/**
 * A looping clip as a texture. It only downloads and plays while the visitor is close, and is
 * null until there are frames to show. Colours stay as filmed: the shader decodes them.
 */
export function useClip(src: string, at: number) {
  const [texture, setTexture] = useState<VideoTexture | null>(null);
  const player = useRef<{ video: HTMLVideoElement; wanted: boolean } | null>(null);

  // Made and torn down in one effect: React re-runs effects in development, and a disposed
  // video texture stops receiving frames, so it must never be reused.
  useEffect(() => {
    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "none";
    video.src = src;
    const clip = new VideoTexture(video);
    const show = () => setTexture(clip);
    video.addEventListener("playing", show);
    player.current = { video, wanted: false };
    return () => {
      video.removeEventListener("playing", show);
      video.pause();
      clip.dispose();
      player.current = null;
      setTexture(null);
    };
  }, [src]);

  const tick = useCallback(() => {
    const clip = player.current;
    if (!clip) return;
    const near = Math.abs(journey.current - at) < PLAY_WITHIN && journey.current < FORGE_SPAN.from;
    if (near === clip.wanted) return;
    clip.wanted = near;
    // Some phones refuse to autoplay (low power mode); the still picture stays up then.
    if (near) clip.video.play().catch(() => {});
    else clip.video.pause();
  }, [at]);
  useTick(tick);

  return texture;
}
