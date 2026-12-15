// The settings files (src/settings/<name>.json, see src/shared/tunable.ts), for Vite:
//
// - every build, and the dev server as it starts, checks each file against its JSON Schema (<name>.schema.json
//   beside it): one that does not keep to it, or has no schema, fails the build;
// - the panel writes a file (POST /api/settings/<name>, the file's whole JSON), checked against its schema
//   first, refused if it does not keep to it: on the dev server here; on a local built site (wrangler dev)
//   through the Worker to scripts/settings-server.mjs (see worker/index.ts, DEV_SETTINGS_SERVER).
//
// (That the schemas say what the code's knobs do is test/settings.test.ts's to check: `npm run build` runs it first.)

import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import Ajv2020 from 'ajv/dist/2020.js'

import { CARDS_FILE, CARDS_PATH, saveCard } from './cards.mjs'

export const SETTINGS_DIR = fileURLToPath(new URL('../src/settings/', import.meta.url))
/** Where the panel sends a file to be written (see src/shared/tunable.ts): the dev server answers it, or a built site's Worker passes it to scripts/settings-server.mjs. */
export const PATH = '/api/settings/'

/** A validator as strict as Ajv has: no unknown keywords, no loose types, numbers' steps to 9 places. */
export function settingsAjv() {
  return new Ajv2020({ strict: true, allErrors: true, multipleOfPrecision: 9 })
}

const names = (dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.schema.json'))
    .map((f) => f.slice(0, -'.json'.length))

const schemaOf = (ajv, dir, name) => {
  let schema
  try {
    schema = JSON.parse(readFileSync(join(dir, `${name}.schema.json`), 'utf8'))
  } catch (e) {
    throw new Error(`src/settings/${name}.json has no readable schema, ${name}.schema.json: ${e.message}`)
  }
  return ajv.getSchema(schema.$id) ?? ajv.compile(schema)
}

const say = (validate) => validate.errors.map((e) => `${e.instancePath || '(root)'} ${e.message}${e.params?.additionalProperty ? `: ${e.params.additionalProperty}` : ''}`).join('; ')

/** Each settings file against its schema: throws, with every fault, on any that does not keep to it. */
export function checkSettings(dir = SETTINGS_DIR) {
  const ajv = settingsAjv()
  const faults = []
  for (const name of names(dir)) {
    let data
    try {
      data = JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'))
    } catch (e) {
      faults.push(`src/settings/${name}.json is not JSON: ${e.message}`)
      continue
    }
    let validate
    try {
      validate = schemaOf(ajv, dir, name)
    } catch (e) {
      faults.push(e.message)
      continue
    }
    if (!validate(data)) faults.push(`src/settings/${name}.json: ${say(validate)}`)
  }
  if (faults.length) throw new Error(`Settings that do not keep to their schemas:\n${faults.join('\n')}`)
}

/**
 * Writes a settings file from a request (POST, the file's whole JSON): checked against its schema first,
 * refused if it does not keep to it. `name` is the file's (src/settings/<name>.json); `wrote` is told what was written.
 */
export function saveSettings(dir, name, req, res, wrote = () => {}) {
  const fail = (code, text) => {
    res.statusCode = code
    res.setHeader('content-type', 'text/plain; charset=utf-8')
    res.end(text)
  }
  if (req.method !== 'POST') return fail(405, 'POST only')
  if (!/^[a-z]+$/.test(name) || !names(dir).includes(name)) return fail(404, `No settings file src/settings/${name}.json`)
  let body = ''
  req.setEncoding('utf8')
  req.on('data', (chunk) => (body += chunk))
  req.on('end', () => {
    let data
    try {
      data = JSON.parse(body)
    } catch {
      return fail(400, 'Not JSON')
    }
    const validate = schemaOf(settingsAjv(), dir, name)
    if (!validate(data)) return fail(400, say(validate))
    const text = `${JSON.stringify(data, null, 2)}\n`
    const file = join(dir, `${name}.json`)
    wrote(file, text)
    writeFileSync(file, text)
    res.statusCode = 204
    res.end()
  })
}

/** The Vite plugin: the check at every build's start, and the dev server's writing of the files (and of the card manager's cards). */
export function settings(dir = SETTINGS_DIR) {
  /** What this plugin last wrote to each file: its change is not sent to the page, which has it already. */
  const wrote = new Map()
  return {
    name: 'games-settings',
    buildStart() {
      checkSettings(dir)
    },
    configureServer(server) {
      // Before the dev server's own (its /api proxy among them).
      server.middlewares.use(PATH, (req, res) => saveSettings(dir, (req.url ?? '').replace(/^\//, '').split('?')[0], req, res, (file, text) => wrote.set(file, text)))
      // The card manager's cards (cards.mjs): the page reloads with the deck as written.
      server.middlewares.use(CARDS_PATH, (req, res) => saveCard(CARDS_FILE, (req.url ?? '').replace(/^\//, '').split('?')[0], req, res))
    },
    handleHotUpdate(ctx) {
      // Written by the panel, whose page has the values already: no reload, the game goes on.
      if (wrote.has(ctx.file) && readFileSync(ctx.file, 'utf8') === wrote.get(ctx.file)) return []
    },
  }
}
