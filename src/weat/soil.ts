// What dirt and fire have made of the ground (ruin.ts tells how much of either there is, at each corner of its cells): laid
// over the colour of whatever lies there, in patches as fine as the picture's own dots.

/** How much there is of each at a corner comes with it: `soil`, the dirt and the soot (0 to 1); and whether it stands on the top of what is there (1: chunk.ts, for veil.ts). */
export const SOIL_VERTEX = 'attribute vec3 soil; varying vec3 vSoil;'
export const NOISE = `
float soilHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soilNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(soilHash(i), soilHash(i + vec2(1., 0.)), f.x), mix(soilHash(i + vec2(0., 1.)), soilHash(i + 1.), f.x), f.y); }
`
export const SOIL_PARS = `varying vec3 vSoil;${NOISE}`
/** (Grass goes dry and yellow under dirt; soot has its edge torn, and thins out to grey beyond it.) */
export const SOILED = `
if (vSoil.x + vSoil.y > .004) {
  vec2 at = floor(vPlace.xz * 8.) / 8.;
  float small = soilNoise(at * 1.3) * .5 + soilNoise(at * 4.7 + 7.) * .5;
  float dirt = vSoil.x * (.35 + 1.1 * small);
  float green = smoothstep(1.05, 1.3, diffuseColor.g / max(max(diffuseColor.r, diffuseColor.b), .001));
  diffuseColor.rgb *= mix(1. - dirt * vec3(.42, .48, .56), vec3(1. + dirt * .75, 1. - dirt * .42, 1. - dirt * .25), green);
  float soot = max(smoothstep(0., .2, vSoil.y * 1.15 - small) * .86, smoothstep(0., .8, vSoil.y * 1.5 - small) * .5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02, .017, .015), soot);
}
`
