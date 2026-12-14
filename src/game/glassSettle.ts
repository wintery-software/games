// Glass that is not live (the kit's buttons, menus and the like) shows the picture of the page it took
// when it last drew, and a still button over a scene that moves under it does not draw again: once the
// camera had moved to a seat, the room code's glass still showed the wall it had looked at before. So
// when a scene's picture comes to rest, the glass over it is told to read it again (`glass-measure`, the
// kit's own word for "measure and draw again"), twice: the second time past the kit's 120 ms, in which
// glass keeps a picture it has just taken (REPAINT_EVERY in engine.ts), as it may have taken it on one of
// the last frames that still moved.

/** How long a scene's picture must stay still before the glass over it reads it again (ms). */
export const SETTLE_MS = 200
const AGAIN_MS = 150

/** Tells the glass over `canvas` to read what lies behind it again. */
export function settleGlass(canvas: HTMLCanvasElement) {
  const tell = () => {
    if (!canvas.isConnected) return
    const r = canvas.getBoundingClientRect()
    for (const host of document.querySelectorAll('[data-glass-host]')) {
      const b = host.getBoundingClientRect()
      if (b.width > 0 && b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom) host.dispatchEvent(new Event('glass-measure'))
    }
  }
  tell()
  window.setTimeout(tell, AGAIN_MS)
}
