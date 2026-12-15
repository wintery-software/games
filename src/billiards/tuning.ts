// The pool hall's settings (see tunable.ts): its rig, the lights and the camera every scene has, at the
// hall's values (rendering.ts), then the hall's own: where its lamp hangs, and its things' materials. The
// rendering settings every game shares are rendering.ts's. Defaults here; src/settings/billiards.json over them.

import { rigKnobs } from '../shared/rendering'
import { tunable, type Knob } from '../shared/tunable'
import file from '@/settings/billiards.json'

const KNOBS = {
  ...rigKnobs({ fill: 1.7, key: 0.8, bounce: 0.5, env: 1, shadowBias: -0.0004, shadowNormalBias: 0.6, lean: 500 }),

  along: { group: '灯光位置', label: '聚光灯 · 沿长边偏移 (÷ 灯高)', value: 0.08, min: -0.3, max: 0.3, step: 0.01 },
  across: { group: '灯光位置', label: '聚光灯 · 沿短边偏移 (÷ 灯高)', value: 0.05, min: -0.3, max: 0.3, step: 0.01 },
  fade: { group: '灯光位置', label: '聚光灯 · 桌外渐暗范围', value: 0.4, min: 0.05, max: 1.5, step: 0.05 },

  woodBump: { group: '材质', label: '木纹 · 深度 (mm)', value: 0.15, min: 0, max: 1, step: 0.01 },
  leatherBump: { group: '材质', label: '皮革颗粒 · 高度 (mm)', value: 1, min: 0, max: 2, step: 0.05 },
  ballRough: { group: '材质', label: '球面 · 粗糙度', value: 0.07, min: 0, max: 1, step: 0.01 },
  ballCoatRough: { group: '材质', label: '清漆 · 粗糙度', value: 0.03, min: 0, max: 1, step: 0.01 },
  ballCoat: { group: '材质', label: '清漆 · 强度', value: 1, min: 0, max: 1, step: 0.01 },
} satisfies Record<string, Knob>

export type Key = keyof typeof KNOBS
export type Tuning = Record<Key, number>

/** The pool hall's settings, for its scene and the dev panel. */
export const billiardsTuning = tunable('billiards', '台球', KNOBS, file)
export const tuning: Tuning = billiardsTuning.values
export const onTuning = (fn: (k: Key) => void) => billiardsTuning.on(fn)
