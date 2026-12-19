// The casino the card games are played in: the renderer every card table is drawn with, and the room round it.

import * as THREE from 'three'

import { glassOn } from '@/components/look'
import { quiet } from '@/shared/warm'
import { seeded } from '@/shared/random'
import { setAnisotropy } from './props'

/**
 * A card table's renderer, on `canvas`. The picture is kept once shown, as the pool table's is (billiards/stage.ts):
 * the glass over the room reads it whenever it likes, and WebKit clears a picture not kept, so the glass would show
 * black. With the plain look there is no glass, and nothing to keep.
 */
export function cardRoomRenderer(canvas: HTMLCanvasElement) {
  const gl = quiet(new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: glassOn() }))
  gl.toneMapping = THREE.CustomToneMapping
  gl.shadowMap.enabled = true
  gl.shadowMap.type = THREE.PCFShadowMap
  setAnisotropy(Math.min(8, gl.capabilities.getMaxAnisotropy()))
  return gl
}

/** The scene set in the casino (see casino): what its shiny things mirror, and the dark beyond the table. */
export function inCasino(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
  const pmrem = new THREE.PMREMGenerator(gl)
  scene.environment = pmrem.fromScene(casino(), 0.02).texture
  pmrem.dispose()
  scene.background = new THREE.Color('#050404')
}

/**
 * What shiny things mirror: the casino round the table (in metres, the table at the middle): a
 * dark room, rows of warm downlights in the ceiling, banks of slot machines glowing red, blue and
 * gold along the walls, and the bright light box right overhead.
 */
function casino() {
  const scene = new THREE.Scene()
  const room = new THREE.Mesh(new THREE.BoxGeometry(30, 6, 30), new THREE.MeshBasicMaterial({ color: '#0c0908', side: THREE.BackSide }))
  room.position.y = 2
  scene.add(room)
  const panel = (w: number, h: number, color: string, k: number, x: number, y: number, z: number, look?: THREE.Vector3) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    if (look) m.lookAt(look)
    else m.rotation.x = Math.PI / 2
    scene.add(m)
  }
  // The light box over the table.
  panel(1.7, 0.95, '#fff1dc', 9, 0, 1.15, 0)
  // Downlights.
  for (let x = -12; x <= 12; x += 3) for (let z = -12; z <= 12; z += 3) if (Math.abs(x) + Math.abs(z) > 2) panel(0.25, 0.25, '#ffd9a8', 5, x, 4.9, z)
  // Slot banks round the walls.
  const glow = ['#ff3b30', '#2f6bff', '#ffcc33', '#b44dff', '#22d3ee']
  const rnd = seeded(8)
  for (let i = 0; i < 26; i++) {
    const side = i % 4
    const t = (rnd() - 0.5) * 26
    const pos: [number, number, number] = side === 0 ? [t, 1.3, -14.8] : side === 1 ? [t, 1.3, 14.8] : side === 2 ? [-14.8, 1.3, t] : [14.8, 1.3, t]
    panel(0.9, 1.4, glow[Math.floor(rnd() * glow.length)], 1.4 + rnd() * 1.6, ...pos, new THREE.Vector3(0, 1.3, 0))
  }
  // The carpet, dim red.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: '#1c0609' }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.9
  scene.add(floor)
  return scene
}
