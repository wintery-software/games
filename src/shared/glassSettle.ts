// Glass that is not live (the kit's buttons, menus and the like) shows the picture of the page it took
// when it last drew, and a still button over a scene that moves under it does not draw again: once the
// camera had moved to a seat, the room code's glass still showed the wall it had looked at before. So
// when a scene's picture comes to rest, the glass over it is told to read it again (`glass-measure`, the
// kit's own word for "measure and draw again"), twice: the second time past the kit's 120 ms, in which
// glass keeps a picture it has just taken (REPAINT_EVERY in engine.ts), as it may have taken it on one of
// the last frames that still moved.

import { glassOn } from '@/components/look'

/** How long a scene's picture must stay still before the glass over it reads it again (ms). */
export const SETTLE_MS = 200
const AGAIN_MS = 150
/** How far past its own box a glass reads what lies behind it, for its bend and blur at the rim (CSS px, with room to spare). */
const REACH = 32

/** A part of a canvas's picture, in CSS px from its top left. */
export type Region = { left: number; top: number; right: number; bottom: number }

/**
 * Tells the glass over `canvas` to read what lies behind it again: only the glass over `region` of it, where the
 * picture changed, when that is known. Each glass that reads it copies the whole picture out of the GPU (on a
 * phone, a stall of the page for a frame or more), so the glass over a part that did not change is left as it is.
 */
export function settleGlass(canvas: HTMLCanvasElement, region?: Region | null) {
  // (The plain look: no glass to tell.)
  if (!glassOn()) return
  const tell = () => {
    if (!canvas.isConnected) return
    const c = canvas.getBoundingClientRect()
    const r = region ? { left: c.left + region.left - REACH, top: c.top + region.top - REACH, right: c.left + region.right + REACH, bottom: c.top + region.bottom + REACH } : c
    for (const host of document.querySelectorAll('[data-glass-host]')) {
      const b = host.getBoundingClientRect()
      // (Not glass that is not seen: a screen reader's, 1 px and clipped away. Nor glass the scene draws itself, from
      // its own picture: glass3d.ts.)
      if (host.hasAttribute('data-glass-3d')) continue
      if (b.width > 1 && b.height > 1 && b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom) host.dispatchEvent(new Event('glass-measure'))
    }
  }
  tell()
  window.setTimeout(tell, AGAIN_MS)
}
