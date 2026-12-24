// The pictures the cars are painted with (carSkin.ts), on the graphics card: in the world (stage.ts), and where a car is
// pictured by itself (pictures.ts).

import * as T from 'three'

import { SKIN_PARS, SKIN_VERTEX } from './carSkin'
import carSkins from './carSkins.png?url'

export async function loadSkins(): Promise<T.Texture> {
  const t = await new T.TextureLoader().loadAsync(carSkins)
  return Object.assign(t, { flipY: false, colorSpace: T.NoColorSpace, magFilter: T.LinearFilter, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true })
}

/** A material's shaders, as it is compiled: what has a place in the pictures is painted with them, all else with its colours alone. */
export function paintSkins(s: T.WebGLProgramParametersWithUniforms, skins: { value: T.Texture }) {
  s.uniforms.skins = skins
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SKIN_VERTEX}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = aSkin;')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SKIN_PARS}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = skinned(diffuseColor.rgb);')
}
