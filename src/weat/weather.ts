// The world's weather: the real weather now at one real place, the same for everyone. The server asks Open-Meteo for it
// (free, no key, for uses that make no money; its data are CC BY 4.0, so the page names it beside them), and keeps the
// last it heard while it cannot.

import { MIDDLE, turned } from './geo'

/** The place on earth whose weather the world has: the middle of its map. */
export const PLACE = { name: 'Santa Clara', latitude: +MIDDLE.lat.toFixed(4), longitude: +MIDDLE.lon.toFixed(4) }
/** Whose data they are, in the words its licence asks for (https://open-meteo.com/en/licence). */
export const SOURCE = { text: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' }

export const WEATHER_KEYS = ['clear', 'cloudy', 'overcast', 'fog', 'rain', 'snow', 'storm'] as const
export type WeatherKind = (typeof WEATHER_KEYS)[number]

export type Weather = {
  kind: WeatherKind
  /** °C. */
  temperature: number
  /** How much of the sky is covered, how hard it rains or snows, how thick the fog is, and how white the ground is (0 to 1). */
  cloud: number
  fall: number
  fog: number
  white: number
  /** Where the wind blows, and how fast (m/s), along x (east) and z (south). */
  wind: [number, number]
}

/** Until the first answer comes. */
export const FAIR: Weather = { kind: 'clear', temperature: 15, cloud: 0.1, fall: 0, fog: 0, white: 0, wind: [1.5, 0.5] }

/** What each WMO weather code is, and how hard it falls (https://open-meteo.com/en/docs). */
const CODES: Record<number, [WeatherKind, number]> = {
  0: ['clear', 0], 1: ['clear', 0], 2: ['cloudy', 0], 3: ['overcast', 0], 45: ['fog', 0], 48: ['fog', 0],
  51: ['rain', 0.2], 53: ['rain', 0.3], 55: ['rain', 0.45], 56: ['rain', 0.2], 57: ['rain', 0.45],
  61: ['rain', 0.4], 63: ['rain', 0.65], 65: ['rain', 1], 66: ['rain', 0.4], 67: ['rain', 0.9],
  71: ['snow', 0.35], 73: ['snow', 0.65], 75: ['snow', 1], 77: ['snow', 0.3],
  80: ['rain', 0.45], 81: ['rain', 0.7], 82: ['rain', 1], 85: ['snow', 0.5], 86: ['snow', 1],
  95: ['storm', 0.8], 96: ['storm', 0.9], 99: ['storm', 1],
}
/** The least of the sky covered under each. */
const CLOUD_LEAST: Partial<Record<WeatherKind, number>> = { cloudy: 0.4, overcast: 0.85, rain: 0.75, snow: 0.75, storm: 0.95 }
/** Seen no farther than this (m), the air is hazy, though not called fog. */
const HAZE_M = 3000
/** Snow lying this deep (m) covers the ground. */
const SNOW_LIES_M = 0.01
/** Faster than this the wind is drawn no faster (m/s). */
const WIND_MAX = 18

const within = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))
const round = (v: number) => Math.round(v * 100) / 100 + 0 // (never -0)

const ASKED = 'temperature_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,visibility,snow_depth&wind_speed_unit=ms&timezone=UTC'
const urlOf = (what: string) => `https://api.open-meteo.com/v1/forecast?latitude=${PLACE.latitude}&longitude=${PLACE.longitude}&${what}=${ASKED}`
export const WEATHER_URL = urlOf('current')
/** The same, for every hour of the days to come. */
const FORECAST_DAYS = 8
export const FORECAST_URL = `${urlOf('hourly')}&timeformat=unixtime&forecast_days=${FORECAST_DAYS}`

/** The weather in Open-Meteo's answer; null if it is not one. */
export function weatherFrom(answer: unknown): Weather | null {
  const now = (answer as { current?: Record<string, unknown> } | null)?.current
  const code = CODES[Number(now?.weather_code)]
  if (!now || !code || typeof now.temperature_2m !== 'number') return null
  const number = (key: string, other: number) => (typeof now[key] === 'number' && Number.isFinite(now[key]) ? (now[key] as number) : other)
  const [kind, fall] = code
  const from = (number('wind_direction_10m', 0) * Math.PI) / 180
  const v = within(number('wind_speed_10m', 0), 0, WIND_MAX)
  return {
    kind,
    temperature: Math.round(now.temperature_2m),
    cloud: round(within(number('cloud_cover', 0) / 100, CLOUD_LEAST[kind] ?? 0, 1)),
    fall,
    fog: kind === 'fog' ? 1 : number('visibility', HAZE_M) < HAZE_M ? 0.4 : 0,
    white: kind === 'snow' || number('snow_depth', 0) >= SNOW_LIES_M ? 1 : 0,
    // (It is told by where it comes from, clockwise from the north.)
    wind: turned(-Math.sin(from) * v, Math.cos(from) * v).map(round) as [number, number],
  }
}

/** The weather from a time on (ms), for an hour. */
export type Forecast = { at: number; weather: Weather }[]
/** Every hour's weather in Open-Meteo's answer, in order; those it does not tell are left out. */
export function forecastFrom(answer: unknown): Forecast {
  const hourly = (answer as { hourly?: Record<string, unknown[]> } | null)?.hourly
  if (!hourly || !Array.isArray(hourly.time)) return []
  return hourly.time.flatMap((time, i) => {
    const weather = weatherFrom({ current: Object.fromEntries(Object.entries(hourly).map(([key, all]) => [key, all?.[i]])) })
    return weather && typeof time === 'number' ? [{ at: time * 1000, weather }] : []
  })
}

/** One of each, to look at on a dev machine. */
export const sampleOf = (kind: WeatherKind): Weather => ({
  kind,
  temperature: kind === 'snow' ? -2 : 12,
  cloud: CLOUD_LEAST[kind] ?? (kind === 'fog' ? 0.6 : 0.05),
  fall: kind === 'rain' ? 0.65 : kind === 'snow' ? 0.65 : kind === 'storm' ? 1 : 0,
  fog: kind === 'fog' ? 1 : 0,
  white: kind === 'snow' ? 1 : 0,
  wind: kind === 'storm' ? [7, 3] : [2, 1],
})
