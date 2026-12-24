// Weat's version number (src/weat/VERSIONING.md), counted in a small repository whose updates are put up as :9999's are.

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, expect, test } from 'vitest'

import { weatVersion } from '../scripts/weat-version.mjs'

const made: string[] = []
afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true })))

function repository() {
  const dir = mkdtempSync(join(tmpdir(), 'weat-version-'))
  made.push(dir)
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim()
  const write = (file: string, text: string) => writeFileSync(join(dir, file), text)
  const commit = (file: string, text: string) => (write(file, text), git('add', '-A'), git('commit', '-qm', file), git('rev-parse', 'HEAD'))
  const declare = (minor: number) => commit('src/weat/version.json', JSON.stringify({ major: 0, minor }))
  /** A branch from `from`, with what `work` commits. */
  const branch = (name: string, from: string, work: () => void) => (git('checkout', '-qb', name, from), work(), git('checkout', '-q', 'live'))
  const update = (name: string) => (git('merge', '-q', '--no-ff', '-m', `Merge branch '${name}' into what :9999 serves`, name), git('rev-parse', 'HEAD'))
  git('init', '-qb', 'live')
  mkdirSync(join(dir, 'src/weat'), { recursive: true })
  commit('a', '')
  return { dir, git, write, commit, declare, branch, update, now: () => weatVersion(dir) }
}

test('each update has the next number, a large one begins again at 0, and none is had twice', () => {
  const { branch, commit, declare, update, now } = repository()
  expect(now()).toBeNull()
  // (Begun before numbers were, and put up after.)
  branch('early', 'live', () => commit('early', ''))
  branch('numbers', 'live', () => declare(7))
  const first = update('numbers')
  expect(now()).toEqual({ number: '0.7.0', commit: first })
  const second = update('early')
  expect(now()).toEqual({ number: '0.7.1', commit: second })
  // Several commits, up to date with what is live: one update.
  branch('two', 'live', () => (commit('b', '1'), commit('b', '2')))
  update('two')
  expect(now()?.number).toBe('0.7.2')
  // Two branches raise it to the same.
  for (const name of ['large', 'large too']) branch(name.replace(' ', '-'), 'live', () => (commit(name, ''), declare(8)))
  update('large')
  expect(now()?.number).toBe('0.8.0')
  update('large-too')
  expect(now()?.number).toBe('0.8.1')
})

test('what is not put up yet has the number it comes from and its own commit; what is the same as an update, that one’s', () => {
  const { git, branch, commit, declare, update, write, now } = repository()
  branch('numbers', 'live', () => declare(7))
  const live = update('numbers')
  git('checkout', '-qb', 'main', 'live~1')
  git('merge', '-q', '--no-ff', '-m', 'Merge pull request #1', 'live')
  expect(now()).toEqual({ number: '0.7.0', commit: live })
  const mine = commit('c', '')
  expect(now()).toEqual({ number: `0.7.0+${mine.slice(0, 8)}`, commit: mine })
  git('checkout', '-q', 'live')
  write('a', 'not committed')
  expect(now()?.number).toBe(`0.7.0+${live.slice(0, 8)}`)
})

test('a copy without the history is what it was told to be', () => {
  const dir = mkdtempSync(join(tmpdir(), 'weat-version-'))
  made.push(dir)
  writeFileSync(join(dir, '.weat-version.json'), '{"number":"0.7.3","commit":"abc"}')
  expect(weatVersion(dir)).toEqual({ number: '0.7.3', commit: 'abc' })
})

test('the page is made with a place for it', () => {
  expect(readFileSync('src/layouts/Layout.astro', 'utf8')).toContain('<meta name="weat-version" content="%WEAT_VERSION%" />')
})
