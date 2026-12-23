// The ring that goes round while something is eaten or put to use: over whoever does it, for all to see (play.ts), and
// round its place in the pack (components/WeatPack.tsx).

import { cn } from 'cn'
import { GROUND } from './style'

/** The ring in its own box: what is gone of the time lies over the whole of it. (`pathLength` 1: a share is a length.) */
export const RING = { viewBox: '0 0 40 40', r: 17.5, width: 3.5 }
const SVG = 'http://www.w3.org/2000/svg'
/** How long it takes to go once it is over (ms). */
const GONE_MS = 260

/** Has the arc go round once in `s` seconds, `goneS` of them gone already. */
export function goRound(arc: SVGCircleElement, s: number, goneS = 0) {
  const going = arc.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: s * 1000, fill: 'both' })
  going.currentTime = goneS * 1000
  return going
}

/** One over someone, round a picture of what they use, put in `e`; and what ends it: closed as it is done, or broken off. */
export function ringIn(e: HTMLElement, picture: string, s: number, goneS = 0) {
  const box = document.createElement('div')
  box.className = `relative grid size-10 place-items-center rounded-full ${GROUND}`
  const img = document.createElement('img')
  img.src = picture
  img.alt = ''
  img.className = 'size-6 object-contain [image-rendering:pixelated]'
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', RING.viewBox)
  svg.setAttribute('class', 'absolute inset-0 -rotate-90')
  const circle = (className: string) => {
    const c = document.createElementNS(SVG, 'circle')
    for (const [k, v] of Object.entries({ cx: 20, cy: 20, r: RING.r, 'stroke-width': RING.width, fill: 'none', pathLength: 1, class: className })) c.setAttribute(k, `${v}`)
    svg.append(c)
    return c
  }
  circle('stroke-white/20')
  const arc = circle('stroke-sky-300 [stroke-dasharray:1]')
  box.append(img, svg)
  e.append(box)
  const going = goRound(arc, s, goneS)
  return (isDone: boolean) => {
    if (isDone) going.finish()
    else going.pause()
    arc.setAttribute('class', cn('[stroke-dasharray:1]', isDone ? 'stroke-emerald-400' : 'stroke-red-500'))
    const last = isDone
      ? [{ opacity: 1, scale: 1 }, { opacity: 1, scale: 1.15, offset: 0.4 }, { opacity: 0, scale: 1.2 }]
      : [{ opacity: 1, translate: '0' }, { opacity: 1, translate: '-4px', offset: 0.2 }, { opacity: 1, translate: '4px', offset: 0.5 }, { opacity: 0, translate: '0' }]
    void box.animate(last, { duration: GONE_MS, easing: 'ease-out', fill: 'forwards' }).finished.then(() => e.remove(), () => e.remove())
  }
}
