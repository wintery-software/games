// A page of an older version of the site: how a version is told from another, and when Weat's page counts down.

import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, test } from 'vitest'

import { type Count, COUNT_MS, COUNTED_AFTER_MS, countOn, FULL_COUNT, isCounting, isKeptOver, PUT_OFF_MOST_MS } from '@/shared/newVersion'
import { markVersion, UNKNOWN } from '../scripts/version.mjs'

const made: string[] = []
afterEach(async () => {
  for (const dir of made.splice(0)) await rm(dir, { recursive: true })
})
async function build(code: string) {
  const dir = await mkdtemp(join(tmpdir(), 'version-'))
  made.push(dir)
  await mkdir(join(dir, 'weat'))
  await writeFile(join(dir, 'weat', 'index.html'), `<meta name="version" content="${UNKNOWN}" />`)
  await writeFile(join(dir, 'a.js'), code)
  return dir
}

describe('the version of what is built', () => {
  test('is of its contents: the same files are the same version, others are not', async () => {
    const [one, again, other] = [await build('1'), await build('1'), await build('2')]
    const version = await markVersion(one, 1)
    expect(await markVersion(again, 1)).toBe(version)
    expect(await markVersion(other, 1)).not.toBe(version)
  })
  test('is told to each page, and said with the protocol', async () => {
    const dir = await build('1')
    const version = await markVersion(dir, 7)
    expect(await readFile(join(dir, 'weat', 'index.html'), 'utf8')).toBe(`<meta name="version" content="${version}" />`)
    expect(JSON.parse(await readFile(join(dir, 'version.json'), 'utf8'))).toEqual({ version, protocol: 7, weat: null })
  })
  test('the page is made with a place for it', async () => {
    expect(await readFile('src/layouts/Layout.astro', 'utf8')).toContain(`<meta name="version" content="${UNKNOWN}" />`)
  })
})

test('what is kept of the old version: the files named for their contents, and the pages', () => {
  expect(['/_astro/App.x1.js', '/weat/', '/'].every(isKeptOver)).toBe(true)
  expect(['/weat/land.bin', '/sounds/hit.mp3', '/icons/weat/logo.png'].some(isKeptOver)).toBe(false)
})

describe('the count to the refresh', () => {
  /** `s` seconds on, from `known` ms. */
  const go = (count: Count, s: number, isBusy: boolean, known = COUNTED_AFTER_MS) => {
    for (let i = 0; i < s; i++) count = countOn(count, 1000, known + i * 1000, isBusy)
    return count
  }
  test('does not begin until the new version has been there a while', () => {
    expect(go(FULL_COUNT, 60, false, 0)).toEqual(FULL_COUNT)
    expect(isCounting(FULL_COUNT, COUNTED_AFTER_MS - 1, false)).toBe(false)
    expect(isCounting(FULL_COUNT, COUNTED_AFTER_MS, false)).toBe(true)
  })
  test('runs out with nothing going on', () => {
    expect(go(FULL_COUNT, COUNT_MS / 1000, false).leftMs).toBe(0)
  })
  test('stands still in a fight, and goes on after it', () => {
    const fought = go(go(FULL_COUNT, 20, false), 100, true)
    expect(fought.leftMs).toBe(COUNT_MS - 20_000)
    expect(isCounting(fought, COUNTED_AFTER_MS, true)).toBe(false)
    expect(go(fought, 40, false).leftMs).toBe(0)
  })
  test('is put off by so much at the most, however long they fight', () => {
    const late = go(FULL_COUNT, PUT_OFF_MOST_MS / 1000, true)
    expect(late.leftMs).toBe(COUNT_MS)
    expect(isCounting(late, COUNTED_AFTER_MS, true)).toBe(true)
    expect(go(late, COUNT_MS / 1000, true).leftMs).toBe(0)
  })
})
