import { useCallback, useEffect, useMemo, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { Pencil } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import * as z from 'zod'

import { sendAdmin, unlessAsked } from '@/components/AuditReason'
import { PageActions } from '@/components/AdminShell'
import { AskedPages, useAskedPages } from '@/components/Pages'
import { type TimeOffer, TimeRangePicker, useTimeRange } from '@/components/TimeRangePicker'
import { Button } from '@/components/ui/button'
import { type ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ItemGroup } from '@/components/ui/item'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DraftActions, editOfValue, useDraft, useLive, WithDraft } from '@/components/WeatAdminDraft'
import { Backs, Changed, dayText, dayTick, Figure, Figures, Part, type Range, Row, told, useDates, useNow, ValueButton } from '@/components/WeatAdminParts'
import { NotLoaded } from '@/components/WeatAdminSection'
import { comes } from '@/components/WeatAlliance'
import type { Paged } from '@/shared/paging'
import { timeText } from '@/shared/timeRange'
import { type AllianceDay, type AllianceNow, type AlliancePlayer, GOAL_IDS, type GoalId, type GoalPoints, MODEL_DEFAULT, MODEL_MOST, NO_POINTS, PLAYERS_PAGE, stageAt, stageItem, stagesOf } from '@/weat/alliance'
import { type AllianceItem, EVERYWHERE } from '@/weat/economy'
import { fieldOf, GOAL_NAMES } from '@/weat/economyFields'
import { dateAt } from '@/weat/sun'

// The alliance's goals on Weat's admin page (WeatAdmin.tsx): how far each is and what each of its stages takes, what
// was added day by day, and by whom (worker/weatAlliance.ts). The numbers are the economy's, changed in its draft.

const STAGE_RANGE: Range = { from: 10, to: 5000, step: 10 }
const RATES = {
  'alliance/gather': { from: 0, to: 100, step: 1 },
  'alliance/clear': { from: 0, to: 100, step: 1 },
  'alliance/scout': { from: 0, to: 100, step: 1 },
  'alliance/dailyMost': { from: 0, to: 1000, step: 10 },
  'alliance/chatMetres': { from: 0, to: 1000, step: 50 },
  'alliance/networkMost': { from: 0, to: 200, step: 5 },
} satisfies Partial<Record<AllianceItem, Range>>
const COLOURS: Record<GoalId, string> = { power: 'var(--goal-power)', comms: 'var(--goal-comms)', network: 'var(--goal-network)', training: 'var(--goal-training)' }
const CONFIG = Object.fromEntries(GOAL_IDS.map((goal) => [goal, { label: GOAL_NAMES[goal], color: COLOURS[goal] }])) satisfies ChartConfig

/** (Kept by the day, for good.) */
const TIME: TimeOffer = { first: '30d', finest: '1d' }
const sum = (points: GoalPoints) => GOAL_IDS.reduce((n, goal) => n + points[goal], 0)

export const WeatAdminAlliance = ({ isOpen }: { isOpen: boolean }) => <WithDraft>{() => <Alliance isOpen={isOpen} />}</WithDraft>
function Alliance({ isOpen }: { isOpen: boolean }) {
  const { at } = useLive()
  const now = useNow()
  const today = dateAt(now)
  const time = timeText(useTimeRange(TIME)!)
  const dates = useDates(TIME, now)
  const players = useAskedPages<Paged<AlliancePlayer>>('players', `/api/weat/alliance/players?time=${time}`, PLAYERS_PAGE, isOpen)
  const [kept, setKept] = useState<AllianceNow | 'failed' | null>(null)
  const load = useCallback(async () => {
    const res = await fetch(`/api/weat/alliance?time=${time}`, { cache: 'no-store' }).catch(() => null)
    const got = res?.ok ? ((await res.json()) as AllianceNow) : null
    // (Once there, it stays as it was when it cannot be asked for.)
    setKept((was) => got ?? (was && was !== 'failed' ? was : 'failed'))
  }, [time])
  // (With each look at the shops.)
  useEffect(() => {
    if (isOpen) void load()
  }, [isOpen, at, load])
  if (!kept) return null
  if (kept === 'failed') return <NotLoaded onAgain={() => void load()} />
  return (
    <>
      <PageActions>
        <TimeRangePicker offer={TIME} />
      </PageActions>
      <DraftActions />
      <Figures>
        <Figure name="累计贡献">{told(sum(kept.points))}</Figure>
        <Figure name="时段内贡献" note={dates.includes(today) && `今日 ${told(sum(kept.days.find((d) => d.day === today) ?? NO_POINTS))}`}>
          {told(kept.days.filter((d) => dates.includes(d.day)).reduce((n, d) => n + sum(d), 0))}
        </Figure>
        <Figure name="参与玩家">{told(kept.count)}</Figure>
        <Figure name="模型名称">
          <span className="flex items-center gap-1 text-base wrap-anywhere sm:text-lg">
            <Changed edit={editOfValue(kept.model, kept.model, MODEL_DEFAULT)} />
            {kept.model}
            <ModelButton model={kept.model} onSaved={load} />
          </span>
        </Figure>
      </Figures>
      <div className="grid items-start gap-4 md:grid-cols-2 lg:gap-6 2xl:grid-cols-4">
        {GOAL_IDS.map((goal) => (
          <GoalPart key={goal} goal={goal} points={kept.points[goal]} />
        ))}
      </div>
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Part name="每日贡献">
          <DaysChart days={kept.days} dates={dates} />
        </Part>
        <Part name="贡献规则">
          <ItemGroup className="gap-0">
            {(Object.keys(RATES) as (keyof typeof RATES)[]).map((item) => (
              <Row key={item} name={fieldOf(item).name!}>
                <ValueButton place={EVERYWHERE} item={item} name={fieldOf(item).name!} range={RATES[item]} />
              </Row>
            ))}
          </ItemGroup>
        </Part>
      </div>
      <Part name="玩家贡献">
        <AskedPages of={players} none="暂无贡献">
          {(rows) => <Players players={rows} />}
        </AskedPages>
      </Part>
    </>
  )
}

/** One goal: its stages as one bar, each as long as what it takes, and what each does and takes. (By the draft.) */
function GoalPart({ goal, points }: { goal: GoalId; points: number }) {
  useDraft()
  const stages = stagesOf(goal)
  const { stage, done } = stageAt(goal, points, stages)
  const isKnown = stages.every(Number.isFinite)
  const all = stages.reduce((a, b) => a + b, 0)
  return (
    <Part name={GOAL_NAMES[goal]} action={<span className="text-sm text-muted-foreground tabular-nums">{stage === stages.length ? '已全部完成' : `已完成 ${stage} / ${stages.length} 阶段`}</span>}>
      {isKnown && (
        <div className="flex flex-col gap-2">
          <span className="tabular-nums">
            <span className="text-2xl leading-8 font-semibold">{told(points)}</span> <span className="text-muted-foreground">/ {told(all)}</span>
          </span>
          <div role="meter" aria-label={GOAL_NAMES[goal]} aria-valuemin={0} aria-valuemax={all} aria-valuenow={Math.min(points, all)} className="flex h-2 gap-0.5">
            {stages.map((n, i) => (
              <span key={i} className="overflow-hidden rounded-xs bg-muted" style={{ flex: `${n} 1 0` }}>
                <span className="block h-full" style={{ background: COLOURS[goal], width: `${i < stage ? 100 : i === stage ? (done / n) * 100 : 0}%` }} />
              </span>
            ))}
          </div>
        </div>
      )}
      <ItemGroup className="gap-0">
        {stages.map((_, i) => {
          const [what, to] = comes(goal, i)
          const name = `第 ${i + 1} 阶段`
          return (
            <Row key={i} name={name} tells={<span className="text-sm text-muted-foreground">{goal === 'comms' || goal === 'network' ? `${what} ${to}` : to}</span>}>
              <ValueButton place={EVERYWHERE} item={stageItem(goal, i + 1)} name={`${GOAL_NAMES[goal]}${name}`} range={STAGE_RANGE} />
            </Row>
          )
        })}
      </ItemGroup>
    </Part>
  )
}

/** What was added each day, to each goal. */
function DaysChart({ days, dates }: { days: readonly AllianceDay[]; dates: readonly string[] }) {
  const shown = useMemo(() => dates.map((day) => days.find((d) => d.day === day) ?? { day, ...NO_POINTS }), [days, dates])
  if (!shown.some(sum)) return <p className="flex h-24 items-center justify-center text-sm text-muted-foreground">暂无贡献</p>
  return (
    <ChartContainer config={CONFIG} className="aspect-auto h-64 w-full">
      <BarChart data={shown} accessibilityLayer margin={{ left: 0, right: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} tickFormatter={dayTick} />
        <YAxis width={44} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={told} />
        <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, items) => dayText(items[0].payload.day)} />} />
        <ChartLegend itemSorter={null} content={<ChartLegendContent />} />
        {GOAL_IDS.map((goal) => (
          <Bar key={goal} dataKey={goal} stackId="day" fill={`var(--color-${goal})`} stroke="var(--card)" strokeWidth={2} radius={3} maxBarSize={28} isAnimationActive={false} />
        ))}
      </BarChart>
    </ChartContainer>
  )
}

function Players({ players }: { players: readonly AlliancePlayer[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-0">玩家</TableHead>
          {GOAL_IDS.map((goal) => (
            <TableHead key={goal} className="text-right max-md:hidden">
              {GOAL_NAMES[goal]}
            </TableHead>
          ))}
          <TableHead className="text-right">时段内</TableHead>
          <TableHead className="pr-0 text-right">累计</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {players.map((p) => (
          <TableRow key={p.id}>
            <TableCell className="w-full max-w-0 truncate pl-0">
              {p.name ?? '已注销'} {p.username && <span className="text-muted-foreground">{p.username}</span>}
              <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground tabular-nums md:hidden">
                {GOAL_IDS.map((goal) => (
                  <span key={goal}>
                    {GOAL_NAMES[goal]} {told(p[goal])}
                  </span>
                ))}
              </span>
            </TableCell>
            {GOAL_IDS.map((goal) => (
              <TableCell key={goal} className="text-right tabular-nums max-md:hidden">
                {told(p[goal])}
              </TableCell>
            ))}
            <TableCell className="text-right tabular-nums">{told(p.lately)}</TableCell>
            <TableCell className="pr-0 text-right font-medium tabular-nums">{told(sum(p))}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

// ── What the model is called ──

const MODEL_SCHEMA = z.object({ model: z.string().trim().min(1, '请输入名称').max(MODEL_MOST, `不超过 ${MODEL_MOST} 个字符`) })
function ModelButton({ model, onSaved }: { model: string; onSaved: () => Promise<void> }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Popover open={isOpen} onOpenChange={unlessAsked(setIsOpen)}>
      <PopoverTrigger render={<Button variant="ghost" size="icon-sm" aria-label="修改模型名称" />}>
        <Pencil />
      </PopoverTrigger>
      <PopoverContent align="end" className="shadcn">
        <PopoverTitle>模型名称</PopoverTitle>
        <ModelForm model={model} onDone={() => (setIsOpen(false), onSaved())} />
      </PopoverContent>
    </Popover>
  )
}
function ModelForm({ model: was, onDone }: { model: string; onDone: () => Promise<void> }) {
  const [trouble, setTrouble] = useState('')
  const form = useForm({
    defaultValues: { model: was },
    validators: { onChange: MODEL_SCHEMA },
    onSubmit: async ({ value }) => {
      setTrouble('')
      const res = await sendAdmin('/api/weat/alliance', { model: value.model.trim(), was }, { method: 'PUT' })
      if (res === undefined) return
      if (!res?.ok) return setTrouble(res?.status === 409 ? '名称已在其他页面修改' : '保存失败')
      await onDone()
    },
  })
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="model">
        {(field) => (
          <Field data-invalid={!field.state.meta.isValid} className="gap-1.5">
            <FieldLabel htmlFor="alliance-model" className="sr-only">
              模型名称
            </FieldLabel>
            <Input id="alliance-model" name={field.name} autoComplete="off" aria-invalid={!field.state.meta.isValid} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} />
            {!field.state.meta.isValid && <FieldError errors={field.state.meta.errors} />}
          </Field>
        )}
      </form.Field>
      <form.Subscribe selector={(s) => s.values.model}>
        {(model) => (
          <Backs
            was={model === was || was === MODEL_DEFAULT ? null : was}
            preset={model === MODEL_DEFAULT ? null : MODEL_DEFAULT}
            onUndo={() => form.setFieldValue('model', was)}
            onRestore={() => form.setFieldValue('model', MODEL_DEFAULT)}
          />
        )}
      </form.Subscribe>
      {trouble && <FieldError>{trouble}</FieldError>}
      <form.Subscribe selector={(s) => s.isSubmitting || s.isDefaultValue || !s.canSubmit}>
        {(isIdle) => (
          <Button type="submit" disabled={isIdle}>
            保存
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}
