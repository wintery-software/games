// Paints andcube's surfaces aside, off the page's thread (see prepare in textures.ts): each asked for, sent back as data.

import { type SurfaceKind, paintSurface } from './textures'

self.onmessage = (e: MessageEvent<{ key: string; kind: SurfaceKind; cracked: boolean }>) => {
  const { key, kind, cracked } = e.data
  const d = paintSurface(kind, cracked)
  ;(self as unknown as Worker).postMessage({ key, ...d }, [d.color.buffer, d.normal.buffer, d.rough.buffer])
}
