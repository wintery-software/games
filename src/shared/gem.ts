// A cut stone that flashes over something on the page: out of nothing, a little past its size and back, turning ever
// slower, with a burst of light and of sparks; then it draws in to what it lies over, and is gone. Its light is traced
// through it: in by one facet, thrown about inside from one to the next, and out by others, each colour a little apart.

import { carry, near } from './motion'
import { releaseContext } from './release'

const QUAD = `#version 300 es
uniform float span; out vec2 vP;
void main() { vec2 c = vec2( gl_VertexID & 1, gl_VertexID >> 1 ) * 2.0 - 1.0; vP = c * span; gl_Position = vec4( c, 0.0, 1.0 ); }`

// The stone: the space within these planes (a table, a crown of eight and eight, a girdle, and a pavilion under it).
const STONE = `#version 300 es
precision highp float;
uniform float turn; uniform float tip; uniform float bright; uniform float alpha; uniform float px; uniform vec3 tint;
in vec2 vP; out vec4 o;
const int N = 33;
vec4 cut[N];
void shape() {
  cut[0] = vec4( 0.0, 1.0, 0.0, 0.36 );
  for ( int i = 0; i < 8; i++ ) {
    float a = float( i ) * 0.7853982, b = a + 0.3926991;
    cut[1 + i] = vec4( normalize( vec3( cos( a ), 1.15, sin( a ) ) ), 0.665 );
    cut[9 + i] = vec4( normalize( vec3( cos( b ), 0.62, sin( b ) ) ), 0.862 );
    cut[17 + i] = vec4( cos( b ), 0.0, sin( b ), 0.965 );
    cut[25 + i] = vec4( normalize( vec3( cos( a ), -1.02, sin( a ) ) ), 0.66 );
  }
}
// From within, out by which facet, and how far off.
float leave( vec3 p, vec3 d, out vec3 n ) {
  float far = 1e3; n = vec3( 0.0, 1.0, 0.0 );
  for ( int i = 0; i < N; i++ ) { float k = dot( d, cut[i].xyz ); if ( k > 1e-5 ) { float s = ( cut[i].w - dot( p, cut[i].xyz ) ) / k; if ( s < far ) { far = s; n = cut[i].xyz; } } }
  return max( far, 0.0 );
}
// The room about it: dark, with a window above, one at each side, and a low one before it.
vec3 room( vec3 d ) {
  float up = smoothstep( 0.72, 0.8, d.y ) * 3.4;
  float left = smoothstep( 0.55, 0.62, dot( d, normalize( vec3( -0.8, 0.35, 0.45 ) ) ) - 0.28 ) * 2.6;
  float right = smoothstep( 0.60, 0.64, dot( d, normalize( vec3( 0.85, 0.15, 0.3 ) ) ) - 0.31 ) * 1.9;
  float low = smoothstep( 0.88, 0.94, dot( d, normalize( vec3( 0.2, -0.75, 0.6 ) ) ) ) * 1.6;
  return vec3( 0.05, 0.04, 0.08 ) + ( up + left + right + low ) + 0.16 * ( 0.5 + 0.5 * d.y );
}
float mirror( float c, float n ) { float r = ( n - 1.0 ) / ( n + 1.0 ); r *= r; return r + ( 1.0 - r ) * pow( 1.0 - c, 5.0 ); }
vec4 look( vec2 xy, mat3 m ) {
  vec3 p = vec3( xy, 4.0 ) * m, d = vec3( 0.0, 0.0, -1.0 ) * m;
  float in_ = -1e3, out_ = 1e3; vec3 n = vec3( 0.0 );
  for ( int i = 0; i < N; i++ ) {
    float k = dot( d, cut[i].xyz ), s = ( cut[i].w - dot( p, cut[i].xyz ) ) / k;
    if ( k < 0.0 ) { if ( s > in_ ) { in_ = s; n = cut[i].xyz; } } else out_ = min( out_, s );
  }
  if ( in_ > out_ ) return vec4( 0.0 );
  p += d * in_;
  float f = mirror( - dot( d, n ), 1.9 );
  vec3 c = f * room( m * reflect( d, n ) );
  for ( int h = 0; h < 3; h++ ) {
    float ior = 1.86 + 0.05 * float( h );
    vec3 q = p - n * 1e-3, e = refract( d, n, 1.0 / ior );
    float left = 1.0 - f, got = 0.0, gone = h == 0 ? 0.42 : h == 1 ? 1.45 : 0.16;
    for ( int k = 0; k < 6; k++ ) {
      vec3 w; float s = leave( q, e, w );
      q += e * s; left *= exp( - s * gone );
      vec3 x = refract( e, - w, ior );
      float r = dot( x, x ) < 0.5 ? 1.0 : mirror( dot( x, w ), ior );
      if ( r < 1.0 ) got += left * ( 1.0 - r ) * room( m * x )[h];
      left *= r; e = reflect( e, w ); q -= w * 1e-3;
      if ( left < 0.01 ) break;
    }
    c[h] += got;
  }
  return vec4( c, 1.0 );
}
void main() {
  shape();
  float a = cos( turn ), b = sin( turn ), g = cos( tip ), h = sin( tip );
  mat3 m = mat3( 1.0, 0.0, 0.0, 0.0, g, h, 0.0, - h, g ) * mat3( a, 0.0, - b, 0.0, 1.0, 0.0, b, 0.0, a );
  vec4 s = vec4( 0.0 );
  for ( int i = 0; i < 4; i++ ) s += 0.25 * look( vP + px * ( vec2( i & 1, i >> 1 ) - 0.5 ) * vec2( 0.5 ), m );
  vec3 c = s.rgb * mix( vec3( 1.0 ), tint, 0.25 ) * ( 0.95 + bright );
  c = c / ( 1.0 + 0.32 * c );
  o = vec4( min( c, vec3( s.a ) ), s.a ) * alpha;
}`

const LIGHT = `#version 300 es
precision highp float;
uniform float much; uniform float spin; uniform vec3 tint;
in vec2 vP; out vec4 o;
void main() {
  float r = length( vP );
  float c = cos( spin ), s = sin( spin ); vec2 q = mat2( c, s, - s, c ) * vP;
  // Round it, and four thin rays across it.
  float glow = exp( - r * r * 9.0 ) * 0.8 + exp( - r * 5.0 ) * 0.35;
  vec2 a = abs( q );
  float ray = exp( - a.y * 46.0 - a.x * 3.2 ) + exp( - a.x * 46.0 - a.y * 3.2 );
  float k = ( glow * 0.8 + ray ) * much * smoothstep( 1.0, 0.7, r );
  vec3 rgb = min( mix( tint, vec3( 1.0 ), clamp( ray + glow * much * 0.6, 0.0, 1.0 ) ) * k, vec3( 1.0 ) );
  o = vec4( rgb, max( rgb.r, max( rgb.g, rgb.b ) ) );
}`

const SPARKS = `#version 300 es
precision highp float;
uniform float ms; uniform float unit; out vec2 vP; out float vA;
float hash( float n ) { return fract( sin( n * 127.1 ) * 43758.5453 ); }
void main() {
  float i = float( gl_InstanceID );
  float a = ( i + 0.8 * hash( i ) ) / 26.0 * 6.2831853, far = 0.55 + 1.0 * hash( i + 40.0 ), life = 330.0 + 330.0 * hash( i + 80.0 );
  float t = ms / life;
  // Off at once, slower and slower, and sinking a little.
  float go = ( 1.0 - exp( - 4.2 * t ) ) * far;
  vec2 at = vec2( cos( a ), sin( a ) ) * ( 0.28 + go ) - vec2( 0.0, 0.16 * t * t );
  vec2 c = vec2( gl_VertexID & 1, gl_VertexID >> 1 ) * 2.0 - 1.0;
  vA = t <= 0.0 || t >= 1.0 ? 0.0 : smoothstep( 0.0, 0.08, t ) * ( 1.0 - t ) * ( 0.65 + 0.35 * sin( ms * 0.05 + i * 2.0 ) );
  vP = c;
  gl_Position = vec4( ( at + c * 0.11 * ( 0.5 + 0.9 * hash( i + 11.0 ) ) ) * unit, 0.0, 1.0 );
}`
const SPARK = `#version 300 es
precision highp float;
uniform vec3 tint; in vec2 vP; in float vA; out vec4 o;
void main() {
  vec2 a = abs( vP );
  float k = ( exp( - dot( a, a ) * 26.0 ) + 0.75 * max( 0.0, 1.0 - a.x ) * exp( - a.y * 22.0 ) + 0.75 * max( 0.0, 1.0 - a.y ) * exp( - a.x * 22.0 ) ) * vA;
  vec3 rgb = min( mix( tint, vec3( 1.0 ), min( 1.0, k ) ) * k * 1.3, vec3( 1.0 ) );
  o = vec4( rgb, max( rgb.r, max( rgb.g, rgb.b ) ) );
}`

/** The stone's width at its full size, of the layer's. */
const WIDE = 0.34

/** A layer for a stone, drawn over the middle of whatever it is put on. */
export class Gem {
  private gl: WebGL2RenderingContext | null
  private programs: { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }[] = []
  private raf = 0

  constructor(private canvas: HTMLCanvasElement, private tint: [number, number, number]) {
    canvas.style.visibility = 'hidden'
    const gl = (this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }))
    if (!gl) return
    for (const [vert, frag] of [
      [QUAD, STONE],
      [QUAD, LIGHT],
      [SPARKS, SPARK],
    ]) {
      const p = gl.createProgram()
      for (const [kind, text] of [
        [gl.VERTEX_SHADER, vert],
        [gl.FRAGMENT_SHADER, frag],
      ] as const) {
        const s = gl.createShader(kind)!
        gl.shaderSource(s, text)
        gl.compileShader(s)
        gl.attachShader(p, s)
      }
      gl.linkProgram(p)
      this.programs.push({ p, u: (n) => gl.getUniformLocation(p, n) })
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }

  /** The stone as it is `ms` after it began, of `all` ms. */
  private draw(ms: number, all: number) {
    const { gl, canvas, tint } = this
    if (!gl) return
    // Up past its size and back, then drawn in, the one into the other: never still.
    const up = near(ms / 190) + carry(Math.max(0, ms - 60), 190) * 0.011
    const away = Math.min(1, Math.max(0, (ms - all * 0.42) / (all * 0.58))) ** 2.2
    const size = WIDE * up * (1 + 0.04 * near(ms / all) - 0.74 * away)
    const alpha = 1 - away ** 1.8
    const flash = near(ms / 110) * Math.exp(-Math.max(0, ms - 60) / 130)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const [stone, light, sparks] = this.programs
    gl.useProgram(light.p)
    gl.uniform1f(light.u('span'), 1)
    gl.uniform3f(light.u('tint'), ...tint)
    gl.uniform1f(light.u('much'), 1.15 * flash + 0.22 * up * alpha)
    gl.uniform1f(light.u('spin'), 0.2 + 0.5 * near(ms / 900))
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    // (Only where the stone is: 1 is half its width.)
    gl.useProgram(stone.p)
    gl.viewport(Math.round((canvas.width / 2) * (1 - size * 1.1)), Math.round((canvas.height / 2) * (1 - size * 1.1)), Math.max(1, Math.round(canvas.width * size * 1.1)), Math.max(1, Math.round(canvas.height * size * 1.1)))
    gl.uniform1f(stone.u('span'), 1.1)
    gl.uniform3f(stone.u('tint'), ...tint)
    gl.uniform1f(stone.u('turn'), 0.3 + 2.1 * near(ms / 820) + ms * 0.0006)
    gl.uniform1f(stone.u('tip'), 0.95 - 0.28 * near(ms / 700))
    gl.uniform1f(stone.u('bright'), 1.8 * flash)
    gl.uniform1f(stone.u('alpha'), alpha)
    gl.uniform1f(stone.u('px'), 2.2 / Math.max(1, canvas.width * size * 1.1))
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.useProgram(sparks.p)
    gl.uniform1f(sparks.u('ms'), ms - 45)
    gl.uniform1f(sparks.u('unit'), 0.55)
    gl.uniform3f(sparks.u('tint'), ...tint)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 26)
  }

  /** Its flash, `ms` long, from now (`rate`: how fast). */
  flash(ms: number, rate = 1) {
    const { canvas } = this
    if (!this.gl) return
    cancelAnimationFrame(this.raf)
    const ratio = devicePixelRatio || 1
    canvas.width = Math.round(canvas.clientWidth * ratio)
    canvas.height = Math.round(canvas.clientHeight * ratio)
    const t0 = performance.now()
    const step = () => {
      const t = (performance.now() - t0) * rate
      if (t >= ms) return this.hide()
      this.draw(t, ms)
      canvas.style.visibility = 'visible'
      this.raf = requestAnimationFrame(step)
    }
    step()
  }

  hide() {
    cancelAnimationFrame(this.raf)
    this.canvas.style.visibility = 'hidden'
  }

  dispose() {
    this.hide()
    releaseContext(this.gl)
  }
}
