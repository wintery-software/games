// What was decided of the map's buildings on Weat's admin page (worker/weatChecks.ts), for the land that is made next
// (weat_corrections.py). Then make each part of it that has any: weat-map.py make, with WEAT_PART.
//
//   node scripts/weat-verdicts.mjs <folder of the server>      → scripts/weat-verdicts.json, and which parts have changed

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const [cwd] = process.argv.slice(2)
if (!cwd) throw new Error('node scripts/weat-verdicts.mjs <folder of the server>')
const at = (path) => fileURLToPath(new URL(path, import.meta.url))
const FILE = at('weat-verdicts.json')

const said = execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', 'SELECT checks FROM weat_checks'], { cwd, encoding: 'utf8' })
const row = JSON.parse(said)[0].results[0]
const now = row ? JSON.parse(row.checks) : {}
const was = JSON.parse(readFileSync(FILE, 'utf8'))
const sorted = Object.fromEntries(Object.entries(now).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(FILE, `${JSON.stringify(sorted, null, 1)}\n`)
const parts = Object.entries(JSON.parse(readFileSync(at('../src/weat/mapChecks.json'), 'utf8')))
for (const [part, checks] of parts) {
  const n = checks.filter(({ id }) => now[id] !== was[id]).length
  if (n) console.log(`WEAT_PART=${part}: ${n}`)
}
