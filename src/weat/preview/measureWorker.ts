// Guns are measured here, aside from the page (measure.ts): the last thing asked for, in the order it is of use, each part
// told as soon as it is done.

import { type NumberEdits, setNumbers } from '../numbers'
import type { RobotKind } from '../robots'
import type { Of } from './held'
import { type Measured, measured, perShotAt } from './measure'

/** Those guns, against that kind so far off; and what a shot of each does at every one of `fars`. `numbers`: those the game's functions go by, as edited. */
export type Ask = { of: readonly Of[]; numbers: NumberEdits; target: RobotKind; far: number; fars: readonly number[] }
export type Answer = { measured: readonly Measured[]; /** For each gun, at each of `fars` that has been done. */ curves: readonly (readonly number[])[] }

let latest = 0
/** (What is asked meanwhile is heard.) */
const breath = () => new Promise((done) => setTimeout(done))

onmessage = async ({ data }: MessageEvent<Ask>) => {
  const { of, numbers, target, far, fars } = data
  setNumbers(numbers)
  const mine = ++latest
  const answer = { measured: [] as Measured[], curves: of.map((): number[] => []) }
  for (const one of of) {
    answer.measured.push(measured(one, target, far))
    await breath()
    if (mine !== latest) return
  }
  postMessage(answer satisfies Answer)
  for (const at of fars) {
    of.forEach((one, i) => answer.curves[i].push(perShotAt(one, target, at)))
    await breath()
    if (mine !== latest) return
  }
  postMessage(answer satisfies Answer)
}
