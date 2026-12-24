// How near the small map is seen: one value from -1, the farthest, over 0, as it is at first, to 1, the nearest. The bar
// beside it takes any (components/WeatMap.tsx), the key goes from stop to stop. Equal steps of it are equal times as large.

export const ZOOM_LEAST = -1
export const ZOOM_MOST = 1
export const ZOOM_FIRST = 0
/** Where the key stops, from the nearest on. */
const STOPS = [1, 0.5, 0, -0.5, -1]
/** CSS pixels to a metre of the land at first; and so many times that at the nearest, and as much less at the farthest. */
const LAND_SCALE = 1.1
const LAND_TIMES = 4
/** The same of a room, which is seen from nearer by itself (roomMap.ts). */
const ROOM_TIMES = 2
/** As good as at a stop. */
const AT_STOP = 0.01
/** How fast it comes to what is asked for (1/s). */
const GLIDE_K = 12

export const landScale = (zoom: number) => LAND_SCALE * LAND_TIMES ** zoom
export const roomTimes = (zoom: number) => ROOM_TIMES ** zoom

/** The next stop of the key: one farther, and from the farthest the nearest. */
export const nextZoom = (zoom: number) => STOPS.find((stop) => stop < zoom - AT_STOP) ?? ZOOM_MOST

/** What is kept, or was asked for, as a zoom there is. */
export const zoomOf = (v: number) => (Number.isFinite(v) ? Math.max(ZOOM_LEAST, Math.min(ZOOM_MOST, v)) : ZOOM_FIRST)

/** On the way from one zoom to another, `dt` seconds on. */
export const glideZoom = (at: number, to: number, dt: number) => (Math.abs(to - at) < 1e-3 ? to : at + (to - at) * (1 - Math.exp(-dt * GLIDE_K)))
