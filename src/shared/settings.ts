// The player's choices, kept in this browser.

import { isLocale, type Locale } from '../i18n/locales'
import { LEVELS, type Level } from './levels'
import { PAD_STYLES, type PadStyle } from './pad'

/** How the controls look: the kit's liquid glass, or plain (shadcn/ui; components/kit.tsx). */
export type Look = 'glass' | 'plain'

export const LOOKS: readonly Look[] = ['glass', 'plain']

/** How small the squares of Weat's picture are, and how sharp its shadows. */
export const SHARPNESSES = ['low', 'medium', 'high'] as const
export type Sharpness = (typeof SHARPNESSES)[number]
export const SHADOWS = ['off', 'low', 'high'] as const
export type Shadows = (typeof SHADOWS)[number]

/** How Weat's food and medicine are used: begun by a press, or only for as long as it is held. */
export const USE_BY = ['press', 'hold'] as const
export type UseBy = (typeof USE_BY)[number]

/** Weat's camera: free, it stays as the player turned it; else north is straight up, or it turns until the way they go is. */
export const CAMERAS = ['north', 'forward', 'free'] as const
export type Camera = (typeof CAMERAS)[number]

/** The kinds Weat's sounds are of: each has a volume of its own beside the others. */
export const SOUND_KINDS = ['guns', 'people', 'machines', 'cars', 'surroundings', 'talk', 'page'] as const
export type SoundKind = (typeof SOUND_KINDS)[number]
export type SoundVolumes = Readonly<Record<SoundKind, number>>

export type Settings = {
  /** The language of the screens written in more than one (i18n/); null: the browser's. */
  locale: Locale | null
  look: Look
  music: boolean
  effects: boolean
  /** How loud each is while it is on, 1 to 100, where a game lets it be set (Weat). */
  musicVolume: number
  effectsVolume: number
  /** Weat: how loud each kind of sound is beside the others, 0 to 100. */
  soundVolumes: SoundVolumes
  /** After-contact lines: where the object ball goes, and the cue ball off it. The aim line and the ghost ball always show. Online, the room's creator sets it for both players. */
  assist: boolean
  /** Letting go of the power slider does not strike; a button does. Against stray touches. */
  shootButton: boolean
  /** The table's light and shadows follow the device's lean (motion sensor). */
  tilt: boolean
  clockOn: boolean
  /** Seconds a shot may take. Online, the room's creator sets it for both players. */
  clock: number
  /** The computer's level. */
  level: Level
  /** On a phone, how the pad's ways are held (shared/pad.ts). */
  pad: PadStyle
  /** Weat: a step up is jumped for the player as they come to it. */
  autoJump: boolean
  /** Weat: how food and medicine are used. */
  useBy: UseBy
  /** Weat: what each thing in the pack and the stores weighs is shown on it. */
  isWeightShown: boolean
  /** Weat: how the camera turns, on foot and at the wheel. */
  walkingCamera: Camera
  drivingCamera: Camera
  /** Weat: the frame rate, and how long the way to the server and back takes, are shown on the screen. */
  isFpsShown: boolean
  isLatencyShown: boolean
  /** Weat: how finely the picture is drawn is left to the game (src/weat/autoPicture.ts); else, as chosen here. */
  isPictureAuto: boolean
  /** How small the squares of its picture are, and how sharp its shadows; null: as suits the device. */
  sharpness: Sharpness
  shadows: Shadows | null
}

export const CLOCKS = [15, 30, 45, 60] as const

const KEY = 'games:settings'
/**
 * The look the player chose, kept by itself: glass was the default until 2026-12-19, and every save of the settings
 * kept it with them, so the look there was never a choice; it is not read.
 */
const LOOK_KEY = 'games:look'

/** Before the player has chosen anything (and off the browser, where nothing is kept). */
export const DEFAULTS: Settings = { locale: null, look: 'plain', music: true, effects: true, musicVolume: 100, effectsVolume: 100, soundVolumes: Object.fromEntries(SOUND_KINDS.map((kind) => [kind, 100])) as SoundVolumes, assist: true, shootButton: false, tilt: true, clockOn: true, clock: 30, level: 'normal', pad: 'stick', autoJump: true, useBy: 'press', isWeightShown: false, walkingCamera: 'free', drivingCamera: 'free', isFpsShown: false, isLatencyShown: false, isPictureAuto: true, sharpness: 'medium', shadows: null }

export function loadSettings(): Settings {
  // The single sound switch there was before.
  const sound = localStorage.getItem('games:sound') !== 'off'
  const base: Settings = { ...DEFAULTS, music: sound, effects: sound }
  try {
    const { look: _, ...saved } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>
    const s = { ...base, ...saved, look: (localStorage.getItem(LOOK_KEY) ?? DEFAULTS.look) as Look }
    if (!(CLOCKS as readonly number[]).includes(s.clock)) s.clock = 30
    if (!LEVELS.includes(s.level)) s.level = 'normal'
    if (!isLocale(s.locale)) s.locale = null
    if (!LOOKS.includes(s.look)) s.look = DEFAULTS.look
    for (const k of ['musicVolume', 'effectsVolume'] as const) if (!(s[k] >= 1 && s[k] <= 100)) s[k] = DEFAULTS[k]
    s.soundVolumes = Object.fromEntries(SOUND_KINDS.map((kind) => [kind, s.soundVolumes?.[kind] >= 0 && s.soundVolumes[kind] <= 100 ? s.soundVolumes[kind] : 100])) as SoundVolumes
    if (!PAD_STYLES.includes(s.pad)) s.pad = 'stick'
    if (!USE_BY.includes(s.useBy)) s.useBy = DEFAULTS.useBy
    for (const k of ['walkingCamera', 'drivingCamera'] as const) if (!CAMERAS.includes(s[k])) s[k] = DEFAULTS[k]
    if (!SHARPNESSES.includes(s.sharpness)) s.sharpness = DEFAULTS.sharpness
    if (s.shadows && !SHADOWS.includes(s.shadows)) s.shadows = DEFAULTS.shadows
    return s
  } catch {
    return base
  }
}

export function saveSettings({ look, ...s }: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s))
  localStorage.setItem(LOOK_KEY, look)
}
