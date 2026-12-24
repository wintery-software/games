import { type ReactNode, useEffect, useState } from 'react'
import { Add01Icon } from '@hugeicons/core-free-icons'
import { cn } from 'cn'

import { Icon } from '@/components/Icon'
import { GlassButton, Tip } from '@/components/kit'
import { causeFact, clockText, Details, type FactRow, rateText } from '@/components/WeatDetails'
import { listOf, t, textOf } from '@/i18n'
import { effectIcon, postponedIcon } from '@/weat/effectIcons'
import { powerBounds } from '@/weat/affixes'
import { effectOf, EFFECT_KINDS, shareLeft, type EffectKind, type Effects, type Spans } from '@/weat/effectKinds'
import { lossOf } from '@/weat/economy'
import { GEAR_KINDS, gearOf } from '@/weat/gear'
import type { Own } from '@/weat/net'
import { effectName, gearName, placeName, powerFact } from '@/weat/say'
import { drainOf, healthLost } from '@/weat/stats'

// What the player is under, on the screen: a picture for each (weat/effectIcons.ts), what is left of its time a shade
// over it that a hand sweeps away clockwise, as over a skill that is not ready; all else is in its tip.

/** How often the hand moves (ms). */
const TURN_EVERY_MS = 100
const SECOND_MS = 1000
/** The shade over what is left, and the hand's edge, so wide (turns). */
const SHADE = 'color-mix(in oklab, var(--shade) 62%, transparent)'
const EDGE = 'color-mix(in oklab, var(--foreground) 55%, transparent)'
const EDGE_TURNS = 0.012

const sweep = (left: number) => {
  const gone = 1 - left
  return `conic-gradient(transparent ${gone}turn, ${EDGE} ${gone}turn ${gone + EDGE_TURNS}turn, ${SHADE} ${gone + EDGE_TURNS}turn)`
}

/** What one is under, and how long each still lasts, counted down here from what the server last said. */
function useLeft(effects: Effects) {
  const kinds = EFFECT_KINDS.filter((k) => k in effects)
  const isTurning = kinds.some((k) => effects[k] !== null)
  const [gone, setGone] = useState(0)
  useEffect(() => {
    setGone(0)
    if (!isTurning) return
    const from = performance.now()
    const timer = setInterval(() => setGone((performance.now() - from) / SECOND_MS), TURN_EVERY_MS)
    return () => clearInterval(timer)
  }, [effects, isTurning])
  return kinds.map((kind) => ({ kind, left: effects[kind] === null ? null : Math.max(0, effects[kind]! - gone) }))
}

const COMES = 'animate-in duration-200 fade-in-0 zoom-in-75'
/** Those the player is under. `update`: a new version put off, what its mark does; none: no mark. */
export function EffectIcons({ own, update, tipSide = 'top', className }: { own: Pick<Own, 'effects' | 'spans' | 'powers' | 'points' | 'xp'>; update?: (() => void) | null; tipSide?: 'top' | 'bottom'; className?: string }) {
  const { effects, spans, powers } = own
  const under = useLeft(effects)
  if (!under.length && !update) return null
  return (
    <ul aria-label={t('weat.kind.effect')} className={cn('flex flex-wrap', className)}>
      {under.map(({ kind, left }) => (
        <li key={kind} className={cn('flex', COMES)}>
          <EffectIcon kind={kind} left={left} span={spans[kind]} facts={kind === 'weakened' ? weaknessFacts(own) : factsOf(kind, left, powers[kind], own)} side={tipSide} />
        </li>
      ))}
      {update && (
        <li className={cn('flex', COMES)}>
          <Postponed side={tipSide} onRefresh={update} />
        </li>
      )}
    </ul>
  )
}
/** A new version put off, kept in sight: pressed, the page refreshes; by a finger, at the second tap. */
function Postponed({ side, onRefresh }: { side: 'top' | 'bottom'; onRefresh: () => void }) {
  const name = t('weat.hud.postponed.name')
  const [isTouched, setIsTouched] = useState(false)
  return (
    <Tip side={side} onPress={onRefresh} content={<Details name={name} facts={[[t('shared.do.refresh'), t(isTouched ? 'weat.hud.postponed.tapAgain' : 'weat.hud.postponed.press')]]} />}>
      <GlassButton size="lg" aria-label={name} className="w-11 bg-transparent !px-0 hover:bg-transparent aria-expanded:bg-transparent" onPointerEnter={(e) => setIsTouched(e.pointerType === 'touch')}>
        <img src={postponedIcon()} alt="" draggable={false} className="pointer-events-none size-9 ring-2 ring-chosen" />
      </GlassButton>
    </Tip>
  )
}
/** The same of another, small, to be seen at a glance: on their plate (WeatTeam.tsx). What each does is told on their own screen. */
export function EffectMarks({ of: { effects, spans }, className }: { of: { effects: Effects; spans: Spans }; className?: string }) {
  const under = useLeft(effects)
  if (!under.length) return null
  return (
    <span className={cn('flex flex-wrap gap-1', className)}>
      {under.map(({ kind, left }) => (
        <EffectPicture key={kind} kind={kind} left={left} span={spans[kind]} className={cn('size-4.5 ring-1', COMES)} />
      ))}
    </span>
  )
}
/** Its picture, and the shade of what is left of its time; `children`: over it. */
function EffectPicture({ kind, left, span, className, children }: { kind: EffectKind; left: number | null; span?: number; className?: string; children?: ReactNode }) {
  const share = shareLeft(left, span)
  return (
    <span className={cn('relative block', effectOf(kind).isGood ? 'ring-good' : 'ring-destructive', className)}>
      <img src={effectIcon(kind)} alt={effectName(kind)} draggable={false} className="pointer-events-none size-full" />
      {share !== null && <span className="absolute inset-0" style={{ background: sweep(share) }} />}
      {children}
    </span>
  )
}

function EffectIcon({ kind, left, span, facts, side }: { kind: EffectKind; left: number | null; span?: number; facts: FactRow[]; side: 'top' | 'bottom' }) {
  const name = effectName(kind)
  return (
    <Tip side={side} content={<Details name={name} facts={facts} />}>
      {/* (The button is larger than its picture, for a finger.) */}
      <GlassButton size="lg" aria-label={name} className="w-11 bg-transparent !px-0 hover:bg-transparent aria-expanded:bg-transparent">
        <EffectPicture kind={kind} left={left} span={span} className="size-9 ring-2">
          {/* It does not go by itself: it must be treated. */}
          {left === null && !effectOf(kind).isThere && (
            <span className={cn('absolute -right-1 -bottom-1 grid size-4 place-items-center bg-untreated text-foreground')}>
              <Icon icon={Add01Icon} />
            </span>
          )}
        </EffectPicture>
      </GlassButton>
    </Tip>
  )
}

/** What each one is under gives or takes of their health. */
export const healthFacts = (own: Pick<Own, 'effects' | 'points' | 'xp'>): FactRow[] =>
  EFFECT_KINDS.flatMap((k) => {
    const { health } = drainOf(own, k)
    return k in own.effects && health ? [causeFact(effectName(k), health, rateText(health))] : []
  })

const signed = (v: number) => `${v > 0 ? '+' : '-'}${Math.abs(v)}`
const lossText = (kind: EffectKind) => `${signed(-Math.round(lossOf(kind) * 100))}%`
/** How much less health one can have for all they are under, and for each of it. */
const weaknessFacts = (own: Pick<Own, 'effects' | 'points' | 'xp'>): FactRow[] => {
  const { value, parts } = healthLost(own)
  return [[t('weat.fact.healthMost'), signed(-value)], ...parts.map(([name, by]) => [textOf([name]), signed(by)] as const)]
}

/** What it does (`power`: of so much; none: between which bounds; `own`: to whom; none: to who is of the first level), how long it has left (if someone is under it), and what ends it. */
export function factsOf(kind: EffectKind, left?: number | null, power?: number, own: Pick<Own, 'points' | 'xp'> = { xp: 0, points: {} }): FactRow[] {
  const does = powerFact(kind, power ?? powerBounds(kind) ?? 0)
  const { health, least } = drainOf(own, kind)
  const { isGood, rest, isLame, isNumb, isProof, isCaught, isThere, pace } = effectOf(kind)
  const cures = GEAR_KINDS.filter((g) => {
    const gear = gearOf(g)
    return 'cures' in gear && gear.cures?.includes(kind)
  }).map(gearName)
  return [
    ...(health ? [causeFact(t('weat.fact.health'), health, `${rateText(health)}${least ? ` (≥${Math.round(least)})` : ''}`)] : []),
    ...(lossOf(kind) ? [causeFact(t('weat.fact.healthMost'), -1, lossText(kind))] : []),
    ...(kind === 'weakened' ? EFFECT_KINDS.filter((k) => lossOf(k)).map((k) => causeFact(effectName(k), -1, lossText(k))) : []),
    ...(rest ? [causeFact(t('weat.fact.rest'), rest - 1, `${signed(Math.round((rest - 1) * 100))}%`)] : []),
    ...(pace ? [causeFact(t('weat.fact.pace'), pace - 1, `${signed(Math.round((pace - 1) * 100))}%`)] : []),
    ...(isLame || isCaught ? [causeFact(t('weat.fact.sprinting'), -1, '0%')] : []),
    ...(isNumb ? [causeFact(t('weat.fact.sprinting'), 1, '100%')] : []),
    ...(isProof ? [causeFact(t('weat.fact.guard'), 1, '100%')] : []),
    ...(does ? [causeFact(does[0], 1, does[1])] : []),
    ...(left === undefined || isThere ? [] : [[t('weat.fact.timeLeft'), left === null ? '∞' : clockText(Math.ceil(left))] as const]),
    ...(isGood || isThere ? [] : [[t('weat.fact.treatment'), listOf([...cures, placeName('aid')])] as const]),
  ]
}
