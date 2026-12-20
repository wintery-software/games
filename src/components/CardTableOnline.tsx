// What the card games' online tables share on the page (Blackjack, Doudizhu): the table named in the address, or
// the one to go back to, or a new one; and the alerts over a table the player cannot sit at or leaves mid-round.

import { useEffect, useState } from 'react'

import { useAccount } from '@/components/account'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, RangeSlider } from '@/components/kit'
import { money } from '@/cards/money'
import type { OnlineGame } from '@/shared/online'

export const TABLE_REFUSAL = { missing: '牌桌不存在', replaced: '这张牌桌已在另一个页面打开', failed: '牌桌创建失败', elsewhere: '你已在本游戏的另一张牌桌入座', later: '另一张牌桌的本局结束后即可入座' } as const
export type TableRefusal = keyof typeof TABLE_REFUSAL

/** The table this page is at: the one its address names (?table=<code>). */
export function useTableCode() {
  return useState<string | null>(() => new URLSearchParams(location.search).get('table')?.toUpperCase() ?? null)
}

/**
 * No table named (an invitation names one): back to the one this player still sits at, or a new one (`onMade`, as it
 * is made), the address then naming it.
 */
export function useFindTable(online: OnlineGame, code: string | null, setCode: (c: string) => void, setRefusal: (r: TableRefusal) => void, onMade?: () => void) {
  useEffect(() => {
    if (code) return
    let live = true
    online
      .toGoBackTo()
      .then(async (c) => {
        if (c) return c
        onMade?.()
        return online.create()
      })
      .then((c) => {
        if (!live) return
        history.replaceState(history.state, '', `?table=${c}`)
        setCode(c)
      })
      .catch(() => live && setRefusal('failed'))
    return () => {
      live = false
    }
  }, [code])
}

/**
 * The chips this player brings to the table named (worker/seats.ts, checkOut), said as the page joins it: asked for
 * (`asking`, BringDialog) unless the account sits there already or has none. Null until known.
 */
export function useBring(online: OnlineGame, code: string | null) {
  const { user } = useAccount()
  const [bring, setBring] = useState<number | null>(null)
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    setBring(null)
    setAsking(false)
    if (!code || !user) return
    let live = true
    online
      .isBack(code)
      .catch(() => false)
      .then((back) => {
        if (!live) return
        if (back || !user.chips) setBring(user.chips)
        else setAsking(true)
      })
    return () => {
      live = false
    }
  }, [code, user?.id])
  const choose = (chips: number) => {
    setAsking(false)
    setBring(chips)
  }
  return { bring, asking, choose }
}

/** How many of the account's chips to bring to the table (useBring): all of them at first. */
export function BringDialog({ open, onBring, onCancel }: { open: boolean; onBring: (chips: number) => void; onCancel: () => void }) {
  const chips = useAccount().user?.chips ?? 0
  const [n, setN] = useState(chips)
  useEffect(() => {
    if (open) setN(chips)
  }, [open])
  return (
    <GlassDialog alert open={open}>
      <GlassDialogContent>
        <GlassDialogTitle>带入筹码</GlassDialogTitle>
        <GlassDialogDescription>
          {money(n)} / {money(chips)}
        </GlassDialogDescription>
        <RangeSlider label="带入筹码" showValue={false} min={0} max={chips} value={n} onChange={setN} />
        <GlassDialogFooter>
          <GlassDialogClose onClick={onCancel}>取消</GlassDialogClose>
          <GlassDialogClose variant="solid" onClick={() => onBring(n)}>
            入座
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}

/** Asked before leaving a round still on (`what`: what then becomes of the player's part in it). */
export function LeaveTableDialog({ open, onOpenChange, what, onLeave }: { open: boolean; onOpenChange: (open: boolean) => void; what: string; onLeave: () => void }) {
  return (
    <GlassDialog alert open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent>
        <GlassDialogTitle>本局尚未结束，确定离开吗？</GlassDialogTitle>
        <GlassDialogDescription>{what}</GlassDialogDescription>
        <GlassDialogFooter>
          <GlassDialogClose>取消</GlassDialogClose>
          <GlassDialogClose variant="destructive" onClick={onLeave}>
            离开
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}

/**
 * A table it cannot show, or sit at: an alert over it, as the pool table's. Sat at another table: stay here (that seat
 * given up: at once, or once its round is over if others play on in it, as the table says) or go back there. Gone or
 * never made: a new one. Open in another page: back to the menu.
 */
export function TableRefusalDialog({ refusal, stay, goBack, again, leave }: { refusal: TableRefusal | null; stay: () => void; goBack: () => void; again: () => void; leave: () => void }) {
  return (
    <GlassDialog alert open={refusal !== null}>
      <GlassDialogContent>
        <GlassDialogTitle>{refusal ? TABLE_REFUSAL[refusal] : ''}</GlassDialogTitle>
        <GlassDialogFooter>
          {(refusal === 'elsewhere' || refusal === 'later') && (
            <>
              <GlassDialogClose onClick={stay}>留在本桌</GlassDialogClose>
              <GlassDialogClose variant="solid" onClick={goBack}>
                回到原桌
              </GlassDialogClose>
            </>
          )}
          {refusal === 'replaced' && <GlassDialogClose onClick={leave}>返回</GlassDialogClose>}
          {(refusal === 'missing' || refusal === 'failed') && (
            <GlassDialogClose variant="solid" onClick={again}>
              新开一桌
            </GlassDialogClose>
          )}
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
