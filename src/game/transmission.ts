// What a see-through thing (a MeshPhysicalMaterial with transmission: the card room's acrylic) shows
// through it is the scene's opaque things, drawn by three.js into a buffer of their own before the scene
// itself: everything opaque, drawn twice a picture. That buffer is the same as the scene's own once its
// opaque things are drawn (the same things, the same camera, the same multisampling and format), so here
// it is filled from that instead, as three.js would have filled it, and they are drawn once.
//
// Three.js's own pass is kept for a picture of a new size (and the first), and wherever this cannot be
// done just as it does it: then nothing here changes anything.

import * as THREE from 'three'

type Hook = THREE.Object3D['onBeforeRender']
/** What three.js keeps of a buffer or a texture on the graphics card (see WebGLTextures). */
type Kept = { __webglFramebuffer?: WebGLFramebuffer; __webglMultisampledFramebuffer?: WebGLFramebuffer; __webglTexture?: WebGLTexture }

/**
 * Has `gl` fill the transmission buffer for `scene`, drawn into `target` (multisampled), from `target`
 * itself once the opaque things are in it, rather than draw them a second time for it.
 */
export function shareTransmission(gl: THREE.WebGLRenderer, scene: THREE.Scene, target: THREE.WebGLRenderTarget) {
  const g = gl.getContext() as WebGL2RenderingContext
  /** Three.js's transmission buffer for the scene, as its own pass last set it. */
  let theirs: THREE.WebGLRenderTarget | null = null
  /** Within a drawing of the scene into `target` (not the occlusion's, nor another's). */
  let drawing = false
  /** This drawing fills the buffer here (three.js's pass left out), and whether it has yet. */
  let sharing = false
  let filled = false
  let reads = 0

  const render = gl.render.bind(gl)
  gl.render = (s, camera) => {
    drawing = s === scene && scene.overrideMaterial === null && gl.getRenderTarget() === target && !(camera as THREE.ArrayCamera).isArrayCamera
    sharing = drawing && ready()
    filled = false
    reads = 0
    try {
      render(s, camera)
    } finally {
      drawing = sharing = false
    }
  }

  // Three.js's own pass sets its buffer as the one drawn into: so it is found.
  const setRenderTarget = gl.setRenderTarget.bind(gl)
  gl.setRenderTarget = (rt, face, level) => {
    if (drawing && !sharing && rt && rt !== target && rt.samples > 0 && (rt.textures as THREE.Texture[]).length === 1 && (rt.textures as THREE.Texture[])[0].generateMipmaps) theirs = rt as THREE.WebGLRenderTarget
    setRenderTarget(rt, face, level)
  }

  // The scene's list of see-through things is read twice as it is drawn: first for three.js's pass, which
  // runs only if the list has something in it, then to draw them. Where the buffer is filled here, the
  // first reading finds nothing.
  const list = gl.renderLists.get(scene, 0) as unknown as { transmissive: THREE.RenderItem[] }
  const items = list.transmissive
  const none: THREE.RenderItem[] = []
  Object.defineProperty(list, 'transmissive', {
    get: () => {
      if (!sharing) return items
      if (reads++ === 0) return none
      // About to be drawn: each fills the buffer first, if it is the first one drawn (see fill).
      for (const it of items) hook(it.object)
      return items
    },
  })

  const hooked = new WeakSet<THREE.Object3D>()
  function hook(o: THREE.Object3D) {
    if (hooked.has(o)) return
    hooked.add(o)
    const was: Hook = o.onBeforeRender
    o.onBeforeRender = function (...a: Parameters<Hook>) {
      if (sharing && !filled) {
        filled = true
        fill()
      }
      return was.apply(this, a)
    }
  }

  const kept = (o: object) => gl.properties.get(o) as Kept


  /** Both buffers multisampled in a framebuffer of their own (not rendered to a texture by an extension), as fill takes them. */
  function resolvable() {
    return !!theirs && !!kept(target).__webglMultisampledFramebuffer && !!kept(theirs).__webglFramebuffer && theirs.samples === target.samples && theirs.texture.type === target.texture.type
  }

  /** The opaque things drawn so far into `target`, into three.js's buffer as its pass puts them there: resolved, then its mipmaps made. */
  function fill() {
    const t = theirs!
    const own = kept(target).__webglMultisampledFramebuffer!
    const state = gl.state
    state.bindFramebuffer(g.READ_FRAMEBUFFER, own)
    state.bindFramebuffer(g.DRAW_FRAMEBUFFER, kept(t).__webglFramebuffer!)
    g.blitFramebuffer(0, 0, t.width, t.height, 0, 0, t.width, t.height, g.COLOR_BUFFER_BIT, g.NEAREST)
    state.bindFramebuffer(g.READ_FRAMEBUFFER, null)
    // Back to drawing into the scene's own.
    state.bindFramebuffer(g.DRAW_FRAMEBUFFER, own)
    state.bindTexture(g.TEXTURE_2D, kept(t.texture).__webglTexture!)
    g.generateMipmap(g.TEXTURE_2D)
    state.unbindTexture()
  }

  /** Whether a drawing into `target` now would fill the buffer here (three.js's pass left out). */
  function ready() {
    return theirs !== null && theirs.width === target.width && theirs.height === target.height && gl.transmissionResolutionScale === 1 && resolvable()
  }

  return { ready }
}
