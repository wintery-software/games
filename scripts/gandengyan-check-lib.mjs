// What the checks of gan deng yan run on (gandengyan-check-cards.mjs, gandengyan-check-game.mjs): a page of a running
// site in a real browser, with the table's room, its sounds and its pictures' times within reach.
//
//   BASE     the site (http://localhost:4430), with the dev panel on (PUBLIC_DEV_PANEL_ENABLED=1)
//   CDP      a Chrome to attach to, if one is wanted (none: Playwright's own Chromium is started, on the graphics card)
//   DISPLAY  where that Chromium draws: an X server of its own (Xvfb :93), never a window on the desktop; through Mesa's
//            Direct3D 12 driver in WSL, so on the PC's own graphics card
//   BROWSER  webkit: Playwright's own WebKit instead, the nearest there is to an iPhone's
//   OUT      where the films, the strips and the report go (node_modules/.cache/gandengyan-check)

import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
export const BASE = process.env.BASE ?? 'http://localhost:4430'
export const OUT = process.env.OUT ?? `${ROOT}node_modules/.cache/gandengyan-check`
export const isWebKit = process.env.BROWSER === 'webkit'
mkdirSync(OUT, { recursive: true })

// [w, h, dpr, touch]
export const VIEWS = { up: [393, 852, 3, true], side: [852, 393, 3, true], desk: [1440, 900, 2, false] }
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** `--name a,b` as a list; `--name` alone as true. */
export const arg = (name, or) => {
  const i = process.argv.indexOf(`--${name}`)
  if (i < 0) return or
  const v = process.argv[i + 1]
  return v === undefined || v.startsWith('--') ? true : v.split(',')
}

/** A module of the game's own, as the page has it. */
export async function game(path) {
  const { outputFiles } = await build({ entryPoints: [`${ROOT}src/cards/gandengyan/${path}`], bundle: true, write: false, format: 'esm', platform: 'node', alias: { '@': `${ROOT}src` }, logLevel: 'error' })
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
}

/** In the page, before anything of it runs: nothing is heard from the computer, and every sound started is written down. */
function listen() {
  const log = (window.__sounds = [])
  const urls = new WeakMap()
  const names = new WeakMap()
  const read = Response.prototype.arrayBuffer
  Response.prototype.arrayBuffer = async function () {
    const b = await read.call(this)
    urls.set(b, this.url.split('/sounds/')[1] ?? '')
    return b
  }
  // (A clip is decoded from a copy: what is copied keeps its name.)
  const slice = ArrayBuffer.prototype.slice
  ArrayBuffer.prototype.slice = function (...x) {
    const b = slice.apply(this, x)
    if (urls.has(this)) urls.set(b, urls.get(this))
    return b
  }
  const P = (window.BaseAudioContext ?? window.AudioContext).prototype
  const decode = P.decodeAudioData
  P.decodeAudioData = function (b, ...x) {
    const url = urls.get(b)
    return decode.call(this, b, ...x).then((d) => {
      names.set(d, url)
      return d
    })
  }
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (at = 0, ...x) {
    const now = this.context.currentTime
    if (this.buffer?.length > 10) {
      const s = { name: names.get(this.buffer) ?? 'made', at: performance.now() + Math.max(0, at - now) * 1000, ms: (this.buffer.duration / this.playbackRate.value) * 1000, cut: false }
      log.push(s)
      const stop = this.stop.bind(this)
      this.stop = (...y) => {
        s.cut = true
        stop(...y)
      }
    }
    return start.call(this, at, ...x)
  }
  // (Muted: whoever sits by the computer may be asleep.)
  const out = Object.getOwnPropertyDescriptor(P, 'destination').get
  const quiet = new WeakMap()
  Object.defineProperty(P, 'destination', {
    get() {
      if (this instanceof OfflineAudioContext) return out.call(this)
      if (!quiet.has(this)) {
        const g = this.createGain()
        g.gain.value = 0
        g.connect(out.call(this))
        quiet.set(this, g)
      }
      return quiet.get(this)
    },
  })
}

/** In the page: the room of a table as it is made (through React's own tree), each act's effect as it starts, and each picture's time. */
function watch() {
  window.__acts = []
  window.__gaps = []
  const rooms = new WeakSet()
  const find = () => {
    for (const el of document.querySelectorAll('canvas[aria-label="干瞪眼牌桌"]')) {
      const key = Object.keys(el).find((k) => k.startsWith('__reactFiber'))
      for (let f = el[key]; f; f = f.return)
        for (let h = f.memoizedState; h && typeof h === 'object' && 'next' in h; h = h.next) {
          const v = h.memoizedState?.current
          if (v && typeof v === 'object' && v.deck && v.handLayout && v.fx) return v
        }
    }
  }
  let last = 0
  const tick = (now) => {
    if (last) window.__gaps.push([now, now - last])
    last = now
    const r = find()
    if (r && !rooms.has(r)) {
      rooms.add(r)
      window.__room = r
      const play = r.play.bind(r)
      r.play = (e) => {
        window.__acts.push({ at: performance.now(), kinds: e.map((x) => x.kind).join(' '), skills: [...new Set(e.map((x) => x.note?.skill).filter(Boolean))] })
        play(e)
      }
      const start = r.fx.start.bind(r.fx)
      r.fx.start = (stage, t0) => {
        const { skill, from, first, end, vfx } = stage.look
        const k = r.timeScale ?? 1
        const on = performance.now() + (t0 - r.now()) / k
        window.__acts.push({ skill, kind: vfx.kind, from: on + from / k, first: on + first / k, end: on + end / k })
        start(stage, t0)
      }
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

/** A page of its own, signed in. `errors`: whatever the page complained of. */
export async function open(view) {
  const { chromium, webkit } = createRequire(`${ROOT}package.json`)('playwright-core')
  const browser = isWebKit
    ? await webkit.launch({ headless: !process.env.HEADED })
    : process.env.CDP
      ? await chromium.connectOverCDP(process.env.CDP)
      : await chromium.launch({
          headless: false,
          args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--ozone-platform=x11', '--mute-audio'],
          env: { ...process.env, DISPLAY: process.env.DISPLAY_FOR_TESTS ?? ':93', WAYLAND_DISPLAY: '', GALLIUM_DRIVER: 'd3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA' },
        })
  const [width, height, deviceScaleFactor, touch] = VIEWS[view]
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: touch, isMobile: touch, colorScheme: 'dark' })
  const r = await ctx.request.post(`${BASE}/api/auth/dev`, { data: { name: `t${Date.now().toString(36)}` }, headers: { origin: BASE } })
  if (!r.ok()) throw new Error(`no sign-in: ${r.status()}`)
  await ctx.route('https://media.wintery.io/**', (x) => x.abort())
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 400)))
  // (WebKit counts a WebGL context given back till its memory is freed, and says so as it frees the oldest: none in use is lost.)
  const given = /too many active WebGL contexts|loseContext: context already lost/
  page.on('console', (m) => m.type() === 'error' && !/media\.wintery\.io|ERR_FAILED|due to access control/.test(m.text() + m.location().url) && !(isWebKit && given.test(m.text())) && errors.push(m.text().slice(0, 300)))
  page.on('crash', () => errors.push('the page crashed'))
  await page.addInitScript(listen)
  await page.addInitScript(watch)
  return {
    page,
    ctx,
    errors,
    done: async () => {
      await ctx.close()
      await browser.close()
    },
  }
}

/** The card that draws the page; an error for a page drawn without one. */
export async function graphicsOf(page) {
  const name = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const x = gl.getExtension('WEBGL_debug_renderer_info')
    return gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  })
  if (/swiftshader|llvmpipe|basic render/i.test(name)) throw new Error(`drawn without a graphics card: ${name}`)
  return name
}

/** How long the pictures took between two times of the page's: their median, the 99th of a hundred and the longest (ms). */
export const paceOf = (page, from, to) =>
  page.evaluate(
    ([from, to]) => {
      const s = __gaps.filter(([t]) => t > from && t < to).map((g) => g[1]).sort((a, b) => a - b)
      return { median: +s[s.length >> 1]?.toFixed(1), p99: +s[Math.floor(s.length * 0.99)]?.toFixed(1), longest: +s.at(-1)?.toFixed(1) }
    },
    [from, to],
  )

/** Films `box` of the page till `stop()`, which writes OUT/<name>.mp4 and a strip of `n` of its pictures, OUT/<name>.png. (Chrome only.) */
export async function filmed(page, ctx, box, name) {
  const cdp = await ctx.newCDPSession(page)
  const shots = []
  cdp.on('Page.screencastFrame', (f) => {
    shots.push([f.metadata.timestamp, f.data])
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 2 })
  return async (n = 24) => {
    await cdp.send('Page.stopScreencast')
    const dir = `${OUT}/${name}`
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
    const list = shots.map(([t, d], i) => {
      const f = `${String(i).padStart(5, '0')}.jpg`
      writeFileSync(`${dir}/${f}`, Buffer.from(d, 'base64'))
      return `file '${f}'\nduration ${((shots[i + 1]?.[0] ?? t + 0.1) - t).toFixed(4)}`
    })
    writeFileSync(`${dir}/list.txt`, list.join('\n'))
    const run = (cmd, ...a) => execFileSync(cmd, a, { cwd: dir }).toString().trim()
    const k = Number(run('ffprobe', '-v', 'error', '-show_entries', 'stream=width', '-of', 'csv=p=0', '00000.jpg')) / page.viewportSize().width
    const crop = [box.width, box.height, box.x, box.y].map((v) => Math.floor((v * k) / 2) * 2).join(':')
    const long = shots.at(-1)[0] - shots[0][0]
    run('ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-i', 'list.txt', '-vf', `crop=${crop},fps=30`, '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `../${name}.mp4`)
    const cols = box.width > box.height ? 6 : 8
    run('ffmpeg', '-v', 'error', '-y', '-i', `../${name}.mp4`, '-vf', `fps=${(n / long).toFixed(5)},scale=${box.width > box.height ? 480 : 320}:-2,tile=${cols}x${Math.ceil(n / cols)}`, '-frames:v', '1', `../${name}.png`)
    rmSync(dir, { recursive: true, force: true })
    return { film: `${OUT}/${name}.mp4`, strip: `${OUT}/${name}.png` }
  }
}
