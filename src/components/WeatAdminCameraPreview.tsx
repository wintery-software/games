import { useMemo } from 'react'

import { WeatPreview } from '@/components/WeatPreview'
import { LocalWorld } from '@/weat/preview/local'
import { FIRST_WAY } from '@/weat/turning'

/** The game as it is seen with so much in its picture (m), and how high that is, along its side. With all of the game's code: ask for it by `lazy`. */
export default function WeatAdminCameraPreview({ wide, high }: { wide: number; high: string }) {
  const world = useMemo(() => new LocalWorld(), [])
  return (
    <WeatPreview hostOf={world.host} label="游戏内预览" view={{ wide, turn: -FIRST_WAY, look: null }} isLoud={false} className="size-full">
      <div className="pointer-events-none absolute inset-y-0 left-10 flex w-3 -translate-x-1/2 flex-col items-center border-y-2 border-foreground">
        <span className="w-0.5 flex-1 bg-foreground" />
        <span className="my-1 rounded-lg bg-background/75 px-2 py-0.5 text-sm font-medium whitespace-nowrap tabular-nums">{high}</span>
        <span className="w-0.5 flex-1 bg-foreground" />
      </div>
    </WeatPreview>
  )
}
