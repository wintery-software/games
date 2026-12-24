import { createContext, type ReactNode, useCallback, useContext, useEffect, useId, useMemo, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { ChevronsUpDown, Download, Plus } from 'lucide-react'
import * as z from 'zod'

import { PageActions } from '@/components/AdminShell'
import { when } from '@/components/Reports'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from '@/components/ui/item'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { Figure, Figures, Part, Tells, useNow } from '@/components/WeatAdminParts'
import { NotAdmin, NotLoaded } from '@/components/WeatAdminSection'
import { A_DAY, ASSET_KINDS, type AssetKind, assetsOf, type AssetsNow, type AssetTask, assetTold, isOver, kindOf, type Making, mayAct, SIDES, subjectOf, TASK_ACTS, TASK_STATES, type TaskAct, type TaskState, WISH_MOST } from '@/weat/assets'
import { GEAR_KINDS } from '@/weat/gear'
import { gearName, placeName } from '@/weat/say'

// What of Weat is to be made anew by hand (weat/assets.ts; worker/weatAssets.ts), on its admin page (WeatAdmin.tsx): the
// tasks and how each stands, how a thing was and would be, side by side, and whether they are made by themselves. A change on
// another page that leaves something as it was, though it no longer fits, asks here which of it is to be made (`askAssets`).

const assetName = (asset: string) => assetTold(asset, placeName, gearName)

// ── The sounds there are ──

type Sound = { seconds: number; verdict?: string; variants?: number; when: string; sound: string }
let sounds: Promise<Record<string, Sound>> | null = null
export const soundsListed = (): Promise<Record<string, Sound>> =>
  (sounds ??= fetch('/assets/sounds/sounds.json')
    .then((res) => res.json() as Promise<{ sounds: Record<string, Sound> }>)
    .then((list) => list.sounds)
    .catch(() => ((sounds = null), {})))
function useSounds() {
  const [all, setAll] = useState<Record<string, Sound>>({})
  useEffect(() => void soundsListed().then(setAll), [])
  return all
}

// ── The tasks, as they are now ──

const LOOK_BUSY_MS = 8000
const LOOK_MS = 30_000
export type Assets = { now: AssetsNow | 'failed' | null; load: () => Promise<void>; send: (path: string, body: object, method?: string) => Promise<boolean> }
/** They are asked for again and again, whichever page is shown. */
export function useAssets(isOn: boolean): Assets {
  const [now, setNow] = useState<Assets['now']>(null)
  const load = useCallback(async () => {
    const res = await fetch('/api/weat/assets', { cache: 'no-store' }).catch(() => null)
    const got = res?.ok ? ((await res.json()) as AssetsNow) : null
    setNow((was) => got ?? was ?? 'failed')
  }, [])
  const send = useCallback<Assets['send']>(
    async (path, body, method = 'POST') => {
      const res = await fetch(`/api/weat/assets${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
      await load()
      return !!res?.ok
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
const State = ({ state }: { state: TaskState }) => (
  <Badge variant={state === 'failed' ? 'destructive' : 'outline'} className="shrink-0">
    {DOTS[state] && <span aria-hidden className={`size-1.5 rounded-full ${DOTS[state]}`} />}
    {TASK_STATES[state]}
  </Badge>
)

export function WeatAdminAssets() {
  const { now, load } = useContext(AssetsContext)!
  const [isAdding, setIsAdding] = useState(false)
  if (now === 'failed') return <NotLoaded onAgain={() => void load()} />
  if (!now) return null
  if (!now.canEdit) return <NotAdmin />
  const { tasks, making } = now
  const count = (state: TaskState) => tasks.filter((t) => t.state === state).length
  const ready = tasks.filter((t) => t.state === 'ready')
  const open = tasks.filter((t) => !isOver(t.state) && t.state !== 'ready')
  const over = tasks.filter((t) => isOver(t.state))
  return (
    <>
      <PageActions>
        <Button size="sm" onClick={() => setIsAdding(true)}>
          <Plus />
          新增任务
        </Button>
      </PageActions>
      <Figures>
        <Figure name="待确认">{ready.length}</Figure>
        <Figure name="制作中">{count('making') + count('approved')}</Figure>
        <Figure name="等待">{count('waiting')}</Figure>
        <Figure name="24 小时内已制作" note={making.isOn && `上限 ${making.aDay}`}>
          {making.today}
        </Figure>
      </Figures>
      {ready.map((t) => (
        <Ready key={`${t.id} ${t.changedAt}`} task={t} />
      ))}
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Tabs defaultValue="open" className="min-w-0 gap-4">
          <div className="flex items-center justify-between gap-3">
            <TabsList>
              <TabsTrigger value="open" className="sm:px-4">
                进行中
              </TabsTrigger>
              <TabsTrigger value="over" className="sm:px-4">
                已结束
              </TabsTrigger>
            </TabsList>
            <SoundList tasks={tasks.filter((t) => t.state === 'astra')} />
          </div>
          {(
            [
              ['open', open],
              ['over', over],
            ] as const
          ).map(([value, list]) => (
            <TabsContent key={value} value={value}>
              {list.length ? (
                <ItemGroup className="gap-2">
                  {list.map((t) => (
                    <OneTask key={t.id} task={t} />
                  ))}
                </ItemGroup>
              ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">暂无任务</p>
              )}
            </TabsContent>
          ))}
        </Tabs>
        <MakingPart making={making} />
      </div>
      <Dialog open={isAdding} onOpenChange={setIsAdding}>
        <DialogContent showCloseButton={false} className={DIALOG}>
          <DialogTitle>新增任务</DialogTitle>
          <TaskForm taken={tasks.filter((t) => !isOver(t.state)).map((t) => t.asset)} onDone={() => setIsAdding(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}
const DIALOG = 'shadcn max-h-[calc(100%-1rem)] overflow-y-auto max-sm:top-[max(1rem,env(safe-area-inset-top))] max-sm:translate-y-0 landscape-phone:top-2 landscape-phone:translate-y-0'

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
    setHasFailed(!(await send(`/${id}`, { act: what, note })))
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
function MakingPart({ making: { isOn, aDay, seenAt } }: { making: Making }) {
  const { send } = useContext(AssetsContext)!
  const now = useNow(30_000)
  const set = (to: Partial<Making>) => void send('/making', { isOn, aDay, ...to }, 'PUT')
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

// ── A new one ──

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
function WishForm({ name, done, first = '', isIdle, onDone, children }: { name: string; done: string; first?: string; /** There is nothing to send yet. */ isIdle?: boolean; onDone: (wish: string) => Promise<boolean>; children?: ReactNode }) {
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

const Confirmed = ({ sound }: { sound?: Sound }) => sound?.verdict === 'confirmed' && <Badge variant="outline">已确认</Badge>
/** One asset, chosen among all, and what is to become of it. `taken`: those with a task open. */
function TaskForm({ taken, onDone }: { taken: readonly string[]; onDone: () => void }) {
  const { send } = useContext(AssetsContext)!
  const id = useId()
  const all = useSounds()
  const [asset, setAsset] = useState<string | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const free = [...assetsOf(GEAR_KINDS), ...Object.keys(all).map((s) => `sound/${s}`)].filter((a) => !taken.includes(a))
  return (
    <WishForm name="制作要求" done="加入队列" isIdle={!asset} onDone={async (wish) => (await send('', { assets: [asset], wish })) && (onDone(), true)}>
      <Field className="gap-1.5">
        <FieldLabel htmlFor={id}>素材</FieldLabel>
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverTrigger render={<Button id={id} type="button" variant="outline" className="w-full justify-between" />}>
            <span className="truncate">{asset ? assetName(asset) : '请选择'}</span>
            <ChevronsUpDown className="text-muted-foreground" />
          </PopoverTrigger>
          <PopoverContent align="start" className="shadcn w-(--anchor-width) p-1">
            {/* (What holds the words as typed: not every one that has their letters somewhere.) */}
            <Command filter={(value, words) => +value.toLowerCase().includes(words.trim().toLowerCase())}>
              <CommandInput placeholder="搜索" />
              <CommandList>
                <CommandEmpty>无符合条件的素材</CommandEmpty>
                {(Object.keys(ASSET_KINDS) as AssetKind[]).map((kind) => (
                  <CommandGroup key={kind} heading={ASSET_KINDS[kind]}>
                    {free
                      .filter((a) => kindOf(a) === kind)
                      .map((a) => (
                        <CommandItem key={a} value={`${assetName(a)} ${a}`} data-checked={a === asset} onSelect={() => (setAsset(a), setIsOpen(false))}>
                          <span className="truncate">{assetName(a)}</span>
                          <Confirmed sound={kind === 'sound' ? all[subjectOf(a)] : undefined} />
                        </CommandItem>
                      ))}
                  </CommandGroup>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </Field>
    </WishForm>
  )
}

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
        <WishForm key={asked.cause} name="制作要求" done="加入队列" first={asked.cause} isIdle={!chosen.length} onDone={async (wish) => (await send('', { assets: chosen, wish, cause: asked.cause })) && (setIsOpen(false), true)}>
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
