// The world made again out of what was kept, as the server makes it (worker/weat.ts). It is read first, before anything
// else of the game, as the worker reads it: what one file has of another at that moment goes by the order they are read in.
//
// Before a new version is put on a server it is tried on what that server has kept, too:
//   WEAT_SAVED=<the folder of its areas' sqlite files, a copy> npx vitest run test/weatSaved.test.ts

import { placesOf, squaresKept, World, type Kept, type Player } from '@/weat/game'

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { deserialize } from 'node:v8'
import { describe, expect, test } from 'vitest'

import { newPack, newStack, type Stack } from '@/weat/gear'
import { FIRST_AREA } from '@/weat/grid'
import { LAND_URL, landFrom, squaresOfLand } from '@/weat/land'
import { RUIN } from '@/weat/ruin'

const NOW = Date.UTC(2026, 11, 23, 20)
const TURN = { asks: [] }
const RUNNER = { start: () => TURN, step: () => TURN, end: () => {} } as unknown as ConstructorParameters<typeof World>[0]
const ask = async (url: string) => new Response(readFileSync(`public${url}`))

/** The world of `kept`, with all of its `players` come back, a while on; what it would keep then. */
async function runOn(kept: Kept, players: Player[]) {
  const land = await landFrom(await ask(LAND_URL), ask)
  const last = (kept.meta as { land?: string } | undefined)?.land
  const was = last && last !== `${land.id}+${RUIN}` ? await squaresOfLand(last, squaresKept(kept), ask).catch(() => undefined) : undefined
  await land.parts?.round([...placesOf(kept, !!was), ...players])
  const world = new World(RUNNER, land, kept, undefined, undefined, was)
  for (const p of players) JSON.stringify(world.hello(world.join(p.id, p.name, structuredClone(p), true)))
  for (let i = 0; i < 50; i++) (world.tick(0.1), world.drain())
  const left = players.map((p) => world.leave(p.id))
  return structuredClone({ ...world.save(), left })
}

describe('a world that was kept', () => {
  test('is made again, with the affixes weapons had before in it', async () => {
    const old = { ...newStack('katana', NOW, 1, 4), affixes: [{ id: 'sharp', by: 0.15 }, { id: 'long', by: 0.2 }] } as unknown as Stack
    const drop = { id: 1, x: 500, y: 40, z: 500, stack: structuredClone(old) }
    const pack = newPack(NOW)
    pack[0] = structuredClone(old)
    const { left } = await runOn({ 'drop:1': drop }, [{ id: 'a', name: 'a', x: 540, y: 40, z: 500, pack } as unknown as Player])
    expect(left[0]!.pack[0]!.affixes!.map((a) => a.id)).toEqual(['honedEdge', 'longGrip'])
    expect(drop.stack.affixes!.map((a) => a.id)).toEqual(['honedEdge', 'longGrip'])
  })

  test('who was in a room that is no more comes back before its door, on no errand to such a place', async () => {
    const before = { x: 81.5, y: 14, z: 453.5 }
    const { left } = await runOn({}, [{ id: 'a', name: 'a', ...before, facing: 0, health: 100, inRoom: { place: 'att', x: 3, y: 0, z: 3 }, errand: { is: 'scout', spot: 'att', n: 1, done: 0, id: '1/aid/1', giver: 'aid', pay: 5 } } as unknown as Player])
    const p = left[0]!
    expect([p.inRoom, p.errand]).toEqual([undefined, null])
    expect(Math.hypot(p.x - before.x, p.z - before.z)).toBeLessThan(8)
  })

  const saved = process.env.WEAT_SAVED
  test.runIf(saved)('on this server is made again', async () => {
    const { DatabaseSync } = await import('node:sqlite')
    const areas = readdirSync(saved!).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite').flatMap((f) => {
      const db = new DatabaseSync(join(saved!, f))
      const has = db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name IN ('__miniflare_do_name', '_cf_KV')").get()!.n === 2
      const isFirst = has && db.prepare('SELECT name FROM __miniflare_do_name').get()?.name === FIRST_AREA
      const rows = isFirst ? db.prepare('SELECT key, value FROM _cf_KV').all() : []
      db.close()
      return isFirst ? [Object.fromEntries(rows.map(({ key, value }) => [key as string, deserialize(value as Uint8Array)]))] : []
    })
    expect(areas).toHaveLength(1)
    const all = Object.entries(areas[0])
    const players = all.flatMap(([key, value]) => (key.startsWith('player:') ? [value as Player] : []))
    const { left } = await runOn(Object.fromEntries(all.filter(([key]) => !/^(player:|weather$)/.test(key))) as Kept, players)
    expect(left.filter(Boolean)).toHaveLength(players.length)
    console.log(`kept: ${all.length} things, ${players.length} players`)
  })
})
