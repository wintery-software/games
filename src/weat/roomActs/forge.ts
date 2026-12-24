// What is done at the workbench at home (forge.ts), on the server: a weapon given one more affix (affixes.ts), or one of
// its own made another, for parts; or taken apart for them. It never fails; which affix comes is chance.

import { rollWeaponAffix } from '../affixes'
import { AFFIX_COST, canForge, isOpen, lookOf, partsIn, scrapOf, type ForgeShows } from '../forge'
import { addTo, gearIn, takeOne, withThese, type Pack, type Stack } from '../gear'
import type { Act } from '../roomActs'

/** So many parts out of a pack that has them. */
function spendParts(pack: Pack, n: number) {
  for (let i = 0; i < pack.length; i++) for (; n && pack[i]?.kind === 'parts'; n--) takeOne(pack, i)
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
  const affix = rollWeaponAffix(s.kind, s.q ?? 0, kept, host.rnd)
  p.pack[slot as number] = withThese(s, [...affixes.slice(0, at), affix, ...affixes.slice(at + 1)])
  spendParts(p.pack, AFFIX_COST[at])
  unload(p.pack, slot as number)
  host.packNew()
  show({ affix, nth: at })
}
