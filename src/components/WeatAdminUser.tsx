import { type ReactNode, useCallback, useState } from 'react'
import { ChevronDown } from 'lucide-react'

import { PageActions } from '@/components/AdminShell'
import { ALL_TIME, type TimeOffer, TimeRangePicker, useTimeRange } from '@/components/TimeRangePicker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useGearPictures } from '@/components/WeatAdminGoods'
import { askLog, LogTable, Pages, STACKED, usePages } from '@/components/WeatAdminLog'
import { Figure, Figures, Money, Part, Tells } from '@/components/WeatAdminParts'
import { NotLoaded } from '@/components/WeatAdminSection'
import { type Act, SANCTIONED, UserAct } from '@/components/WeatAdminUserActs'
import { minuteOf, Standings, useAsked, whereabouts } from '@/components/WeatAdminUserParts'
import { GearName } from '@/components/WeatGearName'
import { textOf } from '@/i18n'
import { LOG_PAGE, type LogEntry } from '@/shared/adminLog'
import { timeText } from '@/shared/timeRange'
import { ATTRIBUTE_KINDS, freePoints, levelOf, POINTS_MAX } from '@/weat/attributes'
import type { Where } from '@/weat/changes'
import { WEAR_PLACES, type WearPlace } from '@/weat/clothes'
import { EFFECT_KINDS, effectOf } from '@/weat/effectKinds'
import { errandSaid } from '@/weat/errands'
import type { Player } from '@/weat/game'
import { gearIn, isSpoiled, NO_SLOT, type Pack, type Stack } from '@/weat/gear'
import { STORES } from '@/weat/home'
import type { Life } from '@/weat/net'
import type { CoinsBy } from '@/weat/notes'
import { affixName, attributeName, causeText, effectName, gearName, placeName, wearName } from '@/weat/say'
import { healthMost, loadMost, loadOf } from '@/weat/stats'
import { HISTORY_KEPT_DAYS, HISTORY_PAGE, type HistoryKind, type Kept, type Sanctions, SANCTIONS, type UserNow, type Visit } from '@/weat/users'

// One of Weat's players on its admin page (WeatAdminUsers.tsx): how they are now, what they have, where their coins came from and
// went, how their lives ended, and what admins did to them. What may be done to them is in WeatAdminUserActs.tsx.

const ASKED_EVERY_MS = 5000
const NOTED_TIME: TimeOffer = { ...ALL_TIME, keptDays: HISTORY_KEPT_DAYS }
/** What of them is told by when it was. */
const TIMES: Partial<Record<string, TimeOffer>> = { coins: NOTED_TIME, lives: NOTED_TIME, log: ALL_TIME }

export function OneUser({ id, isOpen }: { id: string; isOpen: boolean }) {
  const time = useTimeRange(NOTED_TIME)
  const { got, reload } = useAsked<UserNow>(`/api/weat/users/${id}${time ? `?time=${timeText(time)}` : ''}`, isOpen, ASKED_EVERY_MS)
  const [act, setAct] = useState<Act | null>(null)
  /** So many things done here: what is told of the past is then asked for anew. */
  const [done, setDone] = useState(0)
  const [tab, setTab] = useState('now')
  const pictures = useGearPictures()
  if (got === 'failed') return <NotLoaded onAgain={() => void reload()} />
  if (!got) return null
  const { user, player, isSelf, isOnline } = got
  const none = <p className="py-6 text-center text-sm text-muted-foreground">该用户尚未进入游戏</p>
  const tabs: [id: string, name: string, shown: ReactNode][] = [
    ['now', '概况', <Now key="now" of={got} onAct={setAct} />],
    ['things', '物品', player ? <Things key="things" {...{ player, pictures }} onAct={setAct} /> : none],
    ['coins', '金币', player ? <Coins key={done} {...{ id, player, isOpen }} flow={got.coins} onAct={setAct} /> : none],
    ['lives', '战斗', player ? <Lives key="lives" {...{ id, player, isOpen }} /> : none],
    ['log', '操作记录', <Log key={done} {...{ id, isOpen }} />],
  ]
  return (
    <>
      <PageActions>
        {TIMES[tab] && <TimeRangePicker offer={TIMES[tab]} />}
        <Acts of={got} onAct={setAct} />
      </PageActions>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="min-w-0 truncate text-xl font-semibold">{user.name}</h2>
        <span className="font-mono text-muted-foreground">@{user.username}</span>
        {isSelf && <Badge variant="secondary">当前账号</Badge>}
        <Standings of={{ ban: user.ban, mute: user.mute, isOnline, isNew: !player }} />
      </div>
      <Tabs value={tab} onValueChange={(to) => setTab(to as string)} className="min-w-0 gap-4">
        <TabsList className="max-sm:w-full">
          {tabs.map(([value, name]) => (
            <TabsTrigger key={value} value={value} className="sm:px-4">
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map(([value, , shown]) => (
          <TabsContent key={value} value={value} className="flex flex-col gap-4 lg:gap-6">
            {shown}
          </TabsContent>
        ))}
      </Tabs>
      {act && <UserAct act={act} user={user} coins={player?.coins ?? 0} pictures={pictures} onDone={() => (setDone((n) => n + 1), void reload())} onClose={() => setAct(null)} />}
    </>
  )
}

/** What may be done to them, but for their things and coins, which are changed where they are shown. */
function Acts({ of: { user, player, isOnline, isSelf }, onAct }: { of: UserNow; onAct: (act: Act) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
        操作
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="shadcn min-w-40">
        <DropdownMenuItem disabled={!player} onClick={() => onAct({ is: 'move' })}>
          传送至安全地点
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!isOnline} onClick={() => onAct({ is: 'fix' })}>
          修正位置
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={!isOnline || isSelf} onClick={() => onAct({ is: 'kick' })}>
          强制下线
        </DropdownMenuItem>
        {(['mute', 'ban'] as const).map((kind) =>
          user[kind] ? (
            <DropdownMenuItem key={kind} onClick={() => onAct({ is: `un${kind}` })}>
              解除{SANCTIONED[kind].name}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem key={kind} variant="destructive" disabled={isSelf} onClick={() => onAct({ is: kind })}>
              {SANCTIONED[kind].name}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const spanText = (s: number) => {
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60]
  return h ? `${h} 小时 ${m} 分` : m ? `${m} 分` : `${Math.floor(s)} 秒`
}
const NONE = <span className="font-normal text-muted-foreground">无</span>

// ── How they are ──

function Now({ of: { user, player, isOnline, isDown, visits }, onAct }: { of: UserNow; onAct: (act: Act) => void }) {
  const laid = SANCTIONS.filter((kind) => user[kind])
  return (
    <>
      {laid.length > 0 && (
        <Part name="限制">
          {laid.map((kind) => (
            <Laid key={kind} kind={kind} of={user[kind]!} onLift={() => onAct({ is: `un${kind}` })} />
          ))}
        </Part>
      )}
      {player && <State {...{ player, isOnline, isDown }} />}
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-2">
        <Part name="账号">
          <Tells name="账号 ID">
            <span className="font-mono text-xs break-all">{user.id}</span>
          </Tells>
          <Tells name="注册时间">
            <span className="tabular-nums">{minuteOf(user.createdAt)}</span>
          </Tells>
        </Part>
        <Part name="设备与在线记录">{visits.length ? <Visits visits={visits} isOnline={isOnline} /> : <p className="py-2 text-center text-sm text-muted-foreground">暂无记录</p>}</Part>
      </div>
    </>
  )
}

const Laid = ({ kind, of: { reason, until }, onLift }: { kind: (typeof SANCTIONS)[number]; of: NonNullable<Sanctions['ban']>; onLift: () => void }) => (
  <div className="flex items-center gap-3">
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="font-medium">
        {SANCTIONED[kind].name} <span className="font-normal text-muted-foreground tabular-nums">{until === null ? '永久' : `至 ${minuteOf(until)}`}</span>
      </span>
      <span className="text-sm wrap-anywhere">{reason}</span>
    </div>
    <Button variant="outline" size="sm" onClick={onLift}>
      解除
    </Button>
  </div>
)

function State({ player: p, isOnline, isDown }: { player: Player; isOnline: boolean; isDown: boolean }) {
  const { level, into, need } = levelOf(p.xp ?? 0)
  const self = { ...p, points: p.points ?? {}, worn: p.worn ?? {}, effects: p.effects ?? {} }
  const effects = EFFECT_KINDS.filter((k) => k in self.effects)
  const stamina = p.stamina && `${Math.round(p.stamina.left)} / ${Math.round(p.stamina.most)}`
  const inHand = p.hand === NO_SLOT ? null : p.pack[p.hand]
  const place = p.inRoom?.place ?? null
  return (
    <>
      <Figures>
        <Figure name="等级" note={need > 0 ? `经验 ${into} / ${need}` : '已满级'}>
          {level}
        </Figure>
        <Figure name="金币">
          <Money n={p.coins ?? 0} />
        </Figure>
        <Figure name="生命" note={isDown && '已倒下'}>
          {Math.round(p.health)} / {healthMost(self).value}
        </Figure>
        <Figure name="体力">{stamina ?? '—'}</Figure>
      </Figures>
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-2">
        <Part name="角色状态">
          <Tells name={isOnline ? '当前位置' : '离线位置'}>{whereabouts(place, p)}</Tells>
          <Tells name="坐标">
            <span className="tabular-nums">
              {Math.round(p.x)}, {Math.round(p.z)}
            </span>
          </Tells>
          <Tells name="住所">{p.flat ? placeName(p.flat) || p.flat : NONE}</Tells>
          <Tells name="负重">
            <span className="tabular-nums">
              {loadOf(self).toFixed(1)} / {loadMost(self).value.toFixed(1)} kg
            </span>
          </Tells>
          <Tells name="手持">{inHand ? <GearName stack={inHand} /> : NONE}</Tells>
          <Tells name="效果">
            {effects.length ? (
              <span className="flex flex-wrap justify-end gap-1.5">
                {effects.map((k) => (
                  <Badge key={k} variant={effectOf(k).isGood ? 'secondary' : 'destructive'}>
                    {effectName(k)}
                  </Badge>
                ))}
              </span>
            ) : (
              NONE
            )}
          </Tells>
          <Tells name="当前任务">{p.errand ? textOf(errandSaid(p.errand)) : p.job ? `搬运（${placeName(p.job)}）` : NONE}</Tells>
        </Part>
        <Part name="属性">
          {ATTRIBUTE_KINDS.map((k) => {
            const n = self.points[k] ?? 0
            return (
              <div key={k} className="grid grid-cols-[3rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm">
                <span className="text-muted-foreground">{attributeName(k)}</span>
                <span aria-hidden className="h-2 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-chosen" style={{ width: `${(n / POINTS_MAX) * 100}%` }} />
                </span>
                <span className="text-right font-medium tabular-nums">
                  {n} / {POINTS_MAX}
                </span>
              </div>
            )
          })}
          <Tells name="未分配">
            <span className="tabular-nums">{freePoints(p.xp ?? 0, self.points)}</span>
          </Tells>
        </Part>
      </div>
    </>
  )
}

const Visits = ({ visits, isOnline }: { visits: readonly Visit[]; isOnline: boolean }) => (
  <ul className="-my-2 flex flex-col divide-y">
    {visits.map((v, i) => (
      <li key={v.cameAt} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2.5 text-sm">
        <span className="font-medium">{v.device}</span>
        <span className="text-muted-foreground tabular-nums">
          {minuteOf(v.cameAt)}，{isOnline && i === 0 ? '当前在线' : `时长 ${spanText((v.seenAt - v.cameAt) / 1000)}`}
        </span>
      </li>
    ))}
  </ul>
)

// ── What they have ──

const PLACES: Record<Where, string> = { pack: '背包', worn: '穿戴', cupboard: '橱柜', fridge: '冰箱', dress: '衣柜' }
type Held = { slot: number | WearPlace; stack: Stack }
const heldIn = (pack: Pack): Held[] => pack.flatMap((stack, slot) => (stack ? [{ slot, stack }] : []))
function Things({ player: p, pictures, onAct }: { player: Player; pictures: Record<string, string> | null; onAct: (act: Act) => void }) {
  const worn = WEAR_PLACES.flatMap((slot): Held[] => (p.worn?.[slot] ? [{ slot, stack: { kind: p.worn[slot]!, n: 1 } }] : []))
  const all: [Where, Held[], number][] = [['pack', heldIn(p.pack), p.pack.length], ['worn', worn, WEAR_PLACES.length], ...(Object.keys(STORES) as (keyof typeof STORES)[]).map((w): [Where, Held[], number] => [w, heldIn(p.store?.[w] ?? []), STORES[w]])]
  return (
    <>
      {/* (What they have at home is there only if there is any.) */}
      {all.filter(([where, held]) => held.length || where === 'pack' || where === 'worn').map(([where, held, places]) => (
        <Part
          key={where}
          name={
            <>
              {PLACES[where]}{' '}
              <span className="font-normal text-muted-foreground tabular-nums">
                {held.length} / {places}
              </span>
            </>
          }
          action={
            where === 'pack' && (
              <Button size="sm" onClick={() => onAct({ is: 'give' })}>
                发放物品
              </Button>
            )
          }
        >
          {held.length ? (
            <ul className="grid gap-x-6 gap-y-1 md:grid-cols-2 2xl:grid-cols-3">
              {held.map(({ slot, stack }) => (
                <li key={slot} className="flex min-h-12 items-center gap-2.5 text-sm">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">{pictures && <img src={pictures[stack.kind]} alt="" draggable={false} className="size-8" />}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="leading-5">
                      <GearName stack={stack} />
                      {stack.n > 1 && <span className="tabular-nums"> ×{stack.n}</span>}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">{where === 'worn' ? wearName(slot as WearPlace) : aboutOf(stack)}</span>
                  </span>
                  <Button variant="ghost" size="sm" className="-mr-2.5" aria-label={`收回${gearName(stack.kind)}`} onClick={() => onAct({ is: 'take', from: { from: where, slot, kind: stack.kind, q: stack.q ?? 0 }, stack })}>
                    收回
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-2 text-center text-sm text-muted-foreground">暂无物品</p>
          )}
        </Part>
      ))}
    </>
  )
}
/** How a thing is: its rounds, how far it is worn, what is on it, and whether it has gone bad. */
function aboutOf(s: Stack) {
  const gear = gearIn(s)
  const hits = 'hits' in gear ? gear.hits : 0
  return [gear.is === 'gun' && `弹药 ${s.loaded ?? 0} / ${gear.holds}`, s.left !== undefined && s.left < hits && `耐久 ${Math.round((s.left / hits) * 100)}%`, isSpoiled(s, Date.now()) && '已变质', ...(s.affixes ?? []).map(({ id }) => affixName(id))].filter(Boolean).join('，')
}

// ── What is written down of them ──

function useNotes(id: string, of: HistoryKind, isOpen: boolean) {
  const time = useTimeRange(NOTED_TIME)
  return usePages<Kept>(
    useCallback(
      async (before) => {
        const res = await fetch(`/api/weat/users/${id}/notes?of=${of}${time ? `&time=${timeText(time)}` : ''}${before ? `&before=${before.no}` : ''}`, { cache: 'no-store' }).catch(() => null)
        return res?.ok ? ((await res.json()) as { notes: Kept[] }).notes : null
      },
      [id, of, time],
    ),
    HISTORY_PAGE,
    isOpen,
  )
}

const WHY: Record<CoinsBy['why'], string> = { errand: '任务报酬', work: '搬运报酬', found: '拾取', lost: '倒下掉落', surgery: '手术', points: '重置属性', admin: '管理员调整', sale: '出售', purchase: '购买', treatment: '治疗' }
const aboutCoins = (by: CoinsBy) => {
  if (by.why === 'sale' || by.why === 'purchase') return `${gearName(by.kind)} ×${by.n}，${placeName(by.place)}`
  if (by.why === 'treatment') return by.what === 'wounds' ? '外伤' : effectName(by.what)
  return ''
}
function Coins({ id, player, flow, isOpen, onAct }: { id: string; player: Player; flow: UserNow['coins']; isOpen: boolean; onAct: (act: Act) => void }) {
  const notes = useNotes(id, 'coins', isOpen)
  return (
    <>
      <div className="grid grid-cols-2 gap-3 *:first:max-sm:col-span-2 sm:grid-cols-3 lg:gap-4">
        <Figure name="余额">
          <Money n={player.coins ?? 0} />
        </Figure>
        <Figure name="收入">
          <Money n={flow.earned} />
        </Figure>
        <Figure name="支出">
          <Money n={flow.spent} />
        </Figure>
      </div>
      <Part
        name="金币流水"
        action={
          <Button size="sm" onClick={() => onAct({ is: 'coins' })}>
            调整金币
          </Button>
        }
      >
        <Pages of={notes}>
          {(all) => (
            <Table>
              <TableHeader className="max-md:hidden">
                <TableRow>
                  <TableHead className="pl-0">时间</TableHead>
                  <TableHead>类型</TableHead>
                  <TableHead className="w-full">内容</TableHead>
                  <TableHead className="pr-0 text-right">变动</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {all.map(
                  (k) =>
                    k.is === 'coins' && (
                      <TableRow key={k.no} className={STACKED}>
                        <TableCell className="pl-0 text-muted-foreground tabular-nums max-md:order-4 max-md:ml-auto">{minuteOf(k.at)}</TableCell>
                        <TableCell className="font-medium max-md:order-1">{WHY[k.by.why]}</TableCell>
                        <TableCell className="whitespace-normal max-md:order-3">{aboutCoins(k.by)}</TableCell>
                        <TableCell className="pr-0 text-right font-medium max-md:order-2 max-md:mr-auto">
                          <span className="inline-flex items-center gap-1 align-middle tabular-nums">
                            {k.coins < 0 ? '−' : '+'}
                            <Money n={Math.abs(k.coins)} />
                          </span>
                        </TableCell>
                      </TableRow>
                    ),
                )}
              </TableBody>
            </Table>
          )}
        </Pages>
      </Part>
    </>
  )
}

const lifeTold = (life: Life) => `存活 ${spanText(life.s)}，击毁智械 ${life.slain}，击败玩家 ${life.felled}，获得金币 ${+life.coins.toFixed(2)}`
function Lives({ id, player: { life }, isOpen }: { id: string; player: Player; isOpen: boolean }) {
  const notes = useNotes(id, 'lives', isOpen)
  return (
    <>
      <Figures>
        <Figure name="本次存活">{spanText(life.s)}</Figure>
        <Figure name="本次击毁智械">{life.slain}</Figure>
        <Figure name="本次击败玩家">{life.felled}</Figure>
        <Figure name="本次获得金币">
          <Money n={life.coins} />
        </Figure>
      </Figures>
      <Part name="战斗记录">
        <Pages of={notes}>
          {(all) => (
            <ul className="-my-2 flex flex-col divide-y">
              {all.map(
                (k) =>
                  k.is !== 'coins' && (
                    <li key={k.no} className="flex flex-col gap-0.5 py-2.5 text-sm">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-medium">{k.is === 'fell' ? `倒下：${causeText(k.cause, id)}` : `击败玩家：${k.who.name}`}</span>
                        <span className="text-muted-foreground tabular-nums">{minuteOf(k.at)}</span>
                      </span>
                      {k.is === 'fell' && (
                        <span className="text-muted-foreground tabular-nums">
                          {whereabouts(null, k)}；{lifeTold(k.life)}
                        </span>
                      )}
                    </li>
                  ),
              )}
            </ul>
          )}
        </Pages>
      </Part>
    </>
  )
}

function Log({ id, isOpen }: { id: string; isOpen: boolean }) {
  const time = useTimeRange(ALL_TIME)
  const log = usePages(useCallback((before?: LogEntry) => askLog('all', { time, before: before?.id, about: id }), [id, time]), LOG_PAGE, isOpen)
  return (
    <Part name="操作记录">
      <Pages of={log}>{(entries) => <LogTable entries={entries} />}</Pages>
    </Part>
  )
}
