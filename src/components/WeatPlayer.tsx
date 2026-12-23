import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import { cn } from 'cn'

import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassDialogContent, Tip } from '@/components/kit'
import { Details, type FactRow, rateText as perSecond, StaminaText } from '@/components/WeatDetails'
import { EffectIcons, healthFacts } from '@/components/WeatEffects'
import { AffixList, loadText, percentText, Picture, type PictureOf, rateText, WornSlots } from '@/components/WeatPack'
import { HEALTH_MAX } from '@/weat/day'
import { isLame } from '@/weat/effectKinds'
import { GearName } from '@/components/WeatGearName'
import { gunAt, LIGHT_KG, FISTS, swingCost, TIRED_K, TIRED_TIMES, weaponAt } from '@/weat/gear'
import { STRAY_RUN, STRAY_WALK } from '@/weat/guns'
import type { Own } from '@/weat/net'
import type { Play } from '@/weat/play'
import { REST_GAIN, type Stamina } from '@/weat/stamina'
import { cover, effort, guard, loadMost, loadOf, might, pace, type Part, rest } from '@/weat/stats'
import { BODY, NAME, NOTE, PANEL } from '@/weat/style'
import { RUN_K, WALK_V } from '@/weat/walk'

// The player themselves, on the screen: the figure in what it wears, and every number that goes for them now, each with
// what it is made of in its tip (weat/stats.ts).

/** How often the stamina shown is read (ms). */
const READ_EVERY_MS = 200

const signed = (v: number, text: string) => `${v > 0 ? '+' : '−'}${text}`
const shares = (parts: readonly Part[]): FactRow[] => parts.map(([name, by]) => [name, signed(by, percentText(Math.abs(by)))])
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
  const [kept, covered] = [guard(own), cover(own)]
  return (
    <>
      <DialogHead title="人物">
        <GlassButton size="md" onClick={onPack}>
          背包
        </GlassButton>
      </DialogHead>
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-[12rem_1fr] landscape-phone:grid-cols-[12rem_1fr]">
        <div className="flex flex-col items-center gap-3">
          <WornSlots play={play} worn={own.worn} on={null} pictureOf={pictureOf} />
          <EffectIcons own={own} className="w-48 justify-center" />
        </div>
        <div className="flex min-w-0 flex-col gap-3 landscape-phone:gap-2">
          <Rows>
            <Row name="血量" value={`${own.health} / ${HEALTH_MAX}`} facts={healthFacts(own.effects)} />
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

/** What is in hand, as it strikes now. */
function InHand({ own, isTired, pictureOf }: { own: Own; isTired: boolean; pictureOf: PictureOf }) {
  const { pack, hand } = own
  const gun = gunAt(pack, hand)
  const weapon = weaponAt(pack, hand)
  const { name } = gun ?? weapon
  const isArmed = !!gun || weapon !== FISTS
  const [strong, eased] = [might(own), effort(own)]
  const tired: Part[] = isTired ? [['体力耗尽', TIRED_K - 1]] : []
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
          <Row name="散布" value={`${gun.spreadDeg}°`} facts={[['行走', `${+(gun.spreadDeg * STRAY_WALK).toFixed(1)}°`], ['疾跑', `${+(gun.spreadDeg * STRAY_RUN).toFixed(1)}°`]]} />
          <Row name="装填" value={`${gun.reloadS} 秒`} />
        </Rows>
      ) : (
        <Rows>
          <Row name="伤害" value={damage(weapon.damage * strong.value * (isTired ? TIRED_K : 1))} tone={toneOf(strong.value * (isTired ? TIRED_K : 1))} facts={shares([...strong.parts, ...tired])} />
          <Row name="攻击速度" value={rateText(weapon.everyS * (isTired ? TIRED_TIMES : 1))} tone={isTired ? 'text-destructive' : ''} facts={isTired ? shares([['体力耗尽', 1 / TIRED_TIMES - 1]]) : []} />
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
