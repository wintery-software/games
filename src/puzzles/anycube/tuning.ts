// anycube's settings (see src/shared/tunable.ts): its rig, the lights and the camera every scene has (src/shared/
// rendering.ts; each world's own light goes over them, worlds.ts), then its own framing and motion. (The camera's
// angle is the board's isometric one, fixed.) Defaults here; src/settings/anycube.json over them.

import { rigKnobs } from '@/shared/rendering'
import { tunable, type Knob } from '@/shared/tunable'
import file from '@/settings/anycube.json'

const KNOBS = {
  ...rigKnobs({ fill: 0.45, key: 2.4, bounce: 0.12, env: 0.25, shadowBias: -0.0002, shadowNormalBias: 0.6, lean: 60 }),

  margin: { group: '镜头', label: '留白 (CSS px)', value: 16, min: 0, max: 80, step: 1 },
  slideMs: { group: '动作', label: '滑动 · 每格 (毫秒)', value: 55, min: 20, max: 200, step: 1 },
  slideFirstMs: { group: '动作', label: '滑动 · 起步 (毫秒)', value: 70, min: 0, max: 300, step: 1 },
  dropMs: { group: '动作', label: '落下 · 一格 (毫秒)', value: 150, min: 40, max: 400, step: 1 },
  turnMs: { group: '动作', label: '转动视角 (毫秒)', value: 380, min: 100, max: 1000, step: 10 },

  piecesMin: { group: '过关', label: '每根柱子碎块 · 最少', value: 2, min: 1, max: 8, step: 1 },
  piecesMax: { group: '过关', label: '每根柱子碎块 · 最多', value: 5, min: 1, max: 8, step: 1 },
  tearingMs: { group: '过关', label: '从近到远撕开 (毫秒)', value: 700, min: 100, max: 3000, step: 10 },
  pullMs: { group: '过关', label: '碎块吸入 (毫秒)', value: 1100, min: 300, max: 4000, step: 10 },
  backMs: { group: '过关', label: '下一关 · 倒退出来 (毫秒)', value: 2000, min: 500, max: 5000, step: 10 },

  veilDelayMs: { group: '死亡', label: '掉落后开始 (毫秒)', value: 150, min: 0, max: 1500, step: 10 },
  veilMs: { group: '死亡', label: '像素化 · 每段 (毫秒)', value: 450, min: 100, max: 2000, step: 10 },
  veilHoldMs: { group: '死亡', label: '全黑停留 (毫秒)', value: 80, min: 0, max: 1500, step: 10 },
  veilCellPx: { group: '死亡', label: '像素块 (CSS px)', value: 24, min: 6, max: 96, step: 1 },
} satisfies Record<string, Knob>

/** anycube's settings, for its scene and the dev panel. */
export const anycubeTuning = tunable('anycube', 'anycube', KNOBS, file)
