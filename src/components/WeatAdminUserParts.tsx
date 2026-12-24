import { useCallback, useEffect, useState } from 'react'
import { cn } from 'cn'

import { when } from '@/components/Reports'
import { Badge } from '@/components/ui/badge'
import { placeName } from '@/weat/say'
import type { UserRow } from '@/weat/users'
import { zoneAt, zoneOf } from '@/weat/zones'

// What the list of Weat's players and the page of one (WeatAdminUsers.tsx, WeatAdminUser.tsx) share.

/** What the server says, asked for again as time goes on while it is looked at; `reload`: at once. */
export function useAsked<T>(path: string, isOpen: boolean, everyMs: number) {
  const [got, setGot] = useState<T | 'failed' | null>(null)
  const reload = useCallback(async () => {
    const res = await fetch(path, { cache: 'no-store' }).catch(() => null)
    const now = res?.ok ? ((await res.json()) as T) : null
    // (What there was stays, should it fail once.)
    setGot((was) => now ?? was ?? 'failed')
  }, [path])
  useEffect(() => {
    if (!isOpen) return
    void reload()
    const timer = setInterval(() => document.hidden || void reload(), everyMs)
    return () => clearInterval(timer)
  }, [reload, isOpen, everyMs])
  return { got, reload }
}

type Standing = Pick<UserRow, 'ban' | 'mute'> & { isOnline: boolean; isNew: boolean }
export const standingOf = ({ ban, mute, now }: UserRow): Standing => ({ ban, mute, isOnline: !!now?.isOnline, isNew: !now })
export const Standings = ({ of: { ban, mute, isOnline, isNew } }: { of: Standing }) => (
  <span className="inline-flex flex-wrap items-center gap-1.5">
    <Badge variant="outline">
      <span aria-hidden className={cn('size-1.5 rounded-full', isOnline ? 'bg-good' : 'bg-muted-foreground')} />
      {isOnline ? '在线' : isNew ? '未进入游戏' : '离线'}
    </Badge>
    {ban && <Badge variant="destructive">已封禁</Badge>}
    {mute && <Badge variant="secondary">已禁言</Badge>}
  </span>
)
/** Where one is: the place they are in, and the zone it lies in. */
export const whereabouts = (place: string | null, { x, z }: { x: number; z: number }) => {
  const zone = zoneAt(x, z)
  return [place && placeName(place), zone && zoneOf(zone).name].filter(Boolean).join(' · ') || '—'
}
export const minuteOf = (ms: number) => when(ms).slice(0, 16)
