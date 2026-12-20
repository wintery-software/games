// The shell a Flash game is played in (src/flash/save.ts): a tiny SWF of our own, written here byte by byte,
// that loads the original game into _level1 untouched and lets the page reach into it through
// ExternalInterface: read and write any of its variables, list what an object holds, move a timeline to a
// frame. That is how a game that keeps nothing between visits gets its progress kept.
//
// It also stands between the game and its sounds, so music and effects are turned on and off apart. Ruffle gives
// each SWF version its own built-in objects, so the shell (version 8, for ExternalInterface) cannot reach the
// game's Sound; it loads a second SWF of the game's own version into _level2, the sounds' hook, which wraps
// Sound.prototype.start there before the game is loaded: a sound a script starts that is longer than
// MUSIC_LONGER_THAN_MS is music, kept as the shell's `shellSong` (with how it was started) and played only while
// the shell's `shellMusicOn`; any other only while `shellEffectsOn`. Only start is wrapped: Ruffle finds the sound
// that attachSound and stop(name) name in the library of the SWF whose code calls them.
//
// A Flash player runs at the root movie's size, frame rate and background, so each game has its own shell,
// written from its SWF's header: /flash/<id>/shell.swf, made by the dev server when asked for and by a build
// into dist/. The game's SWF comes from the `game` parameter the page loads the shell with.

import { readFileSync } from 'node:fs'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateSync } from 'node:zlib'

import { remadeOf } from './flash-remake.mjs'

const GAMES = fileURLToPath(new URL('../public/flash/', import.meta.url))

const bytes = (...b) => Buffer.from(b)
const u16 = (n) => {
  const b = Buffer.alloc(2)
  b.writeUInt16LE(n)
  return b
}
const s16 = (n) => {
  const b = Buffer.alloc(2)
  b.writeInt16LE(n)
  return b
}
const u32 = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n)
  return b
}
const text = (s) => Buffer.concat([Buffer.from(s, 'utf8'), bytes(0)])

// ---- AVM1, the ActionScript 2 machine: just the actions the shell uses.

const OP = {
  stop: 0x07,
  stopSounds: 0x09,
  not: 0x12,
  pop: 0x17,
  getVariable: 0x1c,
  setVariable: 0x1d,
  return: 0x3e,
  defineLocal: 0x3c,
  callFunction: 0x3d,
  newObject: 0x40,
  typeOf: 0x44,
  add: 0x47,
  equals: 0x49,
  greater: 0x67,
  getMember: 0x4e,
  setMember: 0x4f,
  callMethod: 0x52,
  enumerate: 0x55,
  storeRegister: 0x87,
  push: 0x96,
  jump: 0x99,
  getUrl: 0x9a,
  defineFunction: 0x9b,
  if: 0x9d,
}
const action = (code, body = Buffer.alloc(0)) => (code < 0x80 ? bytes(code) : Buffer.concat([bytes(code), u16(body.length), body]))
const op = (name) => action(OP[name])
const value = (v) => {
  if (v === null) return bytes(2)
  if (typeof v === 'boolean') return bytes(5, v ? 1 : 0)
  if (typeof v === 'number') return Buffer.concat([bytes(7), u32(v)])
  return Buffer.concat([bytes(0), text(v)])
}
const push = (...values) => action(OP.push, Buffer.concat(values.map(value)))
const register = (r) => action(OP.push, bytes(4, r))
const variable = (name) => Buffer.concat([push(name), op('getVariable')])
/** An anonymous function, left on the stack. */
const fn = (params, body) => {
  const code = Buffer.concat(body)
  return Buffer.concat([action(OP.defineFunction, Buffer.concat([text(''), u16(params.length), ...params.map(text), u16(code.length)])), code])
}
/** ExternalInterface.addCallback(name, null, function (params) { body }): the page calls it on the player. */
const callback = (name, params, body) =>
  Buffer.concat([fn(params, body), push(null, name, 3, 'EI'), op('getVariable'), push('addCallback'), op('callMethod'), op('pop')])
/** eval(p).method(arg): on the stack, the method's result. */
const callOn = (method, arg) => Buffer.concat([variable(arg), push(1, 'p'), op('getVariable'), op('getVariable'), push(method), op('callMethod')])

/** for (k in eval(p)) s += k + "\t" + typeof eval(p)[k] + "\n"; return s */
function keys() {
  const line = Buffer.concat([
    push('s'), variable('s'), register(0), op('add'), push('\t'), op('add'),
    register(1), register(0), op('getMember'), op('typeOf'), op('add'), push('\n'), op('add'), op('setVariable'),
  ])
  const next = Buffer.concat([action(OP.storeRegister, bytes(0)), push(null), op('equals')])
  const jumpL = 5
  const loopL = next.length + 5 + line.length + jumpL
  return Buffer.concat([
    push('s', ''), op('defineLocal'),
    variable('p'), op('getVariable'), action(OP.storeRegister, bytes(1)), op('enumerate'),
    next, action(OP.if, s16(line.length + jumpL)), line, action(OP.jump, s16(-loopL)),
    variable('s'), op('return'),
  ])
}

/** A variable, then its members: on the stack, its value. */
const get = (...path) => Buffer.concat([variable(path[0]), ...path.slice(1).map((m) => Buffer.concat([push(m), op('getMember')]))])
/** Code with labels: `{ label }` marks a place, `{ ifTo }` jumps there when the top of the stack is true, `{ jumpTo }` always. */
function code(...items) {
  const flat = items.flat()
  const size = (x) => (Buffer.isBuffer(x) ? x.length : x.label ? 0 : 5)
  const at = {}
  let n = 0
  for (const x of flat) {
    if (x.label) at[x.label] = n
    n += size(x)
  }
  n = 0
  return Buffer.concat(
    flat.map((x) => {
      n += size(x)
      if (Buffer.isBuffer(x) || x.label) return Buffer.isBuffer(x) ? x : Buffer.alloc(0)
      return action(x.ifTo ? OP.if : OP.jump, s16(at[x.ifTo ?? x.jumpTo] - n))
    }),
  )
}
/** this.shellStart.apply(this, arguments), returned. */
const startIt = [get('arguments'), get('this'), push(2), get('this', 'shellStart'), push('apply'), op('callMethod'), op('return')]

/** A sound a script starts that is longer than this is music (ms). */
export const MUSIC_LONGER_THAN_MS = 15000

// The sounds' hook, in the game's own version: Sound.prototype.start wrapped.
const HOOK = code(
  // ASSetPropFlags(Sound.prototype, "start", 0, 7): its start made writable
  push(7, 0, 'start'), get('Sound', 'prototype'), push(4, 'ASSetPropFlags'), op('callFunction'), op('pop'),
  get('Sound', 'prototype'), push('shellStart'), get('Sound', 'prototype', 'start'), op('setMember'),
  get('Sound', 'prototype'), push('start'),
  fn([], [code(
    // if (this.getDuration() > MUSIC_LONGER_THAN_MS) { the song, kept; played while the music is on }
    push(0), get('this'), push('getDuration'), op('callMethod'), push(MUSIC_LONGER_THAN_MS), op('greater'), op('not'), { ifTo: 'effect' },
    get('_level0'), push('shellSong'), get('this'), op('setMember'),
    get('_level0'), push('shellSongArgs'), get('arguments'), op('setMember'),
    get('_level0', 'shellMusicOn'), { ifTo: 'play' }, op('return'),
    // else played while the effects are on
    { label: 'effect' },
    get('_level0', 'shellEffectsOn'), { ifTo: 'play' }, op('return'),
    { label: 'play' },
    startIt,
  )]),
  op('setMember'),
  op('stop'),
  bytes(0),
)

/** The shell's one frame, for the game whose sounds' hook is at `hookUrl`. Paths are as eval takes them: `_level1.lv`. */
const codeOf = (hookUrl) => Buffer.concat([
  push('EI', 'flash'), op('getVariable'), push('external'), op('getMember'), push('ExternalInterface'), op('getMember'), op('setVariable'),
  // shellGet(p): eval(p), a plain value (an object comes out as null)
  callback('shellGet', ['p'], [variable('p'), op('getVariable'), op('return')]),
  // shellSet(p, x): set(p, x)
  callback('shellSet', ['p', 'x'], [variable('p'), variable('x'), op('setVariable')]),
  // shellObject(p): set(p, new Object())
  callback('shellObject', ['p'], [variable('p'), push(0, 'Object'), op('newObject'), op('setVariable')]),
  // shellKeys(p): what eval(p) holds, a line each: its name, a tab, its type
  callback('shellKeys', ['p'], [keys()]),
  // shellGoto(p, f): eval(p).gotoAndStop(f)
  callback('shellGoto', ['p', 'f'], [callOn('gotoAndStop', 'f'), op('pop')]),
  // shellPlay(p, f): eval(p).gotoAndPlay(f)
  callback('shellPlay', ['p', 'f'], [callOn('gotoAndPlay', 'f'), op('pop')]),
  // Which sounds play, kept on the shell's timeline for the hook: music and effects, both on at first.
  push('shellMusicOn', true), op('setVariable'), push('shellEffectsOn', true), op('setVariable'),
  // shellSounds(m, e): which kinds of sound play from now on
  callback('shellSounds', ['m', 'e'], [get('_level0'), push('shellMusicOn'), get('m'), op('setMember'), get('_level0'), push('shellEffectsOn'), get('e'), op('setMember')]),
  // shellStopSounds(): stopAllSounds(), all that plays now
  callback('shellStopSounds', [], [op('stopSounds')]),
  // shellReplay(): the song started again as it was, if there is one
  callback('shellReplay', [], [code(
    get('_level0', 'shellSong'), op('not'), { ifTo: 'none' },
    get('_level0', 'shellSongArgs'), get('_level0', 'shellSong'), push(2), get('_level0', 'shellSong', 'shellStart'), push('apply'), op('callMethod'), op('pop'),
    { label: 'none' },
  )]),
  // loadMovieNum(hookUrl, 2), before the game
  push(hookUrl, '_level2'), action(OP.getUrl, bytes(0)),
  // loadMovieNum(game, 1)
  variable('game'), push('_level1'), action(OP.getUrl, bytes(0)),
  op('stop'),
  bytes(0),
])

// ---- The SWF around it.

const tag = (type, body) =>
  body.length < 63 ? Buffer.concat([u16((type << 6) | body.length), body]) : Buffer.concat([u16((type << 6) | 63), u32(body.length), body])

function rect(w, h) {
  const sides = [0, w * 20, 0, h * 20]
  const bits = Math.max(...sides.map((x) => x.toString(2).length)) + 1
  const all = bits.toString(2).padStart(5, '0') + sides.map((x) => x.toString(2).padStart(bits, '0')).join('')
  return Buffer.from(all.padEnd(Math.ceil(all.length / 8) * 8, '0').match(/.{8}/g).map((b) => parseInt(b, 2)))
}

/** A SWF's version and stage: its size (px), frame rate and background colour, from its header. */
export function stageOf(swf) {
  const kind = swf.subarray(0, 3).toString()
  if (kind !== 'FWS' && kind !== 'CWS') throw new Error(`not a SWF this reads (${kind})`)
  const version = swf[3]
  const body = kind === 'CWS' ? inflateSync(swf.subarray(8)) : swf.subarray(8)
  const bits = body[0] >> 3
  const side = (i) => {
    let n = 0
    for (let k = 0; k < bits; k++) {
      const p = 5 + i * bits + k
      n = n * 2 + ((body[p >> 3] >> (7 - (p & 7))) & 1)
    }
    return n
  }
  const width = (side(1) - side(0)) / 20
  const height = (side(3) - side(2)) / 20
  let at = Math.ceil((5 + 4 * bits) / 8)
  const frameRate = body.readUInt16LE(at) / 256
  at += 4
  let background = [255, 255, 255]
  while (at < body.length) {
    const head = body.readUInt16LE(at)
    at += 2
    const type = head >> 6
    let length = head & 63
    if (length === 63) {
      length = body.readUInt32LE(at)
      at += 4
    }
    if (type === 9) {
      background = [...body.subarray(at, at + 3)]
      break
    }
    if (type === 0 || type === 1) break
    at += length
  }
  return { version, width, height, frameRate, background }
}

/** The shell for the game `id` on this stage: an ActionScript 2 SWF (version 8, for ExternalInterface). */
export function shellOf(id, { width, height, frameRate, background }) {
  const code = codeOf(`/flash/${id}/sounds.swf`)
  const body = Buffer.concat([rect(width, height), u16(Math.round(frameRate * 256)), u16(1), tag(69, u32(0)), tag(9, Buffer.from(background)), tag(12, code), tag(1, Buffer.alloc(0)), tag(0, Buffer.alloc(0))])
  return Buffer.concat([Buffer.from('FWS'), bytes(8), u32(8 + body.length), body])
}

/** The sounds' hook for a game of this SWF version (see the top of this file). */
export function hookOf({ version, frameRate }) {
  const body = Buffer.concat([rect(1, 1), u16(Math.round(frameRate * 256)), u16(1), tag(12, HOOK), tag(1, Buffer.alloc(0)), tag(0, Buffer.alloc(0))])
  return Buffer.concat([Buffer.from('FWS'), bytes(version), u32(8 + body.length), body])
}

/** The games remade (games.json `encoding` or `keyChange`, flash-remake.mjs), by id: what each says of it. */
const REMADE = Object.fromEntries(
  JSON.parse(readFileSync(new URL('../src/flash/games.json', import.meta.url), 'utf8'))
    .games.filter((g) => g.encoding || g.keyChange)
    .map((g) => [g.id, { encoding: g.encoding, keyChange: g.keyChange }]),
)
/** A game's SWF as it is played: the original, or remade (flash-remake.mjs). */
const gameFor = (id) => {
  const swf = readFileSync(join(GAMES, `${id}.swf`))
  return REMADE[id] ? remadeOf(swf, REMADE[id]) : swf
}
const stageFor = (id) => stageOf(gameFor(id))
const SWF_URL = /^\/flash\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(shell|sounds|game)\.swf$/
/** What is served at /flash/<id>/<file>.swf: the game itself only for a game remade (the others' is /flash/<id>.swf). */
const MADE = {
  shell: (id) => shellOf(id, stageFor(id)),
  sounds: (id) => hookOf(stageFor(id)),
  game: (id) => {
    if (!REMADE[id]) throw new Error(`${id} is played as it is`)
    return gameFor(id)
  },
}

/** The Astro integration: each game's shell and sounds' hook at /flash/<id>/shell.swf and sounds.swf, on the dev server and in the build. */
export function flashShell() {
  return {
    name: 'flash-shell',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use((req, res, next) => {
          const [, id, file] = (req.url ?? '').split('?')[0].match(SWF_URL) ?? []
          if (!id) return next()
          try {
            const swf = MADE[file](id)
            res.setHeader('Content-Type', 'application/x-shockwave-flash')
            res.end(swf)
          } catch {
            res.statusCode = 404
            res.end()
          }
        })
      },
      'astro:build:done': async ({ dir }) => {
        for (const file of await readdir(GAMES)) {
          if (!file.endsWith('.swf')) continue
          const id = file.slice(0, -'.swf'.length)
          const to = join(fileURLToPath(dir), 'flash', id)
          await mkdir(to, { recursive: true })
          for (const [file, made] of Object.entries(MADE)) if (file !== 'game' || REMADE[id]) await writeFile(join(to, `${file}.swf`), made(id))
        }
      },
    },
  }
}
