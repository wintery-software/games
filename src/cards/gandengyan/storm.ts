// A storm over the table, filmed beforehand (vfx/gandengyan/tornado.py): a funnel of dark dust that goes up out of the
// picture, wide at its foot. It is filmed in two halves, the one behind its middle and the one before it, so that what goes
// through it (the cards) is seen between the two.

import * as THREE from 'three'

import { bring, FILMS, FPS, fileOf, Reel, type View, viewOf } from './film'

const { lerp } = THREE.MathUtils

/** When it has come up, and when it is let go (pictures): as in tornado.py (UP, GO). */
const UP = 34
const GO = 106
const { frames: FRAMES, span: SPAN, ratio: RATIO, high: HIGH } = FILMS.tornado
/** How long it takes to come up, and to fall apart once it is let go (ms): the air's own pace. */
const RISE_MS = (UP / FPS) * 1000
export const STORM_GONE_MS = ((FRAMES - GO) / FPS) * 1000
/** How far it leans away from the camera it was filmed by, for each mm up (tornado.py, LEAN): seen from over it, so it is seen to stand. */
const LEAN: Record<View, number> = { tall: 0.62, low: 0.24 }
export const leanOf = (steep: number) => LEAN[viewOf(steep)]

/** Four to a picture: the light of the half before and how much that hides; and the half behind, under them. */
const READ = /* glsl */ `
uniform sampler2D was; uniform sampler2D next; uniform float on; uniform float flip; uniform float much;
varying vec2 vAt;
vec3 part( sampler2D of, float i, float j ) {
  // (Kept off a picture's own edge, the next one's start.)
  vec2 p = clamp( vec2( flip > 0.5 ? 1.0 - vAt.x : vAt.x, 1.0 - vAt.y ), 0.002, 0.998 );
  return texture2D( of, ( vec2( i, j ) + p ) / 2.0 ).rgb;
}
float coverOf( float half_ ) {
  // (Black is not quite 0, once it has been a film.)
  return max( 0.0, mix( part( was, 1.0, half_ ).g, part( next, 1.0, half_ ).g, on ) - 0.012 ) / 0.988;
}`

/** A plane that faces the lens, as deep in the room as from one level over the baize to another (mm). */
const VERT = /* glsl */ `
uniform vec2 depthAt;
varying vec2 vAt; varying vec2 vDeep;
float deepAt( vec3 p, float y ) {
  vec3 way = p - cameraPosition;
  vec4 on = projectionMatrix * viewMatrix * vec4( cameraPosition + way * ( ( y - cameraPosition.y ) / way.y ), 1.0 );
  return on.z / on.w * 0.5 + 0.5;
}
void main() {
  vAt = uv;
  vec4 p = modelMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * viewMatrix * p;
  vDeep = vec2( deepAt( p.xyz, depthAt.x ), deepAt( p.xyz, depthAt.y ) );
}`

const FRAG = /* glsl */ `
uniform float side; uniform vec3 light; uniform float seed;
varying vec2 vDeep;
${READ}
void main() {
  float cover = coverOf( side );
  if ( cover < 0.002 ) discard;
  // (Each grain at a depth of its own: what goes through it goes into dust, and is not cut off along a line.)
  gl_FragDepth = mix( vDeep.x, vDeep.y, fract( 52.9829189 * fract( dot( gl_FragCoord.xy + seed, vec2( 0.06711056, 0.00583715 ) ) ) ) );
  vec3 a = part( was, 0.0, side ), b = part( next, 0.0, side );
  gl_FragColor = vec4( mix( a * a, b * b, on ) * light, cover ) * much;
}`

// What it takes of a lamp's light: as much of the shadow map filled, grain by grain, as it hides.
const SHADOW_VERT = /* glsl */ `
varying vec2 vAt;
void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`
const SHADOW_FRAG = /* glsl */ `
${READ}
void main() {
  float c = 1.0 - ( 1.0 - coverOf( 0.0 ) ) * ( 1.0 - coverOf( 1.0 ) );
  if ( c * much <= fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) + 0.004 ) discard;
  gl_FragColor = vec4( 1.0 );
}`

type Half = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>

export class Storm {
  readonly group = new THREE.Group()
  private reel: Reel
  private view: View | null = null
  /** What both halves go by. */
  private u = { was: { value: new THREE.Texture() }, next: { value: new THREE.Texture() }, on: { value: 0 }, flip: { value: 0 }, much: { value: 0 }, light: { value: new THREE.Color() }, seed: { value: 0 } }
  private back: Half
  private front: Half

  /** How much of it there is now (0 to 1). */
  much = 0

  constructor(private gl: THREE.WebGLRenderer) {
    this.reel = new Reel(gl)
    const half = (side: 0 | 1, order: number, low: number, high: number): Half => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.ShaderMaterial({
          vertexShader: VERT,
          fragmentShader: FRAG,
          uniforms: { ...this.u, side: { value: side }, depthAt: { value: new THREE.Vector2(low, high) } },
          transparent: true,
          depthWrite: false,
          // (The light is already as much as there is of it.)
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
        }),
      )
      mesh.renderOrder = order
      mesh.frustumCulled = false
      mesh.visible = false
      return mesh
    }
    this.back = half(1, 14, 40, 80)
    this.front = half(0, 16, 260, 460)
    // (The one before casts the shadow of both. A lamp is over it and looks at its face; the effects' own, inside it, is not kept in.)
    this.front.material.shadowSide = THREE.DoubleSide
    this.front.castShadow = true
    this.front.customDepthMaterial = new THREE.ShaderMaterial({ vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, uniforms: this.u, side: THREE.DoubleSide })
    this.front.customDistanceMaterial = new THREE.ShaderMaterial({ vertexShader: SHADOW_VERT, fragmentShader: 'void main() { gl_FragColor = vec4( 1.0 ); discard; }' })
    this.group.add(this.back, this.front)
  }

  /** Brought to this device, not yet opened. */
  fetch(steep: number) {
    bring('tornado', viewOf(steep))
  }

  /** Its first pictures opened, for a camera this steep (rad). */
  load(steep: number) {
    const view = viewOf(steep)
    if (view === this.view) return this.reel.at(0)
    this.view = view
    void this.reel.load(fileOf('tornado', view))
  }

  unload() {
    if (!this.view) return
    this.view = null
    this.hide()
    this.reel.unload()
  }

  hide() {
    this.back.visible = this.front.visible = false
    this.much = 0
  }

  /** As it is `s` ms after it starts to rise, let go at `end`: its foot at `p`, going round the one way or the other, in this light. */
  show(s: number, end: number, p: THREE.Vector3, spin: 1 | -1, light: THREE.Color, camera: THREE.Camera) {
    if (!this.view || s < 0 || s >= end + STORM_GONE_MS) return this.hide()
    // Up, and gone, at the air's own pace; as long as need be between the two.
    const rise = Math.min(RISE_MS, end / 2)
    const f = s < rise ? (UP * s) / rise : s < end ? lerp(UP, GO, (s - rise) / (end - rise)) : GO + ((s - end) / 1000) * FPS
    const on = this.reel.at(Math.min(f, FRAMES - 1))
    if (on === null) return this.hide()
    const { u } = this
    u.was.value = this.reel.textures[0]
    u.next.value = this.reel.textures[1]
    u.on.value = on
    u.flip.value = spin > 0 ? 1 : 0
    u.light.value.copy(light)
    u.seed.value = (5.588238 * Math.round((s / 1000) * FPS)) % 64
    // (The last wisps, rather than cut off.)
    u.much.value = 1 - THREE.MathUtils.smoothstep(f, lerp(GO, FRAMES, 0.6), FRAMES - 1)
    this.much = Math.min(1, f / UP) * (1 - THREE.MathUtils.smoothstep(f, GO, FRAMES))
    for (const mesh of [this.back, this.front]) {
      mesh.visible = true
      mesh.quaternion.copy(camera.quaternion)
      mesh.position.set(0, HIGH, 0).applyQuaternion(camera.quaternion).add(p)
      mesh.scale.set(SPAN, SPAN / RATIO, 1)
    }
    // (It turns where it stands: nothing tells the lamps that what they light has changed.)
    this.gl.shadowMap.needsUpdate = true
  }

  dispose() {
    this.unload()
    for (const mesh of [this.back, this.front]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.customDepthMaterial?.dispose()
      mesh.customDistanceMaterial?.dispose()
    }
  }
}
