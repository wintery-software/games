// The models of what is cooked at home (dishes.ts), each on its plate or in its bowl, of their real sizes (m), a
// little larger, as gearModel.ts makes the rest.

import type { DISHES } from './dishes'
import type { Builder } from './model'

type Make = (b: Builder) => void

const CHINA = '#eef0ec'
/** How high the food on a plate lies, and in a bowl. */
const ON_PLATE = 0.045
const IN_BOWL = 0.13

const plate = (b: Builder, r = 0.25) => {
  b.tube('#d5dad8', 0, 0.01, 0, r * 0.6, 0.02)
  b.tube(CHINA, 0, 0.03, 0, r, 0.022)
  b.tube('#dfe3df', 0, 0.038, 0, r * 0.74, 0.012)
}
const bowl = (b: Builder, tone = '#3e6a8a') => {
  b.tube(CHINA, 0, 0.015, 0, 0.09, 0.03)
  b.tube(tone, 0, 0.055, 0, 0.15, 0.06)
  b.tube(tone, 0, 0.105, 0, 0.19, 0.05)
}
/** So many bits heaped within `r`, highest in the middle. */
const heap = (b: Builder, tones: readonly string[], n: number, r: number, y: number, h: number, size: number, x = 0, z = 0) => {
  for (let i = 0; i < n; i++) {
    const [a, k] = [i * 2.4, Math.sqrt((i + 0.5) / n)]
    b.part('clump', b.pick(tones), x + Math.cos(a) * r * k, y + h * (1 - k * k), z + Math.sin(a) * r * k, size, size * 0.7, size, i, i)
  }
}
/** Noodles: loops lying over each other. */
const noodles = (b: Builder, tone: string) => {
  heap(b, [tone], 12, 0.12, ON_PLATE + 0.015, 0.05, 0.05)
  for (let i = 0; i < 16; i++) {
    const [a, y] = [i * 1.7, ON_PLATE + 0.045 + (i % 4) * 0.012]
    b.beam([Math.cos(a) * 0.14, y, Math.sin(a) * 0.14], [Math.cos(a + 2.1) * 0.11, y + 0.015, Math.sin(a + 2.1) * 0.11], 0.016, i % 2 ? tone : '#f0d58c')
  }
}
const rice = (b: Builder, tones: readonly string[] = ['#f4f1e6', '#ebe6d6'], y = IN_BOWL, x = 0) => heap(b, tones, 20, 0.13, y, 0.05, 0.045, x)
const friedEgg = (b: Builder, x: number, z: number) => {
  b.part('ball', '#f7f4ea', x, ON_PLATE + 0.008, z, 0.09, 0.014, 0.08)
  b.part('ball', '#f0ac2e', x, ON_PLATE + 0.02, z, 0.034, 0.024, 0.034)
}
const wedges = (b: Builder, n: number, r: number, x = 0, z = 0) => {
  for (let i = 0; i < n; i++) b.part('box', b.pick(['#d9a644', '#e4b858', '#c98f35']), x + Math.cos(i * 2.4) * r * Math.sqrt(i / n), ON_PLATE + 0.02 + (i % 3) * 0.022, z + Math.sin(i * 2.4) * r * Math.sqrt(i / n), 0.085, 0.034, 0.038, 0, i * 1.3, 0.1)
}
const tomatoes = (b: Builder, y: number, n = 5) => {
  for (let i = 0; i < n; i++) b.part('ball', '#cf3d2c', Math.cos(i * 1.4) * 0.09, y, Math.sin(i * 1.4) * 0.09, 0.03, 0.02, 0.03)
}
const herbs = (b: Builder, y: number) => {
  for (let i = 0; i < 6; i++) b.part('bit', '#5a9440', Math.cos(i * 2.2) * 0.07, y, Math.sin(i * 2.2) * 0.07, 0.022, 0.01, 0.014, 0, i)
}

export const DISH_MODELS: Record<keyof typeof DISHES, Make> = {
  scrambledEggs: (b) => (plate(b), heap(b, ['#f3cf55', '#f7dc78', '#e9bd3e'], 22, 0.14, ON_PLATE + 0.01, 0.06, 0.05), herbs(b, ON_PLATE + 0.1)),
  baconAndEggs: (b) => {
    plate(b)
    friedEgg(b, -0.09, -0.05)
    friedEgg(b, 0.05, -0.09)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) b.box(0.052, 0.014, 0.04, j % 2 ? '#c9694e' : '#9c3a2c', -0.1 + j * 0.05, ON_PLATE + (j % 2) * 0.012, 0.04 + i * 0.048, 0.1)
  },
  friedPotatoes: (b) => (plate(b), wedges(b, 20, 0.15), herbs(b, ON_PLATE + 0.09)),
  grilledCheese: (b) => {
    plate(b)
    for (const [y, h, c, w] of [[0, 0.045, '#c68a3c', 0.27], [0.045, 0.025, '#f2bd3f', 0.29], [0.07, 0.045, '#cf9444', 0.27]] as const) b.box(w, h, w * 0.85, c, 0, ON_PLATE + y, 0, 0.3)
    for (const x of [-0.07, 0, 0.07]) b.box(0.016, 0.006, 0.2, '#8a5522', x, ON_PLATE + 0.114, -x * 0.3, 0.3)
  },
  tomatoPasta: (b) => (plate(b), noodles(b, '#e6c56c'), heap(b, ['#cf4a2c', '#dd6238'], 9, 0.07, ON_PLATE + 0.08, 0.02, 0.035), tomatoes(b, ON_PLATE + 0.09), herbs(b, ON_PLATE + 0.125)),
  tunaPasta: (b) => (plate(b), noodles(b, '#e6c56c'), heap(b, ['#d9b59a', '#c99d80', '#e6cbb4'], 11, 0.08, ON_PLATE + 0.08, 0.03, 0.036), herbs(b, ON_PLATE + 0.13)),
  bolognese: (b) => (plate(b), noodles(b, '#e6c56c'), heap(b, ['#8a3a22', '#a04a2a', '#742c1a'], 18, 0.1, ON_PLATE + 0.08, 0.04, 0.038), heap(b, ['#f4e7c0'], 5, 0.04, ON_PLATE + 0.135, 0.01, 0.014)),
  friedRice: (b) => {
    bowl(b, '#b5402f')
    rice(b, ['#e9cf94', '#dfbf7c', '#f0dcae'])
    for (let i = 0; i < 12; i++) b.part('bit', b.pick(['#f3c93f', '#5f9a45', '#f3c93f']), Math.cos(i * 2.4) * 0.03 * Math.sqrt(i), IN_BOWL + 0.085 - i * 0.003, Math.sin(i * 2.4) * 0.03 * Math.sqrt(i), 0.026, 0.018, 0.022, 0, i)
  },
  chickenRice: (b) => {
    bowl(b)
    rice(b)
    for (let i = 0; i < 5; i++) b.part('box', i % 2 ? '#d99a55' : '#c98442', -0.08 + i * 0.04, IN_BOWL + 0.075, 0.02, 0.03, 0.035, 0.13, 0.15, 0.2, -0.3)
    herbs(b, IN_BOWL + 0.1)
  },
  salmonRice: (b) => {
    plate(b)
    heap(b, ['#f4f1e6', '#ebe6d6'], 16, 0.08, ON_PLATE + 0.01, 0.05, 0.042, -0.1)
    b.box(0.11, 0.05, 0.22, '#e8845a', 0.08, ON_PLATE, 0, 0.2)
    for (const z of [-0.06, 0, 0.06]) b.box(0.112, 0.052, 0.012, '#f3b492', 0.08 + z * 0.2, ON_PLATE, z, 0.2)
    b.part('tube', '#f0d548', 0.08, ON_PLATE + 0.056, 0, 0.034, 0.008)
  },
  steakPotatoes: (b) => {
    plate(b, 0.27)
    b.part('ball', '#6f3a26', -0.05, ON_PLATE + 0.03, -0.02, 0.15, 0.036, 0.1, 0, 0.3)
    for (const x of [-0.11, -0.05, 0.01]) b.box(0.012, 0.008, 0.13, '#3c1e14', x, ON_PLATE + 0.06, -0.02, 0.6)
    wedges(b, 9, 0.07, 0.15, 0.05)
    herbs(b, ON_PLATE + 0.08)
  },
  burger: (b) => {
    b.tube('#c98a42', 0, 0.03, 0, 0.16, 0.06)
    b.tube('#7fb04a', 0, 0.07, 0, 0.18, 0.02)
    b.tube('#cf4a36', 0, 0.09, 0, 0.155, 0.022)
    b.tube('#5f3222', 0, 0.12, 0, 0.165, 0.045)
    b.box(0.28, 0.014, 0.28, '#f2b83a', 0, 0.143, 0, 0.5)
    b.part('ball', '#cf9048', 0, 0.157, 0, 0.168, 0.105, 0.168)
    for (let i = 0; i < 12; i++) b.part('bit', '#f4e4bc', Math.cos(i * 2.4) * 0.03 * Math.sqrt(i), 0.262 - i * 0.0035, Math.sin(i * 2.4) * 0.03 * Math.sqrt(i), 0.014, 0.008, 0.01, 0, i)
  },
  pizza: (b) => {
    plate(b, 0.28)
    b.tube('#c98a42', 0, ON_PLATE + 0.012, 0, 0.235, 0.032)
    b.tube('#efc35c', 0, ON_PLATE + 0.022, 0, 0.205, 0.024)
    for (let i = 0; i < 9; i++) b.tube('#a8332b', Math.cos(i * 2.4) * 0.058 * Math.sqrt(i), ON_PLATE + 0.037, Math.sin(i * 2.4) * 0.058 * Math.sqrt(i), 0.032, 0.01)
    herbs(b, ON_PLATE + 0.045)
  },
}
