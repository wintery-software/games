// The boards as vfx/anycube/breakup.py wants them: each level's columns and black hole, in cells, x and z from the board's middle.
//
//   node --experimental-strip-types vfx/anycube/breakup.mjs <out.json> [mirage]
//
// (anycube's levels' .glb's go in public/models/anycube, Anycube Mirage's in public/models/anycube/mirage.)

import { readFileSync, writeFileSync } from 'node:fs'

import { readLevel } from '../../src/puzzles/anycube/game.ts'

const file = process.argv[3] === 'mirage' ? 'mirage.json' : 'levels.json'
const levels = JSON.parse(readFileSync(new URL(`../../src/puzzles/anycube/${file}`, import.meta.url), 'utf8'))
const at = (b, cell) => [(cell % b.w) - (b.w - 1) / 2, Math.floor(cell / b.w) - (b.d - 1) / 2]
const boards = levels.map((level) => {
  const b = readLevel(level)
  const columns = [...b.heights].flatMap((h, cell) => (h < 0 ? [] : [{ cell, at: at(b, cell), h, kind: b.tiles[cell].kind }]))
  return { columns, hole: at(b, b.exit), top: b.heights[b.exit] }
})
writeFileSync(process.argv[2], JSON.stringify(boards))
