import * as THREE from 'three'

/**
 * Compiles every shader `scene` (or a part of one, `of` it) needs to be drawn into `target`, in the background where the browser
 * can (its parallel compile): resolved once they are all ready.
 *
 * A shader is made for where it draws: into an off-screen picture (linear light) it is another shader
 * than onto the page (sRGB). Compiled for the wrong one, every shader is made again, one by one and
 * waited on, at the first frame.
 */
export function compileFor(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, target: THREE.WebGLRenderTarget | null, of: THREE.Scene | null = null) {
  const was = gl.getRenderTarget()
  gl.setRenderTarget(target)
  const ready = gl.compileAsync(scene, camera, of)
  gl.setRenderTarget(was)
  return ready
}

/** What every mesh is drawn with besides its own material: into the shadow maps, and for the occlusion. */
// (Three draws the far sides into a shadow map, for what shows its near ones.)
const SHADOW = new THREE.MeshDepthMaterial({ side: THREE.BackSide })
const NORMAL = new THREE.MeshNormalMaterial({ blending: THREE.NoBlending })

/** As compileFor, for a part `o` of `scene` that comes into it later, its shadow and its occlusion too: nothing of it made the first time it is seen. */
export async function compilePart(gl: THREE.WebGLRenderer, o: THREE.Object3D, camera: THREE.Camera, target: THREE.WebGLRenderTarget | null, scene: THREE.Scene) {
  const own = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()
  o.traverse((m) => m instanceof THREE.Mesh && own.set(m, m.material))
  const ready = [compileFor(gl, o, camera, target, scene)]
  // (As the shadow maps have it: with the material's own picture.)
  SHADOW.map = [...own.values()].flat().map((m) => (m as THREE.MeshStandardMaterial).map).find(Boolean) ?? null
  const fog = scene.fog
  for (const other of [SHADOW, NORMAL]) {
    for (const m of own.keys()) m.material = other
    // (No haze in a shadow map.)
    scene.fog = other === SHADOW ? null : fog
    ready.push(compileFor(gl, o, camera, target, scene))
  }
  SHADOW.map = null
  for (const [m, material] of own) m.material = material
  await Promise.all(ready)
}

/** A renderer as the games make it: no waiting on each shader's error log outside development. */
export function quiet(gl: THREE.WebGLRenderer) {
  gl.debug.checkShaderErrors = import.meta.env.DEV
  return gl
}
