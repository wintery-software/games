import { useCallback, useMemo } from 'react'

import { colourOf } from '@/components/colours'
import { type Frame, LandView, type Layer, namer, paintGround, paintRoads, type View, wholeLand } from '@/components/WeatAdminLandView'
import type { CheckState, MapCheck, Ring } from '@/weat/mapChecks'

// Weat's land on its admin page of buildings (WeatAdminMap.tsx), as the game's map has it or as it was photographed, with the
// buildings to look through drawn over it, and one pressed.

const COLOURS: Record<CheckState, string> = { open: 'warning', coming: 'chosen', going: 'chosen', in: 'good', out: 'muted-foreground' }
/** One chosen fills so much of the picture, and is never shown larger than so (px to a metre). */
const FILLS = 0.3
const SCALE_SHOWN = 7
/** Smaller than this, one is a dot of so many px. */
const DOT_FROM_PX = 9
const DOT_R_PX = 4
const NEAR_PX = 22

/** `isStill`: only a picture, always of the one chosen. */
export function CheckMap({ layer, checks, stateOf, picked, isStill, onPick, label, className }: { layer: Layer; checks: readonly MapCheck[]; stateOf: (c: MapCheck) => CheckState; picked: MapCheck | null; isStill?: boolean; onPick?: (c: MapCheck) => void; label: string; className?: string }) {
  const goal = useCallback((w: number, h: number) => (picked ? around(picked, w, h) : wholeLand(w, h)), [picked])
  const names = useMemo(namer, [])
  const paint = useCallback(
    (f: Frame) => {
      paintGround(f, layer)
      if (!isStill) paintRoads(f)
      paintChecks(f, { checks, stateOf, picked })
      if (!isStill) names(f)
    },
    [layer, checks, stateOf, picked, isStill, names],
  )
  const pressAt = (x: number, z: number, scale: number) => {
    const far = (c: MapCheck) => (isInside(c.shape, x, z) ? 0 : Math.hypot(c.x - x, c.z - z) * scale)
    const best = checks.reduce<[MapCheck, number] | null>((b, c) => (far(c) < (b?.[1] ?? NEAR_PX) ? [c, far(c)] : b), null)
    return best && onPick ? () => onPick(best[0]) : null
  }
  return <LandView {...{ paint, goal, isStill, label, className }} pressAt={pressAt} />
}

const sizeOf = ({ shape, was = [] }: MapCheck) => {
  const all = [...shape, ...was]
  return Math.max(...[0, 1].map((i) => Math.max(...all.map((p) => p[i])) - Math.min(...all.map((p) => p[i]))))
}
const middleOf = ({ shape }: MapCheck) => [0, 1].map((i) => (Math.max(...shape.map((p) => p[i])) + Math.min(...shape.map((p) => p[i]))) / 2)
function around(c: MapCheck, w: number, h: number): View {
  const [x, z] = middleOf(c)
  return { x, z, scale: Math.min(SCALE_SHOWN, (Math.min(w, h) * FILLS) / sizeOf(c)) }
}
function isInside(ring: Ring, x: number, z: number) {
  let is = false
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) is = !is
  })
  return is
}

function paintChecks(f: Frame, { checks, stateOf, picked }: { checks: readonly MapCheck[]; stateOf: (c: MapCheck) => CheckState; picked: MapCheck | null }) {
  const { g, view: v, at, isSeen, plain, ground } = f
  const outline = (ring: Ring) => {
    g.beginPath()
    for (const [x, z] of ring) g.lineTo(...at(x, z))
    g.closePath()
  }
  /** A line that is read over dark and light alike. */
  const line = (colour: string, wide: number) => {
    g.lineJoin = 'round'
    g.lineWidth = wide + 2
    g.strokeStyle = ground
    g.stroke()
    g.lineWidth = wide
    g.strokeStyle = colour
    g.stroke()
  }
  for (const c of picked && !checks.includes(picked) ? [...checks, picked] : checks) {
    if (c === picked || !isSeen(c.x, c.z, Math.sqrt(c.area) * v.scale + 40)) continue
    const colour = colourOf(COLOURS[stateOf(c)])
    if (Math.sqrt(c.area) * v.scale < DOT_FROM_PX) {
      g.beginPath()
      g.arc(...at(c.x, c.z), DOT_R_PX, 0, 2 * Math.PI)
      g.fillStyle = colour
      line(colour, 0.5)
      g.fill()
    } else {
      outline(c.shape)
      line(colour, 1.5)
    }
  }
  if (!picked) return
  if (picked.was) {
    outline(picked.was)
    g.setLineDash([5, 4])
    line(plain, 1.5)
    g.setLineDash([])
  }
  outline(picked.shape)
  line(colourOf(COLOURS[stateOf(picked)]), 3)
}
