// The grain of the picture: a soft shadow is a few looks at the shadow map, turned another way for each small pixel, and
// the few colours are dithered between. Told by a pixel's place on the screen, both would stay there while the land goes
// by under them, and every shadow would flicker as one walks. So it is told by the pixel's place on the land.

import * as T from 'three'

/** How far the picture has gone over the land (whole small pixels, right and up): added to a pixel's place in it. */
export type Grain = T.IUniform<T.Vector2>

const ON_SCREEN = 'interleavedGradientNoise( gl_FragCoord.xy )'
/** three's own shadows, with their grain on the land. */
export const SHADOW_PARS = `uniform vec2 grainAt;\n${T.ShaderChunk.shadowmap_pars_fragment.replaceAll(ON_SCREEN, 'interleavedGradientNoise( gl_FragCoord.xy + grainAt )')}`

/** A material's shader, before it is made: the grain of the shadows on it goes by `grain`. */
export function grained(s: Pick<T.WebGLProgramParametersWithUniforms, 'uniforms' | 'fragmentShader'>, grain: Grain) {
  s.uniforms.grainAt = grain
  s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', SHADOW_PARS)
}
