import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert02Icon, Copy01Icon, FloppyDiskIcon, PlayIcon, RefreshIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { ACCENT } from '@/components/accent'
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { CARD_H, CARD_W } from '@/cards/art'
import { paintFace } from '@/cards/gandengyan/art'
import {
  COUNTED, isRule, TEST_NAME, TIMING_NAME, VERB_NAME, WHO_NAME,
  type Condition, type Test, type Timing, type Verb, type Who,
} from '@/cards/gandengyan/ability'
import { DESIGNS, designText, isSpecial, suggestRarity, WEIGHTS, worth, type Design, type Measures, type Weights } from '@/cards/gandengyan/design'
import { RARITY_NAME, SKILL_KEYS, SKILL_KIND_NAME, SKILLS, type Rarity, type SkillKey, type SkillKind } from '@/cards/gandengyan/skills'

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

const TIMINGS: Record<SkillKind, Timing[]> = { spell: ['cast'], minion: ['trickEnd', 'turnStart', 'lastWords', 'when', 'always'], secret: ['when'] }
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
    <div className="flex items-start gap-3">
      <span className="w-16 shrink-0 text-[15px] leading-[48px] text-slate-300">{label}</span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

/** A select whose own label is only for the screen reader (the row says it). */
function Pick<T extends string>({ label, value, options, onChange, className = '!w-52' }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; className?: string }) {
  return <GlassSelect label={label} className={`${className} gap-0 [&>:first-child]:sr-only`} options={options} value={value} onValueChange={(v) => v && onChange(v as T)} />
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
    { key: 'shed', label: '自己少 1 张', max: 3 },
    { key: 'burden', label: '自己多 1 张', max: 3 },
    { key: 'skip', label: '跳过 1 回合', max: 4 },
    { key: 'damage', label: '1 点伤害', max: 2 },
    { key: 'destroy', label: '消灭召唤物', max: 4 },
    { key: 'removeTraps', label: '移除陷阱', max: 3 },
    { key: 'swapHands', label: '交换手牌', max: 5 },
    { key: 'health', label: '每点生命', max: 2 },
    { key: 'energy', label: '每张折合费用', max: 3 },
  ]

  return (
      <div className="grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] landscape-phone:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* The card, and what it is worth. */}
        <section className="flex min-w-0 items-center gap-4 md:sticky md:top-0 md:flex-col md:self-start landscape-phone:flex-row landscape-phone:items-start">
          <div className="w-[42%] shrink-0 md:w-[min(100%,340px,44dvh)] landscape-phone:w-[min(48%,62dvh)]">
            <Face design={design} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-3 text-center">
          <div className="flex w-full flex-col items-center gap-1">
            <div className="text-[15px] text-slate-300">建议费用</div>
            <div className="text-[52px] leading-none font-semibold tracking-[-0.03em] tabular-nums">{value ? value.cost : '…'}</div>
            {value && (
              <div className="text-[15px] text-slate-300 tabular-nums">
                价值 {value.total.toFixed(2)} 张 = 单次 {value.once.toFixed(2)} × {value.times.toFixed(2)} 次{value.body ? ` + 身体 ${value.body.toFixed(2)}` : ''}
              </div>
            )}
            {value && design.cost !== value.cost && (
              <div className={`text-[15px] ${design.cost > value.cost ? 'text-rose-300' : 'text-emerald-300'}`}>
                当前费用 {design.cost}，{design.cost > value.cost ? '偏贵' : '偏便宜'}
              </div>
            )}
          </div>
          <GlassTabs aria-label="人数" size="lg" value={String(size) as '2' | '3' | '4'} onValueChange={(v) => setSize(Number(v) as 2 | 3 | 4)} options={SIZES.map((n) => ({ value: String(n) as '2' | '3' | '4', label: `${n} 人` }))} />
          </div>
        </section>

        {/* The parts. */}
        <section className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Pick
              label="载入卡牌"
              className="!w-60"
              value={loaded}
              options={[{ value: 'new' as const, label: '新卡牌' }, ...SKILL_KEYS.map((k) => ({ value: k, label: SKILLS[k].name }))]}
              onChange={(k) => {
                onLoad(k)
              }}
            />
            {onPlay && (
              <GlassButton size="lg" material="tinted" className={ACCENT} icon={<HugeiconsIcon icon={PlayIcon} />} onClick={onPlay}>
                演示
              </GlassButton>
            )}
            <GlassButton size="lg" material="tinted" className={ACCENT} icon={<HugeiconsIcon icon={saved === 'yes' ? Tick02Icon : saved === 'failed' ? Alert02Icon : FloppyDiskIcon} />} disabled={loaded === 'new'} onClick={save}>
              {saved === 'failed' ? '保存失败' : '保存'}
            </GlassButton>
            <GlassButton size="lg" aria-label="复制" className="w-12 !px-0" onClick={copy}>
              <HugeiconsIcon icon={copied ? Tick02Icon : Copy01Icon} />
            </GlassButton>
          </div>
          <Row label="名称">
            <GlassInput size="lg" className="w-60" value={design.name} maxLength={6} onValueChange={(v) => change({ name: String(v ?? '') })} clearLabel="清除" />
          </Row>
          <Row label="类型">
            <GlassTabs aria-label="类型" size="lg" value={design.kind} onValueChange={(kind) => change({ kind })} options={(['spell', 'minion', 'secret'] as SkillKind[]).map((k) => ({ value: k, label: SKILL_KIND_NAME[k] }))} />
          </Row>
          <Row label="稀有度">
            <GlassTabs aria-label="稀有度" size="lg" value={design.rarity} onValueChange={(rarity) => change({ rarity })} options={(['common', 'rare', 'epic', 'legendary'] as Rarity[]).map((r) => ({ value: r, label: RARITY_NAME[r] }))} />
            {suggestRarity(design) !== design.rarity && <span className="text-[15px] text-amber-300">建议{RARITY_NAME[suggestRarity(design)]}</span>}
          </Row>
          {TIMINGS[design.kind].length > 1 && (
            <Row label="时机">
              <Pick label="时机" value={design.timing} options={TIMINGS[design.kind].map((t) => ({ value: t, label: TIMING_NAME[t] }))} onChange={(timing) => change({ timing })} />
            </Row>
          )}
          {design.timing === 'when' && (
            <Row label="条件">
              <Pick label="条件的玩家" className="!w-40" value={design.condition?.who ?? 'next'} options={SUBJECTS.map((w) => ({ value: w, label: WHO_NAME[w] }))} onChange={(who) => change({ condition: { test: design.condition?.test ?? 'single', who } })} />
              <Pick label="条件" className="!w-60" value={design.condition?.test ?? 'single'} options={TESTS.map((t) => ({ value: t, label: TEST_NAME[t] }))} onChange={(test) => change({ condition: { who: design.condition?.who ?? 'next', test } })} />
            </Row>
          )}
          <Row label="效果">
            <Pick label="效果" value={design.verb} options={[...PLAIN_VERBS, ...SPECIAL_VERBS].map((v) => ({ value: v, label: VERB_NAME[v] }))} onChange={(verb) => change({ verb })} />
            {whom.length > 1 && <Pick label="目标" className="!w-40" value={design.who} options={whom.map((w) => ({ value: w, label: WHO_NAME[w] }))} onChange={(who) => change({ who })} />}
          </Row>
          {COUNTED.has(design.verb) && (
            <Row label="数量">
              <GlassTabs aria-label="数量" size="lg" value={String(design.n) as '1' | '2' | '3'} onValueChange={(v) => change({ n: Number(v) })} options={(['1', '2', '3'] as const).map((n) => ({ value: n, label: n }))} />
            </Row>
          )}
          {design.kind === 'spell' && (
            <Row label="持续">
              <Switch label="直到你的下一回合" size="md" theme="dark" checked={!!design.isLasting} onChange={(isLasting) => change({ isLasting })} />
            </Row>
          )}
          {design.kind === 'minion' && (
            <Row label="生命">
              <GlassTabs aria-label="生命" size="lg" value={String(design.hp ?? 2) as '1'} onValueChange={(v) => change({ hp: Number(v) })} options={(['1', '2', '3', '4', '5'] as const).map((n) => ({ value: n as '1', label: n }))} />
            </Row>
          )}
          <div className="w-full max-w-96">
            <RangeSlider label="费用" size="md" theme="dark" min={0} max={10} step={1} value={design.cost} onChange={(cost) => change({ cost })} />
          </div>
          <Row label="插画">
            <Pick label="插画" value={design.picture} options={SKILL_KEYS.map((k) => ({ value: k, label: SKILLS[k].name }))} onChange={(picture) => change({ picture })} />
          </Row>

          {/* The weights. */}
          <h2 className="mt-6 text-[20px] font-semibold">权重</h2>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {WEIGHT_ROWS.map((r) => (
              <div key={r.key} className="min-w-0">
                <RangeSlider label={`${r.label} · ${weights[r.key].toFixed(1)}`} showValue={false} size="sm" theme="dark" min={0} max={r.max} step={0.1} value={weights[r.key]} onChange={(v) => setWeight(r.key, v)} />
              </div>
            ))}
            {isSpecial(design.verb) && (
              <div className="min-w-0">
                  <RangeSlider
                    label={`${VERB_NAME[design.verb]} · ${weights.special[design.verb].toFixed(1)}`}
                    showValue={false}
                    size="sm"
                    theme="dark"
                    min={0}
                    max={8}
                    step={0.1}
                    value={weights.special[design.verb]}
                    onChange={(v) => setWeights((w) => ({ ...w, special: { ...w.special, [design.verb]: v } }))}
                  />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <GlassButton size="lg" icon={<HugeiconsIcon icon={RefreshIcon} />} onClick={() => setWeights(WEIGHTS)}>
              恢复默认
            </GlassButton>
          </div>

          {/* Every card, set against its worth. */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[20px] font-semibold">全部卡牌 · {size} 人</h2>
            <GlassActionButton size="lg" material="tinted" className={ACCENT} pendingLabel="对局中" successLabel="已更新" resetAfter={1500} onAction={() => play(size, Math.floor(Math.random() * 1e6))}>
              重新对局
            </GlassActionButton>
          </div>
          {m && (
            <p className="text-[15px] text-slate-300">
              机器人每种人数各 {m.deals} 局。胜率以 {pct(1 / size)} 为均。
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[15px] tabular-nums">
              <thead className="text-slate-400">
                <tr>
                  <th className="py-2 pr-3 font-medium">卡牌</th>
                  <th className="py-2 pr-3 font-medium">稀有度</th>
                  <th className="py-2 pr-3 font-medium">费用</th>
                  <th className="py-2 pr-3 font-medium">建议</th>
                  <th className="py-2 pr-3 font-medium">价值</th>
                  <th className="py-2 pr-3 font-medium">每局打出</th>
                  <th className="py-2 font-medium">胜率</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ k, fair, played }) => {
                  const off = SKILLS[k].cost - fair.cost
                  return (
                    <tr key={k} className="border-t border-white/10">
                      <td className="py-2 pr-3">{SKILLS[k].name}</td>
                      <td className={`py-2 pr-3 ${suggestRarity(SKILLS[k]) !== SKILLS[k].rarity ? 'text-amber-300' : ''}`}>
                        {RARITY_NAME[SKILLS[k].rarity]}
                        {suggestRarity(SKILLS[k]) !== SKILLS[k].rarity && ` → ${RARITY_NAME[suggestRarity(SKILLS[k])]}`}
                      </td>
                      <td className="py-2 pr-3">{SKILLS[k].cost}</td>
                      <td className={`py-2 pr-3 ${off > 0 ? 'text-rose-300' : off < 0 ? 'text-emerald-300' : ''}`}>{fair.cost}</td>
                      <td className="py-2 pr-3">{fair.total.toFixed(2)}</td>
                      <td className="py-2 pr-3">{played ? played.casts.toFixed(2) : '–'}</td>
                      <td className={`py-2 ${played && played.casts * (m?.deals ?? 0) >= 20 ? (played.wins > 1 / size + 0.1 ? 'text-emerald-300' : played.wins < 1 / size - 0.1 ? 'text-rose-300' : '') : 'text-slate-500'}`}>
                        {played ? pct(played.wins) : '–'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
  )
}
