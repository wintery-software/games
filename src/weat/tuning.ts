// Weat's settings (see src/shared/tunable.ts), for its stage: its own light and camera, not the rig the table games
// share (its picture is drawn small, and goes through no `Post`). Defaults here; src/settings/weat.json over them.

import { tunable, type Knob } from '@/shared/tunable'
import file from '@/settings/weat.json'

const KNOBS = {
  sunDay: { group: '灯光', label: '太阳 · 亮度', value: 3.4, min: 0, max: 8, step: 0.05 },
  sunNight: { group: '灯光', label: '月亮 · 亮度', value: 1.05, min: 0, max: 4, step: 0.05 },
  airDay: { group: '灯光', label: '天空 · 白天亮度', value: 1.85, min: 0, max: 4, step: 0.05 },
  airNight: { group: '灯光', label: '天空 · 夜间亮度', value: 1, min: 0, max: 4, step: 0.05 },
  lamp: { group: '灯光', label: '灯 · 亮度', value: 26, min: 0, max: 80, step: 1 },
  lampReach: { group: '灯光', label: '灯 · 照射距离 (m)', value: 14, min: 2, max: 40, step: 1 },
  windows: { group: '灯光', label: '窗内灯光 · 亮度', value: 3.4, min: 0, max: 8, step: 0.1 },

  shadowBias: { group: '阴影', label: '深度偏移', value: -0.0003, min: -0.003, max: 0.001, step: 0.00001 },
  shadowNormalBias: { group: '阴影', label: '法线偏移', value: 0.05, min: 0, max: 0.5, step: 0.01 },

  unitPx: { group: '镜头', label: '电脑 · 每米 (CSS px)', value: 34, min: 12, max: 80, step: 1 },
  phoneUnitPx: { group: '镜头', label: '手机 · 每米 (CSS px)', value: 26, min: 12, max: 80, step: 1 },
  follow: { group: '镜头', label: '跟随速度 (1/s)', value: 9, min: 1, max: 30, step: 0.5 },

  cutR: { group: '遮挡剖开', label: '室外 · 半径 (m)', value: 4.6, min: 0, max: 16, step: 0.1 },
  cutIndoorsR: { group: '遮挡剖开', label: '室内 · 半径 (m)', value: 8, min: 0, max: 24, step: 0.1 },
  cutSpeed: { group: '遮挡剖开', label: '开合速度 (1/s)', value: 9, min: 1, max: 30, step: 0.5 },
} satisfies Record<string, Knob>

/** Weat's settings, for its stage and the dev panel. */
export const weatTuning = tunable('weat', 'Weat', KNOBS, file)
