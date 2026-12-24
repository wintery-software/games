// The ring that goes round while something is eaten or put to use: over whoever does it, for all to see (play.ts), and
// round its place in the pack (components/WeatPack.tsx).

import { cn } from 'cn'

import { discPath, ringPath, slashPath, SQUARE_PX } from '@/shared/squares'

const D = 40
const N = D / SQUARE_PX
/** The ring in its own box: what is gone of the time lies over the whole of it. It is an arc (`pathLength` 1: a share is a length), of which only what lies in the ring's `squares` is seen. */
export const RING = { viewBox: `0 0 ${D} ${D}`, r: 18, width: 6, squares: ringPath(N, 2), toBox: `scale(${SQUARE_PX})` }
const SVG = 'http://www.w3.org/2000/svg'
/** How long it takes to go once it is over (ms). */
const GONE_MS = 260
let rings = 0

/** Has the arc go round once in `s` seconds, `goneS` of them gone already. */
export function goRound(arc: SVGCircleElement, s: number, goneS = 0) {
  const going = arc.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: s * 1000, fill: 'both' })
  going.currentTime = goneS * 1000
  return going
}

const make = (tag: string, on: Element, all: Record<string, string | number>) => {
  const made = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(all)) made.setAttribute(k, `${v}`)
  on.append(made)
  return made
}
/** A dark disc with a picture on it, put in `e`. */
function discIn(e: HTMLElement, picture: string) {
  const box = document.createElement('div')
  box.className = 'relative grid size-10 place-items-center'
  const img = document.createElement('img')
  img.src = picture
  img.alt = ''
  img.className = 'relative size-6 object-contain [image-rendering:pixelated]'
  const ground = make('svg', box, { viewBox: RING.viewBox, class: 'absolute inset-0' })
  make('path', ground, { d: discPath(N), transform: RING.toBox, class: 'fill-popover' })
  box.append(img)
  e.append(box)
  return box
}
/** `e` gone, with the last of what was in it. */
const goneBy = (e: HTMLElement, box: HTMLElement, last: Keyframe[]) => void box.animate(last, { duration: GONE_MS, easing: 'ease-out', fill: 'forwards' }).finished.then(() => e.remove(), () => e.remove())

/** A picture of what there is none of, in a red ring with a stroke through it, put in `e`; and what ends it. */
export function noneIn(e: HTMLElement, picture: string) {
  const box = discIn(e, picture)
  const svg = make('svg', box, { viewBox: RING.viewBox, class: 'absolute inset-0' })
  make('path', svg, { d: RING.squares + slashPath(N), transform: RING.toBox, class: 'fill-danger' })
  return () => goneBy(e, box, [{ opacity: 1 }, { opacity: 0 }])
}
/** One over someone, round a picture of what they use, put in `e`; and what ends it: closed as it is done, or broken off. */
export function ringIn(e: HTMLElement, picture: string, s: number, goneS = 0) {
  const box = discIn(e, picture)
  const svg = make('svg', box, { viewBox: RING.viewBox, class: 'absolute inset-0 -rotate-90' })
  const id = `ring-${++rings}`
  make('path', make('clipPath', svg, { id }), { d: RING.squares, transform: RING.toBox })
  const seen = make('g', svg, { 'clip-path': `url(#${id})` })
  const circle = (className: string) => make('circle', seen, { cx: D / 2, cy: D / 2, r: RING.r, 'stroke-width': RING.width, fill: 'none', pathLength: 1, class: className }) as SVGCircleElement
  circle('stroke-foreground/20')
  const arc = circle('stroke-highlight [stroke-dasharray:1]')
  const going = goRound(arc, s, goneS)
  return (isDone: boolean) => {
    if (isDone) going.finish()
    else going.pause()
    arc.setAttribute('class', cn('[stroke-dasharray:1]', isDone ? 'stroke-good' : 'stroke-danger'))
    const last = isDone
      ? [{ opacity: 1, scale: 1 }, { opacity: 1, scale: 1.15, offset: 0.4 }, { opacity: 0, scale: 1.2 }]
      : [{ opacity: 1, translate: '0' }, { opacity: 1, translate: '-4px', offset: 0.2 }, { opacity: 1, translate: '4px', offset: 0.5 }, { opacity: 0, translate: '0' }]
    goneBy(e, box, last)
  }
}
