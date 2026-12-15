// The order of play turned round: a whirl of light round the turn's clock, running the way the turn now
// goes, as long as the clock is there. It whips round as it comes, then runs on; and dies away, slower and slower, with the
// clock.

import * as THREE from 'three'

import { near } from '@/shared/motion'

/** It comes in and goes out (ms). */
const IN_MS = 620
const OUT_MS = 520
/** How far round it goes a second, once it has whipped round; and at first (rad). */
const PACE = 1.5
const WHIP = 11
const WHIP_MS = 420

const VERT = /* glsl */ `
varying vec2 vAt;
void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`

const FRAG = /* glsl */ `
uniform vec3 colour; uniform float round; uniform float much; uniform float wide; uniform float flash; uniform float time;
varying vec2 vAt;
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
const float TAU = 6.2831853;
void main() {
  float r = length( vAt );
  // Across it, 0 at its middle; along it, how far behind one of its three heads (0 to 1).
  float d = ( r - wide ) / 0.085;
  float a = atan( vAt.y, vAt.x );
  float p = fract( ( round - a ) / TAU * 3.0 );
  float tail = exp( - p * 3.4 ) * smoothstep( 1.0, 0.9, p );
  // Strands of it, wound about each other, finer towards the end, with sparks running in them.
  float light = 0.0;
  for ( int k = 0; k < 4; k++ ) {
    float f = float( k );
    float off = ( 0.16 + 0.62 * p ) * sin( p * ( 9.0 + 3.0 * f ) + f * 1.7 + time * ( 1.3 + 0.4 * f ) ) * ( 0.5 + 0.25 * f );
    float fine = mix( 0.3, 0.07, smoothstep( 0.0, 0.5, p ) );
    float x = ( d - off ) / fine;
    light += exp( - x * x ) * ( 1.0 - 0.17 * f ) * ( 0.55 + 0.9 * noise( vec2( p * 46.0 + time * 5.0 + f * 9.0, f * 7.0 ) ) );
  }
  light *= tail;
  // Its head, an arrow's: two sides that come together where it goes.
  float ahead = p > 0.5 ? p - 1.0 : p;
  float s = ahead * TAU / 3.0 / 0.085 * wide;
  float barb = s - abs( d ) * 1.15;
  float head = smoothstep( 1.75, 0.6, abs( d ) ) * smoothstep( - 0.22, 0.08, barb ) * exp( - max( barb, 0.0 ) * 1.5 );
  // And the glow of it on the air.
  float glow = exp( - d * d * 0.34 ) * ( tail * 0.3 + 0.05 ) + exp( - abs( s ) * 0.5 - d * d * 0.2 ) * 0.22;
  float all = ( light * 1.5 + head * 2.2 + glow * ( 1.0 + 2.0 * flash ) ) * much * ( 1.0 + 1.6 * flash );
  vec3 c = mix( colour, vec3( 1.0, 0.93, 0.78 ), clamp( light * 0.4 + head * 0.55, 0.0, 0.8 ) );
  gl_FragColor = vec4( c * all * 2.4, 1.0 );
}`

export class Whirl {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private since = 0
  private gone: number | null = 0
  constructor() {
    const u = { colour: { value: new THREE.Color() }, round: { value: 0 }, much: { value: 0 }, wide: { value: 1 }, flash: { value: 0 }, time: { value: 0 } }
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    this.mesh = new THREE.Mesh(new THREE.RingGeometry(0.5, 1.36, 72, 1).rotateX(-Math.PI / 2), mat)
    this.mesh.renderOrder = 9
    this.mesh.visible = false
  }

  get isOn() {
    return this.gone === null
  }

  /** Whether it is round `p`, about, so large. */
  isBy(p: THREE.Vector3, r: number) {
    return this.mesh.position.distanceTo(p) < r * 0.5
  }

  /** Round what: its middle, turned how, and how far from it (mm). */
  place({ p, q, r, colour }: { p: THREE.Vector3; q: THREE.Quaternion; r: number; colour: string }) {
    this.mesh.position.copy(p)
    this.mesh.quaternion.copy(q)
    this.mesh.scale.setScalar(r)
    this.mesh.material.uniforms.colour.value.set(colour)
  }

  /** It comes, or goes, from `now` (0: it has been so for long). */
  set(isOn: boolean, now: number) {
    if (isOn === this.isOn) return
    if (isOn) {
      this.since = now
      this.gone = null
    } else this.gone = now
  }

  /** As it is at `now`. Whether it is on. */
  step(now: number): boolean {
    const u = this.mesh.material.uniforms
    const t = this.since ? now - this.since : 1e6
    const left = this.gone === null ? 1 : this.gone ? 1 - near((now - this.gone) / OUT_MS) : 0
    const isOn = left > 0.004
    // (Once more as it goes: the picture without it.)
    const was = this.mesh.visible
    this.mesh.visible = isOn
    if (!isOn) return was
    const k = near(t / IN_MS)
    u.much.value = k * left
    u.wide.value = 0.72 + 0.28 * k + 0.06 * (1 - left)
    u.flash.value = k * Math.exp(-t / 260)
    u.time.value = (now / 1000) % 1000
    const turned = (PACE * t) / 1000 + ((WHIP - PACE) * WHIP_MS * (1 - Math.exp(-t / WHIP_MS))) / 1000
    u.round.value = turned % (Math.PI * 2)
    return true
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
