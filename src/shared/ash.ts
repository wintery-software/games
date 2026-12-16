// A picture gone to ash: from one side to the other it chars, breaks into thousands of grains, and they are carried up
// and away on the air, turning, darker and fainter till there are none. Any picture, where it lies on the page: drawn
// on a clear layer over the page, each grain placed by the GPU from its number alone.

import type { Box } from './motion'
import { releaseContext } from './release'

/** A grain of the picture is this wide at rest (CSS px); and so many of fine dust go up with them. */
const GRAIN = 2.2
const DUST = 5000

const VERT = `#version 300 es
precision highp float;
uniform vec2 size; uniform vec4 box; uniform ivec2 grid; uniform float t; uniform float isDust;
out vec2 vUv; out vec2 vAt; out float vAge; out float vChar; out float vSeed;
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { return noise( p ) * 0.55 + noise( p * 2.1 + 7.0 ) * 0.3 + noise( p * 4.3 + 3.0 ) * 0.15; }
// The air: round and round, never in or out of itself.
vec2 air( vec2 p ) { float e = 0.02; return vec2( fbm( p + vec2( 0, e ) ) - fbm( p - vec2( 0, e ) ), fbm( p - vec2( e, 0 ) ) - fbm( p + vec2( e, 0 ) ) ) / ( 2.0 * e ); }
void main() {
  vec2 corner = vec2( gl_VertexID & 1, gl_VertexID >> 1 );
  vec2 cell = isDust > 0.5 ? vec2( hash( vec2( gl_InstanceID, 1.0 ) ), hash( vec2( gl_InstanceID, 2.0 ) ) ) * vec2( grid ) : vec2( gl_InstanceID % grid.x, gl_InstanceID / grid.x );
  vec2 mid = ( cell + ( isDust > 0.5 ? 0.0 : 0.5 ) ) / vec2( grid );
  float seed = hash( cell + 0.5 );
  // The front goes over it from the right to the left, and a little downwards, ragged.
  float front = ( ( 1.0 - mid.x ) * 0.78 + mid.y * 0.22 ) * 0.8 + ( fbm( mid * vec2( 5.0, 7.0 ) ) - 0.5 ) * 0.34 + 0.06 + seed * 0.035;
  float s = 0.56 * front;
  float since = t - s;
  float life = 0.3 + 0.16 * hash( cell + 3.1 );
  float age = clamp( since / life, 0.0, 1.0 );
  vChar = smoothstep( - 0.05, 0.0, since );
  vAge = isDust > 0.5 && since <= 0.0 ? 1.0 : age;
  float go = age * age * ( 1.6 - 0.6 * age );
  float far = ( isDust > 0.5 ? 1.35 : 1.0 ) * ( 0.65 + 0.7 * seed );
  vec2 p = box.xy + ( mid - 0.5 ) * box.zw;
  // Up and away to the right, and round with the air as it goes.
  vec2 d = vec2( 0.62, - 0.8 ) * 150.0 * go * far;
  vec2 w = air( p / 85.0 + vec2( - t * 0.9, t * 0.7 ) );
  d += w * 46.0 * go + vec2( seed - 0.5, hash( cell + 9.0 ) - 0.5 ) * 26.0 * go;
  float turn = ( seed - 0.5 ) * 12.0 * age;
  float flat_ = mix( 1.0, abs( cos( age * 9.0 * ( 0.5 + seed ) ) ), smoothstep( 0.0, 0.15, age ) );
  vec2 q = ( corner - 0.5 ) * ( isDust > 0.5 ? vec2( 0.9 + 1.1 * seed ) : box.zw / vec2( grid ) ) * ( 1.0 - 0.6 * age );
  q.y *= max( 0.25, flat_ );
  q = mat2( cos( turn ), sin( turn ), - sin( turn ), cos( turn ) ) * q;
  p += d + q;
  vUv = isDust > 0.5 ? mid : ( cell + corner ) / vec2( grid );
  vAt = corner * 2.0 - 1.0; vSeed = seed;
  gl_Position = vec4( p.x / size.x * 2.0 - 1.0, 1.0 - p.y / size.y * 2.0, 0.0, 1.0 );
}`
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D picture; uniform float isDust;
in vec2 vUv; in vec2 vAt; in float vAge; in float vChar; in float vSeed; out vec4 o;
void main() {
  vec4 c = texture( picture, vUv );
  float a = c.a * ( 1.0 - smoothstep( 0.45, 1.0, vAge ) );
  if ( isDust > 0.5 ) a *= 0.75 * smoothstep( 1.0, 0.3, length( vAt ) ) * step( vAge, 0.999 );
  if ( a < 0.004 ) discard;
  vec3 rgb = c.a > 0.0 ? c.rgb / c.a : vec3( 0.0 );
  // Charred as the front comes, its edge a last moment alight, then ash.
  vec3 ash = mix( vec3( 0.11, 0.095, 0.085 ), vec3( 0.4, 0.37, 0.34 ), vSeed * vSeed ) * ( 0.75 + 0.5 * dot( rgb, vec3( 0.3, 0.6, 0.1 ) ) );
  rgb = mix( rgb * ( 1.0 - 0.45 * vChar ), ash, smoothstep( 0.02, 0.3, vAge ) );
  rgb += vec3( 1.0, 0.42, 0.14 ) * ( vChar * exp( - vAge * 26.0 ) * vSeed * vSeed * 0.7 );
  o = vec4( rgb * a, a );
}`

/** A clear layer over the page for one picture to go to ash on. */
export class Ash {
  private gl: WebGL2RenderingContext | null
  private at: Record<string, WebGLUniformLocation | null> = {}
  private raf = 0

  constructor(private canvas: HTMLCanvasElement) {
    canvas.style.visibility = 'hidden'
    const gl = (this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }))
    if (!gl) return
    const program = gl.createProgram()
    for (const [kind, text] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ] as const) {
      const s = gl.createShader(kind)!
      gl.shaderSource(s, text)
      gl.compileShader(s)
      gl.attachShader(program, s)
    }
    gl.linkProgram(program)
    gl.useProgram(program)
    for (const n of ['size', 'box', 'grid', 't', 'isDust']) this.at[n] = gl.getUniformLocation(program, n)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    for (const [k, v] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    ] as const)
      gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }

  /** `picture`, lying in the box it is in at each moment (CSS px, in the layer), gone to ash in `ms`; from this moment the layer shows it, whole at first (`rate`: how fast it all goes). */
  scatter(picture: HTMLCanvasElement, at: (ms: number) => Box, ms: number, rate = 1) {
    const { gl, canvas } = this
    if (!gl) return
    cancelAnimationFrame(this.raf)
    const ratio = devicePixelRatio || 1
    canvas.width = Math.round(canvas.clientWidth * ratio)
    canvas.height = Math.round(canvas.clientHeight * ratio)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
    const box = at(0)
    const grid = [Math.round(box.w / GRAIN), Math.round(box.h / GRAIN)]
    gl.uniform2f(this.at.size, canvas.clientWidth, canvas.clientHeight)
    gl.uniform2i(this.at.grid, grid[0], grid[1])
    const t0 = performance.now()
    const draw = () => {
      const t = ((performance.now() - t0) * rate) / ms
      if (t >= 1) return this.hide()
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(this.at.t, t)
      const b = at(t * ms)
      gl.uniform4f(this.at.box, b.x, b.y, b.w, b.h)
      gl.uniform1f(this.at.isDust, 0)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, grid[0] * grid[1])
      gl.uniform1f(this.at.isDust, 1)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DUST)
      canvas.style.visibility = 'visible'
      this.raf = requestAnimationFrame(draw)
    }
    draw()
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
