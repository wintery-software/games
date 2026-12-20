// Films the menus' scenes for the menus to play (components/Scenes.tsx): the game's own 3D picture,
// drawn live on the dev server's film page (components/FilmStage.tsx), filmed frame by frame on a
// clock of its own, so each frame is 1/60 s after the last however long it takes to draw, and made
// into a loop that runs on without a seam: of what was filmed, the two frames most alike (and most
// at rest) within the lengths allowed are where the loop starts and ends, and the end is mixed into
// the start over a moment, a cut the live scene makes too, when a game ends and the balls are racked.
//
//   npm run dev                      (the film page is on the dev server only)
//   chrome --remote-debugging-port=9222    (a Chrome that draws on the GPU)
//   node scripts/film.mjs <pool|blackjack|doudizhu|anycube|flash/<game>> <portrait|landscape> [--take 1] [--cdp http://127.0.0.1:9222] [--base http://localhost:4321]
//   node scripts/film.mjs all [--takes 3] [--cdp …] [--base …]
//
// `all` films every scene in both shapes, `--takes` takes of each, JOBS at once: each its own
// process, page and clock in the one Chrome, so what each films is as it would be alone. The time
// goes on the screenshots (Chrome reads back and encodes each frame), which two pages share well:
// two at once film about 1.6 times as fast as one after another (some 2 min a take, not 3). No more
// than two: each take's ffmpeg holds up to 2 GB, and the machine is shared.
//
// Writes films/<scene>-<shape>-<take>.mp4 and .jpg (its first frame, shown until the film plays): a Flash
// game's in films/flash/.
// Every take is a game of its own (the scene plays as it likes), so the menus can play a different one each time.
// Its frames are kept on the disk while it is filmed (films/.work-*), never in /tmp, which may be held in memory.
// Needs ffmpeg with libx264.

import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright-core'

import flash from '../src/flash/games.json' with { type: 'json' }

const GAMES = flash.games

// The screens filmed for (CSS px and device pixel ratio): a phone held upright, a desktop screen.
const SHAPES = {
  portrait: { width: 390, height: 844, scale: 1080 / 390 },
  landscape: { width: 1920, height: 1080, scale: 1 },
}

// Each loop starts in the scene's first `starts` s and runs between `shortest` and `longest` s (the
// pool hall from its rack, through the break and a few shots; the card room two rounds or so); its
// last `fade` s go over into its first.
const LOOPS = {
  pool: { starts: 2, shortest: 25, longest: 32, fade: 0.8 },
  blackjack: { starts: 12, shortest: 13, longest: 30, fade: 0.8 },
  doudizhu: { starts: 4, shortest: 20, longest: 40, fade: 0.8 },
  anycube: { starts: 3, shortest: 15, longest: 30, fade: 0.8 },
  // The Flash games playing themselves (flash/demos.ts), each take from a level of its own.
  ...Object.fromEntries(GAMES.map((g) => [`flash/${g.id}`, { starts: 4, shortest: 14, longest: 24, fade: 0.8 }])),
}

const [scene, shape] = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : fallback
}

/** Takes filmed at once by `all`. */
const JOBS = 2

if (scene === 'all') {
  const takes = Number(flag('takes', '3'))
  const pass = ['cdp', 'base'].flatMap((name) => (flag(name) ? [`--${name}`, flag(name)] : []))
  const queue = Object.keys(LOOPS).flatMap((s) => Object.keys(SHAPES).flatMap((h) => Array.from({ length: takes }, (_, t) => [s, h, String(t + 1)])))
  const failed = []
  const one = ([s, h, t]) =>
    new Promise((resolve) => {
      const name = `${s}-${h}-${t}`
      const from = Date.now()
      const p = spawn(process.execPath, [process.argv[1], s, h, '--take', t, ...pass], { stdio: ['ignore', 'pipe', 'pipe'] })
      for (const stream of [p.stdout, p.stderr]) {
        let rest = ''
        stream.on('data', (d) => {
          const lines = (rest + d).split('\n')
          rest = lines.pop()
          for (const line of lines) console.log(`${name}: ${line}`)
        })
      }
      p.on('close', (code) => {
        if (code !== 0) failed.push(name)
        console.log(`${name}: ${code === 0 ? 'filmed' : 'failed'} in ${Math.round((Date.now() - from) / 1000)} s`)
        resolve()
      })
    })
  const started = Date.now()
  await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
    while (queue.length) await one(queue.shift())
  }))
  console.log(`${failed.length ? `failed: ${failed.join(', ')}` : 'all filmed'} in ${Math.round((Date.now() - started) / 1000)} s`)
  process.exit(failed.length ? 1 : 0)
}
if (!LOOPS[scene] || !SHAPES[shape]) throw new Error(`usage: node scripts/film.mjs <${Object.keys(LOOPS).join('|')}> <portrait|landscape>, or all`)
const cdp = flag('cdp', 'http://127.0.0.1:9222')
const base = flag('base', 'http://localhost:4321')
const take = flag('take', '1')
const { width, height, scale } = SHAPES[shape]
const { starts, shortest, longest, fade } = LOOPS[scene]

/** The page's own clock, moved on by hand (`__step`): time, timers and frames. */
function clock() {
  const t0 = performance.now()
  const d0 = Date.now()
  let now = 0
  performance.now = () => t0 + now
  Date.now = () => d0 + Math.floor(now)
  const timers = new Map()
  let nextTimer = 1e6
  const add = (fn, ms, args, every) => {
    const id = nextTimer++
    timers.set(id, { at: now + Math.max(0, +ms || 0), fn, args, every })
    return id
  }
  window.setTimeout = (fn, ms, ...args) => add(fn, ms, args, 0)
  window.setInterval = (fn, ms, ...args) => add(fn, ms, args, Math.max(1, +ms || 0))
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id)
  let frames = new Map()
  let nextFrame = 1
  window.requestAnimationFrame = (cb) => {
    const id = nextFrame++
    frames.set(id, cb)
    return id
  }
  window.cancelAnimationFrame = (id) => void frames.delete(id)
  window.__step = (dt) => {
    const until = now + dt
    for (;;) {
      let first = null
      let firstId = 0
      for (const [id, t] of timers) if (t.at <= until && (!first || t.at < first.at)) [first, firstId] = [t, id]
      if (!first) break
      now = Math.max(now, first.at)
      if (first.every) first.at += first.every
      else timers.delete(firstId)
      if (typeof first.fn === 'function') first.fn(...first.args)
    }
    now = until
    const due = [...frames.values()]
    frames = new Map()
    for (const cb of due) cb(t0 + now)
  }
}

const run = (args, input) =>
  new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: [input ? 'pipe' : 'ignore', 'inherit', 'inherit'] })
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}`))))
    if (input) input(p.stdin)
  })

mkdirSync('films', { recursive: true })
const work = mkdtempSync(join('films', '.work-'))
const raw = join(work, 'raw.mp4')
const browser = await chromium.connectOverCDP(cdp)
try {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale })
  await context.addInitScript(clock)
  // The dev server's frame rate readout (shared/devFps.ts) is no part of the scene.
  await context.addInitScript(() => localStorage.setItem('games:dev-fps', 'off'))
  const page = await context.newPage()
  await page.goto(`${base}/film/${scene}/?take=${take}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  // Till the scene is up, the page's clock keeps to the real one: what it loads comes in real time, and a
  // scene that is clicked into (a Flash game's way past its title, flash/demos.ts) must find it there.
  for (let at = performance.now(); !(await page.evaluate(() => window.__booted === true)); at += 1000 / 60) {
    await page.evaluate(() => window.__step(1000 / 60))
    const ahead = at + 1000 / 60 - performance.now()
    if (ahead > 0) await new Promise((r) => setTimeout(r, ahead))
  }

  // Every frame that may be in the loop, nearly losslessly.
  const frames = Math.round((starts + longest + fade + 0.5) * 60)
  await run(['-f', 'image2pipe', '-framerate', '60', '-c:v', 'mjpeg', '-i', '-', '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'fast', '-crf', '8', '-pix_fmt', 'yuv420p', raw], async (stdin) => {
    for (let i = 0; i < frames; i++) {
      await page.evaluate(() => window.__step(1000 / 60))
      const jpg = await page.screenshot({ type: 'jpeg', quality: 95 })
      if (!stdin.write(jpg)) await new Promise((r) => stdin.once('drain', r))
    }
    stdin.end()
  })
  await context.close()
} finally {
  await browser.close()
}

// Where the loop starts and ends: the pair of frames least apart, and least moving, read small and grey.
const W = 108
const H = 234
const small = join(work, 'small.gray')
await run(['-i', raw, '-vf', `scale=${W}:${H},format=gray`, '-f', 'rawvideo', small])
const grey = readFileSync(small)
const size = W * H
const apart = (i, j) => {
  let sum = 0
  for (let k = 0; k < size; k++) sum += Math.abs(grey[i * size + k] - grey[j * size + k])
  return sum / size
}
const moving = (i) => (i > 0 ? apart(i, i - 1) : 0)
const last = grey.length / size - Math.ceil(fade * 60) - 1
let best = { score: Infinity, start: 0, end: 0 }
for (let a = 1; a < starts * 60; a += 3)
  for (let b = a + shortest * 60; b <= Math.min(last, a + longest * 60); b += 3) {
    const score = apart(a, b) + 2 * (moving(a) + moving(b))
    if (score < best.score) best = { score, start: a, end: b }
  }
console.log(`loop: ${(best.start / 60).toFixed(2)} s to ${(best.end / 60).toFixed(2)} s`)

// The loop starts `fade` s in (so its first frame is the scene's own) and ends with its last `fade` s
// going over into its first, which is where it starts again.
const out = `films/${scene}-${shape}-${take}`
mkdirSync(dirname(out), { recursive: true })
const F = fade.toFixed(3)
const S0 = (best.start / 60).toFixed(3)
const S1 = (best.start / 60 + fade).toFixed(3)
const E0 = (best.end / 60).toFixed(3)
const E1 = (best.end / 60 + fade).toFixed(3)
await run([
  '-i', raw,
  '-filter_complex',
  `[0]split=3[a][b][c];` +
    `[a]trim=start=${S1}:end=${E0},setpts=PTS-STARTPTS[body];` +
    `[b]trim=start=${E0}:end=${E1},setpts=PTS-STARTPTS[tail];` +
    `[c]trim=start=${S0}:end=${S1},setpts=PTS-STARTPTS[head];` +
    `[tail][head]blend=all_expr='A*(1-T/${F})+B*(T/${F})'[seam];` +
    `[body][seam]concat=n=2:v=1[v]`,
  '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${out}.mp4`,
])
await run(['-i', `${out}.mp4`, '-frames:v', '1', '-q:v', '3', `${out}.jpg`])
rmSync(work, { recursive: true, force: true })
console.log(`${out}.mp4, ${out}.jpg`)
