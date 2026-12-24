import { createContext, type ReactNode, useContext, useRef, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { ChevronsUpDown } from 'lucide-react'
import * as z from 'zod'

import { REASON, ReasonField, sendAdmin } from '@/components/AuditReason'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { GearPicture, Good } from '@/components/WeatAdminGoods'
import { Money, Tells } from '@/components/WeatAdminParts'
import { GearName } from '@/components/WeatGearName'
import { RESULTS } from '@/shared/audit'
import { type Change, COINS_MOST, SAFE_PLACES } from '@/weat/changes'
import { GEAR_KINDS, type GearKind, gearOf, isGraded, type Stack } from '@/weat/gear'
import { GIFT_MOST } from '@/weat/gifts'
import { QUALITIES, type Quality } from '@/weat/quality'
import { gearGrouped, gearName, named, placeName, qualityWord } from '@/weat/say'
import { REASON_MOST, type SanctionKind } from '@/weat/users'

// What the super admin may do to a player, on their page (WeatAdminUser.tsx): each asked for in a dialog, and what is hard
// to undo only once it is confirmed.

/** Which is open; `take`: that thing, out of there. */
export type Act = { is: 'move' | 'fix' | 'kick' | 'give' | 'coins' | SanctionKind | `un${SanctionKind}` } | { is: 'take'; from: Omit<Extract<Change, { do: 'take' }>, 'do' | 'n'>; stack: Pick<Stack, 'kind' | 'q' | 'n'> }

type Props = { act: Act; user: { id: string; name: string }; coins: number; onDone: () => void; onClose: () => void }

/** Asks the server for it: null, it is done; else why not. */
async function ask(user: string, path: string, method: 'POST' | 'PUT' | 'DELETE', reason: string, body?: unknown): Promise<{ trouble: string | null; isAnswered: boolean }> {
  const res = await sendAdmin(`/api/weat/users/${user}/${path}`, body, { method, reason })
  if (res?.ok) return { trouble: null, isAnswered: true }
  const { result } = ((await res?.json().catch(() => null)) ?? {}) as { result?: string }
  return { trouble: (result && RESULTS[result]) || '操作失败，请重试', isAnswered: !!result }
}

/** Why it is done: asked for in each dialog, over its buttons. Null: the form asks for it itself. */
const Why = createContext<{ value: string; errors: { message?: string }[]; onValue: (to: string) => void } | null>(null)
function WhyField() {
  const why = useContext(Why)
  return why && <ReasonField {...why} />
}

export function UserAct({ act, user, coins, onDone, onClose }: Props) {
  const [trouble, setTrouble] = useState<string | null>(null)
  // (Pressed again after no answer came, it is the same one still: it is not done twice.)
  const run = useRef(crypto.randomUUID())
  const [why, setWhy] = useState('')
  const [errors, setErrors] = useState<{ message?: string }[]>([])
  const end = async (path: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown, reason = why) => {
    setTrouble(null)
    const is = REASON.safeParse(reason)
    setErrors(is.error?.issues ?? [])
    if (!is.success) return
    const { trouble, isAnswered } = await ask(user.id, path, method, is.data, body)
    if (isAnswered) run.current = crypto.randomUUID()
    if (trouble) return setTrouble(trouble)
    onDone()
    onClose()
  }
  const change = (change: Change) => end('changes', 'POST', { run: run.current, change })
  const shared = { user, trouble, onClose }
  const isLaid = act.is === 'ban' || act.is === 'mute'
  return <Why.Provider value={isLaid ? null : { value: why, errors, onValue: (to) => (setWhy(to), setErrors([])) }}>{dialog()}</Why.Provider>
  function dialog() {
    switch (act.is) {
      case 'give':
        return <Give {...shared} onGive={(gift) => change({ do: 'give', gifts: [gift] })} />
      case 'coins':
        return <Coins {...shared} coins={coins} onCoins={(n) => change({ do: 'coins', n })} />
      case 'take':
        return <Take {...shared} stack={act.stack} onTake={(n) => change({ do: 'take', ...act.from, n })} />
      case 'move':
        return <Move {...shared} onMove={(to) => change({ do: 'move', to })} />
      case 'fix':
        return (
          <Confirm {...shared} title="修正位置" action="修正" onDo={() => change({ do: 'move', to: null })}>
            将 {user.name} 移至最近的可通行位置。
          </Confirm>
        )
      case 'kick':
        return (
          <Confirm {...shared} title="强制下线" action="强制下线" isGrave onDo={() => end('kick', 'POST')}>
            断开 {user.name} 的连接。该用户可重新进入游戏。
          </Confirm>
        )
      case 'ban':
      case 'mute':
        return <Lay {...shared} kind={act.is} onLay={(asked) => end(act.is, 'PUT', asked, asked.reason)} />
      case 'unban':
      case 'unmute': {
        const kind = act.is === 'unban' ? 'ban' : 'mute'
        return (
          <Confirm {...shared} title={`解除${SANCTIONED[kind].name}`} action="解除" onDo={() => end(kind, 'DELETE')}>
            {user.name} 将恢复{SANCTIONED[kind].back}。
          </Confirm>
        )
      }
    }
  }
}

type Shared = { user: Props['user']; trouble: string | null; onClose: () => void }

/** A question, and the one thing to do about it. */
function Confirm({ title, action, isGrave, trouble, onDo, onBack, onClose, children }: Omit<Shared, 'user'> & { title: string; action: string; isGrave?: boolean; onDo: () => Promise<void>; /** Back to the form it was asked from. */ onBack?: () => void; children: ReactNode }) {
  const [isBusy, setIsBusy] = useState(false)
  return (
    <Frame title={title} onClose={onClose}>
      <div className="flex flex-col gap-3">{children}</div>
      <WhyField />
      {trouble && <FieldError>{trouble}</FieldError>}
      <DialogFooter>
        <Button variant="outline" onClick={onBack ?? onClose}>
          {onBack ? '返回' : '取消'}
        </Button>
        <Button variant={isGrave ? 'destructive' : 'default'} disabled={isBusy} onClick={() => (setIsBusy(true), void onDo().finally(() => setIsBusy(false)))}>
          {action}
        </Button>
      </DialogFooter>
    </Frame>
  )
}
const Frame = ({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) => (
  <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
    <DialogContent className="shadcn max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto overscroll-contain" showCloseButton={false}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      {children}
    </DialogContent>
  </Dialog>
)
/** The foot of a form. */
const Foot = ({ action, isBusy, isGrave, trouble, onClose }: { action: string; isBusy: boolean; isGrave?: boolean; trouble?: string | null; onClose: () => void }) => (
  <>
    <WhyField />
    {trouble && <FieldError>{trouble}</FieldError>}
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onClose}>
        取消
      </Button>
      <Button type="submit" variant={isGrave ? 'destructive' : 'default'} disabled={isBusy}>
        {action}
      </Button>
    </DialogFooter>
  </>
)

type Item<T> = { value: T; label: string }
function Choose<T extends string | number>({ id, items, value, onValue }: { id: string; items: readonly Item<T>[]; value: T; onValue: (to: T) => void }) {
  return (
    <Select items={items} value={value} onValueChange={(to) => to !== null && onValue(to as T)}>
      <SelectTrigger id={id} className="w-full">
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
const wholeTo = (most: number) => z.string().trim().refine((v) => /^\d+$/.test(v) && +v >= 1 && +v <= most, `请输入 1 至 ${most.toLocaleString('zh-CN')} 之间的整数`)

// ── Things and coins ──

function Give({ user, trouble, onGive, onClose }: Shared & { onGive: (gift: { kind: GearKind; n: number; q: Quality }) => Promise<void> }) {
  const [isPicking, setIsPicking] = useState(false)
  const form = useForm({
    defaultValues: { kind: '' as GearKind | '', q: 0 as Quality, n: '1' },
    validators: { onSubmit: z.object({ kind: z.custom<GearKind | ''>(Boolean, '请选择物品'), q: z.custom<Quality>(), n: wholeTo(GIFT_MOST) }) },
    onSubmit: ({ value: { kind, q, n } }) => onGive({ kind: kind as GearKind, q: isGraded(kind as GearKind) ? q : 0, n: +n }),
  })
  return (
    <Frame title={`向 ${user.name} 发放物品`} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void form.handleSubmit()
        }}
      >
        <FieldGroup className="gap-4">
          <form.Field name="kind">
            {(field) => (
              <Field data-invalid={!field.state.meta.isValid} className="gap-1.5">
                <FieldLabel htmlFor="give-kind">物品</FieldLabel>
                <Popover open={isPicking} onOpenChange={setIsPicking}>
                  <PopoverTrigger render={<Button id="give-kind" variant="outline" className="h-auto min-h-10 w-full justify-between py-1 font-normal" aria-invalid={!field.state.meta.isValid} />}>
                    {field.state.value ? <Good kind={field.state.value} /> : <span className="text-muted-foreground">选择物品</span>}
                    <ChevronsUpDown className="text-muted-foreground" />
                  </PopoverTrigger>
                  <PopoverContent className="shadcn w-(--anchor-width) p-1">
                    <Command>
                      <CommandInput placeholder="搜索物品" aria-label="搜索物品" />
                      <CommandList className="overscroll-contain">
                        <CommandEmpty>无符合条件的物品</CommandEmpty>
                        {gearGrouped(GEAR_KINDS).map(({ name, kinds }) => (
                          <CommandGroup key={name} heading={name}>
                            {kinds.map((kind) => (
                              <CommandItem key={kind} value={kind} keywords={[gearName(kind)]} data-checked={kind === field.state.value} onSelect={() => (field.handleChange(kind), setIsPicking(false))}>
                                <Good kind={kind} />
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        ))}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                {!field.state.meta.isValid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            )}
          </form.Field>
          <form.Subscribe selector={(s) => s.values.kind}>
            {(kind) =>
              kind &&
              isGraded(kind) && (
                <form.Field name="q">
                  {(field) => (
                    <Field className="gap-1.5">
                      <FieldLabel htmlFor="give-q">品质</FieldLabel>
                      <Choose id="give-q" items={QUALITIES.map((q) => ({ value: q, label: qualityWord(gearOf(kind).is, q) }))} value={field.state.value} onValue={field.handleChange} />
                    </Field>
                  )}
                </form.Field>
              )
            }
          </form.Subscribe>
          <form.Field name="n">{(field) => <Count id="give-n" name="数量" value={field.state.value} errors={field.state.meta.errors} onValue={field.handleChange} onBlur={field.handleBlur} />}</form.Field>
        </FieldGroup>
        <form.Subscribe selector={(s) => s.isSubmitting}>{(isBusy) => <Foot action="发放" {...{ isBusy, trouble, onClose }} />}</form.Subscribe>
      </form>
    </Frame>
  )
}
const Count = ({ id, name, value, errors, onValue, onBlur, children }: { id: string; name: string; value: string; errors: ({ message?: string } | undefined)[]; onValue: (to: string) => void; onBlur: () => void; children?: ReactNode }) => (
  <Field data-invalid={errors.length > 0} className="gap-1.5">
    <FieldLabel htmlFor={id}>{name}</FieldLabel>
    <Input id={id} inputMode="numeric" autoComplete="off" aria-invalid={errors.length > 0} value={value} onChange={(e) => onValue(e.target.value)} onBlur={onBlur} />
    {children}
    {errors.length > 0 && <FieldError errors={errors} />}
  </Field>
)

/** To take something back is confirmed by the dialog itself: it was chosen in the list. */
function Take({ user, trouble, stack, onTake, onClose }: Shared & { stack: Pick<Stack, 'kind' | 'q' | 'n'>; onTake: (n: number) => Promise<void> }) {
  const form = useForm({ defaultValues: { n: `${stack.n}` }, validators: { onSubmit: z.object({ n: wholeTo(stack.n) }) }, onSubmit: ({ value }) => onTake(+value.n) })
  return (
    <Frame title={`收回 ${user.name} 的物品`} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void form.handleSubmit()
        }}
      >
        <div className="flex items-center gap-2.5">
          <span className="size-9 rounded-lg bg-muted">
            <GearPicture kind={stack.kind} />
          </span>
          <span className="font-medium">
            <GearName stack={stack} />
          </span>
          <span className="ml-auto tabular-nums">×{stack.n}</span>
        </div>
        {stack.n > 1 && <form.Field name="n">{(field) => <Count id="take-n" name="收回数量" value={field.state.value} errors={field.state.meta.errors} onValue={field.handleChange} onBlur={field.handleBlur} />}</form.Field>}
        <p className="text-muted-foreground">收回后无法撤销。</p>
        <form.Subscribe selector={(s) => s.isSubmitting}>{(isBusy) => <Foot action="收回" isGrave {...{ isBusy, trouble, onClose }} />}</form.Subscribe>
      </form>
    </Frame>
  )
}

function Coins({ user, trouble, coins, onCoins, onClose }: Shared & { coins: number; onCoins: (n: number) => Promise<void> }) {
  const [asked, setAsked] = useState<number | null>(null)
  const form = useForm({
    defaultValues: { way: 'give' as 'give' | 'take', n: '' },
    validators: {
      onSubmit: z.object({ way: z.enum(['give', 'take']), n: wholeTo(COINS_MOST) }).refine(({ way, n }) => way === 'give' || +n <= coins, { path: ['n'], message: '超过现有余额' }),
    },
    onSubmit: ({ value: { way, n } }) => (way === 'give' ? onCoins(+n) : setAsked(-n)),
  })
  if (asked !== null)
    return (
      <Confirm title="确认收回金币" action="收回" isGrave onDo={() => onCoins(asked)} onBack={() => setAsked(null)} {...{ trouble, onClose }}>
        <Tells name="用户">{user.name}</Tells>
        <Tells name="收回">
          <Money n={-asked} />
        </Tells>
        <Tells name="收回后余额">
          <Money n={coins + asked} />
        </Tells>
      </Confirm>
    )
  return (
    <Frame title={`调整 ${user.name} 的金币`} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void form.handleSubmit()
        }}
      >
        <Tells name="现有余额">
          <Money n={coins} />
        </Tells>
        <FieldGroup className="gap-4">
          <form.Field name="way">
            {(field) => (
              <ToggleGroup aria-label="方式" variant="outline" className="grid w-full grid-cols-2" value={[field.state.value]} onValueChange={([to]) => to && field.handleChange(to as 'give' | 'take')}>
                <ToggleGroupItem value="give">发放</ToggleGroupItem>
                <ToggleGroupItem value="take">收回</ToggleGroupItem>
              </ToggleGroup>
            )}
          </form.Field>
          <form.Field name="n">{(field) => <Count id="coins-n" name="金币" value={field.state.value} errors={field.state.meta.errors} onValue={field.handleChange} onBlur={field.handleBlur} />}</form.Field>
        </FieldGroup>
        <form.Subscribe selector={(s) => [s.isSubmitting, s.values.way] as const}>{([isBusy, way]) => <Foot action={way === 'give' ? '发放' : '收回'} isGrave={way === 'take'} {...{ isBusy, trouble, onClose }} />}</form.Subscribe>
      </form>
    </Frame>
  )
}

// ── Where they are ──

function Move({ user, trouble, onMove, onClose }: Shared & { onMove: (to: string) => Promise<void> }) {
  const [to, setTo] = useState(SAFE_PLACES[0])
  return (
    <Confirm title={`传送 ${user.name}`} action="传送" onDo={() => onMove(to)} {...{ trouble, onClose }}>
      <Field className="gap-1.5">
        <FieldLabel htmlFor="move-to">安全地点</FieldLabel>
        <Choose id="move-to" items={named(SAFE_PLACES, placeName).map((id) => ({ value: id, label: placeName(id) }))} value={to} onValue={setTo} />
      </Field>
    </Confirm>
  )
}

// ── What they may not do ──

export const SANCTIONED: Record<SanctionKind, { name: string; told: string; back: string }> = {
  ban: { name: '封禁', told: '无法进入 Weat', back: '进入 Weat 的权限' },
  mute: { name: '禁言', told: '无法在聊天中发言', back: '聊天发言权限' },
}
/** In hours; 0: for good. */
const SPANS: readonly Item<number>[] = [
  { value: 1, label: '1 小时' },
  { value: 24, label: '1 天' },
  { value: 24 * 3, label: '3 天' },
  { value: 24 * 7, label: '7 天' },
  { value: 24 * 30, label: '30 天' },
  { value: 0, label: '永久' },
]
function Lay({ user, trouble, kind, onLay, onClose }: Shared & { kind: SanctionKind; onLay: (asked: { reason: string; hours: number | null }) => Promise<void> }) {
  const { name, told } = SANCTIONED[kind]
  const [isAsked, setIsAsked] = useState(false)
  const form = useForm({
    defaultValues: { hours: 24, reason: '' },
    validators: { onSubmit: z.object({ hours: z.number(), reason: z.string().trim().min(1, '请填写原因').max(REASON_MOST, `不超过 ${REASON_MOST} 个字符`) }) },
    onSubmit: () => setIsAsked(true),
  })
  const { hours, reason } = form.state.values
  if (isAsked)
    return (
      <Confirm title={`确认${name}`} action={name} isGrave onDo={() => onLay({ reason: reason.trim(), hours: hours || null })} onBack={() => setIsAsked(false)} {...{ trouble, onClose }}>
        <Tells name="用户">{user.name}</Tells>
        <Tells name="时长">{SPANS.find((s) => s.value === hours)!.label}</Tells>
        <p className="wrap-anywhere">
          <span className="text-muted-foreground">原因：</span>
          {reason.trim()}
        </p>
        <p>
          {name}期间，该用户{told}。
        </p>
      </Confirm>
    )
  return (
    <Frame title={`${name} ${user.name}`} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void form.handleSubmit()
        }}
      >
        <FieldGroup className="gap-4">
          <form.Field name="hours">
            {(field) => (
              <Field className="gap-1.5">
                <FieldLabel htmlFor="lay-hours">时长</FieldLabel>
                <Choose id="lay-hours" items={SPANS} value={field.state.value} onValue={field.handleChange} />
              </Field>
            )}
          </form.Field>
          <form.Field name="reason">
            {(field) => (
              <Field data-invalid={!field.state.meta.isValid} className="gap-1.5">
                <FieldLabel htmlFor="lay-reason">原因</FieldLabel>
                <Textarea id="lay-reason" rows={3} aria-invalid={!field.state.meta.isValid} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} />
                {kind === 'ban' && <FieldDescription>原因将向该用户显示</FieldDescription>}
                {!field.state.meta.isValid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            )}
          </form.Field>
        </FieldGroup>
        <Foot action="下一步" isBusy={false} onClose={onClose} />
      </form>
    </Frame>
  )
}
