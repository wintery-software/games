// What the cars are painted with: pictures of the finely made ones (carFine.ts), taken beforehand from their left, from
// above, from before and from behind (scripts/weat-car-skins.mjs bakes them into carSkins.png), and laid on the few
// shapes of those that are drawn (carBody.ts). In them are colours only, never light: that falls on the shapes.
//
// The upper half of the file is what is not painted; the lower, how much of each point is, which takes its car's own colour.

import type { CarDesign } from './carDesigns'
import type { SkinState } from './carFine'
import type { Corner } from './carShapes'

/** Pixels to a metre. */
export const SKIN_PX = 32
/** A design's pictures in one state, in a square; the designs are side by side, the states under one another. */
export const TILE_PX = 192
export const STATE_AT: Record<SkinState, number> = { whole: 0, cracked: 1, broken: 2, burnt: 3, open: 4, burntOpen: 5 }
export const STATE_COUNT = 6

export const VIEWS = ['left', 'top', 'front', 'back', 'wheel', 'rim'] as const
export type SkinView = (typeof VIEWS)[number]
/** Where each lies in its square, how large it is (px), and what is at its first corner (m); a wheel's are from its middle. */
export const ISLANDS: Record<SkinView, { x: number; y: number; w: number; h: number; from: readonly [across: number, down: number] }> = {
  left: { x: 4, y: 4, w: 160, h: 56, from: [-2.5, 1.75] },
  top: { x: 4, y: 64, w: 160, h: 64, from: [-2.5, 1] },
  front: { x: 4, y: 132, w: 64, h: 56, from: [-1, 1.75] },
  back: { x: 72, y: 132, w: 64, h: 56, from: [-1, 1.75] },
  wheel: { x: 140, y: 132, w: 24, h: 24, from: [-0.375, 0.375] },
  rim: { x: 140, y: 160, w: 24, h: 24, from: [-0.375, 0.375] },
}
/** A point of a car as a picture shows it: across it and up (m). */
export const seenFrom = (view: SkinView, [x, y, z]: Corner): readonly [number, number] => (view === 'top' ? [z, x] : view === 'front' || view === 'back' ? [x, y] : [z, y])
/** Which picture shows best what faces so. */
export const viewOf = ([x, y, z]: Corner): SkinView => {
  const [ax, ay, az] = [Math.abs(x), y, Math.abs(z)]
  return ay >= ax && ay >= az ? 'top' : ax >= az ? 'left' : z > 0 ? 'front' : 'back'
}

export type Skin = { at: number; many: number }
/** Where in the file a point is (0 to 1). */
export function skinAt({ at, many }: Skin, state: SkinState, view: SkinView, p: Corner): readonly [number, number] {
  const { x, y, w, h, from } = ISLANDS[view]
  const [across, up] = seenFrom(view, p)
  const within = (v: number, most: number) => Math.max(0.5, Math.min(most - 0.5, v))
  return [(at * TILE_PX + x + within((across - from[0]) * SKIN_PX, w)) / (many * TILE_PX), (STATE_AT[state] * TILE_PX + y + within((from[1] - up) * SKIN_PX, h)) / (STATE_COUNT * TILE_PX)]
}
export const skinOf = (designs: readonly CarDesign[], d: CarDesign): Skin => ({ at: designs.indexOf(d), many: designs.length })

/** In a material's shaders: `aSkin`, where in the pictures a point is, or 0 for what has none. */
export const SKIN_VERTEX = 'attribute vec2 aSkin;\nvarying vec2 vSkin;'
export const SKIN_PARS = /* glsl */ `
varying vec2 vSkin;
uniform sampler2D skins;
vec3 skinned(vec3 paint) {
  // (A little blurred where many of its points are one of the screen's; never so much that one picture runs into the next.)
  vec2 px = vSkin * vec2(textureSize(skins, 0)) * vec2(1., .5);
  vec2 dx = dFdx(px), dy = dFdy(px);
  if (vSkin.x <= 0.) return paint;
  float lod = clamp(.5 * log2(max(dot(dx, dx), dot(dy, dy))), 0., 2.);
  vec2 at = vSkin * vec2(1., .5);
  vec3 own = pow(textureLod(skins, at, lod).rgb, vec3(2.2));
  return own + paint * textureLod(skins, at + vec2(0., .5), lod).r;
}`
