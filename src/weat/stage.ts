// The world's picture: a 3D scene seen as a strategy game's, from high up at 45 degrees with no perspective, drawn
// small and enlarged by whole pixels, in few colours with ink lines round things. The camera moves by whole pixels
// of that small picture (the rest is made up by moving the canvas), so nothing on the land shimmers as it goes by.
//
// All light and shade are the scene's: a sun (or moon) with its shadow map, the sky, the lamps, and an explosion's
// own light.

import * as T from 'three'

import { buildChunk, type ChunkModel } from './chunk'
import { Effects } from './effects'
import { chunkOf, CHUNKS, HEIGHT, SIZE, WATER_Y, type Grid } from './grid'
import type { Item } from './hotbar'
import { kindOf } from './kinds'
import { BLADES_Y, bladesModel, bombModel, buildCell, Builder, legModel, itemModel, personModels, sheepModel } from './model'
import { boundsOf, type Piece } from './machine'
import { Sky, SNOW_LIES, SNOW_PARS } from './sky'
import { makeTiles } from './tiles'

/** How large the world is drawn: CSS pixels to a unit, on a computer and on a phone. */
const UNIT_PX = 44
const PHONE_UNIT_PX = 31
/** The farthest and the nearest it is seen from, times that. */
export const ZOOM_MIN = 0.65
export const ZOOM_MAX = 1.6
/** How fast the picture comes to the zoom asked for (1/s); left alone so long (s), it settles on whole small pixels to a unit. */
const ZOOM_K = 13
const ZOOM_REST_S = 0.18
/** The shadow map's reach goes by steps (units), so the shadows' edges keep still as the picture zooms. */
const SHADOW_STEP = 6

const RAISED = Math.PI / 6
/** From what is looked at to the camera, and the picture's right and up, in the world. */
export const TO_CAMERA = new T.Vector3(Math.cos(RAISED) * Math.SQRT1_2, Math.sin(RAISED), Math.cos(RAISED) * Math.SQRT1_2)
const RIGHT = new T.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2)
const UP = new T.Vector3().crossVectors(TO_CAMERA, RIGHT)
const SUN = new T.Vector3(-17, 42, 25).normalize()
const LAMPS = 6
const NEAR = 1
const FAR = 240

type Swing = { legs: { mesh: T.Mesh; phase: number }[]; blades: T.Mesh[] }
export type PersonModel = T.Group & { userData: { body: T.Mesh; legs: T.Mesh[]; arms: T.Mesh[] } }
export type MachineModel = T.Group & { userData: Swing & { pieces: Piece[] } }

export class Stage {
  readonly scene = new T.Scene()
  readonly effects: Effects
  readonly sky = new Sky(RIGHT)
  private gl: T.WebGLRenderer
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, NEAR, FAR)
  private target: T.WebGLRenderTarget
  private post: T.ShaderMaterial
  private quad = new T.Scene()
  private quadCamera = new T.OrthographicCamera()
  private sun = new T.DirectionalLight('#ffe9c4', 3.4)
  private air = new T.HemisphereLight('#b9d2f2', '#b09a72', 1.5)
  private lamps = Array.from({ length: LAMPS }, () => new T.PointLight('#ffab4f', 0, 9, 1.6))
  private landMaterial: T.MeshLambertMaterial
  private material: T.MeshLambertMaterial
  /** Someone just struck. */
  private hurtMaterial = new T.MeshLambertMaterial({ vertexColors: true, emissive: '#ff2418', emissiveIntensity: 0.85 })
  private hiddenMaterial = new T.MeshBasicMaterial({ color: '#7dd3fc', depthFunc: T.GreaterDepth, depthWrite: false, transparent: true, opacity: 0.6 })
  private glow = { value: 1 }
  private chunks: ({ land: T.Mesh; things: T.Mesh; lamps: T.Vector3[] } | null)[] = []
  private stale = new Set<number>()
  private water: T.Mesh<T.PlaneGeometry, T.MeshPhongMaterial>
  private mark = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.03, 1, 1.03).translate(0, 0.025, 0)), new T.LineBasicMaterial({ color: '#e0f2fe' }))
  private markMaterials = { here: this.mark.material, far: new T.LineBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.35 }), no: new T.LineBasicMaterial({ color: '#f87171' }) }
  /** What is about to be put down, seen through. */
  private ghost: { cell: number; mesh: T.Mesh } | null = null
  private ghostMaterial: T.MeshLambertMaterial
  private sheepGeometry = sheepModel()
  private bombGeometry = bombModel()
  private legGeometry: T.BufferGeometry
  private bladesGeometry: T.BufferGeometry
  private shade: T.Group | null = null
  /** The canvas's size on the page, a small pixel's in the screen's, and small pixels to a unit. */
  private css = { w: 1, h: 1 }
  private scale = 2
  private dpr = 1
  private unit = 22
  /** The zoom now, the one it is on its way to, and since when that has not changed (s). */
  private zoom = 1
  private zoomTo = 1
  private zoomRestS = 0
  private look = new T.Vector3()
  private shake = 0

  constructor(
    readonly canvas: HTMLCanvasElement,
    private grid: Grid,
  ) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.gl.setPixelRatio(1)
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = T.PCFShadowMap
    const tiles = makeTiles()
    this.landMaterial = this.glowing(new T.MeshLambertMaterial({ map: tiles.color, normalMap: tiles.relief, normalScale: new T.Vector2(0.9, 0.9), vertexColors: true }), 'sampledDiffuseColor.a', 'sampledDiffuseColor.rgb')
    this.material = this.glowing(new T.MeshLambertMaterial({ vertexColors: true }), 'vColor.a', 'vColor.rgb')
    this.ghostMaterial = this.glowing(new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.75 }), 'vColor.a', 'vColor.rgb')
    this.landMaterial.shadowSide = this.material.shadowSide = T.FrontSide
    this.legGeometry = this.geometryOf(legModel)
    this.bladesGeometry = this.geometryOf(bladesModel)
    this.effects = new Effects()

    this.scene.background = new T.Color('#0f1d27')
    this.sun.castShadow = true
    const isCoarse = matchMedia('(pointer: coarse)').matches
    this.sun.shadow.mapSize.setScalar(isCoarse ? 2048 : 4096)
    this.sun.shadow.bias = -0.0005
    this.sun.shadow.normalBias = 0.05
    this.sun.shadow.camera.near = 1
    this.sun.shadow.camera.far = 160
    this.water = new T.Mesh(new T.PlaneGeometry(SIZE, SIZE), new T.MeshPhongMaterial({ color: '#2f86a8', transparent: true, opacity: 0.8, normalMap: waves(), shininess: 60, specular: '#2c464e' }))
    this.water.rotation.x = -Math.PI / 2
    this.water.position.set(SIZE / 2, WATER_Y, SIZE / 2)
    this.water.receiveShadow = true
    this.mark.visible = false
    this.mark.renderOrder = 9
    this.scene.add(this.sun, this.sun.target, this.air, ...this.lamps, this.water, this.mark, this.effects.group, this.sky.group)

    this.target = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: new T.DepthTexture(2, 2, T.FloatType) })
    this.post = new T.ShaderMaterial({ uniforms: { t: { value: this.target.texture }, z: { value: this.target.depthTexture }, px: { value: new T.Vector2() }, fog: { value: 0 }, fogColor: { value: new T.Color() }, eye: { value: new T.Vector3() }, across: { value: new T.Vector3() }, up: { value: new T.Vector3() }, drift: { value: new T.Vector2() } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: POST, depthTest: false })
    this.quad.add(new T.Mesh(new T.PlaneGeometry(2, 2), this.post))
    this.all()
  }

  /** A material that gives off its own colour where its alpha is under 1, and that snow lies on. */
  private glowing(m: T.MeshLambertMaterial, alpha: string, color: string) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { glow: this.glow, white: this.sky.white, cover: this.sky.cover })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.)).xyz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float glow;\n${SNOW_PARS}`).replace('#include <color_fragment>', `#include <color_fragment>\n${SNOW_LIES}`).replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += ${color} * (1. - ${alpha}) * 2.55 * glow;`)
    }
    m.customProgramCacheKey = () => alpha
    return m
  }

  private geometryOf(make: (b: Builder) => void) {
    const b = new Builder(4)
    make(b)
    return b.geometry()
  }
  private mesh(g: T.BufferGeometry) {
    const m = new T.Mesh(g, this.material)
    m.castShadow = m.receiveShadow = true
    return m
  }

  // ── The land ──

  /** Another land in place of this one: all of it drawn anew. */
  setGrid(grid: Grid) {
    this.grid = grid
    this.all()
  }
  private all() {
    for (let c = 0; c < CHUNKS * CHUNKS; c++) this.stale.add(c)
    this.sky.setGrid(this.grid)
  }
  /** A cell changed: its square, and any other whose sides it opens or hides, are drawn again. */
  touch(x: number, z: number) {
    this.sky.column(this.grid, x, z)
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + dx >= 0 && z + dz >= 0 && x + dx < SIZE && z + dz < SIZE) this.stale.add(chunkOf(x + dx, z + dz))
  }
  /** Draws the squares that have changed, the nearest first, no more than `most` now. */
  private renew(most: number) {
    if (!this.stale.size) return
    const far = (c: number) => Math.hypot((Math.floor(c / CHUNKS) + 0.5) * (SIZE / CHUNKS) - this.look.x, ((c % CHUNKS) + 0.5) * (SIZE / CHUNKS) - this.look.z)
    for (const c of [...this.stale].sort((a, b) => far(a) - far(b)).slice(0, most)) {
      this.stale.delete(c)
      this.put(c, buildChunk(this.grid, c))
    }
  }
  private put(c: number, model: ChunkModel) {
    const was = this.chunks[c]
    if (was) for (const m of [was.land, was.things]) this.scene.remove(m), m.geometry.dispose()
    const land = new T.Mesh(model.land, this.landMaterial)
    land.castShadow = land.receiveShadow = true
    const things = this.mesh(model.things)
    this.scene.add(land, things)
    this.chunks[c] = { land, things, lamps: model.lamps }
  }

  // ── What moves ──

  person(id: string): PersonModel {
    const g = new T.Group() as PersonModel
    const { body, leg, arm } = personModels(id)
    const limb = (geometry: T.BufferGeometry, x: number, y: number) => {
      const m = this.mesh(geometry)
      m.position.set(x, y, 0)
      return m
    }
    g.userData.body = this.mesh(body)
    g.userData.legs = [limb(leg, -0.085, 0.4), limb(leg, 0.085, 0.4)]
    g.userData.arms = [limb(arm, -0.225, 0.76), limb(arm, 0.225, 0.76)]
    g.add(g.userData.body, ...g.userData.legs, ...g.userData.arms)
    this.scene.add(g)
    return g
  }
  /** Its limbs as it walks: `at` is how far along its stride it is (rad), `k` how wide it strides (0: it stands). */
  stride(p: PersonModel, at: number, k: number, leap = 0) {
    // In the air (`leap`, 0 to 1): one leg forward, one back, the arms thrown up.
    const mix = (a: number, b: number) => a + (b - a) * leap
    const s = Math.sin(at) * 0.75 * k
    p.userData.legs[0].rotation.x = mix(s, -0.95)
    p.userData.legs[1].rotation.x = mix(-s, 0.6)
    p.userData.arms[0].rotation.x = mix(-s, -2.1)
    p.userData.arms[1].rotation.x = mix(s, -1.5)
    p.userData.body.position.y = Math.abs(Math.cos(at)) * 0.04 * k * (1 - leap)
  }
  /** Red all over, or as they are. */
  redden(p: PersonModel, isHurt: boolean) {
    for (const m of [p.userData.body, ...p.userData.legs, ...p.userData.arms]) m.material = isHurt ? this.hurtMaterial : this.material
  }
  sheep() {
    const m = this.mesh(this.sheepGeometry)
    this.scene.add(m)
    return m
  }
  bomb() {
    const m = this.mesh(this.bombGeometry)
    this.scene.add(m)
    return m
  }
  machine(pieces: Piece[]): MachineModel {
    const g = new T.Group() as MachineModel
    const b = new Builder(pieces.length)
    const swing: Swing = { legs: [], blades: [] }
    const box = boundsOf(pieces)
    const [mx, mz] = [(box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2]
    for (const [x, y, z, cell] of pieces) {
      const kind = kindOf(cell)
      if (kind === 'leg') {
        const m = this.mesh(this.legGeometry)
        m.position.set(x + 0.5, y, z + 0.5)
        // Its foot out from the machine's middle.
        const [dx, dz] = [x + 0.5 - mx, z + 0.5 - mz]
        m.rotation.y = Math.atan2(dx || 0.01, dz || 0.01) - Math.PI / 4
        swing.legs.push({ mesh: m, phase: (Math.round(x + z) & 1) * Math.PI + (swing.legs.length % 3) * 0.7 })
        g.add(m)
      } else buildCell(b, cell, x, y, z, { bare: true })
      if (kind === 'propeller') {
        const m = this.mesh(this.bladesGeometry)
        m.position.set(x + 0.5, y + BLADES_Y, z + 0.5)
        swing.blades.push(m)
        g.add(m)
      }
    }
    g.add(this.mesh(b.geometry()))
    g.userData = { ...swing, pieces }
    this.scene.add(g)
    return g
  }
  /** Its legs and its blades as it goes: `at` how far it has walked, `spin` how far its blades have turned. */
  work(m: MachineModel, at: number, isWalking: boolean, spin: number) {
    for (const l of m.userData.legs) {
      const t = at * 3.2 + l.phase
      l.mesh.position.y = isWalking ? Math.max(0, Math.sin(t)) * 0.22 : 0
      l.mesh.rotation.x = isWalking ? Math.cos(t) * 0.16 : 0
    }
    m.userData.blades.forEach((b, i) => (b.rotation.y = i % 2 ? spin : -spin))
  }
  remove(o: T.Object3D) {
    this.scene.remove(o)
    o.traverse((m) => {
      if (m instanceof T.Mesh && ![this.sheepGeometry, this.bombGeometry, this.legGeometry, this.bladesGeometry].includes(m.geometry)) m.geometry.dispose()
    })
  }

  /** The player's own figure seen through what stands before it. */
  shadeOf(p: PersonModel, isHidden: boolean) {
    if (!this.shade) {
      this.shade = new T.Group()
      for (const m of [p.userData.body, ...p.userData.legs, ...p.userData.arms]) {
        const s = new T.Mesh(m.geometry, this.hiddenMaterial)
        s.userData.of = m
        s.matrixAutoUpdate = false
        s.renderOrder = 10
        this.shade.add(s)
      }
      this.scene.add(this.shade)
    }
    this.shade.visible = isHidden
    if (!isHidden) return
    p.updateMatrixWorld(true)
    for (const s of this.shade.children) s.matrix.copy((s.userData.of as T.Mesh).matrixWorld)
  }

  /** A cell framed: the one to be dug, or the one something is about to be put in (`cell`: what), shown there. */
  frame(at: { x: number; y: number; z: number; look: 'here' | 'far' | 'no'; cell?: number; isBehind?: boolean } | null) {
    this.mark.visible = !!at
    if (at) this.mark.position.set(at.x + 0.5, at.y + 0.5, at.z + 0.5), (this.mark.material = this.markMaterials[at.look]), (this.mark.material.depthTest = !at.isBehind)
    const cell = at?.cell
    if (this.ghost && this.ghost.cell !== cell) {
      this.scene.remove(this.ghost.mesh)
      this.ghost.mesh.geometry.dispose()
      this.ghost = null
    }
    if (!at || !cell) return
    if (!this.ghost) {
      const mesh = new T.Mesh(this.geometryOf((b) => buildCell(b, cell, 0, 0, 0)), this.ghostMaterial)
      this.scene.add(mesh)
      this.ghost = { cell, mesh }
    }
    this.ghost.mesh.position.set(at.x, at.y, at.z)
  }

  // ── The picture ──

  resize(w: number, h: number) {
    this.css = { w: Math.max(1, w), h: Math.max(1, h) }
    this.dpr = devicePixelRatio
    this.scale = Math.max(2, Math.round(this.dpr))
    // One small pixel more all round, for the canvas to move by what the camera does not.
    const W = Math.ceil((this.css.w * this.dpr) / this.scale) + 2
    const H = Math.ceil((this.css.h * this.dpr) / this.scale) + 2
    this.gl.setSize(W, H, false)
    this.target.setSize(W, H)
    this.post.uniforms.px.value.set(1 / W, 1 / H)
    this.canvas.style.width = `${(W * this.scale) / this.dpr}px`
    this.canvas.style.height = `${(H * this.scale) / this.dpr}px`
    this.fit()
  }
  /** The zoom to come to, smoothly. */
  setZoom(zoom: number) {
    this.zoomTo = zoom
    this.zoomRestS = 0
  }
  private approach(dt: number) {
    this.zoomRestS += dt
    if (this.zoomRestS > ZOOM_REST_S) this.zoomTo = Math.round(this.zoomTo * this.unitAt1) / this.unitAt1
    if (this.zoom === this.zoomTo) return
    // (By shares, not by amounts: as fast near as far.)
    this.zoom *= (this.zoomTo / this.zoom) ** (1 - Math.exp(-dt * ZOOM_K))
    if (Math.abs(this.zoomTo / this.zoom - 1) < 0.0008) this.zoom = this.zoomTo
    this.fit()
  }
  /** Small pixels to a unit, at a zoom of 1. */
  private get unitAt1() {
    const isPhone = Math.min(this.css.w, this.css.h) < 540
    return ((isPhone ? PHONE_UNIT_PX : UNIT_PX) * this.dpr) / this.scale
  }
  private fit() {
    this.unit = this.unitAt1 * this.zoom
    const [w, h] = [this.target.width / this.unit / 2, this.target.height / this.unit / 2]
    Object.assign(this.camera, { left: -w, right: w, top: h, bottom: -h })
    this.camera.updateProjectionMatrix()
    const r = Math.min(56, Math.ceil((Math.max(w, h * 2) + 7) / SHADOW_STEP) * SHADOW_STEP)
    if (r === this.sun.shadow.camera.right) return
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r })
    this.sun.shadow.camera.updateProjectionMatrix()
  }

  /** How bright it is: 1 by day, 0 by night. */
  private light(day: number) {
    const mix = (a: string, b: string) => new T.Color(a).lerp(new T.Color(b), day)
    this.sun.color = mix('#9db2ff', '#ffe9c4')
    this.sun.intensity = 1.05 + 2.35 * day
    this.air.color = mix('#6f86d2', '#b9d2f2')
    this.air.groundColor = mix('#34385c', '#b09a72')
    this.air.intensity = 1 + 0.5 * day
    // Clouds before the sun: less of its light, more of the grey sky's.
    const { cloud, rain, snow, storm } = this.sky.now
    const dull = cloud * cloud
    this.sun.intensity *= 1 - dull * (0.42 + 0.18 * day) - 0.16 * Math.max(rain, storm) * day
    this.sun.color.lerp(mix('#9fb0dc', '#e8edf3'), dull * 0.8)
    this.air.color.lerp(mix('#7484b4', '#c5cfda'), dull * 0.7)
    this.air.intensity *= 1 + 0.12 * dull * day - 0.34 * storm + 0.1 * snow
    ;(this.post.uniforms.fogColor.value as T.Color).copy(mix('#1d2740', '#aebfcb').multiplyScalar(1 - 0.45 * Math.max(rain, storm)))
    this.glow.value = 1.7 - 0.85 * day
    // The nearest lamps give their light; the rest only glow.
    const near = this.chunks.flatMap((c) => c?.lamps ?? []).map((p) => ({ p, far: p.distanceToSquared(this.look) })).sort((a, b) => a.far - b.far)
    this.lamps.forEach((l, i) => {
      l.intensity = near[i] && near[i].far < 700 ? 9 * (1 - day) : 0
      if (near[i]) l.position.copy(near[i].p).addScaledVector(TO_CAMERA, 0.6)
    })
  }

  /** Draws the world as it is now, looking at (x, y, z). */
  draw(x: number, y: number, z: number, day: number, dt: number) {
    this.approach(dt)
    this.look.set(x, y, z)
    this.renew(this.chunks.length < CHUNKS * CHUNKS ? 6 : 2)
    this.light(day)
    this.effects.move(dt)
    const half = { w: this.camera.right, h: this.camera.top }
    this.sky.move(dt, this.look, half, this.unit, day)
    this.shake = Math.max(0, this.shake - dt * 1.6)
    const s = this.shake * this.shake * 0.5
    const at = this.look.clone().addScaledVector(RIGHT, (Math.random() - 0.5) * s).addScaledVector(UP, (Math.random() - 0.5) * s)
    // Whole pixels for the camera; what is left over, for the canvas.
    const [u, v] = [at.dot(RIGHT) * this.unit, at.dot(UP) * this.unit]
    const [U, V] = [Math.round(u), Math.round(v)]
    at.addScaledVector(RIGHT, (U - u) / this.unit).addScaledVector(UP, (V - v) / this.unit)
    this.camera.position.copy(at).addScaledVector(TO_CAMERA, 110)
    this.camera.up.copy(UP)
    this.camera.lookAt(at)
    const rest = (k: number) => Math.round(k * this.scale) / this.dpr
    const over = this.scale / this.dpr
    this.canvas.style.transform = `translate(${rest(U - u) - over}px, ${-rest(V - v) - over}px)`
    this.shine(at)
    const fog = this.post.uniforms
    fog.fog.value = this.sky.now.fog
    fog.eye.value.copy(this.camera.position)
    fog.across.value.copy(RIGHT).multiplyScalar(half.w)
    fog.up.value.copy(UP).multiplyScalar(half.h)
    fog.drift.value.addScaledVector(this.sky.now.wind, -dt * 0.25)
    const wave = this.water.material.normalMap!
    wave.offset.x += dt * 0.012
    wave.offset.y += dt * 0.007
    this.gl.setRenderTarget(this.target)
    this.gl.render(this.scene, this.camera)
    this.gl.setRenderTarget(null)
    this.gl.render(this.quad, this.quadCamera)
  }

  /** The sun over what is looked at, moved by whole pixels of its shadow map, so the shadows' edges keep still. */
  private shine(at: T.Vector3) {
    const side = new T.Vector3(0, 1, 0).cross(SUN).normalize()
    const over = new T.Vector3().crossVectors(SUN, side)
    const step = (this.sun.shadow.camera.right * 2) / this.sun.shadow.mapSize.x
    const [a, b, c] = [side, over, SUN].map((v) => at.dot(v))
    this.sun.target.position.set(0, 0, 0).addScaledVector(side, Math.round(a / step) * step).addScaledVector(over, Math.round(b / step) * step).addScaledVector(SUN, c)
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 80)
  }

  /** The ground jolts: `k` from 0 to 1. */
  jolt(k: number) {
    this.shake = Math.min(1, this.shake + k)
  }

  /** Where a point of the world is on the page (px from the canvas's box). */
  toPage(x: number, y: number, z: number) {
    const v = new T.Vector3(x, y, z).project(this.camera)
    return { x: (v.x * 0.5 + 0.5) * this.css.w, y: (0.5 - v.y * 0.5) * this.css.h }
  }
  /** The line of sight through a point of the page: from where it comes over the world, and its way. */
  ray(px: number, py: number) {
    const o = new T.Vector3((px / this.css.w) * 2 - 1, 1 - (py / this.css.h) * 2, 0).unproject(this.camera)
    const d = TO_CAMERA.clone().negate()
    return { o: o.addScaledVector(d, (HEIGHT + 4 - o.y) / d.y), d }
  }

  /** A picture of an item by itself, for the hotbar and the bag. */
  picture(item: Item, px = 44) {
    const target = new T.WebGLRenderTarget(px, px, { type: T.UnsignedByteType, colorSpace: T.SRGBColorSpace })
    const scene = new T.Scene()
    const mesh = new T.Mesh(itemModel(item), this.material)
    const sun = new T.DirectionalLight('#ffe9c4', 3.2)
    sun.position.copy(SUN)
    scene.add(mesh, sun, new T.HemisphereLight('#b9d2f2', '#b09a72', 1.6))
    const { r, y } = item.what === 'pickaxe' ? { r: 0.8, y: 0.5 } : item.what === 'bomb' ? { r: 0.5, y: 0.36 } : item.kind === 'tablet' ? { r: 1.12, y: 0.8 } : { r: 0.88, y: item.shape === 'slab' ? 0.3 : 0.5 }
    const camera = new T.OrthographicCamera(-r, r, r, -r, 0.1, 20)
    const middle = new T.Vector3(0, y, 0)
    camera.position.copy(middle).addScaledVector(TO_CAMERA, 8)
    camera.lookAt(middle)
    const clear = this.gl.getClearColor(new T.Color())
    const alpha = this.gl.getClearAlpha()
    this.gl.setClearColor('#000000', 0)
    this.gl.setRenderTarget(target)
    this.gl.clear()
    this.gl.render(scene, camera)
    const data = new Uint8Array(px * px * 4)
    this.gl.readRenderTargetPixels(target, 0, 0, px, px, data)
    this.gl.setRenderTarget(null)
    this.gl.setClearColor(clear, alpha)
    mesh.geometry.dispose()
    target.dispose()
    const c = document.createElement('canvas')
    c.width = c.height = px
    const g = c.getContext('2d')!
    const image = g.createImageData(px, px)
    for (let y = 0; y < px; y++) image.data.set(data.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4)
    g.putImageData(image, 0, 0)
    return c.toDataURL()
  }

  get triangles() {
    return this.gl.info.render.triangles
  }

  end() {
    this.sky.end()
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.LineSegments) o.geometry.dispose()
    })
    this.landMaterial.map?.dispose()
    this.landMaterial.normalMap?.dispose()
    this.water.material.normalMap?.dispose()
    this.target.dispose()
    this.gl.dispose()
    this.gl.forceContextLoss()
  }
}

/** The water's waves, as a normal map. */
function waves() {
  const S = 128
  const TAU = Math.PI * 2
  const data = new Uint8Array(S * S * 4)
  const high = (a: number, b: number) => Math.sin((a / S) * TAU * 5 + 2 * Math.sin((b / S) * TAU * 3)) + 0.7 * Math.sin(((a * 9 + b * 14) / S) * TAU + 1.5 * Math.sin((a / S) * TAU * 4)) + 0.5 * Math.sin(((a * 17 - b * 19) / S) * TAU)
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) data.set([128 + (high(i - 1, j) - high(i + 1, j)) * 20, 128 + (high(i, j - 1) - high(i, j + 1)) * 20, 230, 255], (j * S + i) * 4)
  const t = new T.DataTexture(data, S, S)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.setScalar(SIZE / 7)
  t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

/** The small picture, finished: fog, thickest low on the land and drifting with the wind; an ink line where a thing stands well in front of what is behind it, and few colours, dithered between. */
const POST = `varying vec2 u;uniform sampler2D t,z;uniform vec2 px,drift;uniform float fog;uniform vec3 fogColor,eye,across,up;
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
const mat3 A=mat3(.4122,.2119,.0883,.5363,.6807,.2817,.0514,.1074,.6300),B=mat3(.2105,1.978,.0259,.7936,-2.4286,.7828,-.0041,.4506,-.8087);
float d(vec2 o){return texture2D(z,u+o*px).r*${(FAR - NEAR).toFixed(1)};}
float bayer(vec2 p){ivec2 i=ivec2(mod(p,4.));int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);return (float(m[i.y*4+i.x])+.5)/16.-.5;}
void main(){vec3 c=texture2D(t,u).rgb;c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-1.));
float here=d(vec2(0.)),far=max(max(d(vec2(1.,0.)),d(vec2(-1.,0.))),d(vec2(0.,1.)));if(far-here>.8)c*=.5;
if(fog>.01){vec2 s=u*2.-1.;vec3 w=eye+across*s.x+up*s.y-vec3(${TO_CAMERA.toArray().map((v) => v.toFixed(6)).join()})*(here+${NEAR.toFixed(1)});
vec2 q=w.xz+drift;float k=n(q*.11)*.6+n(q*.27+7.)*.3+n(q*.6)*.1;c=mix(c,fogColor,clamp(fog*(.1+exp(-max(0.,w.y-6.5)*.2)*(smoothstep(.2,.8,k)*.75)),0.,.7));}
vec3 l=B*pow(max(A*c,0.),vec3(1./3.));float b=bayer(gl_FragCoord.xy);l.yz*=1.08;l.x=(floor(l.x*26.+.5+b*.4))/26.;l.yz=floor(l.yz*55.+.5+b*.2)/55.;
vec3 m=mat3(1.,1.,1.,.3963,-.1056,-.0894,.2158,-.0639,-1.2915)*l;m=m*m*m;
c=mat3(4.0767,-1.2685,-.0042,-3.3077,2.6098,-.7034,.2309,-.3413,1.7076)*m;gl_FragColor=vec4(clamp(c,0.,1.),1.);
#include <colorspace_fragment>
}`
