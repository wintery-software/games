// The card room's settings (see src/shared/tunable.ts): its rig, the lights and the camera every scene has,
// at the card room's values (a casino is dim, lit over its tables only, the room round them left dark:
// src/shared/rendering.ts), then the room's own: the lit seats' glow and the camera. The rendering settings
// every game shares are rendering.ts's. Defaults here; src/settings/blackjack.json over them.

import { rigKnobs } from '@/shared/rendering'
import { tunable, type Knob } from '@/shared/tunable'
import file from '@/settings/blackjack.json'

const KNOBS = {
  ...rigKnobs({ fill: 0.85, key: 0.97, bounce: 0.06, env: 0.22, shadowBias: -0.00008, shadowNormalBias: 0.5, lean: 150 }),

  seatGlow: { group: '灯光', label: '空位光圈 · 最高亮度', value: 4.5, min: 0, max: 20, step: 0.1 },
  elevation: { group: '镜头', label: '俯角 (弧度)', value: 0.98, min: 0.5, max: 1.5, step: 0.01 },
  elevationTall: { group: '镜头', label: '竖屏 · 俯角 (弧度)', value: 1.22, min: 0.5, max: 1.5, step: 0.01 },
  fov: { group: '镜头', label: '视场角 (度)', value: 38, min: 20, max: 70, step: 1 },
  zoom: { group: '镜头', label: '近景 · 缩放', value: 1.2, min: 0.5, max: 3, step: 0.05 },
  zoomTall: { group: '镜头', label: '竖屏近景 · 缩放', value: 1.5, min: 0.5, max: 3, step: 0.05 },
  zoomSideways: { group: '镜头', label: '手机横屏近景 · 缩放', value: 1.4, min: 0.5, max: 3, step: 0.05 },
} satisfies Record<string, Knob>

/** The card room's settings, for its scene and the dev panel. */
export const blackjackTuning = tunable('blackjack', '21 点', KNOBS, file)
