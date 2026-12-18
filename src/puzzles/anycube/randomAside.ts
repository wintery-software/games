// A random world line's level made aside, in a worker (random.worker.ts), so the page goes on while it is made.

import type { Difficulty, RandomLevel, RandomProgress } from './random'

/** A level being made: done once it is (null: none could be made), and how it is coming meanwhile; stopped by `cancel`. */
export function makeAside(seed: string, difficulty: Difficulty, onProgress: (p: RandomProgress) => void) {
  const worker = new Worker(new URL('./random.worker.ts', import.meta.url), { type: 'module' })
  let end: (made: RandomLevel | null) => void = () => {}
  const done = new Promise<RandomLevel | null>((resolve) => (end = resolve))
  worker.onmessage = (e: MessageEvent<{ kind: 'progress'; progress: RandomProgress } | { kind: 'done'; made: RandomLevel } | { kind: 'failed' }>) => {
    const m = e.data
    if (m.kind === 'progress') return onProgress(m.progress)
    worker.terminate()
    end(m.kind === 'done' ? m.made : null)
  }
  worker.onerror = () => {
    worker.terminate()
    end(null)
  }
  worker.postMessage({ seed, difficulty })
  return {
    done,
    /** Stops it: `done` never comes. */
    cancel: () => worker.terminate(),
  }
}
