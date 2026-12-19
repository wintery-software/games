// An effect filmed beforehand, played in the room: simulated and rendered by Blender (vfx/gandengyan/film.py), 60 pictures a
// second. Each picture holds, side by side, what light the thing gives back and how much it hides of what is behind it
// (and more, by film: see FILMS). Nothing is simulated here.
//
// A film is H.264, opened a few pictures ahead by the device's own decoder (WebCodecs), each picture on the GPU only while
// it is on the screen: as smooth and as long as need be, in next to no memory. It goes by the room's clock: between two
// pictures, both, the one going over into the other.

import * as THREE from 'three'

export const FPS = 60
/** How steeply the cameras it is filmed by look down on the table (degrees): an upright phone's, and a lower one's. */
export const ELEVATION = { tall: 69, low: 48 }
export type View = keyof typeof ELEVATION
/** The one nearest to a camera this steep (rad). */
export const viewOf = (steep: number): View => (THREE.MathUtils.radToDeg(steep) > (ELEVATION.tall + ELEVATION.low) / 2 ? 'tall' : 'low')

/** What was filmed: see vfx/gandengyan/<name>.py. */
type Filmed = {
  /** By a camera for each way the table is looked at, or by one for all. */
  isByView: boolean
  /** The picture's width where the thing is (mm), how many times as wide as high, and how high over the baize its middle is (mm; a storm's, up the picture from its foot). */
  span: number
  ratio: number
  high: number
  frames: number
}
export const FILMS = {
  dust: { isByView: true, span: 380, ratio: 1, high: 14, frames: 126 },
  // (See storm.ts.)
  tornado: { isByView: true, span: 960, ratio: 800 / 1000, high: 262, frames: 162 },
  // (See cast.ts.)
  arc: { isByView: true, span: 340, ratio: 640 / 704, high: 30, frames: 112 },
  /** (As long as its way. It goes round: its end is its start.) */
  bolt: { isByView: false, span: 112, ratio: 1280 / 400, high: 0, frames: 72 },
  blast: { isByView: true, span: 520, ratio: 640 / 704, high: 90, frames: 132 },
  clock: { isByView: true, span: 250, ratio: 1, high: 20, frames: 138 },
  curse: { isByView: true, span: 320, ratio: 640 / 704, high: 42, frames: 162 },
  scan: { isByView: true, span: 380, ratio: 880 / 800, high: 35, frames: 122 },
  murk: { isByView: true, span: 320, ratio: 640 / 704, high: 30, frames: 144 },
  pyre: { isByView: true, span: 260, ratio: 640 / 704, high: 35, frames: 132 },
  rift: { isByView: true, span: 340, ratio: 640 / 704, high: 40, frames: 124 },
  shaft: { isByView: true, span: 340, ratio: 640 / 704, high: 75, frames: 120 },
  /** (1: as wide as it is at its head. It goes round: its end is its start.) */
  trail: { isByView: false, span: 5, ratio: 800 / 320, high: 0, frames: 72 },
  meteor: { isByView: false, span: 5, ratio: 1000 / 400, high: 0, frames: 72 },
  ward: { isByView: true, span: 340, ratio: 640 / 704, high: 40, frames: 104 },
  zero: { isByView: true, span: 691, ratio: 880 / 800, high: 17, frames: 156 },
  // (As large as the hand it is on: see ice.ts.)
  ice: { isByView: false, span: 387, ratio: 1440 / 632, high: 0, frames: 204 },
  /** (It goes round: its end is its start.) */
  chill: { isByView: false, span: 387, ratio: 720 / 316, high: 0, frames: 240 },
  rime: { isByView: false, span: 420, ratio: 1280 / 400, high: 0, frames: 132 },
  // (As large as the card that burns: see burn.ts.)
  'burn-up': { isByView: false, span: 111, ratio: 416 / 544, high: 0, frames: 156 },
  'burn-flat': { isByView: false, span: 111, ratio: 416 / 544, high: 0, frames: 156 },
  // (As large as the room has it: see Book.)
  paradox: { isByView: false, span: 350, ratio: 4 / 3, high: 0, frames: 252 },
  'paradox-all': { isByView: false, span: 350, ratio: 4 / 3, high: 0, frames: 252 },
  // (A metre of the minion 200 mm: see summon.ts.)
  'summon-abyssLord': { isByView: true, span: 360, ratio: 720 / 900, high: 140, frames: 100 },
} satisfies Record<string, Filmed>
export type FilmName = keyof typeof FILMS

const FILES = import.meta.glob<string>('./films/*.h264', { query: '?url', import: 'default', eager: true })

/** A picture's bits, and whether it can be opened by itself. */
type Unit = { data: Uint8Array; isKey: boolean }

/** A film's pictures: each starts with a delimiter (a unit of type 9). */
function unitsOf(all: Uint8Array): Unit[] {
  const out: Unit[] = []
  let start = -1
  let isKey = false
  const end = (at: number) => start >= 0 && out.push({ data: all.subarray(start, at), isKey })
  for (let i = 0; i + 3 < all.length; i++) {
    if (all[i] || all[i + 1] || all[i + 2] !== 1) continue
    const type = all[i + 3] & 31
    if (type === 9) {
      const at = i && !all[i - 1] ? i - 1 : i
      end(at)
      start = at
      isKey = false
    } else if (type === 5) isKey = true
    i += 3
  }
  end(all.length)
  return out
}

const files = new Map<string, Promise<Unit[]>>()
export function fileOf(name: FilmName, view: View) {
  const url = FILES[`./films/${name}${FILMS[name].isByView ? `-${view}` : ''}.h264`]
  if (!url) return Promise.resolve([])
  let file = files.get(url)
  if (!file) {
    file = fetch(url, { priority: 'low' })
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => unitsOf(new Uint8Array(b)))
      .catch(() => {
        // (Asked for again the next time.)
        files.delete(url)
        return []
      })
    files.set(url, file)
  }
  return file
}

let bringing: Promise<unknown> = Promise.resolve()
/** A film brought to this device for later: one at a time, the rest of the page before them; one that is wanted now waits for none (fileOf). */
export function bring(name: FilmName, view: View) {
  bringing = bringing.then(() => fileOf(name, view))
}

/** So many pictures opened ahead: few, as a phone's decoder has room for few. */
const AHEAD = 5

/** A film's pictures on the GPU, the two about the moment asked for. */
export class Reel {
  private decoder: VideoDecoder | null = null
  private units: Unit[] = []
  /** Pictures opened and not yet shown, by number. */
  private open = new Map<number, VideoFrame>()
  /** The next to be given to the decoder; how many it has been given and not yet given back. */
  private next = 0
  private waiting = 0
  private turn = 0
  private shown = [-1, -1]
  readonly textures = [0, 1].map(() => {
    const t = new THREE.VideoFrameTexture()
    t.minFilter = t.magFilter = THREE.LinearFilter
    t.generateMipmaps = false
    t.flipY = false
    return t
  })

  constructor(private gl: THREE.WebGLRenderer) {}

  /** The film put in, its first pictures opened (or those from `at` on). */
  async load(file: Promise<Unit[]>, at = 0) {
    const turn = ++this.turn
    const units = await file
    if (turn !== this.turn) return
    this.units = units
    this.from(Math.min(at, Math.max(0, units.length - 1)))
  }

  /** Opened again from the last picture before `n` that can be opened by itself. */
  private from(n: number) {
    if (typeof VideoDecoder === 'undefined' || !this.units.length) return
    this.drop()
    while (n > 0 && !this.units[n].isKey) n--
    this.next = n
    const decoder = new VideoDecoder({
      output: (f) => {
        if (decoder !== this.decoder) return f.close()
        this.waiting--
        this.open.set(Math.round((f.timestamp * FPS) / 1e6), f)
      },
      error: () => {
        if (decoder === this.decoder) this.decoder = null
      },
    })
    this.decoder = decoder
    // (High profile, for up to 1920 × 1440 at 60 a second. How its units lie is in the stream itself: no description.)
    decoder.configure({ codec: 'avc1.640033', optimizeForLatency: true })
    this.feed()
  }

  private feed() {
    const { decoder } = this
    while (decoder?.state === 'configured' && this.next < this.units.length && this.waiting + this.open.size < AHEAD) {
      const { data, isKey } = this.units[this.next]
      decoder.decode(new EncodedVideoChunk({ type: isKey ? 'key' : 'delta', timestamp: (this.next * 1e6) / FPS, data }))
      this.waiting++
      // (The last of them: what it still holds back, given.)
      if (++this.next === this.units.length) void decoder.flush().catch(() => {})
    }
  }

  private put(slot: 0 | 1, n: number) {
    const f = this.open.get(n)
    if (!f) return false
    this.textures[slot].setFrame(f)
    this.gl.initTexture(this.textures[slot])
    this.shown[slot] = n
    return true
  }

  /** Both pictures about the moment `f` (pictures from the start) on the GPU; how far it is from the one to the other (null: not there yet). */
  at(f: number): number | null {
    if (!this.units.length) return null
    const a = Math.min(Math.floor(f), this.units.length - 1)
    const b = Math.min(a + 1, this.units.length - 1)
    const first = this.open.size ? Math.min(...this.open.keys()) : this.next - this.waiting
    // Gone back, or so far on that it is sooner opened from there.
    if ((this.shown[0] !== a && this.shown[1] !== a && a < first) || a > this.next + 30) this.from(a)
    // (The later one of the last moment is the earlier one of this.)
    if (this.shown[1] === a && this.shown[0] !== a) {
      this.textures.reverse()
      this.shown.reverse()
    }
    if (this.shown[0] !== a) this.put(0, a)
    if (this.shown[1] !== b) this.put(1, b)
    for (const [n, frame] of this.open)
      if (n < a || n === this.shown[0] || n === this.shown[1]) {
        frame.close()
        this.open.delete(n)
      }
    this.feed()
    if (this.shown[0] < 0) return null
    // (A picture late: the last there is, held.)
    return this.shown[0] === a && this.shown[1] === b ? f - a : 0
  }

  private drop() {
    const { decoder } = this
    this.decoder = null
    if (decoder && decoder.state !== 'closed') decoder.close()
    for (const f of this.open.values()) f.close()
    this.open.clear()
    this.waiting = 0
    this.shown = [-1, -1]
  }

  /** Put away: its decoder and its pictures let go of. */
  unload() {
    this.turn++
    this.units = []
    this.drop()
    for (const t of this.textures) t.dispose()
  }
}

/** A plane that faces the lens. */
export const PLANE_VERT = /* glsl */ `
uniform float depthAt;
varying vec2 vAt;
void main() {
  vAt = uv;
  vec4 p = modelMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * viewMatrix * p;
  // In its place on the screen, but as deep as a level depthAt mm over the baize is there: no part of it goes into the table.
  vec3 way = p.xyz - cameraPosition;
  vec3 on = cameraPosition + way * ( ( depthAt - cameraPosition.y ) / way.y );
  vec4 deep = projectionMatrix * viewMatrix * vec4( on, 1.0 );
  gl_Position.z = deep.z / deep.w * gl_Position.w;
}`

const FRAG = /* glsl */ `
uniform sampler2D was; uniform sampler2D next; uniform float on; uniform float flip; uniform float much; uniform vec3 light;
varying vec2 vAt;
// (Kept off a picture's own edge, the next one's start.)
vec2 part( float i ) { vec2 p = vec2( flip > 0.5 ? 1.0 - vAt.x : vAt.x, 1.0 - vAt.y ); return vec2( ( i + clamp( p.x, 0.002, 0.998 ) ) / 2.0, p.y ); }
void main() {
  vec3 a = texture2D( was, part( 0.0 ) ).rgb, b = texture2D( next, part( 0.0 ) ).rgb;
  float cover = mix( texture2D( was, part( 1.0 ) ).g, texture2D( next, part( 1.0 ) ).g, on );
  // (Black is not quite 0, once it has been a film.)
  cover = max( 0.0, cover - 0.012 ) / 0.988;
  if ( cover < 0.002 ) discard;
  gl_FragColor = vec4( mix( a * a, b * b, on ) * light, cover ) * much;
}`

/** One of the films, in the room. */
export class Film {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private reel: Reel
  private view: View | null = null
  private filmed: Filmed

  constructor(
    private name: FilmName,
    gl: THREE.WebGLRenderer,
    { order = 12, depthAt = 30 } = {},
  ) {
    this.filmed = FILMS[name]
    this.reel = new Reel(gl)
    const none = new THREE.Texture()
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        vertexShader: PLANE_VERT,
        fragmentShader: FRAG,
        uniforms: { was: { value: none }, next: { value: none }, on: { value: 0 }, flip: { value: 0 }, much: { value: 0 }, light: { value: new THREE.Color(1, 1, 1) }, depthAt: { value: depthAt } },
        transparent: true,
        depthWrite: false,
        // (The light is already as much as there is of it.)
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    )
    this.mesh.renderOrder = order
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /** How long it is (ms). */
  get ms() {
    return (this.filmed.frames / FPS) * 1000
  }

  /** Brought to this device, not yet opened. */
  fetch(steep: number) {
    bring(this.name, viewOf(steep))
  }

  /** Its first pictures opened, for a camera this steep (rad). */
  load(steep: number) {
    const view = viewOf(steep)
    if (view === this.view) return
    this.view = view
    void this.reel.load(fileOf(this.name, view))
  }

  /** Its first pictures opened again, to be played once more. */
  rewind() {
    this.reel.at(0)
  }

  unload() {
    if (!this.view) return
    this.view = null
    this.mesh.visible = false
    this.reel.unload()
  }

  hide() {
    this.mesh.visible = false
  }

  /** As it is `ms` after it starts, at `p` on the baize, `size` times as large as it was filmed. */
  show(ms: number, p: THREE.Vector3, size: number, isFlipped: boolean, camera: THREE.Camera, steep: number) {
    const { frames, ratio, high, isByView } = this.filmed
    const on = ms < 0 || ms >= this.ms ? null : this.reel.at(Math.min((ms / 1000) * FPS, frames - 1))
    this.mesh.visible = on !== null
    if (on === null) return
    const span = this.filmed.span * size
    const { mesh } = this
    mesh.position.set(p.x, p.y + high * size, p.z)
    mesh.quaternion.copy(camera.quaternion)
    // (What lies flat on the table is as deep in the picture as this camera has it.)
    mesh.scale.set(span, (span / ratio) * (isByView && this.view ? Math.sin(steep) / Math.sin(THREE.MathUtils.degToRad(ELEVATION[this.view])) : 1), 1)
    const u = mesh.material.uniforms
    u.was.value = this.reel.textures[0]
    u.next.value = this.reel.textures[1]
    u.on.value = on
    u.flip.value = isFlipped ? 1 : 0
    // (The last of it, rather than cut off.)
    u.much.value = 1 - THREE.MathUtils.smoothstep(ms, this.ms * 0.8, this.ms * 0.99)
  }

  dispose() {
    this.reel.unload()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

const BOOK_VERT = /* glsl */ `
attribute vec4 much;
attribute vec4 glowing;
varying vec2 vAt;
varying vec4 vMuch, vGlowing;
void main() {
  // (Of a picture cut down to its middle, that much of it.)
  vAt = ( uv - 0.5 ) * much.w + 0.5;
  vMuch = much;
  vGlowing = glowing;
  gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4( position, 1.0 );
}`

const BOOK_FRAG = /* glsl */ `
uniform sampler2D was; uniform sampler2D next; uniform float on; uniform vec3 dye;
varying vec2 vAt;
varying vec4 vMuch, vGlowing;
// Four to a picture: the light it gives back, how much it hides, its leather alone (white), and the light of its own (so bright that it is taken
// down: the room's own picture has light spill over round what is brighter than white).
vec2 part( float i, float j ) { return ( vec2( i, j ) + clamp( vec2( vAt.x, 1.0 - vAt.y ), 0.002, 0.998 ) ) / 2.0; }
vec3 of( float i, float j ) {
  vec3 a = texture2D( was, part( i, j ) ).rgb, b = texture2D( next, part( i, j ) ).rgb;
  return mix( a * a, b * b, on );
}
void main() {
  float cover = mix( texture2D( was, part( 1.0, 0.0 ) ).g, texture2D( next, part( 1.0, 0.0 ) ).g, on );
  cover = max( 0.0, cover - 0.012 ) / 0.988 * vMuch.x;
  // (Black is not quite 0, once it has been a film.)
  vec3 glow = max( vec3( 0.0 ), of( 1.0, 1.0 ) - 0.0003 ) * 3.0 * vMuch.y * vGlowing.rgb;
  // (Cut out of its picture, it thins to nothing before the cut.)
  glow *= mix( 1.0, smoothstep( 1.0, 0.45, length( ( vAt - 0.5 ) * 2.0 / vMuch.w ) ), step( vMuch.w, 0.999 ) );
  vec3 body = ( of( 0.0, 0.0 ) * 0.9 + of( 0.0, 1.0 ) * dye ) * vMuch.x * mix( vec3( 1.0 ), vGlowing.rgb, vMuch.z );
  gl_FragColor = vec4( body + glow, cover );
  if ( max( cover, max( glow.r, max( glow.g, glow.b ) ) ) < 0.0015 ) discard;
}`

/** At most this many of its pictures at once: the stars it ends as, and the way each has just come. */
const BOOKS = 128

/**
 * A film's picture in as many places at once as are put there, each with a light of its own: a paradox's book, and the
 * star it has become, then the stars that go from it. It floats before all else in the room.
 */
export class Book {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private reel: Reel
  private isLoaded = false
  private isThere = false
  private much = new THREE.InstancedBufferAttribute(new Float32Array(BOOKS * 4), 4)
  private glowing = new THREE.InstancedBufferAttribute(new Float32Array(BOOKS * 4), 4)
  private n = 0

  constructor(
    private name: FilmName,
    gl: THREE.WebGLRenderer,
  ) {
    this.reel = new Reel(gl)
    const none = new THREE.Texture()
    const plane = new THREE.PlaneGeometry(1, 1)
    plane.setAttribute('much', this.much)
    plane.setAttribute('glowing', this.glowing)
    this.mesh = new THREE.InstancedMesh(
      plane,
      new THREE.ShaderMaterial({
        vertexShader: BOOK_VERT,
        fragmentShader: BOOK_FRAG,
        uniforms: { was: { value: none }, next: { value: none }, on: { value: 0 }, dye: { value: new THREE.Color(1, 1, 1) } },
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
      BOOKS,
    )
    this.mesh.renderOrder = 40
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
    this.mesh.visible = false
    this.reel.unload()
  }

  /** Its picture `ms` after it starts (its last one after that), none of it put anywhere yet. `dye`: the colour of its leather. Whether it is there. */
  at(ms: number, dye: THREE.Color) {
    this.n = 0
    const on = this.reel.at(Math.max(0, Math.min((ms / 1000) * FPS, FILMS[this.name].frames - 1)))
    this.isThere = on !== null
    const u = this.mesh.material.uniforms
    u.was.value = this.reel.textures[0]
    u.next.value = this.reel.textures[1]
    u.on.value = on ?? 0
    u.dye.value.copy(dye)
    return this.isThere
  }

  /**
   * It, at `p`, facing the way `q` does, `span` mm wide as it was filmed; of the picture, the middle `part` of its width.
   * `solid`: how much of the thing itself; `glow`: of its own light, in `colour`, and `dyed`: how far the thing is of that too.
   */
  put(p: THREE.Vector3, q: THREE.Quaternion, span: number, part: number, solid: number, glow: number, colour: THREE.Color, dyed: number) {
    if (!this.isThere || this.n >= BOOKS) return
    const { ratio } = FILMS[this.name]
    this.mesh.setMatrixAt(this.n, place.compose(p, q, size.set(span * part, (span * part) / ratio, 1)))
    this.much.setXYZW(this.n, solid, glow, dyed, part)
    this.glowing.setXYZW(this.n, colour.r, colour.g, colour.b, 1)
    this.n++
  }

  done() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (!this.n) return
    this.mesh.instanceMatrix.needsUpdate = true
    this.much.needsUpdate = true
    this.glowing.needsUpdate = true
  }

  hide() {
    this.n = 0
    this.mesh.visible = false
  }

  dispose() {
    this.reel.unload()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
  }
}
const place = new THREE.Matrix4()
const size = new THREE.Vector3()
