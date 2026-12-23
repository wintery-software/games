// Where on earth the player is, by the browser, for them to come into the world there. It stays on this device: the
// server is told only which public road near it they come in by.

import type { LatLon } from './geo'

const WAIT_MS = 15_000
/** A place the browser knew this long ago will do. */
const OLD_MS = 5 * 60_000

/** The place now, from the browser, which asks the player the first time; 'refused' if they say no, 'unknown' if it cannot tell. */
export const askSpot = () =>
  new Promise<LatLon | 'refused' | 'unknown'>((resolve) => {
    if (!navigator.geolocation) return resolve('unknown')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      (e) => resolve(e.code === e.PERMISSION_DENIED ? 'refused' : 'unknown'),
      { enableHighAccuracy: true, maximumAge: OLD_MS, timeout: WAIT_MS },
    )
  })

/** How far from where they are one comes in (units): not at their door. */
const NEAR = 25
const FAR = 80

/** Which of the roads' places someone at (x, z) comes in at, drawn by lot from those not far off: its number; null where they are off the map. */
export function wayIn(roads: readonly (readonly [number, number])[], { x, z }: { x: number; z: number }, size: number, rnd = Math.random): number | null {
  if (!(x >= 0 && z >= 0 && x < size && z < size)) return null
  const far = roads.map(([rx, rz], i) => ({ i, far: Math.hypot(rx - x, rz - z) })).filter((r) => r.far >= NEAR)
  if (!far.length) return null
  const near = far.filter((r) => r.far <= FAR)
  // (None so near, amid a field or a hall: the nearest few.)
  const among = near.length ? near : far.sort((a, b) => a.far - b.far).slice(0, 4)
  return among[Math.floor(rnd() * among.length)].i
}
