// Ruffle, the Flash player the Flash games run in (src/flash/ruffle.ts), served from the site itself:
// its script and its two WebAssembly builds, as the npm package @ruffle-rs/ruffle has them, at
// RUFFLE_PATH (the same in src/flash/ruffle.ts). The dev server serves them from node_modules; a build
// copies them into dist/. The path carries the package's version, so a new Ruffle is a new address and
// no cache keeps the old one.

import { createReadStream, readFileSync } from 'node:fs'
import { cp, mkdir, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PACKAGE = fileURLToPath(new URL('../node_modules/@ruffle-rs/ruffle/', import.meta.url))
const { version } = JSON.parse(readFileSync(join(PACKAGE, 'package.json'), 'utf8'))

/** Where the site serves Ruffle's files from. */
export const RUFFLE_PATH = `/ruffle/${version}/`

const TYPES = { '.js': 'text/javascript', '.wasm': 'application/wasm' }
const typeOf = (file) => TYPES[file.slice(file.lastIndexOf('.'))]

/** The Astro integration: Ruffle at RUFFLE_PATH on the dev server and in the build. */
export function ruffle() {
  return {
    name: 'ruffle',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use((req, res, next) => {
          const path = (req.url ?? '').split('?')[0]
          if (!path.startsWith(RUFFLE_PATH)) return next()
          const file = path.slice(RUFFLE_PATH.length)
          if (!typeOf(file) || file.includes('/')) return next()
          res.setHeader('Content-Type', typeOf(file))
          createReadStream(join(PACKAGE, file))
            .on('error', () => {
              res.statusCode = 404
              res.end()
            })
            .pipe(res)
        })
      },
      'astro:build:done': async ({ dir }) => {
        const to = join(fileURLToPath(dir), RUFFLE_PATH)
        await mkdir(to, { recursive: true })
        for (const file of await readdir(PACKAGE)) if (typeOf(file)) await cp(join(PACKAGE, file), join(to, file))
      },
    },
  }
}
