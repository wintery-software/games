// The parts of a weapon (weaponAffixes.ts) and the gear (gear.ts) read each other. The world reads the gear first, so
// nothing of the gear is there yet as the parts are made: a file of its own, as any other import may hide it.

import { gearIn } from '@/weat/gear'
import { type Armed, openTo, partOf, WEAPON_AFFIX_IDS } from '@/weat/weaponAffixes'
import { expect, test } from 'vitest'

test('every part can tell what it fits, the gear being read first', () => {
  for (const id of WEAPON_AFFIX_IDS) expect(partOf(id).fits, id).toBeTypeOf('function')
  expect(openTo('katana', gearIn({ kind: 'katana', q: 1 }) as Armed, 1, [])).toContain('longBlade')
})
