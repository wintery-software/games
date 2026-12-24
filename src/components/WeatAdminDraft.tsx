import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'

import { PageActions } from '@/components/AdminShell'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { NotAdmin, NotLoaded, type Trouble, useAskBeforeLeaving } from '@/components/WeatAdminSection'
import { type EconomyChange, economyFrom, type EconomyItem, type EconomyKept, setEconomy } from '@/weat/economy'
import { fieldOf } from '@/weat/economyFields'
import { placeName } from '@/weat/say'
import { type ShopName as Given, type ShopNames, setShopNames } from '@/weat/shopNames'
import type { ShopNow } from '@/weat/shopBooks'
import type { Rises } from '@/weat/zones'

// The numbers of Weat's economy as they are being changed on its admin page (WeatAdmin.tsx): what is set on any of its
// pages is of one draft, kept all at once (worker/weatEconomy.ts), as changes from what each number was seen to be.
// Meanwhile everything on the page, the pictures of the game too, goes by the draft. And the shops as they are now
// (worker/weatShops.ts), asked for again and again while they are looked at.

type Key = `${string}/${EconomyItem}`
const keyOf = (place: string, item: EconomyItem): Key => `${place}/${item}`

export type Draft = {
  /** As it is in the draft; null: not set. */
  at: (place: string, item: EconomyItem) => number | null
  /** As it is kept. */
  was: (place: string, item: EconomyItem) => number | null
  /** Set by a person. */
  isHeld: (place: string, item: EconomyItem) => boolean
  isChanged: (place: string, item: EconomyItem) => boolean
  set: (place: string, item: EconomyItem, value: number | null) => void
  changes: readonly EconomyChange[]
  undo: () => void
  /** Asks for what is kept anew; what is in the draft stays there. */
  refresh: () => void
  save: () => Promise<void>
  reload: () => void
  trouble: Trouble
  isBusy: boolean
}
export type AdminShop = ShopNow & Given
/** A business that is no shop, but may be given a name (weat/shopNames.ts). */
export type AdminPlace = { id: string } & Given
/** `at`: when it was asked (ms). */
export type Live = { shops: readonly AdminShop[]; places: readonly AdminPlace[]; online: number; rises: Rises; at: number; reload: () => Promise<void> }

const DraftContext = createContext<Draft | null>(null)
const LiveContext = createContext<Live | null>(null)
export const useDraft = () => useContext(DraftContext)!
export const useLive = () => useContext(LiveContext)!

const LOOK_AGAIN_MS = 15_000

export function WeatAdminData({ children }: { children: ReactNode }) {
  const [kept, setKept] = useState<ReadonlyMap<string, EconomyKept> | 'failed' | 'stranger' | null>(null)
  const [edits, setEdits] = useState<Readonly<Record<string, EconomyChange>>>({})
  const [trouble, setTrouble] = useState<Trouble>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [live, setLive] = useState<Omit<Live, 'reload'> | 'failed' | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/weat/economy', { cache: 'no-store' }).catch(() => null)
    if (!res?.ok) return setKept('failed')
    const { rows, canEdit } = (await res.json()) as { rows: EconomyKept[]; canEdit: boolean }
    setKept(canEdit ? new Map(rows.map((r) => [keyOf(r.place, r.item as EconomyItem), r])) : 'stranger')
  }, [])
  const look = useCallback(async () => {
    const res = await fetch('/api/weat/shops', { cache: 'no-store' }).catch(() => null)
    const got = res?.ok ? ((await res.json()) as Omit<Live, 'reload' | 'at'>) : null
    // (Once there, it stays as it was when it cannot be asked for.)
    setLive((was) => (got ? { ...got, at: Date.now() } : (was ?? 'failed')))
  }, [])
  useEffect(() => void load(), [load])
  useEffect(() => {
    void look()
    const timer = setInterval(() => document.hidden || void look(), LOOK_AGAIN_MS)
    return () => clearInterval(timer)
  }, [look])

  const changes = useMemo(() => Object.values(edits), [edits])
  useAskBeforeLeaving({ isLeft: changes.length > 0 })
  const draft = useMemo((): Draft | null => {
    if (!(kept instanceof Map)) return null
    const rows: ReadonlyMap<string, EconomyKept> = kept
    // (What the game's own code reads, the shop's window here too, is the draft.)
    setEconomy(economyFrom([...rows.values(), ...changes]))
    const was = (place: string, item: EconomyItem) => rows.get(keyOf(place, item))?.value ?? null
    return {
      was,
      at: (place, item) => (edits[keyOf(place, item)] ?? rows.get(keyOf(place, item)))?.value ?? null,
      isHeld: (place, item) => rows.get(keyOf(place, item))?.isHeld ?? false,
      isChanged: (place, item) => keyOf(place, item) in edits,
      set: (place, item, value) =>
        setEdits(({ [keyOf(place, item)]: _, ...rest }) => {
          const now = was(place, item)
          // (A switch never set is off.)
          const isSame = value === now || (fieldOf(item).isSwitch && !value && !now)
          return isSame ? rest : { ...rest, [keyOf(place, item)]: { place, item, value, was: now } }
        }),
      changes,
      undo: () => (setEdits({}), setTrouble(null)),
      refresh: () => void load(),
      save: async () => {
        setTrouble(null)
        setIsBusy(true)
        const res = await fetch('/api/weat/economy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ changes }) }).catch(() => null)
        if (res?.ok) {
          setKept(new Map([...rows, ...changes.map((c) => [keyOf(c.place, c.item as EconomyItem), { ...c, isHeld: true }] as const)]))
          setEdits((e) => Object.fromEntries(Object.entries(e).filter(([, c]) => !changes.includes(c))))
        } else setTrouble(res?.status === 409 ? 'stale' : 'failed')
        setIsBusy(false)
      },
      reload: () => (setEdits({}), setTrouble(null), void load()),
      trouble,
      isBusy,
    }
  }, [kept, edits, changes, trouble, isBusy, load])
  const now = useMemo((): Live | null => {
    if (!live || live === 'failed') return null
    setShopNames(Object.fromEntries([...live.shops, ...live.places].map(({ id, zh, other }) => [id, { zh, other }])) as ShopNames)
    return { ...live, reload: look }
  }, [live, look])
  const hasFailed = kept === 'failed' || live === 'failed'
  return (
    <LiveContext.Provider value={now}>
      <DraftContext.Provider value={draft}>
        <State.Provider value={kept === 'stranger' ? 'stranger' : hasFailed ? 'failed' : draft && now ? 'here' : null}>
          <Again.Provider value={() => (void load(), void look())}>{children}</Again.Provider>
        </State.Provider>
      </DraftContext.Provider>
    </LiveContext.Provider>
  )
}
/** A shop's name, as it is now. */
export function ShopName({ id }: { id: string }) {
  useContext(LiveContext)
  return placeName(id)
}

const State = createContext<'here' | 'failed' | 'stranger' | null>(null)
const Again = createContext(() => {})

/** A page that goes by it, once it has come. */
export function WithDraft({ children }: { children: () => ReactNode }) {
  const [state, again] = [useContext(State), useContext(Again)]
  if (state === 'failed') return <NotLoaded onAgain={again} />
  if (state === 'stranger') return <NotAdmin />
  return state && children()
}

/** What a page that changes any of it has in its head, and what went wrong. */
export function DraftActions() {
  const { changes, undo, save, reload, trouble, isBusy } = useDraft()
  return (
    <>
      <PageActions>
        {changes.length > 0 && (
          <>
            <Button variant="ghost" size="sm" disabled={isBusy} onClick={undo}>
              撤销
            </Button>
            <Button size="sm" disabled={isBusy} onClick={() => void save()}>
              保存 <span className="tabular-nums">{changes.length}</span> 项
            </Button>
          </>
        )}
      </PageActions>
      {trouble && (
        <FieldError className="flex items-center gap-3">
          {trouble === 'stale' ? '内容已在其他页面修改' : '保存失败'}
          {trouble === 'stale' && (
            <Button variant="outline" size="sm" onClick={reload}>
              重新加载
            </Button>
          )}
        </FieldError>
      )}
    </>
  )
}
