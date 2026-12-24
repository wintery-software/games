// A letter as the page's own font has it, in squares: what a sign (signs.ts) is written with where it has no strokes for one.

import type { InkOf } from './signs'

export const pageInk: InkOf = (letter, px) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: px * 2, height: Math.ceil(px * 1.4) })
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  g.font = `700 ${px}px ${getComputedStyle(document.documentElement).getPropertyValue('--font-sans')}`
  g.fillText(letter, 0, px)
  const { data, width, height } = g.getImageData(0, 0, canvas.width, canvas.height)
  return { w: g.measureText(letter).width, rows: Array.from({ length: height }, (_, j) => Array.from({ length: width }, (_, i) => data[(j * width + i) * 4 + 3] > 127)) }
}
