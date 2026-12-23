// A mirror in a room: what is before it, seen from where the camera would be behind its glass, drawn each frame it is in
// the picture and the player is by it. The camera has no perspective and moves by whole pixels, so what a mirror shows
// is drawn in the very pixels it covers, turned over: nothing in it is stretched or shimmers. As the walls inside a room
// are cut low to see over, a mirror stands out of them only while the player is on its side, and seen from there.
//
// The camera looks down on the room, and an upright mirror would show it no more than the floor: it leans back, as those
// over a basin may, and who stands at it is seen from about their own height.

import * as T from 'three'

import { Builder } from './model'
import type { Side } from './rooms'

/** Where a mirror hangs, from the room's corner: the middle of its lower edge, the way it faces, how large its glass is, and how far it leans back (rad); and the part of the floor it is there for. */
export type MirrorPlan = { x: number; y: number; z: number; faces: Side; w: number; h: number; lean: number; by: { x: number; z: number; w: number; d: number } }

const FACES: Record<Side, number> = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 }
const FRAME = '#76533a'
const FRAME_BACK = '#5f4029'
const FRAME_W = 0.05
const FRAME_T = 0.05
/** What is farther before it than this is not seen in it (m). */
const REACH = 24
/** Nor what is nearer than this: its own glass. */
const GLASS_T = 0.004
/** Seen so far from the side (the cosine), it shows nothing any more. */
const ASIDE = 0.12
/** How soon it is there, and gone (1/s). */
const COME_K = 14
/** How soon steam mists it over, and how slowly it is clear again (1/s). */
const MIST_K = 0.7
const CLEAR_K = 0.12

/** The picture's own ink lines (stage.ts), in what is seen in the glass. */
const GLASS = /* glsl */ `
uniform sampler2D seen, seenZ;
uniform ivec2 corner;
uniform float far, opacity, mist;
ivec2 at;
float d(ivec2 o) { return texelFetch(seenZ, clamp(at + o, ivec2(0), textureSize(seenZ, 0) - 1), 0).r * far; }
void main() {
  at = ivec2(corner.x - int(gl_FragCoord.x), int(gl_FragCoord.y) - corner.y);
  vec3 c = texelFetch(seen, at, 0).rgb;
  float here = d(ivec2(0)), l = d(ivec2(-1, 0)), r = d(ivec2(1, 0)), over = d(ivec2(0, 1)), under = d(ivec2(0, -1));
  if (max(max(l, r), over) - here > .8 && max(l + r, over + under) - 2. * here > 1.1) c *= .55;
  c = c * vec3(.84, .91, .93) + vec3(.012, .017, .019);
  // Misted over, thinner here and there.
  vec2 p = vec2(at) * .11;
  float thin = .5 + .25 * sin(p.x * 1.7 + 2. * sin(p.y * 1.3)) + .25 * sin(p.y * 2.3 + 1.5 * sin(p.x * .9 + 2.));
  gl_FragColor = vec4(mix(c, vec3(.5, .57, .58), mist * mix(.9, .62, thin)), opacity);
}`

/** The picture as the stage draws it: where its camera is and which ways it looks, how far it reaches to each side (units), and small pixels to a unit. */
export type View = { eye: T.Vector3; right: T.Vector3; up: T.Vector3; toCamera: T.Vector3; w: number; h: number; unit: number }

export class Mirror {
  readonly group = new T.Group()
  /** From what is seen in it to where it is seen from. */
  readonly toCamera = new T.Vector3()
  private target = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: new T.DepthTexture(2, 2, T.FloatType) })
  private camera = new T.OrthographicCamera()
  private glass: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  private normal = new T.Vector3()
  private corners: T.Vector3[]
  private there = 0
  private mist = 0

  /** (`frame`: a material of its own, that can be seen through.) */
  constructor(
    private plan: MirrorPlan,
    private frame: T.Material,
  ) {
    const { w, h } = plan
    const b = new Builder(3)
    b.box(w + FRAME_W * 2, h + FRAME_W * 2, 0.02, FRAME_BACK, 0, -FRAME_W, -0.012, 0, 0)
    for (const y of [-FRAME_W, h]) b.box(w + FRAME_W * 2, FRAME_W, FRAME_T, FRAME, 0, y, 0, 0, 0)
    for (const i of [-1, 1]) b.box(FRAME_W, h, FRAME_T, FRAME, (i * (w + FRAME_W)) / 2, 0, 0, 0, 0)
    // What holds it off the wall.
    for (const i of [-1, 1]) b.box(0.05, 0.05, Math.sin(plan.lean) * h, FRAME_BACK, i * w * 0.36, 0.02, (-Math.sin(plan.lean) * h) / 2 - 0.02, 0, 0)
    const back = new T.Mesh(b.geometry(), frame)
    back.receiveShadow = true
    this.glass = new T.Mesh(new T.PlaneGeometry(w, h).translate(0, h / 2, 0), new T.ShaderMaterial({ uniforms: { seen: { value: this.target.texture }, seenZ: { value: this.target.depthTexture }, corner: { value: new T.Vector2() }, far: { value: REACH }, opacity: { value: 0 }, mist: { value: 0 } }, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: GLASS, transparent: true }))
    this.group.add(back, this.glass)
    this.group.position.set(plan.x, plan.y, plan.z)
    this.group.rotation.set(-plan.lean, FACES[plan.faces], 0, 'YXZ')
    this.group.updateMatrixWorld()
    this.group.visible = false
    this.normal.set(0, 0, 1).transformDirection(this.group.matrixWorld)
    this.corners = [-1, 1].flatMap((i) => [0, h].map((y) => new T.Vector3((i * w) / 2, y, 0).applyMatrix4(this.group.matrixWorld)))
    this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false
  }

  /** On by `dt` s, for a player who is there, with so much steam (0 to 1) about: whether it is in the picture, and to be drawn (`draw`). */
  turn(dt: number, view: View, player: { x: number; z: number } | null, steam = 0) {
    this.mist += (steam > this.mist ? (steam - this.mist) * MIST_K : -this.mist * CLEAR_K) * dt
    this.glass.material.uniforms.mist.value = this.mist
    const { by } = this.plan
    const isBy = !!player && player.x > by.x && player.x < by.x + by.w && player.z > by.z && player.z < by.z + by.d
    const facing = this.normal.dot(view.toCamera)
    const to = isBy && facing > ASIDE ? 1 : 0
    this.there += (to - this.there) * (1 - Math.exp(-dt * COME_K))
    if (Math.abs(to - this.there) < 0.01) this.there = to
    this.group.visible = this.there > 0
    this.frame.opacity = this.glass.material.uniforms.opacity.value = this.there
    // (Nearly come, it hides what is behind it as anything does.)
    this.frame.depthWrite = this.glass.material.depthWrite = this.there > 0.5
    return this.group.visible && facing > 0.01 && this.aim(view, facing)
  }

  /** Its camera behind it, over the pixels of the picture its glass covers; false: there are none. */
  private aim({ eye, right, up, toCamera, w, h, unit }: View, facing: number) {
    const { normal, camera } = this
    const at = this.corners.map((p) => p.clone().sub(eye))
    const [u, v] = [at.map((p) => (p.dot(right) + w) * unit), at.map((p) => (p.dot(up) + h) * unit)]
    const within = (k: number, most: number) => Math.min(Math.round(most), Math.max(0, k))
    const [u0, u1] = [within(Math.floor(Math.min(...u)) - 1, w * 2 * unit), within(Math.ceil(Math.max(...u)) + 1, w * 2 * unit)]
    const [v0, v1] = [within(Math.floor(Math.min(...v)) - 1, h * 2 * unit), within(Math.ceil(Math.max(...v)) + 1, h * 2 * unit)]
    const [W, H] = [u1 - u0, v1 - v0]
    if (W < 1 || H < 1) return false
    if (W > this.target.width || H > this.target.height) this.target.setSize(Math.max(W, this.target.width), Math.max(H, this.target.height))
    this.target.viewport.set(0, 0, W, H)
    this.target.scissor.set(0, 0, W, H)

    // Turned over: what was at the right is at the left.
    this.toCamera.copy(toCamera).reflect(normal)
    const [x, y] = [right.clone().reflect(normal).negate(), up.clone().reflect(normal)]
    const far = 2 * eye.clone().sub(this.group.position).dot(normal)
    camera.matrixWorld.makeBasis(x, y, this.toCamera).setPosition(eye.clone().addScaledVector(normal, -far))
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
    camera.projectionMatrix.makeOrthographic(w - u1 / unit, w - u0 / unit, v1 / unit - h, v0 / unit - h, 0, 1)
    // How deep a thing is, is how far before the glass: nothing behind it is seen.
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(normal, this.group.position).applyMatrix4(camera.matrixWorldInverse)
    const m = camera.projectionMatrix.elements
    const k = 2 / REACH
    ;[m[2], m[6], m[10], m[14]] = [plane.normal.x * k, plane.normal.y * k, plane.normal.z * k, (plane.constant - GLASS_T) * k - 1]
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    const { corner, far: reach } = this.glass.material.uniforms
    corner.value.set(u1 - 1, v0)
    // (Along the line of sight.)
    reach.value = REACH / facing
    return true
  }

  /** What is before it, into its glass. */
  draw(gl: T.WebGLRenderer, scene: T.Scene) {
    this.group.visible = false
    gl.setRenderTarget(this.target)
    gl.render(scene, this.camera)
    this.group.visible = true
  }

  end() {
    this.group.traverse((o) => o instanceof T.Mesh && o.geometry.dispose())
    this.glass.material.dispose()
    this.frame.dispose()
    this.target.dispose()
  }
}
