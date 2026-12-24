// The ring of what takes its time, the one there is of it: eating and putting to use, over whoever does it for all to
// see, filling a gun, or having nothing to fill it with, beside whoever does (play.ts), and, by components/WeatRing.tsx,
// at a thing of the world, in a place of the pack and in the lessons.

import { cn } from 'cn'

import { discPath, ringPath, slashPath, SQUARE_PX } from '@/shared/squares'

/** What takes its time: how long (s), and since when (ms, as performance.now). `isDone`: it is over, done with or broken off. */
export type Timed = { s: number; from: number; isDone?: boolean }
export const isGoing = <T extends Timed>(what: T | null | undefined): what is T => !!what && what.isDone === undefined

/** How long it takes to go once it is over (ms). */
export const RING_GONE_MS = 260
const SECOND_MS = 1000
const D = 40
const N = D / SQUARE_PX
const VIEW_BOX = `0 0 ${D} ${D}`
const TO_BOX = `scale(${SQUARE_PX})`
/** What is gone of the time lies over the whole box: an arc (`pathLength` 1: a share is a length), of which only what lies in the ring's squares is seen. */
const ARC = { cx: D / 2, cy: D / 2, r: 18, 'stroke-width': 6, fill: 'none', pathLength: 1 }
const SQUARES = ringPath(N, 2)
const SVG = 'http://www.w3.org/2000/svg'
let rings = 0

const make = (tag: string, on: Element, all: Record<string, string | number>) => {
  const made = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(all)) made.setAttribute(k, `${v}`)
  on.append(made)
  return made
}

/** `middle`: where its picture is; `end`: has it go, closed as it is done or broken off, and what it was put in with it. */
export type Ring = { middle: HTMLElement; end: (isDone: boolean) => void }
/** What it goes round (`picture`: an image's address), what it is called, and its time; null: there is none of that thing, a stroke through it. */
export type RingOf = { picture?: string; label?: string; time: Timed | null }

/** One put in `e`. */
export function ringIn(e: HTMLElement, { picture, label, time }: RingOf): Ring {
  if (label) (e.role = time ? 'progressbar' : 'status'), (e.ariaLabel = label)
  const box = document.createElement('div')
  box.className = 'relative grid h-10 w-10 max-w-full place-items-center'
  e.append(box)
  const layer = (className = '') => make('svg', box, { viewBox: VIEW_BOX, class: cn('absolute inset-0 size-full', className) })
  make('path', layer(), { d: discPath(N), transform: TO_BOX, class: 'fill-popover' })
  const middle = document.createElement('div')
  middle.className = 'relative text-foreground'
  box.append(middle)
  if (picture) {
    const img = document.createElement('img')
    img.src = picture
    img.alt = ''
    img.className = 'size-6 object-contain [image-rendering:pixelated]'
    middle.append(img)
  }
  const goneBy = (last: Keyframe[]) => {
    const gone = () => e.remove()
    box.animate(last, { duration: RING_GONE_MS, easing: 'ease-out', fill: 'forwards' }).finished.then(gone, gone)
  }
  if (!time) {
    make('path', layer(), { d: SQUARES + slashPath(N), transform: TO_BOX, class: 'fill-danger' })
    return { middle, end: () => goneBy([{ opacity: 1 }, { opacity: 0 }]) }
  }
  const round = layer('-rotate-90')
  const id = `ring-${++rings}`
  make('path', make('clipPath', round, { id }), { d: SQUARES, transform: TO_BOX })
  const seen = make('g', round, { 'clip-path': `url(#${id})` })
  make('circle', seen, { ...ARC, class: 'stroke-foreground/20' })
  const arc = make('circle', seen, { ...ARC, class: 'stroke-highlight [stroke-dasharray:1]' })
  const going = arc.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: time.s * SECOND_MS, fill: 'both' })
  going.currentTime = performance.now() - time.from
  return {
    middle,
    end: (isDone) => {
      if (isDone) going.finish()
      else going.pause()
      arc.setAttribute('class', cn('[stroke-dasharray:1]', isDone ? 'stroke-good' : 'stroke-danger'))
      goneBy(
        isDone
          ? [{ opacity: 1, scale: 1 }, { opacity: 1, scale: 1.15, offset: 0.4 }, { opacity: 0, scale: 1.2 }]
          : [{ opacity: 1, translate: '0' }, { opacity: 1, translate: '-4px', offset: 0.2 }, { opacity: 1, translate: '4px', offset: 0.5 }, { opacity: 0, translate: '0' }],
      )
    },
  }
}
