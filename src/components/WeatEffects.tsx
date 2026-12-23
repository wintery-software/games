import { useEffect, useState } from 'react'
import { Add01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { GlassButton, Tip } from '@/components/kit'
import { clockText, Details, type FactRow } from '@/components/WeatDetails'
import { effectIcon } from '@/weat/effectIcons'
import { effectOf, EFFECT_KINDS, shareLeft, type EffectKind, type Effects, type Spans } from '@/weat/effectKinds'
import { GEAR_KINDS, gearOf } from '@/weat/gear'

// What the player is under, on the screen: a picture for each (weat/effectIcons.ts), what is left of its time a shade
// over it that a hand sweeps away clockwise, as over a skill that is not ready; all else is in its tip.

/** How often the hand moves (ms). */
const TURN_EVERY_MS = 100
const SECOND_MS = 1000
/** The shade over what is left, and the hand's edge, so wide (turns). */
const SHADE = 'rgb(2 6 23 / 0.62)'
const EDGE = 'rgb(255 255 255 / 0.55)'
const EDGE_TURNS = 0.012

const sweep = (left: number) => {
  const gone = 1 - left
  return `conic-gradient(transparent ${gone}turn, ${EDGE} ${gone}turn ${gone + EDGE_TURNS}turn, ${SHADE} ${gone + EDGE_TURNS}turn)`
}

/** Those the player is under, each counted down here from what the server last said. */
export function EffectIcons({ effects, spans, tipSide = 'top', className }: { effects: Effects; spans: Spans; tipSide?: 'top' | 'bottom'; className?: string }) {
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
  if (!kinds.length) return null
  return (
    <ul aria-label="状态" className={cn('flex flex-wrap', className)}>
      {kinds.map((k) => {
        const left = effects[k] === null ? null : Math.max(0, effects[k]! - gone)
        return (
          <li key={k} className="flex animate-in duration-200 fade-in-0 zoom-in-75">
            <EffectIcon kind={k} left={left} span={spans[k]} side={tipSide} />
          </li>
        )
      })}
    </ul>
  )
}

function EffectIcon({ kind, left, span, side }: { kind: EffectKind; left: number | null; span?: number; side: 'top' | 'bottom' }) {
  const { name, isGood } = effectOf(kind)
  const share = shareLeft(left, span)
  return (
    <Tip side={side} content={<Details name={name} facts={factsOf(kind, left)} />}>
      {/* (The button is larger than its picture, for a finger.) */}
      <GlassButton size="lg" aria-label={name} className="w-11 rounded-xl bg-transparent !px-0 hover:bg-transparent aria-expanded:bg-transparent">
        <span className={cn('relative size-9 rounded-lg ring-[1.5px]', isGood ? 'ring-emerald-400' : 'ring-red-400')}>
          <img src={effectIcon(kind)} alt="" draggable={false} className="pointer-events-none size-full rounded-[inherit]" />
          {share !== null && <span className="absolute inset-0 rounded-[inherit]" style={{ background: sweep(share) }} />}
          {/* It does not go by itself: it must be treated. */}
          {share === null && (
            <span className="absolute -right-1.5 -bottom-1.5 grid size-4 place-items-center rounded-full bg-red-600 text-white">
              <HugeiconsIcon icon={Add01Icon} strokeWidth={4} className="size-3" />
            </span>
          )}
        </span>
      </GlassButton>
    </Tip>
  )
}

const AID = '救护站'
const signed = (v: number) => `${v > 0 ? '+' : '−'}${Math.abs(v)}`

<<<<<<< HEAD
/** What it does, how long it has left, and what ends it. */
function factsOf(kind: EffectKind, left: number | null): FactRow[] {
  const { isGood, health, least, rest, isLame, isNumb, isProof } = effectOf(kind)
=======
/** What it does, how long it has left (if someone is under it), and what ends it. */
export function factsOf(kind: EffectKind, left?: number | null): FactRow[] {
  const { isGood, health, least, rest, isLame, isNumb } = effectOf(kind)
>>>>>>> cab8ef5
  const cures = GEAR_KINDS.filter((g) => {
    const gear = gearOf(g)
    return 'cures' in gear && gear.cures?.includes(kind)
  }).map((g) => gearOf(g).name)
  return [
    ...(health ? [['血量', `每秒 ${signed(health)}${least ? `，最低降至 ${least}` : ''}`] as const] : []),
    ...(rest ? [['体力恢复', `${signed(Math.round((rest - 1) * 100))}%`] as const] : []),
    ...(isLame ? [['移动', '无法疾跑'] as const] : []),
    ...(isNumb ? [['移动', '骨折时仍可疾跑'] as const] : []),
<<<<<<< HEAD
    ...(isProof ? [['伤害', '免疫，攻击后失效'] as const] : []),
    ['剩余时间', left === null ? '治愈前持续' : clockText(Math.ceil(left))],
=======
    ...(left === undefined ? [] : [['剩余时间', left === null ? '治愈前持续' : clockText(Math.ceil(left))] as const]),
>>>>>>> cab8ef5
    ...(isGood ? [] : [['治疗', [...cures, AID].join('、')] as const]),
  ]
}
