import { useRef } from 'react'
import { Touch05Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { useSceneCanvas } from '@/components/useSceneCanvas'
import { lessonPlay } from '@/puzzles/anycube/demo'
import type { Action } from '@/puzzles/anycube/game'
import type { LessonDemo } from '@/puzzles/anycube/lessons'
import { Stage } from '@/puzzles/anycube/stage'

/** How far a finger's stroke goes across the picture (its share of the picture's width). */
const STROKE_SHARE = 0.32

/** A lesson's picture: its little board playing itself, a finger showing each stroke before it is made. */
export default function AnycubeLesson({ demo, index, label }: { demo: LessonDemo; index: number; label: string }) {
  const finger = useRef<HTMLDivElement>(null)
  const play = useRef<ReturnType<typeof lessonPlay> | null>(null)
  const { ref } = useSceneCanvas(
    (canvas) =>
      new Stage(canvas, {
        onRest: (s) => play.current?.onRest(s.won),
        onBegin: () => play.current?.onBegin(),
      }),
    (stage) => stage.dispose(),
    false,
    (stage) => {
      const cue = (a: Action) => {
        const el = finger.current
        const box = el?.parentElement
        if (!el || !box) return
        const w = box.clientWidth
        const h = box.clientHeight
        const len = w * STROKE_SHARE
        // A turn of the view: a stroke along the foot, as on the turning bar.
        if (typeof a !== 'number') {
          const dir = a === 'right' ? 1 : -1
          const at = (k: number) => `translate(${w / 2 + dir * len * (k - 0.5)}px, ${h * 0.86}px)`
          el.animate(
            [
              { transform: at(0), opacity: 0 },
              { transform: at(0), opacity: 1, offset: 0.2 },
              { transform: at(1), opacity: 1, offset: 0.75 },
              { transform: at(1), opacity: 0 },
            ],
            { duration: 900, easing: 'ease-in-out' },
          )
          return
        }
        // A move: from the head, the way it goes on the screen.
        const way = stage.wayOnScreen(a)
        const from = { x: way.x * w, y: way.y * h }
        const at = (k: number) => `translate(${from.x + way.dx * len * k}px, ${from.y + way.dy * len * k}px)`
        el.animate(
          [
            { transform: at(0), opacity: 0 },
            { transform: at(0), opacity: 1, offset: 0.2 },
            { transform: at(1), opacity: 1, offset: 0.75 },
            { transform: at(1), opacity: 0 },
          ],
          { duration: 900, easing: 'ease-in-out' },
        )
      }
      play.current = lessonPlay(stage, demo, index, cue)
      return () => play.current?.stop()
    },
  )
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl landscape-phone:aspect-auto landscape-phone:h-full">
      <canvas ref={ref} role="img" aria-label={label} className="block size-full touch-none select-none" />
      {/* (The finger's tip at the point it is moved to.) */}
      <div ref={finger} className="pointer-events-none absolute top-0 left-0 text-white opacity-0 drop-shadow-md" style={{ marginLeft: -15, marginTop: -2 }}>
        <HugeiconsIcon icon={Touch05Icon} size={40} />
      </div>
    </div>
  )
}
