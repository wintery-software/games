// A player as the admin page is told of them (components/WeatAdminUsers.tsx, WeatAdminUser.tsx): by the database (worker/weatUsers.ts,
// weatSanctions.ts), by the world, there or not (worker/weat.ts), and by what it has written down (worker/weatHistory.ts).

import type { Paged } from '../shared/paging'
import type { Player } from './game'
import type { Noted } from './notes'

export type Account = { id: string; username: string; name: string; createdAt: number }
/** What an admin may lay on them. */
export const SANCTIONS = ['ban', 'mute'] as const
export type SanctionKind = (typeof SANCTIONS)[number]
/** `until`: ms; null: for good. */
export type Sanction = { reason: string; until: number | null }
export type Sanctions = Partial<Record<SanctionKind, Sanction>>
export const REASON_MOST = 100

/** One time they were there: on what device, and from when until when. */
export type Visit = { device: string; cameAt: number; seenAt: number }
/** A player as the list of them has it: `at`, where on the land they are, or, in a room (`place`), its door; `visit`: their last. */
export type PlayerNow = { id: string; level: number; coins: number; at: { x: number; z: number }; place: string | null; isOnline: boolean; visit: Visit | null }
/** All of one: `player` is as they are kept; null: they were never here. `coins`: what came in and went out in the time asked for. */
export type OnePlayer = { player: Player | null; isOnline: boolean; isDown: boolean; visits: Visit[]; coins: { earned: number; spent: number } }

/** `now`: null: never in the world. */
export type UserRow = Account & Sanctions & { now: PlayerNow | null }
/** Which of them are shown, and in what order. */
export const USER_SHOWS = {
  all: () => true,
  online: (u) => !!u.now?.isOnline,
  offline: (u) => !!u.now && !u.now.isOnline,
  mute: (u) => !!u.mute,
  ban: (u) => !!u.ban,
  new: (u) => !u.now,
} satisfies Record<string, (u: UserRow) => boolean>
export type UserShow = keyof typeof USER_SHOWS
/** (Whoever is there now was there last.) */
const seenAt = ({ now }: UserRow) => (now?.isOnline ? Infinity : (now?.visit?.seenAt ?? 0))
const down = (of: (u: UserRow) => number) => (a: UserRow, b: UserRow) => of(b) - of(a) || 0
export const USER_SORTS = {
  seen: down(seenAt),
  joined: down((u) => u.createdAt),
  level: down((u) => u.now?.level ?? 0),
  coins: down((u) => u.now?.coins ?? 0),
  name: (a, b) => a.name.localeCompare(b.name, 'zh-CN'),
} satisfies Record<string, (a: UserRow, b: UserRow) => number>
export type UserSort = keyof typeof USER_SORTS
export const USERS_PAGE = 20
/** A page of those asked for; and of all there are: how many, and how many played and joined on each day (in days since 1970). */
export type UsersNow = Paged<UserRow> & { counts: { all: number; online: number; ban: number }; active: Record<number, number>; joined: Record<number, number> }
export type UserNow = OnePlayer & { user: Account & Sanctions; isSelf: boolean }

/** What is written down of them, by kinds, so many at a time. */
export type Kept = Noted & { no: number; at: number }
export const HISTORY_KINDS = { coins: ['coins'], lives: ['fell', 'felled'] } as const
export type HistoryKind = keyof typeof HISTORY_KINDS
export const HISTORY_PAGE = 20
export const HISTORY_KEPT_DAYS = 90
