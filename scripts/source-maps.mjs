// Which line of the source a place in a built file is of, for the errors of the pages (scripts/weat-repair.mjs). Kept only on a
// machine that says where, in DEV_SOURCE_MAPS (.env.local: a folder outside of the site), and never served: what is built is the
// same with and without. A file built since is of another name, so those of some builds lie there side by side.

import { copyFile, mkdir, readdir, rm, stat, utimes } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { SourceMap } from 'node:module'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'

const KEPT_MS = 14 * 24 * 3_600_000

export function sourceMaps() {
  let to
  return {
    name: 'source-maps',
    hooks: {
      'astro:config:setup': ({ command, config, updateConfig }) => {
        if (command !== 'build') return
        to = loadEnv('production', fileURLToPath(config.root), 'DEV_').DEV_SOURCE_MAPS
        if (to) updateConfig({ vite: { build: { sourcemap: 'hidden' } } })
      },
      'astro:build:done': async ({ dir }) => {
        if (!to) return
        await mkdir(to, { recursive: true })
        const now = new Date()
        const root = fileURLToPath(dir)
        for (const f of await readdir(root, { recursive: true })) {
          if (!/\.[mc]?js\.map$/.test(f)) continue
          const kept = join(to, basename(f))
          await copyFile(join(root, f), kept)
          await utimes(kept, now, now)
          await rm(join(root, f))
        }
        for (const f of await readdir(to)) if (f.endsWith('.js.map') && now - (await stat(join(to, f))).mtimeMs > KEPT_MS) await rm(join(to, f), { force: true })
      },
    },
  }
}

/** A frame, `name (file:line:column)` (src/shared/errors.ts), as it is in the source; as it was, where that is not known. */
export function inSource(frame, from) {
  const [, name, file, line, column] = /^(.*) \(([\w.-]+):(\d+):(\d+)\)$/.exec(frame) ?? []
  const path = from && file && join(from, `${file}.map`)
  if (!path || !existsSync(path)) return frame
  const at = new SourceMap(JSON.parse(readFileSync(path, 'utf8'))).findEntry(line - 1, column - 1)
  return at.originalSource ? `${at.name ?? name} (${at.originalSource.replace(/^(\.\.?\/)+/, '')}:${at.originalLine + 1})` : frame
}
