// A level won: its board broken up and swallowed by the black hole, worked out by Blender's rigid bodies and baked
// (vfx/anycube/breakup.py), a file a level (public/models/anycube): each column's top in a few pieces that fit together
// to the column's own shape, each bound to a node of its own, and the way each goes till it is in. One drawing a kind
// of stone, and nothing worked out but where along its way each piece is.

import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

import { bytes } from '@/layouts/files'

import { worldUV } from './textures'

/** When the first column comes loose after the win, how long after it the last does, and when all is in (s): as breakup.py has them. */
export const LOOSE_S = 0.15
export const TEARING_S = 0.7
export const ALL_IN_S = 2.25
/** How deep each column's top is broken up (mm). */
export const TORN_DEPTH = 200
/** A cracked column crumbling: how long its pieces are seen (s), and how deep it is broken up (mm). */
export const CRUMBLE_S = 1.2
export const CRUMBLE_DEPTH = 400

/** The places are baked in tenths of a mm. */
const BAKED_MM = 0.1

/** The kinds of stone, in the order of the files' materials. */
export const STONES = ['column', 'cracked', 'gate', 'quake', 'brittle'] as const

/** For a stone's material: a piece is never in more haze than it stood in, however far behind it is flung (the haze is there for the columns' feet). */
export const keepHaze = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.vertexShader = sh.vertexShader.replace(
    '#include <fog_vertex>',
    /* glsl */ `#include <fog_vertex>
    #if defined(USE_FOG) && defined(USE_SKINNING)
      vFogDepth = min(vFogDepth, -(modelViewMatrix * vec4(position * ${BAKED_MM}, 1.0)).z);
    #endif`,
  )
}

export class Breakup {
  private mixer: THREE.AnimationMixer
  private meshes: THREE.SkinnedMesh[] = []
  private columns = new Map<number, { node: THREE.Object3D; at: number }>()
  /** How far each column stood from where it was baked (mm): made up for, less and less, as its pieces go in. */
  private off = new Map<number, number>()

  constructor(
    readonly group: THREE.Group,
    private clip: THREE.AnimationClip,
    materials: THREE.Material[],
  ) {
    const scene = group
    this.mixer = new THREE.AnimationMixer(scene)
    const play = this.mixer.clipAction(clip)
    play.setLoop(THREE.LoopOnce, 1)
    play.clampWhenFinished = true
    play.play()
    scene.traverse((o) => {
      if (typeof o.userData.cell === 'number') this.columns.set(o.userData.cell, { node: o, at: o.userData.at })
      if (!(o instanceof THREE.SkinnedMesh)) return
      this.meshes.push(o)
      if (!o.geometry.attributes.uv) worldUV(o.geometry, new THREE.Vector3(), BAKED_MM)
      o.material = materials[STONES.indexOf((o.material as THREE.Material).name as (typeof STONES)[number])] ?? materials[0] ?? o.material
      o.castShadow = o.receiveShadow = true
      o.frustumCulled = false
    })
    this.hide()
  }

  /** When column `cell` comes loose (s after the win). */
  looseAt(cell: number) {
    return this.columns.get(cell)?.at ?? LOOSE_S
  }

  /** Another of it, its shapes shared, all of `stone`. */
  copy(stone: THREE.Material) {
    return new Breakup(clone(this.group) as THREE.Group, this.clip, STONES.map(() => stone))
  }

  /** Nothing of it seen. */
  hide() {
    this.group.visible = false
    for (const c of this.columns.values()) c.node.scale.setScalar(1e-4)
    this.off.clear()
  }

  /** Column `cell` comes loose, standing `off` mm higher than it was baked. */
  loose(cell: number, off: number) {
    const c = this.columns.get(cell)
    if (!c) return
    this.group.visible = true
    c.node.scale.setScalar(1)
    this.off.set(cell, off)
  }

  /** The pieces where they are `s` seconds after the win. */
  at(s: number) {
    this.mixer.setTime(s)
    for (const [cell, off] of this.off) {
      const c = this.columns.get(cell)!
      c.node.position.y = off * (1 - THREE.MathUtils.smoothstep(s - c.at, 0, 1))
    }
    // (That its shadows and shade be worked out again: see shared/post.ts.)
    for (const m of this.meshes) m.userData.version = s
  }

  /** Done with (a copy: its shapes are kept, they are the first one's). */
  leave() {
    this.mixer.stopAllAction()
    this.group.removeFromParent()
    for (const m of this.meshes) m.skeleton.dispose()
  }

  dispose() {
    this.leave()
    for (const m of this.meshes) m.geometry.dispose()
  }
}

const load = async (name: string, materials: THREE.Material[]) => {
  const file = await bytes(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/models/anycube/${name}.glb`)
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file, '')
  return new Breakup(gltf.scene, gltf.animations[0], materials)
}

/** Level `index`'s of the set baked into `folder` (anycube's: none), with the board's own stones (as STONES has them). */
export const loadBreakup = (folder: string, index: number, materials: THREE.Material[]) => load(`${folder ? `${folder}/` : ''}${index + 1}`, materials)

/**
 * What breaks up in the same way wherever it stands, to take copies of: a cell of a brittle column smashed, from +x on, its
 * foot's middle at the origin (`smash`); a cracked column crumbling away, its top's middle at the origin (`crumble`).
 */
export const loadPart = (name: 'smash' | 'crumble') => load(name, [])
