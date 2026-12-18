import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { BALL_COLORS } from '@/billiards/table'

// Confetti in the balls' colours, fired from both bottom corners in two volleys: metal-foil sequins
// and strips, real thin pieces in 3D that tumble as they fall and flash as they turn to the light. The
// flashes are three's, off a light and a room mirrored in the foil (see CLAUDE.md: none is painted on).
// Nothing is drawn once the last piece is gone, or ever with reduced motion.

const COLORS = [1, 2, 3, 4, 5, 6, 7].map((n) => BALL_COLORS[n]).concat(['#e8e8e8', '#e6c15a'])

type Piece = {
  x: number
  y: number
  vx: number
  vy: number
  /** Its tilt in 3D, the axis it tumbles about, and how fast (radians/s). */
  q: THREE.Quaternion
  axis: THREE.Vector3
  spin: number
  phase: number
  sway: number
  size: number
}

/** Sequins are round, this wide (CSS px); strips this long and wide. */
const SEQUIN = 9
const STRIP = [14, 5]

export default function Confetti({ shots }: { shots: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (shots === 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const canvas = ref.current!
    let gl: THREE.WebGLRenderer
    try {
      gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
    } catch {
      return
    }
    gl.setClearColor(0x000000, 0)
    gl.toneMapping = THREE.AgXToneMapping
    gl.toneMappingExposure = 1.4
    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    scene.environment = pmrem.fromScene(room, 0.02).texture
    room.dispose()
    pmrem.dispose()
    const sun = new THREE.DirectionalLight(0xffffff, 2.5)
    sun.position.set(-0.4, 0.6, 1)
    scene.add(sun)

    // CSS px, y down the screen as the page's, the pieces at z = 0 facing the viewer.
    const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -100, 100)
    const fit = () => {
      gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
      gl.setSize(innerWidth, innerHeight, false)
      camera.right = innerWidth
      camera.bottom = -innerHeight
      camera.updateProjectionMatrix()
    }
    fit()
    addEventListener('resize', fit)

    // Foil: metal, a little rough so a flash lasts a moment, with a film's colours at a glancing turn.
    const foil = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 0.28, iridescence: 0.5, iridescenceIOR: 1.6, side: THREE.DoubleSide })
    const most = 240
    const sequinGeo = new THREE.CylinderGeometry(SEQUIN / 2, SEQUIN / 2, 0.6, 20).rotateX(Math.PI / 2)
    const stripGeo = new THREE.BoxGeometry(STRIP[0], STRIP[1], 0.5)
    const sequins = new THREE.InstancedMesh(sequinGeo, foil, most)
    const strips = new THREE.InstancedMesh(stripGeo, foil, most)
    const color = new THREE.Color()
    for (const m of [sequins, strips]) {
      for (let i = 0; i < most; i++) m.setColorAt(i, color.set(COLORS[(Math.random() * COLORS.length) | 0]))
      m.count = 0
      m.frustumCulled = false
      scene.add(m)
    }

    const seq: Piece[] = []
    const str: Piece[] = []
    const volley = (count: number) => {
      const W = innerWidth
      const H = innerHeight
      // Most pieces top out in the upper half of the screen, whatever its size; a few fly higher.
      const speed = Math.sqrt(2 * 1100 * H * 1.25)
      for (let i = 0; i < count; i++) {
        const left = i % 2 === 0
        const a = ((left ? 58 : 122) + (Math.random() - 0.5) * 34) * (Math.PI / 180)
        const v = speed * (0.7 + Math.random() * 0.45)
        const into = Math.random() < 0.6 ? seq : str
        if (into.length >= most) continue
        into.push({
          x: left ? -10 : W + 10,
          y: H + 10,
          vx: Math.cos(a) * v,
          vy: -Math.sin(a) * v,
          q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)),
          axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
          spin: 5 + Math.random() * 9,
          phase: Math.random() * Math.PI * 2,
          sway: 20 + Math.random() * 40,
          size: 0.8 + Math.random() * 0.45,
        })
      }
    }
    volley(140)
    const second = window.setTimeout(() => volley(90), 380)

    const m4 = new THREE.Matrix4()
    const turn = new THREE.Quaternion()
    const at = new THREE.Vector3()
    const scale = new THREE.Vector3()
    let raf = 0
    let last = performance.now()
    let t = 0
    const move = (pieces: Piece[], mesh: THREE.InstancedMesh, dt: number) => {
      for (const p of pieces) {
        // Light foil: gravity, and air that slows it hard to a gentle fall.
        p.vy += 1100 * dt
        const drag = Math.exp(-dt * (p.vy > 0 ? 4.5 : 0.6))
        p.vx *= drag
        p.vy *= drag
        p.x += (p.vx + Math.sin(t * 3 + p.phase) * p.sway) * dt
        p.y += p.vy * dt
        p.q.premultiply(turn.setFromAxisAngle(p.axis, p.spin * dt))
      }
      for (let i = pieces.length - 1; i >= 0; i--) if (pieces[i].y > innerHeight + 40 && pieces[i].vy > 0) pieces.splice(i, 1)
      pieces.forEach((p, i) => mesh.setMatrixAt(i, m4.compose(at.set(p.x, -p.y, 0), p.q, scale.setScalar(p.size))))
      mesh.count = pieces.length
      mesh.instanceMatrix.needsUpdate = true
    }
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000)
      last = now
      t += dt
      move(seq, sequins, dt)
      move(str, strips, dt)
      gl.render(scene, camera)
      if (seq.length || str.length || t < 0.5) raf = requestAnimationFrame(tick)
      else gl.clear()
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(second)
      removeEventListener('resize', fit)
      sequinGeo.dispose()
      stripGeo.dispose()
      foil.dispose()
      scene.environment?.dispose()
      // (Its context stays: the next win draws on this same canvas.)
      gl.dispose()
    }
  }, [shots])

  // Over everything, glass included: no glass reads it as something behind it.
  return <canvas ref={ref} aria-hidden data-glass-skip="" className="pointer-events-none fixed inset-0 z-50 size-full" />
}
