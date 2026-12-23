import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import { cn } from 'cn'

import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassDialogContent, Tip } from '@/components/kit'
import { Details, type FactRow } from '@/components/WeatDetails'
import { EffectIcons } from '@/components/WeatEffects'
import { loadText, percentText, Picture, type PictureOf, rateText, WornSlots } from '@/components/WeatPack'
import { HEALTH_MAX } from '@/weat/day'
import { EFFECT_KINDS, effectOf, isLame } from '@/weat/effectKinds'
import { gunAt, LIGHT_KG, swingCost, TIRED_K, TIRED_TIMES, weaponAt } from '@/weat/gear'
import { STRAY_RUN, STRAY_WALK } from '@/weat/guns'
import type { Own } from '@/weat/net'
import type { Play } from '@/weat/play'
import { REST_GAIN, STAMINA_MAX, type Stamina } from '@/weat/stamina'
import { cover, guard, loadMost, loadOf, pace, type Part, rest } from '@/weat/stats'
import { RUN_K, WALK_V } from '@/weat/walk'

// The player themselves, on the screen: the figure in what it wears, and every number that goes for them now, each with
// what it is made of in its tip (weat/stats.ts).

/** How often the stamina shown is read (ms). */
const READ_EVERY_MS = 200

const signed = (v: number, text: string) => `${v > 0 ? '+' : '−'}${text}`
const shares = (parts: readonly Part[]): FactRow[] => parts.map(([name, by]) => [name, signed(by, percentText(Math.abs(by)))])
const perSecond = (v: number) => `每秒 ${+v.toFixed(2)}`
/** Better or worse than of itself. */
const toneOf = (v: number, usual = 1) => (Math.abs(v - usual) < 0.005 ? '' : v > usual ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive')

type PlayerProps = { own: Own; play: Play; stamina: RefObject<Stamina>; pictureOf: PictureOf; onPack: () => void }
/** The player's dialog. What is in it is there only while it is open. */
export const PlayerDialog = (props: PlayerProps) => (
  <GlassDialogContent className="max-h-[78dvh] w-[min(94vw,680px)] max-sm:px-3 sm:max-w-none landscape-phone:max-h-[calc(100dvh-1rem)] landscape-phone:gap-2 landscape-phone:py-3">
    <Player {...props} />
  </GlassDialogContent>
)
function Player({ own, play, stamina, pictureOf, onPack }: PlayerProps) {
  const [{ left, most, isTired }, setStamina] = useState(stamina.current)
  useEffect(() => {
    const timer = setInterval(() => setStamina({ ...stamina.current }), READ_EVERY_MS)
    return () => clearInterval(timer)
  }, [stamina])

  const worn = STAMINA_MAX - Math.round(most)
  const load = loadMost(own)
  const isHeavy = loadOf(own) > load.value
  const speed = pace(own)
  const resting = rest(own, play.restsHere)
  const [kept, covered] = [guard(own), cover(own)]
  const changes = EFFECT_KINDS.flatMap((k): FactRow[] => {
    const { name, health } = effectOf(k)
    return k in own.effects && health ? [[name, `每秒 ${signed(health, `${Math.abs(health)}`)}`]] : []
  })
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
          <EffectIcons effects={own.effects} spans={own.spans} className="w-48 justify-center" />
        </div>
        <div className="flex min-w-0 flex-col gap-3 landscape-phone:gap-2">
          <Rows>
            <Row name="血量" value={`${own.health} / ${HEALTH_MAX}`} facts={changes} />
            <Row name="体力" value={`${Math.round(left)} / ${STAMINA_MAX - worn}`} facts={worn ? [['损耗', `${worn}，睡眠后恢复`]] : []} />
            <Row name="负重" value={loadText(own)} tone={isHeavy ? 'text-destructive' : ''} facts={[['基础', `${LIGHT_KG} kg`], ...load.parts.map(([name, kg]) => [name, `+${kg} kg`] as const)]} />
            <Row
              name="移动速度"
              value={percentText(speed.value)}
              tone={toneOf(speed.value)}
              facts={[['行走', `${(WALK_V * speed.value).toFixed(1)} m/s`], ['疾跑', isLame(own.effects) ? '骨折，无法疾跑' : `${(WALK_V * RUN_K * speed.value).toFixed(1)} m/s`], ...shares(speed.parts)]}
            />
            <Row name="体力恢复" value={percentText(resting.value)} tone={toneOf(resting.value)} facts={[['静止时', perSecond(REST_GAIN * resting.value)], ...shares(resting.parts)]} />
            <Row name="伤害减免" value={percentText(kept.value)} facts={shares(kept.parts)} />
            <Row name="外伤防护" value={percentText(covered.value)} facts={shares(covered.parts)} />
          </Rows>
          <InHand own={own} isTired={isTired} pictureOf={pictureOf} />
        </div>
      </div>
    </>
  )
}

/** What is in hand, as it strikes now. */
function InHand({ own: { pack, hand }, isTired, pictureOf }: { own: Own; isTired: boolean; pictureOf: PictureOf }) {
  const gun = gunAt(pack, hand)
  const weapon = weaponAt(pack, hand)
  const { name } = gun ?? weapon
  const isArmed = !!gun || weapon.hits < Infinity
  return (
    <div className="border-border flex flex-col gap-1.5 border-t pt-3 landscape-phone:pt-2">
      <div className="flex h-8 items-center gap-2 text-[15px] font-semibold">
        {isArmed && <Picture src={pictureOf(pack[hand]!.kind)} className="size-8" />}
        {name}
      </div>
      {gun ? (
        <Rows>
          <Row name="伤害" value={gun.pellets > 1 ? `${gun.damage} × ${gun.pellets}` : `${gun.damage}`} />
          <Row name="射击速度" value={rateText(gun.everyS)} />
          <Row name="射程" value={`${gun.range} m`} />
          <Row name="散布" value={`${gun.spreadDeg}°`} facts={[['行走', `${+(gun.spreadDeg * STRAY_WALK).toFixed(1)}°`], ['疾跑', `${+(gun.spreadDeg * STRAY_RUN).toFixed(1)}°`]]} />
          <Row name="装填" value={`${gun.reloadS} 秒`} />
        </Rows>
      ) : (
        <Rows>
          <Row name="伤害" value={`${+(weapon.damage * (isTired ? TIRED_K : 1)).toFixed(1)}`} tone={isTired ? 'text-destructive' : ''} facts={isTired ? shares([['体力耗尽', TIRED_K - 1]]) : []} />
          <Row name="攻击速度" value={rateText(weapon.everyS * (isTired ? TIRED_TIMES : 1))} tone={isTired ? 'text-destructive' : ''} facts={isTired ? shares([['体力耗尽', 1 / TIRED_TIMES - 1]]) : []} />
          <Row name="攻击距离" value={`${weapon.reach} m`} />
          <Row name="体力消耗" value={`${+swingCost(weapon).toFixed(2)}`} />
        </Rows>
      )}
    </div>
  )
}

const Rows = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-x-6 max-sm:gap-x-4">{children}</div>

/** One number: its name and what it is now; what it is made of is in its tip. */
function Row({ name, value, tone, facts = [] }: { name: string; value: string; tone?: string; facts?: readonly FactRow[] }) {
  return (
    <Tip content={facts.length ? <Details name={name} facts={facts} /> : undefined}>
      <div className="flex h-8 items-center justify-between gap-2 text-[15px] whitespace-nowrap landscape-phone:h-7">
        <span className="text-muted-foreground text-[13px]">{name}</span>
        <span className={cn('font-medium tabular-nums', tone)}>{value}</span>
      </div>
    </Tip>
  )
}
