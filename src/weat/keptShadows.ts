// The sun's shadows, kept: the land does not move, so its shadows are drawn once, and again only as the land changes, the
// sun goes on or the picture has gone too far. Over a copy of them go the leaves', a few times a second as the wind moves
// them, and over a copy of that, with every picture, those of whatever else there is, which may move.

import * as T from 'three'

/** Those whose shadows are kept, and the leaves (stage.ts has its own layers under these). */
const STILL_LAYER = 8
const LEAF_LAYER = 9
/** The leaves' shadows follow them so often (s). */
const LEAVES_EVERY_S = 1 / 12

type Render = T.WebGLRenderer['shadowMap']['render']

/** A map as three makes one, but for its colours, which nothing looks at: a byte in place of four. */
function mapOf(size: number, isRead: boolean) {
  const map = new T.WebGLRenderTarget(size, size, { format: T.RedFormat, depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType) })
  const depth = map.depthTexture!
  depth.format = T.DepthFormat
  if (isRead) (depth.compareFunction = T.LessEqualCompare), (depth.minFilter = depth.magFilter = T.LinearFilter)
  return map
}

export class KeptShadows {
  private still = new Set<T.Object3D>()
  private leaves = new Set<T.Object3D>()
  private maps: { size: number; still: T.WebGLRenderTarget; leafy: T.WebGLRenderTarget; now: T.WebGLRenderTarget } | null = null
  private isStale = true
  private sunk = ''
  private leafS = 0
  /** Where the sun shone from when they were drawn. */
  private drawn = new T.Matrix4()
  private asks = new T.Matrix4()
  private own: Render

  constructor(
    private gl: T.WebGLRenderer,
    private scene: T.Scene,
    private sun: T.DirectionalLight,
  ) {
    this.own = gl.shadowMap.render
    gl.shadowMap.render = (lights, scene, camera) => (scene === this.scene ? this.render(lights, scene, camera) : this.own.call(gl.shadowMap, lights, scene, camera))
  }

  /** Something that stands still, or leaves, from now on. (They cast no shadow of their own but as they are drawn here.) */
  add(o: T.Object3D, isLeaves = false) {
    o.castShadow = false
    o.layers.enable(isLeaves ? LEAF_LAYER : STILL_LAYER)
    ;(isLeaves ? this.leaves : this.still).add(o)
  }
  remove(o: T.Object3D) {
    this.still.delete(o)
    this.leaves.delete(o)
  }
  /** What stands still is not as it was. */
  touch() {
    this.isStale = true
  }
  /** Something that stands still has come. (Nothing is done for what is nowhere near.) */
  came(o: T.Mesh) {
    if (this.sun.shadow.getFrustum().intersectsObject(o)) this.isStale = true
  }
  /** `dt` s on: the leaves have moved; `sunk`: how far what is on the roofs has sunk (veil.ts). */
  move(dt: number, sunk: string) {
    this.leafS -= dt
    if (sunk !== this.sunk) (this.sunk = sunk), (this.isStale = true)
  }

  private render(...[lights, scene, camera]: Parameters<Render>) {
    const { shadowMap } = this.gl
    if (!shadowMap.autoUpdate && !shadowMap.needsUpdate) return
    const { shadow } = this.sun
    const size = shadow.mapSize.x
    if (this.maps?.size !== size || shadow.map !== this.maps.now) {
      this.forget()
      this.maps = { size, still: mapOf(size, false), leafy: mapOf(size, false), now: mapOf(size, true) }
      this.isStale = true
    }
    const { still, leafy, now } = this.maps
    shadow.updateMatrices(this.sun)
    this.asks.multiplyMatrices(shadow.camera.projectionMatrix, shadow.camera.matrixWorldInverse)
    if (!this.asks.equals(this.drawn)) this.isStale = true
    const was = shadowMap.autoUpdate
    const draw = (map: T.WebGLRenderTarget, over: T.WebGLRenderTarget | null, layer: number | null, casting: Iterable<T.Object3D>) => {
      shadow.map = map
      shadowMap.autoUpdate = true
      if (layer === null) shadow.camera.layers.set(0)
      else shadow.camera.layers.set(layer)
      for (const o of casting) o.castShadow = true
      const { clear } = this.gl
      if (over) this.gl.clear = () => this.copy(over, map)
      this.own.call(shadowMap, lights, scene, camera)
      this.gl.clear = clear
      for (const o of casting) o.castShadow = false
    }
    if (this.isStale) draw(still, null, STILL_LAYER, this.still)
    if (this.isStale || this.leafS <= 0) draw(leafy, still, LEAF_LAYER, this.leaves), (this.leafS = LEAVES_EVERY_S)
    this.drawn.copy(this.asks)
    this.isStale = false
    draw(now, leafy, null, [])
    shadowMap.autoUpdate = was
  }
  /** One map's depths into another, that is being drawn to. */
  private copy(from: T.WebGLRenderTarget, to: T.WebGLRenderTarget) {
    const gl = this.gl.getContext() as WebGL2RenderingContext
    const bufferOf = (map: T.WebGLRenderTarget) => (this.gl.properties.get(map) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, bufferOf(from))
    gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, bufferOf(to))
  }
  /** They are to be drawn anew, as large as is now asked for. */
  forget() {
    const { shadow } = this.sun
    if (shadow.map && shadow.map !== this.maps?.now) shadow.map.dispose()
    for (const map of this.maps ? [this.maps.still, this.maps.leafy, this.maps.now] : []) map.depthTexture?.dispose(), map.dispose()
    this.maps = shadow.map = null
    this.isStale = true
  }
}
