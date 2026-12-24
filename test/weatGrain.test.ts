import { ShaderChunk, Vector2 } from 'three'
import { expect, it } from 'vitest'

import { grained, LIT, SHADOW_PARS } from '@/weat/grain'

it('tells the grain of every soft shadow by its place on the land, never on the screen', () => {
  expect(SHADOW_PARS.match(/interleavedGradientNoise\( gl_FragCoord\.xy \+ grainAt \)/g)?.length).toBeGreaterThan(0)
  expect(SHADOW_PARS).not.toMatch(/interleavedGradientNoise\( gl_FragCoord\.xy \)/)
})

it('works out no light that is out', () => {
  for (const kind of ['point', 'spot', 'directional']) expect(LIT).toMatch(new RegExp(`if \\( ${kind}Lights\\[ i \\]\\.color != vec3\\( 0\\.0 \\) \\) \\{\\s+${kind}Light = ${kind}Lights`))
  // (Nothing else of three's own is changed.)
  expect(LIT.replaceAll(/if \( \w+Lights\[ i \]\.color != vec3\( 0\.0 \) \) \{\s+/g, '').replaceAll(/\}\s+(?=\}\s+#pragma unroll_loop_end)/g, '').replaceAll(/\s+/g, ' ')).toBe(ShaderChunk.lights_fragment_begin.replaceAll(/\s+/g, ' '))
})

it('gives a material that takes shadows the grain as it goes, not a copy of it', () => {
  const grain = { value: new Vector2() }
  const s: Parameters<typeof grained>[0] = { uniforms: {}, fragmentShader: '#include <common>\n#include <shadowmap_pars_fragment>\nvoid main() {}' }
  grained(s, grain)
  grain.value.set(12, -7)
  expect(s.uniforms.grainAt.value).toEqual(new Vector2(12, -7))
  expect(s.fragmentShader).toContain('uniform vec2 grainAt;')
  expect(s.fragmentShader).not.toContain('#include <shadowmap_pars_fragment>')
})
