// What the scripts share that change Weat with no one at them (weat-asset-maker.mjs, weat-repair.mjs): commands run without this
// environment's keys, the repository and what the test server runs of it, and that only one of a kind is on at a time.

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const MINUTE_MS = 60_000
/** What a command may see of this environment: no keys. */
export const ENV = Object.fromEntries(['HOME', 'PATH', 'LANG', 'TMPDIR', 'USER'].flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])))
/** Something went wrong that an admin is told. */
export class Failed extends Error {}
export const run = (bin, args, { cwd, mostMs = 10 * MINUTE_MS, input, env = ENV } = {}) => {
  const r = spawnSync(bin, args, { cwd, env, input, timeout: mostMs, encoding: 'utf8', maxBuffer: 1 << 28 })
  return { isGood: r.status === 0, out: r.stdout ?? '', all: `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`.trim() }
}
export const must = (what, r) => {
  if (!r.isGood) throw new Failed(`${what}：${r.all.slice(-1200)}`)
  return r.out.trim()
}

/** `REPO`: the repository; `LIVE`: the clone the server's code is from; `DEPLOY`: puts branch $REF on the server. */
export function repository({ REPO, LIVE, DEPLOY }) {
  const git = (args, cwd = REPO) => run('git', args, { cwd })
  /** What the server runs now, brought into the repository. */
  const liveNow = () => {
    const live = must('读取测试站版本', git(['rev-parse', 'HEAD'], LIVE))
    must('读取测试站版本', git(['fetch', '-q', LIVE, 'HEAD']))
    return live
  }
  const isIn = (rev, of) => git(['merge-base', '--is-ancestor', rev, of]).isGood
  /** Puts a commit on the server, by a branch of this name. */
  const replace = (rev, branch) => {
    // (Looked at first: DEPLOY would leave a merge that does not go through for others to clear up.)
    if (isIn(rev, liveNow())) return
    if (!git(['merge-tree', '--write-tree', liveNow(), rev]).isGood) throw new Failed('与测试站的现有版本冲突，请重新制作')
    // (By its commit, should the branch have moved on since it was approved.)
    must('替换', git(['branch', '-f', branch, rev]))
    const r = run('bash', [DEPLOY], { cwd: REPO, mostMs: 60 * MINUTE_MS, env: { ...process.env, SYSTEM_KEY: undefined, REF: branch } })
    if (!isIn(rev, liveNow()) || !r.isGood) throw new Failed(`更新测试站：${r.all.slice(-1200)}`)
  }
  /** Files changed in a worktree, those new too. */
  const changedIn = (root) => must('核对改动', git(['status', '--porcelain', '-z', '--untracked-files=all', '--no-renames'], root)).split('\0').filter(Boolean).map((l) => l.replace(/^.{1,2} /, ''))
  const removeWorktree = (root) => (git(['worktree', 'remove', '--force', root]), rmSync(root, { recursive: true, force: true }), git(['worktree', 'prune']))
  return { git, liveNow, isIn, replace, changedIn, removeWorktree }
}

/** Does it, unless another of the same folder is still at it: work may be longer than the timer's round. */
export async function onlyOne(work, does) {
  mkdirSync(work, { recursive: true })
  const lock = join(work, 'lock')
  if (existsSync(lock) && existsSync(`/proc/${readFileSync(lock, 'utf8')}`)) return
  writeFileSync(lock, `${process.pid}`)
  try {
    await does()
  } finally {
    rmSync(lock, { force: true })
  }
}
