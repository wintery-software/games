import { useRef, useState, type PointerEvent } from 'react'

import { Reel } from '@/components/Chips'
import { GlassPopover, GlassPopoverContent, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover'
import { Pill } from '@/components/Pill'
import { Pop } from '@/components/Pop'
import { useSettle } from '@/components/useSettle'
import { turnsLeft, type Snap } from '@/cards/gandengyan/game'
import { SKILLS, type SkillInfo, type SkillKey } from '@/cards/gandengyan/skills'

// The rules a gan deng yan table plays by for now, beside the usual: each card's that is in force, in a few words, in
// the room's own bar. One that lasts some turns shows how many are left, a fill that drains and a number.

/** What a card's rule is, in a few words (one with several: each). */
const SAYS: Partial<Record<SkillInfo['verb'], string[]>> = {
  swapParity: ['奇偶互换'],
  swapCount: ['单双互换'],
  invertOrder: ['跟牌小一级'],
  winnerDraws: ['仅赢家摸牌'],
  allRules: ['奇偶互换', '单双互换', '跟牌小一级', '仅赢家摸牌'],
  reverse: ['顺序反转'],
}

/** A rule in force: what it says, the card it is of, and the turns left to it, of how many (null: it is not told in turns). */
export type InForce = { says: string; skill: SkillKey; left: number | null; of: number }

export function rulesOf(snap: Snap | null): InForce[] {
  const out = new Map<string, InForce>()
  snap?.inForce?.forEach((skill, i) => {
    const left = turnsLeft(snap, i)
    for (const says of SAYS[SKILLS[skill].verb] ?? [SKILLS[skill].name]) {
      // (Two cards with one rule: the one that lasts longer.)
      const was = out.get(says)
      if (!was || (left ?? 0) > (was.left ?? 0)) out.set(says, { says, skill, left, of: snap.size })
    }
  })
  return [...out.values()]
}

type Hold = { onHold: (skill: SkillKey, e: PointerEvent) => void; onMove: (e: PointerEvent) => void; onLet: () => void }

/** How long the fill takes to go down by a turn, and the last of it to run out, before the pill goes (ms). */
const DRAIN_MS = 700

/** One rule's pill: held, its card is shown. `isOver`: it has ended, and runs out. */
function Rule({ rule, isOver, onHold, onMove, onLet }: { rule: InForce; isOver: boolean } & Hold) {
  const fill = useRef<HTMLSpanElement>(null)
  useSettle(fill, isOver || rule.left === null ? 0 : rule.left / rule.of, DRAIN_MS, (v) => ({ transform: `scaleX(${Math.min(1, Math.max(0, v))})` }))
  return (
    <Pill
      className="relative !h-12 gap-1.5 !px-3 text-[13px] tabular-nums"
      aria-label={`${rule.says}${rule.left === null ? '' : `，剩余 ${rule.left} 回合`}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        onHold(rule.skill, e)
      }}
      onPointerMove={onMove}
      onPointerUp={onLet}
      onPointerCancel={onLet}
    >
      <span className="absolute inset-0 overflow-hidden rounded-full" aria-hidden>
        <span ref={fill} className="absolute inset-0 origin-left opacity-45" style={{ background: SKILLS[rule.skill].vfx.colour }} />
      </span>
      <span className="relative">{rule.says}</span>
      {rule.left !== null && (
        <span className="relative font-num font-bold">
          <Reel value={isOver ? 0 : rule.left} format={String} />
        </span>
      )}
    </Pill>
  )
}

/** The rules in force, and those that just ended, till they have run out and gone. */
function useRunningOut(rules: InForce[]) {
  const [kept, setKept] = useState<{ rule: InForce; isOver: boolean }[]>([])
  const now = [...kept.map((k) => ({ rule: rules.find((r) => r.says === k.rule.says) ?? k.rule, isOver: !rules.some((r) => r.says === k.rule.says) })), ...rules.filter((r) => !kept.some((k) => k.rule.says === r.says)).map((rule) => ({ rule, isOver: false }))]
  if (JSON.stringify(now) !== JSON.stringify(kept)) setKept(now)
  return { all: now, drop: (says: string) => setKept((k) => k.filter((x) => x.rule.says !== says)) }
}

/** A pill that comes as its rule does, and once that is over runs out, and then goes. */
function Coming({ rule, isOver, isWide, onGone, ...hold }: { rule: InForce; isOver: boolean; isWide: boolean; onGone: () => void } & Hold) {
  const [isOut, setIsOut] = useState(false)
  if (!isOver && isOut) setIsOut(false)
  const none = useRef<HTMLSpanElement>(null)
  // (Run out to the eye: a third of the drain's time before what is left of it is nothing.)
  useSettle(none, isOver ? 0 : 1, rule.left === null ? 1 : DRAIN_MS * 0.6, () => ({}), { onRest: () => isOver && setIsOut(true) })
  return (
    <>
      <span ref={none} hidden />
      <Pop on={!isOut} isWide={isWide} onGone={onGone}>
        <Rule rule={rule} isOver={isOver} {...hold} />
      </Pop>
    </>
  )
}

/** The rules in the room's bar: each its pill; with `isTight`, no room for more than one: how many, and the pills in a popover. */
export function Rules({ rules, isTight, ...hold }: { rules: InForce[]; isTight: boolean } & Hold) {
  const { all, drop } = useRunningOut(rules)
  if (!all.length) return null
  const pills = (isWide: boolean) => all.map((x) => <Coming key={x.rule.says} {...x} isWide={isWide} onGone={() => drop(x.rule.says)} {...hold} />)
  if (!isTight || all.length === 1) return <div className="flex items-center gap-2">{pills(true)}</div>
  return (
    <GlassPopover tempo="default">
      <GlassPopoverTrigger className="px-3.5 tabular-nums">规则 {rules.length || all.length}</GlassPopoverTrigger>
      <GlassPopoverContent over="edge" className="w-fit">
        <GlassPopoverTitle>规则</GlassPopoverTitle>
        <div className="flex flex-col items-start gap-2">{pills(false)}</div>
      </GlassPopoverContent>
    </GlassPopover>
  )
}
