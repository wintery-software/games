import { useEffect, useRef, useState } from 'react'
import { HashtagIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { ACCENT } from '@/components/accent'
import Anycube from '@/components/Anycube'
import AnycubeCanvas from '@/components/AnycubeCanvas'
import GameBase from '@/components/GameBase'
import { cssPx, isLandscapePhone } from '@/components/layout'
import { GlassActionButton, GlassButton, GlassCard } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { go } from '@/components/nav'
import type { Course } from '@/puzzles/anycube/courses'
import { DIFFICULTIES, type Difficulty, type RandomLevel, type RandomProgress, difficultyOf } from '@/puzzles/anycube/random'
import { makeAside } from '@/puzzles/anycube/randomAside'
import type { Stage } from '@/puzzles/anycube/stage'

// A random world line: a level of anycube made here, from a seed (any text; none, one drawn) and a difficulty, in a
// worker (randomAside.ts), how far it has come shown meanwhile; made, it is played as Anycube plays its own, a course
// one level long, kept nowhere. The address holds the seed and the difficulty (?seed=…&difficulty=…): a reload or a
// shared link makes the same level again (or finds it kept, made before here).

/** Where the levels made last are kept, by difficulty and seed, so that coming back to one does not make it again. */
const KEPT = 'games:anycube-random'
const KEEP = 8

type Kept = { key: string; made: RandomLevel }[]
const keyOf = (seed: string, difficulty: Difficulty) => `${difficulty}:${seed.trim()}`

function loadKept(): Kept {
  try {
    const k = JSON.parse(localStorage.getItem(KEPT) ?? '[]') as Kept
    return Array.isArray(k) ? k : []
  } catch {
    return []
  }
}

function keep(made: RandomLevel) {
  const key = keyOf(made.seed, made.difficulty)
  try {
    localStorage.setItem(KEPT, JSON.stringify([{ key, made }, ...loadKept().filter((k) => k.key !== key)].slice(0, KEEP)))
  } catch {}
}

/** A seed drawn for a player who gave none: six figures. */
const drawSeed = () => String(100000 + Math.floor(Math.random() * 900000))

const nameOf = (d: Difficulty) => DIFFICULTIES.find((o) => o.id === d)!.name

/** The level made, as a course of one: named by its difficulty and seed, in its own world. */
const courseOf = (r: RandomLevel, onPassed: () => void): Course => ({
  id: 'random',
  name: `${nameOf(r.difficulty)} · ${r.seed}`,
  levels: [r.level],
  key: null,
  chapters: [{ world: r.world, count: 1 }],
  turnFrom: 0,
  isBasicsTaught: true,
  hasLessons: false,
  back: '/puzzles/',
  baked: null,
  onPassed: () => {
    onPassed()
    return true
  },
})

/** Puts the seed and difficulty in the address (none: the form's own). */
function address(seed: string | null, difficulty: Difficulty) {
  const url = new URL(location.href)
  url.search = ''
  if (seed !== null) {
    url.searchParams.set('seed', seed)
    url.searchParams.set('difficulty', difficulty)
  }
  history.replaceState(history.state, '', url)
}

export default function AnycubeRandom() {
  const q = new URLSearchParams(location.search)
  const [seed, setSeed] = useState(() => q.get('seed') ?? '')
  const [difficulty, setDifficulty] = useState<Difficulty>(() => difficultyOf(q.get('difficulty')))
  /** The level played, as a course (null: none yet, the form up). */
  const [course, setCourse] = useState<Course | null>(null)
  /** How the level being made is coming (null: none being made). */
  const [making, setMaking] = useState<RandomProgress | null>(null)
  const [isPassed, setPassed] = useState(false)
  /** Each time the level is begun again, a new game of it. */
  const [round, setRound] = useState(0)
  const job = useRef<ReturnType<typeof makeAside> | null>(null)
  /** The level the action made, played once its wave has crossed the screen. */
  const ready = useRef<RandomLevel | null>(null)
  /** Changed to put the action back as it was, the level it was making given up. */
  const [stops, setStops] = useState(0)
  /** Whether the world behind the form has drawn: the glass over it pictures it only then. */
  const [isDrawn, setDrawn] = useState(false)

  /** Makes the level for the seed (one drawn, if none) and difficulty, unless it is kept: the level, or null if given up or none made. */
  const make = async (): Promise<RandomLevel | null> => {
    const s = seed.trim() || drawSeed()
    setSeed(s)
    address(s, difficulty)
    const kept = loadKept().find((k) => k.key === keyOf(s, difficulty))
    if (kept) return kept.made
    setMaking({ attempt: 0, fraction: 0 })
    const j = makeAside(s, difficulty, setMaking)
    job.current = j
    const r = await j.done
    if (job.current !== j) return null
    job.current = null
    setMaking(null)
    if (r) keep(r)
    return r
  }
  const play = (r: RandomLevel) => {
    setPassed(false)
    setCourse(courseOf(r, () => setPassed(true)))
    setRound((n) => n + 1)
  }
  const makeAndPlay = () => void make().then((r) => r && play(r))
  const stop = () => {
    job.current?.cancel()
    job.current = null
    setMaking(null)
    setStops((n) => n + 1)
    address(null, difficulty)
  }
  // A seed in the address: made at once.
  useEffect(() => {
    if (q.get('seed')) makeAndPlay()
    return () => job.current?.cancel()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The world behind the form framed again as the bars round it change, as Anycube's own is.
  const shown = useRef<Stage | null>(null)
  useEffect(() => {
    const again = () => requestAnimationFrame(() => shown.current?.refit())
    const mo = new MutationObserver(again)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
    addEventListener('resize', again)
    again()
    return () => {
      mo.disconnect()
      removeEventListener('resize', again)
    }
  }, [])

  const percent = making ? Math.min(99, Math.floor(making.fraction * 100)) : 0

  if (course && !making)
    return (
      <>
        <Anycube key={round} course={course} />
        <GlassDialog open={isPassed} onOpenChange={(on) => !on && setPassed(false)}>
          <GlassDialogContent className="w-[min(92vw,340px)]">
            <GlassDialogTitle>世界线已收束</GlassDialogTitle>
            <GlassDialogFooter>
              <GlassDialogClose onClick={() => setRound((n) => n + 1)}>再来一次</GlassDialogClose>
              <GlassDialogClose
                variant="solid"
                onClick={() => {
                  setCourse(null)
                  setSeed('')
                  setStops((n) => n + 1)
                  address(null, difficulty)
                }}
              >
                新的世界线
              </GlassDialogClose>
            </GlassDialogFooter>
          </GlassDialogContent>
        </GlassDialog>
      </>
    )

  const insets = () =>
    isLandscapePhone()
      ? { top: cssPx('var(--bar)'), right: cssPx('var(--end)'), bottom: 0, left: cssPx('var(--side)') }
      : { top: cssPx('var(--bar)'), right: 0, bottom: cssPx('var(--foot, 0px)'), left: 0 }

  return (
    <GameBase inGame={null} top={{ upright: <Title />, sideways: null }}>
      {/* Behind the form, anycube's own levels playing themselves. */}
      <div className="relative h-dvh overflow-hidden bg-black">
        <AnycubeCanvas
          demo
          insets={insets}
          label="随机世界线"
          onReady={(s) => (shown.current = s)}
          // (Once its first level is in: the glass pictures the page as it opens.)
          onBegin={() => window.setTimeout(() => setDrawn(true), 300)}
        />
      </div>
      <GlassDialog open={isDrawn} onOpenChange={(on) => !on && (making ? stop() : go('/puzzles/'))}>
        <GlassDialogContent className="w-[min(92vw,360px)] landscape-phone:w-[min(80vw,540px)]">
          <GlassDialogTitle>随机世界线</GlassDialogTitle>
          <div className="mt-3 flex flex-col gap-3 landscape-phone:flex-row">
            <GlassInput
              size="lg"
              aria-label="种子"
              placeholder="随机"
              autoComplete="off"
              maxLength={24}
              className="w-full landscape-phone:flex-1"
              clearLabel="清除"
              disabled={!!making}
              start={<HugeiconsIcon icon={HashtagIcon} />}
              value={seed}
              onValueChange={(v: string) => setSeed(v)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || making) return
                e.preventDefault()
                makeAndPlay()
              }}
            />
            <GlassSelect
              label="难度"
              className="gap-0 !w-full landscape-phone:!w-36 [&>:first-child]:sr-only"
              options={DIFFICULTIES.map((d) => ({ value: d.id, label: d.name }))}
              value={difficulty}
              onValueChange={(v) => v && setDifficulty(v as Difficulty)}
              disabled={!!making}
            />
          </div>
          {making && (
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="观测中">
              <div className="h-full rounded-full bg-sky-300 transition-[width] duration-300" style={{ width: `${percent}%` }} />
            </div>
          )}
          {/* (Not the dialog's footer: the action's droplet stands off its end, out of a footer's even halves.) */}
          <div className="mt-4 flex items-center justify-end gap-3">
            {making ? (
              <GlassButton size="lg" onClick={stop}>
                中止
              </GlassButton>
            ) : (
              <GlassDialogClose>返回</GlassDialogClose>
            )}
            {/* The level made as the action: a wave across the screen as it comes in. */}
            <GlassActionButton
              size="lg"
              material="tinted"
              className={ACCENT}
              resetKey={stops}
              pendingLabel="观测中"
              onAction={() =>
                make().then((r) => {
                  if (!r) throw new Error('none made')
                  ready.current = r
                })
              }
              sweep={{ from: 'center', change: () => ready.current && play(ready.current) }}
            >
              跃迁
            </GlassActionButton>
          </div>
        </GlassDialogContent>
      </GlassDialog>
    </GameBase>
  )
}

/** The screen's name, in the middle of the top bar. */
function Title() {
  return (
    <GlassCard className="pointer-events-none flex h-10 items-center rounded-full px-4 text-[15px] font-semibold whitespace-nowrap">
      <span>随机世界线</span>
    </GlassCard>
  )
}
