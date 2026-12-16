// An effect simulated beforehand, played in the room: pictures of a real fluid (vfx/gandengyan, simulated and rendered by
// Blender), shown one after another where the fluid would be. Nothing is simulated here.
//
// Each picture is of two halves of the fluid, the one behind its middle and the one before it, so that what goes through
// the fluid (the cards) is seen between the two. A half is how much light its dust gives back, how much it hides of what
// is behind it, and how fast it goes: from one picture to the next, what is seen is moved on as the fluid moves, so that it
// runs as smoothly as the screen does. The light's colour is the card's.

import * as THREE from 'three'


const { lerp } = THREE.MathUtils

/** A sheet's pictures, across and down, and in all (vfx/gandengyan/pack.py). */
const COLS = 8
const ROWS = 6
export const PICTURES = COLS * ROWS
const PLANES = ['front-light', 'front-cover', 'front-speed', 'back-light', 'back-cover', 'back-speed'] as const
type Plane = (typeof PLANES)[number]
/** From how steeply a camera looks down on the table, two books: from well over it (an upright phone's), and from lower. */
type View = 'tall' | 'low'
const ELEVATION: Record<View, number> = { tall: 69, low: 48 }

const viewFrom = (steep: number): View => (THREE.MathUtils.radToDeg(steep) > (ELEVATION.tall + ELEVATION.low) / 2 ? 'tall' : 'low')

/** What was baked: see vfx/gandengyan/<name>.py. */
type Baked = {
  /** The picture's width where the fluid is (mm), by how it is looked at (a tall one seen from low down has less room), and how high over the baize its middle is (parts of that width). */
  span: Record<View, number>
  high: number
  /** How many frames were simulated and rendered, the sheet's pictures taken evenly from them. */
  frames: number
  /** The farthest what is seen goes in a frame (pictures' widths): a speed of 1. Less than the fluid's own: the light on it, and its eye, stay. */
  reach: number
  /** When it has come up, and when it starts to go (0 to 1 through it). */
  up: number
  gone: number
}
const BOOKS = {
  tornado: { span: { tall: 775, low: 570 }, high: 0.2016, frames: 60, reach: 0.024, up: 0.26, gone: 0.68 },
} satisfies Record<string, Baked>
export type BookName = keyof typeof BOOKS

const FILES = import.meta.glob<string>('./flipbooks/*.webp', { query: '?url', import: 'default', eager: true })
const fileOf = (name: BookName, view: View, plane: Plane) => FILES[`./flipbooks/${name}-${view}-${plane}.webp`]

const VERT = /* glsl */ `
uniform float depthAt;
varying vec2 vAt;
void main() {
  vAt = uv;
  vec4 p = modelMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * viewMatrix * p;
  // In its place on the screen, but as deep as a level ` + '`depthAt`' + ` mm over the baize is there: no part of it goes into the table.
  vec3 way = p.xyz - cameraPosition;
  vec3 on = cameraPosition + way * ( ( depthAt - cameraPosition.y ) / way.y );
  vec4 deep = projectionMatrix * viewMatrix * vec4( on, 1.0 );
  gl_Position.z = deep.z / deep.w * gl_Position.w;
}`

/**
 * Where in the sheets a place of the fluid is, in the picture before this moment and in the one after. `moment`: which
 * two those are, how far it is from the one to the other, and how many frames lie between them.
 */
const SHEETS = /* glsl */ `
uniform vec4 moment; uniform float flip; uniform float reach; uniform float much;
varying vec2 vAt;
const vec2 GRID = vec2( ${COLS}.0, ${ROWS}.0 );
// (Where in the sheet: kept off the picture's own edge, the next one's start.)
vec2 at( float n, vec2 p ) {
  vec2 cell = vec2( mod( n, GRID.x ), floor( n / GRID.x ) );
  return ( cell + clamp( p, 0.002, 0.998 ) ) / GRID;
}
vec2 go( sampler2D speed, float n, vec2 p ) { vec2 v = ( texture2D( speed, at( n, p ) ).rg * 2.0 - 1.0 ) * reach; return vec2( v.x, - v.y ); }
void places( sampler2D speed, out vec2 pa, out vec2 pb, out float t ) {
  // (From the top, as the pictures are.)
  vec2 p = vec2( flip > 0.0 ? 1.0 - vAt.x : vAt.x, 1.0 - vAt.y );
  float a = moment.x, b = moment.y;
  t = moment.z;
  pa = at( a, p - go( speed, a, p ) * t * moment.w );
  pb = at( b, p + go( speed, b, p ) * ( 1.0 - t ) * moment.w );
}`

const FRAG = /* glsl */ `
uniform sampler2D light; uniform sampler2D cover; uniform sampler2D speed;
uniform vec3 colour;
${SHEETS}
void main() {
  vec2 pa, pb; float t;
  places( speed, pa, pb, t );
  float l = mix( texture2D( light, pa ).r, texture2D( light, pb ).r, t );
  float c = mix( texture2D( cover, pa ).r, texture2D( cover, pb ).r, t );
  if ( c < 0.003 ) discard;
  gl_FragColor = vec4( colour * l * l, c ) * much;
}`

// What it takes of a lamp's light: as much of the shadow map filled, grain by grain, as it hides.
const SHADOW_VERT = /* glsl */ `
varying vec2 vAt;
void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`
const SHADOW_FRAG = /* glsl */ `
uniform sampler2D cover; uniform sampler2D speed; uniform sampler2D coverBack; uniform sampler2D speedBack;
${SHEETS}
float seen( sampler2D cover, sampler2D speed ) {
  vec2 pa, pb; float t;
  places( speed, pa, pb, t );
  return mix( texture2D( cover, pa ).r, texture2D( cover, pb ).r, t );
}
void main() {
  float c = 1.0 - ( 1.0 - seen( cover, speed ) ) * ( 1.0 - seen( coverBack, speedBack ) );
  if ( c * much <= fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) + 0.004 ) discard;
  gl_FragColor = vec4( 1.0 );
}`

class Half {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  constructor(order: number, depthAt: number) {
    const none = new THREE.Texture()
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { light: { value: none }, cover: { value: none }, speed: { value: none }, moment: { value: new THREE.Vector4() }, flip: { value: 0 }, reach: { value: 0 }, much: { value: 0 }, depthAt: { value: depthAt }, colour: { value: new THREE.Color() } },
      transparent: true,
      depthWrite: false,
      // (The light is already as much as there is of it.)
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
    this.mesh.renderOrder = order
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }
}

/** The frame a picture of the sheet is of, of so many (pack.py's `picked`). */
const frameOf = (picture: number, frames: number) => Math.floor((picture * (frames - 1)) / (PICTURES - 1) + 0.5)

/** One of the baked effects, in the room. */
export class Flipbook {
  readonly group = new THREE.Group()
  private back = new Half(14, 30)
  private front = new Half(16, 320)
  private book: Baked
  private view: View | null = null
  private textures = new Map<Plane, THREE.Texture>()
  private wanted = 0
  isReady = false

  constructor(
    private name: BookName,
    private gl: THREE.WebGLRenderer,
  ) {
    this.book = BOOKS[name]
    // (The one before casts the shadow of both.)
    const { moment, flip, reach, much, cover, speed } = this.front.mesh.material.uniforms
    const { cover: coverBack, speed: speedBack } = this.back.mesh.material.uniforms
    // (A lamp is over it and looks at its face; the effects' own, inside it, is not kept in.)
    this.front.mesh.material.shadowSide = THREE.DoubleSide
    this.front.mesh.castShadow = true
    this.front.mesh.customDepthMaterial = new THREE.ShaderMaterial({ vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, uniforms: { moment, flip, reach, much, cover, speed, coverBack, speedBack }, side: THREE.DoubleSide })
    this.front.mesh.customDistanceMaterial = new THREE.ShaderMaterial({ vertexShader: SHADOW_VERT, fragmentShader: 'void main() { gl_FragColor = vec4( 1.0 ); discard; }' })
    this.group.add(this.back.mesh, this.front.mesh)
  }

  /** Its files brought to this device, not yet opened, so that the first card to need them does not wait for the network. */
  fetch(steep: number) {
    for (const plane of PLANES) void fetch(fileOf(this.name, viewFrom(steep), plane), { priority: 'low' }).then((r) => r.blob(), () => {})
  }

  /** Its pictures for a camera this steep (rad) fetched, and put on the GPU one sheet at a time; those for another let go. */
  async load(steep: number) {
    const view = viewFrom(steep)
    if (view === this.view) return
    this.unload()
    this.view = view
    const turn = ++this.wanted
    for (const plane of PLANES) {
      const url = fileOf(this.name, view, plane)
      if (!url) return
      const bits = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => null)
      if (turn !== this.wanted || !bits) return bits?.close()
      const isSpeed = plane.endsWith('speed')
      const tex = new THREE.Texture(bits, undefined, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearFilter, isSpeed ? THREE.RGBAFormat : THREE.RedFormat)
      tex.flipY = false
      tex.generateMipmaps = false
      tex.needsUpdate = true
      tex.onUpdate = () => bits.close()
      this.textures.set(plane, tex)
      this.gl.initTexture(tex)
      await new Promise((r) => requestAnimationFrame(r))
      if (turn !== this.wanted) return
    }
    for (const [side, half] of [['front', this.front], ['back', this.back]] as const)
      for (const what of ['light', 'cover', 'speed'] as const) half.mesh.material.uniforms[what].value = this.textures.get(`${side}-${what}`)
    this.isReady = true
  }

  unload() {
    this.wanted++
    this.isReady = false
    this.view = null
    for (const t of this.textures.values()) t.dispose()
    this.textures.clear()
    this.hide()
  }

  hide() {
    this.back.mesh.visible = this.front.mesh.visible = false
  }

  /**
   * As it is `s` ms after it starts to rise, starting to go at `end` and gone at `all`: at `p` on the baize, going round the
   * one way or the other, in this light.
   */
  show(s: number, end: number, all: number, p: THREE.Vector3, spin: 1 | -1, colour: THREE.Color, camera: THREE.Camera) {
    if (!this.isReady || s < 0 || s >= all) return this.hide()
    const { up, gone, high, frames, reach } = this.book
    const span = this.book.span[this.view!]
    // Up and gone at the fluid's own pace; as long as need be between the two.
    const rise = Math.min(RISE_MS, end / 2)
    const k = s < rise ? (up * s) / rise : s < end ? lerp(up, gone, (s - rise) / (end - rise)) : lerp(gone, 1, (s - end) / (all - end))
    const f = Math.min(k * (frames - 1), frames - 1.001)
    let a = Math.min(PICTURES - 2, Math.floor((f * (PICTURES - 1)) / (frames - 1)))
    if (frameOf(a, frames) > f) a--
    else if (frameOf(a + 1, frames) <= f) a++
    const b = a + 1
    const gap = frameOf(b, frames) - frameOf(a, frames)
    for (const { mesh } of [this.back, this.front]) {
      mesh.visible = true
      mesh.position.set(p.x, p.y + high * span, p.z)
      mesh.quaternion.copy(camera.quaternion)
      mesh.scale.setScalar(span)
      const u = mesh.material.uniforms
      u.moment.value.set(a, b, (f - frameOf(a, frames)) / gap, gap)
      u.flip.value = spin
      u.reach.value = reach
      // (The last wisps, rather than cut off.)
      u.much.value = 1 - THREE.MathUtils.smoothstep(s, lerp(end, all, 0.45), all)
      u.colour.value.copy(colour)
    }
    // (It turns where it stands: nothing tells the lamps that what they light has changed.)
    this.gl.shadowMap.needsUpdate = true
  }

  dispose() {
    this.unload()
    for (const { mesh } of [this.back, this.front]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.customDepthMaterial?.dispose()
      mesh.customDistanceMaterial?.dispose()
    }
  }
}
/** How long it takes to come up (ms). */
const RISE_MS = 620
