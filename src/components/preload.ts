// Once the first screen is up (layouts/boot.ts), everything any other screen needs is fetched behind
// it, one thing at a time and only while the page is idle: the games' code, the menu sounds' hall,
// the glass's code its sliders and switches load (with the glass look), every sound and the music, and the court cards'
// pictures. Opening anything then waits on nothing but making its scene.

import { glassOn } from '@/components/look'

const idle = () => new Promise<void>((r) => ('requestIdleCallback' in window ? requestIdleCallback(() => r(), { timeout: 1000 }) : setTimeout(r, 50)))

let started = false

let holds = 0
let release: (() => void)[] = []
/** Fetches nothing more until the answer is called: a game that needs every moment is played. */
export function holdPreload() {
  holds++
  let isHeld = true
  return () => {
    if (!isHeld) return
    isHeld = false
    if (--holds) return
    for (const r of release) r()
    release = []
  }
}

/** Fetches what every screen needs, in the background (once). `code`: the screens' own code, first. */
export async function preloadAll(code: (() => Promise<unknown>)[]) {
  if (started) return
  started = true
  const steps = [
    ...code,
    () => import('@/components/uiSound').then((m) => m.prepareUiSound()),
    ...(glassOn() ? [() => import('@/components/liquid-glass/controls/glass/runtime')] : []),
    () => import('@/billiards/sound').then((m) => m.preloadSounds()),
    () => import('@/cards/sound').then((m) => m.preloadSounds()),
    () => import('@/cards/art').then((m) => m.courtsLoaded()),
  ]
  for (const step of steps) {
    do {
      while (holds) await new Promise<void>((r) => release.push(r))
      await idle()
    } while (holds)
    await step().catch(() => {})
  }
}
