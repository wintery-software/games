import { readdirSync } from 'node:fs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

// The sounds as they are played: every one has its recordings, no take comes twice running, a hard knock is louder.

const played: { url: string; gain: number; rate: number }[] = []
const node = () => ({ connect: (n: unknown) => n })
const param = () => ({ value: 0 })
const context = {
  state: 'running',
  currentTime: 0,
  destination: {},
  decodeAudioData: async (b: unknown) => b,
  createDynamicsCompressor: () => ({ ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
  createGain: () => ({ ...node(), gain: param() }),
  createStereoPanner: () => ({ ...node(), pan: param() }),
  createBufferSource() {
    const s = { buffer: '', playbackRate: param(), gain: null as { gain: { value: number } } | null, connect: (g: { gain: { value: number } }) => ((s.gain = g), g), start: () => played.push({ url: s.buffer, gain: s.gain!.gain.value, rate: s.playbackRate.value }) }
    return s
  },
}

const asked = new Set<string>()
vi.mock('@/components/audio', () => ({ audio: () => context, onAudio: (f: (c: unknown) => void) => (f(context), () => {}) }))
vi.mock('@/layouts/files', () => ({ bytes: async (url: string) => (asked.add(url), url) }))

const nameOf = (url: string) => url.replace(/.*\/|\.mp3.*/g, '')

let sound: typeof import('@/puzzles/anycube/sound')
beforeEach(async () => {
  sound = await import('@/puzzles/anycube/sound')
  sound.prepareSounds()
  await new Promise((r) => setTimeout(r))
})
afterEach(() => void (played.length = 0))

test('asks for every recording there is, and for none that is not there', () => {
  const files = readdirSync('public/sounds/anycube').map((f) => f.replace('.mp3', ''))
  expect([...asked].map(nameOf).sort()).toEqual(files.sort())
})

test('no take twice running, and each of them heard', () => {
  for (let i = 0; i < 200; i++) sound.playSound('slide')
  const names = played.map((p) => nameOf(p.url))
  expect(names).toHaveLength(200)
  expect(new Set(names)).toEqual(new Set(['slide-1', 'slide-2', 'slide-3']))
  expect(names.some((n, i) => n === names[i - 1])).toBe(false)
})

test('a soft knock is softer than a hard one', () => {
  sound.playSound('impact', 0.25)
  sound.playSound('impact', 1)
  expect(played[0].gain).toBeLessThan(played[1].gain / 2)
})

test('the black hole is silent as the picture goes black, however long that takes', () => {
  sound.playSound('win', 2.65)
  sound.playSound('win', 5.3)
  expect(played.map((p) => p.rate)).toEqual([1, 0.5])
})

test('columns torn at one moment are heard once', () => {
  sound.playSound('tear')
  sound.playSound('tear')
  expect(played).toHaveLength(1)
})

test('nothing is heard with the sound off', () => {
  sound.setSound(false)
  sound.playSound('land')
  sound.setSound(true)
  expect(played).toHaveLength(0)
})
