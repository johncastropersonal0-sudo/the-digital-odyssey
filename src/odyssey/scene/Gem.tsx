import { useCallback, useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import {
  HalfFloatType,
  OctahedronGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Mesh,
} from "three";
import { journey, signalAt } from "../progress";
import { filling, GEM } from "./diamond";
import { set } from "./Eruption";
import { beat } from "./quality";
import { INSIDE, signal } from "./signalStage";
import { useTick } from "./stone";
import { smooth } from "./track";

/** From here to the end of the inside, the diamond keeps an up to date picture of the view. */
const WATCH = 0.965;

function gemMaterial(picture: WebGLRenderTarget) {
  return new ShaderMaterial({
    uniforms: {
      uPicture: { value: picture.texture },
      uScreen: { value: new Vector2(1, 1) },
      uMiddle: { value: new Vector2(0.5, 0.5) },
      uGrown: { value: 1 },
      uShow: { value: 0 },
      uTime: { value: 0 },
      uGlow: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vSpot;
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.0);
        vWorld = at.xyz;
        vSpot = position;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPicture;
      uniform vec2 uScreen, uMiddle;
      uniform float uGrown, uShow, uTime, uGlow;
      varying vec3 vWorld;
      varying vec3 vSpot;
      void main() {
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        float cut = 1.0 - uGrown;
        // The picture shrinks together with the stone; its facets bend it more the smaller it is.
        vec2 at = 0.5 + (gl_FragCoord.xy / uScreen - uMiddle) / max(uGrown, 0.0001);
        at += n.xy * 0.24 * smoothstep(0.0, 0.7, cut);
        // Past its edge the picture carries on mirrored, so the stone is always full.
        at = 1.0 - abs(1.0 - mod(at, 2.0));
        vec3 inside = texture2D(uPicture, at).rgb;
        vec3 v = normalize(cameraPosition - vWorld);
        float facet = 0.55 + 0.45 * max(0.0, dot(n, normalize(vec3(-0.5, 0.7, 0.6))));
        vec3 amber = vec3(1.0, 0.56, 0.2);
        // Bright lines where the facets meet.
        vec3 a = abs(vSpot);
        float line = (1.0 - smoothstep(0.0, 0.02 + fwidth(a.x) * 1.5, min(a.x, a.y)));
        vec3 stone = amber * (2.2 + 2.6 * facet) * uGlow;
        inside *= mix(1.0, 0.62 + 0.75 * facet, smoothstep(0.02, 0.5, cut));
        vec3 color = inside + amber * line * smoothstep(0.02, 0.3, cut) * 1.3 + amber * pow(1.0 - abs(dot(v, n)), 3.0) * cut;
        gl_FragColor = vec4(mix(stone, color, uShow), 1.0);
      }`,
  });
}

/**
 * The diamond on the temple. At the very end the whole journey turns out to be inside it: the
 * last view is caught as a picture, laid into the stone, and the camera backs away.
 */
export function Gem() {
  const { gl, scene, camera, size } = useThree();
  const parts = useMemo(() => {
    const picture = new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: 2 });
    return { picture, shape: new OctahedronGeometry(1), glass: gemMaterial(picture) };
  }, []);
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  const mesh = useRef<Mesh>(null);
  const fresh = useRef(false);
  const at = useMemo(() => new Vector3(), []);

  useTick(
    useCallback(
      (t: number) => {
        const watching = signal.out <= 0 && signal.s >= WATCH;
        // While the visitor is still on the way, every third picture is enough. The last ones are all caught.
        const enough = fresh.current && signal.s < INSIDE * 0.95 && beat.frame % 3 !== 0;
        if (watching && !enough) {
          const sharp = Math.min(1.25, gl.getPixelRatio());
          const [w, h] = [Math.round(size.width * sharp), Math.round(size.height * sharp)];
          if (parts.picture.width !== w || parts.picture.height !== h) parts.picture.setSize(w, h);
          const last = gl.getRenderTarget();
          gl.setRenderTarget(parts.picture);
          gl.clear();
          gl.render(scene, camera);
          gl.setRenderTarget(last);
          fresh.current = true;
        } else if (signal.s < WATCH) {
          fresh.current = false;
        } else if (!watching && !fresh.current) {
          // Arrived here in one leap: step back for a frame to catch the view first. Far enough that
          // even the long stride of a slow device lands before the diamond closes, not past it.
          journey.current = signalAt(INSIDE * 0.96);
        }
        const g = mesh.current;
        if (!g) return;
        const out = signal.out;
        g.rotation.y = out > 0 ? 0 : Math.sin(t * 0.4) * 0.12;
        const aspect = size.width / size.height;
        at.set(GEM.x, GEM.y, GEM.z).project(camera);
        const away = camera.position.z - GEM.z - GEM.deep;
        const grown = Math.min(1, (filling(aspect) - GEM.deep) / Math.max(0.01, away));
        const u = parts.glass.uniforms;
        const sharp = gl.getPixelRatio();
        (u["uScreen"]?.value as Vector2 | undefined)?.set(size.width * sharp, size.height * sharp);
        (u["uMiddle"]?.value as Vector2 | undefined)?.set(at.x / 2 + 0.5, at.y / 2 + 0.5);
        set(parts.glass, {
          uGrown: grown,
          uShow: out > 0 && fresh.current ? 1 - 0.75 * smooth(0.55, 0.95, out) : 0,
          uTime: t,
          uGlow: 0.9 + 0.1 * Math.sin(t * 1.7),
        });
      },
      [at, camera, gl, parts, scene, size],
    ),
  );
  return (
    <mesh
      ref={mesh}
      geometry={parts.shape}
      material={parts.glass}
      position={[GEM.x, GEM.y, GEM.z]}
      scale={[GEM.wide, GEM.tall, GEM.deep]}
    />
  );
}
