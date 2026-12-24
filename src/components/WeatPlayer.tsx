import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import { cn } from 'cn'

import { DialogHead } from '@/components/DialogHead'
import { ACCENT, CHOSEN } from '@/components/accent'
import { GlassButton, GlassDialog, GlassDialogContent, Tip } from '@/components/kit'
import { Coins } from '@/components/WeatCoins'
import { causeFact, Details, type FactRow, HealthText, rateText as perSecond, StaminaText } from '@/components/WeatDetails'
import { EffectIcons, healthFacts } from '@/components/WeatEffects'
import { AffixList, Load, percentText, Picture, type PictureOf, rateText, WornSlots } from '@/components/WeatPack'
import { type Key, t, textOf } from '@/i18n'
import { ATTRIBUTE_KINDS, ATTRIBUTES, type AttributeKind, freePoints, type Gains, levelOf, POINTS_MAX, resetCost } from '@/weat/attributes'
import { HEALTH_MAX } from '@/weat/day'
import { GearName } from '@/components/WeatGearName'
import { FISTS, gunAt, LOAD, swingCost, weaponAt } from '@/weat/gear'
import { mostOf, SHOT } from '@/weat/guns'
import type { Mate, Own, Sheet } from '@/weat/net'
import type { Play } from '@/weat/play'
import { STAMINA, STAMINA_MAX, type Stamina } from '@/weat/stamina'
import { cover, effort, guard, healthMost, loadMost, melee, might, pace, type Part, reloading, rest, runStops, staminaMost, stepEffort, straying, swinging } from '@/weat/stats'
import { attributeName } from '@/weat/say'
import { BAR, BETTER, BODY, NAME, NOTE, PANEL, VALUE, WHOLE, WORDS, WORSE } from '@/weat/style'
import { WALK } from '@/weat/walk'

// The player themselves, or one of their team, on the screen: the figure in what it wears, and every number that goes for them now, each with
// what it is made of in its tip (weat/stats.ts).

/** How often the stamina shown is read (ms). */
const READ_EVERY_MS = 200

/** To a tenth: what one point does is less than a hundredth. */
const shareText = (share: number) => `${+(Math.abs(share) * 100).toFixed(1)}%`
const signed = (v: number, text: string) => `${v > 0 ? '+' : '-'}${text}`
/** Better or worse than of itself. */
const toneOf = (v: number, usual = 1) => (Math.abs(v - usual) < 0.005 ? '' : v > usual ? BETTER : WORSE)
/** What a number is made of, each in its colour. */
const causesOf = (parts: readonly Part[], text: (by: number) => string, isLessBetter = false): FactRow[] => parts.map(([name, by]) => causeFact(textOf([name]), by, text(by), isLessBetter))
const shares = (parts: readonly Part[], isLessBetter?: boolean) => causesOf(parts, (by) => signed(by, shareText(by)), isLessBetter)

/** (What one carries always slows one a little: only a pace under this is told as a bad one.) */
const SLOW = 0.9

type PlayerProps = { own: Own; play: Play; stamina: RefObject<Stamina>; pictureOf: PictureOf; onPack: () => void }
type MateProps = { open: boolean; onOpenChange: (isOpen: boolean) => void; mate: Mate; name: string; play: Play; pictureOf: PictureOf }
/** The player's dialog. What is in it is there only while it is open. */
export const PlayerDialog = (props: PlayerProps) => (
  <GlassDialogContent className={PANEL}>
    <Player {...props} />
  </GlassDialogContent>
)
/** The same of one of their team. */
export const MateDialog = ({ mate, name, play, pictureOf, ...dialog }: MateProps) => (
  <GlassDialog data-window="mate" {...dialog}>
    <GlassDialogContent className={PANEL}>
      <DialogHead title={name} />
      <Screen of={mate} {...{ play, pictureOf }} />
    </GlassDialogContent>
  </GlassDialog>
)
function Player({ own, play, stamina, pictureOf, onPack }: PlayerProps) {
  const [now, setStamina] = useState(stamina.current)
  useEffect(() => {
    const timer = setInterval(() => setStamina({ ...stamina.current }), READ_EVERY_MS)
    return () => clearInterval(timer)
  }, [stamina])
  return (
    <>
      <DialogHead title={t('weat.player.title')}>
        <GlassButton size="md" onClick={onPack}>
          {t('weat.pack.title')}
        </GlassButton>
      </DialogHead>
      <Screen of={own} {...{ own, play, pictureOf }} stamina={now} />
    </>
  )
}

/** All there is to tell of one. `own`: it is the player, who may put points where they like, and is told of their stamina too. */
function Screen({ of, own, play, stamina, pictureOf }: { of: Sheet | Mate; own?: Own; play: Play; stamina?: Stamina; pictureOf: PictureOf }) {
  const [chosen, setChosen] = useState<AttributeKind | null>(null)
  const load = loadMost(of)
  const speed = own ? play.paceNow : pace(of)
  const stops = own ? play.stopsRunning : runStops(of.effects)
  const mending = own && play.healingNow
  const step = stepEffort(of)
  const resting = own && rest(own, play.restsHere)
  const health = healthMost(of)
  const grown = staminaMost(of)
  const [kept, covered] = [guard(of), cover(of)]
  return (
    <div className="grid gap-x-8 gap-y-4 max-sm:gap-y-3 sm:grid-cols-[12rem_1fr] landscape-phone:grid-cols-[12rem_1fr]">
      <div className="flex flex-col items-center gap-3">
        {chosen ? <Attribute kind={chosen} {...{ of, own, play }} /> : <WornSlots play={play} of={'id' in of ? of.id : undefined} worn={of.worn} left={of.wornLeft} on={null} pictureOf={pictureOf} />}
        <EffectIcons own={of} className="w-48 justify-center" />
        {own ? <Reset own={own} play={play} /> : <Level of={of} />}
      </div>
      <div className="flex min-w-0 flex-col gap-3 max-sm:gap-2 landscape-phone:gap-2">
        <div className="grid grid-cols-5 gap-2 max-sm:gap-1.5">
          {ATTRIBUTE_KINDS.map((kind) => {
            const isOn = kind === chosen
            return (
              <GlassButton key={kind} size="lg" aria-pressed={isOn} className={cn('w-full min-w-0 gap-1.5 !px-0 tabular-nums max-sm:gap-1 max-sm:not-[:lang(zh,ja,ko)]:flex-col max-sm:not-[:lang(zh,ja,ko)]:gap-0 max-sm:not-[:lang(zh,ja,ko)]:leading-4', isOn && CHOSEN)} onClick={() => setChosen(isOn ? null : kind)}>
                <span className={cn(NOTE, 'pixel-narrow', isOn && 'text-current')}>{attributeName(kind)}</span>
                <span className={cn(!isOn && own && canImprove(own, kind) && 'text-highlight')}>{of.points[kind] ?? 0}</span>
              </GlassButton>
            )
          })}
        </div>
        <Rows>
          <Row name={t('weat.fact.health')} value={<HealthText of={of} />} facts={[...(health.parts.length ? [[t('weat.fact.base'), `${HEALTH_MAX}`] as const] : []), ...causesOf(health.parts, (by) => signed(by, `${Math.abs(by)}`)), ...(own ? [] : healthFacts(of))]} />
          {stamina && <Row name={t('weat.fact.stamina')} value={<StaminaText left={stamina.left} most={stamina.most} full={stamina.full} />} facts={[...(grown.parts.length ? [[t('weat.fact.base'), `${STAMINA_MAX}`] as const] : []), ...causesOf(grown.parts, (by) => signed(by, `${Math.abs(by)}`)), [t('weat.fact.walking'), perSecond(-STAMINA.walk * step.value)], [t('weat.fact.sprinting'), perSecond(-STAMINA.run * step.value)], ...causesOf(step.parts, (by) => `${t('weat.fact.staminaCost')} ${signed(by, shareText(by))}`, true)]} />}
          <Row name={t('weat.fact.load')} value={<Load own={of} />} facts={[[t('weat.fact.base'), `${LOAD.lightKg} kg`], ...causesOf(load.parts, (kg) => `+${kg} kg`)]} />
          <Row name={t('weat.fact.guard')} value={percentText(kept.value)} facts={shares(kept.parts)} />
          <Row name={t('weat.fact.cover')} value={percentText(covered.value)} facts={shares(covered.parts)} />
          {resting && <Row name={t('weat.fact.rest')} value={percentText(resting.value)} tone={toneOf(resting.value)} facts={[[t('weat.fact.still'), perSecond(STAMINA.rest * resting.value)], ...shares(resting.parts)]} />}
          {mending && <Row name={t('weat.fact.healing')} value={perSecond(mending.value)} tone={toneOf(mending.value, 0)} causes={causesOf(mending.parts, perSecond)} />}
          <Row
            name={t('weat.fact.pace')}
            value={percentText(speed.value)}
            tone={speed.value > SLOW && speed.value < 1 ? '' : toneOf(speed.value)}
            facts={[[t('weat.fact.walking'), `${(WALK.v * speed.value).toFixed(1)} m/s`], stops.length ? [t('weat.fact.sprinting'), '0 m/s', WORSE] : [t('weat.fact.sprinting'), `${(WALK.v * WALK.runTimes * speed.value).toFixed(1)} m/s`]]}
            causes={[...shares(speed.parts), ...stops.map((name): FactRow => [textOf([name]), `${t('weat.fact.sprinting')} 0%`, WORSE])]}
          />
        </Rows>
        <InHand of={of} isTired={!!stamina?.isTired} pictureOf={pictureOf} />
      </div>
    </div>
  )
}

/** Another's level, and how far they are to the next. (One's own is always on the screen: Weat.tsx.) */
function Level({ of }: { of: Sheet }) {
  const { level, into, need } = levelOf(of.xp)
  return (
    <div className="flex w-48 flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <span className={cn(NAME, WORDS)}>{t.rich('weat.player.levelNow', { n: level })}</span>
        {need > 0 && <span className={cn(NOTE, VALUE)}>{into} / {need}</span>}
      </div>
      <div role="meter" aria-label={t('weat.player.xp')} aria-valuemin={0} aria-valuemax={need || 1} aria-valuenow={need ? into : 1} className={cn(BAR, 'h-1.5')}>
        <div className="h-full bg-highlight" style={{ width: `${need ? (into / need) * 100 : 100}%` }} />
      </div>
    </div>
  )
}

/** At home, the way to have all their points back. */
function Reset({ own, play }: { own: Own; play: Play }) {
  const cost = resetCost(own.points)
  return (
    play.isHome &&
    cost > 0 && (
      <GlassButton size="md" className="w-48 gap-2" disabled={own.coins < cost} onClick={() => play.resetPoints()}>
        {t('weat.player.reset')} <Coins n={cost} />
      </GlassButton>
    )
  )
}

/** What a kind of gain is called, and so much of it. */
const GAINS: Record<keyof Gains, readonly [name: Key, text: (v: number) => string]> = {
  melee: ['weat.fact.meleeDamage', shareText],
  load: ['weat.fact.loadMost', (v) => `${v} kg`],
  pace: ['weat.fact.pace', shareText],
  swing: ['weat.fact.attackSpeed', shareText],
  health: ['weat.fact.healthMost', (v) => `${v}`],
  rest: ['weat.fact.rest', shareText],
  stray: ['weat.fact.rangedSpread', shareText],
  reload: ['weat.fact.reloadTime', shareText],
  craft: ['weat.fact.forgeChance', shareText],
}
const canImprove = ({ xp, points }: Own, kind: AttributeKind) => freePoints(xp, points) > 0 && (points[kind] ?? 0) < POINTS_MAX
/** The attribute chosen, in the figure's place, so the numbers it changes stay in sight: what its points do, what one more would, and that one put on it. */
function Attribute({ kind, of, own, play }: { kind: AttributeKind; of: Sheet; own?: Own; play: Play }) {
  const { each } = ATTRIBUTES[kind]
  const name = attributeName(kind)
  const n = of.points[kind] ?? 0
  const canAdd = !!own && canImprove(own, kind)
  return (
    <div role="group" aria-label={name} className="flex h-40 w-48 shrink-0 flex-col gap-2">
      <div className={cn('flex justify-between', NAME)}>
        {name}
        <span className="tabular-nums">{n} / {POINTS_MAX}</span>
      </div>
      <dl className={cn('flex flex-col gap-1', BODY)}>
        {(Object.entries(each) as [keyof Gains, number][]).map(([what, by]) => {
          const [title, text] = GAINS[what]
          return (
            <div key={what} className="flex items-center justify-between gap-2 whitespace-nowrap tabular-nums">
              <dt className={NOTE}>{textOf([title])}</dt>
              <dd>
                {signed(by, text(Math.abs(by * n)))}
                {canAdd && <span className="text-highlight"> → {signed(by, text(Math.abs(by * (n + 1))))}</span>}
              </dd>
            </div>
          )
        })}
        {canAdd && (
          <div className="flex items-center justify-between gap-2 whitespace-nowrap tabular-nums">
            <dt className={NOTE}>{t('weat.player.pointsFree')}</dt>
            <dd>{freePoints(own.xp, own.points)}</dd>
          </div>
        )}
      </dl>
      {own && canAdd && (
        <GlassButton size="md" material="tinted" className={cn('mt-auto w-full', ACCENT)} onClick={() => play.improve(kind)}>
          {t('weat.player.improve')}
        </GlassButton>
      )}
    </div>
  )
}

/** What is in hand, as it strikes now. */
function InHand({ of, isTired, pictureOf }: { of: Sheet; isTired: boolean; pictureOf: PictureOf }) {
  const { pack, hand } = of
  const gun = gunAt(pack, hand)
  const weapon = weaponAt(pack, hand)
  const [hard, often, wide, slow] = [melee(of, isTired), swinging(of, isTired), straying(of), reloading(of)]
  const [strong, eased] = [might(of), effort(of)]
  const spread = gun ? gun.spreadDeg * wide.value : 0
  const isArmed = !!gun || weapon !== FISTS
  const damage = (v: number) => `${+v.toFixed(1)}`
  return (
    <div className="border-border flex flex-col gap-1.5 border-t pt-3 landscape-phone:pt-2">
      <div className={cn('flex h-8 items-center gap-2', NAME)}>
        {isArmed && <Picture src={pictureOf(pack[hand]!.kind)} className="size-8" />}
        <span>{isArmed ? <GearName stack={pack[hand]!} /> : t('weat.player.fists')}</span>
      </div>
      {gun ? (
        <Rows>
          <Row name={t('weat.fact.damage')} value={`${damage(gun.damage * strong.value)}${gun.pellets > 1 ? ` × ${gun.pellets}` : ''}`} tone={toneOf(strong.value)} facts={shares(strong.parts)} />
          <Row name={t('weat.fact.fireRate')} value={rateText(gun.everyS)} />
          <Row name={t('weat.fact.range')} value={`${gun.range} m`} />
          <Row name={t('weat.fact.rangeMost')} value={`${mostOf(gun)} m`} />
          <Row name={t('weat.fact.spread')} value={`${+spread.toFixed(2)}°`} facts={[[t('weat.fact.walking'), `${+(spread * SHOT.strayWalk).toFixed(2)}°`], [t('weat.fact.sprinting'), `${+(spread * SHOT.strayRun).toFixed(2)}°`], [t('weat.fact.airMiss'), `+${+(gun.airMiss * 100).toFixed(1)}%`], ...shares(wide.parts, true)]} />
          <Row name={t('weat.fact.reloadTime')} value={t('weat.unit.seconds', { n: +(gun.reloadS * slow.value).toFixed(1) })} facts={shares(slow.parts, true)} />
        </Rows>
      ) : (
        <Rows>
          <Row name={t('weat.fact.damage')} value={damage(weapon.damage * hard.value)} tone={toneOf(hard.value)} facts={[[t('weat.fact.leapStrike'), damage(weapon.damage * hard.value * (1 + weapon.leap))], ...shares(hard.parts)]} />
          <Row name={t('weat.fact.attackSpeed')} value={rateText(weapon.everyS / often.value)} tone={toneOf(often.value)} facts={shares(often.parts)} />
          <Row name={t('weat.fact.reach')} value={`${weapon.reach} m`} />
          <Row name={t('weat.fact.staminaCost')} value={`${+(swingCost(weapon) * eased.value).toFixed(2)}`} tone={toneOf(2 - eased.value)} facts={shares(eased.parts, true)} />
        </Rows>
      )}
      {isArmed && <AffixList affixes={pack[hand]!.affixes} stack={pack[hand]!} className="grid-cols-1!" />}
    </div>
  )
}

const Rows = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-x-6 max-sm:gap-x-4">{children}</div>

/** One number: its name and what it is now; what it is made of is in its tip (under it, off the attributes over them all), or, as `causes`, under it for all to see. */
function Row({ name, value, tone, facts = [], causes }: { name: string; value: ReactNode; tone?: string; facts?: readonly FactRow[]; causes?: readonly FactRow[] }) {
  const row = (
    <Tip side="bottom" content={facts.length ? <Details name={name} facts={facts} /> : undefined}>
      <div className={cn('flex h-8 items-center justify-between gap-2 whitespace-nowrap landscape-phone:h-7', BODY)}>
        <span className={NOTE}>{name}</span>
        <span className={cn('font-medium tabular-nums', tone)}>{value}</span>
      </div>
    </Tip>
  )
  if (!causes) return row
  return (
    <div role="group" aria-label={name} className="flex min-w-0 flex-col">
      {row}
      {causes.length > 0 && (
        <dl className={cn('flex flex-col gap-1 ps-3 pb-1.5', NOTE)}>
          {causes.map(([what, by, className]) => (
            <div key={`${what} ${by}`} className="flex items-baseline justify-between gap-2">
              <dt className={WHOLE}>{what}</dt>
              <dd className={cn('shrink-0 whitespace-nowrap', className)}>{by}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
