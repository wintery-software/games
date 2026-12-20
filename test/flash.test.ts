// The Flash games' list (src/flash/games.json): it keeps to its schema, the schema names exactly the keys and
// actions the code has, each game gives the stick's four ways a key each or none of them, every game has its SWF
// and its tile's picture, and the shell it is played in takes the game's stage, where no game loads a movie over
// itself; each series has its picture and games, and an id no game has; and a game with an encoding is remade
// with its text in UTF-8, the same game otherwise, as is every such game with text that is not plain ASCII; and what a
// game's key change buttons are there, and tell the shell as it is played.

import { existsSync, readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

import { describe, expect, test } from 'vitest'

import { GAMES, KEYS, ROOM, SERIES } from '@/flash/games'
import { KEY_CHANGE_PATH } from '@/flash/shell'
import { BUTTON_ACTIONS, WAYS } from '@/shared/pad'
import { foreignTextOf, remadeOf } from '../scripts/flash-remake.mjs'
import { hookOf, shellOf, stageOf } from '../scripts/flash-shell.mjs'
import { settingsAjv } from '../scripts/settings.mjs'

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const schema = read('../src/flash/games.schema.json')
const list = read('../src/flash/games.json')

describe('the Flash games', () => {
  test('the list keeps to its schema', () => {
    const valid = settingsAjv().compile(schema)
    expect(valid(list), JSON.stringify(valid.errors)).toBe(true)
  })

  test('the schema names the keys and actions the code has', () => {
    expect([...schema.$defs.key.enum].sort()).toEqual(Object.keys(KEYS).sort())
    expect([...schema.properties.games.items.properties.keys.additionalProperties.enum].sort()).toEqual([...WAYS, ...BUTTON_ACTIONS].sort())
  })

  test("each gives the stick's four ways a key each, or none of them (no stick)", () => {
    for (const g of list.games) {
      const actions = Object.values<string>(g.keys)
      const ways = WAYS.map((w) => actions.filter((a) => a === w).length)
      expect(ways.every((n) => n === 1) || ways.every((n) => n === 0), `${g.id} ${ways}`).toBe(true)
    }
  })

  test('each series has its picture and its games, an id of its own, and the room lists it once', () => {
    const ids = new Set(GAMES.map((g) => g.id))
    for (const s of SERIES) {
      expect(ids.has(s.id), s.id).toBe(false)
      expect(s.games.length, s.id).toBeGreaterThan(0)
      expect(existsSync(new URL(`../public/icons/games/flash/${s.id}.png`, import.meta.url)), s.id).toBe(true)
      expect(ROOM.filter((item) => item === s), s.id).toHaveLength(1)
    }
    expect(new Set(SERIES.map((s) => s.id)).size).toBe(SERIES.length)
    for (const g of GAMES) if (g.series) expect(SERIES.some((s) => s.id === g.series), g.id).toBe(true)
  })

  test('each has its own id, its SWF and its picture', () => {
    expect(new Set(GAMES.map((g) => g.id)).size).toBe(GAMES.length)
    for (const g of GAMES) {
      expect(existsSync(new URL(`../public/flash/${g.id}.swf`, import.meta.url)), g.id).toBe(true)
      expect(existsSync(new URL(`../public/icons/games/flash/${g.id}.png`, import.meta.url)), g.id).toBe(true)
    }
  })

  test("each game's shell has the game's stage, its sounds' hook the game's version, and the list says its size", () => {
    for (const g of GAMES) {
      const stage = stageOf(readFileSync(new URL(`../public/flash/${g.id}.swf`, import.meta.url)))
      expect([stage.width, stage.height], g.id).toEqual([g.width, g.height])
      expect(stageOf(shellOf(g.id, stage)), g.id).toEqual({ ...stage, version: 8 })
      expect(stageOf(hookOf(stage)).version, g.id).toBe(stage.version)
    }
  })

  // The shell holds the game in _level1: a movie loaded there (as 过关斩将 II's news was, its target since moved to
  // _level9 in its SWF) puts the game out.
  test('no game loads a movie into _level1, where the shell holds the game', () => {
    for (const g of GAMES) {
      const swf = readFileSync(new URL(`../public/flash/${g.id}.swf`, import.meta.url))
      const kind = swf.subarray(0, 3).toString()
      expect(['FWS', 'CWS'], g.id).toContain(kind)
      const body = kind === 'CWS' ? inflateSync(swf.subarray(8)) : swf.subarray(8)
      expect(body.includes(Buffer.from('_level1\0')), g.id).toBe(false)
    }
  })

  // Ruffle hears no key of the number pad, which 闪客快打2 played with by default (0 to 3): its SWF sets Z, X, C and V
  // in their place, as games.json lists them.
  test('闪客快打2 is played with Z, X, C and V, not the number pad', () => {
    const swf = readFileSync(new URL('../public/flash/crazy-flasher-2.swf', import.meta.url))
    const body = inflateSync(swf.subarray(8))
    const sets = (name: string, keyCode: number) => body.includes(Buffer.concat([Buffer.from(`_root:${name}\0`), Buffer.from([7, keyCode, 0, 0, 0])]))
    for (const [name, numpad, letter] of [['gunkey', 96, 86], ['hitkey', 97, 90], ['jumpkey', 98, 88], ['bloodkey', 99, 67]] as const) {
      expect(sets(name, numpad), name).toBe(false)
      expect(sets(name, letter), name).toBe(true)
    }
  })

  // A game of version 5 or earlier keeps its text in the encoding it was made in, which Ruffle reads as Western:
  // one with any text that is not plain ASCII lists its encoding (GBK, for the Chinese ones), and is remade in UTF-8.
  test('a game of version 5 or earlier with text that is not plain ASCII lists its encoding', () => {
    for (const g of GAMES) {
      const foreign = foreignTextOf(readFileSync(new URL(`../public/flash/${g.id}.swf`, import.meta.url)))
      if (foreign.length) expect(g.encoding, `${g.id}: ${foreign.slice(0, 3).join(' | ')}`).toBeDefined()
    }
  })

  // A game's key change buttons (`keyChange`) are buttons in its SWF, and as it is played each tells the shell.
  test("a game's key change buttons are in its SWF, and tell the shell", () => {
    for (const g of GAMES.filter((g) => g.keyChange)) {
      const swf = readFileSync(new URL(`../public/flash/${g.id}.swf`, import.meta.url))
      const buttons = buttonsOf(swf)
      for (const id of g.keyChange!) expect(buttons.has(id), `${g.id}: button ${id}`).toBe(true)
      const made = buttonsOf(remadeOf(swf, g))
      for (const id of g.keyChange!) expect(made.get(id)!.includes(Buffer.from(KEY_CHANGE_PATH)), `${g.id}: button ${id}`).toBe(true)
    }
  })

  // A game listed with an encoding (version 5 or earlier) is remade as version 6, its text in UTF-8: its tags the
  // same, in number and kind, and its scripts' text readable, as 过关斩将 II's 中文 and 设置.
  test('a game with an encoding is remade with its text in UTF-8', () => {
    const encoded = GAMES.filter((g) => g.encoding)
    expect(encoded.length).toBeGreaterThan(0)
    for (const g of encoded) {
      const swf = readFileSync(new URL(`../public/flash/${g.id}.swf`, import.meta.url))
      expect(swf[3], g.id).toBeLessThanOrEqual(5)
      const made = remadeOf(swf, { encoding: g.encoding })
      expect(made[3], g.id).toBe(6)
      expect(stageOf(made), g.id).toEqual({ ...stageOf(swf), version: 6 })
      expect(tagsOf(made), g.id).toEqual(tagsOf(swf))
    }
    const made = inflateSync(remadeOf(readFileSync(new URL('../public/flash/xiao-xiao-9.swf', import.meta.url)), { encoding: 'gbk' }).subarray(8))
    for (const text of ['中文', '设置', '宋体']) expect(made.includes(Buffer.from(text)), text).toBe(true)
  })
})

/** How many tags of each kind a SWF has, in its sprites too. */
function tagsOf(swf: Buffer) {
  const body = swf[0] === 0x43 ? inflateSync(swf.subarray(8)) : swf.subarray(8)
  const counts: Record<number, number> = {}
  const walk = (b: Buffer, at: number) => {
    while (at < b.length) {
      const head = b.readUInt16LE(at)
      at += 2
      const type = head >> 6
      let length = head & 63
      if (length === 63) {
        length = b.readUInt32LE(at)
        at += 4
      }
      counts[type] = (counts[type] ?? 0) + 1
      if (type === 39) walk(b.subarray(at + 4, at + length), 0)
      if (type === 0) return
      at += length
    }
  }
  walk(body, Math.ceil((5 + 4 * (body[0] >> 3)) / 8) + 4)
  return counts
}

/** Each button of a SWF (DefineButton, DefineButton2), by id: its body. */
function buttonsOf(swf: Buffer) {
  const body = swf[0] === 0x43 ? inflateSync(swf.subarray(8)) : swf.subarray(8)
  const buttons = new Map<number, Buffer>()
  const walk = (b: Buffer, at: number) => {
    while (at < b.length) {
      const head = b.readUInt16LE(at)
      at += 2
      const type = head >> 6
      let length = head & 63
      if (length === 63) {
        length = b.readUInt32LE(at)
        at += 4
      }
      if (type === 39) walk(b.subarray(at + 4, at + length), 0)
      if (type === 7 || type === 34) buttons.set(b.readUInt16LE(at), b.subarray(at, at + length))
      if (type === 0) return
      at += length
    }
  }
  walk(body, Math.ceil((5 + 4 * (body[0] >> 3)) / 8) + 4)
  return buttons
}
