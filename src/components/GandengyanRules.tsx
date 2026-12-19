import { Cards02Icon, ContrastIcon, Infinity01Icon, Rotate02Icon, SquareUnlock02Icon, Stairs01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { useRef, useState, type PointerEvent, type Ref } from 'react'

import { Reel } from '@/components/Chips'
import { GlassPopover, GlassPopoverContent, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover'
import { Pill } from '@/components/Pill'
import { Pop } from '@/components/Pop'
import { useSettle } from '@/components/useSettle'
import { turnsLeft, type Snap, type TableEvent } from '@/cards/gandengyan/game'
import { SKILLS, type SkillInfo, type SkillKey } from '@/cards/gandengyan/skills'

// The rules a gan deng yan table plays by for now, beside the usual: each card's that is in force, in a few words, in
// the room's own bar; where that is narrow, in its mark alone. One that lasts some turns shows how many are left, a
// fill that drains and a number. A paradox's star lands on its pill (cards/gandengyan/effects.ts): that lights up, and
// is filled again if it was there.

/** What a card's rule is, in a few words, and its mark. */
const SAYS: Partial<Record<SkillInfo['verb'], { says: string; icon: IconSvgElement }>> = {
  swapParity: { says: '奇偶互换', icon: ContrastIcon },
  swapCount: { says: '单双互换', icon: Cards02Icon },
  invertOrder: { says: '跟牌须小一级', icon: Stairs01Icon },
  winnerDraws: { says: '仅赢家摸牌', icon: Infinity01Icon },
  reverse: { says: '出牌顺序反转', icon: Rotate02Icon },
  leeway: { says: '跟牌只需更大', icon: SquareUnlock02Icon },
}
const saysOf = (skill: SkillKey) => SAYS[SKILLS[skill].verb]?.says ?? SKILLS[skill].name

/** A rule in force: what it says, the card it is of, and the turns left to it, of how many (null: it is not told in turns). */
export type InForce = { says: string; skill: SkillKey; left: number | null; of: number }

export function rulesOf(snap: Snap | null): InForce[] {
  const out = new Map<string, InForce>()
  snap?.inForce?.forEach((skill, i) => {
    const left = turnsLeft(snap, i)
    const says = saysOf(skill)
    // (Two cards with one rule: the one that lasts longer.)
    const was = out.get(says)
    if (!was || (left ?? 0) > (was.left ?? 0)) out.set(says, { says, skill, left, of: snap.size })
  })
  return [...out.values()]
}

/** A rule just put in force (again, or anew): its pill lights up, once for each `n`. */
export type Lit = { says: string; n: number }

/** The rule step `e` puts in force (null: none). */
export function litBy(e: TableEvent, was: Lit | null): Lit | null {
  const rule = e.kind === 'effect' ? e.snap.inForce?.at(-1) : undefined
  return rule && e.note?.skill && SKILLS[e.note.skill].isLasting ? { says: saysOf(rule), n: (was?.n ?? 0) + 1 } : was
}

/** Where `skill`'s rule is told in `row` (Rules' own), or will be once it is in force (CSS px). */
export function ruleSpot(row: HTMLElement | null, skill: SkillKey) {
  if (!row) return null
  const at = row.querySelector(`[data-rule="${saysOf(skill)}"]`) ?? row.querySelector('[data-rules]')
  const b = (at ?? row).getBoundingClientRect()
  if (at) return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  // (At the row's end, where it will grow out of.)
  const isColumn = getComputedStyle(row).flexDirection === 'column'
  if (!row.childElementCount) return { x: b.x + b.width / 2, y: isColumn ? b.y : b.y + b.height / 2 }
  return isColumn ? { x: b.x + b.width / 2, y: b.bottom + 8 } : { x: b.right + 8, y: b.y + b.height / 2 }
}

type Hold = { onHold?: (skill: SkillKey, e: PointerEvent) => void; onMove?: (e: PointerEvent) => void; onLet?: () => void }

/** How long the fill takes to go down by a turn, and the last of it to run out, before the pill goes (ms). */
const DRAIN_MS = 700
/** How long a pill stays lit by the star that lands on it (ms). */
const LIT_MS = 900

/** How a rule is told: in words, or in its mark alone, upright in a row or lying in a column. */
export type Telling = 'words' | 'upright' | 'lying'

/** A pill's light as a star lands on it, going out. */
function Flash({ colour }: { colour: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useSettle(ref, 0, LIT_MS, (v) => ({ opacity: String(Math.min(1, Math.max(0, v))) }), { from: 1 })
  return <span ref={ref} className="absolute inset-0" style={{ background: `color-mix(in srgb, ${colour} 45%, white)` }} />
}

/** One rule's pill: held, its card is shown. It fills as it comes, and again as its card is cast anew. `isOver`: it has ended, and runs out. */
function Rule({ rule, isOver, lit, telling, onHold, onMove, onLet }: { rule: InForce; isOver: boolean; lit: number; telling: Telling } & Hold) {
  const fill = useRef<HTMLSpanElement>(null)
  const isUpright = telling === 'upright'
  useSettle(fill, isOver || rule.left === null ? 0 : rule.left / rule.of, DRAIN_MS, (v) => ({ transform: `scale${isUpright ? 'Y' : 'X'}(${Math.min(1, Math.max(0, v))})` }), { from: 0 })
  const icon = SAYS[SKILLS[rule.skill].verb]?.icon
  const { colour } = SKILLS[rule.skill].vfx
  const shape = { words: '!h-12 !gap-1 !px-2.5 !text-[13px]', upright: '!h-12 w-8 flex-col justify-center !gap-0 !px-0 !text-[12px] leading-none', lying: '!h-6 w-12 justify-center !gap-0.5 !px-0 !text-[12px] leading-none' }[telling]
  return (
    <Pill
      className={`relative tabular-nums ${shape}`}
      aria-label={`${rule.says}${rule.left === null ? '' : `，剩余 ${rule.left} 个回合`}`}
      data-rule={rule.says}
      onPointerDown={(e) => {
        if (!onHold) return
        e.currentTarget.setPointerCapture(e.pointerId)
        onHold(rule.skill, e)
      }}
      onPointerMove={onMove}
      onPointerUp={onLet}
      onPointerCancel={onLet}
    >
      <span className="absolute inset-0 overflow-hidden rounded-full" aria-hidden>
        <span ref={fill} className={`absolute inset-0 opacity-45 ${isUpright ? 'origin-bottom' : 'origin-left'}`} style={{ background: colour }} />
        {lit > 0 && <Flash key={lit} colour={colour} />}
      </span>
      {icon && <HugeiconsIcon icon={icon} size={telling === 'upright' ? 18 : 16} strokeWidth={2} className="relative shrink-0" />}
      {telling === 'words' && <span className="relative">{rule.says}</span>}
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

/** A pill that comes as its rule does, and once that is over runs out, and then goes. `isShown`: there is room for it. */
function Coming({ rule, isOver, lit, telling, isInRow, isShown, onGone, ...hold }: { rule: InForce; isOver: boolean; lit: number; telling: Telling; isInRow: boolean; isShown: boolean; onGone: () => void } & Hold) {
  const [isOut, setIsOut] = useState(false)
  if (!isOver && isOut) setIsOut(false)
  const none = useRef<HTMLSpanElement>(null)
  // (Run out to the eye: a third of the drain's time before what is left of it is nothing.)
  useSettle(none, isOver ? 0 : 1, rule.left === null ? 1 : DRAIN_MS * 0.6, () => ({}), { onRest: () => isOver && (isShown ? setIsOut(true) : onGone()) })
  return (
    <>
      <span ref={none} hidden />
      <Pop on={!isOut && isShown} isWide={isInRow && telling !== 'lying'} isTall={isInRow && telling === 'lying'} onGone={() => isOut && onGone()}>
        <Rule rule={rule} isOver={isOver} lit={lit} telling={telling} {...hold} />
      </Pop>
    </>
  )
}

/**
 * The rules in the room's bar: each its pill. More than there is `room` for: the first `kept` of them, and how many
 * more behind a button, all of them in its popover. `ref`: their row (see ruleSpot).
 */
export function Rules({ ref, rules, room, kept = 0, lit = null, telling = 'words', ...hold }: { ref?: Ref<HTMLDivElement>; rules: InForce[]; room: number; kept?: number; lit?: Lit | null; telling?: Telling } & Hold) {
  const { all, drop } = useRunningOut(rules)
  const isOver = all.length > room
  const isColumn = telling === 'lying'
  const pills = (isInRow: boolean) =>
    all.map((x, i) => (
      <Coming key={x.rule.says} {...x} lit={lit?.says === x.rule.says ? lit.n : 0} telling={isInRow ? telling : 'words'} isInRow={isInRow} isShown={!isInRow || !isOver || i < kept} onGone={() => drop(x.rule.says)} {...hold} />
    ))
  return (
    <div ref={ref} className={`flex items-center gap-2 ${isColumn ? 'flex-col' : ''}`}>
      {pills(true)}
      <Pop on={isOver} isWide={!isColumn} isTall={isColumn}>
        <GlassPopover tempo="default">
          <GlassPopoverTrigger className={`!text-[13px] tabular-nums ${kept ? 'w-12 !px-0' : '!px-2'}`} aria-label={`规则 ${all.length}`} data-rules>
            {kept ? `+${all.length - kept}` : `规则 ${rules.length || all.length}`}
          </GlassPopoverTrigger>
          <GlassPopoverContent over="edge" className="w-fit">
            <GlassPopoverTitle>规则</GlassPopoverTitle>
            <div className="flex flex-col items-start gap-2">{pills(false)}</div>
          </GlassPopoverContent>
        </GlassPopover>
      </Pop>
    </div>
  )
}
