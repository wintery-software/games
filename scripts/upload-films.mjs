// Uploads the films (films/, made by scripts/film.mjs) to the R2 bucket behind media.wintery.io, into
// a numbered folder of their own, kept by every cache for good: a new upload goes into the next number,
// and components/Scenes.tsx (FILMS) is moved on to it.
//
//   node scripts/upload-films.mjs <folder number>
//
// Needs `wrangler login` with the Wintery Software account; wrangler takes the account from wrangler.toml.

import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

const BUCKET = 'wintery-media'
const TYPES = { mp4: 'video/mp4', jpg: 'image/jpeg' }

const folder = process.argv[2]
if (!/^\d+$/.test(folder ?? '')) throw new Error('usage: node scripts/upload-films.mjs <folder number>')

// Every film, a Flash game's in films/flash/ too (by its path under films/, as Scenes.tsx asks for it).
const files = readdirSync('films', { recursive: true }).filter((f) => /\.(mp4|jpg)$/.test(f) && !f.split('/').some((part) => part.startsWith('.')))
if (!files.length) throw new Error('films/ is empty: film the scenes first (npm run film)')
for (const file of files) {
  const key = `${BUCKET}/films/${folder}/${file}`
  const r = spawnSync(
    'npx',
    ['wrangler', 'r2', 'object', 'put', key, '--file', join('films', file), '--remote', '--content-type', TYPES[file.split('.').pop()], '--cache-control', 'public, max-age=31536000, immutable'],
    { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } },
  )
  if (r.status !== 0) throw new Error(`could not upload ${file}`)
  console.log(`https://media.wintery.io/films/${folder}/${file}`)
}
