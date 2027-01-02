// The chip merchant's table in 3D, seen from nearly straight above: real cards and chips, lying where the page's
// layout (layout.ts) has them, so that the page's touches and words fall on them. The page hands over what is to be
// seen (`show`), and everything goes from where it is to where it belongs now: a card bought to its buyer, the next
// one off its pack, chips from the bank to a player and back. Lit and filmed as the other card tables are.

import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'

import { sceneReady } from '@/layouts/curtain'
import { Pacer } from '@/shared/pace'
import { Post } from '@/shared/post'
import { seeded } from '@/shared/random'
import { type RenderingKey, applyRendering, isRenderingKey, isRigKey, renderingTuning } from '@/shared/rendering'
import { compileFor } from '@/shared/warm'

import { CARD_W, CHIP_D, CHIP_T } from '../art'
import { cardRoomRenderer, inCasino } from '../casino'
import { CARD_T, buildFloor, cardGeometry, chipMeshFor, edgeMaterial } from '../props'
import { cardSound, chipSound, dealSound } from '../sound'
import { buildSquareTable } from '../squareTable'
import { CARDS, GOLD, TIERS } from './deck'
import { CHIPS, type Paint, backFace, cardFace, countFace, drawn, nobleFace, noblesLoaded } from './face'
import { type Game, bonuses } from './game'
import type { Layout, Rect } from './layout'
import { chipmerchantTuning } from './tuning'

const T = chipmerchantTuning.values
/** At most this many device pixels in the picture (a 4K screen's), for the GPU. */
const MAX_PX = 8.3e6
/** The baize on a phone, past every edge of the picture (mm each side of the middle). */
const ENDLESS = 900
/** How far past what lies on it the baize reaches on a larger screen (mm). */
const MARGIN = 16
/** A card looked at, and a chip chosen, are held this high over the baize (mm). */
const HELD_UP = 130
const CHOSEN_UP = 55
/** Chips put down by a hand in no hurry: each up to this far off the one under it (mm). */
const MESS = 5
/** The polished gold chip, a shade deeper than the card room's own. */
const GOLD_CHIP = '#d69a22'

/** What is to be seen: the game as `me` sees it, and what they have picked up. */
export type View = {
  game: Game
  me: number
  layout: Layout
  /** Chips chosen: of the bank's, or of the player's own (to give back), by colour. */
  chosen: number[]
  /** A card held up to be looked at: one on the table or kept, or the top of a pack. */
  held: { card: number } | { tier: number } | null
}

/** Where a thing is: its middle on the baize and its height (mm), its size, how it is turned, and how far it is turned over (0 face up, 1 face down). */
type Pose = { x: number; y: number; z: number; k: number; turn: number; over: number; lean: number }
type Move = { from: Pose; to: Pose; t0: number; ms: number; lift: number; done?: () => void }
type Thing = { pose: Pose; move?: Move; put: (p: Pose) => void }
type Card = Thing & { mesh: THREE.Mesh; face: string; isLeaving: boolean }
type Chip = Thing & { colour: number; i: number; place: number }

const BANK = -1
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const isSame = (a: Pose, b: Pose) => (Object.keys(a) as (keyof Pose)[]).every((k) => Math.abs(a[k] - b[k]) < 1e-3)

export type TableOptions = { sound?: boolean; still?: boolean }

export class Table {
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(T.fov, 1, 20, 12000)
  private post: Post
  private pacer = new Pacer([
    () => {
      if (!this.post.occlusion) return false
      this.post.occlusion = false
      return (this.dirty = true)
    },
  ])
  private size = { w: 1, h: 1 }
  /** Millimetres of the baize to a CSS px. */
  private mm = 1
  private view: View | null = null
  private furniture: { group: THREE.Object3D; shape: string } | null = null
  private cardGeo = cardGeometry()
  private faces = new Map<string, THREE.MeshPhysicalMaterial>()
  private cards = new Map<string, Card>()
  private packs: { under: THREE.InstancedMesh; top: THREE.Mesh }[] = []
  private chips: Chip[] = []
  private chipMeshes: THREE.InstancedMesh[] = []
  private raf = 0
  private dirty = true
  private compiled = false
  private disposed = false
  private untune: () => void
  paused = false

  constructor(
    canvas: HTMLCanvasElement,
    private o: TableOptions = {},
  ) {
    this.gl = cardRoomRenderer(canvas)
    inCasino(this.gl, this.scene)
    RectAreaLightUniformsLib.init()
    const fill = new THREE.RectAreaLight(0xffffff, 1, 1100, 1100)
    fill.position.set(0, 1250, 0)
    fill.rotation.x = -Math.PI / 2
    const key = new THREE.SpotLight(0xffffff, 1, 0, 0.78, 0.6, 0)
    key.position.set(-260, 1300, -260)
    key.castShadow = true
    key.shadow.camera.near = 600
    key.shadow.camera.far = 2600
    key.shadow.mapSize.set(4096, 4096)
    const bounce = new THREE.HemisphereLight('#4a3c30', '#200a0e', 1)
    this.scene.add(fill, key, key.target, bounce, this.camera)
    this.post = new Post(this.gl, this.scene, this.camera, renderingTuning.values, o.still)
    const parts = { gl: this.gl, scene: this.scene, post: this.post, fill, key, bounce, shadowSpan: () => 2 * key.position.y * Math.tan(key.angle) }
    const tune = (k: RenderingKey | keyof typeof T) => {
      if (isRenderingKey(k) || isRigKey(k)) applyRendering(k, renderingTuning.values, T, parts)
      else this.refit()
      this.dirty = true
    }
    for (const k of [...Object.keys(renderingTuning.values), ...Object.keys(T)] as (RenderingKey | keyof typeof T)[]) tune(k)
    const offs = [renderingTuning.on(tune), chipmerchantTuning.on(tune)]
    this.untune = () => offs.forEach((off) => off())

    // Turned about the card's middle (its thickness), so that one turned over stays in place.
    this.cardGeo.translate(0, -CARD_T / 2, 0)
    for (let tier = 0; tier < TIERS; tier++) {
      const size = CARDS.filter((c) => c.tier === tier).length
      const under = new THREE.InstancedMesh(this.cardGeo, [this.face(`back:${tier}`, backFace(tier)), this.face(`back:${tier}`, backFace(tier)), edgeMaterial()], size)
      under.frustumCulled = false
      const top = new THREE.Mesh(this.cardGeo)
      for (const m of [under, top]) m.castShadow = m.receiveShadow = true
      this.scene.add(under, top)
      this.packs.push({ under, top })
    }
  }

  // The picture.

  resize(w: number, h: number) {
    if (w < 2 || h < 2) return
    this.size = { w, h }
    const ratio = Math.min(devicePixelRatio || 1, Math.sqrt(MAX_PX / (w * h)))
    this.gl.setPixelRatio(ratio)
    this.gl.setSize(w, h, false)
    this.post.setSize(w, h, ratio)
    this.refit()
    // (A canvas sized again is cleared: drawn again now, or it is black for a frame.)
    if (this.compiled && !this.paused && !this.disposed) this.tick(performance.now())
  }

  /** The camera and the table set for the screen and the layout, and everything put straight where it belongs. */
  private refit() {
    if (!this.view) return
    const { w, h } = this.size
    const { layout } = this.view
    // A card for sale is a real card, its real size.
    this.mm = CARD_W / layout.cards[0][0].w
    const far = (h * this.mm) / 2 / Math.tan((T.fov * Math.PI) / 360)
    this.camera.fov = T.fov
    this.camera.aspect = w / h
    this.camera.position.set(0, far * Math.cos(T.tilt), far * Math.sin(T.tilt))
    this.camera.lookAt(0, 0, 0)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    this.furnish()
    this.arrange(true)
  }

  /** The table: on a phone its baize alone, filling the picture; on a larger screen the whole of it, in its frame. */
  private furnish() {
    const { all } = this.view!.layout
    const isPhone = Math.min(this.size.w, this.size.h) <= 540
    let [hx, hz, z] = [ENDLESS, ENDLESS, 0]
    if (!isPhone) {
      const [top, foot] = [this.onBaize(all.x, all.y), this.onBaize(all.x + all.w, all.y + all.h)]
      hx = Math.max(-top.x, foot.x) + MARGIN
      hz = (foot.z - top.z) / 2 + MARGIN
      z = (foot.z + top.z) / 2
    }
    const shape = [hx, hz, z].map(Math.round).join()
    if (this.furniture?.shape === shape) return
    if (this.furniture) {
      this.scene.remove(this.furniture.group)
      this.furniture.group.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose())
    }
    const group = new THREE.Group().add(buildSquareTable(hx, hz))
    group.position.z = z
    if (!isPhone) group.add(buildFloor())
    this.scene.add(group)
    this.furniture = { group, shape }
  }

  /** The point `up` mm over the baize that is seen at a point of the screen (CSS px). */
  private onBaize(x: number, y: number, up = 0) {
    const way = new THREE.Vector3((x / this.size.w) * 2 - 1, 1 - (y / this.size.h) * 2, 0.5).unproject(this.camera).sub(this.camera.position)
    return this.camera.position.clone().addScaledVector(way, (up - this.camera.position.y) / way.y)
  }

  /** A card's pose over a rectangle of the screen. */
  private poseIn(r: Rect, { over = 0, up = 0, turn = 0, rise = 0 } = {}): Pose {
    const p = this.onBaize(r.x + r.w / 2, r.y + r.h / 2, up)
    const k = (r.w * this.mm * (1 - up / this.camera.position.y)) / CARD_W
    return { x: p.x, y: up + rise + (CARD_T / 2) * k, z: p.z, k, turn, over, lean: up ? T.tilt : 0 }
  }

  // What lies on it.

  /** What is to be seen from now on; `instant`: at once, nothing moving (a game begun or come back to, the screen turned). */
  show(view: View, instant = false) {
    const isNew = !this.view || view.layout !== this.view.layout
    // (Another game's nobles: laid out from the first place again.)
    if (view.game.nobles.some((n) => !this.nobleOrder?.has(n.id))) this.nobleOrder = undefined
    this.view = view
    if (isNew) this.refit()
    else this.arrange(instant)
  }

  private face(key: string, paint: Paint | (() => HTMLCanvasElement), density = 7) {
    let m = this.faces.get(key)
    if (!m) {
      const map = new THREE.CanvasTexture(paint.length ? drawn(paint as Paint, density) : (paint as () => HTMLCanvasElement)())
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = 8
      m = new THREE.MeshPhysicalMaterial({ map, alphaTest: 0.5, roughness: 0.7, specularIntensity: 0.25 })
      this.faces.set(key, m)
    }
    return m
  }

  /** A pack's top card, with how many are left: its back drawn once, the number put on it anew. */
  private packFace(tier: number, left: number) {
    const key = `pack:${tier}:${left}`
    for (const k of [...this.faces.keys()]) if (k.startsWith(`pack:${tier}:`) && k !== key) this.forget(k)
    return this.face(key, backFace(tier, left))
  }

  private newCard(front: THREE.Material, back: THREE.Material, face: string, pose: Pose): Card {
    const mesh = new THREE.Mesh(this.cardGeo, [front, back, edgeMaterial()])
    mesh.castShadow = mesh.receiveShadow = true
    this.scene.add(mesh)
    const put = (p: Pose) => {
      mesh.position.set(p.x, p.y, p.z)
      mesh.rotation.set(p.lean, p.turn, p.over * Math.PI)
      mesh.scale.setScalar(p.k)
    }
    const c: Card = { mesh, face, pose, isLeaving: false, put }
    put(pose)
    return c
  }

  private go(o: Thing, to: Pose, { wait = 0, ms = T.card, lift = 12, instant = false, done = undefined as (() => void) | undefined } = {}) {
    this.dirty = true
    if (instant) {
      o.move = undefined
      o.pose = to
      o.put(to)
      done?.()
      return
    }
    if (isSame(o.move?.to ?? o.pose, to)) return
    o.move = { from: o.pose, to, t0: performance.now() + wait, ms, lift, done }
  }

  /** Everything sent to where the view has it. */
  private arrange(instant: boolean) {
    const { game, me, layout, held } = this.view!
    if (instant) this.later = []
    const seatLayout = (seat: number) => layout.seats[(seat - me + game.players.length) % game.players.length]
    const wanted = new Map<string, { face: () => [THREE.Material, THREE.Material]; name: string; to: Pose; from?: Pose; wait?: number; lift?: number }>()
    const back = (tier: number) => this.face(`back:${tier}`, backFace(tier))
    const turnOf = (id: number) => (seeded(id + 3)() - 0.5) * 0.014
    const ofCard = (id: number) => (): [THREE.Material, THREE.Material] => [this.face(`card:${id}`, cardFace(CARDS[id])), back(CARDS[id].tier)]
    const fromPack = (tier: number) => this.poseIn(layout.packs[tier], { over: 1, rise: game.packs[tier].length * CARD_T + 1 })
    const isHeld = (card: number) => !!held && 'card' in held && held.card === card

    game.rows.forEach((row, tier) =>
      row.forEach((id, i) => {
        if (id === null) return
        const to = isHeld(id) ? this.poseIn(layout.held, { up: HELD_UP }) : this.poseIn(layout.cards[tier][i], { turn: turnOf(id) })
        // (A card bought goes first, the next one after it.)
        wanted.set(`card:${id}`, { face: ofCard(id), name: '', to, from: fromPack(tier), wait: 380, lift: CARD_W / 2 })
      }),
    )
    game.players.forEach((p, seat) => {
      const at = seatLayout(seat)
      p.kept.forEach((id, i) => {
        const isMine = seat === me
        const to = isHeld(id) ? this.poseIn(layout.held, { up: HELD_UP }) : this.poseIn(at.kept[i], { over: isMine ? 0 : 1 })
        wanted.set(`card:${id}`, { face: ofCard(id), name: '', to, from: fromPack(CARDS[id].tier), lift: isMine ? CARD_W / 2 : 20 })
      })
      p.nobles.forEach((n, i) => wanted.set(`noble:${n.id}`, { face: () => this.nobleMaterials(n), name: '', to: this.poseIn(at.nobles[i], { rise: i * CARD_T }), wait: 300, lift: 40 }))
    })
    // (Laid out for as many as there were: one gone leaves its place empty.)
    const all = game.players.length + 1
    const places = layout.nobles
    this.nobleOrder ??= new Map()
    for (const n of game.nobles) if (!this.nobleOrder.has(n.id)) this.nobleOrder.set(n.id, this.nobleOrder.size % all)
    for (const n of game.nobles) wanted.set(`noble:${n.id}`, { face: () => this.nobleMaterials(n), name: '', to: this.poseIn(places[this.nobleOrder.get(n.id)!]) })
    if (held && 'tier' in held) {
      const { tier } = held
      wanted.set(`top:${tier}`, { face: () => [back(tier), back(tier)], name: '', to: this.poseIn(layout.held, { up: HELD_UP }), from: fromPack(tier) })
    }

    // Cards bought: to the small card that counts them, and into it.
    const landing = new Map<string, number>()
    for (const [key, c] of this.cards) {
      if (wanted.has(key) || key.startsWith('count:')) continue
      const id = key.startsWith('card:') ? Number(key.slice(5)) : -1
      const seat = game.players.findIndex((p) => p.cards.includes(id))
      const tier = key.startsWith('top:') ? Number(key.slice(4)) : -1
      if (instant || (seat < 0 && tier < 0)) {
        this.drop(key)
        continue
      }
      if (c.isLeaving) continue
      c.isLeaving = true
      const drop = () => this.drop(key)
      if (tier >= 0) this.go(c, { ...fromPack(tier), over: 0 }, { ms: T.card * 0.6, done: drop })
      else {
        const colour = CARDS[id].colour
        landing.set(`${seat}:${colour}`, performance.now() + T.card)
        this.go(c, this.poseIn(seatLayout(seat).counts[colour], { rise: 3 }), { lift: 40, done: drop })
        if (this.o.sound !== false) cardSound('play', T.card * 0.85)
      }
    }

    let dealt = 0
    for (const [key, w] of wanted) {
      let c = this.cards.get(key)
      const isNew = !c
      if (!c) {
        const [front, rear] = w.face()
        c = this.newCard(front, rear, key, !instant && w.from ? w.from : w.to)
        this.cards.set(key, c)
      }
      c.isLeaving = false
      const isOver = (c.move?.to ?? c.pose).over !== w.to.over
      if (!instant && isNew && w.from) {
        if (this.o.sound !== false && !key.startsWith('top:')) dealSound((w.wait ?? 0) + dealt * 60)
        this.go(c, w.to, { wait: (w.wait ?? 0) + dealt++ * 60, lift: w.lift })
      } else this.go(c, w.to, { instant, wait: isNew || !key.startsWith('noble:') ? 0 : w.wait, lift: isOver ? CARD_W / 2 : 14, ms: key.startsWith('card:') && held ? T.card * 0.7 : T.card })
    }

    // How many cards each player has bought, a small card a colour: one more once the card has come to it.
    game.players.forEach((p, seat) => {
      bonuses(p).forEach((n, colour) => {
        const key = `count:${seat}:${colour}`
        const pose = this.poseIn(seatLayout(seat).counts[colour], { turn: (seeded(seat * 7 + colour + 1)() - 0.5) * 0.06 })
        const set = () => {
          if (this.disposed) return
          const name = `${colour}:${n}`
          let c = this.cards.get(key)
          if (c && (!n || c.face !== name)) {
            this.drop(key)
            c = undefined
          }
          if (!n) return
          if (!c) {
            const print = this.face(`count:${name}`, countFace(colour, n), 4)
            this.cards.set(key, this.newCard(print, print, name, pose))
          } else this.go(c, pose, { instant: true })
          this.dirty = true
        }
        const at = landing.get(`${seat}:${colour}`)
        if (at && !instant) this.later.push({ at, set })
        else if (!this.later.length || instant) set()
      })
    })

    this.packs.forEach(({ under, top }, tier) => {
      const left = game.packs[tier].length
      const pose = this.poseIn(layout.packs[tier])
      const random = seeded(tier + 5)
      const o = new THREE.Object3D()
      for (let i = 0; i < left; i++) {
        o.position.set(pose.x + (random() - 0.5) * 1.2, (CARD_T / 2 + i * CARD_T) * pose.k, pose.z + (random() - 0.5) * 1.2)
        o.scale.setScalar(pose.k)
        o.updateMatrix()
        under.setMatrixAt(i, o.matrix)
      }
      under.count = Math.max(0, left - 1)
      under.instanceMatrix.needsUpdate = true
      top.visible = left > 0
      if (!left) return
      const face = this.packFace(tier, left)
      top.material = [face, face, edgeMaterial()]
      top.position.copy(o.position)
      top.scale.copy(o.scale)
    })

    this.arrangeChips(instant)
    this.dirty = true
  }

  /** Where each noble lies while on the table, kept as the others go. */
  private nobleOrder: Map<number, number> | undefined
  /** What changes once something has landed. */
  private later: { at: number; set: () => void }[] = []

  private nobleMaterials(n: Game['nobles'][number]): [THREE.Material, THREE.Material] {
    const face = this.face(`noble:${n.id}:${n.portrait}`, nobleFace(n), 6)
    return [face, face]
  }

  /** A face that is not seen again, out of the GPU's memory. */
  private forget(key: string) {
    const m = this.faces.get(key)
    m?.map?.dispose()
    m?.dispose()
    this.faces.delete(key)
  }

  private drop(key: string) {
    const c = this.cards.get(key)
    if (!c) return
    this.scene.remove(c.mesh)
    this.cards.delete(key)
    if (key.startsWith('card:')) this.forget(key)
    this.dirty = true
  }

  /** The chips: each goes from the top of one pile to the top of another, as few of them as will do. */
  private arrangeChips(instant: boolean) {
    const { game, me, layout, chosen } = this.view!
    const totals = game.bank.map((n, colour) => n + game.players.reduce((a, p) => a + p.chips[colour], 0))
    if (this.chipMeshes.length !== totals.length || totals.some((n, colour) => this.chipMeshes[colour].instanceMatrix.count !== n)) this.mint(totals)
    const placed = (place: number, colour: number) => (place === BANK ? game.bank[colour] : (game.players[place]?.chips[colour] ?? 0))
    let moved = 0
    for (let colour = 0; colour < totals.length; colour++) {
      const mine = this.chips.filter((c) => c.colour === colour)
      const piles = new Map<number, Chip[]>()
      for (const place of [BANK, ...game.players.keys()]) piles.set(place, mine.filter((c) => c.place === place).sort((a, b) => a.i - b.i))
      const loose = mine.filter((c) => !piles.has(c.place))
      for (const [place, pile] of piles) while (pile.length > placed(place, colour)) loose.push(pile.pop()!)
      const fresh = new Set(loose)
      for (const [place, pile] of piles)
        while (pile.length < placed(place, colour)) {
          const c = loose.pop()!
          c.place = place
          pile.push(c)
        }
      for (const [place, pile] of piles) {
        const r = place === BANK ? layout.bank[colour] : layout.seats[(place - me + game.players.length) % game.players.length].chips[colour]
        const k = place === BANK ? 1 : (r.w * this.mm * 0.95) / CHIP_D
        const up = place === (game.mustGiveBack && game.turn === me ? me : BANK) ? (chosen[colour] ?? 0) : 0
        pile.forEach((c, i) => {
          c.i = i
          const raised = i - (pile.length - up)
          const isUp = raised >= 0
          const random = seeded(c.colour * 50 + this.chips.indexOf(c) * 7 + place + 2)
          const [a, d] = [random() * 7, i ? MESS * k * (0.45 + 0.55 * random()) : 0]
          const p = this.onBaize(r.x + r.w / 2, r.y + r.h * (isUp ? 0.36 - raised * 0.12 : up ? 0.6 : 0.5), isUp ? CHOSEN_UP : 0)
          const to: Pose = { x: p.x + Math.cos(a) * d, y: isUp ? CHOSEN_UP + raised * CHIP_T : i * CHIP_T * k, z: p.z + Math.sin(a) * d, k: isUp ? k * 0.92 : k, turn: random() * 7, over: 0, lean: 0 }
          if (!fresh.has(c)) return this.go(c, to, { instant, ms: 220, lift: 0 })
          const wait = instant ? 0 : moved++ * 70
          this.go(c, to, { instant, wait, ms: T.chip, lift: 45 })
          if (!instant && this.o.sound !== false && moved <= 6) chipSound(moved % 2 ? 1 : 2, wait + T.chip * 0.9)
        })
      }
    }
  }

  /** As many chips as the game has, all in the bank. */
  private mint(totals: number[]) {
    for (const m of this.chipMeshes) this.scene.remove(m)
    this.chips = []
    this.chipMeshes = totals.map((n, colour) => {
      const mesh = chipMeshFor(CHIPS[colour], n, true)
      mesh.count = n
      if (colour === GOLD) for (const m of (mesh.material as THREE.MeshPhysicalMaterial[]).slice(0, 2)) m.color.set(GOLD_CHIP)
      const o = new THREE.Object3D()
      for (let i = 0; i < n; i++) {
        const put = (p: Pose) => {
          o.position.set(p.x, p.y, p.z)
          o.rotation.y = p.turn
          o.scale.setScalar(p.k)
          o.updateMatrix()
          mesh.setMatrixAt(i, o.matrix)
          mesh.instanceMatrix.needsUpdate = true
        }
        this.chips.push({ colour, i, place: BANK, pose: { ...this.poseIn(this.view!.layout.bank[colour]), k: 1 }, put })
      }
      this.scene.add(mesh)
      return mesh
    })
  }

  // Drawing.

  start() {
    const done = () => {
      this.compiled = true
      this.dirty = true
      if (!this.paused && !this.disposed) this.tick(performance.now())
    }
    // (The nobles' pictures first: the cards are drawn with them.)
    void noblesLoaded()
      .catch(() => {})
      .then(() => {
        if (this.disposed) return
        for (const [key, m] of this.faces) if (key.startsWith('noble:')) (m.map?.dispose(), m.dispose(), this.faces.delete(key))
        for (const key of [...this.cards.keys()]) if (key.startsWith('noble:')) this.drop(key)
        if (this.view) this.arrange(true)
        return compileFor(this.gl, this.scene, this.camera, this.post.target)
      })
      .then(done, done)
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop)
      if (this.paused || !this.compiled || this.disposed) return
      this.tick(now)
    }
    this.raf = requestAnimationFrame(loop)
  }

  private tick(now: number) {
    const due = this.later.filter((l) => now >= l.at)
    if (due.length) {
      this.later = this.later.filter((l) => now < l.at)
      for (const l of due) l.set()
    }
    let isMoving = false
    for (const o of [...this.cards.values(), ...this.chips]) isMoving = this.step(o, now) || isMoving
    if (isMoving || this.dirty) {
      this.post.render()
      this.dirty = false
      this.pacer.frame()
    } else if (!this.post.present()) return
    sceneReady(this.gl.domElement)
  }

  private step(o: Thing, now: number) {
    const m = o.move
    if (!m) return false
    if (now < m.t0) return true
    const t = Math.min(1, (now - m.t0) / m.ms)
    const e = ease(t)
    const pose = Object.fromEntries((Object.keys(m.to) as (keyof Pose)[]).map((k) => [k, mix(m.from[k], m.to[k], e)])) as Pose
    pose.y += Math.sin(Math.PI * e) * m.lift
    o.pose = pose
    o.put(pose)
    if (t >= 1) {
      o.move = undefined
      m.done?.()
    }
    return true
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.untune()
    this.post.dispose()
    for (const m of this.faces.values()) {
      m.map?.dispose()
      m.dispose()
    }
    this.cardGeo.dispose()
    this.gl.dispose()
    this.gl.forceContextLoss()
  }
}
