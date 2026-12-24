// Pictures of things by themselves, taken with a renderer of the page's (stage.ts, for the hotbar and the bag), or one of
// its own where there is no world (the admin page).

import * as T from 'three'

import { carParts } from './carModel'
import { loadSkins, paintSkins } from './carPaint'
import { type CarKind, KIND_OF } from './cars'
import { RollingWheels } from './carWheels'
import { GEAR, type GearKind } from './gear'
import { gearModel, isLong } from './gearModel'
import { pictureScene } from './pictureScene'

/** What a picture is taken of: its middle, and half the height of what is seen. */
export type Sitter = { mesh: T.Object3D; middle: T.Vector3; r: number }
const RAISED = Math.PI / 6
/** From an item to where its own picture is taken from. */
const ITEM_VIEW = new T.Vector3(Math.cos(RAISED) * Math.SQRT1_2, Math.sin(RAISED), Math.cos(RAISED) * Math.SQRT1_2)
/** A thing's picture is so large (px); so many are taken side by side. */
const PICTURE_PX = 44
const PICTURES_ACROSS = 16

/** What a picture of a thing by itself is drawn on. */
export const pictureTarget = (w: number, h: number) => new T.WebGLRenderTarget(w, h, { type: T.UnsignedByteType, colorSpace: T.SRGBColorSpace })

/** What is carried (`mesh`), as it is pictured: a weapon across it, from the lower left. */
export function posed(kind: GearKind, mesh: T.Mesh): Sitter {
  // (Its flat side to the eye, a gun's sights up, then leaning in the picture's own plane.)
  const turn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), GEAR[kind].is === 'gun' ? (Math.PI * 3) / 4 : isLong(kind) ? -Math.PI / 4 : Math.PI / 8)
  if (isLong(kind)) turn.premultiply(new T.Quaternion().setFromAxisAngle(ITEM_VIEW, -Math.PI / 4))
  mesh.quaternion.copy(turn)
  mesh.updateMatrixWorld()
  const box = new T.Box3().setFromObject(mesh, true)
  const size = box.getSize(new T.Vector3())
  return { mesh, middle: box.getCenter(new T.Vector3()), r: Math.max(0.17, Math.max(Math.hypot(size.x, size.z) * 0.72, size.y) * 0.56) }
}

/** All at once: each read back from the graphics card by itself would hold up a frame. */
export function imagesOf(gl: T.WebGLRenderer, sitters: Sitter[], w: number, h: number, view: T.Vector3) {
  const [across, down] = [Math.min(sitters.length, PICTURES_ACROSS), Math.ceil(sitters.length / PICTURES_ACROSS)]
  const target = pictureTarget(across * w, down * h)
  const scene = pictureScene()
  const clear = gl.getClearColor(new T.Color())
  const alpha = gl.getClearAlpha()
  gl.setClearColor('#000000', 0)
  target.scissorTest = true
  const cornerAt = (i: number) => [(i % PICTURES_ACROSS) * w, Math.floor(i / PICTURES_ACROSS) * h] as const
  sitters.forEach(({ mesh, middle, r }, i) => {
    const camera = new T.OrthographicCamera((-r * w) / h, (r * w) / h, r, -r, 0.1, 20)
    camera.position.copy(middle).addScaledVector(view, 8)
    camera.lookAt(middle)
    target.viewport.set(...cornerAt(i), w, h)
    target.scissor.set(...cornerAt(i), w, h)
    gl.setRenderTarget(target)
    scene.add(mesh)
    gl.render(scene, camera)
    scene.remove(mesh)
  })
  const data = new Uint8Array(target.width * target.height * 4)
  gl.readRenderTargetPixels(target, 0, 0, target.width, target.height, data)
  gl.setRenderTarget(null)
  gl.setClearColor(clear, alpha)
  target.dispose()
  return sitters.map((_, i) => {
    const [x0, y0] = cornerAt(i)
    const image = new ImageData(w, h)
    // (Read from the foot up.)
    for (let y = 0; y < h; y++) {
      const from = ((y0 + h - 1 - y) * target.width + x0) * 4
      image.data.set(data.subarray(from, from + w * 4), y * w * 4)
    }
    return image
  })
}
/** The same, each as an address. */
export function picturesOf(gl: T.WebGLRenderer, sitters: Sitter[], w = PICTURE_PX, h = w, view = ITEM_VIEW) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!
  return imagesOf(gl, sitters, w, h, view).map((image) => (g.putImageData(image, 0, 0), c.toDataURL()))
}

let own: { gl: T.WebGLRenderer; material: T.Material } | null = null
const ownRenderer = () => (own ??= { gl: new T.WebGLRenderer({ antialias: true, alpha: true }), material: new T.MeshLambertMaterial({ vertexColors: true }) })
/** Of things, where there is no world to take them in: with one renderer, kept for as long as the page is. */
export function gearPictures(kinds: readonly GearKind[]): string[] {
  const { gl, material } = ownRenderer()
  const sitters = kinds.map((kind) => posed(kind, new T.Mesh(gearModel(kind, true), material)))
  const all = picturesOf(gl, sitters, PICTURE_PX * 2)
  for (const { mesh } of sitters) (mesh as T.Mesh).geometry.dispose()
  return all
}

/** Each picture of a car (px), and how much of its length and width there is in half its height. */
const CAR_W_PX = 480
const CAR_H_PX = 320
const CAR_IN = 0.3
/** The same of kinds of cars, as good as new. */
export async function carPictures(kinds: readonly CarKind[]): Promise<string[]> {
  const { gl } = ownRenderer()
  const skins = { value: await loadSkins() }
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  material.onBeforeCompile = (s) => paintSkins(s, skins)
  const sitters = kinds.map((kind): Sitter => {
    const { body, lamps, wheels } = carParts(KIND_OF.indexOf(kind))
    const mesh = new T.Group().add(...[body, lamps, new RollingWheels(wheels).geometry].map((g) => new T.Mesh(g, material)))
    const box = new T.Box3().setFromObject(mesh, true)
    const size = box.getSize(new T.Vector3())
    return { mesh, middle: box.getCenter(new T.Vector3()), r: (size.x + size.z) * CAR_IN }
  })
  const all = picturesOf(gl, sitters, CAR_W_PX, CAR_H_PX)
  for (const { mesh } of sitters) mesh.traverse((o) => o instanceof T.Mesh && o.geometry.dispose())
  skins.value.dispose()
  material.dispose()
  return all
}
