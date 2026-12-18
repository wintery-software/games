// The chips on the dou dizhu table: 底分 as the table's host threw it, a stack (or a few, side by side) on the far
// side of the table, and between deals, while the player is the host, their own chips in stacks in front of them to
// throw it from. A tap on one of their stacks throws a chip of it; a tap on 底分 takes its top chip back. The same
// chips as blackjack's (props.ts), thrown the same way (chipWay.ts), heard the same (sound.ts). Another host's chips
// come from their side of the table, and go back there.

import * as THREE from 'three'

import { CHIP_D, CHIP_T, PREMIUM } from './art'
import { CHIPS, type Chip } from './blackjack'
import { chipWay } from './chipWay'
import { seeded } from './deck'
import { FELT } from './ddzProps'
import { chipGeometryFor, chipMaterials, warmChips } from './props'
import { bankChips } from './room'
import { chipSound } from './sound'

/** Where 底分 lies: on the far side of the table, past the three cards and the pile (mm). */
const POT: [number, number] = [0, -345]
/** The most chips in one stack of 底分, and of the player's own, before another is begun beside it. */
const STACK = 20
/** From one of the player's stacks to the next (mm), across and back. */
const STEP = 45
/** How many of the player's stacks to a row, on a wide picture and a narrow one. */
const COLS = 8
const COLS_NARROW = 6
/** A chip's own way, thrown or taken back (ms). */
const CHIP_MS = 420
/** The player's stacks put away off the near edge as a deal starts, and brought back after it (ms). */
const AWAY_MS = 600
/** A chip's rise over its way, at the most (mm). */
const LIFT = 26

type Pose = { x: number; y: number; z: number; yaw: number }
type Move = { from: Pose; to: Pose; t0: number; dur: number; lift: number; done?: () => void }
type ChipObj = { chip: Chip; pose: Pose; move?: Move }

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const lerpAngle = (a: number, b: number, t: number) => a + ((((b - a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) * t
const height = (i: number) => i * (CHIP_T + 0.04)

/** Where the host is, as the picture sees the table: 0 the player, 1 on their right, 2 on their left. */
export type Side = 0 | 1 | 2

export class DdzChips {
  private meshes = new Map<Chip, THREE.InstancedMesh>()
  /** 底分's chips, the first thrown at the bottom. */
  private pot: ChipObj[] = []
  /** The player's own stacks (between deals, as the host), and the chips on their way off to vanish. */
  private bank: ChipObj[][] = []
  private going: ChipObj[] = []
  private rnd = seeded(23)
  /** The player's stacks' front row (z, mm) and how many to a row: set as the picture is taken (see layout). */
  private front = 200
  private cols = COLS
  private shown = { pot: [] as number[], bank: null as number | null, side: 0 as Side }
  sound = true

  constructor(scene: THREE.Scene) {
    warmChips()
    for (const c of CHIPS) {
      const m = new THREE.InstancedMesh(chipGeometryFor(c), chipMaterials(c), PREMIUM[c] ? 40 : 300)
      m.count = 0
      m.castShadow = m.receiveShadow = true
      m.frustumCulled = false
      scene.add(m)
      this.meshes.set(c, m)
    }
  }

  /** The player's stacks' front row at `front` (z, mm), on a narrow picture fewer to a row. */
  layout(front: number, narrow: boolean) {
    this.front = front
    this.cols = narrow ? COLS_NARROW : COLS
    for (let k = 0; k < this.bank.length; k++) this.bank[k].forEach((c, i) => !c.move && (c.pose = this.bankPose(k, i, c.pose.yaw)))
  }

  /**
   * The table's chips as they are now: 底分's chips (`pot`, the first thrown first), the player's own between deals
   * while they are the host (`bank`, how many they have off the table; null: none shown), and where the host sits.
   * What changed moves there (at once with `instant`); how long it takes (ms). `paid`: a deal settled, the side the
   * host's chips won come from, or those lost go to (else what their stacks gain or lose is there at once).
   */
  set(pot: number[], bank: number | null, side: Side, now: number, instant: boolean, paid?: Side): number {
    const was = this.shown
    this.shown = { pot: [...pot], bank, side }
    // The stacks put away, or brought back: off the near edge.
    if (bank === null && was.bank !== null) {
      for (const c of this.bank.flat()) this.send(c, { ...c.pose, z: c.pose.z + FELT * 1.6, y: c.pose.y + 30 }, now, instant ? 0 : AWAY_MS, 0, true)
      this.bank = []
    }
    // 底分: what stays at the bottom, what comes back off the top, what is thrown on it.
    let keep = 0
    while (keep < this.pot.length && keep < pot.length && this.pot[keep].chip === pot[keep]) keep++
    const off = this.pot.splice(keep)
    let end = 0
    let landed = 0
    const toBank = side === 0 && bank !== null
    off.reverse().forEach((c, i) => {
      const delay = instant ? 0 : i * 60
      if (toBank) {
        // Back onto the top of the player's stack of its value (one is made for it if they have none).
        const k = this.stackFor(c.chip)
        this.bank[k].push(c)
        this.send(c, this.bankPose(k, this.bank[k].length - 1, c.pose.yaw), now + delay, instant ? 0 : CHIP_MS, LIFT)
      } else this.send(c, this.away(side, c.pose.yaw), now + delay, instant ? 0 : CHIP_MS, LIFT, true)
      end = Math.max(end, delay + CHIP_MS)
      if (!instant) landed = Math.max(landed, delay + CHIP_MS)
    })
    pot.slice(keep).forEach((chip, i) => {
      const delay = instant ? 0 : (off.length ? 120 : 0) + i * 60
      const at = this.pot.length
      let c: ChipObj | undefined
      if (toBank) {
        // Off the top of the player's stack of its value.
        const k = this.bank.findIndex((s) => s.length && s[s.length - 1].chip === chip)
        if (k >= 0) c = this.bank[k].pop()
      }
      c ??= { chip: chip as Chip, pose: this.away(side, this.rnd() * Math.PI * 2) }
      this.pot.push(c)
      this.send(c, this.potPose(at, c.pose.yaw), now + delay, instant ? 0 : CHIP_MS, LIFT)
      end = Math.max(end, delay + CHIP_MS)
      if (!instant && this.sound) chipSound(i === pot.length - keep - 1 ? 2 : 1, delay + CHIP_MS - 40)
    })
    if (landed && this.sound && pot.length === keep) chipSound(2, landed - 40)
    // The player's own stacks, to what they have now: those of each value as many as they should be.
    if (bank !== null) {
      const fly = !instant && paid !== undefined && was.bank !== null && bank !== was.bank
      this.restack(bank, was.bank === null && !instant ? now : null, fly ? { now, side: paid } : null)
      if (fly) end = Math.max(end, CHIP_MS + 240)
    }
    return instant ? 0 : end
  }

  /**
   * The player's stacks made to hold `amount` as they would stack it (see bankChips); brought on from the near edge
   * from `now`. With `paid`, the chips it gains fly in from that side, and those it loses fly off to it.
   */
  private restack(amount: number, now: number | null, paid: { now: number; side: Side } | null = null) {
    const want = bankChips(amount).flatMap(([chip, n]) => {
      const out: [Chip, number][] = []
      for (let i = 0; i < n; i += STACK) out.push([chip, Math.min(STACK, n - i)])
      return out
    })
    // Each chip as it is, where its stack holds the same value there; else made again (a chip on its way back onto a
    // stack goes on to where that stack is now).
    const kept = new Set<ChipObj>()
    const made = new Set<ChipObj>()
    const next: ChipObj[][] = want.map(([chip, n], k) => {
      const old = this.bank[k] ?? []
      const list: ChipObj[] = []
      for (let i = 0; i < n; i++) {
        let c = old[i]
        if (c && c.chip === chip) kept.add(c)
        else made.add((c = { chip, pose: paid ? this.away(paid.side, this.rnd() * Math.PI * 2) : this.bankPose(k, i, this.rnd() * Math.PI * 2) }))
        list.push(c)
      }
      return list
    })
    if (paid) {
      const gone = this.bank.flat().filter((c) => !kept.has(c))
      gone.forEach((c, i) => this.send(c, this.away(paid.side, c.pose.yaw), paid.now + Math.min(i, 8) * 30, CHIP_MS, LIFT, true))
      if (this.sound && (gone.length || made.size)) chipSound(2, CHIP_MS + 200)
    }
    this.bank = next
    let flown = 0
    next.forEach((list, k) =>
      list.forEach((c, i) => {
        const to = this.bankPose(k, i, c.pose.yaw)
        if (paid && made.has(c)) this.send(c, to, paid.now + 120 + Math.min(flown++, 8) * 30, CHIP_MS, LIFT)
        else if (now !== null) {
          c.pose = { ...to, z: to.z + FELT * 1.6, y: to.y + 30 }
          this.send(c, to, now + k * 20, AWAY_MS, 0)
        } else if (c.move) c.move.to = { ...to, yaw: c.move.to.yaw }
        else c.pose = to
      }),
    )
  }

  /** The stack of the player's that a chip of `chip` goes back onto: the last of that value, or one made for it. */
  private stackFor(chip: Chip) {
    for (let k = this.bank.length - 1; k >= 0; k--) if (this.bank[k][0]?.chip === chip && this.bank[k].length < STACK) return k
    this.bank.push([])
    return this.bank.length - 1
  }

  private send(c: ChipObj, to: Pose, t0: number, dur: number, lift: number, vanish = false) {
    if (vanish) this.going.push(c)
    const done = vanish ? () => (this.going = this.going.filter((g) => g !== c)) : undefined
    if (dur <= 0) {
      c.pose = { ...to }
      c.move = undefined
      done?.()
      return
    }
    c.move = { from: { ...c.pose }, to: { ...to, yaw: to.yaw + (this.rnd() - 0.5) * 1.2 }, t0, dur, lift, done }
  }

  /** The i-th chip of 底分: in stacks of STACK side by side, a little off true (a hand's stacking). */
  private potPose(i: number, yaw: number): Pose {
    const col = Math.floor(i / STACK)
    const r = seeded(i * 13 + 5)
    return { x: POT[0] + col * (CHIP_D + 4) + (r() - 0.5) * 1.2, y: height(i % STACK), z: POT[1] + (r() - 0.5) * 1.2, yaw }
  }

  /** The i-th chip of the player's k-th stack: rows across in front of them, the first row nearest. */
  /** How far back from their front row's near edge the player's stacks keep the table (mm; none shown: 0): their rows, and their height as the lens sees it. */
  get depth() {
    return this.shown.bank === null || !this.bank.length ? 0 : Math.ceil(this.bank.length / this.cols) * STEP + 30
  }

  private bankPose(k: number, i: number, yaw: number): Pose {
    const row = Math.floor(k / this.cols)
    const inRow = Math.min(this.cols, Math.max(1, this.bank.length - row * this.cols))
    const col = k % this.cols
    const r = seeded(k * 31 + i * 7 + 1)
    return { x: (col - (inRow - 1) / 2) * STEP + (r() - 0.5) * 1.2, y: height(i), z: this.front - row * STEP + (r() - 0.5) * 1.2, yaw }
  }

  /** Off the table at the host's side: where another host's chips come from, and go back to. */
  private away(side: Side, yaw: number): Pose {
    const x = side === 1 ? FELT + 260 : side === 2 ? -FELT - 260 : 0
    return { x, y: 80, z: side === 0 ? FELT + 260 : -60, yaw }
  }

  /** Whether any chip is on its way; each put where it is at `now`. */
  step(now: number) {
    let moving = false
    for (const c of [...this.pot, ...this.bank.flat(), ...this.going]) {
      const m = c.move
      if (!m) continue
      moving = true
      if (now < m.t0) continue
      const t = Math.min(1, (now - m.t0) / m.dur)
      const { across: k, up } = chipWay(m.from, m.to, t)
      c.pose = {
        x: m.from.x + (m.to.x - m.from.x) * k,
        y: m.from.y + (m.to.y - m.from.y) * up + Math.sin(Math.PI * t) * m.lift,
        z: m.from.z + (m.to.z - m.from.z) * k,
        yaw: lerpAngle(m.from.yaw, m.to.yaw, ease(t)),
      }
      if (t >= 1) {
        c.pose = { ...m.to }
        c.move = undefined
        m.done?.()
      }
    }
    return moving
  }

  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private v = new THREE.Vector3()
  private e = new THREE.Euler()
  private one = new THREE.Vector3(1, 1, 1)

  /** Every chip into its value's mesh, each stack from its top down (the camera is above: the GPU spares the hidden faces). */
  draw() {
    const count = new Map<Chip, number>()
    const put = (c: ChipObj) => {
      const mesh = this.meshes.get(c.chip)!
      const i = count.get(c.chip) ?? 0
      if (i >= mesh.instanceMatrix.count) return
      this.e.set(0, c.pose.yaw, 0)
      this.q.setFromEuler(this.e)
      mesh.setMatrixAt(i, this.m.compose(this.v.set(c.pose.x, c.pose.y, c.pose.z), this.q, this.one))
      count.set(c.chip, i + 1)
    }
    for (let i = this.pot.length - 1; i >= 0; i--) put(this.pot[i])
    for (const list of this.bank) for (let i = list.length - 1; i >= 0; i--) put(list[i])
    for (const c of this.going) put(c)
    for (const [chip, mesh] of this.meshes) {
      const n = count.get(chip) ?? 0
      if (n === 0 && mesh.count === 0) continue
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  /**
   * What the player touches at a point of the picture (CSS px from its top left), with `project` taking a point of
   * the table (mm) there: one of their stacks (a chip of its value to throw), or 底分 (its top chip to take back).
   */
  pick(px: number, py: number, project: (x: number, y: number, z: number) => [number, number]): { chip: Chip } | 'pot' | null {
    let best: { chip: Chip } | 'pot' | null = null
    let bestD = Infinity
    const near = (list: ChipObj[], hit: { chip: Chip } | 'pot') => {
      // (Where the stack stands, its chips still on their way there too: a tap as fast as the player likes.)
      if (!list.length) return
      const base = list[0].move?.to ?? list[0].pose
      const [ax, ay] = project(base.x, 0, base.z)
      const [bx, by] = project(base.x, height(list.length), base.z)
      const [ex, ey] = project(base.x + CHIP_D / 2, height(list.length), base.z)
      // Within a chip's half-width of the stack's axis on the picture, and never less than a fingertip's.
      const rad = Math.max(22, Math.hypot(ex - bx, ey - by) * 1.15)
      const dx = bx - ax
      const dy = by - ay
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)))
      const d = Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
      if (d < rad && d < bestD) {
        bestD = d
        best = hit
      }
    }
    for (const list of this.bank) if (list.length) near(list, { chip: list[0].chip })
    for (let col = 0; col * STACK < this.pot.length; col++) near(this.pot.slice(col * STACK, (col + 1) * STACK), 'pot')
    return best
  }

  dispose() {
    for (const m of this.meshes.values()) {
      m.removeFromParent()
      m.dispose()
    }
  }
}
