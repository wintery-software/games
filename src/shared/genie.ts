// A picture poured out of a place, as macOS gives a window back out of the Dock (its Genie effect): the edge nearest the
// place is held narrow there, the far edge leads, and what is between them runs along the funnel's two curves, which
// straighten as the picture comes to rest. Then tossed, flat, to where it goes. Any picture, from any box to any other.

/** A box on the screen (CSS px: its middle and its size), and how far it is turned (rad, clockwise). */
export type Box = { x: number; y: number; w: number; h: number; turn?: number }

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * How far along its way each row of a picture would be that went into a place: hardly at first, then faster and faster
 * (a quint ease-in). Coming out is that backwards, a quint ease-out: out at once, and slower and slower to its rest.
 */
const going = (t: number) => Math.min(1, Math.max(0, t)) ** 5

/** The share of the time spent bending the sides, and how much later the far edge goes than the near one. */
const BEND = 0.5
const TRAIL = 0.3

/**
 * Where the point (u, v) of the picture is (each from 0 to 1, from its left and its top), `p` of the time from lying in
 * `open` (0) to lying in `shut` (1) gone. Its pace is in here, every row with its own: `p` itself runs evenly.
 */
export function genieAt(open: Box, shut: Box, u: number, v: number, p: number): { x: number; y: number } {
  // Along whichever way it is further, the edge nearest the place going first.
  const dx = shut.x - open.x
  const dy = shut.y - open.y
  const isAcross = Math.abs(dx) / open.w > Math.abs(dy) / open.h
  const a = isAcross ? { at: open.x, long: open.w, mid: open.y, wide: open.h } : { at: open.y, long: open.h, mid: open.x, wide: open.w }
  const b = isAcross ? { at: shut.x, long: shut.w, mid: shut.y, wide: shut.h } : { at: shut.y, long: shut.h, mid: shut.x, wide: shut.w }
  const [along, over] = isAcross ? [u, v] : [v, u]
  const way = (isAcross ? dx : dy) < 0 ? -1 : 1
  // 0 at the far edge, 1 at the one nearest the place.
  const near = way > 0 ? along : 1 - along
  const slide = going(p * (1 + TRAIL) - (1 - near) * TRAIL)
  const at = lerp(a.at + (along - 0.5) * a.long, b.at + (along - 0.5) * b.long, slide)
  // How far into the funnel that is: from the far edge to where the place begins.
  const far = a.at - (way * a.long) / 2
  const mouth = b.at - (way * b.long) / 2
  const span = Math.max(a.long * 0.5, (mouth - far) * way)
  const pinch = lerp(smooth(p / BEND) * smooth(((at - far) * way) / span), 1, slide ** 3)
  const side = lerp(a.mid, b.mid, pinch) + (over - 0.5) * lerp(a.wide, b.wide, pinch)
  const turn = (shut.turn ?? 0) * slide ** 3
  const x = (isAcross ? at : side) - shut.x
  const y = (isAcross ? side : at) - shut.y
  return { x: shut.x + x * Math.cos(turn) - y * Math.sin(turn), y: shut.y + x * Math.sin(turn) + y * Math.cos(turn) }
}

/** Where the same point is, `t` of the time of a toss from `open` to `shut` gone: the picture whole and flat, smaller and smaller, fast and then slower to where it lies. */
export function tossAt(open: Box, shut: Box, u: number, v: number, t: number): { x: number; y: number } {
  const k = 1 - Math.max(0, 1 - t) ** 3
  const turn = (shut.turn ?? 0) * k
  const x = (u - 0.5) * lerp(open.w, shut.w, k)
  const y = (v - 0.5) * lerp(open.h, shut.h, k)
  return { x: lerp(open.x, shut.x, k) + x * Math.cos(turn) - y * Math.sin(turn), y: lerp(open.y, shut.y, k) + x * Math.sin(turn) + y * Math.cos(turn) }
}

/** The picture is cut into this many strips each way: the curves are smooth. */
const CUT = 48

const VERT = `attribute vec2 at; attribute vec2 uv; uniform vec2 size; varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4( at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0 ); }`
const FRAG = `precision mediump float; uniform sampler2D picture; uniform float shade; varying vec2 vUv;
void main() { vec4 c = texture2D( picture, vUv ); gl_FragColor = vec4( c.rgb * shade, c.a ); }`

/** A clear layer over the page with one picture in it, poured out, at rest, or tossed away. */
export class Genie {
  private gl: WebGL2RenderingContext | null
  private at = new Float32Array((CUT + 1) ** 2 * 2)
  private points: WebGLBuffer | null = null
  private places: { size: WebGLUniformLocation | null; shade: WebGLUniformLocation | null } = { size: null, shade: null }
  private raf = 0
  private open: Box = { x: 0, y: 0, w: 1, h: 1 }

  constructor(private canvas: HTMLCanvasElement) {
    this.canvas.style.visibility = 'hidden'
    const gl = (this.gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, depth: false }))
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
    gl.bindAttribLocation(program, 0, 'at')
    gl.bindAttribLocation(program, 1, 'uv')
    gl.linkProgram(program)
    gl.useProgram(program)
    this.places = { size: gl.getUniformLocation(program, 'size'), shade: gl.getUniformLocation(program, 'shade') }
    const uv: number[] = []
    const idx: number[] = []
    for (let j = 0; j <= CUT; j++)
      for (let i = 0; i <= CUT; i++) {
        uv.push(i / CUT, j / CUT)
        const k = j * (CUT + 1) + i
        if (i < CUT && j < CUT) idx.push(k, k + 1, k + CUT + 1, k + 1, k + CUT + 2, k + CUT + 1)
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW)
    this.points = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.points)
    gl.bufferData(gl.ARRAY_BUFFER, this.at.byteLength, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }

  /** The picture to pour. */
  paint(picture: HTMLCanvasElement) {
    const { gl } = this
    if (!gl) return
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  /** Out of `from` to `to`, in `ms`; `shade`: how bright it is in `from`, against itself at rest. */
  pour(from: Box, to: Box, ms: number, shade = 1) {
    this.open = to
    this.fit()
    this.run((u, v, t) => genieAt(this.open, from, u, v, 1 - t), ms, (t) => lerp(shade, 1, t))
  }

  /** To `to`, from where it is at rest, and gone; `shade`: how bright it is there. */
  toss(to: Box, ms: number, shade = 1) {
    const from = this.open
    this.run((u, v, t) => tossAt(from, to, u, v, t), ms, (t) => lerp(1, shade, t), () => this.hide())
  }

  /** At rest in another place (the page laid out again). */
  rest(to: Box) {
    this.open = to
    if (this.raf || this.canvas.style.visibility === 'hidden') return
    this.fit()
    this.draw((u, v) => genieAt(to, to, u, v, 0), 1)
  }

  hide() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.canvas.style.visibility = 'hidden'
  }

  dispose() {
    this.hide()
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }

  private run(at: (u: number, v: number, t: number) => { x: number; y: number }, ms: number, shade: (t: number) => number, done?: () => void) {
    cancelAnimationFrame(this.raf)
    const t0 = performance.now()
    const tick = () => {
      const t = Math.min(1, (performance.now() - t0) / ms)
      this.draw((u, v) => at(u, v, t), shade(t))
      this.canvas.style.visibility = 'visible'
      this.raf = t < 1 ? requestAnimationFrame(tick) : 0
      if (t >= 1) done?.()
    }
    tick()
  }

  private fit() {
    const ratio = devicePixelRatio || 1
    const w = Math.round(this.canvas.clientWidth * ratio)
    const h = Math.round(this.canvas.clientHeight * ratio)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
  }

  private draw(place: (u: number, v: number) => { x: number; y: number }, shade: number) {
    const { gl, at } = this
    if (!gl) return
    for (let j = 0, k = 0; j <= CUT; j++)
      for (let i = 0; i <= CUT; i++) {
        const q = place(i / CUT, j / CUT)
        at[k++] = q.x
        at[k++] = q.y
      }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, at)
    gl.uniform2f(this.places.size, this.canvas.clientWidth, this.canvas.clientHeight)
    gl.uniform1f(this.places.shade, shade)
    gl.drawElements(gl.TRIANGLES, CUT * CUT * 6, gl.UNSIGNED_SHORT, 0)
  }
}
