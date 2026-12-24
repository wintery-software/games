// What the world does harm by, whatever it is done to: how much one blow or shot differs from the next, and what is left of
// an explosion so far from it.

import { numbers } from './numbers'

/** No blow and no shot is quite as hard as another: so many times what it is told to do, from `least`, up to `more` more. */
const VARIED = numbers('varied', { least: 0.85, more: 0.3 }, { least: [0, 3], more: [0, 3] })
export const varied = (rnd: () => number) => VARIED.least + rnd() * VARIED.more

/** What an explosion does at its middle: to a person, to a robot, and to a car. It reaches so much farther (`over`, m) than it breaks the land. */
export const BLAST = numbers('blast', { people: 85, robots: 150, cars: 700, over: 1.2 }, { people: [0, 2000], robots: [0, 5000], cars: [0, 10_000], over: [0, 10] })
/** How hard it is so far from its middle, 1 there; `force`: of a bomb's. (Under 0: it does not come so far.) */
export const blastAt = (far: number, r: number, force = 1) => force * (1 - far / (r + BLAST.over))
