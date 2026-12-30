import { useEffect, useRef } from "react";

type Speck = {
  x: number;
  y: number;
  size: number;
  alpha: number;
  depth: number;
  phase: number;
};

/**
 * Gallery-grade obsidian canvas behind the opening screen. No heavy sunbeams or loud flares —
 * just a deep slate-to-void gradient, razor-thin pointer-reactive astronomical hairlines, a single
 * luminous horizon thread, and sparse pinpoint dust motes for quiet depth before 3D loads.
 */
export function OpeningAtmosphere({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let px = 0.5;
    let py = 0.48;
    let tx = 0.5;
    let ty = 0.48;

    // Sparse, crisp sub-pixel dust specks — restraint over spectacle.
    const count = 26;
    const specks: Speck[] = Array.from({ length: count }, (_, i) => {
      const s1 = (i * 0.75487766) % 1;
      const s2 = (i * 0.56984029) % 1;
      return {
        x: s1,
        y: s2,
        size: 0.55 + ((i * 0.43) % 1) * 0.95,
        alpha: 0.1 + ((i * 0.61) % 1) * 0.28,
        depth: 0.4 + ((i * 0.29) % 1) * 1.1,
        phase: i * 1.9,
      };
    });

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onMove = (e: PointerEvent) => {
      tx = Math.max(0, Math.min(1, e.clientX / Math.max(1, window.innerWidth)));
      ty = Math.max(0, Math.min(1, e.clientY / Math.max(1, window.innerHeight)));
    };

    const draw = (time: number) => {
      const t = time * 0.001;
      px += (tx - px) * (reduced ? 1 : 0.05);
      py += (ty - py) * (reduced ? 1 : 0.05);

      const dx = px - 0.5;
      const dy = py - 0.5;
      const maxDim = Math.max(width, height);
      const minDim = Math.min(width, height);
      const cx = width * 0.5;
      const cy = height * 0.48;

      // Deep monochrome obsidian-blue ground with a barely-there warm horizon undertone.
      const base = ctx.createLinearGradient(0, 0, 0, height);
      base.addColorStop(0, "#080b11");
      base.addColorStop(0.58, "#0c1018");
      base.addColorStop(0.76, "#131318");
      base.addColorStop(1, "#07090e");
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, width, height);

      // Feather-soft pointer ambient wash — felt rather than seen.
      const washX = width * (0.5 + dx * 0.35);
      const washY = height * (0.48 + dy * 0.25);
      const wash = ctx.createRadialGradient(washX, washY, 0, washX, washY, maxDim * 0.46);
      wash.addColorStop(0, "rgba(232, 200, 158, 0.055)");
      wash.addColorStop(0.45, "rgba(180, 165, 150, 0.018)");
      wash.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural meridian arcs & vertical axis (like a precision lens or film gate).
      ctx.save();
      ctx.strokeStyle = "rgba(244, 236, 224, 0.045)";
      ctx.lineWidth = 1;

      const r1 = minDim * 0.38;
      const r2 = minDim * 0.56;
      const driftX = dx * -14;
      const driftY = dy * -10;

      ctx.beginPath();
      ctx.arc(cx + driftX * 0.7, cy + driftY * 0.7, r1, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(244, 236, 224, 0.028)";
      ctx.beginPath();
      ctx.arc(cx + driftX * 1.15, cy + driftY * 1.15, r2, 0, Math.PI * 2);
      ctx.stroke();

      // Whisper-thin central vertical meridian line.
      ctx.strokeStyle = "rgba(244, 236, 224, 0.035)";
      ctx.beginPath();
      ctx.moveTo(Math.round(cx + driftX * 0.35) + 0.5, 0);
      ctx.lineTo(Math.round(cx + driftX * 0.35) + 0.5, height);
      ctx.stroke();
      ctx.restore();

      // Crisp, restrained horizon thread sitting quietly above the filmstrip.
      const horizonY = Math.round(height * 0.74) + 0.5;
      const lineGrad = ctx.createLinearGradient(0, horizonY, width, horizonY);
      lineGrad.addColorStop(0, "rgba(244, 236, 224, 0)");
      lineGrad.addColorStop(0.22, "rgba(244, 236, 224, 0.06)");
      lineGrad.addColorStop(0.5, "rgba(235, 196, 138, 0.22)");
      lineGrad.addColorStop(0.78, "rgba(244, 236, 224, 0.06)");
      lineGrad.addColorStop(1, "rgba(244, 236, 224, 0)");
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(width, horizonY);
      ctx.stroke();

      // Tiny focused horizon breath directly behind center — pure restraint.
      const breathX = cx + dx * 48;
      const breath = ctx.createRadialGradient(breathX, horizonY, 0, breathX, horizonY, maxDim * 0.24);
      breath.addColorStop(0, "rgba(238, 194, 134, 0.09)");
      breath.addColorStop(0.45, "rgba(210, 152, 98, 0.025)");
      breath.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = breath;
      ctx.fillRect(0, horizonY - maxDim * 0.24, width, maxDim * 0.48);

      // Sparse pinpoint specks drifting gently with pointer parallax.
      for (const s of specks) {
        const twinkle = reduced ? 1 : 0.6 + 0.4 * Math.sin(t * 1.15 + s.phase);
        const mx = (s.x + (reduced ? 0 : Math.sin(t * 0.14 + s.phase) * 0.004)) * width - dx * s.depth * 22;
        const my = (s.y + (reduced ? 0 : Math.cos(t * 0.12 + s.phase) * 0.004)) * height - dy * s.depth * 14;
        ctx.fillStyle = `rgba(244, 236, 224, ${(s.alpha * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(mx, my, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced) raf = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    draw(0);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
    };
  }, [active]);

  return <canvas ref={canvasRef} aria-hidden className="opening-atmosphere" />;
}
