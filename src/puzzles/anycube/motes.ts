// The bits of light round the black hole: fine motes going round and round it, blown a little about the air, worked out
// in Blender (vfx/anycube/motes.py) and baked: the places each goes through once round, a row of a picture each. The
// graphics card finds each one's place in it by the clock: nothing is worked out or sent anew each frame but that clock.

import * as THREE from 'three'

import { bytes } from '@/layouts/files'

/** What was baked (as motes.py has it): the motes, and the places each goes through once round. */
const MOTES = 1536
const SAMPLES = 32
/** How long it is till all are again where they were, each having gone round a few times (s). */
export const MOTES_LOOP_S = 12
/** The bake's unit (mm). */
const UNIT = 100

let baked: THREE.DataTexture | null = null
let loading: Promise<THREE.DataTexture> | null = null

function load() {
  loading ??= bytes(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/textures/anycube/motes.bin`).then((b) => {
    baked = new THREE.DataTexture(new Uint16Array(b), SAMPLES, MOTES, THREE.RGBAFormat, THREE.HalfFloatType)
    baked.needsUpdate = true
    return baked
  })
  // (Not got: asked for again the next time it is wanted.)
  loading.catch(() => (loading = null))
  return loading
}

/**
 * The motes, round the origin, where the black hole is, a cube `core` mm wide: `uClock` how far on they are, in loops.
 * They go round the cube, never into it; on their way behind it they fade out before its edge, so that nothing is cut
 * off by it.
 */
export function makeMotes(core: number) {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0]), 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  g.instanceCount = MOTES
  const m = new THREE.ShaderMaterial({
    uniforms: { uWays: { value: null as THREE.Texture | null }, uClock: { value: 0 }, uBig: { value: 1 }, uZoom: { value: 1 }, uPixel: { value: 1 } },
    vertexShader: `
      uniform highp sampler2D uWays;
      uniform float uClock;
      uniform float uBig;
      uniform float uZoom;
      // A pixel of the screen, in mm.
      uniform float uPixel;
      varying vec3 vLight;
      const float HALF = ${(core / 2 / UNIT).toFixed(4)};
      vec3 place(int mote, float round) {
        float s = fract(round) * ${SAMPLES.toFixed(1)};
        int i = int(s) % ${SAMPLES};
        return mix(texelFetch(uWays, ivec2(i, mote), 0).xyz, texelFetch(uWays, ivec2((i + 1) % ${SAMPLES}, mote), 0).xyz, fract(s));
      }
      void main() {
        int mote = gl_InstanceID;
        vec4 own = vec4(texelFetch(uWays, ivec2(0, mote), 0).w, texelFetch(uWays, ivec2(1, mote), 0).w, texelFetch(uWays, ivec2(2, mote), 0).w, texelFetch(uWays, ivec2(3, mote), 0).w);
        float round = uClock * own.y + own.x;
        float mm = ${UNIT.toFixed(1)} * uBig;
        vec3 here = place(mote, round);
        // How much of it is seen: all in front of the cube; behind it, less and less towards the cube's outline (how far
        // off that is: by the three ways its edges run across the picture).
        vec3 eye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        float off = -1e3;
        for (int i = 0; i < 3; i++) {
          vec3 n = normalize(cross(eye, vec3(i == 0, i == 1, i == 2)));
          off = max(off, abs(dot(here, n)) - HALF * (abs(n.x) + abs(n.y) + abs(n.z)));
        }
        float seen = mix(smoothstep(0.0, 0.45, off), 1.0, smoothstep(-0.35, 0.1, dot(here, eye)));
        // Where it is, and where it was a moment ago: drawn out along its way, as fast as it goes.
        vec4 at = modelViewMatrix * vec4(here * mm, 1.0);
        vec4 was = modelViewMatrix * vec4(place(mote, round - own.y * ${(0.012 / MOTES_LOOP_S).toFixed(5)}) * mm, 1.0);
        vec2 way = at.xy - was.xy;
        float far = length(way);
        way = far > 1e-3 ? way / far : vec2(1.0, 0.0);
        float size = 0.72 * own.z * min(1.0, uBig) / max(1.0, uZoom);
        // (Never thinner than a pixel: dimmer instead, so that the finest do not flicker.)
        float wide = max(size, uPixel * 1.2);
        vec2 p = position.x * way * (wide + min(far, size * 6.0)) + position.y * vec2(-way.y, way.x) * wide;
        // Glowing embers, amber to near white, no two as bright.
        vec3 tint = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.86, 0.6), own.w);
        vLight = tint * vec3(3.0, 2.4, 1.8) * (0.2 + 1.1 * own.w * own.w) * seen * (size / wide);
        gl_Position = projectionMatrix * vec4(at.xy + p, at.zw);
      }
    `,
    fragmentShader: `
      varying vec3 vLight;
      void main() { gl_FragColor = vec4(vLight, 1.0); }
    `,
    // (Light, added to what is behind: never darker than it.)
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })
  const motes = new THREE.Mesh(g, m)
  motes.frustumCulled = false
  motes.userData.isOutsideShading = true
  motes.visible = false
  void load()
    .then((t) => {
      m.uniforms.uWays.value = t
      motes.visible = true
    })
    .catch(() => {})
  return motes
}
