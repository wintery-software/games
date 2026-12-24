// Where on earth the player is, by the browser, for them to come into the world there. It stays on this device: the
// server is told only which public road near it they come in by.

import { t } from '@/i18n'
import type { LatLon } from './geo'
import { isWithinCordon } from './cordon'
import { isLand } from './grid'
import { isSteady, zoneAt } from './zones'

const WAIT_MS = 15_000
/** A place the browser knew this long ago will do. */
const OLD_MS = 5 * 60_000

type Asked = LatLon | 'refused' | 'unknown'

/** The place now, from the browser, which asks the player the first time; 'refused' if they said no, now or before, 'unknown' if it cannot tell, or was only waved away. */
export async function askSpot(): Promise<Asked> {
  if (!navigator.geolocation) return 'unknown'
  const told = await new Promise<LatLon | number>((resolve) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      (e) => resolve(e.code),
      { enableHighAccuracy: true, maximumAge: OLD_MS, timeout: WAIT_MS },
    ),
  )
  if (typeof told !== 'number') return told
  if (told === DENIED) return (await isAnswered()) ? 'refused' : 'unknown'
  // (Chrome's time runs while its question waits for an answer: it is still on the screen, and is heard on.)
  if (told === TIMEOUT && !(await isAnswered())) return askSpot()
  return 'unknown'
}

/** What a GeolocationPositionError's code says. */
const DENIED = 1
const TIMEOUT = 3

const permission = () => navigator.permissions?.query({ name: 'geolocation' }).catch(() => undefined)

/** With no place told: whether the player has answered the browser's question. Chrome says that it may not know when
 * its question is only shut, too, but may then ask again ('prompt'). Safari's cannot be shut without an answer, and it and
 * Firefox may go on saying 'prompt' after a no as well: there one is always taken to have been given. A no to the whole
 * browser, in the system's settings, is not told from one to the page. */
async function isAnswered() {
  // (Only Chrome and those made of it have it.)
  const isChrome = 'userAgentData' in navigator
  return !isChrome || (await permission())?.state !== 'prompt'
}

/** Hears once the page may know the place after all, as in the browser's settings, where the browser tells of it; gives what ends that. */
export function onAllowed(hear: () => void) {
  const gone = new AbortController()
  void permission()?.then((p) => p?.addEventListener('change', () => p.state === 'granted' && hear(), { signal: gone.signal }))
  return () => gone.abort()
}

/** Where the browser is told that the page may know the place, by its makers' own names for each step. */
export function stepsToAllow(): string {
  const { userAgent: ua, maxTouchPoints } = navigator
  // (An iPad says it is a Mac.)
  if (/iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)) return t('weat.refused.steps.ios', { app: /CriOS/.test(ua) ? 'Chrome' : /FxiOS/.test(ua) ? 'Firefox' : t('weat.refused.steps.safari') })
  if (/Firefox/.test(ua)) return t('weat.refused.steps.firefox')
  if (/Android/.test(ua)) return t('weat.refused.steps.android')
  if ('userAgentData' in navigator) return t('weat.refused.steps.chrome')
  return t('weat.refused.steps.mac')
}

/** Kept in this tab while a new player has yet to be put anywhere: refreshed meanwhile, the page asks again. */
const ASKING = 'games:weat-asking'
export const isAsking = () => sessionStorage.getItem(ASKING) !== null
export const setAsking = (is: boolean) => (is ? sessionStorage.setItem(ASKING, '1') : sessionStorage.removeItem(ASKING))

/** How far from where they are one comes in (units): not at their door. */
const NEAR = 25
const FAR = 80

/** No one begins so near the wall round the land (m). */
const WALL_FREE = 40
/** Whether that place is in a zone whose levels stand still, as low as they are, and well within the wall round the land. */
export function isBeginning([x, z]: readonly [number, number]) {
  if (!isWithinCordon(x, z, WALL_FREE)) return false
  const zone = zoneAt(x, z)
  return !!zone && isSteady(zone)
}

/** Which of the roads' places someone at (x, z) comes in at, drawn by lot from those not far off where one can begin (zones.ts): its number; null where they are off the map. */
export function wayIn(roads: readonly (readonly [number, number])[], { x, z }: { x: number; z: number }, rnd = Math.random): number | null {
  if (!isLand(x, z)) return null
  const far = roads.map(([rx, rz], i) => ({ i, far: Math.hypot(rx - x, rz - z) })).filter((r) => r.far >= NEAR && isBeginning(roads[r.i]))
  if (!far.length) return null
  const near = far.filter((r) => r.far <= FAR)
  // (None so near, amid a field, a hall or a worse zone: the nearest few.)
  const among = near.length ? near : far.sort((a, b) => a.far - b.far).slice(0, 4)
  return among[Math.floor(rnd() * among.length)].i
}
