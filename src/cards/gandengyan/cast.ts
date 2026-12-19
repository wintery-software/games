// What a card casts on the table, filmed beforehand (vfx/gandengyan): by two layers, what is in the baize or on it, and
// what is over it, for the cards to lie between the two; and each twice, by the room's lamp, and by its own light alone, in no
// colour, so that one film does for every card of a kind, each in its own colour. It comes at its own pace, stays as long
// as it is wanted, and goes at its own pace; in as many places at once as it reaches.

import * as THREE from 'three'

import { bring, ELEVATION, FILMS, FPS, fileOf, PLANE_VERT, Reel, type View, viewOf } from './film'

const { lerp, clamp, smoothstep } = THREE.MathUtils

/** When each has come, and when it is let go (pictures): as its film has it (UP, GO). One that only goes off has neither. */
const CASTS = {
  arc: { up: 12, go: 66 },
  blast: { up: 0, go: 0 },
  clock: { up: 34, go: 96 },
  curse: { up: 40, go: 100 },
  murk: { up: 36, go: 92 },
  pyre: { up: 26, go: 86 },
  rift: { up: 34, go: 84 },
  scan: { up: 22, go: 90 },
  shaft: { up: 24, go: 84 },
  ward: { up: 26, go: 52 },
  zero: { up: 46, go: 96 },
} as const
export type CastName = keyof typeof CASTS
/** What a thing is made of, deeper in its colour than it was filmed: the room's warm light takes the blue out of ice. */
const BODY: Partial<Record<CastName, THREE.Color>> = { zero: new THREE.Color(0.5, 0.86, 1.3) }

/** Three to a row: what the lamp shows, how much it hides, its own light; what is over the table under what is on it. */
const FRAG = /* glsl */ `
uniform sampler2D was; uniform sampler2D next; uniform float on; uniform float flip; uniform float much; uniform float there; uniform float layer; uniform vec3 ink; uniform vec3 body;
varying vec2 vAt;
vec3 part( sampler2D of, float i ) {
  // (Kept off a picture's own edge, the next one's start.)
  vec2 p = clamp( vec2( flip > 0.5 ? 1.0 - vAt.x : vAt.x, 1.0 - vAt.y ), 0.003, 0.997 );
  return texture2D( of, ( vec2( i, layer ) + p ) / vec2( 3.0, 2.0 ) ).rgb;
}
vec3 of( float i ) { vec3 a = part( was, i ), b = part( next, i ); return mix( a * a, b * b, on ); }
void main() {
  // (Black is not quite 0, once it has been a film.)
  float cover = max( 0.0, mix( part( was, 1.0 ).g, part( next, 1.0 ).g, on ) - 0.012 ) / 0.988;
  float glow = max( 0.0, of( 2.0 ).g - 0.0003 ) * 4.0;
  if ( max( cover, glow ) < 0.002 ) discard;
  // (The deeper in colour the less there is of it, its hottest going over to white.)
  // (The thinnest of a smoke's edge goes over into nothing, with no line round it.)
  gl_FragColor = vec4( of( 0.0 ) * body * smoothstep( 0.0, 0.04, cover ) + mix( ink * ink, vec3( 1.0 ), smoothstep( 1.0, 4.5, glow ) * 0.5 ) * glow, cover ) * much * there;
}`

/** Where one is, how many times as large as it was filmed, and how much of it is there (1: all). */
export type Place = { p: THREE.Vector3; size: number; isFlipped?: boolean; much?: number }
/** At most so many at once: one for each at the table. */
const PLACES = 4

export class Cast {
  readonly group = new THREE.Group()
  private reel: Reel
  private view: View | null = null
  private u = { was: { value: new THREE.Texture() }, next: { value: new THREE.Texture() }, on: { value: 0 }, much: { value: 0 }, ink: { value: new THREE.Color() }, body: { value: new THREE.Color(1, 1, 1) } }
  private meshes: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = []

  constructor(
    private name: CastName,
    gl: THREE.WebGLRenderer,
  ) {
    this.reel = new Reel(gl)
    this.u.body.value.copy(BODY[name] ?? this.u.body.value)
    const plane = new THREE.PlaneGeometry(1, 1)
    for (let i = 0; i < PLACES; i++)
      for (const layer of [0, 1]) {
        const mesh = new THREE.Mesh(
          plane,
          new THREE.ShaderMaterial({
            vertexShader: PLANE_VERT,
            fragmentShader: FRAG,
            uniforms: { ...this.u, flip: { value: 0 }, there: { value: 1 }, layer: { value: layer }, depthAt: { value: layer ? 60 : 0.6 } },
            transparent: true,
            depthWrite: false,
            // (The light is already as much as there is of it.)
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneMinusSrcAlphaFactor,
          }),
        )
        mesh.renderOrder = layer ? 15 : 3
        mesh.frustumCulled = false
        mesh.visible = false
        this.meshes.push(mesh)
        this.group.add(mesh)
      }
  }

  /** How long it takes to go, once it is let go (ms). */
  get goneMs() {
    return ((FILMS[this.name].frames - CASTS[this.name].go) / FPS) * 1000
  }

  /** How long it takes to come (ms). */
  get comeMs() {
    return (CASTS[this.name].up / FPS) * 1000
  }

  /** Brought to this device, not yet opened. */
  fetch(steep: number) {
    bring(this.name, viewOf(steep))
  }

  /** Its first pictures opened, for a camera this steep (rad). */
  load(steep: number) {
    const view = viewOf(steep)
    if (view === this.view) return void this.reel.at(0)
    this.view = view
    void this.reel.load(fileOf(this.name, view))
  }

  unload() {
    if (!this.view) return
    this.view = null
    this.hide()
    this.reel.unload()
  }

  hide() {
    for (const m of this.meshes) m.visible = false
  }

  /** As it is `s` ms after it starts, there by `by` (if that is not its own pace), let go at `end`: in each of these places, in this light. How bright it is (0 to 1). */
  show(s: number, end: number, places: Place[], ink: THREE.Color, camera: THREE.Camera, steep: number, by = this.comeMs): number {
    this.hide()
    if (!this.view || s < 0 || s >= end + this.goneMs) return 0
    const { up, go } = CASTS[this.name]
    const { frames, span, ratio, high } = FILMS[this.name]
    const come = Math.min(by, end * 0.7)
    const f = s < come ? (up * s) / come : s < end ? lerp(up, go, (s - come) / (end - come)) : go + ((s - end) / 1000) * FPS
    const on = this.reel.at(Math.min(f, frames - 1))
    if (on === null) return 0
    const { u } = this
    u.was.value = this.reel.textures[0]
    u.next.value = this.reel.textures[1]
    u.on.value = on
    u.ink.value.copy(ink)
    // (The last wisps, rather than cut off.)
    u.much.value = 1 - smoothstep(f, lerp(go, frames, 0.7), frames - 1)
    const tall = Math.sin(steep) / Math.sin(THREE.MathUtils.degToRad(ELEVATION[this.view]))
    places.slice(0, PLACES).forEach(({ p, size, isFlipped, much = 1 }, i) => {
      if (much < 0.004) return
      for (const mesh of this.meshes.slice(2 * i, 2 * i + 2)) {
        mesh.visible = true
        mesh.quaternion.copy(camera.quaternion)
        mesh.position.set(p.x, p.y + high * size, p.z)
        // (What lies flat on the table is as deep in the picture as this camera has it.)
        mesh.scale.set(span * size, ((span * size) / ratio) * tall, 1)
        mesh.material.uniforms.flip.value = isFlipped ? 1 : 0
        mesh.material.uniforms.there.value = much
      }
    })
    return (up ? clamp(f / up, 0, 1) : 1) * (1 - smoothstep(f, go, frames))
  }

  dispose() {
    this.unload()
    this.meshes[0].geometry.dispose()
    for (const m of this.meshes) m.material.dispose()
  }
}

/** So many may go off at once, each in its own time. */
const BLASTS = 3

/** This far into its film a blast's smoke is gone. */
const SMOKE_GONE = 0.86

/** Things going off on the table, here and there (a bomb, a blast, a rock out of the sky). */
export class Blasts {
  readonly group = new THREE.Group()
  private casts: Cast[]
  private on: ({ t0: number; place: Place; ink: THREE.Color } | null)[] = Array(BLASTS).fill(null)
  private next = 0

  constructor(gl: THREE.WebGLRenderer) {
    this.casts = Array.from({ length: BLASTS }, () => new Cast('blast', gl))
    this.group.add(...this.casts.map((c) => c.group))
  }

  get isOn() {
    return this.on.some((b) => b)
  }

  get meshes() {
    return this.casts.flatMap((c) => c.group.children)
  }

  fetch(steep: number) {
    this.casts[0].fetch(steep)
  }

  /** Some about to go off: so many of them made ready. */
  ready(n: number, steep: number) {
    for (let i = 0; i < Math.min(n, BLASTS); i++) {
      const c = (this.next + i) % BLASTS
      if (!this.on[c]) this.casts[c].load(steep)
    }
  }

  /** One goes off at `t0`, `size` times as large as it was filmed, its fire in `ink`. */
  go(t0: number, p: THREE.Vector3, size: number, ink: THREE.Color, steep: number) {
    this.casts[this.next].load(steep)
    this.on[this.next] = { t0, place: { p: p.clone(), size, isFlipped: this.next % 2 > 0 }, ink: ink.clone() }
    this.next = (this.next + 1) % BLASTS
  }

  step(now: number, camera: THREE.Camera, steep: number) {
    this.on.forEach((b, i) => {
      if (!b) return
      const k = (now - b.t0) / this.casts[i].goneMs
      // (Its last smoke all thins at once: no scrap of it is left hanging over the cards.)
      b.place.much = 1 - smoothstep(k, 0.42, SMOKE_GONE)
      if (k < SMOKE_GONE) return void this.casts[i].show(now - b.t0, 0, [b.place], b.ink, camera, steep)
      this.on[i] = null
      this.casts[i].unload()
    })
  }

  clear() {
    this.on.fill(null)
    for (const c of this.casts) c.unload()
  }

  dispose() {
    for (const c of this.casts) c.dispose()
  }
}

const STREAK_VERT = /* glsl */ `
attribute vec3 how; attribute vec3 tint;
varying vec2 vAt; varying vec3 vHow; varying vec3 vInk;
void main() {
  vAt = uv;
  vHow = how;
  vInk = tint;
  gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4( position, 1.0 );
}`
const STREAK_HEAD = /* glsl */ `
uniform sampler2D was; uniform sampler2D next; uniform float on;
varying vec2 vAt; varying vec3 vHow; varying vec3 vInk;
`
// `how`: how bright, how far along its way it has come, which way up it is.
const BOLT_FRAG = /* glsl */ `${STREAK_HEAD}
void main() {
  vec2 p = vec2( vAt.x, clamp( vHow.z > 0.5 ? vAt.y : 1.0 - vAt.y, 0.002, 0.998 ) );
  // (A flash is not half of one and half of the next.)
  float g = ( on < 0.5 ? texture2D( was, p ) : texture2D( next, p ) ).g;
  g = max( 0.0, g * g - 0.0003 ) * 4.0 * smoothstep( 0.0, 0.12, vAt.y ) * smoothstep( 1.0, 0.88, vAt.y );
  g *= smoothstep( vHow.y + 0.02, vHow.y - 0.02, vAt.x ) * vHow.x;
  if ( g < 0.003 ) discard;
  gl_FragColor = vec4( mix( vInk * vInk, vec3( 1.0 ), smoothstep( 1.2, 4.0, g ) * 0.55 ) * g * 0.95, 0.0 );
}`
// `how`: how much of it, how much of that is fire, which way up it is. One under another: what the lamp shows, how much it hides, its own light.
const TRAIL_FRAG = /* glsl */ `${STREAK_HEAD}
vec3 part( sampler2D of, float i ) { return texture2D( of, vec2( vAt.x, ( i + clamp( vHow.z > 0.5 ? vAt.y : 1.0 - vAt.y, 0.004, 0.996 ) ) / 3.0 ) ).rgb; }
vec3 of( float i ) { vec3 a = part( was, i ), b = part( next, i ); return mix( a * a, b * b, on ); }
void main() {
  float cover = max( 0.0, mix( part( was, 1.0 ).g, part( next, 1.0 ).g, on ) - 0.012 ) / 0.988;
  float glow = max( 0.0, of( 2.0 ).g - 0.0003 ) * 4.0 * vHow.y;
  if ( max( cover, glow ) < 0.002 ) discard;
  gl_FragColor = vec4( of( 0.0 ) + mix( vInk * vInk, vec3( 1.0 ), smoothstep( 1.0, 4.5, glow ) * 0.5 ) * glow, cover ) * vHow.x;
}`

/** At most so many at once. */
const STREAKS = 24

/** One film in many places at once, each lying along a way of its own and facing the lens. */
class Streaks {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private reel: Reel
  private isLoaded = false
  private isThere = false
  private how = new THREE.InstancedBufferAttribute(new Float32Array(STREAKS * 3), 3)
  private tint = new THREE.InstancedBufferAttribute(new Float32Array(STREAKS * 3), 3)
  private n = 0

  constructor(
    gl: THREE.WebGLRenderer,
    protected name: 'bolt' | 'trail' | 'meteor',
    frag: string,
    order: number,
    depthTest: boolean,
  ) {
    this.reel = new Reel(gl)
    const plane = new THREE.PlaneGeometry(1, 1)
    plane.setAttribute('how', this.how)
    plane.setAttribute('tint', this.tint)
    this.mesh = new THREE.InstancedMesh(
      plane,
      new THREE.ShaderMaterial({
        vertexShader: STREAK_VERT,
        fragmentShader: frag,
        uniforms: { was: { value: new THREE.Texture() }, next: { value: new THREE.Texture() }, on: { value: 0 } },
        transparent: true,
        depthWrite: false,
        depthTest,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
      STREAKS,
    )
    this.mesh.renderOrder = order
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.visible = false
  }

  fetch() {
    bring(this.name, 'tall')
  }

  load() {
    if (this.isLoaded) return
    this.isLoaded = true
    void this.reel.load(fileOf(this.name, 'tall'))
  }

  unload() {
    if (!this.isLoaded) return
    this.isLoaded = false
    this.hide()
    this.reel.unload()
  }

  hide() {
    this.n = 0
    this.mesh.visible = false
  }

  /** Its picture `s` ms on, none put anywhere yet. */
  at(s: number) {
    this.n = 0
    const on = this.reel.at(((Math.max(0, s) / 1000) * FPS) % (FILMS[this.name].frames - 1))
    this.isThere = on !== null
    const u = this.mesh.material.uniforms
    u.was.value = this.reel.textures[0]
    u.next.value = this.reel.textures[1]
    u.on.value = on ?? 0
  }

  /** One about `mid`, along `way` (1 long), so long and so wide (mm); `how` as its shader has it. */
  protected lay(mid: THREE.Vector3, way: THREE.Vector3, long: number, wide: number, camera: THREE.Camera, ink: THREE.Color, how: [number, number, number]) {
    if (!this.isThere || this.n >= STREAKS || how[0] < 0.01) return
    out.copy(camera.position).sub(mid)
    up.crossVectors(out, way).normalize()
    out.crossVectors(way, up)
    place.makeBasis(along.copy(way).multiplyScalar(long), up.multiplyScalar(wide), out).setPosition(mid)
    this.mesh.setMatrixAt(this.n, place)
    this.how.setXYZ(this.n, ...how)
    this.tint.setXYZ(this.n, ink.r, ink.g, ink.b)
    this.n++
  }

  done() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    this.mesh.instanceMatrix.needsUpdate = true
    this.how.needsUpdate = true
    this.tint.needsUpdate = true
  }

  dispose() {
    this.unload()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
  }
}

/** Bolts from place to place, light alone. */
export class Bolts extends Streaks {
  constructor(gl: THREE.WebGLRenderer) {
    // (It is in the air, and its forks to the side that is down would go into the table.)
    super(gl, 'bolt', BOLT_FRAG, 23, false)
  }

  /** One from `a` to `b`, `much` as bright, `reach` (0 to 1) of its way there. */
  put(a: THREE.Vector3, b: THREE.Vector3, much: number, reach: number, ink: THREE.Color, camera: THREE.Camera, isFlipped = false) {
    const { span, ratio } = FILMS.bolt
    way.copy(b).sub(a)
    const long = (way.length() * span) / 100
    this.lay(middle.copy(a).add(b).multiplyScalar(0.5), way.normalize(), long, long / ratio, camera, ink, [much, 0.5 + (reach - 0.5) / (span / 100), isFlipped ? 1 : 0])
  }
}

/** Where the head of what streams off something is in its picture (of its width). */
const HEAD = 0.15

/** What streams off things that fly: fire and black smoke, or in the dark, smoke. */
export class Trails extends Streaks {
  /** (A 'meteor': with the burning rock itself at its head.) */
  constructor(gl: THREE.WebGLRenderer, name: 'trail' | 'meteor' = 'trail') {
    super(gl, name, TRAIL_FRAG, 16, true)
  }

  /** One off `p`, the other way than it flies (`v`, 1 long), `wide` mm at its head and so many times as long as it was filmed; `fire`: how much of it is. */
  put(p: THREE.Vector3, v: THREE.Vector3, wide: number, long: number, much: number, fire: number, ink: THREE.Color, camera: THREE.Camera, isFlipped = false) {
    const { span, ratio } = FILMS[this.name]
    const l = span * wide * long
    way.copy(v).negate()
    this.lay(middle.copy(p).addScaledVector(way, l * (0.5 - HEAD)), way, l, (span * wide) / ratio, camera, ink, [much, fire, isFlipped ? 1 : 0])
  }
}
const place = new THREE.Matrix4()
const [along, up, out, middle, way] = [0, 1, 2, 3, 4].map(() => new THREE.Vector3())
