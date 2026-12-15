import { useEffect, useRef } from 'react'

/** What a game's 3D scene on a canvas does (the pool table's Match, the card rooms). */
type Scene = { resize(w: number, h: number): void; paused: boolean; start(): void }

/**
 * A game's 3D scene on a canvas (`ref`), made once and living as long as it: sized to the canvas's box as it changes,
 * started, paused while `paused` (kept, but neither drawn nor played), and ended with `end`. `begun` runs once it has
 * started, and what it answers runs as it ends.
 */
export function useSceneCanvas<S extends Scene>(make: (canvas: HTMLCanvasElement) => S, end: (scene: S) => void, paused: boolean, begun?: (scene: S) => (() => void) | void) {
  const ref = useRef<HTMLCanvasElement>(null)
  const scene = useRef<S | null>(null)

  useEffect(() => {
    const canvas = ref.current!
    const s = make(canvas)
    const fit = () => s.resize(canvas.clientWidth, canvas.clientHeight)
    const ro = new ResizeObserver(fit)
    ro.observe(canvas)
    fit()
    s.paused = paused
    scene.current = s
    s.start()
    const after = begun?.(s)
    return () => {
      after?.()
      ro.disconnect()
      end(s)
      scene.current = null
    }
    // The scene lives as long as the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (scene.current) scene.current.paused = paused
  }, [paused])

  return { ref, scene }
}
