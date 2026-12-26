import {
  Matrix4,
  type Matrix3,
  type Vector2,
  BufferAttribute,
  BufferGeometry,
  Euler,
  InstancedMesh,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  Scene,
  Vector3,
  type DataTexture,
  type ShaderMaterial,
  type WebGLRenderer,
} from "three";
import { messOf, paceOf } from "../../hand/doubts";
import { baking, compose, type Hand, type Ink, type Manner } from "../../hand/write";
import { CALM, LITE } from "../quality";
import { smooth } from "../track";
import { paperMaps, type Maps, type Tear } from "./maps";
import {
  darkMaterial,
  doubtMaterial,
  inkTexture,
  LAYERS,
  lightMaterial,
  pageMaterial,
  scrapMaterial,
  shadowMaterial,
  sharedUniforms,
  sparkMaterial,
  type Shared,
} from "./paint";
import { RIPS, tearUp, type Bit } from "./rips";
import { AT, BEATS, eyePath, FULL, LINE, PHONE, SCRAP, SHEET, UGLY, type Beat } from "./timeline";
import { visitor } from "./visitor";

const FOV = 30;
const HALF = Math.tan((FOV * Math.PI) / 360);
const [W, H] = SHEET;
const share = (from: number, to: number, x: number) => Math.min(1, Math.max(0, (x - from) / (to - from)));
const luck = (n: number) => {
  const s = Math.sin(n * 91.7 + 3.1) * 43758.5453;
  return s - Math.floor(s);
};

/** A few large tears and many small ones, some on top of each other. The first sits under the last doubt. */
const TEARS: Tear[] = [
  [W - 2.7 * SCRAP, H - 1.0 * SCRAP, 0.62 * SCRAP, 0.62],
  ...(
    PHONE
      ? [[0.3, 0.42, 1.25, 0.3], [0.68, 0.25, 0.9, 0.12], [0.2, 0.7, 0.7, 0.5], [0.86, 0.55, 0.42, 0.42], [0.45, 0.62, 0.3, 0.7], [0.12, 0.24, 0.34, 0.8], [0.62, 0.28, 0.3, 0.22]]
      : [[0.7, 0.3, 1.45, 0.16], [0.24, 0.62, 1.25, 0.4], [0.52, 0.86, 0.85, 0.66], [0.745, 0.375, 0.6, 0.3], [0.36, 0.2, 0.42, 0.5], [0.87, 0.62, 0.38, 0.75], [0.1, 0.4, 0.34, 0.58], [0.285, 0.7, 0.36, 0.82], [0.6, 0.55, 0.28, 0.46], [0.44, 0.45, 0.22, 0.7]]
  ).map(([x = 0, y = 0, r = 1, at = 0]): Tear => [x * W, y * H, r, at]),
];

type Written = { ink: Ink; map: DataTexture; wide: number };
type Wanted = [text: string, hand: Hand, manner: Manner, sharp: number, pad: number];
function* writing(gl: WebGLRenderer, [text, hand, manner, sharp, pad]: Wanted): Generator<void, Written> {
  const line = compose(text, hand, manner);
  yield;
  const ink = yield* baking(line, sharp, pad);
  const map = yield* inkTexture(ink);
  yield;
  gl.initTexture(map);
  return { ink, map, wide: ink.box[2] - ink.box[0] - pad * 2 };
}
const write = (gl: WebGLRenderer, ...wanted: Wanted): Written => {
  const work = writing(gl, wanted);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
};

type Shred = { bit: Bit; mesh: Mesh; skin: ShaderMaterial };
type Piece = { beat: Beat; wide: number; body: InstancedMesh; skin: ShaderMaterial; shadow: Mesh; shade: ShaderMaterial; time: number };

/** Builds the whole scene piece by piece, so that no single frame has to wait for it. */
export function makeStage(gl: WebGLRenderer) {
  const scene = new Scene();
  const eye = new PerspectiveCamera(FOV, 1, 0.1, 900);
  const maps: Maps = paperMaps(gl, W, H, LITE ? (PHONE ? 58 : 60) : 88, TEARS, W * (PHONE ? 0.13 : 0.075));
  const shared: Shared = sharedUniforms(maps);
  const plane = new PlaneGeometry(1, 1);
  const trash: { dispose: () => void }[] = [plane, maps];
  const pieces: Piece[] = [];
  const shreds: Shred[] = [];
  /** The scrap has a small scene of its own for when it comes back. */
  const later = new Scene();
  const lens = new PerspectiveCamera(FOV, 1, 0.1, 100);
  const parts: {
    page?: Mesh;
    pageSkin?: ShaderMaterial;
    scrap?: Mesh;
    scrapSkin?: ShaderMaterial;
    ugly?: Written;
    okay?: { mesh: Mesh; skin: ShaderMaterial; one: Written };
    gold: { mesh: Mesh; skin: ShaderMaterial; one: Written; row: number }[];
    embers?: { mesh: Points; skin: ShaderMaterial };
    sparks?: { mesh: Points; skin: ShaderMaterial };
    guest?: { mesh: Mesh; skin: ShaderMaterial; one: Written; born: number };
  } = { gold: [] };

  const dark = new Mesh(new PlaneGeometry(2, 2), darkMaterial());
  dark.frustumCulled = false;
  dark.renderOrder = -10;
  scene.add(dark);
  trash.push(dark.geometry, dark.material);

  const add = <T extends Mesh | Points>(mesh: T, order: number) => {
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  };
  const points = (places: Float32Array, seeds: Float32Array) => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(places, 3));
    g.setAttribute("seed", new BufferAttribute(seeds, 4));
    trash.push(g);
    return g;
  };

  const jobs: (() => boolean)[] = [];
  /** Writes a line in bites of a few milliseconds, then goes on with it. */
  const slowly = (wanted: Wanted, then: (one: Written) => void) => {
    let work: Generator<void, Written> | null = null;
    jobs.push(() => {
      work ??= writing(gl, wanted);
      const until = performance.now() + 3;
      do {
        const step = work.next();
        if (!step.done) continue;
        then(step.value);
        return true;
      } while (performance.now() < until);
      return false;
    });
  };
  jobs.push(() => maps.step());
  let ugly: Written | null = null;
  slowly(["it's ugly", "own", { how: "careful", pace: 0.9, mess: 0, seed: 1 }, LITE ? 64 : 92, 0.6], (one) => (ugly = one));
  const again = ["i messed it up", "it's too big for me", "so many errors", "it's still not done", "too many ideas", "i'll do it tomorrow"];
  slowly([again.join("   "), "reenie", { how: "rush", pace: 3, mess: 0.25, seed: 12 }, LITE ? 20 : 28, 0.6], (hum) => {
    const one = ugly;
    if (!one) return;
    const at: [number, number, number] = [W - (8.4 - UGLY.x) * SCRAP, H - (4.9 - UGLY.y) * SCRAP, UGLY.size * SCRAP];
    trash.push(hum.map);
    const skin = pageMaterial(shared, one.map, one.ink, at, SCRAP, hum, [LINE.x - 0.6, LINE.y - 1.1, LINE.x + LINE.wide + 0.4, LINE.y + 1]);
    const r = UGLY.size * 0.46;
    const stop = new Vector3(UGLY.x + one.wide * UGLY.size + 0.42, UGLY.y - r * 0.72, r);
    (skin.uniforms["uStop"] as { value: Vector3 }).value.copy(stop);
    const geometry = new PlaneGeometry(W, H, 24, 14);
    const page = add(new Mesh(geometry, skin), 0);
    const scrapSkin = scrapMaterial(shared, one.map, one.ink, at, SCRAP);
    (scrapSkin.uniforms["uStop"] as { value: Vector3 }).value.copy(stop);
    const sheet = new PlaneGeometry(1, 1, 60, 36);
    const scrap = add(new Mesh(sheet, scrapSkin), 900);
    Object.assign(parts, { page, pageSkin: skin, scrap, scrapSkin, ugly: one });
    const small = new PlaneGeometry(1, 1, 14, 10);
    trash.push(small);
    tearUp([stop.x, stop.y]).forEach((bit, i) => {
      jobs.unshift(() => {
        const paint = scrapMaterial(shared, one.map, one.ink, at, SCRAP, bit);
        (paint.uniforms["uStop"] as { value: Vector3 }).value.copy(stop);
        const mesh = new Mesh(small, paint);
        mesh.frustumCulled = false;
        mesh.renderOrder = i;
        later.add(mesh);
        shreds.push({ bit, mesh, skin: paint });
        trash.push(paint);
        return true;
      });
    });
    trash.push(geometry, skin, scrapSkin, sheet, one.map);
  });
  BEATS.forEach((beat, i) => {
    const manner = { how: beat.how, pace: paceOf(beat.n), mess: messOf(beat.n), seed: beat.n + 1 };
    slowly([beat.text, beat.hand, manner, LITE ? 34 : 46, 0.6], (one) => {
      const skin = doubtMaterial(shared, one.map, one.ink, [...beat.at, beat.size], beat.turn, beat.red);
      const body = add(new InstancedMesh(plane, skin, LAYERS), 10 + i);
      const shade = shadowMaterial(one.map, one.ink);
      const shadow = add(new Mesh(plane, shade), 5);
      pieces[i] = { beat, wide: one.wide, body, skin, shadow, shade, time: one.ink.time };
      trash.push(skin, shade, one.map, body);
    });
  });
  slowly(["i almost quit.", "own", { how: "stall", pace: 0.8, mess: 0.5, seed: 4 }, LITE ? 44 : 64, 0.6], (one) => {
    const skin = lightMaterial(shared, one.map, one.ink, false);
    parts.okay = { mesh: add(new Mesh(plane, skin), 1000), skin, one };
    trash.push(skin, one.map);
  });
  (PHONE ? ["I MADE IT", "ANYWAY"] : ["I MADE IT ANYWAY"]).forEach((text, row) => {
    slowly([text, "own", { how: "press", pace: 1, mess: 0.35, seed: 6 + row }, 84, 1.1], (one) => {
      const skin = lightMaterial(shared, one.map, one.ink, true);
      parts.gold.push({ mesh: add(new Mesh(plane, skin), 1010 + row), skin, one, row });
      trash.push(skin, one.map);
    });
  });
  jobs.push(() => {
    const n = LITE ? 500 : 1500;
    const [places, seeds] = [new Float32Array(n * 3), new Float32Array(n * 4)];
    for (let i = 0; i < n; i++) {
      const [x, y] = [luck(i) * W, luck(i + 0.37) * H];
      places.set([x - W / 2, H / 2 - y, 0.1], i * 3);
      // Each ember goes up when the fire reaches it.
      const far = Math.min(Math.hypot((x / W - 0.86) * (W / H), y / H - 1), Math.hypot((x / W - 0.12) * (W / H), y / H - 0.1) + 0.16);
      seeds.set([Math.min(1, (far + 0.25) / 2.1) / 0.72, luck(i * 1.7), luck(i * 2.3), luck(i * 3.1)], i * 4);
    }
    const skin = sparkMaterial();
    parts.embers = { mesh: add(new Points(points(places, seeds), skin), 1100), skin };
    trash.push(skin);
    return true;
  });
  jobs.push(() => {
    // The sparks start exactly on the strokes of the golden words.
    const rows = parts.gold.map(({ one, row }) => ({ row, one, line: compose(PHONE ? (row ? "ANYWAY" : "I MADE IT") : "I MADE IT ANYWAY", "own", { how: "press", pace: 1, mess: 0.35, seed: 6 + row }) }));
    const spots = rows.flatMap(({ row, one, line }) => line.strokes.flatMap((s) => s.points.map((p) => ({ row, one, p }))));
    const n = LITE ? 900 : 3200;
    const [places, seeds] = [new Float32Array(n * 3), new Float32Array(n * 4)];
    for (let i = 0; i < n; i++) {
      const spot = spots[Math.floor(luck(i * 1.13) * spots.length)];
      if (!spot) continue;
      const [x, y, size] = goldPlace(spot.one, spot.row);
      const [a, r] = [luck(i * 5.7) * 6.283, luck(i * 2.9) * 0.16];
      places.set([x + (spot.p.x + Math.cos(a) * r) * size, y - (spot.p.y + Math.sin(a) * r) * size, 0], i * 3);
      seeds.set([luck(i * 1.7), luck(i * 2.1), luck(i * 2.7), luck(i * 3.3)], i * 4);
    }
    const skin = sparkMaterial();
    if (skin.uniforms["uKind"]) skin.uniforms["uKind"].value = 1;
    parts.sparks = { mesh: add(new Points(points(places, seeds), skin), 1200), skin };
    trash.push(skin);
    return true;
  });

  // Everything goes to the graphics card now, so nothing has to wait for it once it is shown.
  let compiled = false;
  let asked = false;
  jobs.push(() => {
    if (!asked) {
      asked = true;
      const done = () => (compiled = true);
      Promise.all([gl.compileAsync(scene, eye), gl.compileAsync(later, lens)]).then(done, done);
    }
    return compiled;
  });

  let ready = false;
  return {
    scene,
    eye,
    dark,
    shared,
    pieces,
    shreds,
    later,
    lens,
    parts,
    path: null as ReturnType<typeof eyePath> | null,
    get ready() {
      return ready;
    },
    /** Works for about this many milliseconds on whatever is still missing. */
    build(budget: number) {
      const until = performance.now() + budget;
      while (jobs.length && performance.now() < until) {
        const job = jobs[0];
        if (!job) break;
        if (job()) jobs.splice(jobs.indexOf(job), 1);
        else if (jobs.length === 1) break;
      }
      if (!jobs.length && !ready) {
        this.path = eyePath(pieces.map((one) => one.wide));
        ready = true;
      }
      return ready;
    },
    /** The visitor's own line. It lives here, in this picture, and nowhere else. */
    invite(text: string) {
      this.forget();
      if (!text.trim()) return;
      const one = write(gl, text.trim().toLowerCase(), "own", { how: "careful", pace: 1.5, mess: 0.6, seed: 9 }, LITE ? 40 : 56, 0.6);
      const size = Math.min(LINE.size, LINE.wide / Math.max(1, one.wide));
      const skin = doubtMaterial(shared, one.map, one.ink, [LINE.x, LINE.y, size], 0, false);
      const mesh = add(new Mesh(plane, skin), 8);
      mesh.position.set(LINE.x - W / 2, H / 2 - LINE.y, 0.01);
      mesh.scale.setScalar(size);
      parts.guest = { mesh, skin, one, born: -1 };
    },
    forget() {
      const guest = parts.guest;
      if (!guest) return;
      scene.remove(guest.mesh);
      guest.skin.dispose();
      guest.one.map.dispose();
      guest.one.ink.data.fill(0);
      delete parts.guest;
    },
    dispose() {
      this.forget();
      trash.forEach((one) => one.dispose());
    },
  };
}
export type Stage = ReturnType<typeof makeStage>;

/** Where the golden words stand when the eye sees the whole sheet: x, y of the line's start, and its size. */
function goldPlace(one: Written, row: number): [number, number, number] {
  const wide = FULL * (window.innerWidth / Math.max(1, window.innerHeight));
  const size = PHONE ? (wide * 0.84) / 12.4 : Math.min((wide * 0.8) / one.wide, FULL / 5.2);
  const [x0, , x1] = one.ink.box;
  return [-((x0 + x1) / 2) * size, PHONE ? (row ? -2.1 : 1.6) * size : -0.1 * size + size * 0.95, size];
}

const v = { from: new Vector3(), to: new Vector3(), at: new Vector3(), mid: new Vector3() };
const [q, e] = [new Quaternion(), new Euler()];
const set = (skin: ShaderMaterial, values: Record<string, unknown>) => {
  for (const [name, value] of Object.entries(values)) {
    const slot = skin.uniforms[name];
    if (slot) slot.value = value;
  }
};

/** Puts everything where it belongs at one moment. The same moment always looks the same, from both directions. */
const turned = new Matrix4();
export function play(stage: Stage, d: number, clock: number, sway: { x: number; y: number }, aspect: number, height: number) {
  const { eye, parts, pieces, shared, path } = stage;
  const { page, pageSkin, scrap, scrapSkin, ugly, okay, embers, sparks } = parts;
  if (!path || !page || !pageSkin || !scrap || !scrapSkin || !ugly) return false;
  const [px, py, pv] = path as [(x: number) => number, (x: number) => number, (x: number) => number];
  const calm = CALM;
  // Without motion the eye stays where it is, and sees all of it.
  const still = calm;
  const when = Math.max(AT.arrive, d);
  let [ex, ey] = still ? [W / 2, H / 2] : [px(when), py(when)];
  const ev = still ? FULL : pv(when);

  // The sheet comes out of the dark, turning, until it is all there is.
  const near = calm ? 1 : 1 - (1 - share(0, AT.arrive, d)) ** 2.4;
  const away = 1 - near;
  const back = calm ? 1 : 1 + 30 * (1 - share(0, AT.arrive, d)) ** 3.2;

  // Every landing shakes the table a little, and so does a pen that is pressed too hard.
  let [jx, jy] = [0, 0];
  if (!calm) {
    for (const { beat } of pieces) {
      const since = d - beat.land;
      const hard = beat.hand === "rock" ? 1.7 : 1;
      if (since > 0 && since < 0.4) {
        const k = Math.exp(-since * 15) * 0.055 * hard;
        jx += Math.sin(since * 95 + beat.n) * k;
        jy += Math.cos(since * 83) * k;
      }
      if (beat.hand === "rock" && d > beat.write && d < beat.done) {
        jx += Math.sin(d * 210) * 0.014;
        jy += Math.sin(d * 173) * 0.014;
      }
    }
  }
  ex += jx * (ev / 10);
  ey += jy * (ev / 10);
  const dist = (ev / 2 / HALF) * back;
  eye.aspect = aspect;
  eye.position.set(ex - W / 2 + sway.x * 0.012 * ev, H / 2 - ey + sway.y * 0.012 * ev, dist);
  eye.lookAt(ex - W / 2 + sway.x * 0.004 * ev, H / 2 - ey + sway.y * 0.004 * ev, 0);
  eye.updateProjectionMatrix();

  const full = share(AT.arrive * 0.72, AT.arrive * 0.97, d);
  const lift = smooth(AT.apart + 0.2, AT.end, d);
  const night = calm ? smooth(0, AT.arrive * 0.6, d) * (1 - lift) : full * (1 - lift);
  const ember = smooth(AT.burned - 0.55, AT.burned - 0.05, d) * (1 - smooth(AT.gold, AT.gold + 0.16, d));
  const flare = smooth(AT.gold - 0.12, AT.gold + 0.06, d) * (1 - smooth(AT.gold + 0.05, AT.gold + 0.3, d));
  const spot = PHONE ? [0.5, 0.6] : [0.5, 0.62];
  const darkSkin = stage.dark.material;
  set(darkSkin, { uShow: night, uClock: clock, uAspect: aspect });
  const glow = darkSkin.uniforms["uEmber"]?.value as { set: (...n: number[]) => void } | undefined;
  glow?.set(spot[0] ?? 0.5, (spot[1] ?? 0.6) + 0.004 * Math.sin(clock * 0.9), ember + flare * (calm ? 0.4 : 1.4), 1 + flare * 5);

  // Tears fall while the words pile up.
  shared.uCried.value = 0.08 + 1.25 * share(AT.arrive, AT.quiet + 0.8, d);
  const press = share(AT.stop, AT.held, d);
  const burn = calm ? 0 : share(AT.burn, AT.burned, d);
  shared.uBurn.value = burn;
  shared.uDim.value = 1 - 0.3 * smooth(AT.stop, AT.stop + 1.4, d) * (1 - smooth(AT.held, AT.held + 0.5, d));
  const pageFade = calm ? smooth(0, AT.arrive * 0.6, d) * (d < AT.burned ? 1 : 0) : smooth(0, 0.12, d);
  // Without motion the dark simply comes back over everything.
  if (calm) {
    const over = d > AT.burn && d < AT.burned;
    stage.dark.renderOrder = over ? 990 : -10;
    if (over) set(darkSkin, { uShow: smooth(AT.burn, AT.burned - 0.05, d) });
  }

  page.visible = pageFade > 0.002 && burn < 0.999;
  page.rotation.set(-0.75 * away, 0.95 * away, -0.4 * away + (calm ? 0 : 0.0));
  page.position.set(26 * away * away, -10 * away * away, 0);
  const inked = share(AT.quiet, AT.written, d);
  const pushed = press <= 0 ? 0 : 0.1 * share(0, 0.04, press) + 0.9 * smooth(0.08, 0.62, press);
  const soaked = calm ? (press > 0 ? 1 : 0) : Math.sqrt(share(0.3, 1, press));
  const rip = calm ? (d > AT.held ? 99 : -1) : d > AT.held ? 13.2 * share(AT.held, AT.ripped, d) ** 1.25 : -1;
  set(pageSkin, {
    uTime: calm ? (inked > 0 ? 1e4 : 0) : ugly.ink.time * inked,
    uPress: calm ? (press > 0 ? 1 : 0) : pushed,
    uSoak: soaked,
    // From the fourth doubt on the empty paper fills up too.
    uFill: calm ? (d > AT.last - 1.5 ? 1 : 0) : share(BEATS[3]?.write ?? 4, AT.last, d),
    uRip: rip,
    uFade: pageFade,
    uTime2: away * 1.2,
  });

  // The scrap: it peels off, comes up to the eye so nobody misses it, and flutters away.
  const f = share(AT.ripped, AT.gone, d);
  scrap.visible = d > AT.held && d < AT.gone + 0.02;
  if (scrap.visible) {
    const cornered = v.from.set(W / 2 - 4.2 * SCRAP, -H / 2 + 2.45 * SCRAP, 0.05);
    scrap.scale.setScalar(SCRAP);
    if (calm) {
      scrap.position.copy(cornered);
      scrap.rotation.set(0, 0, 0);
      set(scrapSkin, { uRip: 60, uFade: 1 - f });
    } else {
      const c = v.mid.set(eye.position.x, eye.position.y, eye.position.z * 0.52);
      const up = smooth(0, 0.42, f);
      const off = share(0.62, 1, f) ** 2;
      scrap.position.lerpVectors(cornered, c, up);
      scrap.position.x += Math.sin(f * 9) * 0.35 * up - off * ev * 0.95;
      scrap.position.y += Math.sin(f * 6.5) * 0.3 * up + off * ev * 0.62;
      scrap.position.z += off * eye.position.z * 0.3;
      scrap.rotation.set(Math.sin(f * 8) * 0.42 * up + off * 2.4, Math.sin(f * 6 + 1) * 0.5 * up - off * 2, -0.1 * up + off * 1.4);
      set(scrapSkin, { uRip: d < AT.ripped ? rip : 60, uFade: 1, uBend: d < AT.ripped ? 1 : 1 + 0.7 * up, uDim: shared.uDim.value, uShade: 0.8 + 0.2 * up });
    }
  }

  pieces.forEach((one, i) => {
    const { beat, body, skin, shadow, shade, wide } = one;
    const { write: begin, done, near: front, leave, land, size, turn, at } = beat;
    const show = d > begin && d < (calm ? AT.burned : AT.burned + 0.4);
    body.visible = shadow.visible = show;
    if (!show) return;
    if (calm) {
      // Without motion a doubt simply fades in where it belongs.
      const here = smooth(begin, begin + 0.45, d);
      body.position.set(at[0] - W / 2, H / 2 - at[1], 0.05);
      body.quaternion.setFromEuler(e.set(0, 0, -turn));
      body.scale.setScalar(size);
      shadow.position.set(at[0] - W / 2 + 0.07, H / 2 - at[1] - 0.06, 0.02);
      shadow.quaternion.copy(body.quaternion);
      shadow.scale.setScalar(size);
      set(skin, { uTime: 1e4, uCut: 1, uFade: here });
      set(shade, { uHigh: 0.1, uDark: 0.42 * here });
      return;
    }
    const written = share(begin, done, d);
    const up = smooth(done, front, d);
    const slam = share(leave, land, d) ** 2.6;
    const high = up * (1 - slam);
    const cut = smooth(done, done + 0.07, d);
    const rest = 0.05 + 0.32 * luck(beat.n * 3.7);
    // Its middle, on the page and in front of the visitor.
    const [cx, cy] = [wide / 2, -0.35];
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    v.from.set(at[0] - W / 2 + (cx * cos - cy * sin) * size, H / 2 - at[1] - (cx * sin + cy * cos) * size, cut * (rest * (d > leave ? 1 : 0.2)));
    const sees = Math.max((wide * size * (PHONE ? 1.16 : 1.55)) / aspect, size * 6.5);
    const lane = i % 3 === 0 ? 0 : i % 3 === 1 ? 0.2 : -0.2;
    v.to.set(
      eye.position.x + Math.max(-0.05, Math.min(0.05, (v.from.x - eye.position.x) / 60)) * sees * aspect,
      eye.position.y + sees * lane * (beat.n > 9 ? 1 : 0.3) + Math.sin(clock * 1.3 + i) * 0.02 * sees,
      Math.max(1, dist - sees / 2 / HALF),
    );
    // Only a few of them come all the way up to be read. The rest just jump off the page and land.
    if (!beat.star) v.to.copy(v.from).add(v.mid.set(0, 0.25, dist * 0.2));
    v.at.lerpVectors(v.from, v.to, high);
    v.at.y += Math.sin(Math.PI * high) * (beat.star ? 0.06 : 0.012) * ev * (1 - slam);
    const wobble = Math.sin(Math.PI * Math.min(1, up)) * (1 - slam);
    e.set(
      -0.5 * wobble * (0.6 + luck(i)) + (1 - high) * cut * (luck(beat.n * 1.3) - 0.5) * 0.07,
      0.75 * wobble * (luck(i * 2) - 0.5) * 2 + (1 - high) * cut * (luck(beat.n * 2.3) - 0.5) * 0.07,
      -turn * (1 - high) + (luck(i * 5) - 0.5) * 0.12 * high,
    );
    // When the page burns, they all come loose at once and rush past.
    const blow = share(AT.burn + 0.35 * luck(i * 7.1), AT.burn + 0.35 * luck(i * 7.1) + 0.5, d);
    if (blow > 0) {
      const k = blow * blow;
      v.at.x += (v.at.x - eye.position.x) * k * 0.5 + (luck(i * 9) - 0.5) * 8 * k;
      v.at.y += (v.at.y - eye.position.y) * k * 0.5 + (luck(i * 11) - 0.3) * 7 * k;
      v.at.z += dist * 1.15 * k;
      e.x += (luck(i * 3) - 0.5) * 5 * k;
      e.y += (luck(i * 4) - 0.5) * 5 * k;
      e.z += (luck(i * 6) - 0.5) * 3 * k;
      if (v.at.z > dist - 0.6) body.visible = shadow.visible = false;
    }
    q.setFromEuler(e);
    body.quaternion.copy(q);
    body.scale.setScalar(size);
    body.position.copy(v.mid.set(-cx * size, cy * size, 0).applyQuaternion(q)).add(v.at);
    body.renderOrder = high > 0.02 || blow > 0 ? 500 + i : 10 + i;
    const reach = Math.min(1, v.at.z / (dist * 0.55));
    const fall = v.at.z * 0.42;
    shadow.quaternion.setFromEuler(e.set(0, 0, e.z));
    shadow.scale.setScalar(size * (1 + 0.25 * reach));
    shadow.position
      .copy(v.mid.set(-cx * shadow.scale.x, cy * shadow.scale.x, 0).applyQuaternion(shadow.quaternion))
      .add(v.from.set(v.at.x + Math.min(3.5, fall), v.at.y - Math.min(2.6, fall * 0.75), 0.01));
    set(skin, { uTime: one.time * written * 1.001 + Math.max(0, d - done) * 6, uCut: cut, uFade: 1 });
    (skin.uniforms["uTilt"]?.value as Vector3 | undefined)?.set(0, 0, 1).applyQuaternion(q);
    set(shade, { uHigh: reach, uDark: cut * (0.42 - 0.3 * reach) * (1 - share(0, 0.3, blow)) });
    if (cut <= 0) shadow.visible = false;
  });

  const guest = parts.guest;
  if (guest) {
    if (guest.born < 0) guest.born = clock;
    guest.mesh.visible = d < AT.burned;
    set(guest.skin, { uTime: calm ? 1e4 : (clock - guest.born) * 1.6, uFade: 1 });
    // Burned is burned: nothing of it is kept, not even for the way back.
    if (d > AT.burned - 0.05) stage.forget();
  }

  if (embers) {
    embers.mesh.visible = !calm && burn > 0 && d < AT.ember;
    set(embers.skin, { uFly: share(AT.burn, AT.burned + 0.5, d) * 1.25, uHeight: height, uClock: clock });
  }

  const mid = { x: eye.position.x, y: eye.position.y };
  if (okay) {
    const show = smooth(AT.ember - 0.05, AT.ember + 0.05, d) * (1 - smooth(AT.gold - 0.05, AT.gold + 0.12, d));
    okay.mesh.visible = show > 0.002;
    const size = (ev * aspect * (PHONE ? 0.74 : 0.42)) / okay.one.wide;
    okay.mesh.scale.setScalar(size);
    okay.mesh.position.set(mid.x - (okay.one.wide / 2) * size, mid.y - ev * (PHONE ? 0.02 : 0.045), 0);
    const time = calm ? 1e4 : okay.one.ink.time * share(AT.ember, AT.said, d) + Math.max(0, d - AT.said) * 4;
    set(okay.skin, { uTime: time, uShow: show });
    (okay.skin.uniforms["uEmber"]?.value as Vector3 | undefined)?.set(okay.one.wide / 2, -(ev * 0.165) / size, 1);
  }
  parts.gold.forEach(({ mesh, skin, one, row }) => {
    const come = share(AT.gold, AT.full, d);
    const rush = calm ? 1 : 1 - (1 - come) ** 3;
    const show = (calm ? smooth(AT.gold, AT.full, d) : smooth(0, 0.18, come)) * (1 - smooth(AT.apart, AT.apart + (calm ? 0.5 : 0.14), d));
    mesh.visible = show > 0.002;
    const [x, y, size] = goldPlace(one, row);
    const k = rush * (1 + (calm ? 0 : 0.045) * smooth(AT.full - 0.1, AT.apart, d));
    mesh.scale.setScalar(size * Math.max(0.001, k));
    // It grows out of the very place where the ember was.
    const [ox, oy] = [mid.x, mid.y + ev * 0.12 * (1 - rush)];
    // Solid gold: it swings round to the front as it comes, and then turns a little with the visitor.
    const past = share(AT.full - 0.2, AT.apart, d);
    const yaw = calm ? -0.3 : -1.3 * (1 - rush) + 0.36 - 0.72 * past + sway.x * 0.24 + Math.sin(clock * 0.6) * 0.025;
    const pitch = calm ? -0.24 : -0.6 * (1 - rush) - 0.26 - sway.y * 0.18 + Math.cos(clock * 0.5) * 0.02;
    mesh.rotation.set(pitch, yaw, 0);
    mesh.position.set(x * k, y * k, 0).applyEuler(mesh.rotation);
    mesh.position.x += ox;
    mesh.position.y += oy;
    mesh.updateMatrixWorld();
    const { uEye, uLamp, uTurn } = skin.uniforms;
    mesh.worldToLocal((uEye?.value as Vector3).copy(eye.position));
    (uLamp?.value as Vector2).set(sway.x, sway.y);
    (uTurn?.value as Matrix3).setFromMatrix4(turned.makeRotationFromEuler(mesh.rotation));
    set(skin, { uShow: show, uClock: clock, uHeat: calm ? 0 : 1 - smooth(0.25, 1.4, (d - AT.gold) / (AT.full - AT.gold)) + 0.7 * smooth(AT.apart - 0.12, AT.apart + 0.05, d) });
  });
  if (sparks) {
    const fly = share(AT.apart, AT.end, d);
    sparks.mesh.visible = !calm && fly > 0 && fly < 1;
    sparks.mesh.position.set(mid.x, mid.y, 0);
    sparks.mesh.scale.setScalar(1.045);
    // They leave from the letters as they are turned at that moment.
    if (parts.gold[0]) sparks.mesh.rotation.copy(parts.gold[0].mesh.rotation);
    set(sparks.skin, { uFly: fly * 1.3, uHeight: height, uClock: clock });
    (sparks.skin.uniforms["uSpan"]?.value as { set: (a: number, b: number) => void } | undefined)?.set(ev * aspect * 3, ev * 3);
  }

  // Where the visitor's line is on the screen, for the page above this one.
  v.at.set(LINE.x - W / 2, H / 2 - LINE.y, 0).project(eye);
  visitor.x = (v.at.x * 0.5 + 0.5) * 100;
  visitor.y = (0.5 - v.at.y * 0.5) * 100;
  visitor.size = (LINE.size / ev) * 100;
  visitor.wide = (LINE.wide / (ev * aspect)) * 100;
  visitor.show = d > AT.visitor[0] - 0.1 && d < AT.visitor[1] + 0.35 && !guest;
  return true;
}


/** When what happens to the scrap at Soft CD, over the 0..1 of that part of the way. */
export const TEAR = { come: 0.16, lift: 0.27, tight: 0.38, rip: [0.45, 0.565, 0.635, 0.69, 0.735], long: [0.075, 0.045, 0.036, 0.03, 0.026], drop: 0.775 };
export const turnedAt = (p: number) => smooth(TEAR.drop - 0.03, TEAR.drop + 0.09, p);

/**
 * The last doubt comes back, lands on the early picture, and is torn up by nobody anyone can see. x, y
 * and high are where that picture hangs on the screen.
 */
export function playScrap(stage: Stage, p: number, clock: number, aspect: number, spot: { x: number; y: number; high: number }) {
  const { lens, shreds, shared } = stage;
  const VIEW = 10;
  lens.aspect = aspect;
  lens.position.set(0, 0, VIEW / 2 / HALF);
  lens.updateProjectionMatrix();
  shared.uCried.value = 1.33;
  shared.uDim.value = 1;
  shared.uBurn.value = 0;
  const wide = VIEW * aspect;
  // As a note on the picture, and then held up in front of the visitor, above the words of the lesson.
  const note = { x: (spot.x * wide) / 2 + spot.high * 0.9, y: (spot.y * VIEW) / 2 + spot.high * 0.4, size: (spot.high * VIEW * 0.5) / 4.9 };
  const held = { x: PHONE ? 0 : -wide * 0.03, y: PHONE ? 1.4 : 0.95, size: Math.min((wide * 0.88) / 8.4, 1.18) };
  const come = CALM ? 1 : smooth(0, TEAR.come, p);
  const up = CALM ? 0 : smooth(TEAR.lift, TEAR.tight, p);
  const pull = CALM ? 0 : smooth(TEAR.tight - 0.03, TEAR.tight + 0.03, p) * (1 - smooth(TEAR.rip[0] ?? 0.45, (TEAR.rip[0] ?? 0.45) + 0.05, p));
  const size = note.size + (held.size - note.size) * up + (1 - come) * 0.3;
  const x = note.x + (held.x - note.x) * up - (1 - come) * wide * 0.75 + Math.sin(come * 7) * (1 - come) * 1.6;
  const y = note.y + (held.y - note.y) * up + (1 - come) * 5 + Math.sin(come * 9) * (1 - come) * 0.9;
  const tremble = pull * 0.012;
  e.set(
    (1 - come) * Math.sin(come * 12) * 1.1,
    (1 - come) * Math.cos(come * 10) * 1.2,
    -0.13 * (1 - up) + (1 - come) * Math.sin(come * 8) * 0.8 + Math.sin(clock * 41) * tremble,
  );
  const whole = new Quaternion().setFromEuler(e);
  const arrived = smooth(0, 0.03, p);
  shreds.forEach(({ bit, mesh, skin }, i) => {
    const torn = [0, 0, 0, 0, 0];
    // Where the piece has been carried by all the rips so far: a turn, and then a shift.
    let [turn, ox, oy] = [0, 0, 0];
    for (let k = 0; k < RIPS && !CALM; k++) {
      const [begin, long] = [TEAR.rip[k] ?? 1, TEAR.long[k] ?? 0.03];
      const run = share(begin, begin + long, p) ** 1.25;
      torn[k] = run;
      if (run <= 0) continue;
      const [a, b] = [bit.middles[k] ?? [0, 0], bit.middles[k + 1] ?? [0, 0]];
      const rip = bit.rips[k] ?? [0, 0, 1, 0];
      const side = bit.sides[k] ?? 1;
      // Pulled apart, and then laid on top of each other for the next time.
      const next = (TEAR.rip[k + 1] ?? TEAR.drop) - 0.004;
      const gap = share(begin + long * 0.75, begin + long * 1.25, p) * (0.95 - k * 0.13);
      const pile = k < RIPS - 1 ? smooth(begin + long * 1.3, next, p) : 0;
      const open = gap * (1 - pile);
      const [bx, by] = [(b[0] ?? 0) - 4.2, 2.45 - (b[1] ?? 0)];
      const [mx, my] = [bx * Math.cos(turn) - by * Math.sin(turn) + ox, bx * Math.sin(turn) + by * Math.cos(turn) + oy];
      const lean = side * -0.09 * open + (luck((bit.seeds[k] ?? 0) * 1.7 + side) - 0.5) * 0.24 * pile;
      const [dx, dy] = [ox - mx, oy - my];
      ox = dx * Math.cos(lean) - dy * Math.sin(lean) + mx + rip[2] * side * open + ((a[0] ?? 0) - (b[0] ?? 0)) * pile;
      oy = dx * Math.sin(lean) + dy * Math.cos(lean) + my - rip[3] * side * open - ((a[1] ?? 0) - (b[1] ?? 0)) * pile;
      turn += lean;
    }
    // Let go of, every piece falls in its own way.
    const wait = TEAR.drop + 0.045 * luck(i * 4.1);
    const t = CALM ? 0 : share(wait, wait + 0.2, p);
    const own = bit.middles[RIPS] ?? [0, 0];
    // Where its own middle is now; it turns round that while it falls.
    v.from.set((own[0] ?? 0) - 4.2, 2.45 - (own[1] ?? 0), 0);
    const [hx, hy] = [v.from.x * Math.cos(turn) - v.from.y * Math.sin(turn) + ox, v.from.x * Math.sin(turn) + v.from.y * Math.cos(turn) + oy];
    q.setFromEuler(
      e.set(
        t * (1.2 + 3.4 * luck(i * 2.2)) * (luck(i) > 0.5 ? 1 : -1),
        t * (0.9 + 3 * luck(i * 3.3)) * (luck(i * 5) > 0.5 ? 1 : -1),
        turn + t * (luck(i * 6) - 0.5) * 5,
      ),
    );
    v.to.copy(v.from).negate().applyQuaternion(q);
    v.to.x += hx;
    v.to.y += hy;
    v.to.multiplyScalar(size).applyQuaternion(whole);
    const sway = Math.sin(t * (5 + 4 * luck(i * 8)) + i) * 1.1 * t;
    mesh.position.set(
      x + v.to.x + (luck(i * 9.1) - 0.5) * wide * 0.62 * t + sway,
      y + v.to.y + 0.9 * Math.sin(Math.min(1, t * 2.4) * Math.PI) * luck(i * 3.9) - 7.6 * t * t - 0.6 * t,
      v.to.z + t * (luck(i * 7.3) - 0.35) * 5,
    );
    mesh.quaternion.copy(whole).multiply(q);
    mesh.scale.setScalar(size);
    mesh.visible = t < 1 && arrived > 0;
    set(skin, {
      uTorn: torn,
      uPull: pull,
      uRip: 60,
      uBend: 0.55 + 0.6 * (1 - come) + 0.8 * t,
      // They are gone before they reach the words of the lesson.
      uFade: CALM
        ? smooth(0, 0.1, p) * (1 - smooth(TEAR.drop - 0.06, TEAR.drop + 0.06, p))
        : arrived * (1 - smooth(0.72, 1, t)) * (t > 0 ? smooth(PHONE ? -2.5 : -3.2, PHONE ? -1.4 : -1.9, mesh.position.y) : 1),
    });
  });
}
