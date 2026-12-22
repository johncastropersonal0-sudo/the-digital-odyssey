import { useCallback, useEffect, useRef, useState } from "react";
import { VideoTexture } from "three";
import { journey } from "../journey";
import { useTick } from "./stone";

/**
 * A looping clip as a texture. It only downloads and plays between two points of the story, and is
 * null until there are frames to show. Colours stay as filmed: the shader decodes them.
 */
export function useClip(src: string, from: number, to: number) {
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
      // Emptying the player gives its memory back at once.
      video.removeAttribute("src");
      video.load();
      clip.dispose();
      player.current = null;
      setTexture(null);
    };
  }, [src]);

  const tick = useCallback(() => {
    const clip = player.current;
    if (!clip) return;
    const near = journey.current > from && journey.current < to && !document.hidden;
    if (near === clip.wanted) return;
    clip.wanted = near;
    // Some phones refuse to autoplay (low power mode); the still picture stays up then.
    if (near) clip.video.play().catch(() => {});
    else clip.video.pause();
  }, [from, to]);
  useTick(tick);

  return texture;
}
