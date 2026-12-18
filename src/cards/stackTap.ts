// A finger on a stack of chips, as the picture shows it: the same on both card tables.

import { CHIP_D, CHIP_T } from './art'

/** A point of the table (mm) on the page (CSS px). */
export type Project = (x: number, y: number, z: number) => [number, number]

/** A stack of chips the player may ask the value of: what it is worth, and the middle of its top (mm). */
export type Stack = { value: number; at: [number, number, number] }

/** A stack's height (mm). */
export const stackHeight = (chips: number) => chips * (CHIP_T + 0.04)

/**
 * How far a point of the page is from the stack of `chips` at (x, z), from its axis on the picture (CSS px): within a
 * chip's half-width of it, and never less than a fingertip's. Infinity further off.
 */
export function fromStack(px: number, py: number, x: number, z: number, chips: number, project: Project) {
  const h = stackHeight(chips)
  const [ax, ay] = project(x, 0, z)
  const [bx, by] = project(x, h, z)
  const [ex, ey] = project(x + CHIP_D / 2, h, z)
  const rad = Math.max(22, Math.hypot(ex - bx, ey - by) * 1.15)
  const dx = bx - ax
  const dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)))
  const d = Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
  return d < rad ? d : Infinity
}
