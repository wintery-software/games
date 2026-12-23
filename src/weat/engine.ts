// How a car's engine sounds at a speed: two recordings of one engine, idling and running, laid one over the other.
// Both are played so fast that they turn alike, so from standing to full speed it is one engine, turning ever faster.

/** Their files, where in each it goes round (s), and how often the engine fires in it (Hz). (scripts/weat-engine-sounds.mjs says the first two.) */
export const ENGINE_LOOPS = {
  idle: { file: 'weat/engine-idle.mp3', at: [0.5, 6.489], hz: 48 },
  run: { file: 'weat/engine-run.mp3', at: [0.5, 4.025], hz: 95 },
} as const
/** As fast as a car is driven (m/s). */
const FULL_V = 17
/** How often it fires, standing and at full speed; and so much more under gas (Hz). */
const IDLE_HZ = 45
const TOP_HZ = 112
const PULLS_HZ = 5
/** Between these speeds the one gives way to the other (m/s). */
const [FROM_V, TO_V] = [0.5, 7]
/** How loud it is, standing, at full speed, and so much more under gas (of 1). */
const IDLE_K = 0.5
const TOP_K = 0.85
const PULLS_K = 0.15

type Turning = { rate: number; k: number }
export function engineAt(v: number, isPulling: boolean): { idle: Turning; run: Turning } {
  const share = Math.min(1, Math.abs(v) / FULL_V)
  // (Soon faster at first, then less and less.)
  const hz = IDLE_HZ + (TOP_HZ - IDLE_HZ) * share ** 0.75 + (isPulling ? PULLS_HZ : 0)
  const k = IDLE_K + (TOP_K - IDLE_K) * share + (isPulling ? PULLS_K : 0)
  const over = Math.min(1, Math.max(0, (Math.abs(v) - FROM_V) / (TO_V - FROM_V)))
  const turned = (part: keyof typeof ENGINE_LOOPS, of: number) => ({ rate: hz / ENGINE_LOOPS[part].hz, k: k * of })
  return { idle: turned('idle', Math.cos((over * Math.PI) / 2)), run: turned('run', Math.sin((over * Math.PI) / 2)) }
}
