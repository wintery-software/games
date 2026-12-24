import { useMemo, useState } from 'react'
import { cn } from 'cn'
import { Search } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import { openPage, PageActions } from '@/components/AdminShell'
import { type TimeOffer, TimeRangePicker, useTimeRange } from '@/components/TimeRangePicker'
import { Button } from '@/components/ui/button'
import { type ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { STACKED } from '@/components/WeatAdminLog'
import { Figure, Figures, Money, Part } from '@/components/WeatAdminParts'
import { NotLoaded } from '@/components/WeatAdminSection'
import { OneUser } from '@/components/WeatAdminUser'
import { minuteOf, Standings, standingOf, useAsked, whereabouts } from '@/components/WeatAdminUserParts'
import { DAY_MS, datesIn } from '@/shared/timeRange'
import { HISTORY_KEPT_DAYS, type UserRow, type UsersNow } from '@/weat/users'

// Weat's players on its admin page (WeatAdmin.tsx; worker/weatUsers.ts): all of them, to look through; and one, everything
// of theirs and what may be done to them (WeatAdminUser.tsx).

export const WeatAdminUsers = ({ at, isOpen }: { at: string | null; isOpen: boolean }) => (at ? <OneUser key={at} id={at} isOpen={isOpen} /> : <AllUsers isOpen={isOpen} />)

// ── How many ──

const TIME: TimeOffer = { first: '30d', finest: '1d', keptDays: HISTORY_KEPT_DAYS }
const aheadMin = () => -new Date().getTimezoneOffset()
/** The day of a moment by this browser's clock, in days since 1970. */
const dayOf = (ms: number) => Math.floor((ms + aheadMin() * 60_000) / DAY_MS)
const dateOf = (ms: number) => new Date(dayOf(ms) * DAY_MS).toISOString().slice(0, 10)
const dayText = (day: number) => {
  const at = new Date(day * DAY_MS)
  return `${at.getUTCMonth() + 1} 月 ${at.getUTCDate()} 日`
}
const TREND = { active: { label: '活跃', color: 'var(--chosen)' }, joined: { label: '新增', color: 'var(--muted-foreground)' } } satisfies ChartConfig
type Day = { day: number; active: number; joined: number }
const Trend = ({ days }: { days: readonly Day[] }) => (
  <ChartContainer config={TREND} className="aspect-auto h-52 w-full">
    <BarChart data={[...days]} accessibilityLayer barGap={2} margin={{ left: 0, right: 0 }}>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} tickFormatter={(d: number) => `${new Date(d * DAY_MS).getUTCMonth() + 1}/${new Date(d * DAY_MS).getUTCDate()}`} />
      <YAxis width={32} tickLine={false} axisLine={false} allowDecimals={false} />
      <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, items) => dayText(items[0].payload.day)} />} />
      <ChartLegend content={<ChartLegendContent />} />
      <Bar dataKey="active" fill="var(--color-active)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />
      <Bar dataKey="joined" fill="var(--color-joined)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />
    </BarChart>
  </ChartContainer>
)

// ── All of them ──

const SHOWS = {
  all: ['全部状态', () => true],
  online: ['在线', (u) => !!u.now?.isOnline],
  offline: ['离线', (u) => !!u.now && !u.now.isOnline],
  mute: ['已禁言', (u) => !!u.mute],
  ban: ['已封禁', (u) => !!u.ban],
  new: ['未进入游戏', (u) => !u.now],
} satisfies Record<string, [name: string, is: (u: UserRow) => boolean]>
type Show = keyof typeof SHOWS
/** (Whoever is there now was there last.) */
const seenAt = ({ now }: UserRow) => (now?.isOnline ? Infinity : (now?.visit?.seenAt ?? 0))
const down = (of: (u: UserRow) => number) => (a: UserRow, b: UserRow) => of(b) - of(a) || 0
const SORTS = {
  seen: ['最近上线', down(seenAt)],
  joined: ['注册时间', down((u) => u.createdAt)],
  level: ['等级', down((u) => u.now?.level ?? 0)],
  coins: ['金币', down((u) => u.now?.coins ?? 0)],
  name: ['名称', (a, b) => a.name.localeCompare(b.name, 'zh-CN')],
} satisfies Record<string, [name: string, by: (a: UserRow, b: UserRow) => number]>
type Sort = keyof typeof SORTS

function Choice<T extends string>({ name, all, value, onValue }: { name: string; all: Record<T, readonly [string, unknown]>; value: T; onValue: (to: T) => void }) {
  const items = (Object.entries(all) as [T, readonly [string, unknown]][]).map(([to, [label]]) => ({ value: to, label }))
  return (
    <Select items={items} value={value} onValueChange={(to) => to && onValue(to as T)}>
      <SelectTrigger aria-label={name} className="max-sm:flex-1">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="shadcn">
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>
            {i.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

const ASKED_EVERY_MS = 15_000
const PAGE = 50
function AllUsers({ isOpen }: { isOpen: boolean }) {
  const [from] = useState(() => dayOf(Date.now()) - HISTORY_KEPT_DAYS + 1)
  const { got, reload } = useAsked<UsersNow>(`/api/weat/users?from=${from}&ahead=${aheadMin()}`, isOpen, ASKED_EVERY_MS)
  const range = useTimeRange(TIME)!
  const [words, setWords] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [sort, setSort] = useState<Sort>('seen')
  const [most, setMost] = useState(PAGE)
  const users = useMemo(() => {
    if (!got || got === 'failed') return []
    const typed = words.trim().toLowerCase()
    return got.users.filter((u) => SHOWS[show][1](u) && (!typed || u.id === typed || u.username.includes(typed) || u.name.toLowerCase().includes(typed))).sort((a, b) => SORTS[sort][1](a, b) || b.createdAt - a.createdAt)
  }, [got, words, show, sort])
  if (got === 'failed') return <NotLoaded onAgain={() => void reload()} />
  if (!got) return null
  const count = (is: (u: UserRow) => boolean) => got.users.filter(is).length
  const days = datesIn(range, Date.now(), dateOf, HISTORY_KEPT_DAYS)
    .map((date) => Date.parse(date) / DAY_MS)
    .map((day) => ({ day, active: got.active[day] ?? 0, joined: count((u) => dayOf(u.createdAt) === day) }))
  const today = dayOf(Date.now())
  return (
    <>
      <PageActions>
        <TimeRangePicker offer={TIME} />
      </PageActions>
      <Figures>
        <Figure name="在线" note={`共 ${got.users.length} 个账号`}>
          {count(SHOWS.online[1])}
        </Figure>
        <Figure name="今日活跃">{got.active[today] ?? 0}</Figure>
        <Figure name="新增" note={`今日 ${count((u) => dayOf(u.createdAt) === today)}`}>
          {days.reduce((sum, d) => sum + d.joined, 0)}
        </Figure>
        <Figure name="封禁中">{count(SHOWS.ban[1])}</Figure>
      </Figures>
      <Part name="活跃与新增">
        <Trend days={days} />
      </Part>
      <Part name="用户">
        <div className="flex flex-wrap gap-2">
          <InputGroup className="min-w-40 flex-1 max-sm:basis-full">
            <InputGroupInput type="search" aria-label="搜索用户" placeholder="昵称、用户名或账号 ID" autoComplete="off" value={words} onChange={(e) => setWords(e.target.value)} />
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
          </InputGroup>
          <Choice name="状态" all={SHOWS} value={show} onValue={setShow} />
          <Choice name="排序" all={SORTS} value={sort} onValue={setSort} />
        </div>
        {users.length ? <UserTable users={users.slice(0, most)} /> : <p className="py-6 text-center text-sm text-muted-foreground">无符合条件的用户</p>}
        {users.length > most && (
          <Button variant="outline" className="self-center" onClick={() => setMost(most + PAGE)}>
            加载更多
          </Button>
        )}
      </Part>
    </>
  )
}

const UserTable = ({ users }: { users: readonly UserRow[] }) => (
  <Table>
    <TableHeader className="max-md:hidden">
      <TableRow>
        <TableHead className="pl-0">用户</TableHead>
        <TableHead>状态</TableHead>
        <TableHead className="text-right">等级</TableHead>
        <TableHead className="text-right">金币</TableHead>
        <TableHead className="pl-6">位置</TableHead>
        <TableHead>最近上线</TableHead>
        <TableHead className="pr-0 max-lg:hidden">注册时间</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {users.map((u) => (
        <TableRow key={u.id} className={cn(STACKED, 'cursor-pointer align-middle max-md:gap-y-1')} onClick={() => openPage(`users/${u.id}`)}>
          <TableCell className="pl-0 max-md:mr-auto max-md:min-w-0">
            <button type="button" className="flex max-w-60 min-w-0 flex-col rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              <span className="max-w-full truncate font-medium">{u.name}</span>
              <span className="max-w-full truncate font-mono text-xs text-muted-foreground">@{u.username}</span>
            </button>
          </TableCell>
          <TableCell>
            <Standings of={standingOf(u)} />
          </TableCell>
          {/* (On a phone, where they are takes a line of its own, and when they joined is on their page.) */}
          <TableCell className="text-right tabular-nums max-md:order-2">{u.now ? <><span className="text-muted-foreground md:hidden">等级 </span>{u.now.level}</> : <None />}</TableCell>
          <TableCell className="text-right max-md:order-2">{u.now ? <Money n={u.now.coins} className="align-middle" /> : <None />}</TableCell>
          <TableCell className="md:pl-6 max-md:order-1 max-md:basis-full max-md:whitespace-normal">{u.now ? whereabouts(u.now.place, u.now.at) : <None />}</TableCell>
          <TableCell className="tabular-nums max-md:order-3 max-md:ml-auto max-md:text-muted-foreground">{u.now?.isOnline ? '当前在线' : u.now?.visit ? minuteOf(u.now.visit.seenAt) : <None />}</TableCell>
          <TableCell className="pr-0 text-muted-foreground tabular-nums max-lg:hidden">{minuteOf(u.createdAt)}</TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
)
const None = () => <span className="text-muted-foreground max-md:hidden">—</span>
