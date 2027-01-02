import { useEffect, useRef } from 'react'

import { Table, type View } from '@/cards/chipmerchant/table'
import { useSceneCanvas } from '@/components/useSceneCanvas'
import { hideAmbient } from '@/layouts/ambient'

/** The chip merchant's table, filling its box: what `view` has on it. A view with another `deal` is shown at once, nothing moving. */
export default function ChipmerchantCanvas({ view, deal }: { view: View; deal: number }) {
  const now = useRef(view)
  now.current = view
  const shown = useRef(deal)
  const { ref, scene } = useSceneCanvas(
    (canvas) => new Table(canvas),
    (table) => table.dispose(),
    false,
    (table) => {
      table.show(now.current, true)
      // The picture fills the page: the page's glow away (layouts/ambient.ts).
      return hideAmbient()
    },
  )
  useEffect(() => {
    scene.current?.show(view, shown.current !== deal)
    shown.current = deal
  }, [view, deal, scene])
  return <canvas ref={ref} role="img" aria-label="牌桌" className="block size-full touch-none select-none" />
}
