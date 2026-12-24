// The grain of the picture: a soft shadow is a few looks at the shadow map, turned another way for each small pixel, and
// the few colours are dithered between. Told by a pixel's place on the screen, both would stay there while the land goes
// by under them, and every shadow would flicker as one walks. So it is told by the pixel's place on the land.

import * as T from 'three'

import { LAMP_PARS, type LampUniforms } from './lampLight'

/** How far the picture has gone over the land (whole small pixels, right and up): added to a pixel's place in it. */
export type Grain = T.IUniform<T.Vector2>

const ON_SCREEN = 'interleavedGradientNoise( gl_FragCoord.xy )'
/** three's own shadows, with their grain on the land. */
export const SHADOW_PARS = `uniform vec2 grainAt;\n${T.ShaderChunk.shadowmap_pars_fragment.replaceAll(ON_SCREEN, 'interleavedGradientNoise( gl_FragCoord.xy + grainAt )')}`

/** three's own lights, but that one which is out is left out. Every lamp there is ever to be is in the scene from the start, as each has its place in the shaders: by day none of them shines, and none is to be worked out for each pixel. */
export const LIT = ['point', 'spot', 'directional'].reduce((all, kind) => {
  const from = all.indexOf(`${kind}Light = ${kind}Lights[ i ];`)
  const to = all.indexOf('}\n\t#pragma unroll_loop_end', from)
  return `${all.slice(0, from)}if ( ${kind}Lights[ i ].color != vec3( 0.0 ) ) {\n\t\t${all.slice(from, to)}}\n\t${all.slice(to)}`
}, T.ShaderChunk.lights_fragment_begin)

const AROUND = 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );'
/** A material's shader, before it is made: the grain of the shadows on it goes by `grain`; and it is lit by `lamps` (lampLight.ts), if there are any. */
export function grained(s: Pick<T.WebGLProgramParametersWithUniforms, 'uniforms' | 'fragmentShader'>, grain: Grain, lamps: LampUniforms | null = null) {
  s.uniforms.grainAt = grain
  s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', SHADOW_PARS).replace('#include <lights_fragment_begin>', lamps ? LIT.replace(AROUND, `${AROUND}\n\tirradiance += lampsOn( geometryPosition, geometryNormal );`) : LIT)
  if (!lamps) return
  Object.assign(s.uniforms, lamps)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${LAMP_PARS}`)
}
