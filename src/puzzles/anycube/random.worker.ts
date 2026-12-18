// Makes a random world line's level aside, off the page's thread (see makeAside in randomAside.ts): how it is coming
// told as it goes, a few times a second, then the level.

import { type Difficulty, type RandomProgress, makeRandom } from './random.ts'

self.onmessage = (e: MessageEvent<{ seed: string; difficulty: Difficulty }>) => {
  const post = (m: unknown) => (self as unknown as Worker).postMessage(m)
  let told = 0
  const tell = (p: RandomProgress) => {
    const now = performance.now()
    if (now - told < 100) return
    told = now
    post({ kind: 'progress', progress: p })
  }
  try {
    post({ kind: 'done', made: makeRandom(e.data.seed, e.data.difficulty, tell) })
  } catch {
    post({ kind: 'failed' })
  }
}
