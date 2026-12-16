import { useEffect, useRef, useState } from 'react'
import { Cancel01Icon, PlayIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import CardBuilder, { dataLine, Face } from '@/components/CardBuilder'
import { litBy, Rules, rulesOf, ruleSpot, type InForce, type Lit } from '@/components/GandengyanRules'
import GandengyanStage, { type StageHandle } from '@/components/GandengyanStage'
import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { useLandscapePhone } from '@/components/layout'
import { go } from '@/components/nav'
import { useSettings } from '@/components/useSettings'
import { BLANK, DESIGNS, designText, type Design } from '@/cards/gandengyan/design'
import type { TableEvent } from '@/cards/gandengyan/game'
import { dummyInfo, preview } from '@/cards/gandengyan/preview'
import { SKILL_KEYS, SKILL_KIND_NAME, SKILLS, type SkillInfo, type SkillKey, type SkillKind } from '@/cards/gandengyan/skills'
import type { VfxKind } from '@/cards/gandengyan/vfx'
import { bombSound, minionDieSound, minionHitSound, minionLandSound, setSound, setTame, silence, trapBannerSound, trapGemSound, trapSetSound, trapSound, vfxSound } from '@/cards/sound'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'

// The card manager (on the dev server only): every skill card, the card builder for the one chosen, and the card
// seen at work at a table of robots (preview.ts), its motion, effect and sounds as the game plays them; and every
// sound the table makes, to hear alone.

const SIZES = [2, 3, 4] as const
/** How fast the card is played out: as the game plays it, or slower to see each step. */
const SPEEDS = ['1', '0.5', '0.25'] as const
const KINDS: (SkillKind | 'all')[] = ['all', 'spell', 'minion', 'secret']
/** What the rules at the preview's top take of it (CSS px). */
const RULES_H = 68
/** Held sideways, what the column of rules at the preview's left takes of it (CSS px). */
const RULES_W = 64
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
  { label: '召唤物落地', play: () => minionLandSound() },
  { label: '召唤物受击', play: () => minionHitSound() },
  { label: '召唤物阵亡', play: () => minionDieSound() },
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
  const sideways = useLandscapePhone()
  // The builder, at the page's foot, comes once the cards over it are on the screen: its glass starts after theirs.
  const [hasBuilder, setHasBuilder] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(() => setHasBuilder(true), 250)
    return () => clearTimeout(t)
  }, [])
  /** Whether the card is being seen at work, in a window over the page. */
  const [isPlaying, setIsPlaying] = useState(false)
  // The table, its effects and its sounds go the moment the window is shut, and the window fades out empty.
  const [hasTable, setHasTable] = useState(false)
  useEffect(() => {
    if (isPlaying) return setHasTable(true)
    window.clearTimeout(timer.current)
    // (What moves goes on moving off the page, and the window waits for it, the page under it shut.)
    for (const a of table.current?.getAnimations({ subtree: true }) ?? []) a.cancel()
    setHasTable(false)
    setIsRunning(false)
    silence()
  }, [isPlaying])

  useEffect(() => {
    if (!DEV_PANEL_ENABLED) go('/cards/')
  }, [])
  useEffect(() => setSound(hasSound), [hasSound])
  // The page's sounds are the game's: no sharp sound at all, here as at the table.
  useEffect(() => {
    setTame(true)
    return () => setTame(false)
  }, [])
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

  /** Whether a card is being played out: 演示 waits for it, so two never play over each other. */
  const [isRunning, setIsRunning] = useState(false)
  /** The card as built, at work: the table set, and after a moment the card cast and played out. */
  const run = () => {
    const st = stage.current
    if (!st?.room || isRunning) return
    setIsRunning(true)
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
      timer.current = window.setTimeout(() => (p.events.length ? st.play(p.events) : setIsRunning(false)), LEAD_IN_MS / Number(speed))
    } catch {
      setError('这张卡无法演示')
      setIsRunning(false)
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
      {/* The card at work, in a window over the page (a tap on a card, or 演示): a table of robots, its controls under
          it; held sideways, at its right. The window's own buttons are a dialog's: the page's glass under the window
          would melt into a glass one. */}
      <GlassDialog open={isPlaying} onOpenChange={(open) => setIsPlaying(open)}>
        <GlassDialogContent data-glass-skip={undefined} className="!h-[min(82dvh,820px)] !w-[min(calc(100vw-2*max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))),1200px)] !p-3.5 landscape-phone:!h-[calc(100dvh-2rem)]">
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 landscape-phone:grid-cols-[minmax(0,1fr)_auto] landscape-phone:grid-rows-[auto_minmax(0,1fr)]">
            <div className="flex items-center justify-between gap-3 pl-2 landscape-phone:col-start-2">
              <GlassDialogTitle>{loaded === 'new' ? design.name || '新卡牌' : SKILLS[loaded].name}</GlassDialogTitle>
              <GlassDialogClose aria-label="关闭" className="w-12 !px-0 [&_svg]:!size-5">
                <HugeiconsIcon icon={Cancel01Icon} />
              </GlassDialogClose>
            </div>
            <section ref={table} className="relative overflow-hidden rounded-[24px] bg-black landscape-phone:col-start-1 landscape-phone:row-span-2 landscape-phone:row-start-1">
              {hasTable && <GandengyanStage ref={stage} seat={seat} sound={hasSound} timeScale={Number(speed)} top={sideways ? 0 : RULES_H} left={sideways ? RULES_W : 0} ruleAt={ruleAt} onStep={onStep} nameOf={(s) => (s === seat ? '你' : `机器人 ${s + 1}`)} onReady={() => run()} onIdle={() => setIsRunning(false)} />}
              {/* The rules in force, where a room's bar has them: over the table, or held sideways in a column at its left. */}
              <div className={`pointer-events-none absolute flex ${sideways ? 'inset-y-0 left-2 items-center' : 'inset-x-0 top-3 justify-center'}`}>
                <Rules ref={ruleRow} rules={rules} lit={lit} telling={sideways ? 'lying' : 'upright'} room={Infinity} />
              </div>
            </section>
            <form
              className="flex flex-wrap items-center justify-center gap-3 landscape-phone:col-start-2 landscape-phone:flex-col landscape-phone:flex-nowrap"
              onSubmit={(e) => {
                e.preventDefault()
                run()
              }}
            >
              <GlassDialogClose type="submit" variant="solid" disabled={isRunning} className="!bg-sky-200 !text-sky-950 dark:!bg-sky-300">
                演示
                <HugeiconsIcon icon={PlayIcon} />
              </GlassDialogClose>
              <GlassTabs aria-label="人数" size="lg" value={String(size) as '2' | '3' | '4'} onValueChange={(v) => setSize(Number(v) as 2 | 3 | 4)} options={SIZES.map((n) => ({ value: String(n) as '2' | '3' | '4', label: `${n} 人` }))} />
              <GlassTabs aria-label="速度" size="lg" value={speed} onValueChange={setSpeed} options={SPEEDS.map((v) => ({ value: v, label: v === '1' ? '原速' : `${v}×` }))} />
              <Switch label="音效" size="md" theme="dark" checked={hasSound} onChange={setHasSound} />
              {error && <p className="w-full text-center text-[15px] text-amber-300">{error}</p>}
            </form>
          </div>
        </GlassDialogContent>
      </GlassDialog>
      <div className="absolute inset-x-0 top-(--bar) bottom-0 overflow-y-auto overscroll-contain bg-black/60">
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
                  onClick={() => {
                    choose(k)
                    setIsPlaying(true)
                  }}
                >
                  <Face design={designOf(k)} />
                </button>
              ))}
            </div>
          </div>
          {hasBuilder && <CardBuilder
            design={design}
            loaded={loaded}
            onDesign={setDesign}
            onLoad={choose}
            onSave={save}
            onPlay={() => setIsPlaying(true)}
          />}
        </section>
      </div>
    </div>
    </>
  )
}
