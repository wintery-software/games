import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import { cn } from 'cn'

import { DialogHead } from '@/components/DialogHead'
import { useUprightPhone } from '@/components/layout'
import { ACCENT } from '@/components/accent'
import { GlassButton, GlassDialogContent, GlassPopover, GlassPopoverContent, GlassPopoverTitle, GlassPopoverTrigger, Tip } from '@/components/kit'
import { Coins } from '@/components/WeatCoins'
import { Details, type FactRow, rateText as perSecond, StaminaText } from '@/components/WeatDetails'
import { EffectIcons, healthFacts } from '@/components/WeatEffects'
import { AffixList, loadText, percentText, Picture, type PictureOf, rateText, WornSlots } from '@/components/WeatPack'
import { ATTRIBUTE_KINDS, ATTRIBUTES, type AttributeKind, freePoints, type Gains, levelOf, POINTS_MAX, resetCost } from '@/weat/attributes'
import { HEALTH_MAX } from '@/weat/day'
import { isLame } from '@/weat/effectKinds'
import { GearName } from '@/components/WeatGearName'
import { FISTS, gunAt, LIGHT_KG, swingCost, weaponAt } from '@/weat/gear'
import { STRAY_RUN, STRAY_WALK } from '@/weat/guns'
import type { Own } from '@/weat/net'
import type { Play } from '@/weat/play'
import { REST_GAIN, type Stamina } from '@/weat/stamina'
import { cover, effort, guard, healthMost, loadMost, loadOf, melee, might, pace, type Part, reloading, rest, straying, swinging } from '@/weat/stats'
import { BAR, BODY, NAME, NOTE, PANEL } from '@/weat/style'
import { RUN_K, WALK_V } from '@/weat/walk'

// The player themselves, on the screen: the figure in what it wears, and every number that goes for them now, each with
// what it is made of in its tip (weat/stats.ts).

/** How often the stamina shown is read (ms). */
const READ_EVERY_MS = 200

/** To a tenth: what one point does is less than a hundredth. */
const shareText = (share: number) => `${+(Math.abs(share) * 100).toFixed(1)}%`
const signed = (v: number, text: string) => `${v > 0 ? '+' : '−'}${text}`
const shares = (parts: readonly Part[]): FactRow[] => parts.map(([name, by]) => [name, signed(by, shareText(by))])
/** Better or worse than of itself. */
const toneOf = (v: number, usual = 1) => (Math.abs(v - usual) < 0.005 ? '' : v > usual ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive')

type PlayerProps = { own: Own; play: Play; stamina: RefObject<Stamina>; pictureOf: PictureOf; onPack: () => void }
/** The player's dialog. What is in it is there only while it is open. */
export const PlayerDialog = (props: PlayerProps) => (
  <GlassDialogContent className={PANEL}>
    <Player {...props} />
  </GlassDialogContent>
)
function Player({ own, play, stamina, pictureOf, onPack }: PlayerProps) {
  const [{ left, most, isTired }, setStamina] = useState(stamina.current)
  useEffect(() => {
    const timer = setInterval(() => setStamina({ ...stamina.current }), READ_EVERY_MS)
    return () => clearInterval(timer)
  }, [stamina])

  const load = loadMost(own)
  const isHeavy = loadOf(own) > load.value
  const speed = pace(own)
  const resting = rest(own, play.restsHere)
  const health = healthMost(own)
  const [kept, covered] = [guard(own), cover(own)]
  return (
    <>
      <DialogHead title="人物">
        <GlassButton size="md" onClick={onPack}>
          背包
        </GlassButton>
      </DialogHead>
      <div className="grid gap-x-8 gap-y-4 max-sm:gap-y-3 sm:grid-cols-[12rem_1fr] landscape-phone:grid-cols-[12rem_1fr]">
        <div className="flex flex-col items-center gap-3">
          <WornSlots play={play} worn={own.worn} on={null} pictureOf={pictureOf} />
          <EffectIcons own={own} className="w-48 justify-center" />
          <Level own={own} play={play} />
        </div>
        <div className="flex min-w-0 flex-col gap-3 max-sm:gap-2 landscape-phone:gap-2">
          <div className="grid grid-cols-4 gap-2">
            {ATTRIBUTE_KINDS.map((kind) => (
              <Attribute key={kind} {...{ kind, own, play }} />
            ))}
          </div>
          <Rows>
            <Row name="血量" value={`${own.health} / ${health.value}`} facts={[...(health.parts.length ? [['基础', `${HEALTH_MAX}`] as const] : []), ...health.parts.map(([name, by]) => [name, `+${by}`] as const), ...healthFacts(own.effects)]} />
            <Row name="体力" value={<StaminaText left={left} most={most} />} />
            <Row name="负重" value={loadText(own)} tone={isHeavy ? 'text-destructive' : ''} facts={[['基础', `${LIGHT_KG} kg`], ...load.parts.map(([name, kg]) => [name, `+${kg} kg`] as const)]} />
            <Row
              name="移动速度"
              value={percentText(speed.value)}
              tone={toneOf(speed.value)}
              facts={[['行走', `${(WALK_V * speed.value).toFixed(1)} m/s`], isLame(own.effects) ? ['疾跑', '0 m/s', 'text-destructive'] : ['疾跑', `${(WALK_V * RUN_K * speed.value).toFixed(1)} m/s`], ...shares(speed.parts)]}
            />
            <Row name="伤害减免" value={percentText(kept.value)} facts={shares(kept.parts)} />
            <Row name="外伤防护" value={percentText(covered.value)} facts={shares(covered.parts)} />
            <Row name="体力恢复" value={percentText(resting.value)} tone={toneOf(resting.value)} facts={[['静止', perSecond(REST_GAIN * resting.value)], ...shares(resting.parts)]} />
          </Rows>
          <InHand own={own} isTired={isTired} pictureOf={pictureOf} />
        </div>
      </div>
    </>
  )
}

/** Their level, and how far they are to the next; at home, the way to have all their points back. */
function Level({ own, play }: { own: Own; play: Play }) {
  const { level, into, need } = levelOf(own.xp)
  const cost = resetCost(own.points)
  return (
    <>
      <div className="flex w-48 flex-col gap-1.5">
        <div className="flex items-baseline justify-between">
          <span className={NAME}>等级 {level}</span>
          {need > 0 && <span className={NOTE}>{into} / {need}</span>}
        </div>
        <div role="meter" aria-label="经验" aria-valuemin={0} aria-valuemax={need || 1} aria-valuenow={need ? into : 1} className={cn(BAR, 'h-1.5')}>
          <div className="h-full bg-sky-300" style={{ width: `${need ? (into / need) * 100 : 100}%` }} />
        </div>
      </div>
      {play.isHome && cost > 0 && (
        <GlassButton size="md" className="w-48 gap-2" disabled={own.coins < cost} onClick={() => play.resetPoints()}>
          重置 <Coins n={cost} />
        </GlassButton>
      )}
    </>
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
  stray: ['散布', shareText],
  reload: ['装填时间', shareText],
}
/** Between two attributes, and between them and what a press on one shows (px): their row's `gap-2`. */
const GAP_PX = 8
/** Where that is shown, for the attribute at `nth`, a button of that size: beside them all, over the figure, or on a phone held upright over them, so the numbers it changes are always in sight. */
const placeOf = (nth: number, { w, h }: { w: number; h: number }, isUpright: boolean) =>
  isUpright ? ({ side: 'top', sideOffset: GAP_PX } as const) : ({ align: 'end', sideOffset: -h, alignOffset: (nth + 1) * (w + GAP_PX) } as const)
/** An attribute and the points on it; pressed, what they do, what one more would, and that one put on it. */
function Attribute({ kind, own, play }: { kind: AttributeKind; own: Own; play: Play }) {
  const { name, each } = ATTRIBUTES[kind]
  const n = own.points[kind] ?? 0
  const free = freePoints(own.xp, own.points)
  const canAdd = free > 0 && n < POINTS_MAX
  const isUpright = useUprightPhone()
  const [size, setSize] = useState({ w: 0, h: 0 })
  return (
    <GlassPopover tempo="default">
      <GlassPopoverTrigger aria-label={`${name} ${n}`} onClick={({ currentTarget: { offsetWidth: w, offsetHeight: h } }) => setSize({ w, h })} className="w-full min-w-0 gap-1.5 !px-0 tabular-nums">
        <span className={NOTE}>{name}</span>
        <span className={cn(canAdd && 'text-sky-300')}>{n}</span>
      </GlassPopoverTrigger>
      <GlassPopoverContent className="w-56" {...placeOf(ATTRIBUTE_KINDS.indexOf(kind), size, isUpright)}>
        <GlassPopoverTitle className="flex justify-between">
          {name}
          <span className="tabular-nums">{n} / {POINTS_MAX}</span>
        </GlassPopoverTitle>
        <dl className={cn('flex flex-col gap-1', BODY)}>
          {(Object.entries(each) as [keyof Gains, number][]).map(([what, by]) => {
            const [title, text] = GAINS[what]
            return (
              <div key={what} className="flex items-center justify-between gap-2 whitespace-nowrap tabular-nums">
                <dt className={NOTE}>{title}</dt>
                <dd>
                  {signed(by, text(Math.abs(by * n)))}
                  {canAdd && <span className="text-sky-300"> → {signed(by, text(Math.abs(by * (n + 1))))}</span>}
                </dd>
              </div>
            )
          })}
        </dl>
        {canAdd && (
          <GlassButton size="md" material="tinted" className={cn('w-full', ACCENT)} onClick={() => play.improve(kind)}>
            加点（{free}）
          </GlassButton>
        )}
      </GlassPopoverContent>
    </GlassPopover>
  )
}

/** What is in hand, as it strikes now. */
function InHand({ own, isTired, pictureOf }: { own: Own; isTired: boolean; pictureOf: PictureOf }) {
  const { pack, hand } = own
  const gun = gunAt(pack, hand)
  const weapon = weaponAt(pack, hand)
  const { name } = gun ?? weapon
  const [hard, often, wide, slow] = [melee(own, isTired), swinging(own, isTired), straying(own), reloading(own)]
  const [strong, eased] = [might(own), effort(own)]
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
          <Row name="射击速度" value={rateText(gun.everyS)} />
          <Row name="射程" value={`${gun.range} m`} />
          <Row name="散布" value={`${+spread.toFixed(1)}°`} facts={[['行走', `${+(spread * STRAY_WALK).toFixed(1)}°`], ['疾跑', `${+(spread * STRAY_RUN).toFixed(1)}°`], ...shares(wide.parts)]} />
          <Row name="装填" value={`${+(gun.reloadS * slow.value).toFixed(1)} 秒`} facts={shares(slow.parts)} />
        </Rows>
      ) : (
        <Rows>
          <Row name="伤害" value={damage(weapon.damage * hard.value)} tone={toneOf(hard.value)} facts={shares(hard.parts)} />
          <Row name="攻击速度" value={rateText(weapon.everyS / often.value)} tone={toneOf(often.value)} facts={shares(often.parts)} />
          <Row name="攻击距离" value={`${weapon.reach} m`} />
          <Row name="体力消耗" value={`${+(swingCost(weapon) * eased.value).toFixed(2)}`} tone={toneOf(2 - eased.value)} facts={shares(eased.parts)} />
        </Rows>
      )}
      {isArmed && <AffixList affixes={pack[hand]!.affixes} is={gun ? 'gun' : 'weapon'} className="grid-cols-1!" />}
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
