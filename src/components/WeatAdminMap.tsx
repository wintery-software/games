import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { Check, ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react'
import * as z from 'zod'

import { openPage, PageActions } from '@/components/AdminShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { CheckMap, type Layer } from '@/components/WeatAdminMapView'
import { Tells } from '@/components/WeatAdminParts'
import { type Kept, Section, TroubleNote, useAskBeforeLeaving, useKeeping } from '@/components/WeatAdminSection'
import { toLatLon } from '@/weat/geo'
import { type CheckKind, type CheckState, kindOf, LEAST_HIGH, type MapCheck, MOST_HIGH, stateOf, type Verdict, type Verdicts, wantsHeight } from '@/weat/mapChecks'
import BY_PART from '@/weat/mapChecks.json'

// The buildings of Weat's map on its admin page (WeatAdmin.tsx): those the land has otherwise than OpenStreetMap, and those
// only one source tells of (scripts/weat_calibrate.py), each looked at from above, then and now, and decided there. What is
// decided is kept by the server (worker/weatChecks.ts); the land has it once it is made anew.

const CHECKS = Object.values(BY_PART).flat() as unknown as readonly MapCheck[]

const KIND_NAMES: Record<CheckKind, string> = { new: '缺失建筑', joined: '缺失的扩建部分', moved: '位置偏移', height: '高度有误', kind: '类型有误', gone: '已拆除' }
const STATE_NAMES: Record<CheckState, string> = { open: '待判定', coming: '待加入地图', going: '待从地图撤销', in: '已在地图中', out: '不采纳' }
const STATE_DOTS: Record<CheckState, string> = { open: 'bg-warning', coming: 'bg-chosen', going: 'bg-chosen', in: 'bg-good', out: 'bg-muted-foreground' }
/** What is looked through at once. */
const GROUPS = [
  { id: 'open', name: '待判定', of: ['open'] },
  { id: 'waiting', name: '待生成', of: ['coming', 'going'] },
  { id: 'in', name: '已更正', of: ['in'] },
  { id: 'out', name: '不采纳', of: ['out'] },
] as const satisfies readonly { id: string; name: string; of: readonly CheckState[] }[]
type GroupId = (typeof GROUPS)[number]['id']
const LAYER_NAMES: Record<Layer, string> = { land: '游戏地图', '2020': '2020 年航拍', '2024': '2024 年航拍' }
const SOURCES: Record<string, string> = { lidar: 'USGS 激光测高', google: 'Google 影像' }

/** In the address one is told without the stroke its own name has. */
const addressOf = (id: string) => `map/${id.replace('/', ':')}`
const checkAt = (at: string | null) => CHECKS.find((c) => at === c.id.replace('/', ':')) ?? null

export const WeatAdminMap = ({ at }: { at: string | null; isOpen: boolean }) => <Section<Verdicts> what="checks">{(kept, onStale) => <MapPage {...{ kept, onStale, at }} />}</Section>

function MapPage({ kept, onStale, at }: { kept: Kept<Verdicts>; onStale: () => void; at: string | null }) {
  const { keep, trouble } = useKeeping('checks', kept.version)
  /** As the server has it, and as it is here. */
  const [base, setBase] = useState<Verdicts>(kept.value ?? {})
  const [verdicts, setVerdicts] = useState(base)
  const [isBusy, setIsBusy] = useState(false)
  const [layer, setLayer] = useState<Layer>('2024')
  const changed = useMemo(() => CHECKS.filter(({ id }) => verdicts[id] !== base[id]).length, [verdicts, base])
  useAskBeforeLeaving({ isLeft: changed > 0 })

  // (One decided stays among those it was looked through with until it is kept: the way back to it is not lost.)
  const groups = useMemo(() => GROUPS.map((g) => ({ ...g, checks: CHECKS.filter((c) => (g.of as readonly CheckState[]).includes(stateOf(c, base[c.id]))) })), [base])
  const [group, setGroup] = useState<GroupId>(() => {
    const is = checkAt(at)
    return (is ? groups.find((g) => g.checks.includes(is)) : groups.find((g) => g.checks.length))!.id
  })
  const { checks } = groups.find((g) => g.id === group)!
  const picked = checkAt(at) ?? checks[0] ?? null
  const place = picked ? checks.indexOf(picked) : -1
  const state = useCallback((c: MapCheck) => stateOf(c, verdicts[c.id]), [verdicts])
  const show = (c: MapCheck | undefined) => c && openPage(addressOf(c.id))
  // (By the browser's back, to one of another group.)
  useEffect(() => {
    const is = checkAt(at)
    if (is && !checks.includes(is)) setGroup(groups.find((g) => g.checks.includes(is))!.id)
  }, [at, groups])

  const decide = (c: MapCheck, to: Verdict | undefined) => {
    const { [c.id]: _, ...rest } = verdicts
    // (What it is by itself needs no one's word.)
    setVerdicts(to === undefined || (to === true && c.isSure) ? rest : { ...rest, [c.id]: to })
  }
  const step = (by: number) => show(checks[(place + by + checks.length) % checks.length])
  /** The next that no one has decided, if there is one. */
  const next = (c: MapCheck) => {
    const from = checks.indexOf(c)
    show([...checks.slice(from + 1), ...checks.slice(0, from)].find((q) => verdicts[q.id] === undefined))
  }
  const save = async () => {
    setIsBusy(true)
    if (await keep(verdicts)) setBase(verdicts)
    setIsBusy(false)
  }

  return (
    <div className="flex flex-col gap-4">
      <PageActions>
        {changed > 0 && (
          <>
            <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => setVerdicts(base)}>
              撤销
            </Button>
            <Button size="sm" disabled={isBusy} onClick={() => void save()}>
              保存 {changed} 处
            </Button>
          </>
        )}
      </PageActions>
      <TroubleNote {...{ trouble, onStale }} />
      <ToggleGroup
        aria-label="查看范围"
        variant="outline"
        spacing={0}
        className="w-full sm:w-fit"
        value={[group]}
        onValueChange={([to]) => {
          if (!to) return
          setGroup(to as GroupId)
          const first = groups.find((g) => g.id === to)!.checks[0]
          if (first) show(first)
          else openPage('map')
        }}
      >
        {groups.map((g) => (
          <ToggleGroupItem key={g.id} value={g.id} disabled={!g.checks.length} className="max-sm:flex-1 max-sm:px-1 sm:px-4">
            {g.name} <span className="tabular-nums opacity-70">{g.checks.length}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-6 landscape-phone:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="relative h-[44dvh] overflow-hidden rounded-xl bg-background text-foreground ring-1 ring-border lg:h-[calc(100dvh-10.5rem)] landscape-phone:sticky landscape-phone:top-0 landscape-phone:h-[calc(100dvh-5.5rem)]">
          <CheckMap {...{ layer, checks, picked }} stateOf={state} onPick={show} label="地图" className="size-full bg-background" />
          <ToggleGroup aria-label="底图" size="sm" spacing={0} className="absolute top-3 left-3 rounded-lg bg-popover ring-1 ring-border" value={[layer]} onValueChange={([to]) => to && setLayer(to as Layer)}>
            {(Object.keys(LAYER_NAMES) as Layer[]).sort((a, b) => +(b === 'land') - +(a === 'land')).map((l) => (
              <ToggleGroupItem key={l} value={l}>
                {l === 'land' ? LAYER_NAMES[l] : `${l} 年`}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {layer === 'land' ? (
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="absolute right-2 bottom-2 rounded-md bg-popover px-1.5 py-0.5 text-xs text-muted-foreground">
              © OpenStreetMap contributors
            </a>
          ) : (
            <span className="absolute right-2 bottom-2 rounded-md bg-popover px-1.5 py-0.5 text-xs text-muted-foreground">USDA NAIP</span>
          )}
        </div>
        {picked && (
          <Card className="self-start">
            <CardHeader>
              <CardTitle className="self-center">{KIND_NAMES[kindOf(picked)]}</CardTitle>
              <CardAction className="flex items-center gap-1">
                <Button variant="ghost" size="icon-sm" aria-label="上一处" disabled={checks.length < 2} onClick={() => step(-1)}>
                  <ChevronLeft />
                </Button>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {place + 1} / {checks.length}
                </span>
                <Button variant="ghost" size="icon-sm" aria-label="下一处" disabled={checks.length < 2} onClick={() => step(1)}>
                  <ChevronRight />
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-2">
                {(['2020', '2024'] as const).map((l) => (
                  <figure key={l} className="flex flex-col gap-1.5">
                    <CheckMap isStill layer={l} checks={NONE} stateOf={state} picked={picked} label={LAYER_NAMES[l]} className="aspect-square w-full rounded-lg bg-background text-foreground" />
                    <figcaption className="text-xs text-muted-foreground">{l} 年</figcaption>
                  </figure>
                ))}
              </div>
              <Verdicting key={picked.id} check={picked} verdict={verdicts[picked.id]} state={state(picked)} onDecide={(to) => decide(picked, to)} onDone={() => next(picked)} />
              <Facts check={picked} />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
const NONE: readonly MapCheck[] = []

function Facts({ check: c }: { check: MapCheck }) {
  const { lat, lon } = toLatLon(c.x, c.z)
  const at = `${lat.toFixed(5)}, ${lon.toFixed(5)}`
  const moved = c.was && Math.hypot(c.shape[0][0] - c.was[0][0], c.shape[0][1] - c.was[0][1])
  return (
    <div className="flex flex-col gap-2">
      <Tells name="面积">
        <span className="tabular-nums">{c.area.toLocaleString('zh-CN')} m²</span>
      </Tells>
      {c.high !== undefined && (
        <Tells name="高度">
          <span className="tabular-nums">{c.high} m</span>
        </Tells>
      )}
      {moved !== undefined && (
        <Tells name="偏移">
          <span className="tabular-nums">{moved.toFixed(1)} m</span>
        </Tells>
      )}
      <Tells name="依据">{c.by ? (SOURCES[c.by] ?? c.by) : c.isByHand ? '逐处核对' : '自动校准'}</Tells>
      <Tells name="坐标">
        <a href={`https://www.google.com/maps/@${lat.toFixed(6)},${lon.toFixed(6)},120m/data=!3m1!1e3`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4 tabular-nums" aria-label={`${at}：在 Google 地图中查看`}>
          {at}
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      </Tells>
    </div>
  )
}

/** Whether it is so. One that no one had decided leads on to the next. */
function Verdicting({ check, verdict, state, onDecide, onDone }: { check: MapCheck; verdict: Verdict | undefined; state: CheckState; onDecide: (to: Verdict | undefined) => void; onDone: () => void }) {
  const is = verdict === undefined ? (check.isSure ? 'yes' : null) : verdict === false ? 'no' : 'yes'
  const asksHeight = wantsHeight(check)
  const decide = (to: 'yes' | 'no') => {
    const isBack = is === to && !check.isSure
    onDecide(isBack ? undefined : to === 'yes')
    if (!isBack && verdict === undefined && !check.isSure) onDone()
  }
  return (
    <div className="flex flex-col gap-3">
      <Badge variant="outline">
        <span aria-hidden className={`size-1.5 rounded-full ${STATE_DOTS[state]}`} />
        {STATE_NAMES[state]}
      </Badge>
      {asksHeight && <HeightEntry value={typeof verdict === 'number' ? verdict : null} onValue={onDecide} />}
      <div className="grid grid-cols-2 gap-2">
        <Button variant={is === 'yes' ? 'default' : 'outline'} aria-pressed={is === 'yes'} disabled={asksHeight && is !== 'yes'} onClick={() => (asksHeight ? onDone() : decide('yes'))}>
          <Check data-icon="inline-start" />
          采纳
        </Button>
        <Button variant={is === 'no' ? 'default' : 'outline'} aria-pressed={is === 'no'} onClick={() => decide('no')}>
          <X data-icon="inline-start" />
          不采纳
        </Button>
      </div>
    </div>
  )
}

const heightFrom = (text: string) => (/^\d+(\.\d)?$/.test(text.trim()) ? Number(text) : NaN)
const HEIGHT = z.object({ text: z.string().refine((text) => heightFrom(text) >= LEAST_HIGH && heightFrom(text) <= MOST_HIGH, `请输入 ${LEAST_HIGH} 至 ${MOST_HIGH} 之间的数值，至多一位小数`) })
/** How high it really is; it is so as soon as that is a height. */
function HeightEntry({ value, onValue }: { value: number | null; onValue: (v: number) => void }) {
  const id = useId()
  const form = useForm({ defaultValues: { text: value === null ? '' : `${value}` }, validators: { onChange: HEIGHT } })
  return (
    <form noValidate onSubmit={(e) => e.preventDefault()}>
      <form.Field name="text">
        {(field) => {
          const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
          return (
            <Field data-invalid={isInvalid} className="gap-1.5">
              <FieldLabel htmlFor={id}>实际高度</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id={id}
                  name={field.name}
                  inputMode="decimal"
                  autoComplete="off"
                  aria-invalid={isInvalid}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    field.handleChange(e.target.value)
                    if (HEIGHT.safeParse({ text: e.target.value }).success) onValue(heightFrom(e.target.value))
                  }}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupText>m</InputGroupText>
                </InputGroupAddon>
              </InputGroup>
              {isInvalid && <FieldError errors={field.state.meta.errors} />}
            </Field>
          )
        }}
      </form.Field>
    </form>
  )
}
