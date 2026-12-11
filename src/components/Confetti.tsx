import { useEffect, useRef } from 'react'

import { BALL_COLORS } from '@/game/table'

// Confetti in the balls' colours, fired from both bottom corners in two volleys. Each piece is a
// paper strip that tumbles (its height follows a cosine) and sways as it falls. Nothing is drawn
// once the last piece is gone, or ever with reduced motion.

const COLORS = [1, 2, 3, 4, 5, 6, 7].map((n) => BALL_COLORS[n]).concat(['#e0f2fe', '#ffffff'])

type Piece = { x: number; y: number; vx: number; vy: number; w: number; h: number; color: string; rot: number; spin: number; tumble: number; phase: number; sway: number }

export default function Confetti({ shots }: { shots: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (shots === 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const canvas = ref.current!
    const c = canvas.getContext('2d')!
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const fit = () => {
      canvas.width = innerWidth * dpr
      canvas.height = innerHeight * dpr
    }
    fit()
    addEventListener('resize', fit)

    const pieces: Piece[] = []
    const volley = (count: number) => {
      const W = innerWidth
      const H = innerHeight
      // Most pieces top out in the upper half of the screen, whatever its size; a few fly higher.
      const speed = Math.sqrt(2 * 1100 * H * 1.25)
      for (let i = 0; i < count; i++) {
        const left = i % 2 === 0
        const a = ((left ? 58 : 122) + (Math.random() - 0.5) * 34) * (Math.PI / 180)
        const v = speed * (0.7 + Math.random() * 0.45)
        pieces.push({
          x: left ? -10 : W + 10,
          y: H + 10,
          vx: Math.cos(a) * v,
          vy: -Math.sin(a) * v,
          w: 6 + Math.random() * 5,
          h: 9 + Math.random() * 8,
          color: COLORS[(Math.random() * COLORS.length) | 0],
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 12,
          tumble: 6 + Math.random() * 10,
          phase: Math.random() * Math.PI * 2,
          sway: 20 + Math.random() * 40,
        })
      }
    }
    volley(140)
    const second = window.setTimeout(() => volley(90), 380)

    let raf = 0
    let last = performance.now()
    let t = 0
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000)
      last = now
      t += dt
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      c.clearRect(0, 0, innerWidth, innerHeight)
      for (const p of pieces) {
        // Paper: gravity, and air that slows it hard to a gentle fall.
        p.vy += 1100 * dt
        const drag = Math.exp(-dt * (p.vy > 0 ? 4.5 : 0.6))
        p.vx *= drag
        p.vy *= drag
        p.x += (p.vx + Math.sin(t * 3 + p.phase) * p.sway) * dt
        p.y += p.vy * dt
        p.rot += p.spin * dt
        c.save()
        c.translate(p.x, p.y)
        c.rotate(p.rot)
        c.scale(1, Math.cos(t * p.tumble + p.phase))
        c.fillStyle = p.color
        c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
        c.restore()
      }
      for (let i = pieces.length - 1; i >= 0; i--) if (pieces[i].y > innerHeight + 40 && pieces[i].vy > 0) pieces.splice(i, 1)
      if (pieces.length || t < 0.5) raf = requestAnimationFrame(tick)
      else c.clearRect(0, 0, innerWidth, innerHeight)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(second)
      removeEventListener('resize', fit)
      c.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [shots])

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-50 size-full" />
}
