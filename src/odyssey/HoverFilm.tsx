import { useEffect, useRef, useState } from "react";
import { clipFor } from "./clips";
import type { Project } from "./content";

/**
 * Shows a project's crisp poster still by default and lazily crossfades into its real muted
 * looping clip when hovered or focused — zero video bytes fetched until the visitor shows intent.
 */
export function HoverFilm({
  project,
  active,
  className = "",
}: {
  project: Project;
  active: boolean;
  className?: string;
}) {
  const [src, setSrc] = useState("");
  const [ready, setReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!active || src) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let alive = true;
    void clipFor(project.id).then((url) => {
      if (alive) setSrc(url);
    });
    return () => {
      alive = false;
    };
  }, [active, project.id, src]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !src) return;
    if (active) {
      void v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [active, src]);

  return (
    <div className={`hover-film ${className}`}>
      <img
        src={project.image}
        alt={project.imageAlt}
        referrerPolicy="no-referrer"
        className="hover-film-poster h-full w-full object-cover"
      />
      {src && (
        <video
          ref={videoRef}
          src={src}
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden
          onCanPlay={() => setReady(true)}
          className={`hover-film-video h-full w-full object-cover${active && ready ? " is-playing" : ""}`}
        />
      )}
    </div>
  );
}
