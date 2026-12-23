// How a home looks (home.ts): its furniture.

import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import type { Fixture } from '../rooms'

const FIXTURES: Record<string, (b: Builder, w: number, d: number) => void> = {}

export const HOME_LOOK: RoomLook = {
  floor: '#b98a5b',
  wall: '#e9e2d3',
  trim: '#f7f4ec',
  laid: 'boards',
  fixture: (b: Builder, f: Fixture, w: number, d: number) => (FIXTURES[f.kind] ?? (() => b.box(w * 0.9, 0.9, d * 0.9, '#a8a29e', 0, 0, 0)))(b, w, d),
}
