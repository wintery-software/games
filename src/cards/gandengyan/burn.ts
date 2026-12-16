// A card burning away where it is: fire eats across it from its edges, what is behind it curls up black, and goes to
// flakes of ash. All of it was filmed beforehand (vfx/gandengyan/burn.py) but for what is on the card: the films say how
// much is left of that at each place, and how far aside on the card one sees it, and the card's own face, or its back,
// in the room's own light, is put there. So one film does for any card, and for as many at once as there are.
//
// Two of them: of a card held up, its fire going up the card; and of one lying down, its fire coming up off it.

import * as THREE from 'three'

import { CARD_H, CARD_W } from '../art'
import { CARD_T, FaceLayersMaterial } from '../props'
import { FILMS, FPS, fileOf, Reel } from './film'

/** What the films take in (burn.py), in a card's height: from side to side, and from how far under its middle. */
const SPAN = 1.26
const LOW = -0.66
const TOP = LOW + SPAN / FILMS['burn-up'].ratio
const ASIDE = 0.4
/** Its fire is this near to whoever looks at it (mm): it goes over the cards beside it. */
const NEAR = 9
/** How much of the film's own light there is in the room. */
const LIGHT = 1
/** How long a card takes to burn (ms): till next to nothing of it is left, and till the last of its ash is gone. */
const EATEN = 1080
const ALL = (FILMS['burn-up'].frames / FPS) * 1000
/** At most this many cards at once by one run of a film, and this many runs. */
const MOST = 12
const RUNS = 4
/** So much later than the first the second catches fire (ms). */
const LATER = 150

type FilmOfIt = 'burn-up' | 'burn-flat'

/** A card that burns: where it is now (null: no longer there), how large, and the layer of its face and of its back. `isTaken`: the film has it by now, and it is no longer to be drawn. */
export type Burnt = { at: () => { p: THREE.Vector3; q: THREE.Quaternion; s: number } | null; face: number; back: number; isTaken: boolean }

const VERT = /* glsl */ `
attribute vec4 how;
varying vec2 vFilm;
flat varying vec4 vHow;`
/** The film's plane on the card: `how`, which way its right and its up go on the side one sees; which side that is; how near. */
const PLACE = /* glsl */ `
  vFilm = vec2( position.x * ${SPAN.toFixed(3)}, mix( ${LOW.toFixed(4)}, ${TOP.toFixed(4)}, position.y ) );
  vHow = how;
  vec3 at = vec3( vFilm.x * how.x * how.z, how.z * ( ${(CARD_T / 2 + 0.06).toFixed(3)} + how.w ) / ${CARD_H.toFixed(1)}, - vFilm.y * how.y ) * ${CARD_H.toFixed(1)};`

const READ = /* glsl */ `
uniform sampler2D was; uniform sampler2D next; uniform float on;
varying vec2 vFilm;
flat varying vec4 vHow;
// Eight to a picture: the sheet's own light, how much it hides, what is left of its face, how far aside that is seen;
// the fire's and the smoke's light, how much they hide; and how far up or down the face is seen.
vec3 film( float i, float j ) {
  vec2 p = vec2( vFilm.x / ${SPAN.toFixed(3)} + 0.5, ( ${TOP.toFixed(4)} - vFilm.y ) / ${(TOP - LOW).toFixed(4)} );
  vec2 at = ( vec2( i, j ) + clamp( p, 0.003, 0.997 ) ) / vec2( 4.0, 2.0 );
  return mix( texture2D( was, at ).rgb, texture2D( next, at ).rgb, on );
}`

function sheetMaterial(faces: THREE.DataArrayTexture, u: Uniforms, specular: number) {
  const m = new FaceLayersMaterial(faces)
  m.clearcoat = 0
  m.specularIntensity = specular
  Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
  const was = m.onBeforeCompile.bind(m)
  m.onBeforeCompile = (shader) => {
    was(shader)
    Object.assign(shader.uniforms, u)
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${VERT}\nvoid main() {`)
      .replace('#include <beginnormal_vertex>', '// (Turned about, it is seen from its back, and three turns its normal round.)\n\tvec3 objectNormal = vec3( 0.0, how.z * how.x * how.y, 0.0 );\n#ifdef USE_TANGENT\n\tvec3 objectTangent = vec3( 1.0, 0.0, 0.0 );\n#endif')
      .replace('#include <begin_vertex>', `${PLACE}\n\tvec3 transformed = at;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${READ}\nvoid main() {`)
      .replace(
        'diffuseColor *= texture( faceLayers, vec3( vMapUv, vFaceLayer ) );',
        `float burnCover = film( 1.0, 0.0 ).g;
        burnCover = max( 0.0, burnCover - 0.012 ) / 0.98;
        if ( burnCover < 0.004 ) discard;
        vec3 burnLight = film( 0.0, 0.0 ), burnFace = film( 2.0, 0.0 );
        vec2 aside = vec2( film( 3.0, 0.0 ).g, film( 2.0, 1.0 ).g ) - 0.5;
        // (None is not quite none, once it has been a film.)
        aside *= smoothstep( 0.004, 0.016, length( aside ) );
        vec2 whole = vec2( vFilm * vHow.xy ) * vec2( ${(CARD_H / CARD_W).toFixed(4)}, 1.0 ) + 0.5;
        vec2 onCard = clamp( whole + aside * ${ASIDE.toFixed(2)} * vHow.xy * vec2( ${(CARD_H / CARD_W).toFixed(4)}, 1.0 ), 0.004, 0.996 );
        diffuseColor *= textureGrad( faceLayers, vec3( onCard, vFaceLayer ), dFdx( whole ), dFdy( whole ) );
        // (A card's corners are round.)
        float burnCut = diffuseColor.a;
        diffuseColor.a = 1.0;`,
      )
      .replace('#include <opaque_fragment>', `gl_FragColor = vec4( outgoingLight * burnFace * burnFace + burnLight * burnLight * 4.0 * ${LIGHT.toFixed(2)}, min( 1.0, burnCover ) ) * burnCut;`)
      .replace('#include <premultiplied_alpha_fragment>', '')
  }
  m.customProgramCacheKey = () => 'burnt sheet'
  return m
}

const airMaterial = (u: Uniforms) =>
  new THREE.ShaderMaterial({
    vertexShader: `${VERT}\nvoid main() {${PLACE}\n\tgl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( at, 1.0 );\n}`,
    fragmentShader: /* glsl */ `${READ}
void main() {
  vec3 light = film( 0.0, 1.0 );
  float cover = max( 0.0, film( 1.0, 1.0 ).g - 0.012 ) / 0.98;
  light = max( vec3( 0.0 ), light - 0.01 );
  // (It thins out before the picture ends.)
  float left = ( 1.0 - smoothstep( ${(TOP - 0.34).toFixed(3)}, ${(TOP - 0.02).toFixed(3)}, vFilm.y ) ) * smoothstep( ${LOW.toFixed(3)}, ${(LOW + 0.1).toFixed(3)}, vFilm.y ) * ( 1.0 - smoothstep( ${(SPAN / 2 - 0.16).toFixed(3)}, ${(SPAN / 2).toFixed(3)}, abs( vFilm.x ) ) );
  gl_FragColor = vec4( light * light * 6.0 * ${LIGHT.toFixed(2)}, min( 1.0, cover ) ) * left;
  if ( max( cover, max( gl_FragColor.r, gl_FragColor.g ) ) < 0.002 ) discard;
}`,
    uniforms: u,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  })

type Uniforms = Record<'was' | 'next' | 'on', THREE.IUniform>

/** A run of one of the films, and the cards it burns. */
class Run {
  readonly sheet: THREE.InstancedMesh
  readonly air: THREE.InstancedMesh
  private reel: Reel
  private u: Uniforms = { was: { value: new THREE.Texture() }, next: { value: new THREE.Texture() }, on: { value: 0 } }
  film: FilmOfIt | null = null
  t0 = 0
  cards: { c: Burnt; turn: number }[] = []

  constructor(gl: THREE.WebGLRenderer, faces: THREE.DataArrayTexture, specular: number) {
    this.reel = new Reel(gl)
    const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
    const made = (near: number, m: THREE.Material, order: number) => {
      const geo = plane.clone()
      geo.setAttribute('how', new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4).map((_, i) => (i % 4 === 3 ? near : 1)), 4))
      geo.setAttribute('faceLayer', new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1))
      geo.setAttribute('faceShade', new THREE.InstancedBufferAttribute(new Float32Array(MOST).fill(1), 1))
      const mesh = new THREE.InstancedMesh(geo, m, MOST)
      mesh.frustumCulled = false
      mesh.renderOrder = order
      mesh.visible = false
      return mesh
    }
    const sheet = sheetMaterial(faces, this.u, specular)
    const air = airMaterial(this.u)
    // (Seen from either side: which way round it lies is its card's.)
    sheet.side = air.side = THREE.DoubleSide
    this.sheet = made(0, sheet, 6)
    this.air = made(NEAR, air, 11)
    this.sheet.receiveShadow = true
  }

  load(film: FilmOfIt) {
    if (this.film === film) return
    this.film = film
    void this.reel.load(fileOf(film, 'tall'))
  }

  end() {
    for (const { c } of this.cards) c.isTaken = true
    this.cards = []
    this.film = null
    this.sheet.visible = this.air.visible = false
    this.reel.unload()
  }

  /** As it is at `now`, seen from `eye`. */
  step(now: number, camera: THREE.Camera) {
    const ms = Math.max(0, now - this.t0)
    const on = this.reel.at(Math.min((ms / 1000) * FPS, FILMS['burn-up'].frames - 1))
    this.sheet.visible = this.air.visible = on !== null
    if (on === null) return
    this.u.was.value = this.reel.textures[0]
    this.u.next.value = this.reel.textures[1]
    this.u.on.value = on
    let n = 0
    for (const { c, turn } of this.cards) {
      const at = c.at()
      if (!at) continue
      c.isTaken = true
      const { side, up } = lies(at, camera)
      for (const mesh of [this.sheet, this.air]) {
        mesh.setMatrixAt(n, place.compose(at.p, at.q, size.setScalar(at.s)))
        const how = mesh.geometry.getAttribute('how') as THREE.InstancedBufferAttribute
        // (Its fire goes up whichever way up the card is; and no two beside one another burn the same.)
        how.setX(n, turn)
        how.setY(n, up < 0 ? -1 : 1)
        how.setZ(n, side)
        how.needsUpdate = true
        mesh.geometry.getAttribute('faceLayer').setX(n, side > 0 ? c.face : c.back)
        mesh.geometry.getAttribute('faceLayer').needsUpdate = true
        mesh.instanceMatrix.needsUpdate = true
      }
      n++
    }
    this.sheet.count = this.air.count = n
  }

  dispose() {
    this.reel.unload()
    for (const m of [this.sheet, this.air]) {
      m.geometry.dispose()
      ;(m.material as THREE.Material).dispose()
      m.dispose()
    }
  }
}

/** Which side of a card one sees (1: its face), and how far its top is up the picture (-1 to 1). */
function lies({ p, q }: { p: THREE.Vector3; q: THREE.Quaternion }, camera: THREE.Camera) {
  const side = v.set(0, 1, 0).applyQuaternion(q).dot(w.copy(camera.position).sub(p)) >= 0 ? 1 : -1
  const up = v.set(0, 0, -1).applyQuaternion(q).dot(w.set(0, 1, 0).applyQuaternion(camera.quaternion))
  return { side, up }
}

export class Burning {
  readonly group = new THREE.Group()
  private runs: Run[] = []
  /** Those whose film is opened for the next. */
  private spares: Run[] = []

  constructor(
    private gl: THREE.WebGLRenderer,
    private camera: THREE.Camera,
    private faces: THREE.DataArrayTexture,
    private specular: number,
  ) {
    this.make()
  }

  private make() {
    const r = new Run(this.gl, this.faces, this.specular)
    this.runs.push(r)
    this.group.add(r.sheet, r.air)
    return r
  }

  /** For the shaders to be made. */
  get warm(): THREE.Object3D[] {
    return [this.runs[0].sheet, this.runs[0].air]
  }

  fetch() {
    void fileOf('burn-up', 'tall')
    void fileOf('burn-flat', 'tall')
  }

  private filmFor(at: { p: THREE.Vector3; q: THREE.Quaternion }): FilmOfIt {
    return Math.abs(lies(at, this.camera).up) > 0.8 ? 'burn-up' : 'burn-flat'
  }

  /** So many cards lying as this one does are about to burn: the film's first pictures opened. */
  ready(at: { p: THREE.Vector3; q: THREE.Quaternion }, n: number) {
    const film = this.filmFor(at)
    while (this.spares.length < Math.min(n, 2)) {
      const run = this.runs.find((r) => !r.cards.length && !this.spares.includes(r)) ?? (this.runs.length < RUNS ? this.make() : null)
      if (!run) break
      this.spares.push(run)
    }
    for (const r of this.spares) r.load(film)
  }

  /** These cards (some) catch fire at `t0`: every other one a moment later. */
  light(cards: Burnt[], t0: number) {
    for (const k of [0, 1]) {
      const some = cards.filter((_, i) => i % 2 === k)
      const at = some[0]?.at()
      if (!at) continue
      this.ready(at, 1)
      let run = this.spares.shift()
      if (!run) {
        // (All of them burning: the first of them, all ash by now, ends.)
        run = this.runs.reduce((a, b) => (a.t0 < b.t0 ? a : b))
        run.end()
        run.load(this.filmFor(at))
      }
      run.t0 = t0 + k * LATER
      // (No two beside one another burn the same.)
      run.cards = some.slice(0, MOST).map((c, i) => ({ c, turn: (i + k) % 2 ? -1 : 1 }))
    }
  }

  /** Where the fire is now, and how bright (null: there is none). */
  glow(now: number): { p: THREE.Vector3; k: number } | null {
    let best: { p: THREE.Vector3; k: number } | null = null
    for (const r of this.runs) {
      const t = (now - r.t0) / EATEN
      const at = r.cards[r.cards.length >> 1]?.c.at()
      if (!at || t < 0 || t > 1.3) continue
      const k = THREE.MathUtils.smoothstep(t, 0, 0.45) * (1 - THREE.MathUtils.smoothstep(t, 0.7, 1.3)) * (0.85 + 0.15 * Math.sin(now * 0.041) * Math.sin(now * 0.023))
      if (!best || k > best.k) best = { p: at.p, k }
    }
    return best
  }

  /** As it is at `now`. Whether anything burns. */
  step(now: number): boolean {
    let is = false
    for (const r of this.runs) {
      if (!r.cards.length) continue
      is = true
      if (now - r.t0 >= ALL) r.end()
      else r.step(now, this.camera)
    }
    return is
  }

  clear() {
    for (const r of this.runs) r.end()
    this.spares = []
  }

  dispose() {
    this.clear()
    for (const r of this.runs) r.dispose()
  }
}

const place = new THREE.Matrix4()
const size = new THREE.Vector3()
const v = new THREE.Vector3()
const w = new THREE.Vector3()
