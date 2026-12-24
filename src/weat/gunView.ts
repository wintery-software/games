// A weapon as the game draws it (gearModel.ts), to be turned about by hand, on Weat's admin page (WeatAdminGuns.tsx). Drawn
// only as it is turned, or changed.

import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import type { GearKind } from './gear'
import { gearModel } from './gearModel'
import { pictureScene } from './pictureScene'

const FOV_DEG = 14
/** Where it is first seen from: its side, a little before it and over it. */
const FIRST_VIEW = new T.Vector3(0.45, 0.35, 1).normalize()
const ACROSS = new T.Vector3(0, 1, 0).cross(FIRST_VIEW).normalize()
const UPWARD = FIRST_VIEW.clone().cross(ACROSS)
/** Room left round it. */
const ROOM = 1.08
/** How much nearer, and farther, than where it is seen whole. */
const NEAREST = 0.3
const FARTHEST = 1.5
const DPR_MAX = 2

export class GunView {
  private gl = new T.WebGLRenderer({ antialias: true, alpha: true })
  private camera = new T.PerspectiveCamera(FOV_DEG, 1, 0.01, 50)
  private controls = new OrbitControls(this.camera, this.gl.domElement)
  private material = new T.MeshLambertMaterial({ vertexColors: true })
  private mesh = new T.Mesh(new T.BufferGeometry(), this.material)
  private scene = pictureScene(this.mesh)
  private size = new T.Vector3()
  private sized: ResizeObserver
  private frame = 0

  constructor(private box: HTMLElement) {
    // (In the hand its barrel is up and its sights are to the back: here it lies along the picture, its sights up.)
    this.mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0, 0, -1), new T.Vector3(1, 0, 0), new T.Vector3(0, -1, 0)))
    this.gl.setPixelRatio(Math.min(devicePixelRatio, DPR_MAX))
    this.gl.domElement.className = 'absolute inset-0 !size-full cursor-grab active:cursor-grabbing'
    box.append(this.gl.domElement)
    this.controls.enableDamping = true
    this.controls.enablePan = false
    this.controls.addEventListener('change', this.ask)
    // (The wheel scrolls the page, as anywhere on it; a pinch, or Ctrl with the wheel, comes nearer.)
    box.addEventListener('wheel', this.onWheel, { capture: true, passive: true })
    this.sized = new ResizeObserver(() => this.fit())
    this.sized.observe(box)
  }

  show(kind: GearKind) {
    this.mesh.geometry.dispose()
    this.mesh.geometry = gearModel(kind)
    this.mesh.updateMatrixWorld()
    const about = new T.Box3().setFromObject(this.mesh, true)
    about.getSize(this.size)
    // (Turned about its own middle.)
    this.controls.target.copy(about.getCenter(new T.Vector3()))
    this.camera.position.copy(this.controls.target).add(FIRST_VIEW)
    this.fit(true)
  }

  /** As large as the box; the gun whole in it, if it is `isWhole` that is asked, or as near as it was. */
  private fit(isWhole = false) {
    const { clientWidth: w, clientHeight: h } = this.box
    if (!w || !h || !this.size.x) return
    this.gl.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const up = Math.tan(T.MathUtils.degToRad(FOV_DEG / 2))
    // (From where it is first seen every corner of the box about it is in the picture.)
    let whole = 0
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        for (const z of [-1, 1]) {
          const corner = new T.Vector3(x, y, z).multiply(this.size).divideScalar(2)
          whole = Math.max(whole, corner.dot(FIRST_VIEW) + ROOM * Math.max(Math.abs(corner.dot(ACROSS)) / (up * this.camera.aspect), Math.abs(corner.dot(UPWARD)) / up))
        }
    const { minDistance, target } = this.controls
    const far = this.camera.position.distanceTo(target)
    const nearness = isWhole || !minDistance ? 1 : (far * NEAREST) / minDistance
    this.controls.minDistance = whole * NEAREST
    this.controls.maxDistance = whole * FARTHEST
    this.camera.position.sub(target).setLength(whole * nearness).add(target)
    this.controls.update()
    this.ask()
  }

  private onWheel = (e: WheelEvent) => void (e.ctrlKey || e.stopPropagation())
  private ask = () => void (this.frame ||= requestAnimationFrame(this.draw))
  private draw = () => {
    this.frame = 0
    // (Still on its way, it asks for the next.)
    this.controls.update()
    this.gl.render(this.scene, this.camera)
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.sized.disconnect()
    this.box.removeEventListener('wheel', this.onWheel, { capture: true })
    this.controls.dispose()
    this.mesh.geometry.dispose()
    this.material.dispose()
    this.gl.dispose()
    // (A page has few of these: given back now, not whenever it is swept up.)
    this.gl.forceContextLoss()
    this.gl.domElement.remove()
  }
}
