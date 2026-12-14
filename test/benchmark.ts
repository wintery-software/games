// What `npm run benchmark` found goes in benchmark/, which git keeps. The benchmark is seeded, so the same code
// always finds the same; CI runs it again and fails if a file changes. Thinking time changes from
// run to run, so it stays out of the files.
import { mkdirSync, writeFileSync } from 'node:fs'

const DIR = new URL('../benchmark/', import.meta.url)

/** Writes benchmark/<file>. */
export function record(file: string, text: string) {
  mkdirSync(DIR, { recursive: true })
  writeFileSync(new URL(file, DIR), text.endsWith('\n') ? text : `${text}\n`)
}

/** As JSON, without thinking time. */
export function json(data: unknown) {
  return JSON.stringify(data, (key, value) => (key === 'ms' ? undefined : value), 2)
}
