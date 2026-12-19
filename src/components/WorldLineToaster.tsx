import { useEffect, useState } from 'react'

import { createToaster, GlassToaster } from '@/components/liquid-glass/glass-toast'

// The toasts that say a random world line sent aside is in (worldLines.ts), on every screen: their own toaster, at the
// top in the middle under the bar, as a game's status is, its toasts pressed to go to the level.

/** How far under the bar the toasts stand. */
const GAP = 8

export const worldLineToast = createToaster()

export default function WorldLineToaster() {
  const [at, setAt] = useState(16)
  useEffect(() => {
    const fit = () => setAt(Math.round((parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar')) || 0) + GAP))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(document.documentElement)
    return () => ro.disconnect()
  }, [])
  return <GlassToaster toaster={worldLineToast} side="top" align="center" offset={at} maxVisible={1} gather={false} labels={{ less: '收起', clear: '清除' }} />
}
