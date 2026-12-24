import { createContext, type ReactNode, useCallback, useContext, useEffect, useId, useMemo, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { Download } from 'lucide-react'
import * as z from 'zod'

import { sendAdmin } from '@/components/AuditReason'
import { when } from '@/components/Reports'
import { Badge } from '@/components/ui/badge'
import { ALL_TIME, useTimeRange } from '@/components/TimeRangePicker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from '@/components/ui/item'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Figure, Figures, Part, Tells, useNow } from '@/components/WeatAdminParts'
import ICON_SOURCE from '@/components/weatIcons.ts?raw'
import { stretchOf } from '@/shared/timeRange'
import { A_DAY, ASSET_KINDS, type AssetsNow, type AssetTask, assetTold, isOver, kindOf, type Making, mayAct, SIDES, subjectOf, TASK_ACTS, TASK_STATES, type TaskAct, type TaskState, WISH_MOST } from '@/weat/assets'
import { iconOf } from '@/weat/iconList'
import { gearName, placeName } from '@/weat/say'

// What of Weat is to be made anew by hand (weat/assets.ts; worker/weatAssets.ts), on its admin page (WeatAdmin.tsx; what there is: WeatAdminLibrary.tsx): the
// tasks and how each stands, how a thing was and would be, side by side, and whether they are made by themselves. A change on
// another page that leaves something as it was, though it no longer fits, asks here which of it is to be made (`askAssets`).

export const assetName = (asset: string) => iconOf(asset, ICON_SOURCE)?.name ?? assetTold(asset, placeName, gearName)

// ── The sounds there are ──

export type Sound = { seconds: number; verdict?: string; variants?: number; when: string; sound: string }
let sounds: Promise<Record<string, Sound>> | null = null
export const soundsListed = (): Promise<Record<string, Sound>> =>
  (sounds ??= fetch('/assets/sounds/sounds.json')
    .then((res) => res.json() as Promise<{ sounds: Record<string, Sound> }>)
    .then((list) => list.sounds)
    .catch(() => ((sounds = null), {})))
export function useSounds() {
  const [all, setAll] = useState<Record<string, Sound>>({})
  useEffect(() => void soundsListed().then(setAll), [])
  return all
}

// ── The tasks, as they are now ──

const LOOK_BUSY_MS = 8000
const LOOK_MS = 30_000
export type Assets = { now: AssetsNow | 'failed' | null; load: () => Promise<void>; /** `reason`: why, where it is said already. False: it was refused. */ send: (path: string, body: object, how?: { method?: 'PUT'; reason?: string }) => Promise<boolean> }
/** They are asked for again and again, whichever page is shown. */
export function useAssets(isOn: boolean): Assets {
  const [now, setNow] = useState<Assets['now']>(null)
  const load = useCallback(async () => {
    const res = await fetch('/api/weat/assets', { cache: 'no-store' }).catch(() => null)
    const got = res?.ok ? ((await res.json()) as AssetsNow) : null
    setNow((was) => got ?? was ?? 'failed')
  }, [])
  const send = useCallback<Assets['send']>(
    async (path, body, how) => {
      const res = await sendAdmin(`/api/weat/assets${path}`, body, how)
      await load()
      return res === undefined || !!res?.ok
    },
    [load],
  )
  const isBusy = !!now && now !== 'failed' && now.tasks.some((t) => t.state === 'making' || t.state === 'approved')
  useEffect(() => {
    if (!isOn) return
    void load()
    const timer = setInterval(() => document.hidden || void load(), isBusy ? LOOK_BUSY_MS : LOOK_MS)
    return () => clearInterval(timer)
  }, [isOn, isBusy, load])
  return useMemo(() => ({ now, load, send }), [now, load, send])
}
export const AssetsContext = createContext<Assets | null>(null)
/** So many await an admin's word. */
export const readyIn = ({ now }: Assets) => (now && now !== 'failed' ? now.tasks.filter((t) => t.state === 'ready').length : 0)

const DOTS: Partial<Record<TaskState, string>> = { waiting: 'bg-muted-foreground', astra: 'bg-muted-foreground', making: 'bg-chosen', approved: 'bg-chosen', ready: 'bg-warning', replaced: 'bg-good' }
export const State = ({ state }: { state: TaskState }) => (
  <Badge variant={state === 'failed' ? 'destructive' : 'outline'} className="shrink-0">
    {DOTS[state] && <span aria-hidden className={`size-1.5 rounded-full ${DOTS[state]}`} />}
    {TASK_STATES[state]}
  </Badge>
)

/** When what is over was so. */
export function useIsThen() {
  const range = useTimeRange(ALL_TIME)
  const { from, to } = range ? stretchOf(range, Date.now()) : { from: 0, to: Infinity }
  return (at: number) => at >= from && at < to
}
/** What is asked for: what awaits a word, what is being made, and whether that goes on by itself. */
export function OpenTasks({ tasks, making, runs }: AssetsNow) {
  const isThen = useIsThen()
  const count = (state: TaskState) => tasks.filter((t) => t.state === state).length
  const ready = tasks.filter((t) => t.state === 'ready')
  return (
    <>
      <Figures>
        <Figure name="待确认">{ready.length}</Figure>
        <Figure name="制作中">{count('making') + count('approved')}</Figure>
        <Figure name="等待">{count('waiting')}</Figure>
        <Figure name="制作次数" note={`已替换 ${tasks.filter((t) => t.state === 'replaced' && isThen(t.changedAt)).length}`}>
          {runs.filter(isThen).length}
        </Figure>
      </Figures>
      {ready.map((t) => (
        <Ready key={`${t.id} ${t.changedAt}`} task={t} />
      ))}
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Part name="队列" action={<SoundList tasks={tasks.filter((t) => t.state === 'astra')} />}>
          <TaskList tasks={tasks.filter((t) => !isOver(t.state) && t.state !== 'ready')} />
        </Part>
        <MakingPart making={making} />
      </div>
    </>
  )
}
export const TaskList = ({ tasks }: { tasks: readonly AssetTask[] }) =>
  tasks.length ? (
    <ItemGroup className="gap-2">
      {tasks.map((t) => (
        <OneTask key={t.id} task={t} />
      ))}
    </ItemGroup>
  ) : (
    <p className="py-10 text-center text-sm text-muted-foreground">暂无任务</p>
  )
export const DIALOG = 'shadcn max-h-[calc(100%-1rem)] overflow-y-auto max-sm:top-[max(1rem,env(safe-area-inset-top))] max-sm:translate-y-0 landscape-phone:top-2 landscape-phone:translate-y-0'

/** What was asked for, and what came of it. */
function Told({ task: { wish, cause, notes, told, state } }: { task: AssetTask }) {
  const rows: [name: string, text: string][] = [...(cause && cause !== wish ? [['来源', cause] as [string, string]] : []), ['要求', wish], ...notes.map((n): [string, string] => ['退回意见', n]), ...(told ? [[state === 'failed' ? '原因' : '说明', told] as [string, string]] : [])]
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
      {rows.map(([name, text], i) => (
        <div key={i} className="contents">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="wrap-anywhere whitespace-pre-wrap">{text}</dd>
        </div>
      ))}
    </dl>
  )
}
const Kind = ({ asset }: { asset: string }) => <span className="shrink-0 text-sm font-normal text-muted-foreground">{ASSET_KINDS[kindOf(asset)]}</span>

function useAct(id: number) {
  const { send } = useContext(AssetsContext)!
  const [isBusy, setIsBusy] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const act = async (what: TaskAct, note?: string) => {
    setIsBusy(true)
    setHasFailed(!(await send(`/${id}`, { act: what, note }, { reason: note })))
    setIsBusy(false)
  }
  return { act, isBusy, hasFailed }
}

function OneTask({ task }: { task: AssetTask }) {
  const { act, isBusy, hasFailed } = useAct(task.id)
  return (
    <Item variant="outline" size="sm" role="listitem" className="items-start">
      <ItemContent className="min-w-0 gap-2 max-sm:basis-full">
        <ItemTitle className="flex-wrap">
          {assetName(task.asset)}
          <Kind asset={task.asset} />
          <State state={task.state} />
          <span className="text-sm font-normal text-muted-foreground tabular-nums">{when(task.changedAt).slice(0, 16)}</span>
        </ItemTitle>
        <Told task={task} />
        {task.state === 'replaced' && task.pictures && <Compared task={task} />}
        {hasFailed && <FieldError>操作失败</FieldError>}
      </ItemContent>
      <ItemActions className="flex-wrap max-sm:basis-full max-sm:justify-end">
        {(['again', 'settle', 'cancel'] as const)
          .filter((a) => mayAct(a, task.state))
          .map((a) => (
            <Button key={a} size="sm" variant={a === 'cancel' ? 'ghost' : 'outline'} disabled={isBusy} onClick={() => void act(a)}>
              {TASK_ACTS[a].name}
            </Button>
          ))}
      </ItemActions>
    </Item>
  )
}

const SIDE_NAMES = { before: '修改前', after: '修改后' } as const
const Compared = ({ task }: { task: AssetTask }) => (
  <div className="grid gap-3 md:grid-cols-2">
    {SIDES.map((side) => (
      <figure key={side} className="flex flex-col gap-1.5">
        <figcaption className="text-sm text-muted-foreground">{SIDE_NAMES[side]}</figcaption>
        {/* (By when it was made: another is not taken for it.) */}
        <a href={`/api/weat/assets/${task.id}/${side}`} target="_blank" rel="noreferrer">
          <img src={`/api/weat/assets/${task.id}/${side}?${task.changedAt}`} alt={`${assetName(task.asset)}：${SIDE_NAMES[side]}`} loading="lazy" className="w-full rounded-xl bg-muted" />
        </a>
      </figure>
    ))}
  </div>
)

/** One that is made, for an admin to look at. */
function Ready({ task }: { task: AssetTask }) {
  const { act, isBusy, hasFailed } = useAct(task.id)
  const [isReturning, setIsReturning] = useState(false)
  return (
    <Part
      name={
        <span className="flex flex-wrap items-center gap-2">
          {assetName(task.asset)}
          <Kind asset={task.asset} />
          <State state={task.state} />
        </span>
      }
    >
      <Compared task={task} />
      <Told task={task} />
      {hasFailed && <FieldError>操作失败</FieldError>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" className="mr-auto" disabled={isBusy} onClick={() => void act('cancel')}>
          {TASK_ACTS.cancel.name}
        </Button>
        <Button variant="outline" disabled={isBusy} onClick={() => setIsReturning(true)}>
          {TASK_ACTS.return.name}
        </Button>
        <Button disabled={isBusy} onClick={() => void act('approve')}>
          {TASK_ACTS.approve.name}
        </Button>
      </div>
      <Dialog open={isReturning} onOpenChange={setIsReturning}>
        <DialogContent showCloseButton={false} className={DIALOG}>
          <DialogTitle>{TASK_ACTS.return.name}</DialogTitle>
          <WishForm name="意见" done="退回" onDone={async (note) => (await act('return', note), setIsReturning(false), true)} />
        </DialogContent>
      </Dialog>
    </Part>
  )
}

// ── Whether they are made by themselves ──

/** The maker asks every few minutes: not heard of for longer, it does not run. */
const MAKER_GONE_MS = 20 * 60_000
function MakingPart({ making: { isOn, aDay, today, seenAt } }: { making: Making }) {
  const { send } = useContext(AssetsContext)!
  const now = useNow(30_000)
  const set = (to: Partial<Making>) => void send('/making', { isOn, aDay, ...to }, { method: 'PUT' })
  const most = A_DAY.map((n) => ({ value: n, label: `${n} 项` }))
  return (
    <Part name="自动制作" action={<Switch aria-label="自动制作" checked={isOn} onCheckedChange={(to) => set({ isOn: to })} />}>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-muted-foreground">24 小时上限</span>
        <Select value={aDay} items={most} onValueChange={(to) => to && set({ aDay: to })}>
          <SelectTrigger aria-label="24 小时上限" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="shadcn" align="end">
            {most.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Tells name="24 小时内已使用">
        {today} / {aDay}
      </Tells>
      <Tells name="制作程序">{seenAt && now - seenAt < MAKER_GONE_MS ? '已连接' : '未连接'}</Tells>
    </Part>
  )
}

// ── What is for astra ──

/** The sounds asked for, as a list to hand on. */
function SoundList({ tasks }: { tasks: readonly AssetTask[] }) {
  const all = useSounds()
  if (!tasks.length) return null
  const save = () => {
    const parts = tasks.map((t) => {
      const id = subjectOf(t.asset)
      const s = all[id]
      const facts = [s && `- 何时播放：${s.when}`, s && `- 现有描述：${s.sound}`, s && `- 目前时长：${s.seconds} 秒；变体数：${s.variants ?? 1}`, s?.verdict === 'confirmed' && '- 现有声音已确认：新文件须经同意后方可替换', t.cause && t.cause !== t.wish && `- 来源：${t.cause}`, `- 要求：${t.wish}`]
      return `## \`${id}\`\n\n${facts.filter(Boolean).join('\n')}\n`
    })
    const url = URL.createObjectURL(new Blob([`# Weat 音效任务\n\n通用要求见 \`public/assets/sounds/README.md\`。\n\n${parts.join('\n')}`], { type: 'text/markdown' }))
    Object.assign(document.createElement('a'), { href: url, download: 'weat-sounds.md' }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <Button variant="outline" size="sm" onClick={save}>
      <Download />
      音效清单
    </Button>
  )
}

// ── What is asked for, in words ──

const wishField = (name: string) => z.string().trim().min(1, `请输入${name}`).max(WISH_MOST, `最多 ${WISH_MOST} 个字符`)
function WishField({ id, name, value, errors, onBlur, onChange }: { id: string; name: string; value: string; errors: ({ message?: string } | undefined)[]; onBlur: () => void; onChange: (v: string) => void }) {
  return (
    <Field data-invalid={errors.length > 0} className="gap-1.5">
      <FieldLabel htmlFor={id}>{name}</FieldLabel>
      <Textarea id={id} rows={4} aria-invalid={errors.length > 0} value={value} onBlur={onBlur} onChange={(e) => onChange(e.target.value)} />
      {errors.length > 0 && <FieldError errors={errors} />}
    </Field>
  )
}
/** Something said in words, and sent. `children`: what is chosen over it. */
export function WishForm({ name, done, first = '', isIdle, onDone, children }: { name: string; done: string; first?: string; /** There is nothing to send. */ isIdle?: boolean; onDone: (wish: string) => Promise<boolean>; children?: ReactNode }) {
  const id = useId()
  const [hasFailed, setHasFailed] = useState(false)
  const form = useForm({
    defaultValues: { wish: first },
    validators: { onSubmit: z.object({ wish: wishField(name) }) },
    onSubmit: async ({ value }) => setHasFailed(!(await onDone(value.wish.trim()))),
  })
  return (
    <form
      noValidate
      className="flex min-w-0 flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <FieldGroup className="gap-4">
        {children}
        <form.Field name="wish">{(field) => <WishField id={id} name={name} value={field.state.value} errors={field.state.meta.errors} onBlur={field.handleBlur} onChange={field.handleChange} />}</form.Field>
      </FieldGroup>
      {hasFailed && <FieldError>保存失败</FieldError>}
      <DialogFooter className="flex-row justify-end">
        <DialogClose render={<Button type="button" variant="outline" />}>取消</DialogClose>
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(isBusy) => (
            <Button type="submit" disabled={isBusy || isIdle}>
              {done}
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  )
}

export const Confirmed = ({ sound }: { sound?: Sound }) => sound?.verdict === 'confirmed' && <Badge variant="outline">已确认</Badge>
// ── What a change has touched ──

type Asked = { assets: readonly string[]; cause: string }
const ASKED = 'weat-assets-asked'
/** After a change: which of what it left as it was is to be made anew. (Nothing: nothing is asked.) */
export const askAssets = (assets: readonly string[], cause: string) => void (assets.length && dispatchEvent(new CustomEvent<Asked>(ASKED, { detail: { assets, cause } })))
export function AssetsAsked() {
  const { send } = useContext(AssetsContext)!
  const all = useSounds()
  const [asked, setAsked] = useState<Asked | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  /** Those left out: of the sounds, first, what was confirmed. */
  const [out, setOut] = useState<readonly string[]>([])
  useEffect(() => {
    const ask = (e: Event) => {
      const { detail } = e as CustomEvent<Asked>
      setAsked(detail)
      setOut(detail.assets.filter((a) => kindOf(a) === 'sound' && all[subjectOf(a)]?.verdict === 'confirmed'))
      setIsOpen(true)
    }
    addEventListener(ASKED, ask)
    return () => removeEventListener(ASKED, ask)
  }, [all])
  if (!asked) return null
  const chosen = asked.assets.filter((a) => !out.includes(a))
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent showCloseButton={false} className={DIALOG}>
        <DialogTitle>受影响的素材</DialogTitle>
        <WishForm key={asked.cause} name="制作要求" done="加入队列" first={asked.cause} isIdle={!chosen.length} onDone={async (wish) => (await send('', { assets: chosen, wish, cause: asked.cause }, { reason: wish })) && (setIsOpen(false), true)}>
          <ul className="flex flex-col divide-y">
            {asked.assets.map((a) => (
              <li key={a}>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <span className="min-w-0 truncate">{assetName(a)}</span>
                  <Kind asset={a} />
                  <Confirmed sound={kindOf(a) === 'sound' ? all[subjectOf(a)] : undefined} />
                  <Switch className="ml-auto" checked={!out.includes(a)} onCheckedChange={(is) => setOut((o) => (is ? o.filter((x) => x !== a) : [...o, a]))} />
                </label>
              </li>
            ))}
          </ul>
        </WishForm>
      </DialogContent>
    </Dialog>
  )
}
