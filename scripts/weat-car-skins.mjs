#!/usr/bin/env node
// Bakes the pictures Weat's cars are painted with (src/weat/carBake.ts) into src/weat/carSkins.png, and notes in
// carSkins.json of what they are, which test/weatCarModel.test.ts holds against the designs. After any change to
// carDesigns.ts, carFine.ts or carSkin.ts:
//
//   node scripts/weat-car-skins.mjs

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))
const out = at('src/weat/.carBake.mjs')
await build({ entryPoints: [at('src/weat/carBake.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, define: { 'import.meta.env': '{}' }, loader: { '.svg': 'text' }, logLevel: 'error' })
try {
  const { bake } = await import(out)
  const { width, height, data } = bake()
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-i', '-', '-map_metadata', '-1', '-compression_level', '9', at('src/weat/carSkins.png')], { input: data })
  if (r.status) throw new Error(String(r.stderr))
  writeFileSync(at('src/weat/carSkins.json'), `${JSON.stringify({ width, height, of: createHash('sha256').update(data).digest('hex') })}\n`)
  console.log(`${width} × ${height}`)
} finally {
  rmSync(out, { force: true })
}
