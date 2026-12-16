import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Cancel01Icon, PlayIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { ACCENT } from '@/components/accent'
import CardBuilder, { dataLine, Face } from '@/components/CardBuilder'
import { litBy, Rules, rulesOf, ruleSpot, type InForce, type Lit } from '@/components/GandengyanRules'
import { isLandscapePhone, useLandscapePhone } from '@/components/layout'
import GandengyanStage, { type StageHandle } from '@/components/GandengyanStage'
import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { go } from '@/components/nav'
import { useSettings } from '@/components/useSettings'
import { BLANK, DESIGNS, designText, type Design } from '@/cards/gandengyan/design'
import type { TableEvent } from '@/cards/gandengyan/game'
import { dummyInfo, preview } from '@/cards/gandengyan/preview'
import { SKILL_KEYS, SKILL_KIND_NAME, SKILLS, type SkillInfo, type SkillKey, type SkillKind } from '@/cards/gandengyan/skills'
import type { VfxKind } from '@/cards/gandengyan/vfx'
import { bombSound, cardFlySound, minionLandSound, setSound, trapBannerSound, trapGemSound, trapSetSound, trapSound, vfxSound } from '@/cards/sound'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'

// The card manager (on the dev server only): every skill card, the card builder for the one chosen, and the card
// seen at work at a table of robots (preview.ts), its motion, effect and sounds as the game plays them; and every
// sound the table makes, to hear alone.

const SIZES = [2, 3, 4] as const
/** How fast the card is played out: as the game plays it, or slower to see each step. */
const SPEEDS = ['1', '0.5', '0.25'] as const
const KINDS: (SkillKind | 'all')[] = ['all', 'spell', 'minion', 'secret']
/** Between the preview's controls and the hand under them, or the table beside them (CSS px). */
const CONTROLS_GAP = 10
/** What the rules at the preview's top take of it (CSS px). */
const RULES_H = 68
/** How long the table stands before the card is cast (ms). */
const LEAD_IN_MS = 600

/** Every card as the game first had it, before any draft was tried on it here. */
const ORIGINAL = new Map<SkillKey, SkillInfo>()

/** The table's card `key` made the draft, for this page's while: the table and the robots read the cards as they stand. */
function tryOn(key: SkillKey, d: Design) {
  if (!ORIGINAL.has(key)) ORIGINAL.set(key, SKILLS[key])
  const { condition: _c, hp: _h, isLasting: _l, ...base } = ORIGINAL.get(key)!
  const { picture: _p, ...parts } = d
  SKILLS[key] = { ...base, ...parts, text: designText(d) }
}

/** The card a preview's dummy minion stands in for, shown as the dummy (its face as the page draws it) till the next preview, and the card as it was. */
let standing: { key: SkillKey; was: SkillInfo } | null = null
function unstand() {
  if (standing) SKILLS[standing.key] = standing.was
  standing = null
}

/** The sounds the table makes, each alone. */
const SOUNDS: { label: string; play: () => void }[] = [
  { label: '卡牌飞出', play: () => cardFlySound() },
  { label: '召唤物落地', play: () => minionLandSound() },
  { label: '设陷阱', play: () => trapSetSound() },
  { label: '陷阱水晶', play: () => trapGemSound() },
  { label: '陷阱横幅', play: () => trapBannerSound() },
  { label: '陷阱触发', play: () => trapSound() },
  { label: '炸弹', play: () => bombSound() },
  ...(
    [
      ['tornado', '龙卷风'],
      ['frost', '冰霜'],
      ['fire', '火焰'],
      ['lightning', '闪电'],
      ['shadow', '暗影'],
      ['light', '圣光'],
      ['curse', '诅咒'],
      ['time', '时间'],
    ] as [VfxKind, string][]
  ).map(([kind, label]) => ({ label, play: () => vfxSound(kind) })),
]

export default function CardManager() {
  const [design, setDesign] = useState<Design>(() => DESIGNS.stalker)
  const [loaded, setLoaded] = useState<SkillKey | 'new'>('stalker')
  const [size, setSize] = useState<(typeof SIZES)[number]>(3)
  const [kind, setKind] = useState<SkillKind | 'all'>('all')
  const [seat, setSeat] = useState(0)
  const [error, setError] = useState('')
  const [{ effects }] = useSettings()
  const [hasSound, setHasSound] = useState(effects)
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>('1')
  const stage = useRef<StageHandle>(null)
  const timer = useRef(0)
  const [rules, setRules] = useState<InForce[]>([])
  const [lit, setLit] = useState<Lit | null>(null)
  const ruleRow = useRef<HTMLDivElement>(null)
  const table = useRef<HTMLElement>(null)
  /** Where a rule is told, or will be: a paradox's star flies there. */
  const ruleAt = (skill: SkillKey) => {
    const spot = ruleSpot(ruleRow.current, skill)
    const box = table.current?.getBoundingClientRect()
    return spot && box ? { x: spot.x - box.x, y: spot.y - box.y } : null
  }
  const onStep = (e: TableEvent) => {
    setRules(rulesOf(e.snap))
    setLit((was) => litBy(e, was))
  }
  const controls = useRef<HTMLDivElement>(null)
  const [handHeight, setHandHeight] = useState(0)
  const sideways = useLandscapePhone()
  /** Whether the card is being seen at work, its table over the page. */
  const [isPlaying, setIsPlaying] = useState(false)
  // The page is taken out under the table, and comes back where it was left.
  const page = useRef<HTMLDivElement>(null)
  const scrolled = useRef(0)
  useLayoutEffect(() => {
    if (!isPlaying && page.current) page.current.scrollTop = scrolled.current
  }, [isPlaying])

  useEffect(() => {
    if (!DEV_PANEL_ENABLED) go('/cards/')
  }, [])
  useEffect(() => setSound(hasSound), [hasSound])
  const designOf = (k: SkillKey | 'new') => (k === 'new' ? BLANK : DESIGNS[k])
  /** The card written into the deck (scripts/cards.mjs), and the game here playing it so from now. */
  const save = async () => {
    if (loaded === 'new') return false
    try {
      const r = await fetch(`/api/cards/${loaded}`, { method: 'POST', body: dataLine(design) })
      if (!r.ok) return false
    } catch {
      return false
    }
    DESIGNS[loaded] = design
    tryOn(loaded, design)
    ORIGINAL.set(loaded, SKILLS[loaded])
    return true
  }
  // The cards put back as the game has them, as the page goes.
  useEffect(
    () => () => {
      unstand()
      for (const [k, info] of ORIGINAL) SKILLS[k] = info
      ORIGINAL.clear()
    },
    [],
  )

  /** The card as built, at work: the table set, and after a moment the card cast and played out. */
  const run = () => {
    const st = stage.current
    if (!st?.room) return
    const key = loaded === 'new' ? design.picture : loaded
    unstand()
    tryOn(key, design)
    try {
      const p = preview(key, size)
      if (p.dummy) {
        standing = { key: p.dummy, was: SKILLS[p.dummy] }
        SKILLS[p.dummy] = dummyInfo(p.dummy)
      }
      setError(p.hasActed ? '' : '这张卡在几局内都没有生效')
      window.clearTimeout(timer.current)
      setSeat(p.caster)
      st.room.setSeat(p.caster)
      st.show(p.start)
      setRules(rulesOf(p.start))
      setLit(null)
      timer.current = window.setTimeout(() => st.play(p.events), LEAD_IN_MS / Number(speed))
    } catch {
      setError('这张卡无法演示')
    }
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const choose = (k: SkillKey | 'new') => {
    setLoaded(k)
    setDesign(designOf(k))
  }
  const shown = SKILL_KEYS.filter((k) => kind === 'all' || SKILLS[k].kind === kind)

  if (!DEV_PANEL_ENABLED) return null
  return (
    <>
      {/* The card at work over the page, filling the screen as the game does, its controls over the hand; held sideways,
          at the right. It is there only while it is seen, so the page under it scrolls with no table in the way. */}
      {isPlaying && (
        <section ref={table} className="fixed inset-x-0 top-(--bar) bottom-0 z-10 overflow-hidden bg-black">
          <GandengyanStage ref={stage} seat={seat} sound={hasSound} timeScale={Number(speed)} bottom={() => (isLandscapePhone() ? 0 : (controls.current?.offsetHeight ?? 0) + CONTROLS_GAP)} right={() => (isLandscapePhone() ? (controls.current?.offsetWidth ?? 0) : 0)} handRight={() => (isLandscapePhone() ? (controls.current?.offsetWidth ?? 0) : 0)} onLayout={setHandHeight} top={RULES_H} ruleAt={ruleAt} onStep={onStep} nameOf={(s) => (s === seat ? '你' : `机器人 ${s + 1}`)} onReady={() => run()} />
          {/* The rules in force, where a room's bar has them. */}
          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
            <Rules ref={ruleRow} rules={rules} lit={lit} telling="upright" room={Infinity} />
          </div>
          <div
            ref={controls}
            className="absolute inset-x-0 flex flex-wrap items-center justify-center gap-3 px-4 landscape-phone:inset-y-0 landscape-phone:left-auto landscape-phone:flex-col landscape-phone:flex-nowrap landscape-phone:pr-[max(16px,env(safe-area-inset-right))]"
            style={{ bottom: sideways ? 0 : handHeight + CONTROLS_GAP }}
          >
            <GlassButton size="lg" material="tinted" className={ACCENT} icon={<HugeiconsIcon icon={PlayIcon} />} onClick={run}>
              演示
            </GlassButton>
            <GlassTabs aria-label="人数" size="lg" value={String(size) as '2' | '3' | '4'} onValueChange={(v) => setSize(Number(v) as 2 | 3 | 4)} options={SIZES.map((n) => ({ value: String(n) as '2' | '3' | '4', label: `${n} 人` }))} />
            <GlassTabs aria-label="速度" size="lg" value={speed} onValueChange={setSpeed} options={SPEEDS.map((v) => ({ value: v, label: v === '1' ? '原速' : `${v}×` }))} />
            <Switch label="音效" size="md" theme="dark" checked={hasSound} onChange={setHasSound} />
            <GlassButton size="lg" aria-label="关闭" className="w-12 !px-0" onClick={() => setIsPlaying(false)}>
              <HugeiconsIcon icon={Cancel01Icon} />
            </GlassButton>
            {error && <p className="w-full text-center text-[15px] text-amber-300">{error}</p>}
          </div>
        </section>
      )}
      {/* Out of sight under the table: its glass would show through, and melt into the controls over it. */}
      <div ref={page} className={`absolute inset-x-0 top-(--bar) bottom-0 overflow-y-auto overscroll-contain bg-black/60 ${isPlaying ? 'hidden' : ''}`}>
      <div className="mx-auto grid max-w-[1480px] gap-8 px-[max(3vw,16px)] pt-6 pb-[max(24px,env(safe-area-inset-bottom))]">
        {/* The sounds, each alone. */}
        <section className="flex w-full flex-col gap-2">
          <h2 className="text-[20px] font-semibold">音效</h2>
          <div className="flex flex-wrap gap-2">
            {SOUNDS.map((s) => (
              <GlassButton key={s.label} size="md" onClick={s.play}>
                {s.label}
              </GlassButton>
            ))}
          </div>
        </section>

        {/* Every card, and the builder. */}
        <section className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-3">
            <GlassTabs aria-label="类型" size="lg" value={kind} onValueChange={setKind} options={KINDS.map((k) => ({ value: k, label: k === 'all' ? '全部' : SKILL_KIND_NAME[k] }))} />
            <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
              {shown.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-label={SKILLS[k].name}
                  aria-pressed={loaded === k}
                  className={`rounded-[10px] p-1 ${loaded === k ? 'bg-sky-300' : 'bg-transparent'}`}
                  onClick={() => choose(k)}
                >
                  <Face design={designOf(k)} />
                </button>
              ))}
            </div>
          </div>
          <CardBuilder
            design={design}
            loaded={loaded}
            onDesign={setDesign}
            onLoad={choose}
            onSave={save}
            onPlay={() => {
              scrolled.current = page.current?.scrollTop ?? 0
              setIsPlaying(true)
            }}
          />
        </section>
      </div>
    </div>
    </>
  )
}
