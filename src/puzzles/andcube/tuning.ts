// andcube's settings (see src/shared/tunable.ts): its rig, the lights and the camera every scene has (a board
// lit from above by a light box and a lamp, in the dark: src/shared/rendering.ts), then its own camera and
// motion. Defaults here; src/settings/andcube.json over them.

import { rigKnobs } from '@/shared/rendering'
import { tunable, type Knob } from '@/shared/tunable'
import file from '@/settings/andcube.json'

const KNOBS = {
  ...rigKnobs({ fill: 0.45, key: 2.4, bounce: 0.12, env: 0.25, shadowBias: -0.0002, shadowNormalBias: 0.6, lean: 60 }),

  elevation: { group: '镜头', label: '俯角 (度)', value: 62, min: 20, max: 89, step: 1 },
  yaw: { group: '镜头', label: '偏角 (度)', value: 28, min: 0, max: 45, step: 1 },
  fov: { group: '镜头', label: '视场角 (度)', value: 26, min: 10, max: 70, step: 1 },
  margin: { group: '镜头', label: '留白 (CSS px)', value: 16, min: 0, max: 80, step: 1 },
  slideMs: { group: '动作', label: '滑动 · 每格 (毫秒)', value: 55, min: 20, max: 200, step: 1 },
  slideFirstMs: { group: '动作', label: '滑动 · 起步 (毫秒)', value: 70, min: 0, max: 300, step: 1 },
  dropMs: { group: '动作', label: '落下 · 一格 (毫秒)', value: 150, min: 40, max: 400, step: 1 },
  turnMs: { group: '动作', label: '转动视角 (毫秒)', value: 380, min: 100, max: 1000, step: 10 },
} satisfies Record<string, Knob>

/** andcube's settings, for its scene and the dev panel. */
export const andcubeTuning = tunable('andcube', 'andcube', KNOBS, file)
