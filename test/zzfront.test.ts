import { test } from 'vitest'
import { cornerOf, squaresIn } from '@/weat/grid'
import { wholeLand } from './weatWholeLand'
import { middleOfArea, boundsOfArea } from '@/weat/places'
test('x', async () => {
  const land = await wholeLand()
  console.log(boundsOfArea('Coleman Crossroads'), middleOfArea('Costco'), boundsOfArea('Costco'))
  const out: string[] = []
  for (const c of squaresIn(355, 495, 425, 560)) { const [ox, oz] = cornerOf(c); for (const p of land.fineOf(c)?.pieces ?? []) { if (p.isElsewhere) continue; out.push([p.kind, (ox + p.ax).toFixed(1), (oz + p.az).toFixed(1), (ox + p.bx).toFixed(1), (oz + p.bz).toFixed(1), p.y, p.h].join(' ')) } }
  console.log(out.sort().join('\n'))
})
