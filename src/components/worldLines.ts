import { useSyncExternalStore } from 'react'

import { go } from '@/components/nav'
import { worldLineToast } from '@/components/WorldLineToaster'
import { DIFFICULTIES, type Difficulty, type RandomLevel, type RandomProgress } from '@/puzzles/anycube/random'
import { makeAside } from '@/puzzles/anycube/randomAside'
import { keepPageWhile } from '@/shared/newVersion'

// The random world lines being made, and those made: one made at a time, in a worker (randomAside.ts), for as long as
// the page is open, whatever screen is on it (the site changes screens in place, nav.ts). The screen that asked for
// it waits on it; sent aside, the player goes on elsewhere, and a toast says when it is in, leading to it. The last
// ones made are kept in the browser, so that one come back to, or led to by the toast, is not made again.

/** Where the levels made last are kept, by difficulty and seed (the maker's version in its name: a level made by an earlier one is not the same). */
const KEPT = 'games:anycube-random-2'
const KEEP = 8

type Kept = { key: string; made: RandomLevel }[]
export const keyOf = (seed: string, difficulty: Difficulty) => `${difficulty}:${seed.trim()}`

function loadKept(): Kept {
  try {
    const k = JSON.parse(localStorage.getItem(KEPT) ?? '[]') as Kept
    return Array.isArray(k) ? k : []
  } catch {
    return []
  }
}

/** The level kept for the seed and difficulty, if it was made here before. */
export const keptFor = (seed: string, difficulty: Difficulty) => loadKept().find((k) => k.key === keyOf(seed, difficulty))?.made ?? null

function keep(made: RandomLevel) {
  const key = keyOf(made.seed, made.difficulty)
  try {
    localStorage.setItem(KEPT, JSON.stringify([{ key, made }, ...loadKept().filter((k) => k.key !== key)].slice(0, KEEP)))
  } catch {}
}

export const nameOf = (d: Difficulty) => DIFFICULTIES.find((o) => o.id === d)!.name

/** Where a random world line is played, its seed and difficulty in the address. */
export const hrefOf = (seed: string, difficulty: Difficulty) => `/puzzles/anycube/random/?${new URLSearchParams({ seed, difficulty })}`

/** A level being made: its seed and difficulty, how it is coming, whether it was sent aside, and the level (null: none could be made). */
export type Job = { seed: string; difficulty: Difficulty; progress: RandomProgress; isAside: boolean; done: Promise<RandomLevel | null> }

let job: (Job & { cancel: () => void }) | null = null
// (A page refreshed would have it to make from the start.)
keepPageWhile(() => !!job)
const listeners = new Set<() => void>()
const tell = () => {
  for (const fn of listeners) fn()
}

/**
 * Makes the level for the seed and difficulty: the one being made, if it is that; else a new one, the one being made
 * given up. Kept once made; if it was sent aside by then, a toast says so, leading to it.
 */
export function start(seed: string, difficulty: Difficulty): Job {
  if (job && job.seed === seed && job.difficulty === difficulty) return job
  job?.cancel()
  let progress = (_: RandomProgress) => {}
  const aside = makeAside(seed, difficulty, (p) => progress(p))
  const mine: Job & { cancel: () => void } = {
    seed,
    difficulty,
    progress: { attempt: 0, fraction: 0 },
    isAside: false,
    cancel: aside.cancel,
    done: aside.done.then((made) => {
      if (job !== mine) return null
      job = null
      tell()
      if (made) keep(made)
      if (mine.isAside) announce(seed, difficulty, !!made)
      return made
    }),
  }
  progress = (p) => {
    if (job !== mine) return
    mine.progress = p
    tell()
  }
  job = mine
  tell()
  return mine
}

/** The level being made sent aside (true), or waited on again (false). */
export function setAside(j: Job, isAside: boolean) {
  if (job !== j) return
  job.isAside = isAside
  tell()
}

/** Says that the level for the seed and difficulty is in (or that none could be made), the toast leading to it. */
function announce(seed: string, difficulty: Difficulty, isMade: boolean) {
  const description = `${nameOf(difficulty)} · ${seed}`
  if (isMade) worldLineToast('世界线已就绪', { description, duration: 10_000, action: { label: '进入', onAction: () => go(hrefOf(seed, difficulty)) } })
  else worldLineToast.error('世界线未能收束', { description })
}

/** Makes the level for the seed and difficulty aside: a toast says when it is in (at once, if it is kept). */
export function makeAsideFor(seed: string, difficulty: Difficulty) {
  if (keptFor(seed, difficulty)) return announce(seed, difficulty, true)
  setAside(start(seed, difficulty), true)
}

/** Gives up the level being made. */
export function cancel() {
  job?.cancel()
  job = null
  tell()
}

let shown: { job: Job | null; progress: RandomProgress | null; isAside: boolean } = { job: null, progress: null, isAside: false }

/** The level being made (null: none), as it is now: the screen drawn again as it comes on. */
export function useJob() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => {
      const now = { job, progress: job?.progress ?? null, isAside: job?.isAside ?? false }
      if (shown.job !== now.job || shown.progress !== now.progress || shown.isAside !== now.isAside) shown = now
      return shown
    },
  )
}
