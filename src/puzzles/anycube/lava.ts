// The lava sea's surface: a lava lake's crust, its plates drifting apart, the melt showing in the rifts between them
// and freezing over, worked out by a simulation on the GPU and baked into pictures (public/textures/anycube). They
// hold the rock itself: its relief, how hot it is, how much of the melt's light reaches it. How it glows is worked
// out from its heat (Planck's law): yellow where it has just opened, then orange, red, and black once cold.

import * as THREE from 'three'

import { bytes } from '@/layouts/files'

/** How much of the sea the pictures cover before they repeat (mm). */
const TILE = 2400

/**
 * The sea's pictures. Crust: its relief (a normal's x and z) and its grain. Heat: how hot it is (500–1400 K), how
 * much of the melt's light reaches it (a root of it), how much of the sky it sees. Melt: how hot the melt is from
 * place to place, and which way it turns over there.
 */
const MAPS = ['crust', 'heat', 'melt'] as const
type Maps = Record<(typeof MAPS)[number], THREE.Texture>

let loading: Promise<Maps> | null = null

/** The sea's pictures, fetched once, and read aside (off the page's thread). */
export function lavaMaps(): Promise<Maps> {
  if (loading) return loading
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  const load = async (name: string) => {
    const file = new Blob([await bytes(`${base}/textures/anycube/${name}.webp`)], { type: 'image/webp' })
    const t = new THREE.Texture(await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    t.flipY = false
    t.needsUpdate = true
    return t
  }
  loading = Promise.all(MAPS.map(load)).then(([crust, heat, melt]) => ({ crust, heat, melt }))
  // (Not got: asked for again the next time it is wanted.)
  loading.catch(() => (loading = null))
  return loading
}

/** The footings' picture: its side in pixels, how much of the sea it covers (mm), and how far from a column it tells (mm). */
const FEET_PX = 256
const FEET_SPAN = 2400
const FEET_REACH = 64

/** How far each place of the sea is from the nearest of the columns (their middles, `half` mm to each side), as a picture. */
function feetMap(columns: { x: number; z: number }[], half: number) {
  const n = FEET_PX
  const mm = FEET_SPAN / n
  const data = new Uint8Array(n * n).fill(255)
  for (const c of columns) {
    const from = (v: number) => Math.max(0, Math.floor((v - half - FEET_REACH + FEET_SPAN / 2) / mm))
    const to = (v: number) => Math.min(n - 1, Math.ceil((v + half + FEET_REACH + FEET_SPAN / 2) / mm))
    for (let j = from(c.z); j <= to(c.z); j++)
      for (let i = from(c.x); i <= to(c.x); i++) {
        const dx = Math.max(0, Math.abs((i + 0.5) * mm - FEET_SPAN / 2 - c.x) - half)
        const dz = Math.max(0, Math.abs((j + 0.5) * mm - FEET_SPAN / 2 - c.z) - half)
        data[j * n + i] = Math.min(data[j * n + i], (Math.hypot(dx, dz) / FEET_REACH) * 255)
      }
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

/** The light of rock at T kelvin (Planck's law at 610, 549 and 465 nm, as linear sRGB; 1: red at 1400 K). */
export const GLOW = /* glsl */ `
        vec3 glowAt(float T) {
          vec3 e = exp(vec3(-23586.5, -26206.3, -30941.4) / T + vec3(16.8475, 17.3743, 18.2048));
          return max(mat3(1.35, -0.06, 0.0, -0.30, 1.12, -0.08, 0.0, -0.06, 1.1) * e, 0.0);
        }`

/** The lava sea's material: matte black rock under the world's own lights, glowing where it is hot. */
export class LavaMaterial extends THREE.MeshLambertMaterial {
  private maps: Maps | null = null
  private u = {
    uCrust: { value: null as THREE.Texture | null },
    uHeat: { value: null as THREE.Texture | null },
    uMelt: { value: null as THREE.Texture | null },
    uFeet: { value: null as THREE.Texture | null },
    uFlow: { value: 0 },
    uHotter: { value: 0 },
    uShown: { value: 0 },
  }

  /** `gl`: what it is drawn with (its pictures sent to the GPU as they come, not at its first frame). */
  constructor(gl: THREE.WebGLRenderer) {
    super({ color: '#6b6967' })
    void lavaMaps()
      .then((maps) => {
        for (const t of Object.values(maps)) gl.initTexture(t)
        this.maps = maps
        this.u.uCrust.value = maps.crust
        this.u.uHeat.value = maps.heat
        this.u.uMelt.value = maps.melt
      })
      .catch(() => {})
  }

  /** The columns standing in it: the crust is kept broken round their feet. */
  setColumns(columns: { x: number; z: number }[], half: number) {
    this.u.uFeet.value?.dispose()
    this.u.uFeet.value = feetMap(columns, half)
  }

  /** On by `dt` s; `urgency` (0–1): how near a timed level's time is to running out, the sea hotter by it. */
  step(dt: number, urgency: number) {
    this.u.uFlow.value += dt
    this.u.uHotter.value = 130 * Math.pow(urgency, 1.5)
    // (Its pictures just come: its heat up from none, not there all at once.)
    if (this.maps) this.u.uShown.value = Math.min(1, this.u.uShown.value + dt / 0.6)
  }

  override dispose() {
    this.u.uFeet.value?.dispose()
    super.dispose()
  }

  override onBeforeCompile = (sh: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(sh.uniforms, this.u)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSea;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = vec2(position.x, -position.y);')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vSea;
        uniform sampler2D uCrust;
        uniform sampler2D uHeat;
        uniform sampler2D uMelt;
        uniform sampler2D uFeet;
        uniform float uFlow;
        uniform float uHotter;
        uniform float uShown;
        ${GLOW}`,
      )
      .replace(
        '#include <map_fragment>',
        `// The whole sea drifting, its skin giving a little.
        vec2 sea = vSea / ${TILE.toFixed(1)} + uFlow * vec2(0.0052, 0.0031);
        sea += 0.0035 * vec2(sin(vSea.y * 0.0041 + uFlow * 0.31), sin(vSea.x * 0.0047 - uFlow * 0.27));
        vec3 crust = texture2D(uCrust, sea).rgb;
        vec3 heat = texture2D(uHeat, sea).rgb;
        float T = 500.0 + 900.0 * heat.r;
        // Round a column's foot the crust is kept broken, the melt showing.
        float foot = texture2D(uFeet, vSea / ${FEET_SPAN.toFixed(1)} + 0.5).r * ${FEET_REACH.toFixed(1)};
        foot = foot * (0.55 + 0.9 * crust.b) - 26.0 * (heat.r - 0.3);
        T = max(T, 640.0 + 600.0 * exp(-max(foot, 0.0) / 22.0));
        // Heat going about under the skin: the rifts brighter and darker, slowly, in places.
        float pulse = sin(vSea.x * 0.0061 + uFlow * 0.43) * sin(vSea.y * 0.0053 - uFlow * 0.37 + 1.7 * sin(vSea.x * 0.0023 + uFlow * 0.11));
        T += uHotter + 70.0 * pulse * smoothstep(700.0, 1000.0, T);
        // The melt in an open rift turning over: its pattern carried along its way, two goes of it by turns.
        float melt = smoothstep(930.0, 1130.0, T);
        vec2 way = (texture2D(uMelt, sea * 5.0).gb - 0.5) * 0.42;
        float t = fract(uFlow * 0.09);
        float one = texture2D(uMelt, sea * 5.0 - way * t).r;
        float two = texture2D(uMelt, sea * 5.0 + 0.37 - way * fract(t + 0.5)).r;
        T = min(T + melt * 620.0 * (mix(one, two, abs(t * 2.0 - 1.0)) - 0.66), 1370.0);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 slope = vec3(crust.r * 2.0 - 1.0, 0.0, crust.g * 2.0 - 1.0) * 1.6;
        slope.y = sqrt(max(0.1, 1.0 - dot(slope, slope)));
        normal = normalize((viewMatrix * vec4(slope, 0.0)).xyz);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `// Its own light (as an eye takes it in: the brightest even, not ever brighter), and the melt's on the crust by it.
        totalEmissiveRadiance = uShown * (1.8 * (1.0 - exp(-4.0 * glowAt(T))) + heat.g * heat.g * vec3(15.0, 2.9, 0.1));`,
      )
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= heat.b;')
  }
}
