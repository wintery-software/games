import { useEffect, useRef, useState } from 'react'

import type { GunKind } from '@/weat/guns'
import type { GunView } from '@/weat/gunView'
import { gearName } from '@/weat/say'

/** The gun's model, turned about by hand (weat/gunView.ts). */
export function WeatGunView({ kind }: { kind: GunKind }) {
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
  return <div ref={box} role="img" aria-label={`${gearName(kind)}模型`} className="relative h-52 overflow-hidden rounded-2xl bg-muted landscape-phone:h-40" />
}
