// What is done at the workbench at home (forge.ts), on the server: a weapon given one more affix (affixes.ts), or one of
// its own made another, for parts, where chance has it; or taken apart for them; and the bench itself made better.

import { rollWeaponAffix } from '../affixes'
import { AFFIX_COST, benchCost, canForge, chanceOf, isOpen, lookOf, partsIn, scrapOf, type ForgeShows } from '../forge'
import { addTo, gearIn, takeOne, withThese, type Pack, type Stack } from '../gear'
import { isQuality, QUALITIES, type Quality } from '../quality'
import type { Act } from '../roomActs'

/** So many parts out of a pack that has them: of that quality, or the plainest first. */
function spendParts(pack: Pack, n: number, only?: Quality) {
  for (const q of only === undefined ? QUALITIES : [only])
    for (let i = 0; i < pack.length; i++) for (; n && pack[i]?.kind === 'parts' && (pack[i]!.q ?? 0) === q; n--) takeOne(pack, i)
}
/** What is loaded in a gun past what it now holds, back among the rest, as far as there is room. */
function unload(pack: Pack, slot: number) {
  const s = pack[slot]!
  const gear = gearIn(s)
  const over = gear.is === 'gun' ? (s.loaded ?? 0) - gear.holds : 0
  if (gear.is === 'gun' && over > 0) s.loaded = gear.holds + addTo(pack, { kind: gear.ammo, n: over })
}
/** What a pack is once the weapon in that place is taken apart, what was loaded in it back among the rest; null: there is no room for it all. */
function scrapped(pack: Pack, slot: number): Pack | null {
  const s = pack[slot]!
  const gear = gearIn(s)
  const now = pack.map((o, i) => (o && i !== slot ? { ...o } : null))
  const all: Stack[] = [{ kind: 'parts', n: scrapOf(s), ...(s.q && { q: s.q }) }, ...(gear.is === 'gun' && s.loaded ? [{ kind: gear.ammo, n: s.loaded }] : [])]
  return all.some((some) => addTo(now, some)) ? null : now
}

export const forge: Act = (p, { slot, look, do: what, nth, parts, chance, bench: seen }, host) => {
  const bench = p.bench ?? 1
  const show = (came: Partial<ForgeShows> = {}) => host.show({ bench: p.bench ?? 1, luck: host.luck, ...came } satisfies ForgeShows)
  if (what === 'bench') {
    const cost = benchCost(bench)
    if (cost === null || seen !== bench) return show()
    if (partsIn(p.pack) < cost) return host.no('weat.no.parts'), show()
    spendParts(p.pack, cost)
    p.bench = bench + 1
    host.packNew()
    return show()
  }
  const s = Number.isInteger(slot) ? p.pack[slot as number] : null
  // (Asked of it as it was seen: a press that comes twice does it once.)
  if (!canForge(s) || lookOf(s) !== look) return show()
  if (what === 'scrap') {
    const pack = scrapped(p.pack, slot as number)
    if (!pack) return host.no('weat.no.packFull'), show()
    p.pack = pack
    host.packNew()
    return show({ parts: scrapOf(s), q: s.q ?? 0 })
  }
  const affixes = s.affixes ?? []
  const at = what === 'add' && isOpen(s) ? affixes.length : what === 'reset' && affixes[nth as number] ? (nth as number) : null
  if (at === null || !isQuality(parts)) return show()
  if (partsIn(p.pack, parts) < AFFIX_COST[at]) return host.no('weat.no.parts'), show()
  // (Never at another chance than the one they saw: luck may have changed since.)
  const odds = chanceOf(at, { points: p.points, bench, parts, luck: host.luck })
  if (odds !== chance) return host.no('weat.no.chanceNew'), show()
  spendParts(p.pack, AFFIX_COST[at], parts)
  const hasFailed = host.rnd() >= odds
  if (!hasFailed) {
    const affix = rollWeaponAffix(s.kind, s.q ?? 0, affixes.filter((_, i) => i !== at), host.rnd)
    p.pack[slot as number] = withThese(s, [...affixes.slice(0, at), affix, ...affixes.slice(at + 1)])
    unload(p.pack, slot as number)
    show({ affix, nth: at })
  } else show({ hasFailed, nth: at })
  host.packNew()
}
