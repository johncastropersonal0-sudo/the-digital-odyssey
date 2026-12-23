import { useCallback, useEffect, useRef, useState } from "react";
import { LinearFilter, VideoTexture } from "three";
import { clipFor } from "../clips";
import { journey } from "../journey";
import { CALM } from "./quality";
import { useTick } from "./stone";

export type Player = {
  video: HTMLVideoElement;
  /** Starts from the first frame, which the still picture shows too, so the change is not seen. */
  start: () => void;
  stop: () => void;
};

/**
 * A project's film as a texture. It is fetched a little before it is needed, only plays while its
 * screen is open, and stays null until there are frames to show. Colours stay as filmed.
 */
export function useClip(id: string, from: number, to: number) {
  const [texture, setTexture] = useState<VideoTexture | null>(null);
  const [near, setNear] = useState(false);
  const player = useRef<Player | null>(null);

  useTick(
    useCallback(() => {
      // Less motion was asked for: the still picture is all there is, and nothing is downloaded.
      const now = !CALM && journey.current > from && journey.current < to;
      setNear((was) => (was === now ? was : now));
    }, [from, to]),
  );

  // Made and torn down in one effect: React re-runs effects in development, and a disposed
  // video texture stops receiving frames, so it must never be reused.
  useEffect(() => {
    if (!near) return;
    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "auto";
    const clip = new VideoTexture(video);
    clip.minFilter = clip.magFilter = LinearFilter;
    clip.generateMipmaps = false;
    clip.anisotropy = 8;
    let gone = false;
    let wanted = false;
    const show = () => wanted && setTexture(clip);
    video.addEventListener("playing", show);
    const play = () => {
      // Some phones refuse to autoplay (low power mode); the still picture stays up then.
      if (wanted && !document.hidden) video.play().catch(() => {});
    };
    const seen = () => (document.hidden ? video.pause() : play());
    document.addEventListener("visibilitychange", seen);
    void clipFor(id).then((src) => {
      if (gone) return;
      video.src = src;
      play();
    });
    player.current = {
      video,
      start: () => {
        if (wanted) return;
        wanted = true;
        if (video.readyState > 0) video.currentTime = 0;
        play();
      },
      stop: () => {
        if (!wanted) return;
        wanted = false;
        video.pause();
        setTexture(null);
      },
    };
    return () => {
      gone = true;
      video.removeEventListener("playing", show);
      document.removeEventListener("visibilitychange", seen);
      video.pause();
      // Emptying the player gives its memory back at once.
      video.removeAttribute("src");
      video.load();
      clip.dispose();
      player.current = null;
      setTexture(null);
    };
  }, [id, near]);

  return { texture, player };
}
