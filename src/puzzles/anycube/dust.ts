// Dust thrown up: fluids worked out in Blender (vfx/anycube/dust.py) and baked into pictures, 32 of
// each, as the game's view has them. Of dust the pictures hold how it takes light from each of six sides, and the game's own
// lights light it by them, its shadows on it too. Each is drawn in two halves, what is behind its middle and what is before
// it, each standing upright where it belongs: the cube in the middle of it hides the one, and is hidden by the other.

import * as THREE from 'three'

import { bytes } from '@/layouts/files'


/** The pictures: how many there are of each half, and how many across the sheet. */
const PICTURES = 32
const ACROSS = 8
/** The most of one kind at once. */
const MOST = 40

/** How long one that starts part of the way into its pictures takes to come in (s). */
const COMING_S = 0.22

/** Each kind: how long it lasts (s), how far into it it starts (s), what a picture takes in (mm, wide and high), how much higher its middle is than its place, and how far behind and before the middle its halves stand (mm); how near to what is behind it it thins away (mm), where nothing of it should end in a line. */
const KINDS = {
  puff: { s: 1, from: 0, wide: 260, high: 260, up: 0, behind: 60, before: 72, soft: 0 },
  burst: { s: 1.3, from: 0.07, wide: 440, high: 440, up: 75, behind: 0, before: 90, soft: 50 },
  crumble: { s: 1.6, from: 0, wide: 280, high: 560, up: -160, behind: 0, before: 72, soft: 50 },
} as const
export type DustKind = keyof typeof KINDS

/** One of them going: where, how big (1: as baked), how fast (1: as baked), how thick (1: as baked), the other way about, its colour, how far into it it starts, coming in little by little (s; 0: as its kind does, all at once), how old it is (s). */
type Cloud = { at: THREE.Vector3; size: number; pace: number; much: number; isMirrored: boolean; tint: THREE.Color; from: number; age: number }
export type CloudOptions = Partial<Pick<Cloud, 'size' | 'pace' | 'much' | 'isMirrored' | 'from'>> & { tint?: THREE.ColorRepresentation }

const CORNERS = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0])

async function sheet(name: string) {
  const file = new Blob([await bytes(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/textures/anycube/${name}.webp`)], { type: 'image/webp' })
  const t = new THREE.Texture(await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
  t.flipY = false
  t.generateMipmaps = false
  t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

/** How high all stands on the board, a cell a spot of a picture (mm), for dust to thin away before it. */
const GROUND_MOST = 32
export class Ground {
  readonly u = { uGround: { value: new THREE.DataTexture(new Float32Array(GROUND_MOST ** 2).fill(-1e4), GROUND_MOST, GROUND_MOST, THREE.RedFormat, THREE.FloatType) }, uBoard: { value: new THREE.Vector3(1, 1, 100) } }

  /** A board `w` by `d` of cells `cell` mm wide, its middle at the origin, each as high as `top` says. */
  set(w: number, d: number, cell: number, top: (cell: number) => number) {
    const data = this.u.uGround.value.image.data as Float32Array
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) data[z * GROUND_MOST + x] = top(z * w + x)
    this.u.uBoard.value.set(w, d, cell)
    this.u.uGround.value.needsUpdate = true
  }
}

/** The material of a kind: its pictures lit by the world's own lights. */
class CloudMaterial extends THREE.MeshStandardMaterial {
  u = { uA: { value: null as THREE.Texture | null }, uB: { value: null as THREE.Texture | null } }

  constructor(
    private kind: DustKind,
    private ground: Ground,
  ) {
    super({ roughness: 1, metalness: 0, transparent: true, depthWrite: false })
  }

  override customProgramCacheKey = () => `anycube-cloud-${this.kind}`

  override onBeforeCompile = (sh: THREE.WebGLProgramParametersWithUniforms) => {
    const k = KINDS[this.kind]
    Object.assign(sh.uniforms, this.u, this.ground.u)
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec4 aAt; // where, how big
        attribute vec4 aHow; // which picture, how much, 1 or -1 (the other way about), 0 behind or 1 before
        attribute vec3 aTint;
        varying vec4 vHow;
        varying vec2 vSpot;
        varying vec3 vTint;
        varying vec3 vPlace;`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        vHow = aHow;
        vTint = aTint;
        vSpot = vec2(position.x + 0.5, 0.5 - position.y);
        // Its picture faces the eye, yet each spot of it is where the line of sight meets the upright plane its half stands in.
        vec3 toRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 toUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 toEye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        float v = position.y * ${k.high.toFixed(1)} * aAt.w;
        float nearer = v * toEye.y / toUp.y + mix(${(-k.behind).toFixed(1)}, ${k.before.toFixed(1)}, aHow.w) * aAt.w / toUp.y;
        vec3 transformed = aAt.xyz + vec3(0.0, ${k.up.toFixed(1)} * aAt.w, 0.0) + toRight * position.x * aHow.z * ${k.wide.toFixed(1)} * aAt.w + toUp * v + toEye * nearer;
        vPlace = transformed;`,
      )
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec4 vHow;
        varying vec2 vSpot;
        varying vec3 vTint;
        varying vec3 vPlace;
        uniform sampler2D uGround;
        uniform vec3 uBoard;
        uniform sampler2D uA;
        uniform sampler2D uB;
        float highAt(vec2 cell) {
          if (any(lessThan(cell, vec2(0.0))) || any(greaterThanEqual(cell, uBoard.xy))) return -1e4;
          return texelFetch(uGround, ivec2(cell), 0).r;
        }
        // How far behind it, as the eye looks, the first thing of the board is (mm): a column's top, or its side, in the next few cells.
        float clearance() {
          vec3 go = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          vec3 p = vPlace;
          float far = 0.0;
          for (int i = 0; i < 3; i++) {
            vec2 g = p.xz / uBoard.z + uBoard.xy * 0.5;
            vec2 cell = floor(g - sign(go.xz) * 1e-4);
            float high = highAt(cell);
            if (p.y <= high) return far;
            float down = (p.y - high) / go.y;
            vec2 edge = (g - cell - step(go.xz, vec2(0.0))) * uBoard.z / go.xz;
            float out_ = min(edge.x, edge.y) + 0.05;
            if (down <= out_) return far + down;
            p -= go * out_;
            far += out_;
          }
          return 1e4;
        }
        // How it takes light: from the right, above and before; from the left, below and behind.
        vec3 fromA;
        vec3 fromB;
        vec2 placeOf(float n) {
          float i = n + vHow.w * ${PICTURES.toFixed(1)};
          return (vec2(mod(i, ${ACROSS.toFixed(1)}), floor(i / ${ACROSS.toFixed(1)})) + clamp(vSpot, 0.004, 0.996)) / vec2(${ACROSS.toFixed(1)}, ${((PICTURES * 2) / ACROSS).toFixed(1)});
        }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        float one = min(floor(vHow.x), ${(PICTURES - 1).toFixed(1)});
        float two = min(one + 1.0, ${(PICTURES - 1).toFixed(1)});
        float part = fract(vHow.x);
        vec4 a1 = texture2D(uA, placeOf(one));
        vec4 a2 = texture2D(uA, placeOf(two));
        float there = mix(a1.a, a2.a, part);
        if (there < 0.004) discard;
        // (Each by how much of it there is.)
        float w2 = part * a2.a / max(there, 1e-4);
        fromA = mix(a1.rgb * a1.rgb, a2.rgb * a2.rgb, w2);
        vec3 b1 = texture2D(uB, placeOf(one)).rgb;
        vec3 b2 = texture2D(uB, placeOf(two)).rgb;
        fromB = mix(b1 * b1, b2 * b2, w2);
        // (The other way about: what is its left is its right.)
        if (vHow.z < 0.0) {
          float r = fromA.r;
          fromA.r = fromB.r;
          fromB.r = r;
        }
        ${k.soft ? `there *= smoothstep(0.0, ${k.soft.toFixed(1)}, clearance());` : ''}
        // (Thicker or thinner, as so much more or less of it to see through.)
        diffuseColor = vec4(vTint, 1.0 - pow(1.0 - min(there, 0.995), vHow.y));`,
      )
    // (Up, whichever way about it is.)
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <lights_physical_pars_fragment>',
      /* glsl */ `#include <lights_physical_pars_fragment>
      // Light coming from l (as the eye has it: right, up, before), as much of it as the pictures have thrown on to the eye.
      float cloudBy(vec3 l) {
        return dot(mix(fromB, fromA, step(0.0, l)), l * l);
      }
      void RE_Direct_Cloud(const in IncidentLight light, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cc, const in PhysicalMaterial m, inout ReflectedLight r) {
        r.directDiffuse += light.color * RECIPROCAL_PI * vTint * cloudBy(light.direction);
      }
      #if NUM_RECT_AREA_LIGHTS > 0
      void RE_Direct_RectArea_Cloud(const in RectAreaLight light, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cc, const in PhysicalMaterial m, inout ReflectedLight r) {
        vec3 c[4];
        c[0] = light.position + light.halfWidth - light.halfHeight;
        c[1] = light.position - light.halfWidth - light.halfHeight;
        c[2] = light.position - light.halfWidth + light.halfHeight;
        c[3] = light.position + light.halfWidth + light.halfHeight;
        r.directDiffuse += light.color * vTint * (LTC_Evaluate(n, v, p, mat3(1.0), c) * cloudBy(n) + LTC_Evaluate(-n, v, p, mat3(1.0), c) * cloudBy(-n));
      }
      #undef RE_Direct_RectArea
      #define RE_Direct_RectArea RE_Direct_RectArea_Cloud
      #endif
      // (From all round: as much as from all six sides together.)
      void RE_IndirectDiffuse_Cloud(const in vec3 irradiance, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cc, const in PhysicalMaterial m, inout ReflectedLight r) {
        r.indirectDiffuse += irradiance * RECIPROCAL_PI * vTint * dot(fromA + fromB, vec3(0.6));
      }
      void RE_IndirectSpecular_Cloud(const in vec3 radiance, const in vec3 irradiance, const in vec3 ccRadiance, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cc, const in PhysicalMaterial m, inout ReflectedLight r) {
        r.indirectDiffuse += irradiance * vTint * dot(fromA + fromB, vec3(0.6));
      }
      #undef RE_Direct
      #undef RE_IndirectDiffuse
      #undef RE_IndirectSpecular
      #define RE_Direct RE_Direct_Cloud
      #define RE_IndirectDiffuse RE_IndirectDiffuse_Cloud
      #define RE_IndirectSpecular RE_IndirectSpecular_Cloud`,
    )
  }
}

/** All of one kind there are, drawn in one go. */
class Clouds {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, CloudMaterial>
  private list: Cloud[] = []
  private at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2 * 4), 4)
  private how = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2 * 4), 4)
  private tint = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2 * 3), 3)
  private loading: Promise<void> | null = null

  constructor(
    readonly kind: DustKind,
    private gl: THREE.WebGLRenderer,
    ground: Ground,
  ) {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(CORNERS, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3))
    g.setIndex([0, 1, 2, 2, 1, 3])
    for (const a of [this.at, this.how, this.tint]) a.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aAt', this.at)
    g.setAttribute('aHow', this.how)
    g.setAttribute('aTint', this.tint)
    g.instanceCount = 0
    const m = new CloudMaterial(kind, ground)
    // (The other way about, its picture is seen from behind.)
    m.side = THREE.DoubleSide
    m.forceSinglePass = true
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.userData.isOutsideShading = true
  }

  /** Its pictures fetched, once, to be there when it is wanted. */
  ready() {
    this.loading ??= Promise.all([sheet(`${this.kind}-a`), sheet(`${this.kind}-b`)]).then(([a, b]) => {
      for (const t of [a, b]) this.gl.initTexture(t)
      const { u } = this.mesh.material
      u.uA.value = a
      u.uB.value = b
    })
    // (Not got: asked for again the next time it is wanted.)
    this.loading.catch(() => (this.loading = null))
    return this.loading
  }

  add(at: THREE.Vector3, { size = 1, pace = 1, much = 1, isMirrored = Math.random() < 0.5, tint = '#ffffff', from = 0 }: CloudOptions) {
    if (!this.mesh.material.u.uA.value || this.list.length >= MOST) return
    this.list.push({ at: at.clone(), size, pace, much, isMirrored, tint: new THREE.Color(tint), from, age: (from || KINDS[this.kind].from) / pace })
  }

  get isGoing() {
    return this.list.length > 0
  }

  clear() {
    this.list = []
    this.mesh.visible = false
  }

  step(dt: number) {
    if (!this.list.length) return
    const { s } = KINDS[this.kind]
    const n = this.list.length
    this.list.forEach((c, i) => {
      const k = (c.age * c.pace) / s
      // (Thin air at its end, whatever is left of it.)
      const much = c.much * (1 - THREE.MathUtils.smoothstep(k, 0.45, 1)) * (c.from ? THREE.MathUtils.smoothstep(c.age - c.from / c.pace, 0, COMING_S) : 1)
      c.age += dt
      for (const half of [0, 1]) {
        const to = i + half * n
        this.at.setXYZW(to, c.at.x, c.at.y, c.at.z, c.size)
        this.how.setXYZW(to, Math.min(k, 1) * (PICTURES - 1), much, c.isMirrored ? -1 : 1, half)
        this.tint.setXYZ(to, c.tint.r, c.tint.g, c.tint.b)
      }
    })
    this.mesh.geometry.instanceCount = n * 2
    this.mesh.visible = true
    for (const a of [this.at, this.how, this.tint]) a.needsUpdate = true
    this.list = this.list.filter((c) => c.age * c.pace < s)
    if (!this.list.length) this.mesh.visible = false
  }

  dispose() {
    const { uA, uB } = this.mesh.material.u
    uA.value?.dispose()
    uB.value?.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

/** All the dust of a scene. */
export class Dust {
  private kinds = new Map<DustKind, Clouds>()
  readonly ground = new Ground()

  constructor(
    private scene: THREE.Scene,
    private gl: THREE.WebGLRenderer,
  ) {}

  private of(kind: DustKind) {
    let c = this.kinds.get(kind)
    if (!c) {
      c = new Clouds(kind, this.gl, this.ground)
      this.kinds.set(kind, c)
      this.scene.add(c.mesh)
    }
    return c
  }

  /** `kinds` fetched, to be there when they are wanted; what each is drawn as, for its shaders to be made meanwhile. */
  async ready(kinds: DustKind[]) {
    await Promise.all(kinds.map((k) => this.of(k).ready()))
    return kinds.map((k) => this.of(k).mesh)
  }

  /** One of `kind` begun, round `at` (none, if its pictures are not there yet). */
  add(kind: DustKind, at: THREE.Vector3, how: CloudOptions = {}) {
    this.of(kind).add(at, how)
  }

  /** Whether any of it is there. */
  get isGoing() {
    return [...this.kinds.values()].some((c) => c.isGoing)
  }

  step(dt: number) {
    for (const c of this.kinds.values()) c.step(dt)
  }

  clear() {
    for (const c of this.kinds.values()) c.clear()
  }

  dispose() {
    this.ground.u.uGround.value.dispose()
    for (const c of this.kinds.values()) c.dispose()
  }
}
