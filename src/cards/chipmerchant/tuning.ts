// The chip merchant's table's settings (see src/shared/tunable.ts): its rig, as the other card tables', and how fast
// things move. Defaults here; src/settings/chipmerchant.json over them.

import { rigKnobs } from '@/shared/rendering'
import { tunable, type Knob } from '@/shared/tunable'
import file from '@/settings/chipmerchant.json'

const KNOBS = {
  ...rigKnobs({ fill: 0.9, key: 1.1, bounce: 0.08, env: 0.25, shadowBias: -0.00008, shadowNormalBias: 0.5, lean: 0 }),

  tilt: { group: '镜头', label: '偏离垂直的角度 (弧度)', value: 0.15, min: 0, max: 0.6, step: 0.01 },
  fov: { group: '镜头', label: '视场角 (度)', value: 30, min: 15, max: 60, step: 1 },
  card: { group: '动效', label: '牌移动时长 (毫秒)', value: 560, min: 100, max: 1500, step: 10 },
  chip: { group: '动效', label: '筹码移动时长 (毫秒)', value: 480, min: 100, max: 1500, step: 10 },
} satisfies Record<string, Knob>

/** The chip merchant's table's settings, for its scene and the dev panel. */
export const chipmerchantTuning = tunable('chipmerchant', '筹码商人', KNOBS, file)
