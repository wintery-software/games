// The look's settings that can be changed as the game runs: the lights, the shadows, the rail's relief, the balls' gloss
// and the camera's side of the picture (see stage.ts and post.ts). Each has its value here, the one the
// game is played with; on the dev server a panel (see DevPanel.tsx) changes them live, and keeps what
// was changed in this browser until it is put back. Only the engine's settings: nothing here paints
// light on (see CLAUDE.md).

import { FILM } from './film'

export type Knob = { label: string; group: string; value: number; min: number; max: number; step: number }

export const KNOBS = {
  kelvin: { group: '灯光', label: '灯光色温 (K)', value: 4500, min: 2500, max: 7500, step: 50 },
  canopy: { group: '灯光', label: '灯箱 · 亮度', value: 1.7, min: 0, max: 5, step: 0.05 },
  lamp: { group: '灯光', label: '聚光灯 · 亮度', value: 0.8, min: 0, max: 3, step: 0.05 },
  bounce: { group: '灯光', label: '环境光 · 亮度', value: 0.5, min: 0, max: 2, step: 0.05 },
  along: { group: '灯光', label: '聚光灯 · 沿长边偏移 (÷ 灯高)', value: 0.08, min: -0.3, max: 0.3, step: 0.01 },
  across: { group: '灯光', label: '聚光灯 · 沿短边偏移 (÷ 灯高)', value: 0.05, min: -0.3, max: 0.3, step: 0.01 },
  fade: { group: '灯光', label: '聚光灯 · 桌外渐暗范围', value: 0.4, min: 0.05, max: 1.5, step: 0.05 },

  shadowSoft: { group: '阴影', label: '边缘柔化 (mm)', value: 8, min: 0, max: 40, step: 1 },
  shadowDark: { group: '阴影', label: '浓度', value: 1, min: 0, max: 1, step: 0.01 },
  shadowBias: { group: '阴影', label: '深度偏移', value: -0.0004, min: -0.003, max: 0.001, step: 0.0001 },
  shadowNormalBias: { group: '阴影', label: '法线偏移', value: 0.6, min: 0, max: 3, step: 0.05 },

  woodBump: { group: '材质', label: '木纹 · 深度 (mm)', value: 0.15, min: 0, max: 1, step: 0.01 },
  leatherBump: { group: '材质', label: '皮革颗粒 · 高度 (mm)', value: 1, min: 0, max: 2, step: 0.05 },

  ballRough: { group: '球', label: '球面 · 粗糙度', value: 0.07, min: 0, max: 1, step: 0.01 },
  ballCoatRough: { group: '球', label: '清漆 · 粗糙度', value: 0.03, min: 0, max: 1, step: 0.01 },
  ballCoat: { group: '球', label: '清漆 · 强度', value: 1, min: 0, max: 1, step: 0.01 },

  exposure: { group: '后期', label: '曝光', value: 0.8, min: 0.2, max: 2, step: 0.01 },
  ao: { group: '后期', label: '环境光遮蔽 · 开关', value: 1, min: 0, max: 1, step: 1 },
  aoRadius: { group: '后期', label: '环境光遮蔽 · 半径 (mm)', value: 40, min: 5, max: 150, step: 1 },
  aoThickness: { group: '后期', label: '环境光遮蔽 · 厚度 (mm)', value: 20, min: 1, max: 100, step: 1 },
  bloom: { group: '后期', label: '泛光 · 强度', value: 0.28, min: 0, max: 2, step: 0.01 },
  bloomRadius: { group: '后期', label: '泛光 · 半径', value: 0.45, min: 0, max: 1, step: 0.01 },
  bloomFrom: { group: '后期', label: '泛光 · 阈值', value: 1.1, min: 0, max: 5, step: 0.05 },
  bloomKnee: { group: '后期', label: '泛光 · 渐入宽度', value: 1, min: 0, max: 3, step: 0.05 },
  curve: { group: '后期', label: 'S 曲线对比度', value: FILM.curve, min: 0, max: 1, step: 0.01 },
  split: { group: '后期', label: '冷暖色调分离', value: FILM.split, min: 0, max: 3, step: 0.05 },
  saturation: { group: '后期', label: '饱和度', value: FILM.saturation, min: 0, max: 2, step: 0.01 },
  fringe: { group: '后期', label: '色散', value: 0.001, min: 0, max: 0.01, step: 0.0001 },
  tint: { group: '后期', label: '偏绿', value: 0, min: 0, max: 2, step: 0.05 },
  sharpen: { group: '后期', label: '锐化', value: 0, min: 0, max: 1.5, step: 0.05 },
  lift: { group: '后期', label: '黑位抬升', value: FILM.lift, min: 0, max: 0.15, step: 0.005 },
  noise: { group: '后期', label: '胶片颗粒', value: FILM.grain, min: 0, max: 0.2, step: 0.005 },
} satisfies Record<string, Knob>

export type Key = keyof typeof KNOBS
export type Tuning = Record<Key, number>

const STORE = 'billiards:tuning'
const KEYS = Object.keys(KNOBS) as Key[]

/** The values as the game is played with them. */
export const DEFAULTS = Object.fromEntries(KEYS.map((k) => [k, KNOBS[k].value])) as Tuning

/** The values now: the defaults, or on the dev server what was last set in this browser. */
export const tuning: Tuning = { ...DEFAULTS }
if (import.meta.env.DEV && typeof localStorage !== 'undefined') {
  try {
    const kept = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<Tuning>
    for (const k of KEYS) if (typeof kept[k] === 'number') tuning[k] = kept[k]
  } catch {
    // Nothing kept, or not readable: the defaults.
  }
}

const listeners = new Set<(k: Key) => void>()

/** Calls `fn` with each setting that changes, until the returned function is called. */
export function onTuning(fn: (k: Key) => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function setTuning(k: Key, v: number) {
  tuning[k] = v
  if (import.meta.env.DEV) {
    // Only what differs from the defaults is kept.
    const changed = Object.fromEntries(KEYS.filter((key) => tuning[key] !== DEFAULTS[key]).map((key) => [key, tuning[key]]))
    localStorage.setItem(STORE, JSON.stringify(changed))
  }
  for (const fn of listeners) fn(k)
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
