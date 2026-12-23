import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

test('no hook is called only sometimes: React ends the whole screen when their number changes', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f))
  const found = files.flatMap((f) =>
    readFileSync(`src/${f}`, 'utf8')
      .split('\n')
      .flatMap((line, i) => (/(?:&&|\|\||\?\??|\s:) *!*use[A-Z]\w*\(/.test(line) && !/^\s*(?:\/\/|\*|\/\*)/.test(line) ? [`${f}:${i + 1}`] : [])),
  )
  expect(found).toEqual([])
})
