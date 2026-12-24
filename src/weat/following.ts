// The camera following whoever it is on, if the player chose so in the settings: it turns until the way they go is
// straight up. Angles in radians, leftward positive: 0 is straight up the picture.
//
// On foot the way they go is itself told by the picture (a key, or the stick, says "to the right on the screen"), so a
// camera that simply went after it would turn for as long as the key is held, and they would walk in circles. So what it
// has turned for a push is taken off that push: they go straight on over the ground, and to the right is one turn to the
// right, however long it is held. Pushed anew, it is a turn anew. Backwards it does not turn at all.
//
// At the wheel it goes after the front of the car, which nothing on the screen turns.

/** A push so far off straight up is turned all the way to; from there on ever less, and by the second not at all. */
const SIDE = Math.PI / 2
const BACK = (3 * Math.PI) / 4
/** Only a way so far off is turned to, kept to for so long (s): a trembling thumb does not turn the picture, nor does a key only touched. Within the last, it is there. */
const FOOT_FROM = (12 * Math.PI) / 180
const CAR_FROM = (3 * Math.PI) / 180
const FOOT_AFTER_S = 0.08
const DONE = Math.PI / 180
/** A push that changes faster than about this is a new one (rad, and how soon the old is forgotten, 1/s). */
const NEW_PUSH = (20 * Math.PI) / 180
const FORGET_K = 25
/** Following no more, how soon what it turned for a push is given back (1/s). */
const GIVE_BACK_K = 6
/** After the player has turned the camera, or has aimed, they go on for so long before it follows again (s). */
const AGAIN_S = 0.2
/** How soon it is there (1/s), at the most how fast it turns (rad/s): at once, as the player sees it, a quarter turn in about half a second (the user's word, 2026-12-24: no delay). */
export const FOOT_LEAD = { k: 9, most: 5.5 }
export const CAR_LEAD = { k: 14, most: 6 }
/** Slower than this a car is not followed (m/s). */
const CAR_V = 0.5

const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** What the camera is to turn by itself: how much further, how soon, how fast at the most. */
export type Lead = { far: number; k: number; most: number }

/** How far the camera turns in all for a push. */
const wanted = (push: number) => {
  const off = Math.abs(push)
  return Math.sign(push) * (off <= SIDE ? off : (SIDE * Math.max(0, BACK - off)) / (BACK - SIDE))
}

export class Following {
  isOn = false
  /** How far it has turned for the push there is. */
  private done = 0
  /** The push, as it was lately, and for how long it has been about the same (s). */
  private lately: number | null = null
  private steadyS = 0
  private isTurning = false
  private waitS = 0
  /** The push there was as it last followed; null: it has changed since. */
  private heldAt: number | null = null

  /** The way pushed on the screen (null: none), as the way they are to go on it. (Told to follow no more, it keeps what it has turned for a push for as long as that is held: they go on as they went.) */
  wayOf(push: number | null) {
    if (push === null) return (this.done = 0)
    const most = wanted(push)
    this.done = Math.min(Math.max(this.done, Math.min(0, most)), Math.max(0, most))
    return push - this.done
  }
  /** The camera has turned so much by itself after them; and so much to a way asked for, which only takes back what it had turned. */
  went(rad: number, asked = 0) {
    this.done += rad
    const back = this.done + asked
    if (asked * this.done < 0) this.done = back * this.done > 0 ? back : 0
  }
  /** What it is to do now, `dt` s on; null: nothing. `isHeld`: the player turns it, or aims. `push`: the way pushed on foot, null while they do not go on; `car`: how far off straight up its front is, and how fast it goes. */
  lead(dt: number, isHeld: boolean, push: number | null, car: { off: number; v: number } | null): Lead | null {
    const isGoing = car ? Math.abs(car.v) > CAR_V : push !== null
    if (isHeld) this.waitS = AGAIN_S
    else if (isGoing) this.waitS = Math.max(0, this.waitS - dt)
    if (!this.isOn) this.forget(dt, push)
    else this.heldAt = push
    if (!this.isOn || !isGoing) this.lately = null
    if (!this.isOn || !isGoing || this.waitS) return (this.isTurning = false), null
    if (car) return this.to(turned(car.off), CAR_FROM, CAR_LEAD)
    this.steady(dt, push!)
    return this.steadyS < FOOT_AFTER_S ? ((this.isTurning = false), null) : this.to(wanted(push!) - this.done, FOOT_FROM, FOOT_LEAD)
  }
  /** Following no more: a push that changes is as it is on the screen again, evenly. */
  private forget(dt: number, push: number | null) {
    if (push === null || (this.heldAt !== null && Math.abs(turned(push - this.heldAt)) < NEW_PUSH)) return
    this.heldAt = null
    this.done *= Math.exp(-dt * GIVE_BACK_K)
    if (Math.abs(this.done) < DONE) this.done = 0
  }
  private steady(dt: number, push: number) {
    const off = this.lately === null ? Infinity : turned(push - this.lately)
    this.lately = this.lately === null ? push : this.lately + off * (1 - Math.exp(-dt * FORGET_K))
    this.steadyS = Math.abs(off) > NEW_PUSH ? 0 : this.steadyS + dt
  }
  private to(far: number, from: number, how: { k: number; most: number }): Lead | null {
    this.isTurning = Math.abs(far) > (this.isTurning ? DONE : from)
    return this.isTurning ? { far, ...how } : null
  }
}
