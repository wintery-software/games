// The card manager's 保存 (src/components/CardManager.tsx): a gan deng yan skill card written into the deck's own
// data, src/cards/gandengyan/skills.ts, as the manager built it. POST /api/cards/<key> with the card's data line
// (`{ kind: …, name: …, … }`, one line, as the deck holds it); its line in the deck is put in its place. On the dev
// server through the Vite plugin (settings.mjs); on a local built site (wrangler dev) through the Worker to
// scripts/settings-server.mjs, as the dev panel's settings are (DEV_SETTINGS_SERVER). Never on the site.

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const CARDS_FILE = fileURLToPath(new URL('../src/cards/gandengyan/skills.ts', import.meta.url))
/** Where the manager sends a card to be written. */
export const CARDS_PATH = '/api/cards/'

/** The deck's line for card `key`: two spaces in, its key, its data, a comma. */
const lineOf = (key) => new RegExp(`^  ${key}: \\{.*\\},$`, 'm')

/**
 * Writes card `key`'s line from a request (POST, the card's data line): refused unless the deck has such a card
 * and the line is one card's data on one line. `wrote` is told the file and what was written to it.
 */
export function saveCard(file, key, req, res, wrote = () => {}) {
  const fail = (code, text) => {
    res.statusCode = code
    res.setHeader('content-type', 'text/plain; charset=utf-8')
    res.end(text)
  }
  if (req.method !== 'POST') return fail(405, 'POST only')
  if (!/^[a-zA-Z]+$/.test(key)) return fail(404, `No card ${key}`)
  let body = ''
  req.setEncoding('utf8')
  req.on('data', (chunk) => (body += chunk))
  req.on('end', () => {
    const line = body.trim()
    if (!line.startsWith('{ ') || !line.endsWith(' }') || /[\r\n]/.test(line)) return fail(400, 'Not one card on one line')
    // Its braces and quotes paired, as one object's are.
    let depth = 0
    let quote = false
    for (let i = 0; i < line.length; i++) {
      const c = line[i]
      if (quote) {
        if (c === '\\') i++
        else if (c === "'") quote = false
      } else if (c === "'") quote = true
      else if (c === '{') depth++
      else if (c === '}' && --depth === 0 && i !== line.length - 1) return fail(400, 'More than one object')
    }
    if (depth !== 0 || quote) return fail(400, 'Braces or quotes unpaired')
    // Data and nothing else: what is written here is built and run.
    if (!/^[\w\s:,{}.-]*$/.test(line.replace(/'(?:\\.|[^'\\])*'/g, '0'))) return fail(400, 'Not data alone')
    const was = readFileSync(file, 'utf8')
    if (!lineOf(key).test(was)) return fail(404, `No card ${key} in ${file}`)
    const text = was.replace(lineOf(key), () => `  ${key}: ${line},`)
    wrote(file, text)
    writeFileSync(file, text)
    res.statusCode = 204
    res.end()
  })
}
