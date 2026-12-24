// The affixes weapons had until 2026-12-23, one word and one number each, made into the parts of today
// (weaponAffixes.ts) as what is kept is read: each into one that does the same, as good as it was.

import { type Affix } from './affixes'
import { gearIn, isGear, withThese, type Stack } from './gear'
import { isWeaponAffix, openTo, partOf, type Armed, type WeaponAffixId } from './weaponAffixes'

type Old = { from: number; to: number; into: readonly WeaponAffixId[] }
const OLD: Record<string, Old> = {
  sharp: { from: 0.08, to: 0.15, into: ['honedEdge', 'thickFace', 'hotLoad', 'bigBuckshot', 'forwardWeight', 'thickBlade'] },
  quick: { from: 0.06, to: 0.12, into: ['slickCoating', 'matchTrigger', 'cordWrap', 'carbonShaft', 'lightWeight', 'shortBarrel'] },
  sturdy: { from: 0.3, to: 0.6, into: ['rustproof', 'chromedAction', 'carbonSteelBlade', 'steelCoreShaft', 'heavyBarrel'] },
  critical: { from: 0.08, to: 0.15, into: ['balancedWeight', 'laser', 'razorEdge', 'spikedFace', 'matchLoad'] },
  bounty: { from: 0.2, to: 0.4, into: ['killNotches', 'killCounter'] },
  rending: { from: 0.15, to: 0.3, into: ['groovedBlade', 'rivetedFace', 'serratedEdge'] },
  stunning: { from: 0.1, to: 0.2, into: ['spikedGuard', 'electrodes'] },
  long: { from: 0.1, to: 0.2, into: ['longGrip', 'longShaft', 'longBlade'] },
  easy: { from: 0.15, to: 0.3, into: ['lanyard', 'dampedGrip'] },
  steady: { from: 0.2, to: 0.4, into: ['brake', 'choke', 'redDot', 'recoilStock', 'largeGrip', 'matchLoad'] },
  deft: { from: 0.15, to: 0.3, into: ['texturedGrip', 'quickMagazine', 'speedLoader', 'shellCarrier', 'stripperClip'] },
  roomy: { from: 0.2, to: 0.4, into: ['extendedMagazine', 'bigCylinder', 'longTube', 'deepMagazine'] },
  silent: { from: 0.3, to: 0.5, into: ['suppressor', 'subsonic'] },
}

/** A weapon with what it had made into parts; itself, where there is nothing to make. */
function renewed(s: Stack): Stack {
  const was = (s.affixes ?? []) as readonly { id: string; by: number }[]
  const olds = was.flatMap(({ id }, i) => (Object.hasOwn(OLD, id) ? [i] : []))
  if (!olds.length) return s
  const [bare, q] = [gearIn({ kind: s.kind, q: s.q }) as Armed, s.q ?? 0]
  const now: Affix[] = was.filter((a): a is Affix => isWeaponAffix(a.id))
  const made = new Map<number, Affix>()
  const choices = (i: number) => {
    const open = openTo(s.kind, bare, q, now)
    const fit = OLD[was[i].id].into.filter((id) => open.includes(id))
    return fit.length ? fit : open
  }
  // (That with the least choice first: none is left without what does the same while another could give way.)
  while (olds.length) {
    const i = olds.sort((a, b) => choices(a).length - choices(b).length).shift()!
    const [id] = choices(i)
    const { from, to } = OLD[was[i].id]
    const [, worst, best] = partOf(id).effects[0]
    const affix = { id, by: +(worst + ((best - worst) * (was[i].by - from)) / (to - from)).toFixed(2) }
    now.push(affix)
    made.set(i, affix)
  }
  const lasted = bare.hits * (1 + (was.find((a) => a.id === 'sturdy')?.by ?? 0))
  return withThese(s, was.map((a, i) => made.get(i) ?? (a as Affix)), lasted)
}

/** Every weapon anywhere in what is kept, made so, in place. */
export function renewAffixes(kept: unknown): void {
  if (!kept || typeof kept !== 'object' || ArrayBuffer.isView(kept)) return
  const s = kept as Partial<Stack>
  if (isGear(s.kind) && Array.isArray(s.affixes)) return void Object.assign(kept, renewed(kept as Stack))
  for (const inner of Object.values(kept)) renewAffixes(inner)
}
