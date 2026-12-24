// The version number of Weat, by the rules in src/weat/VERSIONING.md: `major.minor` as src/weat/version.json has them, and
// for the third number how many updates have been put up since that file was last changed, which the history tells.
//
//   node scripts/weat-version.mjs    the number and the commit it is of, as JSON; null where the history is not there to tell

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DECLARED = 'src/weat/version.json'
/** Where there is only a copy of the files, as on :9999: what this script told where they were copied from. */
const KEPT = '.weat-version.json'
/** An update, as the script that puts them up on :9999 commits it. */
const UPDATE = "^Merge branch '.*' into what :9999 serves$"

/** `{ number, commit }`, or null. */
export function weatVersion(root = ROOT) {
  try {
    return JSON.parse(readFileSync(join(root, KEPT), 'utf8'))
  } catch {}
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try {
    if (git('rev-parse', '--is-shallow-repository') === 'true') return null
    const update = git('rev-list', '-1', '--topo-order', '--merges', `--grep=${UPDATE}`, 'HEAD')
    const first = git('log', '-1', '--first-parent', '--format=%H', update, '--', DECLARED)
    if (!first) return null
    const { major, minor } = JSON.parse(git('show', `${update}:${DECLARED}`))
    const number = `${major}.${minor}.${git('rev-list', '--count', '--first-parent', `${first}..${update}`)}`
    // (With anything in it that is not in the update, it is none yet.)
    if (!git('diff', '--name-only', update)) return { number, commit: update }
    const commit = git('rev-parse', 'HEAD')
    return { number: `${number}+${commit.slice(0, 8)}`, commit }
  } catch {
    return null
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(weatVersion()))
