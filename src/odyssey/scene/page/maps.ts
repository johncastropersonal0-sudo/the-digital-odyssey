import {
  HalfFloatType,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { COLOUR, GRAIN, RELIEF, WET } from "./surface";

/** A tear: x, y and radius in lines of the page, and when it falls (0..1 of the time there is). */
export type Tear = [number, number, number, number];
export type Maps = {
  colour: WebGLRenderTarget;
  wet: WebGLRenderTarget;
  relief: WebGLRenderTarget;
  grain: WebGLRenderTarget;
  width: number;
  height: number;
  sharp: number;
  /** Paints the next piece of the maps. True once they are finished. */
  step: () => boolean;
  dispose: () => void;
};

/**
 * Works the sheet of paper out once and keeps it as pictures, so showing it costs next to nothing.
 * It is painted in small squares, a few in every frame, long before anybody sees it.
 */
export function paperMaps(gl: WebGLRenderer, width: number, height: number, sharp: number, tears: Tear[], margin: number): Maps {
  const [w, h] = [Math.round(width * sharp), Math.round(height * sharp)];
  const make = (type: typeof HalfFloatType | typeof UnsignedByteType, a = w, b = h) =>
    new WebGLRenderTarget(a, b, { type, depthBuffer: false, generateMipmaps: false, minFilter: LinearMipmapLinearFilter });
  const maps = {
    colour: make(UnsignedByteType),
    wet: make(UnsignedByteType),
    relief: make(HalfFloatType),
    grain: make(UnsignedByteType, 512, 512),
  };
  maps.grain.texture.wrapS = maps.grain.texture.wrapT = RepeatWrapping;
  const [scene, lens, sheet] = [new Scene(), new OrthographicCamera(-1, 1, 1, -1, 0, 1), new PlaneGeometry(2, 2)];
  const paint = (code: string, area: [number, number, number, number]) =>
    new ShaderMaterial({
      defines: { TEARS: tears.length },
      uniforms: {
        uArea: { value: new Vector4(...area) },
        uMargin: { value: margin },
        uStep: { value: 1 / sharp },
        uTears: { value: tears.map((one) => new Vector4(...one)) },
      },
      vertexShader: /* glsl */ `
        uniform vec4 uArea;
        varying vec2 vAt;
        void main() {
          vAt = vec2(mix(uArea.x, uArea.z, uv.x), mix(uArea.w, uArea.y, uv.y));
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: code,
      depthTest: false,
      depthWrite: false,
    });
  const page: [number, number, number, number] = [0, 0, width, height];
  const paints = {
    colour: paint(COLOUR, page),
    wet: paint(WET, page),
    relief: paint(RELIEF, page),
    grain: paint(GRAIN, [0, 0, 1, 1]),
  };
  const mesh = new Mesh(sheet, paints.grain);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const SQUARE = 360;
  const jobs: { map: keyof typeof maps; x: number; y: number }[] = [{ map: "grain", x: 0, y: 0 }];
  for (const map of ["colour", "wet", "relief"] as const) {
    for (let y = 0; y < h; y += SQUARE) for (let x = 0; x < w; x += SQUARE) jobs.push({ map, x, y });
  }
  const step = () => {
    const job = jobs.shift();
    if (!job) return true;
    const target = maps[job.map];
    const last = gl.getRenderTarget();
    const clear = gl.autoClear;
    gl.autoClear = false;
    target.scissorTest = job.map !== "grain";
    target.scissor.set(job.x, job.y, SQUARE, SQUARE);
    // Smaller copies for when it is seen from far away, made once each picture is complete.
    target.texture.generateMipmaps = jobs[0]?.map !== job.map;
    mesh.material = paints[job.map];
    gl.setRenderTarget(target);
    gl.render(scene, lens);
    gl.setRenderTarget(last);
    gl.autoClear = clear;
    return jobs.length === 0;
  };
  return {
    ...maps,
    width,
    height,
    sharp,
    step,
    dispose: () => {
      sheet.dispose();
      Object.values(maps).forEach((one) => one.dispose());
      Object.values(paints).forEach((one) => one.dispose());
    },
  };
}
