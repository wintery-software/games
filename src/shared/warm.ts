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

/** A renderer as the games make it: no waiting on each shader's error log outside development. */
export function quiet(gl: THREE.WebGLRenderer) {
  gl.debug.checkShaderErrors = import.meta.env.DEV
  return gl
}
