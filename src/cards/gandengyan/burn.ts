// A card burning away: its paper eaten from its edges in, the rim of what is left charred and glowing. Its materials are
// the deck's own, with that put in (so it is apart from them: what has holes in it is dearer to draw).

import * as THREE from 'three'

import { CARD_H, CARD_W } from '../art'

/** `m` for an instanced mesh with an attribute `burnt` (0 whole, 1 gone). */
export function burning<M extends THREE.Material>(m: M): M {
  const was = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey()
  m.onBeforeCompile = (shader, gl) => {
    was(shader, gl)
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float burnt;\nflat varying float vBurnt;\nvarying vec2 vOnCard;\nvoid main() {\n\tvBurnt = burnt;').replace('#include <begin_vertex>', `#include <begin_vertex>\n\tvOnCard = position.xz / vec2( ${(CARD_W / 2).toFixed(1)}, ${(CARD_H / 2).toFixed(1)} );`)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        `flat varying float vBurnt;
        varying vec2 vOnCard;
        float burnHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
        float burnNoise( vec2 x ) {
          vec2 i = floor( x ), f = fract( x );
          f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( burnHash( i ), burnHash( i + vec2( 1, 0 ) ), f.x ), mix( burnHash( i + vec2( 0, 1 ) ), burnHash( i + vec2( 1, 1 ) ), f.x ), f.y );
        }
        void main() {
          // How long this bit of it lasts: the middle longest, raggedly.
          float lasts = 0.5 * ( 1.0 - max( abs( vOnCard.x ), abs( vOnCard.y ) ) ) + 0.36 * burnNoise( vOnCard * 4.0 ) + 0.14 * burnNoise( vOnCard * 11.0 );
          float left = lasts - vBurnt * 1.02;
          if ( left < 0.0 ) discard;`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\tdiffuseColor.rgb *= mix( 0.06, 1.0, smoothstep( 0.03, 0.14, left + ( 1.0 - step( 0.001, vBurnt ) ) ) );')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vec3( 9.0, 2.4, 0.4 ) * ( 1.0 - smoothstep( 0.0, 0.035, left ) ) * step( 0.001, vBurnt );')
  }
  m.customProgramCacheKey = () => `${key}-burning`
  return m
}
