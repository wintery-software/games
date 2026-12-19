// Plays anycube by script, to test it (src/puzzles/anycube/script.ts): a file of play() and fuzz() calls, or random
// play from the command line.
//
//   node --experimental-strip-types scripts/anycube-play.mjs my-script.js
//   node --experimental-strip-types scripts/anycube-play.mjs --fuzz 16..30 --runs 10000 --steps 40 --seed 7 [--set mirage]

import { readFileSync } from 'node:fs'

import { Found, fuzz, play } from '../src/puzzles/anycube/script.ts'

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}

try {
  if (args.includes('--fuzz')) {
    const [first, last = first] = option('fuzz', '1..30').split('..').map(Number)
    const started = performance.now()
    const r = fuzz({ levels: [first, last], runs: Number(option('runs', 1000)), steps: Number(option('steps', 40)), seed: Number(option('seed', 1)), set: option('set', 'anycube') })
    console.log(`ok: ${r.runs} runs, ${r.moves} moves, ${r.illusions} by an illusion, ${((performance.now() - started) / 1000).toFixed(1)} s`)
  } else {
    const file = args[0]
    if (!file) throw new Error('A script to play, or --fuzz')
    new Function('play', 'fuzz', readFileSync(file, 'utf8'))(play, fuzz)
    console.log('ok')
  }
} catch (e) {
  if (!(e instanceof Found)) throw e
  console.log(`found: ${e.message}`)
  process.exitCode = 1
}
