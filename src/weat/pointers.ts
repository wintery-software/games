// The mouse's pointers in Weat: pictures of 14 by 14 squares, a letter to a square (INKS), `.` nothing, with a line of ink
// round what is drawn, so that they are seen by day, by night and over a panel. The browser draws them itself (CSS
// `cursor`), so none lags behind the mouse. Which lies over what: the page's in global.css, the world's in play.ts.

const INKS: Record<string, string> = {
  w: '#f5efe0',
  d: '#b9b09c',
  c: '#7c8794',
  r: '#e5484d',
  h: '#8a5a3a',
}
const LINE = '#12161b'
/** The squares on a side, the line's own among them, and how large one is on the page (px). */
const SIDE = 16
const SQUARE_PX = 2

const art = (text: string) => text.trim().split(/\s+/)

/** Each, and its point: what of it lies where the mouse is (px from its top left). */
export const POINTERS = {
  plain: {
    at: [2, 2],
    rows: art(`
      w.............
      ww............
      www...........
      wwww..........
      wwwww.........
      wwwwww........
      wwwwwww.......
      wwwwwwww......
      wwwwwwwdd.....
      wwwwwdd.......
      wwdwwd........
      wd.wwd........
      ....wwd.......
      ....wdd.......`),
  },
  use: {
    at: [12, 2],
    rows: art(`
      ....ww........
      ....ww........
      ....ww........
      ....wwww......
      ....wwdwwww...
      ww..wwdwwdwww.
      wwwwwwdwwdwww.
      .wwwwwwwwwwww.
      ..wwwwwwwwwwd.
      ..wwwwwwwwwdd.
      ...wwwwwwwdd..
      ....wwwwwwd...
      ....ccccccc...
      ....ccccccc...`),
  },
  attack: {
    at: [15, 15],
    rows: art(`
      ww..........ww
      wwd........dww
      .wwd......dww.
      ..wwd....dww..
      ...wwd..dww...
      ....wwddww....
      .....wwww.....
      .....dwwd.....
      ....wwddww....
      .r.wwd..dww.r.
      .rrwd....dwrr.
      ..rr......rr..
      .hhrr....rrhh.
      hh..r....r..hh`),
  },
  sight: {
    at: [15, 15],
    rows: art(`
      ......w.......
      ......w.......
      ......w.......
      ......w.......
      ..............
      ..............
      wwww..r..wwww.
      ..............
      ..............
      ......w.......
      ......w.......
      ......w.......
      ......w.......
      ..............`),
  },
  open: {
    at: [15, 15],
    rows: art(`
      .....ww.......
      ..ww.ww.ww....
      ..ww.ww.ww.ww.
      ..ww.ww.ww.ww.
      ..wwdwwdwwdww.
      ..wwdwwdwwdww.
      ww.wwwwwwwwww.
      wwwwwwwwwwwww.
      .wwwwwwwwwwww.
      .wwwwwwwwwwwd.
      ..wwwwwwwwwdd.
      ...wwwwwwwdd..
      ....ccccccc...
      ....ccccccc...`),
  },
  shut: {
    at: [15, 15],
    rows: art(`
      ..............
      ..............
      ..............
      ..............
      ..ww.ww.ww....
      ..wwdwwdwwdww.
      ..wwdwwdwwdww.
      .wwwdwwdwwdww.
      wwwwwwwwwwwww.
      .wwwwwwwwwwwd.
      ..wwwwwwwwwdd.
      ...wwwwwwwdd..
      ....ccccccc...
      ....ccccccc...`),
  },
  no: {
    at: [15, 15],
    rows: art(`
      ....rrrrr.....
      ..rrrrrrrrr...
      .rrr.....rrr..
      .rrrr.....rr..
      rr.rrr.....rr.
      rr..rrr....rr.
      rr...rrr...rr.
      rr....rrr..rr.
      rr.....rrr.rr.
      .rr.....rrrr..
      .rrr.....rrr..
      ..rrrrrrrrr...
      ....rrrrr.....
      ..............`),
  },
  text: {
    at: [14, 15],
    rows: art(`
      ..............
      ...ww.ww......
      .....w........
      .....w........
      .....w........
      .....w........
      .....w........
      .....w........
      .....w........
      .....w........
      .....w........
      .....w........
      ...ww.ww......
      ..............`),
  },
} satisfies Record<string, { at: [number, number]; rows: string[] }>
export type Pointer = keyof typeof POINTERS
export const POINTER_KEYS = Object.keys(POINTERS) as Pointer[]

/** The colours of all its squares, row by row, the line round it among them; null: none. */
export function squaresOf(pointer: Pointer): (string | null)[] {
  const { rows } = POINTERS[pointer]
  const inkAt = (x: number, y: number) => INKS[rows[y - 1]?.[x - 1]]
  return Array.from({ length: SIDE * SIDE }, (_, i) => {
    const [x, y] = [i % SIDE, Math.floor(i / SIDE)]
    const isBeside = () => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => inkAt(x + a, y + b)))
    return inkAt(x, y) ?? (isBeside() ? LINE : null)
  })
}

/** Its picture as an image's address, for a screen of `density` pixels to one of the page's. */
function pictureOf(pointer: Pointer, density: number) {
  const canvas = document.createElement('canvas')
  const px = SQUARE_PX * density
  canvas.width = canvas.height = SIDE * px
  const g = canvas.getContext('2d')!
  for (const [i, colour] of squaresOf(pointer).entries()) {
    if (!colour) continue
    g.fillStyle = colour
    g.fillRect((i % SIDE) * px, Math.floor(i / SIDE) * px, px, px)
  }
  return `url("${canvas.toDataURL()}")`
}

/** What each is where a picture cannot be a pointer. */
const PLAINER: Record<Pointer, string> = { plain: 'default', use: 'pointer', attack: 'crosshair', sight: 'crosshair', open: 'grab', shut: 'grabbing', no: 'not-allowed', text: 'text' }

/** The value of CSS's `cursor` for each, as custom properties of this element (`--pointer-plain` and so on). */
export function layPointers(el: HTMLElement) {
  for (const p of POINTER_KEYS) {
    const [once, twice] = [pictureOf(p, 1), pictureOf(p, 2)]
    const end = ` ${POINTERS[p].at.join(' ')}, ${PLAINER[p]}`
    const sharp = `image-set(${once} 1x, ${twice} 2x)${end}`
    el.style.setProperty(`--pointer-${p}`, CSS.supports('cursor', sharp) ? sharp : once + end)
  }
}
export const cursorOf = (pointer: Pointer | null) => (pointer ? `var(--pointer-${pointer})` : '')

/** While a thing is dragged over the page, the one pointer everywhere (global.css); null: no longer. */
export function holdPointer(pointer: 'shut' | 'no' | null) {
  if (pointer) document.documentElement.dataset.held = pointer
  else delete document.documentElement.dataset.held
}

/** Tells the page when the mouse is over a control that cannot be used (such a one hears no mouse itself). Returns the way to stop. */
export function watchDisabled() {
  const root = document.documentElement
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const isOver = [...(e.target as Element).querySelectorAll(':is(button, input, [role^=menuitem]):is(:disabled, [data-disabled]):not([data-place])')].some((b) => {
      const { left, right, top, bottom } = b.getBoundingClientRect()
      return e.clientX >= left && e.clientX < right && e.clientY >= top && e.clientY < bottom
    })
    root.toggleAttribute('data-over-disabled', isOver)
  }
  addEventListener('pointermove', onMove, { passive: true })
  return () => {
    removeEventListener('pointermove', onMove)
    root.removeAttribute('data-over-disabled')
  }
}
