import { useEffect, useRef, useState } from 'react'
import { Cancel01Icon, HashtagIcon } from '@hugeicons/core-free-icons'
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
import { cancel, keptFor, makeAsideFor, nameOf, setAside, start, useJob } from '@/components/worldLines'
import type { Course } from '@/puzzles/anycube/courses'
import { DIFFICULTIES, type Difficulty, type RandomLevel, difficultyOf } from '@/puzzles/anycube/random'
import type { Stage } from '@/puzzles/anycube/stage'

// A random world line: a level of anycube made here, from a seed (any text; none, one drawn) and a difficulty, in a
// worker (worldLines.ts), how far it has come shown meanwhile; made, it is played as Anycube plays its own, a course
// one level long, kept nowhere. It may be sent aside instead, the player going on elsewhere till a toast says it is
// in. The address holds the seed and the difficulty (?seed=…&difficulty=…): a reload or a shared link makes the same
// level again (or finds it kept, made before here).

/** A seed drawn for a player who gave none: six figures. */
const drawSeed = () => String(100000 + Math.floor(Math.random() * 900000))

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
  /** The level being made, unless it was sent aside: how it is coming. */
  const job = useJob()
  const jobNow = useRef(job)
  jobNow.current = job
  const making = job.job && !job.isAside ? job.progress : null
  /** Whether the action waits on the level being made (else it is waited on from coming back to it, the action not pressed). */
  const [isPressed, setPressed] = useState(false)
  const [isPassed, setPassed] = useState(false)
  /** Each time the level is begun again, a new game of it. */
  const [round, setRound] = useState(0)
  /** The level the action made, played once its wave has crossed the screen. */
  const ready = useRef<RandomLevel | null>(null)
  /** Changed to put the action back as it was, the level it was making given up. */
  const [stops, setStops] = useState(0)
  /** Whether the world behind the form has drawn: the glass over it pictures it only then. */
  const [isDrawn, setDrawn] = useState(false)

  /** The seed asked for (one drawn, if none), put in the field and the address. */
  const seedNow = () => {
    const s = seed.trim() || drawSeed()
    setSeed(s)
    address(s, difficulty)
    return s
  }
  /** Makes the level for the seed and difficulty, unless it is kept: the level, or null if given up or none made (never, if sent aside meanwhile). */
  const make = async (): Promise<RandomLevel | null> => {
    const s = seedNow()
    const kept = keptFor(s, difficulty)
    if (kept) return kept
    const j = start(s, difficulty)
    setAside(j, false)
    const r = await j.done
    if (j.isAside) return new Promise<never>(() => {})
    return r
  }
  const play = (r: RandomLevel) => {
    address(r.seed, r.difficulty)
    setPassed(false)
    setCourse(courseOf(r, () => setPassed(true)))
    setRound((n) => n + 1)
  }
  const makeAndPlay = () => void make().then((r) => r && play(r))
  const stop = () => {
    cancel()
    setPressed(false)
    setStops((n) => n + 1)
    address(null, difficulty)
  }
  /** The level made aside, the player sent back to the menu meanwhile. */
  const sendAside = () => {
    makeAsideFor(seedNow(), difficulty)
    go('/puzzles/')
  }
  useEffect(() => {
    // A seed in the address: made at once. Else a level being made aside: waited on here again, as it comes on.
    const aside = job.job
    if (q.get('seed')) makeAndPlay()
    else if (aside) {
      setSeed(aside.seed)
      setDifficulty(aside.difficulty)
      setAside(aside, false)
      void aside.done.then((r) => r && !aside.isAside && play(r))
    }
    // (Left while one is being made for it: given up.)
    return () => {
      const now = jobNow.current.job
      if (now && !now.isAside) cancel()
    }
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
            <div className="mt-4 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="观测中">
                <div className="h-full rounded-full bg-sky-300 transition-[width] duration-300" style={{ width: `${percent}%` }} />
              </div>
              <GlassButton size="md" className="w-10 !px-0" aria-label="中止" onClick={stop} icon={<HugeiconsIcon icon={Cancel01Icon} />} />
            </div>
          )}
          {/* (Not the dialog's footer: the action's droplet stands off its end, out of a footer's even halves.) */}
          <div className="mt-4 flex items-center justify-end gap-3">
            <GlassButton size="lg" onClick={sendAside}>
              后台生成
            </GlassButton>
            {/* The level made as the action: a wave across the screen as it comes in. */}
            <GlassActionButton
              size="lg"
              material="tinted"
              className={ACCENT}
              resetKey={stops}
              pendingLabel="观测中"
              disabled={!!making && !isPressed}
              onAction={() => {
                setPressed(true)
                return make().then((r) => {
                  setPressed(false)
                  if (!r) throw new Error('none made')
                  ready.current = r
                })
              }}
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
