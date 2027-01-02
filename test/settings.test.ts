// The settings files (src/settings, see src/shared/tunable.ts): their schemas say exactly what the code's knobs
// do, every file keeps to its schema, and the schemas refuse anything else. `npm run build` runs this first:
// a fault here fails the build. After changing a knob, write the schemas again with
// `UPDATE_SETTINGS_SCHEMAS=1 npx vitest run test/settings.test.ts`.

import { EventEmitter } from 'node:events'
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, test } from 'vitest'

import { blackjackTuning } from '@/cards/blackjack/tuning'
import { chipmerchantTuning } from '@/cards/chipmerchant/tuning'
import { doudizhuTuning } from '@/cards/doudizhu/tuning'
import { anycubeTuning } from '@/puzzles/anycube/tuning'
import { gandengyanTuning } from '@/cards/gandengyan/tuning'
import { RENDERING_KEYS, RIG_KEYS, renderingTuning } from '@/shared/rendering'
import { billiardsTuning } from '@/billiards/tuning'
import { type Knob, type Tunable, schemaFor, tunable } from '@/shared/tunable'
import { SETTINGS_DIR, checkSettings, settings, settingsAjv } from '../scripts/settings.mjs'

const ALL: Tunable[] = [renderingTuning, billiardsTuning, blackjackTuning, doudizhuTuning, anycubeTuning, gandengyanTuning, chipmerchantTuning]
const GAMES: Tunable[] = [billiardsTuning, blackjackTuning, doudizhuTuning, anycubeTuning, gandengyanTuning, chipmerchantTuning]
const read = (dir: string, file: string) => JSON.parse(readFileSync(join(dir, file), 'utf8'))
const validator = (t: Tunable) => settingsAjv().compile(read(SETTINGS_DIR, `${t.name}.schema.json`))
const full = (t: Tunable) => ({ $schema: `./${t.name}.schema.json`, ...t.defaults })

describe('the knobs', () => {
  test('each has a label, a group, a range, a step, and its default within the range, a whole number of steps from zero', () => {
    for (const t of ALL) {
      for (const [k, knob] of Object.entries<Knob>(t.knobs)) {
        expect(knob.label, k).toMatch(/\S/)
        expect(knob.group, k).toMatch(/\S/)
        expect(Number.isFinite(knob.min) && Number.isFinite(knob.max) && knob.min < knob.max, k).toBe(true)
        expect(knob.step > 0 && knob.step <= knob.max - knob.min, k).toBe(true)
        expect(knob.value >= knob.min && knob.value <= knob.max, `${t.name}.${k} = ${knob.value}`).toBe(true)
        const steps = knob.value / knob.step
        expect(Math.abs(steps - Math.round(steps)) < 1e-6, `${t.name}.${k} = ${knob.value}, step ${knob.step}`).toBe(true)
      }
    }
  })

  test('no key is both shared and a game’s own, and every game has the whole rig', () => {
    for (const t of GAMES) {
      const keys = Object.keys(t.knobs)
      for (const k of RENDERING_KEYS) expect(keys, `${t.name} has ${k}, the shared rendering settings'`).not.toContain(k)
      for (const k of RIG_KEYS) expect(keys, `${t.name} lacks ${k}`).toContain(k)
    }
    expect(Object.keys(renderingTuning.knobs)).toEqual(RENDERING_KEYS)
  })
})

describe('the files', () => {
  test('every file has its settings and its schema, and nothing else is in the folder', () => {
    const want = ALL.flatMap((t) => [`${t.name}.json`, `${t.name}.schema.json`]).sort()
    expect(readdirSync(SETTINGS_DIR).sort()).toEqual(want)
  })

  test('each schema is the one its knobs make', () => {
    for (const t of ALL) {
      const want = schemaFor(t)
      if (process.env.UPDATE_SETTINGS_SCHEMAS) writeFileSync(join(SETTINGS_DIR, `${t.name}.schema.json`), `${JSON.stringify(want, null, 2)}\n`)
      expect(read(SETTINGS_DIR, `${t.name}.schema.json`), `src/settings/${t.name}.schema.json: write it again (see the top of this file)`).toEqual(want)
    }
  })

  test('each file keeps to its schema, and sets only what differs from the default', () => {
    expect(() => checkSettings()).not.toThrow()
    for (const t of ALL) {
      const data = read(SETTINGS_DIR, `${t.name}.json`)
      const validate = validator(t)
      expect(validate(data), JSON.stringify(validate.errors)).toBe(true)
      for (const [k, v] of Object.entries(data)) if (k !== '$schema') expect(v, `${t.name}.${k} is its default`).not.toBe(t.defaults[k])
    }
  })

  test('the game is played with the file over the defaults', () => {
    for (const t of ALL) {
      const data = read(SETTINGS_DIR, `${t.name}.json`)
      for (const k of Object.keys(t.knobs)) expect(t.saved[k], `${t.name}.${k}`).toBe(k in data ? data[k] : t.defaults[k])
    }
  })
})

describe('the schemas refuse', () => {
  const t = blackjackTuning
  const ok = full(t)
  const knob = t.knobs.fov

  test('every setting at its default, and an empty file, as they are', () => {
    const validate = validator(t)
    expect(validate(ok), JSON.stringify(validate.errors)).toBe(true)
    expect(validate({ $schema: './blackjack.schema.json' })).toBe(true)
  })

  test.each([
    ['a key no knob has', { ...ok, brightness: 1 }],
    ['a misspelt key', { ...ok, Fov: 40 }],
    ['a number as a string', { ...ok, fov: '40' }],
    ['null', { ...ok, fov: null }],
    ['true', { ...ok, fov: true }],
    ['an object', { ...ok, fov: { value: 40 } }],
    ['an array', { ...ok, fov: [40] }],
    ['under the least', { ...ok, fov: knob.min - knob.step }],
    ['over the most', { ...ok, fov: knob.max + knob.step }],
    ['between steps', { ...ok, fov: knob.min + knob.step / 2 }],
    ['between steps, finer', { ...ok, shadowBias: -0.000085 }],
    ['no $schema', Object.fromEntries(Object.entries(ok).filter(([k]) => k !== '$schema'))],
    ['another file’s $schema', { ...ok, $schema: './rendering.schema.json' }],
    ['the shared rendering setting in a game’s file', { ...ok, exposure: 0.8 }],
    ['an array for the file', [ok]],
    ['a number for the file', 1],
  ])('%s', (_, data) => {
    expect(validator(t)(data)).toBe(false)
  })
})

describe('tunable', () => {
  const knobs = {
    a: { group: 'g', label: 'a', value: 1, min: 0, max: 10, step: 1 },
    b: { group: 'g', label: 'b', value: 2, min: 0, max: 10, step: 1 },
  }

  test('takes the file over the defaults, and nothing that is not a knob', () => {
    const t = tunable('x', 'x', knobs, { $schema: './x.schema.json', a: 5, c: 9 })
    expect(t.defaults).toEqual({ a: 1, b: 2 })
    expect(t.saved).toEqual({ a: 5, b: 2 })
    expect(t.values).toEqual({ a: 5, b: 2 })
  })

  test('changes as it runs, and tells whoever listens', () => {
    const t = tunable('x', 'x', knobs, {})
    const heard: string[] = []
    const off = t.on((k) => heard.push(k))
    t.set('b', 7)
    off()
    t.set('a', 3)
    expect(t.values).toEqual({ a: 3, b: 7 })
    expect(t.saved).toEqual({ a: 1, b: 2 })
    expect(heard).toEqual(['b'])
  })
})

describe('the build and the dev server', () => {
  let dir = ''
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }))
  const copy = () => {
    dir = mkdtempSync(join(tmpdir(), 'settings-'))
    cpSync(SETTINGS_DIR, dir, { recursive: true })
    return dir
  }

  test('the build fails on a file that does not keep to its schema, on one that is not JSON, and on one with no schema', () => {
    const d = copy()
    expect(() => checkSettings(d)).not.toThrow()
    writeFileSync(join(d, 'blackjack.json'), JSON.stringify({ $schema: './blackjack.schema.json', fov: 999 }))
    expect(() => checkSettings(d)).toThrow(/blackjack\.json.*fov/s)
    writeFileSync(join(d, 'blackjack.json'), '{ "$schema": ')
    expect(() => checkSettings(d)).toThrow(/blackjack\.json is not JSON/)
    writeFileSync(join(d, 'blackjack.json'), JSON.stringify({ $schema: './blackjack.schema.json' }))
    writeFileSync(join(d, 'extra.json'), '{}')
    expect(() => checkSettings(d)).toThrow(/extra\.json has no readable schema/)
  })

  /** The dev server's handler for the panel's saves, and a request to it. */
  const post = (d: string, name: string, body: string, method = 'POST') =>
    new Promise<{ status: number; text: string }>((done) => {
      let handler: (req: unknown, res: unknown) => void = () => {}
      // (The settings' own: the plugin's other is the card manager's, scripts/cards.mjs.)
      settings(d).configureServer({ middlewares: { use: (path: string, fn: typeof handler) => path === '/api/settings/' && (handler = fn) } })
      const req = Object.assign(new EventEmitter(), { url: `/${name}`, method, setEncoding: () => {} })
      const res = {
        statusCode: 200,
        setHeader: () => {},
        end: (text = '') => done({ status: res.statusCode, text }),
      }
      handler(req, res)
      req.emit('data', body)
      req.emit('end')
    })

  test('the panel’s save writes the file, and only one that keeps to its schema', async () => {
    const d = copy()
    const good = { $schema: './blackjack.schema.json', fov: 42 }
    expect((await post(d, 'blackjack', JSON.stringify(good))).status).toBe(204)
    expect(read(d, 'blackjack.json')).toEqual(good)
    const before = readFileSync(join(d, 'blackjack.json'), 'utf8')
    expect((await post(d, 'blackjack', JSON.stringify({ ...good, fov: 999 }))).status).toBe(400)
    expect((await post(d, 'blackjack', JSON.stringify({ ...good, brightness: 1 }))).status).toBe(400)
    expect((await post(d, 'blackjack', 'not json')).status).toBe(400)
    expect((await post(d, '../package', '{}')).status).toBe(404)
    expect((await post(d, 'nothing', '{}')).status).toBe(404)
    expect((await post(d, 'blackjack', JSON.stringify(good), 'GET')).status).toBe(405)
    expect(readFileSync(join(d, 'blackjack.json'), 'utf8')).toBe(before)
  })
})
