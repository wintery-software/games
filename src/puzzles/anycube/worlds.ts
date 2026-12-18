// anycube's six chapters, five levels each, and the world each is set in: what its columns are made of, the sky
// round it (which they mirror), the sun, and what lies below the board. All the light is the engine's: a sky
// that the surfaces reflect, a sun that casts the shadows, light thrown back from round about, and the lava's
// and the black hole's own glow lighting what is near them (see CLAUDE.md).

import type { SurfaceKind } from './textures'

/** What lies below the board, the columns' feet lost in it: still water's haze, a canyon's mist, a sea of lava, a desert's dust, clouds, space. */
export type Below = 'water' | 'mist' | 'lava' | 'desert' | 'clouds' | 'space'

export type World = {
  name: string
  /** The columns: their surface, colour over it, how rough and how metal, and a clear coat (0: none). */
  surface: SurfaceKind
  color: string
  roughness: number
  metalness: number
  clearcoat: number
  /** The sky: straight up, at the horizon, and below it. */
  sky: [string, string, string]
  /** The sun: its colour, how strong (a factor on the rig's key), how high and from where (degrees). */
  sun: { color: string; k: number; elevation: number; azimuth: number }
  /** The light from all round: the sky's and the ground's colours, how strong (a factor on the rig's). */
  bounce: { sky: string; ground: string; k: number }
  /** How strongly the surfaces mirror the sky (a factor on the rig's). */
  env: number
  /** Haze: its colour and how thick (0: none). */
  haze: { color: string; k: number }
  below: Below
  /** Its dust's colour: its stone's, ground fine. */
  dust: string
  /** The line round the head where a column hides it: one that stands out from the columns. */
  outline: string
}

export const WORLDS: World[] = [
  {
    name: '石阶',
    surface: 'sandstone',
    color: '#ffffff',
    roughness: 1,
    metalness: 0,
    clearcoat: 0,
    sky: ['#26345a', '#f2a466', '#2b221f'],
    sun: { color: '#ffc58f', k: 1.15, elevation: 28, azimuth: -60 },
    bounce: { sky: '#8ea2c8', ground: '#4a3527', k: 1.6 },
    env: 1.6,
    haze: { color: '#b98e78', k: 0.25 },
    below: 'water',
    dust: '#dcbf9c',
    outline: '#ffffff',
  },
  {
    name: '裂谷',
    surface: 'slate',
    color: '#ffffff',
    roughness: 1,
    metalness: 0,
    clearcoat: 0,
    sky: ['#4f6072', '#c4cdd6', '#3b4148'],
    sun: { color: '#dfe8f5', k: 0.8, elevation: 52, azimuth: 35 },
    bounce: { sky: '#b9c6d4', ground: '#2a2f35', k: 2.4 },
    env: 1.8,
    haze: { color: '#8f9aa6', k: 0.8 },
    below: 'mist',
    dust: '#a3abb4',
    outline: '#ffffff',
  },
  {
    name: '岩浆',
    surface: 'obsidian',
    color: '#ffffff',
    roughness: 1,
    metalness: 0,
    clearcoat: 0.6,
    sky: ['#0c0606', '#4a170a', '#1a0603'],
    sun: { color: '#ff9b6a', k: 0.35, elevation: 60, azimuth: -20 },
    bounce: { sky: '#3a1a14', ground: '#ff5a1a', k: 1.2 },
    env: 1.4,
    haze: { color: '#2a0d06', k: 0.45 },
    below: 'lava',
    dust: '#94857d',
    outline: '#ffffff',
  },
  {
    name: '地震',
    surface: 'clay',
    color: '#ffffff',
    roughness: 1,
    metalness: 0,
    clearcoat: 0,
    sky: ['#7d9cc0', '#e6c49a', '#7a4a32'],
    sun: { color: '#fff1d6', k: 1.25, elevation: 64, azimuth: 120 },
    bounce: { sky: '#b6c6d8', ground: '#a0603e', k: 1.6 },
    env: 1.2,
    haze: { color: '#cfa77e', k: 0.7 },
    below: 'desert',
    dust: '#cfa382',
    outline: '#ffffff',
  },
  {
    name: '错觉',
    surface: 'marble',
    color: '#ffffff',
    roughness: 1,
    metalness: 0,
    clearcoat: 0.3,
    sky: ['#e9a7a9', '#fde3d4', '#f2c6c0'],
    sun: { color: '#fff4ea', k: 0.9, elevation: 45, azimuth: -100 },
    bounce: { sky: '#ffe9e4', ground: '#d99aa0', k: 2.2 },
    env: 1.5,
    haze: { color: '#f7d5cf', k: 0.9 },
    below: 'clouds',
    dust: '#f1e9e3',
    outline: '#544a55',
  },
  {
    name: '视界',
    surface: 'metal',
    color: '#d5d9e2',
    roughness: 0.75,
    metalness: 0.35,
    clearcoat: 0,
    sky: ['#03030a', '#1a1230', '#0b0716'],
    sun: { color: '#c4d2ff', k: 1.8, elevation: 50, azimuth: -150 },
    bounce: { sky: '#3a3f66', ground: '#3a2210', k: 2.6 },
    env: 6,
    haze: { color: '#1a1230', k: 0.5 },
    below: 'space',
    dust: '#a2a7b8',
    outline: '#ffffff',
  },
]

/** How many levels a chapter has. */
export const CHAPTER_LEVELS = 5

/** The world level `i` (from 0) is set in. */
export const worldOf = (i: number) => WORLDS[Math.min(WORLDS.length - 1, Math.floor(i / CHAPTER_LEVELS))]
