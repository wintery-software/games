// What flies, burns and is gone: chips off what is struck, an explosion's earth, fire and smoke with its own light,
// and shells on their way. Small shapes lit with the rest of the scene, moved here one by one.

import * as T from 'three'

import { TONES } from './model'
import { isMaterial, isTree, kindOf } from './kinds'
import { Tracers } from './tracers'

const CHIPS = 420
const PUFFS = 220
const LIGHTS = 2
const LIGHT_COLOR = '#ffb060'
const G = 14
const WOUND = ['#e5383b', '#b3202a', '#f26b6b']
/** What a sprayer sprays, in how many drops at once, and the mist of it; and what is left of a battery. */
const CHEMICAL = ['#a6d63c', '#7f9f36', '#c9d95a']
const MIST = '#a9b878'
const DROPS = 5
const CELLS = ['#aeb5b8', '#2a2826', '#eceff0', '#5a4c42']
const PANE = ['#a9c3cc', '#7f9aa3', '#dbe8ec']
/** How long the sweep of a weapon is seen (s). */
const SWEEP_S = 0.2
const SWEEPS = 6

type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; age: number; life: number; floor: number; spin: number; color: T.Color }
type Puff = Bit & { isFire: boolean }
type Shell = { from: number[]; to: number[]; s: number; age: number; mesh: T.Mesh; /** How high its way rises (units). */ lift: number }

export class Effects {
  readonly group = new T.Group()
  private chips: T.InstancedMesh
  private smoke: T.InstancedMesh
  private fire: T.InstancedMesh
  private bits: (Bit | null)[] = Array(CHIPS).fill(null)
  private puffs: (Puff | null)[] = Array(PUFFS).fill(null)
  private nextBit = 0
  private nextPuff = 0
  readonly lights = Array.from({ length: LIGHTS }, () => new T.PointLight(LIGHT_COLOR, 0, 14, 1.4))
  private shells: Shell[] = []
  private shellGeometry = new T.IcosahedronGeometry(0.16, 1)
  private shellMaterial = new T.MeshLambertMaterial({ color: '#2b2f36' })
  private sprayGeometry = new T.IcosahedronGeometry(0.11, 0)
  private sprayMaterial = new T.MeshLambertMaterial({ color: CHEMICAL[0], emissive: CHEMICAL[1], emissiveIntensity: 0.5 })
  private sweeps = Array.from({ length: SWEEPS }, () => ({ mesh: new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(9, 3)), new T.MeshBasicMaterial({ color: '#f4f8fb', transparent: true, side: T.DoubleSide, depthWrite: false })), age: SWEEP_S }))
  private tracers = new Tracers()
  private m = new T.Matrix4()
  private q = new T.Quaternion()
  private e = new T.Euler()
  private at = new T.Vector3()
  private scale = new T.Vector3()
  private color = new T.Color()

  /** `lit`: makes a material one that the land's own light falls on. */
  constructor(lit: (m: T.MeshLambertMaterial) => void = () => {}) {
    const matter = new T.MeshLambertMaterial({ flatShading: true })
    for (const m of [matter, this.shellMaterial, this.sprayMaterial]) lit(m)
    this.chips = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), matter, CHIPS)
    this.smoke = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), matter, PUFFS)
    this.fire = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial(), PUFFS)
    for (const x of [this.chips, this.smoke, this.fire]) {
      // (Its colours are there from the first: a shader is made for them.)
      x.setColorAt(0, this.color.set('#ffffff'))
      for (const a of [x.instanceMatrix, x.instanceColor!]) a.setUsage(T.DynamicDrawUsage)
      x.frustumCulled = false
      x.count = 0
      this.group.add(x)
    }
    this.chips.castShadow = this.smoke.castShadow = true
    this.group.add(...this.lights, ...this.sweeps.map((s) => s.mesh), this.tracers.mesh)
    for (const s of this.sweeps) s.mesh.visible = false
  }

  /** `n` chips of what `cell` is, flying from about (x, y, z). */
  break(cell: number, x: number, y: number, z: number, n: number, force = 2.4) {
    const kind = kindOf(cell)
    const tones = isMaterial(kind) ? TONES[kind] : isTree(kind) || kind === 'bush' ? ['#4b7d37', '#5e4430', '#74a346'] : kind === 'wheat' ? TONES.straw : TONES.steel
    for (let i = 0; i < n; i++) this.chip(tones[i % 3], x + (Math.random() - 0.5) * 0.8, y + Math.random() * 0.8, z + (Math.random() - 0.5) * 0.8, force, y - 0.4)
  }
  /** Someone struck: red bits off them, more for more health lost. */
  wound(x: number, y: number, z: number, damage: number) {
    for (let i = 0; i < 5 + damage * 0.22; i++) this.chip(WOUND[i % 3], x + (Math.random() - 0.5) * 0.3, y + 0.5 + Math.random() * 0.5, z + (Math.random() - 0.5) * 0.3, 2.2, y)
  }
  /** A robot struck: chips off its shell, in its colours, and sparks. */
  dent(x: number, y: number, z: number, damage: number, shell: readonly string[]) {
    for (let i = 0; i < 2 + damage * 0.14; i++) this.chip(shell[i % shell.length], x + (Math.random() - 0.5) * 0.3, y + (Math.random() - 0.3) * 0.3, z + (Math.random() - 0.5) * 0.3, 2.2, y - 0.9)
    this.sparks(x, y, z, damage)
  }
  /** One done for: what comes loose of it, sparks, and a breath of smoke; `h`: how tall it is, standing on `y`. */
  wreck(x: number, y: number, z: number, h: number, shell: readonly string[]) {
    for (let i = 0; i < 6 + h * 6; i++) this.chip(shell[i % shell.length], x + (Math.random() - 0.5) * 0.4, y + h * (0.3 + Math.random() * 0.5), z + (Math.random() - 0.5) * 0.4, 2.6, y)
    this.sparks(x, y + h * 0.6, z, 90)
    for (let i = 0; i < 3; i++) this.fume(x, y + h * 0.6, z, 0.5, 0.6)
  }
  /** A charger's batteries gone up: a burst of white fire, one cell after another about it, and the thick pale smoke they give. */
  burst(x: number, y: number, z: number, r: number) {
    for (let i = 0; i < r * 14; i++) this.puff(true, x, y + 0.7, z, r * 3, 0.2 + Math.random() * r * 0.14, 0.24 + Math.random() * 0.28)
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2
      const far = r * (0.25 + Math.random() * 0.45)
      for (let k = 0; k < 4; k++) this.puff(true, x + Math.cos(a) * far, y + 0.2, z + Math.sin(a) * far, 1.6, 0.14 + Math.random() * 0.12, 0.4 + Math.random() * 0.4, undefined, 0.12 + i * 0.09)
    }
    for (let i = 0; i < r * 11; i++) this.puff(false, x, y + 0.6, z, r * 1.7, 0.3 + Math.random() * 0.34, 1.1 + Math.random() * 1.1, i % 3 ? '#d9d7d0' : '#8e8b86')
    for (let i = 0; i < r * 16; i++) this.chip(CELLS[i % CELLS.length], x, y + 0.8, z, r * 2, y)
    this.flash(x, y + 1, z, 42 * r)
  }
  /** What a sprayer sprays, from there to here: a stream of drops, one behind another. */
  spray(from: number[], to: number[], s: number) {
    for (let i = 0; i < DROPS; i++) {
      const mesh = new T.Mesh(this.sprayGeometry, this.sprayMaterial)
      mesh.castShadow = true
      mesh.scale.setScalar(1 - i * 0.11)
      this.group.add(mesh)
      const off = () => (i ? (Math.random() - 0.5) * 0.45 : 0)
      this.shells.push({ from, to: [to[0] + off(), to[1], to[2] + off()], s, age: -i * 0.035, mesh, lift: 0.2 + s * 0.6 })
    }
    for (let i = 0; i < 5; i++) this.puff(false, from[0], from[1], from[2], 0.9, 0.09, 0.45, MIST)
  }
  private splash(x: number, y: number, z: number) {
    for (let i = 0; i < 4; i++) this.chip(CHEMICAL[i % 3], x, y + 0.1, z, 1.5, y)
    for (let i = 0; i < 2; i++) this.puff(false, x, y + 0.1, z, 0.8, 0.16, 0.7, MIST)
  }
  /** What a weapon's swing covers, seen for a moment: `facing`, so far, so wide (rad). */
  sweep(x: number, y: number, z: number, facing: number, reach: number, arc: number) {
    const s = this.sweeps.reduce((a, b) => (a.age > b.age ? a : b))
    s.age = 0
    s.mesh.geometry.dispose()
    // (Thin where it begins, full where it ends.)
    const n = 14
    const at: number[] = []
    const point = (i: number, isOut: boolean) => {
      const t = facing + arc / 2 - (arc * i) / n
      const r = isOut ? reach : reach * (0.97 - 0.3 * Math.sin((i / n) * Math.PI * 0.75))
      return [Math.sin(t) * r, 0, Math.cos(t) * r]
    }
    for (let i = 0; i < n; i++) at.push(...point(i, true), ...point(i, false), ...point(i + 1, true), ...point(i + 1, true), ...point(i, false), ...point(i + 1, false))
    s.mesh.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at, 3))
    s.mesh.position.set(x, y, z)
  }
  /** Steel struck: sparks, more of them for a harder blow. */
  sparks(x: number, y: number, z: number, damage: number) {
    for (let i = 0; i < 4 + damage * 0.12; i++) this.puff(true, x, y, z, 4.5, 0.035 + Math.random() * 0.03, 0.12 + Math.random() * 0.2)
  }
  /** A window broken: it falls out in bits. */
  shatter(x: number, y: number, z: number) {
    for (let i = 0; i < 26; i++) this.chip(PANE[i % 3], x + (Math.random() - 0.5) * 0.7, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.7, 1.5, y - 1)
  }
  /** Smoke from under a hood: thicker and darker, `k` (0 to 1). */
  fume(x: number, y: number, z: number, k: number, size = 1) {
    const g = 0.42 - 0.34 * k
    this.puff(false, x + (Math.random() - 0.5) * 0.5, y, z + (Math.random() - 0.5) * 0.5, 0.5, size * (0.14 + 0.16 * k + Math.random() * 0.1), 1 + Math.random() * 0.8, `#${this.color.setRGB(g, g, g).getHexString()}`)
  }
  /** A gun fired: fire at its muzzle, with its light, and each pellet on its way to where it ends, at `v` (m/s), and dust as it comes there. */
  shot(from: [number, number, number], ends: [number, number, number][], v: number) {
    const a = new T.Vector3(...from)
    for (const end of ends) {
      const flight = this.tracers.fire(a, new T.Vector3(...end), v, ends.length)
      this.puff(false, ...end, 0.5, 0.07, 0.35).age -= flight
    }
    for (let i = 0; i < 4; i++) this.puff(true, ...from, 0.8, 0.13 + Math.random() * 0.08, 0.09)
    for (let i = 0; i < 3; i++) this.puff(false, ...from, 0.6, 0.09, 0.55)
    this.flash(...from, 26)
  }
  /** Light for a moment, from there. */
  private flash(x: number, y: number, z: number, intensity: number) {
    const l = this.lights.reduce((a, b) => (a.intensity < b.intensity ? a : b))
    l.position.set(x, y, z)
    l.intensity = intensity
  }
  /** The blow someone falls by. */
  fall(x: number, y: number, z: number) {
    for (let i = 0; i < 26; i++) this.chip(WOUND[i % 3], x + (Math.random() - 0.5) * 0.3, y + 0.8 + Math.random() * 0.5, z + (Math.random() - 0.5) * 0.3, 2.4, y)
  }
  /** A body comes down, its middle here: a little dust, out from round it; `k` times as much of it. */
  thud(x: number, y: number, z: number, k = 1) {
    for (let i = 0; i < 12 * k; i++) {
      const a = ((i + Math.random()) / (12 * k)) * Math.PI * 2
      const r = 0.55 + Math.random() * 0.25
      this.puff(false, x + Math.cos(a) * r, y + 0.03, z + Math.sin(a) * r, 0.5 * k, (0.035 + Math.random() * 0.035) * k, 0.3 + Math.random() * 0.15, '#7d7364')
    }
  }
  /** One of all there is that is not there till something happens, at once. */
  all(x: number, y: number, z: number) {
    this.sweep(x, y, z, 0, 1, 1)
    this.shot([x, y, z], [[x, y, z + 1]], 1)
    this.spray([x, y, z], [x, y, z], 1)
    this.shell([x, y, z], [x, y, z], 1)
    this.chip(CELLS[0], x, y, z, 1, y)
    for (const p of this.puffs) if (p) p.age = Math.max(0, p.age)
    this.pack()
  }
  /** Nothing flies any more: it is somewhere else that is looked at. */
  clear() {
    this.bits.fill(null)
    this.puffs.fill(null)
    this.pack()
    for (const s of this.shells) this.group.remove(s.mesh)
    this.shells = []
    for (const s of this.sweeps) s.age = SWEEP_S
    this.tracers.clear()
    for (const l of this.lights) l.intensity = 0
  }
  private chip(color: string, x: number, y: number, z: number, force: number, floor: number) {
    const i = this.nextBit
    this.nextBit = (i + 1) % CHIPS
    const a = Math.random() * Math.PI * 2
    const v = force * (0.3 + Math.random() * 0.8)
    this.bits[i] = { x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: force * (0.6 + Math.random()), size: 0.06 + Math.random() * 0.13, age: 0, life: 0.7 + Math.random() * 0.7, floor, spin: Math.random() * 12, color: new T.Color(color) }
  }
  private puff(isFire: boolean, x: number, y: number, z: number, v: number, size: number, life: number, color?: string, lateS = 0) {
    const i = this.nextPuff
    this.nextPuff = (i + 1) % PUFFS
    const a = Math.random() * Math.PI * 2
    const up = Math.random()
    const k = v * Math.sqrt(1 - up * up) * (0.4 + Math.random() * 0.6)
    const g = 0.3 + Math.random() * 0.25
    return (this.puffs[i] = { x, y, z, vx: Math.cos(a) * k, vz: Math.sin(a) * k, vy: v * up * 0.9 + 0.4, size, age: -lateS - (isFire ? 0 : 0.08 + Math.random() * 0.15), life, floor: y - 0.6, spin: Math.random() * 3, isFire, color: color ? new T.Color(color) : new T.Color(g, g * 0.94, g * 0.88) })
  }

  blast(x: number, y: number, z: number, r: number) {
    for (let i = 0; i < r * 12; i++) this.puff(true, x, y, z, r * 3.4, 0.24 + Math.random() * r * 0.2, 0.28 + Math.random() * 0.3)
    for (let i = 0; i < r * 11; i++) this.puff(false, x, y, z, r * 2.3, 0.3 + Math.random() * r * 0.2, 1 + Math.random() * 1.3)
    for (let i = 0; i < r * 26; i++) this.chip(['#5a4838', '#8a6442', '#3b312b', '#8d867e'][i % 4], x, y + 0.2, z, r * 3.1, y - 0.6)
    this.flash(x, y + 1, z, 60 * r)
  }
  shell(from: number[], to: number[], s: number) {
    const mesh = new T.Mesh(this.shellGeometry, this.shellMaterial)
    mesh.castShadow = true
    this.group.add(mesh)
    this.shells.push({ from, to, s, age: 0, mesh, lift: 1.5 * s * s })
    for (let i = 0; i < 6; i++) this.puff(false, from[0], from[1], from[2], 1.4, 0.16, 0.5)
    this.puff(true, from[0], from[1], from[2], 0.6, 0.3, 0.15)
  }
  /** A wisp of steam, on its way up. */
  steam(x: number, y: number, z: number) {
    this.puff(false, x, y, z, 0.25, 0.07 + Math.random() * 0.06, 1.3 + Math.random() * 0.8, '#eef3f3')
  }
  /** Dust where feet or legs come down. */
  dust(x: number, y: number, z: number) {
    this.puff(false, x, y + 0.05, z, 0.5, 0.09, 0.4)
  }

  /** `toCamera`, `unit` and `day`: as the tracers take them. */
  move(dt: number, toCamera: T.Vector3, unit: number, day: number) {
    this.tracers.move(dt, toCamera, unit, day)
    for (const s of this.sweeps) {
      s.age += dt
      s.mesh.visible = s.age < SWEEP_S
      s.mesh.material.opacity = 0.42 * Math.max(0, 1 - s.age / SWEEP_S) ** 1.5
    }
    for (const l of this.lights) l.intensity = l.intensity < 1 ? 0 : l.intensity * Math.exp(-dt * 9)
    this.bits.forEach((b, i) => {
      if (!b) return
      b.age += dt
      if (b.age > b.life) return void (this.bits[i] = null)
      b.vy -= G * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      if (b.y < b.floor) (b.y = b.floor), (b.vy *= -0.35), (b.vx *= 0.6), (b.vz *= 0.6), (b.spin *= 0.6)
    })
    this.puffs.forEach((p, i) => {
      if (!p) return
      p.age += dt
      if (p.age > p.life) return void (this.puffs[i] = null)
      if (p.age < 0) return
      const drag = Math.exp(-dt * (p.isFire ? 5 : 2.6))
      p.vx *= drag
      p.vz *= drag
      p.vy = p.vy * drag + (p.isFire ? 1 : 0.8) * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
    })
    this.pack()
    for (const s of [...this.shells]) {
      s.age += dt
      const k = Math.max(0, Math.min(1, s.age / s.s))
      const at = s.from.map((v, i) => v + (s.to[i] - v) * k)
      s.mesh.position.set(at[0], at[1] + 4 * k * (1 - k) * s.lift, at[2])
      if (k < 1) continue
      this.group.remove(s.mesh)
      this.shells.splice(this.shells.indexOf(s), 1)
      if (s.mesh.geometry === this.sprayGeometry) this.splash(at[0], at[1], at[2])
    }
  }
  /** What shines by itself (risingLight.ts) gives its light by these too: the nearest to `look`, but where something brighter has just gone off. After `move`. */
  lightBy(shining: Iterable<{ at: T.Vector3; k: number; color: T.Color }>, look: T.Vector3) {
    for (const l of this.lights) l.color.set(LIGHT_COLOR)
    const near = [...shining].sort((a, b) => a.at.distanceToSquared(look) - b.at.distanceToSquared(look))
    this.lights.forEach((l, i) => {
      if (!near[i] || near[i].k < l.intensity) return
      l.position.copy(near[i].at)
      l.color.copy(near[i].color)
      l.intensity = near[i].k
    })
  }
  /** Those that are there, as they are now, one after another from the first of each kind: no more than those are drawn. */
  private pack() {
    const { chips, smoke, fire } = this
    chips.count = smoke.count = fire.count = 0
    for (const b of this.bits) {
      if (!b) continue
      this.put(chips, b, b.size * Math.min(1, (b.life - b.age) * 4), this.e.set(b.age * b.spin, b.age * b.spin * 0.7, 0), b.color)
    }
    for (const p of this.puffs) {
      if (!p || p.age < 0) continue
      const k = p.age / p.life
      const s = p.size * (p.isFire ? 1.25 - k : Math.sin(Math.PI * Math.min(1, k * 0.8 + 0.2)) * (1 + k))
      // From white-hot to a dull red.
      const color = p.isFire ? this.color.setRGB(3.2 - k * 2, Math.max(0.1, 2.2 - k * 2.6), Math.max(0.02, 1.1 - k * 2.4)) : p.color
      this.put(p.isFire ? fire : smoke, p, s, this.e.set(p.spin, p.spin * 2, 0), color)
    }
    for (const x of [chips, smoke, fire]) {
      x.visible = x.count > 0
      if (!x.visible) continue
      for (const a of [x.instanceMatrix, x.instanceColor!]) a.clearUpdateRanges(), a.addUpdateRange(0, x.count * a.itemSize), (a.needsUpdate = true)
    }
  }
  private put(to: T.InstancedMesh, { x, y, z }: Bit, size: number, turned: T.Euler, color: T.Color) {
    const i = to.count++
    to.setMatrixAt(i, this.m.compose(this.at.set(x, y, z), this.q.setFromEuler(turned), this.scale.setScalar(size)))
    to.setColorAt(i, color)
  }
}
