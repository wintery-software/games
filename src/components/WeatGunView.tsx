import { useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import type { GearKind } from '@/weat/gear'
import type { GunView } from '@/weat/gunView'
import { gearName } from '@/weat/say'

/** A weapon's model, turned about by hand (weat/gunView.ts). */
export function WeatGunView({ kind, className }: { kind: GearKind; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<GunView | null>(null)
  useEffect(() => {
    let made: GunView | null = null
    let isGone = false
    void import('@/weat/gunView').then(({ GunView }) => {
      if (!isGone) setView((made = new GunView(box.current!)))
    })
    return () => {
      isGone = true
      made?.dispose()
    }
  }, [])
  useEffect(() => view?.show(kind), [view, kind])
  return <div ref={box} role="img" aria-label={`${gearName(kind)}模型`} className={cn('relative overflow-hidden rounded-2xl bg-muted', className)} />
}
