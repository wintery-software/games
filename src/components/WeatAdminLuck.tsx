import { useCallback, useEffect, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { ArrowDown, ArrowUp, CalendarClock, CloudSun, Clock, Dices, Ellipsis, type LucideIcon, PartyPopper, Pencil, Pin, Plus, RotateCcw, SquareFunction, Trash2 } from 'lucide-react'
import { cn } from 'cn'

import { sendAdmin } from '@/components/AuditReason'
import { PageActions } from '@/components/AdminShell'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { FieldError } from '@/components/ui/field'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { LuckChart, type LuckNews } from '@/components/WeatAdminLuckChart'
import { LuckRuleDialog } from '@/components/WeatAdminLuckRule'
import { LuckTry } from '@/components/WeatAdminLuckTry'
import { editOfValue } from '@/components/WeatAdminDraft'
import { Backs, Changed, Row } from '@/components/WeatAdminParts'
import { PercentRange, PercentSlider } from '@/components/WeatAdminPercent'
import { NotAdmin, NotLoaded, type Trouble, useAskBeforeLeaving } from '@/components/WeatAdminSection'
import { isSame } from '@/shared/same'
import { FIRST_POLICY, luckBy, type LuckPolicy, type LuckRule, type LuckSet, type LuckStep, PERCENT_MOST, type RuleKind } from '@/weat/luck'
import { givesText, hasRoom, JOIN_NAMES, KIND_NAMES, percentText, ruleName, whenText } from '@/weat/luckPolicy'

// Weat's luck on its admin page (WeatAdmin.tsx): what it is and will be, the rules it goes by, one after another, or the
// one it stays at, and what it does. All here is reckoned as the server will (weat/luck.ts), with what is not kept yet;
// the world itself keeps it (worker/weatLuck.ts).

type Kept = LuckNews & { set: LuckSet; policy: LuckPolicy; version: number; now: number; canEdit: boolean }
type Values = { isManual: boolean; manual: number; policy: LuckPolicy }
const valuesOf = ({ set, policy, now }: Kept): Values => ({ isManual: set !== null, manual: Math.round((set ?? now) * 100), policy })
const HEARD_EVERY_MS = 60_000

const ICONS: Record<RuleKind, LucideIcon> = { fixed: Pin, festival: PartyPopper, weather: CloudSun, hours: Clock, random: Dices, formula: SquareFunction, event: CalendarClock }
const KINDS = Object.keys(KIND_NAMES) as RuleKind[]

const askLuck = async () => fetch('/api/weat/luck', { cache: 'no-store' }).catch(() => null)

export function WeatAdminLuck({ isOpen }: { isOpen: boolean }) {
  const [kept, setKept] = useState<Kept | 'failed' | null>(null)
  // (Loaded again, the form is made anew.)
  const [loads, setLoads] = useState(0)
  const load = useCallback(async () => {
    const res = await askLuck()
    setKept(res?.ok ? ((await res.json()) as Kept) : 'failed')
    setLoads((n) => n + 1)
  }, [])
  useEffect(() => void load(), [load])
  if (!kept) return null
  if (kept === 'failed') return <NotLoaded onAgain={() => void load()} />
  return kept.canEdit ? <LuckForm key={loads} {...{ kept, isOpen }} onStale={() => void load()} /> : <NotAdmin />
}

function LuckForm({ kept, isOpen, onStale }: { kept: Kept; isOpen: boolean; onStale: () => void }) {
  const [trouble, setTrouble] = useState<Trouble>(null)
  const [version, setVersion] = useState(kept.version)
  /** What is kept: what is edited is told from it, and goes back to it. */
  const [base, setBase] = useState(() => valuesOf(kept))
  /** What the world is like now, heard of again and again while the page is looked at. */
  const [heard, setHeard] = useState<LuckNews & { now: number }>(kept)
  useEffect(() => {
    if (!isOpen) return
    const timer = setInterval(async () => {
      if (document.hidden) return
      const res = await askLuck()
      if (res?.ok) setHeard((await res.json()) as Kept)
    }, HEARD_EVERY_MS)
    return () => clearInterval(timer)
  }, [isOpen])
  const form = useForm({
    defaultValues: base,
    onSubmit: async ({ value, formApi }) => {
      setTrouble(null)
      const set: LuckSet = value.isManual ? value.manual / 100 : null
      const res = await sendAdmin('/api/weat/luck', { set, policy: value.policy, version }, { method: 'PUT' })
      if (res === undefined) return
      if (!res?.ok) return setTrouble(res?.status === 409 ? 'stale' : 'failed')
      const now = (await res.json()) as Kept
      setVersion(now.version)
      setHeard({ ...now, forecast: heard.forecast })
      const as = { ...value, policy: now.policy }
      setBase(as)
      formApi.reset(as)
    },
  })
  useAskBeforeLeaving(form)
  return (
    <form.Subscribe selector={(s) => ({ values: s.values, isBusy: s.isSubmitting, isKept: s.isDefaultValue })}>
      {({ values: { isManual, manual, policy }, isBusy, isKept }) => {
        const made = luckBy(policy, heard.facts, heard.last)
        const luck = isManual ? manual / 100 : made.luck
        return (
          <>
            <PageActions>
              {!isKept && (
                <>
                  <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => (setTrouble(null), form.reset())}>
                    撤销
                  </Button>
                  <Button size="sm" disabled={isBusy} onClick={() => void form.handleSubmit()}>
                    保存
                  </Button>
                </>
              )}
            </PageActions>
            {trouble && (
              <FieldError className="flex items-center gap-3">
                {trouble === 'stale' ? '内容已在其他页面修改' : '保存失败'}
                {trouble === 'stale' && (
                  <Button variant="outline" size="sm" onClick={onStale}>
                    重新加载
                  </Button>
                )}
              </FieldError>
            )}
            <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <div className="flex min-w-0 flex-col gap-4 lg:gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-sm font-normal text-muted-foreground">
                      {isKept ? '当前运气' : '保存后的运气'}
                      <Changed edit={editOfValue(isManual ? manual : null, base.isManual ? base.manual : null, null)} />
                    </CardTitle>
                    <div className="flex items-baseline gap-3">
                      <span className="text-4xl font-semibold tabular-nums">{percentText(luck * 100)}</span>
                      {!isKept && (
                        <span className="text-muted-foreground">
                          当前 <span className="text-foreground tabular-nums">{percentText(heard.now * 100)}</span>
                        </span>
                      )}
                    </div>
                    <CardAction>
                      <ToggleGroup aria-label="运气来源" variant="outline" spacing={0} value={[isManual ? 'manual' : 'auto']} onValueChange={([to]) => to && form.setFieldValue('isManual', to === 'manual')}>
                        <ToggleGroupItem value="auto">按策略</ToggleGroupItem>
                        <ToggleGroupItem value="manual">手动</ToggleGroupItem>
                      </ToggleGroup>
                    </CardAction>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    {isManual && <PercentSlider label="运气" value={manual} most={PERCENT_MOST} onValue={(v) => form.setFieldValue('manual', v)} />}
                    <LuckChart policy={policy} news={heard} manual={isManual ? manual : null} />
                  </CardContent>
                </Card>
                <Rules policy={policy} kept={base.policy} news={heard} steps={made.steps} sum={made.sum} isIdle={isManual} onPolicy={(to) => form.setFieldValue('policy', to)} />
              </div>
              <LuckTry luck={luck} />
            </div>
          </>
        )
      }}
    </form.Subscribe>
  )
}

/** `isIdle`: luck is set by hand, and does not go by them. */
function Rules({ policy, kept, news, steps, sum, isIdle, onPolicy }: { policy: LuckPolicy; kept: LuckPolicy; news: LuckNews; steps: LuckStep[]; sum: number; isIdle: boolean; onPolicy: (policy: LuckPolicy) => void }) {
  const [edited, setEdited] = useState<{ kind: RuleKind; rule: LuckRule | null } | null>(null)
  const { rules, low, high } = policy
  const [keptBounds, firstBounds] = [kept, FIRST_POLICY].map((p) => ({ low: p.low, high: p.high }))
  const editOfRule = (rule: LuckRule) => {
    const [before, first] = [kept, FIRST_POLICY].map((p) => p.rules.find((r) => r.id === rule.id))
    return editOfValue(rule, before, first)
  }
  const boundsText = (b: { low: number; high: number }) => `${percentText(b.low)} 至 ${percentText(b.high)}`
  const setRules = (to: LuckRule[]) => onPolicy({ ...policy, rules: to })
  const moved = (i: number, by: number) => {
    const to = [...rules]
    ;[to[i], to[i + by]] = [to[i + by], to[i]]
    setRules(to)
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          策略
          <Changed edit={editOfValue(policy, kept, FIRST_POLICY)} />
        </CardTitle>
        {isIdle && <p className="text-sm text-muted-foreground">手动设定期间不生效</p>}
        <CardAction className="flex gap-2">
          {editOfValue(policy, policy, FIRST_POLICY) && (
            <Button type="button" variant="ghost" onClick={() => onPolicy(FIRST_POLICY)}>
              <RotateCcw data-icon="inline-start" />
              恢复默认
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button type="button" variant="outline" disabled={!hasRoom(rules)} />}>
              <Plus data-icon="inline-start" />
              添加
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="shadcn w-40">
              {KINDS.map((kind) => {
                const Icon = ICONS[kind]
                return (
                  <DropdownMenuItem key={kind} onClick={() => setEdited({ kind, rule: null })}>
                    <Icon />
                    {KIND_NAMES[kind]}
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {rules.length > 0 && (
          <ItemGroup className="gap-2">
            {rules.map((rule, i) => {
              const Icon = ICONS[rule.kind]
              const step = steps[i]
              const name = ruleName(rule)
              return (
                <Item key={rule.id} variant="outline" size="sm" role="listitem" className="flex-nowrap">
                  <ItemMedia variant="icon">
                    <Icon className={cn(step.gave === null && 'text-muted-foreground')} />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle>
                      <Changed edit={editOfRule(rule)} />
                      {name}
                    </ItemTitle>
                    <ItemDescription className={cn('line-clamp-none', rule.kind === 'formula' && 'font-mono wrap-anywhere')}>{whenText(rule)}</ItemDescription>
                    <ItemDescription className="empty:hidden">{[givesText(rule), rule.join !== 'add' && JOIN_NAMES[rule.join]].filter(Boolean).join(' · ')}</ItemDescription>
                    {step.isOld && <p className="text-sm text-destructive">{step.gave === null ? '当前无法得出数值' : `当前无法得出数值，采用上一个有效值 ${percentText(step.gave)}`}</p>}
                  </ItemContent>
                  <ItemActions className="shrink-0">
                    <span className={cn('w-14 text-right tabular-nums', step.gave === null ? 'text-muted-foreground' : 'font-medium')}>{step.gave === null ? (rule.isOn ? '未生效' : '') : percentText(step.by)}</span>
                    <Switch aria-label={name} checked={rule.isOn} onCheckedChange={(isOn) => setRules(rules.map((r) => (r === rule ? { ...r, isOn } : r)))} />
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={`${name}：更多操作`} />}>
                        <Ellipsis />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="shadcn w-32">
                        <DropdownMenuItem onClick={() => setEdited({ kind: rule.kind, rule })}>
                          <Pencil />
                          编辑
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === 0} onClick={() => moved(i, -1)}>
                          <ArrowUp />
                          上移
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === rules.length - 1} onClick={() => moved(i, 1)}>
                          <ArrowDown />
                          下移
                        </DropdownMenuItem>
                        <DropdownMenuItem variant="destructive" onClick={() => setRules(rules.filter((r) => r !== rule))}>
                          <Trash2 />
                          删除
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </ItemActions>
                </Item>
              )
            })}
          </ItemGroup>
        )}
        <div className="flex flex-col">
          <Row name="上下限">
            <Popover>
              <PopoverTrigger render={<Button variant="outline" size="sm" className="tabular-nums" aria-label="运气上下限：修改" />}>
                <Changed edit={editOfValue({ low, high }, keptBounds, firstBounds)} />
                {boundsText({ low, high })}
              </PopoverTrigger>
              <PopoverContent align="end" className="shadcn w-80">
                <PopoverTitle>运气上下限</PopoverTitle>
                <PercentRange label="运气上下限" {...{ low, high }} most={PERCENT_MOST} onValue={(a, b) => onPolicy({ ...policy, low: a, high: b })} />
                <Backs
                  was={isSame({ low, high }, keptBounds) || isSame(keptBounds, firstBounds) ? null : boundsText(keptBounds)}
                  preset={isSame({ low, high }, firstBounds) ? null : boundsText(firstBounds)}
                  onUndo={() => onPolicy({ ...policy, ...keptBounds })}
                  onRestore={() => onPolicy({ ...policy, ...firstBounds })}
                />
              </PopoverContent>
            </Popover>
          </Row>
          <Row name="合计">
            <span className="font-medium tabular-nums">
              {percentText(sum)}
              {(sum < low || sum > high) && (
                <>
                  <span className="font-normal text-muted-foreground"> 限制为 </span>
                  {percentText(sum < low ? low : high)}
                </>
              )}
            </span>
          </Row>
        </div>
      </CardContent>
      {edited && (
        <LuckRuleDialog
          {...edited}
          {...{ policy, news }}
          onClose={() => setEdited(null)}
          onDone={(rule) => {
            setRules(edited.rule ? rules.map((r) => (r.id === rule.id ? rule : r)) : [...rules, rule])
            setEdited(null)
          }}
        />
      )}
    </Card>
  )
}
