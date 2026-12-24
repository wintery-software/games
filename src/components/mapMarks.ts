import { DoorOpenIcon } from '@hugeicons/core-free-icons'

import { colourOf } from '@/components/colours'
import { colorOf, partsOf, pathOf } from '@/components/mapIcons'
import type { LandmarkKind } from '@/weat/landmarks'
import { ZONE_IDS, zoneOf } from '@/weat/zones'

// What Weat's maps draw alike, of the land and of a room: the player, the zombies, and an icon on its plate.

let exit: Path2D | null = null

const ZOMBIE_R_PX = 3

/** A place's icon on its plate, or the way out's. */
export function drawBadge(g: CanvasRenderingContext2D, kind: LandmarkKind | 'exit', [x, y]: readonly [number, number], size: number) {
  const [half, isHome] = [size / 2, kind === 'home']
  // (The ground of all that lies over the map, and what is on it; the player's home is in the colour of what is theirs.)
  const [ground, ink, own] = ['popover', 'foreground', 'highlight'].map(colourOf)
  g.save()
  g.translate(x, y)
  g.beginPath()
  g.roundRect(-half, -half, size, size, size / 3)
  g.fillStyle = isHome ? own : kind === 'exit' ? colourOf('map-exit') : (colorOf(kind) ?? ground)
  g.fill()
  g.lineWidth = 1
  g.strokeStyle = isHome ? ground : ink
  if (!isHome) g.globalAlpha = 0.5
  g.stroke()
  g.globalAlpha = 1
  const icon = (size * 0.68) / 24
  g.scale(icon, icon)
  g.translate(-12, -12)
  g.lineJoin = g.lineCap = 'round'
  g.lineWidth = 2
  g.strokeStyle = isHome ? ground : ink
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
  g.strokeStyle = colourOf('foreground')
  g.stroke()
  g.restore()
}

/** The zombies, red. */
export function drawZombies(g: CanvasRenderingContext2D, all: (readonly [number, number])[]) {
  g.lineWidth = 1
  g.strokeStyle = colourOf('harm-edge')
  g.fillStyle = colourOf('danger')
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
  g.strokeStyle = colourOf('foreground')
  g.stroke()
  g.fillStyle = colourOf('map-player')
  g.fill()
  g.restore()
}
