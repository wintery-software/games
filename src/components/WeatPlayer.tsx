import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import { cn } from 'cn'

import { DialogHead } from '@/components/DialogHead'
import { ACCENT, CHOSEN } from '@/components/accent'
import { GlassButton, GlassDialog, GlassDialogContent, Tip } from '@/components/kit'
import { Coins } from '@/components/WeatCoins'
import { Details, type FactRow, rateText as perSecond, StaminaText } from '@/components/WeatDetails'
import { EffectIcons, healthFacts } from '@/components/WeatEffects'
import { AffixList, Load, percentText, Picture, type PictureOf, rateText, WornSlots } from '@/components/WeatPack'
import { ATTRIBUTE_KINDS, ATTRIBUTES, type AttributeKind, freePoints, type Gains, levelOf, POINTS_MAX, resetCost } from '@/weat/attributes'
import { HEALTH_MAX } from '@/weat/day'
import { isLame } from '@/weat/effectKinds'
import { GearName } from '@/components/WeatGearName'
import { FISTS, gunAt, LIGHT_KG, swingCost, weaponAt } from '@/weat/gear'
import { STRAY_RUN, STRAY_WALK } from '@/weat/guns'
import type { Mate, Own, Sheet } from '@/weat/net'
import type { Play } from '@/weat/play'
import { REST_GAIN, RUN_COST, type Stamina, WALK_COST } from '@/weat/stamina'
import { cover, effort, guard, healthMost, loadMost, melee, might, pace, type Part, reloading, rest, stepEffort, straying, swinging } from '@/weat/stats'
import { BAR, BETTER, BODY, NAME, NOTE, PANEL, VALUE, WORDS, WORSE } from '@/weat/style'
import { RUN_K, WALK_V } from '@/weat/walk'

// The player themselves, or one of their team, on the screen: the figure in what it wears, and every number that goes for them now, each with
// what it is made of in its tip (weat/stats.ts).

/** How often the stamina shown is read (ms). */
const READ_EVERY_MS = 200

/** To a tenth: what one point does is less than a hundredth. */
const shareText = (share: number) => `${+(Math.abs(share) * 100).toFixed(1)}%`
const signed = (v: number, text: string) => `${v > 0 ? '+' : '−'}${text}`
const shares = (parts: readonly Part[]): FactRow[] => parts.map(([name, by]) => [name, signed(by, shareText(by))])
/** Better or worse than of itself. */
const toneOf = (v: number, usual = 1) => (Math.abs(v - usual) < 0.005 ? '' : v > usual ? BETTER : WORSE)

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
      <DialogHead title="人物">
        <GlassButton size="md" onClick={onPack}>
          背包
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
  const speed = pace(of, stamina?.left)
  const step = stepEffort(of)
  const resting = own && rest(own, play.restsHere)
  const health = healthMost(of)
  const [kept, covered] = [guard(of), cover(of)]
  return (
    <div className="grid gap-x-8 gap-y-4 max-sm:gap-y-3 sm:grid-cols-[12rem_1fr] landscape-phone:grid-cols-[12rem_1fr]">
      <div className="flex flex-col items-center gap-3">
        {chosen ? <Attribute kind={chosen} {...{ of, own, play }} /> : <WornSlots play={play} of={'id' in of ? of.id : undefined} worn={of.worn} on={null} pictureOf={pictureOf} />}
        <EffectIcons own={of} className="w-48 justify-center" />
        {own ? <Reset own={own} play={play} /> : <Level of={of} />}
      </div>
      <div className="flex min-w-0 flex-col gap-3 max-sm:gap-2 landscape-phone:gap-2">
        <div className="grid grid-cols-5 gap-2 max-sm:gap-1.5">
          {ATTRIBUTE_KINDS.map((kind) => {
            const isOn = kind === chosen
            return (
              <GlassButton key={kind} size="lg" aria-pressed={isOn} className={cn('w-full min-w-0 gap-1.5 !px-0 tabular-nums max-sm:gap-1', isOn && CHOSEN)} onClick={() => setChosen(isOn ? null : kind)}>
                <span className={cn(NOTE, isOn && 'text-current')}>{ATTRIBUTES[kind].name}</span>
                <span className={cn(!isOn && own && canImprove(own, kind) && 'text-highlight')}>{of.points[kind] ?? 0}</span>
              </GlassButton>
            )
          })}
        </div>
        <Rows>
          <Row name="血量" value={`${of.health} / ${health.value}`} facts={[...(health.parts.length ? [['基础', `${HEALTH_MAX}`] as const] : []), ...health.parts.map(([name, by]) => [name, `+${by}`] as const), ...healthFacts(of.effects)]} />
          {stamina && <Row name="体力" value={<StaminaText left={stamina.left} most={stamina.most} />} facts={[['行走', perSecond(-WALK_COST * step.value)], ['疾跑', perSecond(-RUN_COST * step.value)], ...shares(step.parts)]} />}
          <Row name="负重" value={<Load own={of} />} facts={[['基础', `${LIGHT_KG} kg`], ...load.parts.map(([name, kg]) => [name, `+${kg} kg`] as const)]} />
          <Row
            name="移动速度"
            value={percentText(speed.value)}
            tone={speed.value > SLOW && speed.value < 1 ? '' : toneOf(speed.value)}
            facts={[['行走', `${(WALK_V * speed.value).toFixed(1)} m/s`], isLame(of.effects) ? ['疾跑', '0 m/s', 'text-destructive'] : ['疾跑', `${(WALK_V * RUN_K * speed.value).toFixed(1)} m/s`], ...shares(speed.parts)]}
          />
          <Row name="伤害减免" value={percentText(kept.value)} facts={shares(kept.parts)} />
          <Row name="外伤防护" value={percentText(covered.value)} facts={shares(covered.parts)} />
          {resting && <Row name="体力恢复" value={percentText(resting.value)} tone={toneOf(resting.value)} facts={[['静止', perSecond(REST_GAIN * resting.value)], ...shares(resting.parts)]} />}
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
        <span className={NAME}><span className={WORDS}>等级</span> {level}</span>
        {need > 0 && <span className={cn(NOTE, VALUE)}>{into} / {need}</span>}
      </div>
      <div role="meter" aria-label="经验" aria-valuemin={0} aria-valuemax={need || 1} aria-valuenow={need ? into : 1} className={cn(BAR, 'h-1.5')}>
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
        重置 <Coins n={cost} />
      </GlassButton>
    )
  )
}

/** What a kind of gain is called, and so much of it. */
const GAINS: Record<keyof Gains, readonly [name: string, text: (v: number) => string]> = {
  melee: ['近战伤害', shareText],
  load: ['负重上限', (v) => `${v} kg`],
  pace: ['移动速度', shareText],
  swing: ['攻击速度', shareText],
  health: ['血量上限', (v) => `${v}`],
  rest: ['体力恢复', shareText],
  stray: ['远程散布', shareText],
  reload: ['装填时间', shareText],
  craft: ['强化成功率', shareText],
}
const canImprove = ({ xp, points }: Own, kind: AttributeKind) => freePoints(xp, points) > 0 && (points[kind] ?? 0) < POINTS_MAX
/** The attribute chosen, in the figure's place, so the numbers it changes stay in sight: what its points do, what one more would, and that one put on it. */
function Attribute({ kind, of, own, play }: { kind: AttributeKind; of: Sheet; own?: Own; play: Play }) {
  const { name, each } = ATTRIBUTES[kind]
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
              <dt className={NOTE}>{title}</dt>
              <dd>
                {signed(by, text(Math.abs(by * n)))}
                {canAdd && <span className="text-highlight"> → {signed(by, text(Math.abs(by * (n + 1))))}</span>}
              </dd>
            </div>
          )
        })}
        {canAdd && (
          <div className="flex items-center justify-between gap-2 whitespace-nowrap tabular-nums">
            <dt className={NOTE}>可用属性点</dt>
            <dd>{freePoints(own.xp, own.points)}</dd>
          </div>
        )}
      </dl>
      {own && canAdd && (
        <GlassButton size="md" material="tinted" className={cn('mt-auto w-full', ACCENT)} onClick={() => play.improve(kind)}>
          提升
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
  const { name } = gun ?? weapon
  const [hard, often, wide, slow] = [melee(of, isTired), swinging(of, isTired), straying(of), reloading(of)]
  const [strong, eased] = [might(of), effort(of)]
  const spread = gun ? gun.spreadDeg * wide.value : 0
  const isArmed = !!gun || weapon !== FISTS
  const damage = (v: number) => `${+v.toFixed(1)}`
  return (
    <div className="border-border flex flex-col gap-1.5 border-t pt-3 landscape-phone:pt-2">
      <div className={cn('flex h-8 items-center gap-2', NAME)}>
        {isArmed && <Picture src={pictureOf(pack[hand]!.kind)} className="size-8" />}
        <span>{isArmed ? <GearName stack={pack[hand]!} /> : name}</span>
      </div>
      {gun ? (
        <Rows>
          <Row name="伤害" value={`${damage(gun.damage * strong.value)}${gun.pellets > 1 ? ` × ${gun.pellets}` : ''}`} tone={toneOf(strong.value)} facts={shares(strong.parts)} />
          <Row name="射速" value={rateText(gun.everyS)} />
          <Row name="射程" value={`${gun.range} m`} />
          <Row name="散布" value={`${+spread.toFixed(1)}°`} facts={[['行走', `${+(spread * STRAY_WALK).toFixed(1)}°`], ['疾跑', `${+(spread * STRAY_RUN).toFixed(1)}°`], ...shares(wide.parts)]} />
          <Row name="装填时间" value={`${+(gun.reloadS * slow.value).toFixed(1)} 秒`} facts={shares(slow.parts)} />
        </Rows>
      ) : (
        <Rows>
          <Row name="伤害" value={damage(weapon.damage * hard.value)} tone={toneOf(hard.value)} facts={shares(hard.parts)} />
          <Row name="攻击速度" value={rateText(weapon.everyS / often.value)} tone={toneOf(often.value)} facts={shares(often.parts)} />
          <Row name="攻击距离" value={`${weapon.reach} m`} />
          <Row name="体力消耗" value={`${+(swingCost(weapon) * eased.value).toFixed(2)}`} tone={toneOf(2 - eased.value)} facts={shares(eased.parts)} />
        </Rows>
      )}
      {isArmed && <AffixList affixes={pack[hand]!.affixes} stack={pack[hand]!} className="grid-cols-1!" />}
    </div>
  )
}

const Rows = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-x-6 max-sm:gap-x-4">{children}</div>

/** One number: its name and what it is now; what it is made of is in its tip. */
function Row({ name, value, tone, facts = [] }: { name: string; value: ReactNode; tone?: string; facts?: readonly FactRow[] }) {
  return (
    <Tip content={facts.length ? <Details name={name} facts={facts} /> : undefined}>
      <div className={cn('flex h-8 items-center justify-between gap-2 whitespace-nowrap landscape-phone:h-7', BODY)}>
        <span className={NOTE}>{name}</span>
        <span className={cn('font-medium tabular-nums', tone)}>{value}</span>
      </div>
    </Tip>
  )
}
