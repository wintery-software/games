// The version of what is built, for a page still open on an older one to know it is (src/shared/newVersion.ts).
//
// It is made from the built files' own contents: the same files, built again, are the same version, and nobody is asked
// to refresh for them. Each page is told the version it is of (its <meta name="version">, Layout.astro), and
// /version.json says the one there is now, with the protocol it speaks to the server (`protocol`, src/config/app.json).
//
// Weat's version number (weat-version.mjs) is told in both places too, but is no part of the contents: an update that leaves
// the pages as they were asks nobody to refresh.

import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { weatVersion } from './weat-version.mjs'

/** What stands in a page for its version until it is known (Layout.astro); on the dev server, always. */
export const UNKNOWN = '%VERSION%'
/** The same for Weat's version number. */
export const UNKNOWN_WEAT = '%WEAT_VERSION%'
const LENGTH = 12

/** Marks the files built in `dir` with their version, and answers it. `weat`: Weat's (weat-version.mjs). */
export async function markVersion(dir, protocol, weat = null) {
  const files = (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name))
    .sort()
  const hash = createHash('sha256')
  for (const file of files) hash.update(`${relative(dir, file)}\0`).update(createHash('sha256').update(await readFile(file)).digest())
  const version = hash.digest('hex').slice(0, LENGTH)
  for (const file of files) {
    if (!file.endsWith('.html')) continue
    const page = await readFile(file, 'utf8')
    if (page.includes(UNKNOWN)) await writeFile(file, page.replaceAll(UNKNOWN, version).replaceAll(UNKNOWN_WEAT, weat?.number ?? ''))
  }
  await writeFile(join(dir, 'version.json'), JSON.stringify({ version, protocol, weat }))
  return version
}

/** Last of the integrations: the others write files too. */
export function version() {
  return {
    name: 'version',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const { protocol } = JSON.parse(await readFile(new URL('../src/config/app.json', import.meta.url), 'utf8'))
        const weat = weatVersion()
        logger.info(`${await markVersion(fileURLToPath(dir), protocol, weat)}, Weat ${weat?.number ?? 'without a number'}`)
      },
    },
  }
}
