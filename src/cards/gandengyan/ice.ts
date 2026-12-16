// A hand frozen over while its player has a turn to miss for a card of ice (game.ts, isFrozen): ice grows over all of it, holds, and breaks and
// falls away as the turn goes by. All of it was filmed beforehand (vfx/gandengyan/ice.py), for a hand as wide as there is:
// of a narrower one the film's two ends are used, the one going over into the other in the middle.
//
// Before it, rime shoots along the baize from who casts it (rime.py).
//
// The films say what light their ice gives back, how much it hides, and how far aside one sees through it: what is behind it
// is the room's own picture, drawn without the ice (three's transmission pass), read there.

import * as THREE from 'three'

import { FILMS, FPS, fileOf, Reel } from './film'

/** The film's (ice.py): what it takes in (in a hand's height: from side to side, and from how far under the hand's foot to how far up), half the hand's width, and how long the ice takes to be whole (ms). */
const SPAN = 4.4
const TOP = 1.3
const HALF = 1.98
const GROWN = 1600
const WHOLE = (GROWN / 1000) * FPS
const LAST = FILMS.ice.frames - 1
/** The rime's (rime.py): what it takes in, in quarters of its way; and how long it is on its way (ms). */
const RIME = { span: 4.8, top: 2.4 / FILMS.rime.ratio, run: 600, ms: (FILMS.rime.frames / FPS) * 1000 }

/** Where a hand is: the middle of its foot, its turn (x along it, y up it, z to whoever looks at it), how high and how wide it is (mm). */
export type HandAt = { p: THREE.Vector3; q: THREE.Quaternion; high: number; wide: number }

/** How a film of ice is drawn: `span` and `top`, what it takes in, `low` its foot. */
const vert = (low: number, top: number) => /* glsl */ `
uniform vec2 room;
varying vec2 vAt;
void main() {
  vAt = vec2( position.x * room.x, mix( ${low.toFixed(4)}, ${top.toFixed(4)}, position.y ) );
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( vAt, 0.0, 1.0 );
}`

const frag = (span: number, low: number, top: number) => /* glsl */ `
uniform sampler2D was; uniform sampler2D next; uniform float on; uniform float wide; uniform float flip;
uniform sampler2D transmissionSamplerMap; uniform vec2 transmissionSamplerSize;
uniform mat4 modelMatrix; uniform mat4 projectionMatrix;
varying vec2 vAt;
// Four to a picture: the light, how much it hides; how far aside it has one see, across and up.
vec3 of( float i, float j, vec2 p ) {
  vec2 at = ( vec2( i, j ) + clamp( p, 0.002, 0.998 ) ) / 2.0;
  return mix( texture2D( was, at ).rgb, texture2D( next, at ).rgb, on );
}
struct Ice { vec3 light; float cover; vec2 bend; };
Ice ice( float x ) {
  vec2 p = vec2( x / ${span.toFixed(2)} + 0.5, ( ${top.toFixed(4)} - vAt.y ) / ${(top - low).toFixed(4)} );
  vec3 light = of( 0.0, 0.0, p );
  return Ice( light * light * 2.1, max( 0.0, of( 1.0, 0.0, p ).g - 0.01 ) / 0.99, vec2( of( 0.0, 1.0, p ).g, of( 1.0, 1.0, p ).g ) - 0.502 );
}
void main() {
  // (A wider hand than it was made for: drawn out.)
  float out_ = max( 1.0, wide / ${(2 * HALF).toFixed(2)} );
  float x = vAt.x / out_ * flip, off = ${HALF.toFixed(2)} - 0.5 * wide / out_;
  float k = smoothstep( -0.11, 0.11, x );
  Ice a;
  if ( k <= 0.0 ) a = ice( x - off );
  else if ( k >= 1.0 ) a = ice( x + off );
  else {
    Ice l = ice( x - off ), r = ice( x + off );
    a = Ice( mix( l.light, r.light, k ), mix( l.cover, r.cover, k ), mix( l.bend, r.bend, k ) );
  }
  a.bend.x *= flip;
  float lens = length( a.bend );
  float there = max( smoothstep( 0.006, 0.05, a.cover ), smoothstep( 0.02, 0.06, lens ) );
  if ( there < 0.004 ) discard;
  // What is behind it, seen aside, and the more blurred the more frost there is.
  vec4 at = projectionMatrix * viewMatrix * modelMatrix * vec4( vAt + a.bend * 0.085, 0.0, 1.0 );
  vec3 behind = textureLod( transmissionSamplerMap, at.xy / at.w * 0.5 + 0.5, 0.2 + 1.7 * sqrt( a.cover ) ).rgb;
  // (Ice takes the red out of it, the more the more it is seen through aslant.)
  behind *= mix( vec3( 1.0 ), vec3( 0.42, 0.76, 1.0 ), clamp( 0.72 + lens, 0.0, 1.0 ) );
  gl_FragColor = vec4( ( behind * ( 1.0 - a.cover ) + a.light ) * there, there );
}`

/** The mist that comes off it (chill.py): how much of it there is, of what was filmed. */
const MIST = 0.5
const mistFrag = (span: number, low: number, top: number) => /* glsl */ `
uniform sampler2D was; uniform sampler2D next; uniform float on; uniform float wide; uniform float flip; uniform float much;
varying vec2 vAt;
// Two to a picture, one under the other: the light, and how much it hides.
vec4 mist( float x ) {
  vec2 p = clamp( vec2( x / ${span.toFixed(2)} + 0.5, ( ${top.toFixed(4)} - vAt.y ) / ${(top - low).toFixed(4)} ), 0.004, 0.996 );
  vec2 a = vec2( p.x, p.y * 0.5 ), b = a + vec2( 0.0, 0.5 );
  vec3 light = mix( texture2D( was, a ).rgb, texture2D( next, a ).rgb, on );
  return vec4( light * light, max( 0.0, mix( texture2D( was, b ).g, texture2D( next, b ).g, on ) - 0.012 ) );
}
void main() {
  float out_ = max( 1.0, wide / ${(2 * HALF).toFixed(2)} );
  float x = vAt.x / out_ * flip, off = ${HALF.toFixed(2)} - 0.5 * wide / out_;
  gl_FragColor = mix( mist( x - off ), mist( x + off ), smoothstep( -0.3, 0.3, x ) ) * vec4( 1.5, 1.5, 1.5, 1.0 ) * much;
  if ( gl_FragColor.a < 0.002 ) discard;
}`

/** A run of the film: since when it grows, and since when it breaks (null: not yet). */
type Take = { reel: Reel; t0: number; thaw: number | null; isReady: boolean }

type Frozen = { mesh: Sheet['mesh']; u: Uniforms; mist: ReturnType<typeof mistSheet>; take: Take; /** What it shows till its own take has come. */ till: Take | null; wide: number; isMeant: boolean }
/** Rime on its way: from where, and to whom, and between when and when (ms). */
type Run = { sheet: Sheet; reel: Reel; from: number; till: number }
type Sheet = ReturnType<typeof sheet>
type Uniforms = Record<'was' | 'next' | 'on' | 'wide' | 'flip' | 'room', THREE.IUniform>

const none = new THREE.Texture()
const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)

/** Ice as one of the films has it, in the room: three's own material for what is seen through, so that it draws what is behind first, and gives it. */
function sheet(name: 'ice' | 'rime') {
  const [span, top] = name === 'ice' ? [SPAN, TOP] : [RIME.span, RIME.top]
  const low = top - span / FILMS[name].ratio
  const u: Uniforms = { was: { value: none }, next: { value: none }, on: { value: 0 }, wide: { value: 2 * HALF }, flip: { value: 1 }, room: { value: new THREE.Vector2(span, 1) } }
  const m = new THREE.MeshPhysicalMaterial({ transmission: 1, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u)
    shader.vertexShader = vert(low, top)
    shader.fragmentShader = frag(span, low, top)
  }
  m.customProgramCacheKey = () => name
  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>(plane, m)
  mesh.frustumCulled = false
  mesh.renderOrder = name === 'ice' ? 8 : 7
  return { mesh, u }
}

function mistSheet() {
  const u = { was: { value: none }, next: { value: none }, on: { value: 0 }, wide: { value: 2 * HALF }, flip: { value: 1 }, room: { value: new THREE.Vector2(SPAN, 1) }, much: { value: 0 } }
  const low = TOP - SPAN / FILMS.chill.ratio
  const m = new THREE.ShaderMaterial({ vertexShader: vert(low, TOP), fragmentShader: mistFrag(SPAN, low, TOP), uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(plane, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 9
  return { mesh, u }
}

export class Ice {
  readonly group = new THREE.Group()
  private seats = new Map<number, Frozen>()
  private takes = new Set<Take>()
  /** One with its first pictures opened, for the next. */
  private spare: Take | null = null
  private runs: Run[] = []
  /** The mist's film, twice: the one opens again while the other plays. */
  private mist: { reels: [Reel, Reel]; t0: number } | null = null
  private last = 0
  /** For the shaders to be made: never seen. */
  readonly warm = [sheet('ice').mesh, sheet('rime').mesh, mistSheet().mesh]

  constructor(private gl: THREE.WebGLRenderer) {
    for (const m of this.warm) {
      m.visible = false
      this.group.add(m)
    }
  }

  fetch() {
    void fileOf('ice', 'tall')
    void fileOf('rime', 'tall')
    void fileOf('chill', 'tall')
  }

  private take(t0: number, at: number): Take {
    const take: Take = { reel: new Reel(this.gl), t0, thaw: null, isReady: false }
    this.takes.add(take)
    void take.reel.load(fileOf('ice', 'tall'), at)
    return take
  }

  /** Ice is on its way: its first pictures opened. */
  ready() {
    this.spare ??= this.take(0, 0)
  }

  /** Rime from `a` to `b` on the baize: it starts at `from`, and is there at `till`. */
  run(a: THREE.Vector3, b: THREE.Vector3, from: number, till: number) {
    const way = b.clone().sub(a).setY(0)
    const s = sheet('rime')
    const reel = new Reel(this.gl)
    void reel.load(fileOf('rime', 'tall'))
    s.mesh.position.copy(a).add(b).multiplyScalar(0.5).setY(1.5)
    s.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(way.clone().normalize(), new THREE.Vector3(way.z, 0, -way.x).normalize(), new THREE.Vector3(0, 1, 0)))
    s.mesh.scale.setScalar(way.length() / 4)
    s.mesh.visible = false
    this.group.add(s.mesh)
    this.runs.push({ sheet: s, reel, from, till })
  }

  private end(r: Run) {
    this.runs = this.runs.filter((o) => o !== r)
    this.group.remove(r.sheet.mesh)
    r.sheet.mesh.material.dispose()
    r.reel.unload()
  }

  /** Seat `s`'s hand freezes over from `t0` on; `isWhole`: it is so already. */
  freeze(s: number, t0: number, isWhole = false) {
    const f = this.seats.get(s)
    if (f && f.take.thaw === null) return
    if (f) this.drop(s)
    const from = isWhole ? t0 - GROWN : t0
    // (Those that freeze over at once, by one run of the film.)
    let take = [...this.takes].find((t) => t !== this.spare && t.thaw === null && t.t0 === from)
    if (!take) {
      take = (!isWhole && this.spare) || this.take(from, isWhole ? WHOLE : 0)
      if (take === this.spare) this.spare = null
      take.t0 = from
    }
    const { mesh, u } = sheet('ice')
    const mist = mistSheet()
    // (Two side by side are not the same.)
    u.flip.value = mist.u.flip.value = s % 2 ? -1 : 1
    mist.mesh.visible = false
    this.group.add(mesh, mist.mesh)
    if (!this.mist) {
      const reels: [Reel, Reel] = [new Reel(this.gl), new Reel(this.gl)]
      for (const r of reels) void r.load(fileOf('chill', 'tall'))
      this.mist = { reels, t0 }
    }
    this.seats.set(s, { mesh, u, mist, take, till: null, wide: 0, isMeant: true })
  }

  /** The ice on seat `s`'s hand breaks: once it has all grown. */
  thaw(s: number, now: number) {
    const f = this.seats.get(s)
    if (!f || f.take.thaw !== null) return
    const at = Math.max(now, f.take.t0 + GROWN)
    if ([...this.seats.values()].some((o) => o !== f && o.take === f.take)) {
      f.till = f.take
      f.take = this.take(f.take.t0, WHOLE)
    }
    f.take.thaw = at
  }

  isFrozen(s: number) {
    return this.seats.get(s)?.take.thaw === null
  }

  /** The seats whose ice has not begun to break. */
  get frozen() {
    return [...this.seats].filter(([, f]) => f.take.thaw === null).map(([s]) => s)
  }

  private drop(s: number) {
    const f = this.seats.get(s)
    if (!f) return
    this.seats.delete(s)
    this.group.remove(f.mesh, f.mist.mesh)
    f.mesh.material.dispose()
    f.mist.mesh.material.dispose()
    if (!this.seats.size && this.mist) {
      for (const r of this.mist.reels) r.unload()
      this.mist = null
    }
    for (const t of [f.take, f.till]) if (t && ![...this.seats.values()].some((o) => o.take === t || o.till === t)) this.let(t)
  }

  private let(t: Take) {
    t.reel.unload()
    this.takes.delete(t)
    if (this.spare === t) this.spare = null
  }

  clear() {
    for (const s of [...this.seats.keys()]) this.drop(s)
    for (const t of [...this.takes]) this.let(t)
    for (const r of [...this.runs]) this.end(r)
  }

  /** As it is at `now`, each on its hand. Whether any of it moves. */
  step(now: number, handAt: (seat: number) => HandAt | null): boolean {
    const dt = Math.min(50, Math.max(0, now - this.last))
    this.last = now
    let moves = this.runs.length > 0
    for (const r of [...this.runs]) {
      const ms = now < r.till ? ((now - r.from) / (r.till - r.from)) * RIME.run : RIME.run + now - r.till
      if (ms >= RIME.ms) {
        this.end(r)
        continue
      }
      const k = ms < 0 ? null : r.reel.at((ms / 1000) * FPS)
      r.sheet.mesh.visible = k !== null
      r.sheet.u.was.value = r.reel.textures[0]
      r.sheet.u.next.value = r.reel.textures[1]
      r.sheet.u.on.value = k ?? 0
    }
    const on = new Map<Take, number | null>()
    for (const t of this.takes) {
      if (t === this.spare) continue
      const ms = t.thaw === null || now < t.thaw ? Math.min(now - t.t0, GROWN) : GROWN + now - t.thaw
      on.set(t, t.reel.at(Math.max(0, Math.min((ms / 1000) * FPS, LAST))))
    }
    // The mist, round and round; the next round's first pictures opened before this one is over.
    let mist: { reel: Reel; k: number } | null = null
    if (this.mist) {
      const { reels, t0 } = this.mist
      const f = Math.max(0, ((now - t0) / 1000) * FPS)
      const round = Math.floor(f / FILMS.chill.frames)
      const at = f - round * FILMS.chill.frames
      const k = reels[round % 2].at(Math.min(at, FILMS.chill.frames - 1))
      if (at > 30) reels[(round + 1) % 2].at(0)
      if (k !== null) mist = { reel: reels[round % 2], k }
    }
    for (const [s, f] of [...this.seats]) {
      const { take, u, mesh } = f
      if (take.thaw !== null && now >= take.thaw + ((LAST - WHOLE) / FPS) * 1000) {
        this.drop(s)
        moves = true
        continue
      }
      if (f.till && on.get(take) != null) f.till = null
      const shown = f.till ?? take
      const k = on.get(shown) ?? null
      const hand = handAt(s)
      mesh.visible = k !== null && !!hand
      moves = true
      f.mist.mesh.visible = !!mist && !!hand
      if (!hand) continue
      // (A card more or fewer: the ice goes over to it.)
      const wide = hand.wide / hand.high
      f.wide = f.wide ? f.wide + (wide - f.wide) * (1 - Math.exp(-dt / 90)) : wide
      mesh.position.copy(hand.p)
      mesh.quaternion.copy(hand.q)
      mesh.scale.setScalar(hand.high)
      const out = Math.max(1, f.wide / (2 * HALF))
      u.room.value.set((f.wide / out + SPAN - 2 * HALF) * out, 1)
      u.wide.value = f.wide
      if (mist) {
        const { mesh: over, u: m } = f.mist
        over.position.copy(hand.p).addScaledVector(ahead.set(0, 0, 1).applyQuaternion(hand.q), hand.high * 0.04)
        over.quaternion.copy(hand.q)
        over.scale.copy(mesh.scale)
        m.room.value.copy(u.room.value as THREE.Vector2)
        m.wide.value = f.wide
        m.was.value = mist.reel.textures[0]
        m.next.value = mist.reel.textures[1]
        m.on.value = mist.k
        // (As the ice comes, so does it; and it is gone with it.)
        m.much.value = MIST * THREE.MathUtils.smoothstep(now, take.t0 + 300, take.t0 + GROWN) * (take.thaw === null ? 1 : 1 - THREE.MathUtils.smoothstep(now, take.thaw + 300, take.thaw + 1100))
      }
      if (k === null) continue
      u.was.value = shown.reel.textures[0]
      u.next.value = shown.reel.textures[1]
      u.on.value = k
    }
    return moves
  }

  dispose() {
    this.clear()
    for (const m of this.warm) m.material.dispose()
  }
}
const ahead = new THREE.Vector3()
