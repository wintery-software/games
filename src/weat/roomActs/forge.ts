// What is done at the workbench at home (forge.ts), on the server: a weapon given one more affix (affixes.ts), or one of
// its own made another, for parts; or taken apart for them. It never fails; which affix comes is chance.

import { rollWeaponAffix, type Affix } from '../affixes'
import { AFFIX_COST, canForge, isOpen, lookOf, partsIn, scrapOf, type ForgeShows } from '../forge'
import { addTo, gearIn, takeOne, type Pack, type Stack } from '../gear'
import type { Act } from '../roomActs'

/** It with these affixes, and as worn as it was: the same share left of what it lasts. */
function withThese(s: Stack, affixes: readonly Affix[]): Stack {
  const [was, now] = [gearIn(s), gearIn({ ...s, affixes })]
  const isWorn = s.left !== undefined && 'hits' in was && 'hits' in now
  return { ...s, affixes, ...(isWorn && { left: Math.max(1, Math.round((s.left! / was.hits) * now.hits)) }) }
}
/** So many parts out of a pack that has them. */
function spendParts(pack: Pack, n: number) {
  for (let i = 0; i < pack.length; i++) for (; n && pack[i]?.kind === 'parts'; n--) takeOne(pack, i)
}
/** What a pack is once the weapon in that place is taken apart, what was loaded in it back among the rest; null: there is no room for it all. */
function scrapped(pack: Pack, slot: number): Pack | null {
  const s = pack[slot]!
  const gear = gearIn(s)
  const now = pack.map((o, i) => (o && i !== slot ? { ...o } : null))
  const all: Stack[] = [{ kind: 'parts', n: scrapOf(s) }, ...(gear.is === 'gun' && s.loaded ? [{ kind: gear.ammo, n: s.loaded }] : [])]
  return all.some((some) => addTo(now, some)) ? null : now
}

export const forge: Act = (p, { slot, look, do: what, nth }, host) => {
  const show = (came: ForgeShows = {}) => host.show(came)
  const s = Number.isInteger(slot) ? p.pack[slot as number] : null
  // (Asked of it as it was seen: a press that comes twice does it once.)
  if (!canForge(s) || lookOf(s) !== look) return show()
  if (what === 'scrap') {
    const pack = scrapped(p.pack, slot as number)
    if (!pack) return host.no('weat.no.packFull'), show()
    p.pack = pack
    host.packNew()
    return show({ parts: scrapOf(s) })
  }
  const affixes = s.affixes ?? []
  const at = what === 'add' && isOpen(s) ? affixes.length : what === 'reset' && affixes[nth as number] ? (nth as number) : null
  if (at === null) return show()
  if (partsIn(p.pack) < AFFIX_COST[at]) return host.no('weat.no.parts'), show()
  const kept = affixes.filter((_, i) => i !== at)
  const affix = rollWeaponAffix(gearIn(s).is as 'weapon' | 'gun', s.q ?? 0, kept, host.rnd)
  p.pack[slot as number] = withThese(s, [...affixes.slice(0, at), affix, ...affixes.slice(at + 1)])
  spendParts(p.pack, AFFIX_COST[at])
  host.packNew()
  show({ affix, nth: at })
}
