type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number };

/** Room round the paragraph, in pixels, for sparks to fly into. */
const MARGIN = 60;
const FALL = 70;

/** Tiny sparks that jump off each letter as it lands, drawn on one small canvas over the text. */
export class LetterSparks {
  private sparks: Spark[] = [];
  private last = 0;
  private count = 0;
  private wide = 0;
  private high = 0;
  private readonly pen: CanvasRenderingContext2D | null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.pen = canvas.getContext("2d");
  }

  private fit() {
    const page = this.canvas.parentElement;
    if (!page) return;
    const [w, h] = [page.clientWidth + MARGIN * 2, page.clientHeight + MARGIN * 2];
    if (w === this.wide && h === this.high) return;
    [this.wide, this.high] = [w, h];
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = w * sharp;
    this.canvas.height = h * sharp;
    Object.assign(this.canvas.style, {
      left: `${-MARGIN}px`,
      top: `${-MARGIN}px`,
      width: `${w}px`,
      height: `${h}px`,
      maxWidth: "none",
    });
    this.pen?.setTransform(sharp, 0, 0, sharp, 0, 0);
  }

  burst(x: number, y: number) {
    this.fit();
    for (let i = 0; i < 3; i++) {
      this.count += 1;
      const turn = (this.count * 0.618) % 1;
      const push = (this.count * 0.7548) % 1;
      this.sparks.push({
        x: x + MARGIN,
        y: y + MARGIN,
        vx: (turn - 0.5) * 90,
        vy: -24 - push * 62,
        age: 0,
        life: 0.45 + push * 0.5,
      });
    }
  }

  draw() {
    const now = performance.now();
    const delta = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const g = this.pen;
    if (!g || !this.sparks.length) return;
    g.clearRect(0, 0, this.wide, this.high);
    g.globalCompositeOperation = "lighter";
    this.sparks = this.sparks.filter((s) => (s.age += delta) < s.life);
    for (const s of this.sparks) {
      s.vy += FALL * delta;
      s.x += s.vx * delta;
      s.y += s.vy * delta;
      const left = 1 - s.age / s.life;
      g.strokeStyle = `rgba(255, ${Math.round(170 + 70 * left)}, ${Math.round(90 + 120 * left)}, ${left})`;
      g.lineWidth = 1.1 + left;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03);
      g.lineTo(s.x, s.y);
      g.stroke();
    }
  }
}
