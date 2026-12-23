// What a room's windows show, and the light that comes in by them: the sky over the world as it is now, with its
// weather, over the roofs and the trees across the street. A room lies off the land, so its windows look at no land:
// what is beyond them is drawn on their panes. The light that comes in is the stage's (stage.ts), by `lightBy`.

import * as T from 'three'

import type { Pane } from './model'
import type { Sky } from './sky'
import { moonlightAt, sunlightAt, wayToSun } from './sun'

/** What is seen through a pane is drawn in small squares, so many to a unit. */
const SQUARES = 20
/** How high up a pane the roofs begin (of its height). */
const HORIZON = 0.4
/** Dusk is reddest with the sun so high, and is over so far to either side of it (degrees). */
const DUSK_DEG = 0
const DUSK_WIDE_DEG = 6
/** A night's own light, beside a clear day's. */
const NIGHT_LIGHT = 0.07
/** How much more light the sun gives, straight in, than the sky. */
const SUN_IN = 1.6

const VERTEX = /* glsl */ `
attribute vec2 view; varying vec2 at;
void main(){ at = view; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`
const FRAGMENT = /* glsl */ `
uniform float time, dark, dull, rain, snow, fog, slant; uniform vec3 high, low, land, fall; varying vec2 at;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 p = floor(at * ${SQUARES.toFixed(1)});
  vec3 c = mix(low, high, clamp(p.y / 14., 0., 1.));
  if (p.y > 3. && hash(p + 7.) > .975) c += vec3(.5, .55, .7) * dark * (1. - dull) * (1. - fog);
  // Houses, some of their windows lit by night; and trees before them.
  float house = floor(p.x / 6.), x = p.x - house * 6.;
  float top = 2. + floor(hash(vec2(house, 3.)) * 5.);
  if (p.y < top && !(x < 1. && hash(vec2(house, 9.)) > .4)) {
    c = mix(land, low, .3 + .6 * fog);
    bool isWindow = (x == 2. || x == 4.) && mod(top - p.y, 3.) == 2.;
    if (isWindow && hash(p) > .45) c = mix(c, vec3(1., .55, .2), dark * (1. - .7 * fog));
  }
  if (p.y < floor(-1.5 + 1.6 * sin(p.x * .55) + 1.3 * sin(p.x * .23 + 2.))) c = mix(land * vec3(.42, .6, .4), low, .55 * fog);
  // Rain in streaks, snow in flakes: some near, some farther off.
  for (float i = 0.; i < 2.; i++) {
    float line = floor(p.x + p.y * slant + i * 31.);
    float down = p.y + time * (i > 0. ? 95. : 130.) + hash(vec2(line, 5.)) * 26.;
    if (hash(vec2(line, mod(floor(down / 13.), 61.))) < rain * .4 && mod(down, 13.) < 6. - i * 2.) c = mix(c, fall, .7 - i * .3);
    float sunk = p.y + time * (i > 0. ? 9. : 14.);
    vec2 flake = floor(vec2(p.x + sin(time * .8 + i * 2. + floor(sunk / 5.)) * 2. + i * 17., mod(sunk, 97.)));
    if (hash(flake + i) < snow * .09) c = mix(c, fall, .9 - i * .3);
  }
  gl_FragColor = vec4(c, 1.);
}`

const toward = (a: number, b: number, k: number) => a + (b - a) * k

export class Outside {
  /** How much light there is out there: 1 at noon of a clear day. */
  bright = 1
  private tone = new T.Color()
  /** The sun's, straight in: its way, its colour and how much of it there is. */
  private toSun = new T.Vector3(0, 1, 0)
  private sunTone = new T.Color()
  private sunlight = 0
  private uniforms = { time: { value: 0 }, dark: { value: 0 }, dull: { value: 0 }, rain: { value: 0 }, snow: { value: 0 }, fog: { value: 0 }, slant: { value: 0 }, high: { value: new T.Color() }, low: { value: new T.Color() }, land: { value: new T.Color() }, fall: { value: new T.Color() } }
  private material = new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms })

  /** The panes, to be seen from inside. */
  mesh(panes: readonly Pane[]) {
    const [at, view]: number[][] = [[], []]
    for (const [i, { x, y, z, out, w, h }] of panes.entries())
      // (Its right, seen from inside, is `out` turned; each looks at another part of the street.)
      for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 0], [0.5, 1], [-0.5, 1]]) {
        at.push(x + out[1] * a * w, y + b * h, z - out[0] * a * w)
        view.push((a + 0.5) * w + ((i * 7.3 + x * 3) % 40), (b - HORIZON) * h)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
    g.setAttribute('view', new T.Float32BufferAttribute(view, 2))
    return new T.Mesh(g, this.material)
  }

  /** As it is now, `dt` s on. */
  turn(dt: number, day: number, { height, azimuth }: { height: number; azimuth: number }, { cloud, rain, snow, fog, storm, wind }: Sky['now']) {
    const u = this.uniforms
    const dull = Math.max(cloud * cloud, fog)
    const wet = Math.max(rain, storm)
    const dusk = Math.exp(-(((height - DUSK_DEG) / DUSK_WIDE_DEG) ** 2)) * (1 - dull)
    const mix = (c: T.Color, night: string, noon: string) => c.set(night).lerp(new T.Color(noon), day)
    mix(u.high.value, '#080e20', '#5b9bd6').lerp(mix(this.tone, '#0d121d', '#93a0ad'), dull).lerp(this.tone.set('#6a5a86'), dusk * 0.5)
    mix(u.low.value, '#1a2542', '#c3dff0').lerp(mix(this.tone, '#1a2130', '#b7c1ca'), dull).lerp(this.tone.set('#f09a5c'), dusk * 0.8)
    const less = 1 - 0.5 * wet * day
    u.high.value.multiplyScalar(less)
    u.low.value.multiplyScalar(less)
    mix(u.land.value, '#0b101c', '#8b8f8c').multiplyScalar(1 - 0.35 * dull * day)
    mix(u.fall.value, '#7d8db0', snow > rain ? '#ffffff' : '#f2f8fc')
    u.time.value = (u.time.value + dt) % 1000
    u.dark.value = 1 - day
    u.dull.value = dull
    u.rain.value = rain
    u.snow.value = snow
    u.fog.value = fog
    u.slant.value = Math.min(0.5, wind.length() * 0.05)

    this.bright = toward(NIGHT_LIGHT * moonlightAt(height), 1, day) * (1 - dull * 0.45) * (1 - 0.25 * wet)
    mix(this.tone, '#8fa6e6', '#dcebfa').lerp(new T.Color('#ffb27a'), dusk * 0.6)
    this.sunlight = SUN_IN * sunlightAt(height) * (1 - dull) * (1 - wet)
    this.sunTone.set('#ff9a55').lerp(new T.Color('#ffe9c4'), Math.min(1, Math.max(0, height / 24)))
    this.toSun.set(...wayToSun({ height: Math.max(0, height), azimuth }))
  }

  /** Has a light give what comes in by a pane, `most` from each square unit of an open one at noon. */
  lightBy(l: T.SpotLight, { x, y, z, out: [ox, oz], w, h, open }: Pane, most: number) {
    // (The sky's falls in from over the roofs; the sun's, the way it shines, if it shines on that side of the house.)
    const sun = this.sunlight * Math.max(0, -(this.toSun.x * ox + this.toSun.z * oz))
    const k = sun / (sun + this.bright)
    const way = new T.Vector3(ox, -0.75, oz).normalize().lerp(this.toSun.clone().negate(), k).normalize()
    l.color.copy(this.tone).lerp(this.sunTone, k)
    l.intensity = most * w * h * open * (this.bright + sun)
    l.position.set(x, y + h / 2, z).addScaledVector(way, -0.5)
    l.target.position.copy(l.position).add(way)
  }
}
