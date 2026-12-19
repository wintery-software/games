// The gan deng yan table's settings (see src/shared/tunable.ts): its rig, the lights and the camera every scene
// has (a card room lit over its table by a lamp the table's size, the room round it dim: src/shared/rendering.ts),
// then the table's own camera. Defaults here; src/settings/gandengyan.json over them.

import { rigKnobs } from '@/shared/rendering'
import { tunable, type Knob } from '@/shared/tunable'
import file from '@/settings/gandengyan.json'

const KNOBS = {
  ...rigKnobs({ fill: 0.9, key: 1.1, bounce: 0.08, env: 0.25, shadowBias: -0.00008, shadowNormalBias: 0.5, lean: 120 }),

  elevation: { group: '镜头', label: '俯角 · 最低 (弧度)', value: 0.95, min: 0.5, max: 1.5, step: 0.01 },
  elevationTall: { group: '镜头', label: '俯角 · 最高 (弧度)', value: 1.2, min: 0.5, max: 1.5, step: 0.01 },
  elevationLow: { group: '镜头', label: '横屏 · 俯角 · 最低 (弧度)', value: 0.78, min: 0.5, max: 1.5, step: 0.01 },
  fov: { group: '镜头', label: '视场角 (度)', value: 26, min: 15, max: 70, step: 1 },
  hand: { group: '手牌', label: '手牌宽度 (CSS px，最大)', value: 108, min: 60, max: 160, step: 1 },
  handTall: { group: '手牌', label: '竖屏 · 手牌宽度 (CSS px，最大)', value: 92, min: 50, max: 140, step: 1 },
} satisfies Record<string, Knob>

/** The gan deng yan table's settings, for its scene and the dev panel. */
export const gandengyanTuning = tunable('gandengyan', '干瞪眼', KNOBS, file)
