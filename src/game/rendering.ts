// The rendering settings every game's scene shares (see post.ts for the camera's side of the picture), in two sets:
//
// - RENDERING: one set of values for every game (src/settings/rendering.json), so that they are all shot
//   alike: the exposure and the shutter, the colour, the lamps' colour, the shadows' softness, the
//   occlusion and the bloom;
// - RIG: what each scene's own lights and camera are (each game's file: a pool hall's canopy over the
//   table, a casino's light box), their knobs the same for every game, their values each game's own.
//
// Both put into the picture the same way (applyRendering). A game adds its own knobs after them (see
// tunable.ts). Only the engine's settings: nothing here paints light on (see CLAUDE.md).

import * as THREE from 'three'

import { FILM } from './film'
import type { Post } from './post'
import { type Knob, tunable } from './tunable'
import file from '@/settings/rendering.json'

const RENDERING_KNOBS = {
  exposure: { group: '镜头', label: '曝光', value: 0.8, min: 0.2, max: 2, step: 0.01 },
  shutter: { group: '镜头', label: '快门速度 (1/x 秒，运动模糊)', value: 60, min: 15, max: 1000, step: 1 },

  curve: { group: '色彩', label: 'S 曲线对比度', value: FILM.curve, min: 0, max: 1, step: 0.01 },
  split: { group: '色彩', label: '冷暖色调分离', value: FILM.split, min: 0, max: 3, step: 0.05 },
  saturation: { group: '色彩', label: '饱和度', value: FILM.saturation, min: 0, max: 2, step: 0.01 },
  tint: { group: '色彩', label: '偏绿', value: 0, min: 0, max: 2, step: 0.05 },
  lift: { group: '色彩', label: '黑位抬升', value: FILM.lift, min: 0, max: 0.15, step: 0.005 },
  noise: { group: '色彩', label: '胶片颗粒', value: FILM.grain, min: 0, max: 0.2, step: 0.001 },
  fringe: { group: '色彩', label: '色散', value: 0.001, min: 0, max: 0.01, step: 0.0001 },
  sharpen: { group: '色彩', label: '锐化', value: 0, min: 0, max: 1.5, step: 0.05 },

  kelvin: { group: '灯光', label: '灯光色温 (K)', value: 4500, min: 2500, max: 7500, step: 50 },

  shadowSoft: { group: '阴影', label: '边缘柔化 (mm)', value: 8, min: 0, max: 40, step: 0.5 },
  shadowDark: { group: '阴影', label: '浓度', value: 1, min: 0, max: 1, step: 0.01 },

  ao: { group: '环境光遮蔽与泛光', label: '环境光遮蔽 · 开关', value: 1, min: 0, max: 1, step: 1, switch: true },
  aoRadius: { group: '环境光遮蔽与泛光', label: '环境光遮蔽 · 半径 (mm)', value: 40, min: 5, max: 150, step: 1 },
  aoThickness: { group: '环境光遮蔽与泛光', label: '环境光遮蔽 · 厚度 (mm)', value: 20, min: 1, max: 100, step: 1 },
  bloom: { group: '环境光遮蔽与泛光', label: '泛光 · 强度', value: 0.28, min: 0, max: 2, step: 0.01 },
  bloomRadius: { group: '环境光遮蔽与泛光', label: '泛光 · 半径', value: 0.45, min: 0, max: 1, step: 0.01 },
  bloomFrom: { group: '环境光遮蔽与泛光', label: '泛光 · 阈值', value: 1.1, min: 0, max: 5, step: 0.05 },
  bloomKnee: { group: '环境光遮蔽与泛光', label: '泛光 · 渐入宽度', value: 1, min: 0, max: 3, step: 0.05 },
} satisfies Record<string, Knob>

/** The rendering settings every game shares, one set of values (src/settings/rendering.json). */
export const renderingTuning = tunable('rendering', '所有游戏', RENDERING_KNOBS, file)
export type RenderingKey = keyof typeof RENDERING_KNOBS
export type RenderingValues = Record<RenderingKey, number>
export const RENDERING_KEYS = Object.keys(RENDERING_KNOBS) as RenderingKey[]
export const isRenderingKey = (k: string): k is RenderingKey => k in RENDERING_KNOBS

const RIG_KNOBS = {
  fill: { group: '灯光', label: '灯箱 · 亮度', value: 1, min: 0, max: 5, step: 0.01 },
  key: { group: '灯光', label: '聚光灯 · 亮度', value: 1, min: 0, max: 4, step: 0.01 },
  bounce: { group: '灯光', label: '环境光 · 亮度', value: 0.5, min: 0, max: 2, step: 0.01 },
  env: { group: '灯光', label: '环境反射 · 强度', value: 1, min: 0, max: 2, step: 0.01 },
  shadowBias: { group: '阴影', label: '深度偏移', value: -0.0004, min: -0.003, max: 0.001, step: 0.00001 },
  shadowNormalBias: { group: '阴影', label: '法线偏移', value: 0.6, min: 0, max: 3, step: 0.05 },
  lean: { group: '镜头', label: '手机倾斜时镜头平移 (mm)', value: 100, min: 0, max: 1000, step: 5 },
} satisfies Record<string, Knob>

export type RigKey = keyof typeof RIG_KNOBS
export type RigValues = Record<RigKey, number>
export const RIG_KEYS = Object.keys(RIG_KNOBS) as RigKey[]
export const isRigKey = (k: string): k is RigKey => k in RIG_KNOBS

/** A scene's own lights and camera: the knobs every game has, at this game's values. */
export function rigKnobs(values: RigValues): Record<RigKey, Knob> {
  return Object.fromEntries(RIG_KEYS.map((k) => [k, { ...RIG_KNOBS[k], value: values[k] }])) as Record<RigKey, Knob>
}

/** A light's colour at a colour temperature (K), as sRGB 0–1 (Tanner Helland's fit to the black body). */
export function kelvinColor(k: number): [number, number, number] {
  const t = k / 100
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592)
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492)
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307
  const c = (v: number) => Math.max(0, Math.min(255, v)) / 255
  return [c(r), c(g), c(b)]
}

/**
 * A scene's parts the settings go into: the renderer (its exposure), the scene (its reflections), the
 * camera's passes, the panel of light over the table (fill), the light that casts the shadows (key), the
 * light thrown back from round about (bounce), and how wide the key's shadow map is on the table (mm, for
 * its softness in mm). (The shutter and the lean are the game's to use, as it moves its things and its camera.)
 */
export type SceneParts = {
  gl: THREE.WebGLRenderer
  scene: THREE.Scene
  post: Post
  fill: THREE.RectAreaLight
  key: THREE.SpotLight
  bounce: THREE.HemisphereLight
  shadowSpan: () => number
}

/** Puts the setting `k` into a scene's parts, as the shared rendering settings and the scene's rig have it. */
export function applyRendering(k: RenderingKey | RigKey, shared: RenderingValues, rig: RigValues, p: SceneParts) {
  const v: RenderingValues & RigValues = { ...shared, ...rig }
  switch (k) {
    case 'exposure':
      p.gl.toneMappingExposure = v.exposure
      break
    case 'kelvin': {
      const [r, g, b] = kelvinColor(v.kelvin)
      p.fill.color.setRGB(r, g, b, THREE.SRGBColorSpace)
      p.key.color.setRGB(r, g, b, THREE.SRGBColorSpace)
      break
    }
    case 'fill':
      p.fill.intensity = v.fill
      break
    case 'key':
      p.key.intensity = v.key
      break
    case 'bounce':
      p.bounce.intensity = v.bounce
      break
    case 'env':
      p.scene.environmentIntensity = v.env
      break
    case 'shadowSoft':
      p.key.shadow.radius = (v.shadowSoft * p.key.shadow.mapSize.x) / p.shadowSpan()
      break
    case 'shutter':
    case 'lean':
      break
    case 'shadowDark':
      p.key.shadow.intensity = v.shadowDark
      break
    case 'shadowBias':
      p.key.shadow.bias = v.shadowBias
      break
    case 'shadowNormalBias':
      p.key.shadow.normalBias = v.shadowNormalBias
      break
    default:
      p.post.tune(k)
  }
}
