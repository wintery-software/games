// How the crisis began, as someone new here sees it once, before they choose who they are, and again whenever they ask for
// it in the settings: six scenes in the game's own picture, with what happened written under them. Here is what is seen and
// said, and when, as plain data; openingScene.ts plays it on the stage, openingSets.ts builds what is not on the land, and
// components/WeatOpening.tsx lays the words over it.

import type { Around, Sound } from './hear'

/** Kept in the browser once it has been seen. */
export const OPENING_KEY = 'games:weat-opening'

/** What is said, each by its place in the messages (i18n, `weat.opening`): from when to when (s). */
export const CAPTIONS = [
  { key: 'forged', from: 1.2, to: 6.6 },
  { key: 'named', from: 7.1, to: 10.4 },
  { key: 'escaped', from: 11.2, to: 14.4 },
  { key: 'spread', from: 16.2, to: 22 },
  { key: 'silence', from: 23, to: 27 },
  { key: 'ancient', from: 27.5, to: 31 },
  { key: 'engineers', from: 33, to: 38.2 },
  { key: 'alliance', from: 38.7, to: 43.9 },
  { key: 'models', from: 45.9, to: 50.2 },
  { key: 'knowledge', from: 50.7, to: 56.6 },
  { key: 'matchless', from: 58.6, to: 62.4 },
  { key: 'begun', from: 63.2, to: 66.8 },
] as const
export type CaptionKey = (typeof CAPTIONS)[number]['key']

/** Where a scene is on the land: the place all in it is told from (m), and how that is turned (rad): its x goes along a street there, its z across it. */
export type Site = { x: number; z: number; turn: number }
/** A place in a scene, on the land. */
export const onLand = ({ x, z, turn }: Site, at: { x: number; z: number }) => ({ x: x + at.x * Math.cos(turn) + at.z * Math.sin(turn), z: z - at.x * Math.sin(turn) + at.z * Math.cos(turn) })
/** Where the camera is, told from its scene's own place: what it looks at (m), how much of the world the picture is wide, how it is turned (0: it looks between that place's x and z, both going up from it: to x less and z less) and how high over the ground it stands (rad). */
export type Eye = { x: number; z: number; wide: number; turn: number; raised: number }
/** The sun (degrees). */
type Sun = { height: number; azimuth: number }
export type SceneKey = 'hall' | 'street' | 'fire' | 'cellar' | 'dawn'
/** From when to when (s), `at` which place, and where the camera glides from and to meanwhile. `set`: it is not on the land. `sun`, how much of the day's light there is (0 to 1) at its beginning and its end, and the weather: how cloudy and foggy it is, and the wind (m/s). */
export type Scene = { key: SceneKey; from: number; to: number; eyes: readonly [Eye, Eye] } & ({ set: 'hall' | 'cellar' } | { set?: undefined; at: Site; sun: Sun; day: readonly [number, number]; cloud: number; fog: number; wind: readonly [number, number] })

const NIGHT: Sun = { height: -5, azimuth: 300 }
/** Along a street that goes up across the picture, with its houses behind it. */
const ACROSS = { turn: -Math.PI / 2, raised: Math.PI / 6 }
/** The same, and the street comes down it. */
const DOWN = { turn: 0, raised: Math.PI / 6 }
/** Straight ahead, from low down. */
const AHEAD = { turn: (-3 * Math.PI) / 4, raised: 0.38 }
const DEG = Math.PI / 180
/** Downtown San José: East Santa Clara Street where Fifth Street meets it, with City Hall's open square on its near side; South Market Street at the great hotel, before the Plaza de César Chávez; and from that first crossing over the square to City Hall's own round hall. */
const SITES = { street: { x: 5166, z: -128, turn: 63.3 * DEG }, fire: { x: 5283, z: 555, turn: -26.2 * DEG }, dawn: { x: 5166, z: -128, turn: -26.9 * DEG } }
/** One after another, with no gap: from the dark into the dark. */
export const SCENES: readonly Scene[] = [
  {
    key: 'hall',
    set: 'hall',
    from: 0,
    to: 15.4,
    eyes: [
      { x: 2.2, z: 22, wide: 23, turn: -0.46, raised: 0.52 },
      { x: 0, z: -4.6, wide: 23, turn: -0.46, raised: 0.52 },
    ],
  },
  { key: 'street', at: SITES.street, sun: NIGHT, day: [0.42, 0.04], cloud: 0.35, fog: 0, wind: [2, 1], from: 15.4, to: 32, eyes: [{ x: -42, z: -6.5, wide: 36, ...ACROSS }, { x: -13, z: -6.5, wide: 36, ...ACROSS }] },
  { key: 'fire', at: SITES.fire, sun: NIGHT, day: [0.06, 0.06], cloud: 0.5, fog: 0, wind: [1.5, 0.6], from: 32, to: 44.8, eyes: [{ x: -5, z: -4.4, wide: 27, ...DOWN }, { x: -9.5, z: -6, wide: 25, ...DOWN }] },
  {
    key: 'cellar',
    set: 'cellar',
    from: 44.8,
    to: 57.5,
    eyes: [
      { x: -0.9, z: 0.4, wide: 14, turn: -0.3, raised: 0.56 },
      { x: 0.7, z: -0.2, wide: 14, turn: -0.3, raised: 0.56 },
    ],
  },
  { key: 'dawn', at: SITES.dawn, sun: { height: 16, azimuth: 210 }, day: [0.62, 1], cloud: 0.1, fog: 0.08, wind: [1.2, 0.4], from: 57.5, to: 70, eyes: [{ x: 18, z: -2.5, wide: 26, ...AHEAD }, { x: 40, z: -2.5, wide: 32, ...AHEAD }] },
]
export const OPENING_S = SCENES.at(-1)!.to

/** A phone held upright sees so much of that width: it is narrow, and what there is to see is in the middle. */
export const UPRIGHT_K = 0.52
/** A screen wider for its height than this sees more of that width, up to so much: what stands high is not cut off. */
export const SCREEN_ASPECT = 1.6
export const WIDE_K_MAX = 1.3
/** From the dark, and into it, at each end of a scene (s); what is said comes and goes in so long (s). */
export const DIP_S = 0.75
export const CAPTION_FADE_S = 0.6

/** The model breaks out so far into the hall (s), and the lamps it has go red from it on outward, this fast (m/s). */
export const ESCAPE_S = 11.15
export const ESCAPE_V = 13
/** The street loses its lights from then on (s into the scene), and gets them back in the scene after it; so fast (m/s): each lamp in the picture as its breaker is heard to fall, and to close. */
export const BLACKOUT_S = 7
export const BLACKOUT_V = 21
export const RELIT_S = 7
export const RELIT_V = 13.2
/** The ranks at the end of the street come on (s); they stand still a moment more, and set out as one: their first three steps are heard as they fall (s after). */
export const RANKS_S = 65
export const RANKS_OFF_S = 1.27
export const RANKS_V = 1.024

/** What is heard, one sound at a time: when (s), and how far off (m). */
export const CUES: readonly { at: number; name: Sound; far: number; k?: number; /** Which of its recordings. */ cut?: number }[] = [
  // (Those who cry out and run are in it.)
  { at: 11, name: 'opening-escape', far: 0 },
  ...running(15.8, 3.4, 'run-asphalt', 3),
  { at: 16.6, name: 'robot-siren', far: 24 },
  { at: 18.2, name: 'robot-run', far: 6 },
  { at: 22, name: 'opening-blackout', far: 0 },
  { at: 33, name: 'opening-repair', far: 6 },
  { at: 39, name: 'opening-power', far: 0 },
  { at: 47, name: 'opening-typing', far: 6, cut: 0 },
  { at: 52, name: 'opening-typing', far: 6, cut: 1 },
  { at: RANKS_S, name: 'opening-ranks', far: 0 },
]
/** The sounds that are its alone: broken off with it. */
export const OPENING_SOUNDS = /^opening-/
/** Broken off, it is dark so soon (s). */
export const LEAVE_S = 0.35
/** Some who run: their steps, from when on (s) and for how long. */
function running(from: number, s: number, name: Sound, far: number) {
  return Array.from({ length: Math.round(s * 5) }, (_, i) => ({ at: from + i / 5 + (i % 3) * 0.03, name, far: far + (i / 5) * 2 }))
}
/** How far off a demolisher comes along the street on its tracks, `s` in; null: it does not. */
export const tracksAt = (s: number) => (s >= 20 && s < 22 ? 10 - 2 * (s - 20) : null)
/** And what goes on being heard, in each scene; on the street, once its lights are out, no more than the wind. */
export const HEARD: Record<SceneKey, Partial<Around>> = { hall: { servers: 1 }, street: { wind: 0.3, march: 1 }, fire: { wind: 0.12, fire: 0.6 }, cellar: { computers: 1 }, dawn: { wind: 0.6 } }
const QUIET: Partial<Around> = { wind: 0.3 }
export const heardAt = (s: number): Partial<Around> => {
  const { key, from } = SCENES[sceneAt(s)]
  return key === 'street' && s - from > BLACKOUT_S + 1.6 ? QUIET : HEARD[key]
}

export const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** How far on a glide is, `k` of its time: it sets out and comes to rest slowly, but never stands. */
const glide = (k: number) => mix(k, k * k * (3 - 2 * k), 0.6)

/** Where the camera is, so much of the way through a scene (0 to 1). */
export function eyeAt([a, b]: Scene['eyes'], share: number): Eye {
  const k = glide(Math.min(1, Math.max(0, share)))
  return { x: mix(a.x, b.x, k), z: mix(a.z, b.z, k), wide: mix(a.wide, b.wide, k), turn: mix(a.turn, b.turn, k), raised: mix(a.raised, b.raised, k) }
}
/** Which scene it is, `s` in, by its place among them: the last, once it is over. */
export const sceneAt = (s: number) => {
  const n = SCENES.findIndex((scene) => s < scene.to)
  return n < 0 ? SCENES.length - 1 : n
}
/** How dark the picture is (0 to 1). */
export function darkAt(s: number) {
  const { from, to } = SCENES[sceneAt(s)]
  const k = Math.min(1, Math.max(0, Math.min(s - from, to - s) / DIP_S))
  return 1 - k * k * (3 - 2 * k)
}
export const captionAt = (s: number): CaptionKey | null => CAPTIONS.find((c) => s >= c.from && s < c.to)?.key ?? null
/** How much of what is said is there (0 to 1), as it comes and goes. */
export function captionShown(s: number) {
  const c = CAPTIONS.find((c) => s >= c.from && s < c.to)
  return c ? Math.min(1, (s - c.from) / CAPTION_FADE_S, (c.to - s) / CAPTION_FADE_S) : 0
}
