// The camera following whoever it is on, if the player chose so in the settings: it turns until the way they go is
// straight up. Angles in radians, leftward positive: 0 is straight up the picture.
//
// On foot the way they go is itself told by the picture (a key, or the stick, says "to the right on the screen"), so a
// camera that simply went after it would turn for as long as the key is held, and they would walk in circles. So what it
// has turned for a push is taken off that push: they go straight on over the ground, and to the right is one turn to the
// right, however long it is held. Pushed anew, it is a turn anew.
//
// The way they go is theirs at once, and the camera has nothing to wait for: what is left between the two (`left`) is all
// it goes by, from the first frame on. A thumb going round the stick is one push that goes round with it, as far round as
// it likes, and the camera with it; coming back toward straight up, they go straight on.
//
// At the wheel it goes after the front of the car, which nothing on the screen turns.

const SIDE = Math.PI / 2
const ROUND = 2 * Math.PI
/** A push changed by more than this in one frame is another key, not a thumb sliding; by more than the second, a push anew whatever was held. */
const JUMP = (30 * Math.PI) / 180
const ANEW = (100 * Math.PI) / 180
/** So near the way they go, the camera has come to it: another key then means what it says on the picture as it is. */
const THERE = (10 * Math.PI) / 180
/** What a thumb trembles: so much of its sliding the camera does not follow (none for a key); held still, it forgets that so soon (1/s). */
const PLAY = (5 * Math.PI) / 180
const PLAY_K = 3
/** And so much of a thumb's coming back toward straight up it may go out again, with no turn for it: one trembling at the side does not turn them little by little. */
const SLACK = (10 * Math.PI) / 180
/** A car's front so far off straight up is not turned to: it only weaves. */
const CAR_PLAY = Math.PI / 180
/** How soon it is there (1/s), and at the most how fast it turns (rad/s): at once, as the player sees it, a quarter turn in about a quarter of a second (the user's word, 2026-12-24: no delay). */
export const FOOT_LEAD = { k: 22, most: 9 }
export const CAR_LEAD = { k: 24, most: 9 }
/** Slower than this a car is not followed (m/s). */
const CAR_V = 0.5
/** Following no more: a push that changes by so much is a new one, and how soon what was turned for the old is given back (1/s); so little of it is none. */
const NEW_PUSH = (20 * Math.PI) / 180
const GIVE_BACK_K = 6
const DONE = Math.PI / 180

const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const beyond = (a: number, play: number) => Math.sign(a) * Math.max(0, Math.abs(a) - play)
/** What the camera is to turn by itself: how much further, how soon, how fast at the most. */
export type Lead = { far: number; k: number; most: number }

export class Following {
  isOn = false
  /** The push there is, on past half a turn as a thumb goes round (null: none), and how far the camera has turned for it. */
  private push: number | null = null
  private done = 0
  /** How much of its trembling is let be, and how much of its coming back. */
  private play = 0
  private slack = 0
  /** The push there was as it last followed; null: it has changed since. */
  private heldAt: number | null = null

  /** How much further they go round than the picture is turned: the way they go on it. */
  private get left() {
    return this.push! - this.done
  }
  /** The way pushed on the screen (null: none), as the way they are to go on it. (Told to follow no more, it keeps what it has turned for a push for as long as that is held: they go on as they went.) */
  wayOf(push: number | null) {
    if (push === null) return (this.push = null), (this.done = this.play = this.slack = 0)
    if (this.push === null || (!this.isOn && !this.done)) return this.begin(push)
    const by = turned(push - this.push)
    const isIn = by * this.push < 0 && Math.abs(this.push) <= SIDE + DONE
    const isKey = Math.abs(by) > JUMP
    if (Math.abs(by) > ANEW || (isKey && this.isOn && !isIn && Math.abs(this.left) < THERE)) return this.begin(push)
    this.play = isKey ? 0 : Math.min(PLAY, this.play + Math.abs(by))
    // (Through straight up it comes back first, and then goes out.)
    if (isIn && by * (this.push + by) > 0) this.slide(-this.push), this.slide(turned(push))
    else this.slide(by)
    // (Round and round: once round is as it was; and never more than half a turn behind.)
    if (Math.abs(this.push) >= ROUND) (this.done -= Math.sign(this.push) * ROUND), (this.push -= Math.sign(this.push) * ROUND)
    if (Math.abs(this.left) > ROUND * 0.6) this.done += Math.sign(this.left) * ROUND
    return this.left
  }
  private begin(push: number) {
    this.done = this.play = this.slack = 0
    return (this.push = push)
  }
  /** A thumb slides on: out, or round behind, they turn with it; back toward straight up, what is not turned yet is taken back, and they go straight on. */
  private slide(by: number) {
    const was = this.push!
    const side = Math.sign(was || by)
    if (by * was >= 0) {
      const idle = Math.min(this.slack, Math.abs(by))
      this.slack -= idle
      this.done += side * idle
      this.push = was + by
    } else if (Math.abs(was) > SIDE + DONE) this.push = was + by
    else {
      const before = Math.max(0, side * (this.done - was))
      this.push = was + by
      const over = side * (this.done - this.push) - before
      if (over <= 0) return
      this.done -= side * over
      this.slack = Math.min(SLACK * Math.min(1, (2 * Math.abs(this.push)) / SIDE), this.slack + over)
    }
  }
  /** The camera has turned so much by itself after them; and so much to a way asked for, which only takes back what it had turned. */
  went(rad: number, asked = 0) {
    if (this.push !== null) {
      // (Still coming to rest once it is there, it has them turn with it, sooner than come back.)
      const { left } = this
      this.done = rad && rad * left >= 0 && Math.abs(rad) >= Math.abs(left) ? this.push : this.done + rad
    }
    const back = this.done + asked
    if (asked * this.done < 0) this.done = back * this.done > 0 ? back : 0
  }
  /** What it is to do now, `dt` s on; null: nothing. `isHeld`: the player turns it, or aims. `push`: the way pushed on foot, null while they do not go on; `car`: how far off straight up its front is, and how fast it goes. */
  lead(dt: number, isHeld: boolean, push: number | null, car: { off: number; v: number } | null): Lead | null {
    if (!this.isOn) return this.forget(dt, push), null
    this.heldAt = push
    if (isHeld) return null
    if (car) return Math.abs(car.v) > CAR_V ? { far: beyond(turned(car.off), CAR_PLAY), ...CAR_LEAD } : null
    if (push === null || this.push === null) return null
    this.play *= Math.exp(-dt * PLAY_K)
    return { far: beyond(this.left, this.play), ...FOOT_LEAD }
  }
  /** Following no more: a push that changes is as it is on the screen again, evenly. */
  private forget(dt: number, push: number | null) {
    if (push === null || (this.heldAt !== null && Math.abs(turned(push - this.heldAt)) < NEW_PUSH)) return
    this.heldAt = null
    this.done *= Math.exp(-dt * GIVE_BACK_K)
    if (Math.abs(this.done) < DONE) this.done = 0
  }
}
