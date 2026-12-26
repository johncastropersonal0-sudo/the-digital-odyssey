import { BufferAttribute, BufferGeometry, DynamicDrawUsage, ShaderMaterial } from "three";
import { LITE } from "./quality";

const GRAINS = LITE ? 9000 : 16000;

/**
 * Loose snow. Every grain is thrown once and then flies by itself: heavy ones fall, fine ones are
 * held up by the air, drift off and fade. When all grains are used, the oldest is taken again.
 */
export function powder() {
  const field = new BufferGeometry();
  const from = new BufferAttribute(new Float32Array(GRAINS * 4).fill(-999), 4).setUsage(DynamicDrawUsage);
  const push = new BufferAttribute(new Float32Array(GRAINS * 4), 4).setUsage(DynamicDrawUsage);
  field.setAttribute("position", new BufferAttribute(new Float32Array(GRAINS * 3), 3));
  field.setAttribute("from", from);
  field.setAttribute("push", push);
  const grains = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uHeight: { value: 900 }, uFloor: { value: -9 } },
    vertexShader: /* glsl */ `
      attribute vec4 from, push;
      uniform float uTime, uHeight, uFloor;
      varying float vLight;
      void main() {
        float age = uTime - from.w;
        float weight = push.w;
        // The air slows fine powder almost at once, and a crumb hardly at all.
        float hold = mix(0.1, 1.15, weight * weight);
        float slowed = hold * (1.0 - exp(-age / hold));
        vec3 at = from.xyz + push.xyz * slowed;
        at.y -= 9.8 * hold * (age - slowed);
        float loose = (1.0 - weight) * age;
        at.x += loose * 0.7 + sin(age * 2.3 + from.x * 9.0) * loose * 0.16;
        at.z += cos(age * 1.9 + from.y * 7.0) * loose * 0.2;
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        float wide = mix(0.2 + loose * 0.24, 0.13, smoothstep(0.0, 0.4, weight));
        gl_PointSize = clamp(uHeight * wide / max(1.0, -view.z) * 1.07, 1.3, uHeight * 0.05);
        vLight = step(0.0, age) * smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(1.1, 2.6 + fract(from.x * 7.3), age));
        vLight *= mix(0.42 / (1.0 + loose * 2.6), 0.95, smoothstep(0.05, 0.45, weight)) * smoothstep(uFloor, uFloor + 0.5, at.y);
        if (vLight < 0.008) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLight;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vec3(0.92, 0.9, 1.0), smoothstep(1.0, 0.1, r) * vLight);
      }`,
  });
  let next = 0;
  let fresh = false;
  return {
    field,
    grains,
    /** One grain: where, how it is thrown, when, and how heavy it is (0 is dust, 1 a crumb). */
    throw(x: number, y: number, z: number, vx: number, vy: number, vz: number, when: number, weight: number) {
      from.setXYZW(next, x, y, z, when);
      push.setXYZW(next, vx, vy, vz, weight);
      next = (next + 1) % GRAINS;
      fresh = true;
    },
    send() {
      if (!fresh) return;
      fresh = false;
      from.needsUpdate = true;
      push.needsUpdate = true;
    },
  };
}
