import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import { SquareIcons } from '@/components/Icon'
import { GlassDialog } from '@/components/kit'
import { useForcedLook } from '@/components/look'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useGearPictures } from '@/components/useGearPicture'
import { useWeatPointers } from '@/components/useWeatPointers'
import type { AdminShop } from '@/components/WeatAdminDraft'
import { Part } from '@/components/WeatAdminParts'
import { WEAT_ICONS } from '@/components/weatIcons'
import { ShopView } from '@/components/WeatShop'
import { sellsOf, valueOf } from '@/weat/economy'
import { GEAR_KINDS, newPack } from '@/weat/gear'
import type { Own } from '@/weat/net'
import type { Fixture } from '@/weat/rooms'
import { hoursAtDoor, placeName } from '@/weat/say'
import { LABEL } from '@/weat/style'
import { minutesAt, timeAt } from '@/weat/sun'

// How a shop looks to those who play, beside what is changed of it (WeatAdminShops.tsx): its name over its door, and its
// window as the game itself draws it (WeatShop.tsx), from what is in the draft.

const SCREENS = { phone: { name: '手机', w: 369, h: 590 }, computer: { name: '电脑', w: 920, h: 620 } } as const
type Screen = keyof typeof SCREENS
const TILL: Fixture = { id: 'till-preview', kind: 'till', x: 0, z: 0, w: 1, d: 1, faces: 'south', does: 'shop' }
const CUSTOMER_COINS = 1000
const CUSTOMER = { coins: CUSTOMER_COINS, pack: newPack(0) } as Own
const SILENT = { heardTrade: () => {} }
const STEP_MIN = 10
const DAY_MIN = 24 * 60
const clock = (min: number) => `${`${Math.floor(min / 60)}`.padStart(2, '0')}:${`${Math.floor(min % 60)}`.padStart(2, '0')}`

export function ShopPreview({ shop, now }: { shop: AdminShop; now: number }) {
  useForcedLook('pixel')
  useWeatPointers()
  const [screen, setScreen] = useState<Screen>('phone')
  /** Looked at as it is at another time of the day (minutes); null: as it is. */
  const [minute, setMinute] = useState<number | null>(null)
  const pictureOf = useGearPictures(GEAR_KINDS.filter((k) => valueOf(sellsOf(k), shop.id) === 1))
  const time = minute === null ? now : timeAt(now, minute)
  const { w, h } = SCREENS[screen]
  return (
    <Part
      name="游戏内预览"
      action={
        <ToggleGroup variant="outline" size="sm" spacing={0} aria-label="屏幕" value={[screen]} onValueChange={([to]) => to && setScreen(to as Screen)}>
          {(Object.keys(SCREENS) as Screen[]).map((s) => (
            <ToggleGroupItem key={s} value={s}>
              {SCREENS[s].name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      }
    >
      <div className="flex items-center gap-3 text-sm">
        <span className="shrink-0 text-muted-foreground">当地时间</span>
        <Slider aria-label="当地时间" min={0} max={DAY_MIN - STEP_MIN} step={STEP_MIN} value={[Math.floor(minutesAt(time) / STEP_MIN) * STEP_MIN]} onValueChange={(v) => setMinute((v as number[])[0])} />
        <span className="w-11 shrink-0 text-right tabular-nums">{clock(minutesAt(time))}</span>
        <Button variant="ghost" size="sm" disabled={minute === null} onClick={() => setMinute(null)}>
          现在
        </Button>
      </div>
      <div className="weat flex flex-col gap-3 overflow-hidden rounded-xl bg-world p-3">
        <div className="shadcn flex justify-center">
          {/* (As play.ts writes it over the door.) */}
          <div className={LABEL}>
            {placeName(shop.id)}
            <div className="text-[12px] font-normal text-muted-foreground">{hoursAtDoor(shop.id, time)}</div>
          </div>
        </div>
        <Fit w={w} h={h}>
          <div className={cn('pixel-panel shadcn @container flex flex-col gap-4 overflow-y-auto text-popover-foreground', screen === 'phone' ? 'p-4' : 'p-6')} style={{ width: w, height: h }}>
            {/* (Its title and its X are a dialog's.) */}
            <GlassDialog open modal={false}>
              <SquareIcons value={WEAT_ICONS}>
                <ShopView key={shop.id} fixture={TILL} own={CUSTOMER} play={SILENT} shows={{ shop: shop.id, stock: shop.stock }} timed={null} ask={() => {}} onClose={() => {}} pictureOf={pictureOf} />
              </SquareIcons>
            </GlassDialog>
          </div>
        </Fit>
      </div>
    </Part>
  )
}

/** What is so large, made smaller to fit where it is put; never larger. */
function Fit({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const look = () => setScale(Math.min(1, box.current!.clientWidth / w))
    look()
    const seen = new ResizeObserver(look)
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [w])
  return (
    <div ref={box} className="w-full overflow-hidden" style={{ height: h * scale }}>
      <div className="mx-auto origin-top-left" style={{ width: w, height: h, transform: scale < 1 ? `scale(${scale})` : undefined }}>
        {children}
      </div>
    </div>
  )
}
