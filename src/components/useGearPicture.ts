import { useCallback, useEffect, useSyncExternalStore } from 'react'

import type { GearKind } from '@/weat/gear'

// The pictures of things on Weat's admin pages, as the game takes them (weat/pictures.ts): of those shown alone, a few
// in a frame, so that a page is there at once and none waits for what is not looked at.

const A_FRAME = 4
const taken = new Map<GearKind, string>()
const wanted = new Set<GearKind>()
const heard = new Set<() => void>()
let isTaking = false
async function take() {
  if (isTaking) return
  isTaking = true
  const { gearPictures } = await import('@/weat/pictures')
  while (wanted.size) {
    await new Promise(requestAnimationFrame)
    const kinds = [...wanted].slice(0, A_FRAME)
    gearPictures(kinds).forEach((picture, i) => taken.set(kinds[i], picture))
    for (const kind of kinds) wanted.delete(kind)
    for (const hear of heard) hear()
  }
  isTaking = false
}
const subscribe = (hear: () => void) => (heard.add(hear), () => void heard.delete(hear))
function want(kinds: readonly GearKind[]) {
  for (const kind of kinds) if (!taken.has(kind)) wanted.add(kind)
  if (wanted.size) void take()
}

/** Of one thing, once it is taken. */
export function useGearPicture(kind: GearKind | undefined) {
  useEffect(() => void (kind && want([kind])), [kind])
  return useSyncExternalStore(subscribe, () => (kind ? taken.get(kind) : undefined), () => undefined)
}
/** Of several, for what asks for them by a function. */
export function useGearPictures(kinds: readonly GearKind[]) {
  const all = kinds.join()
  useEffect(() => want(all ? (all.split(',') as GearKind[]) : []), [all])
  const count = useSyncExternalStore(subscribe, () => taken.size, () => 0)
  return useCallback((kind: GearKind) => taken.get(kind), [count])
}
