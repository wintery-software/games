import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Play, RotateCcw, Save, TriangleAlert } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { CARD_H, CARD_W } from '@/cards/art'
import { paintFace, photosLoaded } from '@/cards/gandengyan/art'
import {
  COUNTED, isRule, TEST_NAME, TIMING_NAME, VERB_NAME, WHO_NAME,
  type Condition, type Test, type Timing, type Verb, type Who,
} from '@/cards/gandengyan/ability'
import { DESIGNS, designText, isSpecial, suggestRarity, WEIGHTS, worth, type Design, type Measures, type Weights } from '@/cards/gandengyan/design'
import { RARITY_NAME, SKILL_KEYS, SKILL_KIND_NAME, SKILLS, type Rarity, type SkillKey, type SkillKind } from '@/cards/gandengyan/skills'
import { numberText } from '@/shared/formats'

// The card builder, in the card manager (on the dev server only): a gan deng yan skill card put together from its
// parts (design.ts), its face drawn as the game draws it, its text written in the card terms, and its worth set
// against its cost, with what robot play measured (balance.ts). The weights are the reader's to tune, kept in the
// browser. The card it holds is the manager's (`design`, `loaded`).

const WEIGHTS_KEY = 'games:gandengyan-weights'
const SIZES = [2, 3, 4] as const
/** Deals the robots play at each size of table, for the measures. */
const DEALS = 400
/** Robot play kept for the deck it was played with: `deck:size:seed` → its measures. */
const MEASURES_KEY = 'games:gandengyan-measures'

/** The deck as built into the page (as the worker plays it, before any draft is tried on here), as a short hash: kept measures are for this deck only. */
const DECK = deckKey()
function deckKey() {
  const text = JSON.stringify(SKILL_KEYS.map((k) => [k, SKILLS[k]]))
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}

function keptMeasures(key: string): Measures | null {
  try {
    return (JSON.parse(localStorage.getItem(MEASURES_KEY) ?? '{}') as Record<string, Measures>)[key] ?? null
  } catch {
    return null
  }
}

/** Kept with the others for this deck; those for any other deck dropped. */
function keepMeasures(key: string, m: Measures) {
  try {
    const deck = key.split(':')[0]
    const all = JSON.parse(localStorage.getItem(MEASURES_KEY) ?? '{}') as Record<string, Measures>
    const left = Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(`${deck}:`)))
    localStorage.setItem(MEASURES_KEY, JSON.stringify({ ...left, [key]: m }))
  } catch {
    // (No storage: worked out again next time.)
  }
}

const TIMINGS: Record<SkillKind, Timing[]> = { spell: ['cast'], minion: ['beforeDraw', 'afterPlay', 'lastWords', 'when', 'always'], secret: ['when'] }
const TESTS = Object.keys(TEST_NAME) as Test[]
const SUBJECTS: Condition['who'][] = ['next', 'prev', 'anyOpponent', 'you']
const PLAIN_VERBS: Verb[] = ['draw', 'discardLowest', 'skip', 'give', 'damage', 'destroy', 'removeTraps', 'swapHands', 'noDraw']
const SPECIAL_VERBS = (Object.keys(VERB_NAME) as Verb[]).filter(isSpecial)

/** Whom each verb may land on. */
function whomFor(verb: Verb, hasCondition: boolean): Who[] {
  const them: Who[] = hasCondition ? ['them'] : []
  switch (verb) {
    case 'draw':
      return [...them, 'next', 'prev', 'allOpponents', 'allPlayers', 'you']
    case 'discardLowest':
    case 'noDraw':
      return ['you']
    case 'skip':
    case 'give':
    case 'swapHands':
      return [...them, 'next', 'prev']
    case 'damage':
    case 'destroy':
      return [...them, 'next', 'prev', 'allOpponents', 'allPlayers']
    case 'removeTraps':
      return [...them, 'next', 'prev', 'allOpponents']
    case 'reverse':
    case 'leeway':
    case 'guard':
      return ['you']
    case 'cancelPlay':
    case 'reflect':
      return ['them']
    default:
      return ['allPlayers']
  }
}

/** A design made whole after a change: its timing fits its kind, its target its verb. */
function settle(d: Design): Design {
  const out = { ...d }
  if (!TIMINGS[out.kind].includes(out.timing)) out.timing = TIMINGS[out.kind][0]
  if (out.kind === 'minion') out.hp ??= 2
  else delete out.hp
  if (out.kind !== 'spell' || !isRule(out.verb)) delete out.isLasting
  if (out.timing === 'when' && !out.condition) out.condition = { who: 'next', test: 'single' }
  if (out.timing !== 'when') delete out.condition
  const whom = whomFor(out.verb, !!out.condition)
  if (!whom.includes(out.who)) out.who = whom[0]
  if (!COUNTED.has(out.verb)) out.n = 1
  return out
}

function loadWeights(): Weights {
  try {
    const kept = JSON.parse(localStorage.getItem(WEIGHTS_KEY) ?? 'null')
    if (kept) return { ...WEIGHTS, ...kept, special: { ...WEIGHTS.special, ...kept.special } }
  } catch {
    // (Nothing kept, or no storage.)
  }
  return WEIGHTS
}

/** Faces waiting to be drawn, in their order on the page: so many a frame as take this long (ms), never all of a page at once. */
const FRAME_MS = 5
const faces = new Set<() => void>()
let facing = 0
function drawFaces() {
  const until = performance.now() + FRAME_MS
  for (const draw of faces) {
    faces.delete(draw)
    draw()
    if (performance.now() > until) break
  }
  facing = faces.size ? requestAnimationFrame(drawFaces) : 0
}
function drawSoon(draw: () => void) {
  faces.add(draw)
  facing ||= requestAnimationFrame(drawFaces)
}

/** The card's face, as the game draws it. */
export function Face({ design }: { design: Design }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const text = designText(design)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const draw = () => {
      const w = Math.round(c.clientWidth * devicePixelRatio)
      const h = Math.round((w * CARD_H) / CARD_W)
      if (!w) return
      if (c.width !== w || c.height !== h) {
        c.width = w
        c.height = h
      }
      const g = c.getContext('2d')
      if (g) paintFace(g, { ...design, text }, design.picture, w, h)
    }
    // (Told of its size at once, so drawn then too.)
    const ro = new ResizeObserver(() => drawSoon(draw))
    ro.observe(c)
    if (document.fonts.status !== 'loaded') void document.fonts.ready.then(() => c.isConnected && drawSoon(draw))
    void photosLoaded().then(() => c.isConnected && drawSoon(draw))
    return () => {
      ro.disconnect()
      faces.delete(draw)
    }
  }, [design, text])
  return <canvas ref={ref} role="img" aria-label={`${design.name}：${text}`} className="aspect-[63/88] w-full" />
}

/** A labelled row of the form. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Label className="w-16 shrink-0 text-muted-foreground">{label}</Label>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

/** A select whose own label is only for the screen reader (the row says it). */
function Pick<T extends string>({ label, value, options, onChange, className = 'w-52' }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <Select items={options} value={value} onValueChange={(v) => v && onChange(v as T)}>
      <SelectTrigger aria-label={label} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** One of a few, side by side. */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <ToggleGroup aria-label={label} variant="outline" value={[value]} onValueChange={(v) => v[0] && onChange(v[0] as T)}>
      {options.map((o) => (
        <ToggleGroupItem key={o.value} value={o.value}>
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** A slider with its label and value above it. */
function Knob({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex justify-between gap-3">
        <Label>{label}</Label>
        <span className="text-muted-foreground tabular-nums">{step < 1 ? numberText(value, 1, 1) : value}</span>
      </div>
      <Slider aria-label={label} min={min} max={max} step={step} value={[value]} onValueChange={(x) => onChange(Array.isArray(x) ? x[0] : x)} />
    </div>
  )
}

const pct = (x: number) => `${Math.round(x * 100)}%`

type Props = {
  /** The card being built, and the card it began as ('new': none). */
  design: Design
  loaded: SkillKey | 'new'
  onDesign: (d: Design) => void
  onLoad: (k: SkillKey | 'new') => void
  /** The card written into the deck as it is now: whether it was. */
  onSave: () => Promise<boolean>
  /** The card as built seen at work, where there is a table to see it at. */
  onPlay?: () => void
}

/** A card as the deck's data holds it (skills.ts), on one line: as built, with the copies and effect of the card whose picture it has. */
export function dataLine(design: Design) {
  const s = SKILLS[design.picture]
  const { picture: _, ...card } = design
  const write = (v: unknown): string =>
    typeof v === 'string' ? `'${v.replace(/'/g, "\\'")}'` : v && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${write(x)}`).join(', ')} }` : String(v)
  return `{ ${Object.entries({ ...card, copies: s.copies, vfx: s.vfx }).map(([k, v]) => `${k}: ${write(v)}`).join(', ')} }`
}

export default function CardBuilder({ design, loaded, onDesign: setDesign, onLoad, onSave, onPlay }: Props) {
  const [size, setSize] = useState<(typeof SIZES)[number]>(3)
  const [weights, setWeights] = useState<Weights>(WEIGHTS)
  const [measures, setMeasures] = useState<Partial<Record<number, Measures>>>({})
  useEffect(() => setWeights(loadWeights()), [])
  useEffect(() => {
    try {
      localStorage.setItem(WEIGHTS_KEY, JSON.stringify(weights))
    } catch {
      // (No storage: the weights last as long as the page.)
    }
  }, [weights])

  /**
   * Robot play, worked out only for the size of table shown, in a worker so the page never waits on it, and kept: for
   * the deck as it is (its data hashed), the answer is read back at once, and played again only once a card changes.
   */
  const worker = useRef<Worker | null>(null)
  const asked = useRef(new Set<string>())
  const play = (n: number, seed: number) =>
    new Promise<void>((done) => {
      const key = `${DECK}:${n}:${seed}`
      const kept = seed === 1 ? keptMeasures(key) : null
      if (kept) {
        setMeasures((was) => ({ ...was, [n]: kept }))
        return done()
      }
      worker.current ??= new Worker(new URL('../cards/gandengyan/measureWorker.ts', import.meta.url), { type: 'module' })
      const w = worker.current
      const heard = (e: MessageEvent<{ size: number; seed: number; measures: Measures }>) => {
        if (e.data.size !== n || e.data.seed !== seed) return
        w.removeEventListener('message', heard)
        if (seed === 1) keepMeasures(key, e.data.measures)
        setMeasures((was) => ({ ...was, [n]: e.data.measures }))
        done()
      }
      w.addEventListener('message', heard)
      w.postMessage({ size: n, deals: DEALS, seed })
    })
  useEffect(() => {
    if (measures[size] || asked.current.has(`${size}`)) return
    asked.current.add(`${size}`)
    void play(size, 1)
  }, [size])
  useEffect(
    () => () => {
      worker.current?.terminate()
      worker.current = null
    },
    [],
  )

  const change = (part: Partial<Design>) => setDesign(settle({ ...design, ...part }))
  const m = measures[size]
  const value = m ? worth(design, weights, m) : null
  const whom = whomFor(design.verb, !!design.condition)
  const rows = useMemo(
    () => (m ? SKILL_KEYS.map((k) => ({ k, fair: worth(DESIGNS[k], weights, m), played: m.cards[k] })) : []),
    [m, weights],
  )

  const [saved, setSaved] = useState<'no' | 'yes' | 'failed'>('no')
  const save = async () => {
    setSaved((await onSave()) ? 'yes' : 'failed')
    setTimeout(() => setSaved('no'), 1500)
  }
  const [isReplaying, setIsReplaying] = useState(false)
  const replay = async () => {
    setIsReplaying(true)
    await play(size, Math.floor(Math.random() * 1e6))
    setIsReplaying(false)
  }
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    const line = dataLine(design)
    try {
      await navigator.clipboard.writeText(line)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // (The browser would not: nothing to show.)
    }
  }

  const setWeight = (key: Exclude<keyof Weights, 'special'>, v: number) => setWeights((w) => ({ ...w, [key]: v }))
  const WEIGHT_ROWS: { key: Exclude<keyof Weights, 'special'>; label: string; max: number }[] = [
    { key: 'draw', label: '对手摸 1 张', max: 3 },
    { key: 'shed', label: '己方少 1 张', max: 3 },
    { key: 'burden', label: '己方多 1 张', max: 3 },
    { key: 'skip', label: '跳过 1 个出牌阶段', max: 4 },
    { key: 'damage', label: '1 点伤害', max: 2 },
    { key: 'destroy', label: '消灭召唤物', max: 4 },
    { key: 'removeTraps', label: '移除陷阱', max: 3 },
    { key: 'swapHands', label: '交换手牌', max: 5 },
    { key: 'health', label: '每点生命', max: 2 },
    { key: 'energy', label: '每张折合费用', max: 3 },
  ]

  const sizes = SIZES.map((n) => ({ value: String(n) as '2' | '3' | '4', label: `${n} 人` }))
  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] landscape-phone:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {/* The card, and what it is worth. */}
      <section className="flex min-w-0 items-center gap-4 md:sticky md:top-0 md:flex-col md:self-start landscape-phone:flex-row landscape-phone:items-start">
        <div className="w-[42%] shrink-0 md:w-[min(100%,340px,44dvh)] landscape-phone:w-[min(48%,62dvh)]">
          <Face design={design} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-center gap-3 text-center">
          <div className="flex w-full flex-col items-center gap-1">
            <div className="text-muted-foreground">建议费用</div>
            <div className="text-5xl leading-none font-semibold tracking-tight tabular-nums">{value ? value.cost : '…'}</div>
            {value && (
              <div className="text-muted-foreground tabular-nums">
                价值 {numberText(value.total, 2, 2)} 张 = 单次 {numberText(value.once, 2, 2)} × {numberText(value.times, 2, 2)} 次{value.body ? ` + 身体 ${numberText(value.body, 2, 2)}` : ''}
              </div>
            )}
            {value && design.cost !== value.cost && (
              <div className={design.cost > value.cost ? 'text-destructive' : 'text-emerald-400'}>
                当前费用 {design.cost}，{design.cost > value.cost ? '偏贵' : '偏便宜'}
              </div>
            )}
          </div>
          <Choice label="人数" value={String(size) as '2' | '3' | '4'} options={sizes} onChange={(v) => setSize(Number(v) as 2 | 3 | 4)} />
        </div>
      </section>

      {/* The parts. */}
      <section className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Pick
            label="载入卡牌"
            className="w-60"
            value={loaded}
            options={[{ value: 'new' as const, label: '新卡牌' }, ...SKILL_KEYS.map((k) => ({ value: k, label: SKILLS[k].name }))]}
            onChange={(k) => onLoad(k)}
          />
          {onPlay && (
            <Button onClick={onPlay}>
              <Play />
              演示
            </Button>
          )}
          <Button variant="secondary" disabled={loaded === 'new'} onClick={save}>
            {saved === 'yes' ? <Check /> : saved === 'failed' ? <TriangleAlert /> : <Save />}
            {saved === 'failed' ? '保存失败' : '保存'}
          </Button>
          <Button variant="outline" size="icon" aria-label="复制" onClick={copy}>
            {copied ? <Check /> : <Copy />}
          </Button>
        </div>
        <Row label="名称">
          <Input className="w-60" value={design.name} maxLength={6} onChange={(e) => change({ name: e.target.value })} />
        </Row>
        <Row label="类型">
          <Choice label="类型" value={design.kind} options={(['spell', 'minion', 'secret'] as SkillKind[]).map((k) => ({ value: k, label: SKILL_KIND_NAME[k] }))} onChange={(kind) => change({ kind })} />
        </Row>
        <Row label="稀有度">
          <Choice label="稀有度" value={design.rarity} options={(['common', 'rare', 'epic', 'legendary'] as Rarity[]).map((r) => ({ value: r, label: RARITY_NAME[r] }))} onChange={(rarity) => change({ rarity })} />
          {suggestRarity(design) !== design.rarity && <span className="text-amber-400">建议{RARITY_NAME[suggestRarity(design)]}</span>}
        </Row>
        {TIMINGS[design.kind].length > 1 && (
          <Row label="时机">
            <Pick label="时机" value={design.timing} options={TIMINGS[design.kind].map((t) => ({ value: t, label: TIMING_NAME[t] }))} onChange={(timing) => change({ timing })} />
          </Row>
        )}
        {design.timing === 'when' && (
          <Row label="条件">
            <Pick label="条件的玩家" className="w-40" value={design.condition?.who ?? 'next'} options={SUBJECTS.map((w) => ({ value: w, label: WHO_NAME[w] }))} onChange={(who) => change({ condition: { test: design.condition?.test ?? 'single', who } })} />
            <Pick label="条件" className="w-60" value={design.condition?.test ?? 'single'} options={TESTS.map((t) => ({ value: t, label: TEST_NAME[t] }))} onChange={(test) => change({ condition: { who: design.condition?.who ?? 'next', test } })} />
          </Row>
        )}
        <Row label="效果">
          <Pick label="效果" value={design.verb} options={[...PLAIN_VERBS, ...SPECIAL_VERBS].map((v) => ({ value: v, label: VERB_NAME[v] }))} onChange={(verb) => change({ verb })} />
          {whom.length > 1 && <Pick label="目标" className="w-40" value={design.who} options={whom.map((w) => ({ value: w, label: WHO_NAME[w] }))} onChange={(who) => change({ who })} />}
        </Row>
        {COUNTED.has(design.verb) && (
          <Row label="数量">
            <Choice label="数量" value={String(design.n) as '1' | '2' | '3'} options={(['1', '2', '3'] as const).map((n) => ({ value: n, label: n }))} onChange={(v) => change({ n: Number(v) })} />
          </Row>
        )}
        {design.kind === 'spell' && (
          <Row label="持续">
            <div className="flex items-center gap-2">
              <Switch id="lasting" checked={!!design.isLasting} onCheckedChange={(isLasting) => change({ isLasting })} />
              <Label htmlFor="lasting">直到你的下个摸牌阶段前</Label>
            </div>
          </Row>
        )}
        {design.kind === 'minion' && (
          <Row label="生命">
            <Choice label="生命" value={String(design.hp ?? 2)} options={['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: n }))} onChange={(v) => change({ hp: Number(v) })} />
          </Row>
        )}
        <div className="w-full max-w-96">
          <Knob label="费用" min={0} max={10} step={1} value={design.cost} onChange={(cost) => change({ cost })} />
        </div>
        <Row label="插画">
          <Pick label="插画" value={design.picture} options={SKILL_KEYS.map((k) => ({ value: k, label: SKILLS[k].name }))} onChange={(picture) => change({ picture })} />
        </Row>

        {/* The weights. */}
        <h2 className="mt-6 text-xl font-semibold">权重</h2>
        <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {WEIGHT_ROWS.map((r) => (
            <Knob key={r.key} label={r.label} min={0} max={r.max} step={0.1} value={weights[r.key]} onChange={(v) => setWeight(r.key, v)} />
          ))}
          {isSpecial(design.verb) && (
            <Knob label={VERB_NAME[design.verb]} min={0} max={8} step={0.1} value={weights.special[design.verb]} onChange={(v) => setWeights((w) => ({ ...w, special: { ...w.special, [design.verb]: v } }))} />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setWeights(WEIGHTS)}>
            <RotateCcw />
            恢复默认
          </Button>
        </div>

        {/* Every card, set against its worth. */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">全部卡牌 · {size} 人</h2>
          <Button disabled={isReplaying} onClick={replay}>
            {isReplaying ? '对局中' : '重新对局'}
          </Button>
        </div>
        {m && (
          <p className="text-muted-foreground">
            机器人每种人数各 {m.deals} 局。胜率均值为 {pct(1 / size)}。
          </p>
        )}
        <Table className="tabular-nums">
          <TableHeader>
            <TableRow>
              <TableHead>卡牌</TableHead>
              <TableHead>稀有度</TableHead>
              <TableHead>费用</TableHead>
              <TableHead>建议</TableHead>
              <TableHead>价值</TableHead>
              <TableHead>每局使用</TableHead>
              <TableHead>胜率</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ k, fair, played }) => {
              const off = SKILLS[k].cost - fair.cost
              const rarity = suggestRarity(SKILLS[k])
              return (
                <TableRow key={k}>
                  <TableCell>{SKILLS[k].name}</TableCell>
                  <TableCell className={rarity !== SKILLS[k].rarity ? 'text-amber-400' : ''}>
                    {RARITY_NAME[SKILLS[k].rarity]}
                    {rarity !== SKILLS[k].rarity && ` → ${RARITY_NAME[rarity]}`}
                  </TableCell>
                  <TableCell>{SKILLS[k].cost}</TableCell>
                  <TableCell className={off > 0 ? 'text-destructive' : off < 0 ? 'text-emerald-400' : ''}>{fair.cost}</TableCell>
                  <TableCell>{numberText(fair.total, 2, 2)}</TableCell>
                  <TableCell>{played ? numberText(played.casts, 2, 2) : '–'}</TableCell>
                  <TableCell className={played && played.casts * (m?.deals ?? 0) >= 20 ? (played.wins > 1 / size + 0.1 ? 'text-emerald-400' : played.wins < 1 / size - 0.1 ? 'text-destructive' : '') : 'text-muted-foreground'}>
                    {played ? pct(played.wins) : '–'}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </section>
    </div>
  )
}
