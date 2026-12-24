// The light a thing by itself is seen in: for its picture (stage.ts), and turned about on the admin page (gunView.ts).

import * as T from 'three'

export const FROM_ABOVE = new T.Vector3(-17, 42, 25).normalize()

export function pictureScene(...o: T.Object3D[]) {
  const scene = new T.Scene()
  const sun = new T.DirectionalLight('#ffe9c4', 3.2)
  sun.position.copy(FROM_ABOVE)
  scene.add(...o, sun, new T.HemisphereLight('#b9d2f2', '#b09a72', 1.6))
  return scene
}
