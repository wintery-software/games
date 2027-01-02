// The square card table in 3D (three.js), at its real size in mm, dou dizhu's and gan deng yan's: its top
// green baize inside a rounded frame of the same lacquered mahogany as the blackjack table (and the pool
// table), on an apron and four legs. The cards and the carpet are the blackjack room's (props.ts).
//
// Axes as props.ts's: X across the table (the player's right), Y up from the baize, Z towards the player.

import * as THREE from 'three'

import { MAHOGANY, MAHOGANY_STRIP, lifted, mahoganyTexture } from '@/shared/surfaces'

import { feltNap, scuffs } from './wear'

/** Half the baize's side (mm), and its corners' radius. */
export const FELT = 430
const FELT_R = 50
/** The frame round it: how wide, and how high its top stands over the baize. */
const FRAME = 70
export const FRAME_TOP = 24

/** A rounded rectangle, `hx` and `hy` mm each side of the middle, corners `r` round (in the shape's own x, y). */
function roundedRect<P extends THREE.Path>(path: P, hx: number, hy: number, r: number): P {
  path.moveTo(-hx + r, -hy)
  path.lineTo(hx - r, -hy)
  path.quadraticCurveTo(hx, -hy, hx, -hy + r)
  path.lineTo(hx, hy - r)
  path.quadraticCurveTo(hx, hy, hx - r, hy)
  path.lineTo(-hx + r, hy)
  path.quadraticCurveTo(-hx, hy, -hx, hy - r)
  path.lineTo(-hx, -hy + r)
  path.quadraticCurveTo(-hx, -hy, -hx + r, -hy)
  return path
}

/** The grain along x, across the top and down the sides, in the wood picture's own measure. */
function woodUV(geo: THREE.BufferGeometry, hx: number, hz: number) {
  const p = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    // Each side's grain runs along that side.
    const isSide = Math.abs(x) - hx > Math.abs(z) - hz
    uv.setXY(i, (isSide ? z : x) / MAHOGANY_STRIP.length + (isSide ? 0.37 : 0), ((isSide ? Math.abs(x) : Math.abs(z)) + p.getY(i)) / MAHOGANY_STRIP.width)
  }
  uv.needsUpdate = true
}

/** The table, its baize `hx` mm each side of the middle across and `hz` towards the player: square unless told otherwise. */
export function buildSquareTable(hx = FELT, hz = FELT) {
  const group = new THREE.Group()

  // The baize: plain green cloth, its nap the blackjack felt's.
  const nap = feltNap(29)
  nap.map.repeat.set((FELT * 2) / nap.mm, (FELT * 2) / nap.mm)
  const feltShape = roundedRect(new THREE.Shape(), hx + 6, hz + 6, FELT_R)
  const feltGeo = new THREE.ShapeGeometry(feltShape, 8)
  feltGeo.rotateX(-Math.PI / 2)
  const felt = new THREE.Mesh(
    feltGeo,
    new THREE.MeshPhysicalMaterial({
      color: '#1c5a43',
      normalMap: nap.map,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.95,
      sheen: 0.6,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#2f7d5a'),
      specularIntensity: 0.2,
      // (A little farther from the lens than it is, in the depth buffer alone: what lies on it a fraction of a millimetre
      // up is in front of it on any graphics card, however coarse its depth.)
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 4,
    }),
  )
  felt.receiveShadow = true
  group.add(felt)

  // The frame: a rounded ring of wood, its top above the baize and every edge rounded over.
  const lacquer = scuffs(43, 0.1, 220)
  lacquer.repeat.set(MAHOGANY_STRIP.length / 220, MAHOGANY_STRIP.width / 220)
  const wood = new THREE.MeshPhysicalMaterial({
    color: lifted(MAHOGANY),
    map: mahoganyTexture(2),
    roughness: 0.55,
    specularIntensity: 0.4,
    clearcoat: 1,
    clearcoatRoughness: 1,
    clearcoatRoughnessMap: lacquer,
  })
  const ring = roundedRect(new THREE.Shape(), hx + FRAME, hz + FRAME, FELT_R + FRAME)
  ring.holes.push(roundedRect(new THREE.Path(), hx, hz, FELT_R))
  const bevel = 9
  const frameGeo = new THREE.ExtrudeGeometry(ring, { depth: FRAME_TOP + 40 - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: 8, bevelSegments: 6, curveSegments: 20 })
  frameGeo.rotateX(-Math.PI / 2)
  frameGeo.translate(0, -40 + bevel, 0)
  woodUV(frameGeo, hx, hz)
  const frame = new THREE.Mesh(frameGeo, wood)
  frame.castShadow = frame.receiveShadow = true
  group.add(frame)

  // Under it: the apron and four legs, down to the floor 760 mm below the baize.
  const apronGeo = new THREE.BoxGeometry((hx + FRAME - 30) * 2, 90, (hz + FRAME - 30) * 2)
  apronGeo.translate(0, -40 - 45, 0)
  woodUV(apronGeo, hx, hz)
  const apron = new THREE.Mesh(apronGeo, wood)
  apron.castShadow = apron.receiveShadow = true
  group.add(apron)
  const legGeo = new THREE.BoxGeometry(60, 640, 60)
  legGeo.translate(0, -760 + 320, 0)
  woodUV(legGeo, hx, hz)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, wood)
      leg.position.set(sx * (hx + FRAME - 70), 0, sz * (hz + FRAME - 70))
      leg.castShadow = leg.receiveShadow = true
      group.add(leg)
    }
  }
  return group
}
