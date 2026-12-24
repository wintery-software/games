import { DoorOpenIcon } from '@hugeicons/core-free-icons'

import { colorOf, partsOf, pathOf } from '@/components/mapIcons'
import type { LandmarkKind } from '@/weat/landmarks'
import { ZONE_IDS, zoneOf } from '@/weat/zones'

// What Weat's maps draw alike, of the land and of a room: the player, the zombies, and an icon on its plate.

/** The ground of all that lies over the map (style.ts), and what is on it; and the player's own things: the mark, their home. */
export const GROUND = '#171717'
export const INK = '#fff'
export const OWN = '#7dd3fc'
/** The words round a value; and a value that is danger. */
export const MUTED = '#a3a3a3'
export const DANGER = '#f87171'
/** The way out of a room, as its sign is. */
const EXIT = '#15803d'
let exit: Path2D | null = null

const ZOMBIE = '#ef4444'
const ZOMBIE_R_PX = 3

/** A place's icon on its plate, or the way out's. */
export function drawBadge(g: CanvasRenderingContext2D, kind: LandmarkKind | 'exit', [x, y]: readonly [number, number], size: number) {
  const [half, isHome] = [size / 2, kind === 'home']
  g.save()
  g.translate(x, y)
  g.beginPath()
  g.roundRect(-half, -half, size, size, size / 3)
  g.fillStyle = isHome ? OWN : kind === 'exit' ? EXIT : (colorOf(kind) ?? GROUND)
  g.fill()
  g.lineWidth = 1
  g.strokeStyle = isHome ? GROUND : 'rgb(255 255 255 / 0.5)'
  g.stroke()
  const icon = (size * 0.68) / 24
  g.scale(icon, icon)
  g.translate(-12, -12)
  g.lineJoin = g.lineCap = 'round'
  g.lineWidth = 2
  g.strokeStyle = isHome ? GROUND : INK
  g.stroke(kind === 'exit' ? (exit ??= new Path2D(partsOf(DoorOpenIcon).join(''))) : pathOf(kind))
  g.restore()
}

/** Where one zone (weat/zones.ts) ends and the next begins; `at`: where on the canvas a place is. */
export function drawZones(g: CanvasRenderingContext2D, at: (x: number, z: number) => readonly [number, number]) {
  g.save()
  // (All at once: a line two of them share is no brighter than another.)
  g.beginPath()
  for (const id of ZONE_IDS) {
    zoneOf(id).line.forEach(([x, z], i) => (i ? g.lineTo(...at(x, z)) : g.moveTo(...at(x, z))))
    g.closePath()
  }
  g.globalAlpha = 0.45
  g.lineWidth = 1.5
  g.lineJoin = 'round'
  g.strokeStyle = INK
  g.stroke()
  g.restore()
}

/** The zombies, red. */
export function drawZombies(g: CanvasRenderingContext2D, all: (readonly [number, number])[]) {
  g.lineWidth = 1
  g.strokeStyle = '#450a0a'
  g.fillStyle = ZOMBIE
  for (const [x, y] of all) {
    g.beginPath()
    g.arc(x, y, ZOMBIE_R_PX, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  }
}

/** The player, facing as they do: `heading`, from up. */
export function drawPlayer(g: CanvasRenderingContext2D, [x, y]: readonly [number, number], heading: number, size: number) {
  g.save()
  g.translate(x, y)
  g.rotate(heading)
  g.beginPath()
  g.moveTo(0, -size)
  g.lineTo(size * 0.75, size * 0.8)
  g.lineTo(0, size * 0.42)
  g.lineTo(-size * 0.75, size * 0.8)
  g.closePath()
  g.lineJoin = 'round'
  g.lineWidth = 4
  g.strokeStyle = INK
  g.stroke()
  g.fillStyle = '#0284c7'
  g.fill()
  g.restore()
}
