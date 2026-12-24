import { type ComponentProps, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { cn } from 'cn'
import { Crosshair, House, Repeat, RotateCw, Sword, Volume2, VolumeX } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { type SelectGroupOf, SelectGroups } from '@/components/SelectGroups'
import { Slider } from '@/components/ui/slider'
import { Toggle } from '@/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Part } from '@/components/WeatAdminParts'
import { WeatArmCompare } from '@/components/WeatArmCompare'
import { WeatGunView } from '@/components/WeatGunView'
import { type View, WeatPreview } from '@/components/WeatPreview'
import type { GearKind } from '@/weat/gear'
import { GUN_KINDS, type GunEdits, setGunEdits } from '@/weat/gunEdits'
import type { NumberEdits } from '@/weat/numbers'
import type { Play } from '@/weat/play'
import { GROUND_Y, LANE } from '@/weat/preview/ground'
import { farOf, type Fit, fitFor, isGunKind, MELEE_KINDS, numbersOf, type Of } from '@/weat/preview/held'
import { AIM_H, APART, BOARD, ArmTrial, NO_TALLY, type Tally, type Trial } from '@/weat/preview/armTrial'
import { gearGrouped, gearName, named, robotName } from '@/weat/say'
import { STRUCK_R } from '@/weat/shot'
import { FIRST_WAY } from '@/weat/turning'
import { ROBOT_KINDS } from '@/weat/robots'

/** The lane lies level across the picture, from left to right. */
const TURN = -FIRST_WAY
/** The least a metre may take of the page (px) before only one end of the lane is shown; and what it takes then. */
const METRE_LEAST_PX = 17
const METRE_PX = 32
/** Beyond the one who fires, and the last of those fired at (m). */
const ROOM = 3
const FAR_LEAST = { gun: 2, weapon: 0.6 }
/** One struck by what is swung stands no farther beyond its reach than this (m). */
const BODY = 0.3
const MANY = [1, 3, 5] as const
const TARGETS = [{ value: 'board', label: '靶板' }, ...named(ROBOT_KINDS, robotName).map((k) => ({ value: k, label: robotName(k) }))] as const
/** On it only what it may have. */
const fitting = (of: Of): Of => ({ ...of, fit: fitFor(of) })
/** A list as wide as what is in it, and no narrower than its button. */
const LIST = 'shadcn w-auto min-w-(--anchor-width)'
/** Held on, it is begun again so often: the page may have been left, or the gun changed (ms). */
const AGAIN_MS = 400

const fixed = (v: number, n = 0) => v.toLocaleString('zh-CN', { maximumFractionDigits: n, minimumFractionDigits: 0 })

/**
 * A weapon tried in the game itself, a gun with the numbers as they are typed (`edits`), beside what is kept (`kept`), and
 * with what is on it (`fit`): on the lane, against a board or robots; and what that comes to, against itself before or another.
 */
export default function WeatArmTrial({ kind, edits, kept, fit, drops, className }: { kind: GearKind; edits: GunEdits; kept: GunEdits; fit: Fit; /** What is dropped on the picture. */ drops: ComponentProps<'div'>; /** Of the picture. */ className: string }) {
  const [play, setPlay] = useState<Play | null>(null)
  const [tally, setTally] = useState<Tally>(NO_TALLY)
  const trial = useMemo(() => new ArmTrial(setTally), [])
  const [asked, setSet] = useState<Omit<Trial, 'kind' | 'fit' | 'far'>>({ target: 'humanoid', many: 1, isComing: false })
  const [fars, setFars] = useState({ gun: 10, weapon: 1.2 })
  const change = (some: Partial<typeof asked>) => setSet((was) => ({ ...was, ...some }))
  const [isModel, setIsModel] = useState(false)
  const [isLoud, setIsLoud] = useState(false)
  const [isGoing, setIsGoing] = useState(false)
  const [isAtTarget, setIsAtTarget] = useState(true)
  const [againstAsked, setAgainst] = useState<'default' | 'kept' | 'bare' | GearKind>('default')
  const [isOther, setIsOther] = useState(false)
  /** Those the game's functions go by, as they are in the game now. */
  const [functions, setFunctions] = useState<NumberEdits>({})
  useEffect(() => {
    fetch('/api/weat/functions', { cache: 'no-store' })
      .then(async (r) => r.ok && setFunctions(((await r.json()) as { functions: NumberEdits | null }).functions ?? {}))
      .catch(() => {})
  }, [])
  useEffect(() => trial.setNumbers(functions), [trial, functions])

  const isGun = isGunKind(kind)
  // (What is on it that another may not have is not on that one.)
  const own = useMemo((): Of => fitting({ kind, edits, fit }), [kind, edits, fit])
  const againstGroups: SelectGroupOf<typeof againstAsked>[] = [
    {
      items: [
        ...(isGun ? ([{ value: 'default', label: '默认数值' }, { value: 'kept', label: '已保存的数值' }] as const) : []),
        ...(!isGun || own.fit.affixes.length ? ([{ value: 'bare', label: '无词条' }] as const) : []),
      ],
    },
    ...gearGrouped<GearKind>(isGun ? GUN_KINDS : MELEE_KINDS)
      .map(({ name, kinds }) => ({ name, items: kinds.filter((k) => k !== kind).map((k) => ({ value: k, label: gearName(k) })) }))
      .filter(({ items }) => items.length),
  ]
  const againsts = againstGroups.flatMap(({ items }) => items)
  const { value: against, label: againstName } = againsts.find((a) => a.value === againstAsked) ?? againsts[0]
  const other = useMemo(
    (): Of => (against === 'bare' ? { ...own, fit: { ...own.fit, affixes: [] } } : fitting({ kind, edits, fit, ...(against === 'default' ? { edits: {} } : against === 'kept' ? { edits: kept } : { kind: against }) })),
    [against, own, kind, edits, kept, fit],
  )
  const held = isOther ? other : own
  const numbers = numbersOf(held)
  const range = farOf(numbers)
  const { is } = numbers
  const farMost = is === 'gun' ? Math.min(LANE.long - 20, Math.max(20, Math.ceil(range * 1.2))) : +(range + BODY * 2).toFixed(1)
  const far = Math.min(fars[is], farMost)
  const setFar = (to: number) => setFars((was) => ({ ...was, [is]: to }))
  // (What is swung is tried on robots alone.)
  const set = useMemo(() => (isGun || asked.target !== 'board' ? asked : { ...asked, target: 'humanoid' as const }), [asked, isGun])

  useEffect(() => trial.setGuns(held.edits), [trial, held.edits])
  useEffect(() => trial.set({ ...set, far, kind: held.kind, fit: held.fit }), [trial, set, far, held.kind, held.fit])
  // (The page's own numbers are again what is kept, once nothing is tried.)
  const keptNow = useRef(kept)
  keptNow.current = kept
  useEffect(() => () => setGunEdits(keptNow.current), [])

  useEffect(() => {
    if (play) play.mainAim = { x: LANE.x + far, z: LANE.z }
  }, [play, far])
  useEffect(() => {
    if (!play || !isGoing) return
    play.setAttack(true)
    const timer = setInterval(() => play.setAttack(true), AGAIN_MS)
    return () => {
      clearInterval(timer)
      play.setAttack(false)
    }
  }, [play, isGoing])

  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const ro = new ResizeObserver(([{ contentRect }]) => setW(contentRect.width))
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])
  const targets = isGun ? TARGETS : TARGETS.filter(({ value }) => value !== 'board')
  const last = far + (set.target === 'board' ? 0 : (set.many - 1) * APART)
  const isWhole = !w || (last + ROOM * 2) * METRE_LEAST_PX <= w
  const view = useMemo((): View => {
    const near = Math.max(8, w / METRE_PX)
    const wide = isWhole ? Math.max(near, last + ROOM * 2) : near
    const middle = isWhole ? last / 2 : isAtTarget ? (far + last) / 2 : near / 2 - ROOM
    // (Always at the lane, not at the top of a board that stands there.)
    return { wide, turn: TURN, look: { x: LANE.x + middle, y: GROUND_Y, z: LANE.z } }
  }, [w, isWhole, isAtTarget, far, last])

  return (
    <>
      <div ref={box} {...drops} className={className}>
        {isModel ? (
          <WeatGunView kind={held.kind} className="size-full" />
        ) : (
          <WeatPreview hostOf={trial.local.host} label={`${gearName(held.kind)}测试`} view={view} isLoud={isLoud} onPlay={setPlay} className="size-full">
            <dl className="pointer-events-none absolute top-2 left-2 flex flex-wrap gap-x-3 gap-y-0.5 rounded-lg bg-background/75 px-2.5 py-1 text-xs">
              <Told name={isGun ? '发射' : '挥击'} value={fixed(tally.fired)} />
              <Told name="命中" value={fixed(tally.hit)} />
              {set.target !== 'board' && (
                <>
                  <Told name="伤害" value={fixed(tally.damage)} />
                  <Told name="击杀" value={fixed(tally.killed)} />
                  {tally.last && <Told name="最近一次击杀" value={`${tally.last.rounds} ${isGun ? '发' : '次'} ${fixed(tally.last.s, 1)} 秒`} />}
                </>
              )}
            </dl>
            {set.target === 'board' && numbers.is === 'gun' && <Target className={isWhole || !isAtTarget ? 'left-1/2 -translate-x-1/2' : 'right-2'} holes={tally.holes} spreadM={2 * far * Math.tan((numbers.spreadDeg * Math.PI) / 180)} />}
          </WeatPreview>
        )}
        <div className="absolute right-2 bottom-2 flex gap-2">
          {!isModel && (
            <Toggle size="sm" variant="outline" className="bg-background/75" pressed={isLoud} onPressedChange={setIsLoud} aria-label="声音" title="声音">
              {isLoud ? <Volume2 /> : <VolumeX />}
            </Toggle>
          )}
          <ToggleGroup value={[isModel ? 'model' : 'trial']} onValueChange={([v]) => v && setIsModel(v === 'model')} spacing={0} variant="outline" size="sm" aria-label="预览内容" className="bg-background/75">
            <ToggleGroupItem value="trial">测试</ToggleGroupItem>
            <ToggleGroupItem value="model">模型</ToggleGroupItem>
          </ToggleGroup>
        </div>
        {!isModel && !isWhole && (
          <ToggleGroup value={[isAtTarget ? 'target' : 'gun']} onValueChange={([v]) => v && setIsAtTarget(v === 'target')} spacing={0} variant="outline" size="sm" aria-label="镜头" className="absolute bottom-2 left-2 bg-background/75">
            <ToggleGroupItem value="gun">枪手</ToggleGroupItem>
            <ToggleGroupItem value="target">目标</ToggleGroupItem>
          </ToggleGroup>
        )}
      </div>

      <Card size="sm" className="shrink-0">
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              disabled={!play || isGoing}
              className="touch-none"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                play?.setAttack(true)
              }}
              onPointerUp={() => play?.setAttack(false)}
              onPointerCancel={() => play?.setAttack(false)}
              onKeyDown={(e) => e.key === ' ' && !e.repeat && play?.setAttack(true)}
              onKeyUp={(e) => e.key === ' ' && play?.setAttack(false)}
            >
              {isGun ? <Crosshair data-icon="inline-start" /> : <Sword data-icon="inline-start" />}
              {isGun ? '开火' : '攻击'}
            </Button>
            <Toggle variant="outline" pressed={isGoing} onPressedChange={setIsGoing} disabled={!play}>
              <Repeat data-icon="inline-start" />
              {isGun ? '连续射击' : '连续攻击'}
            </Toggle>
            {isGun && (
              <Button type="button" variant="outline" disabled={!play} onClick={() => play?.reload()}>
                <RotateCw data-icon="inline-start" />
                装填
              </Button>
            )}
            <Button type="button" variant="ghost" size="icon" className="ml-auto" disabled={!play} aria-label="归位" title="归位" onClick={() => trial.again()}>
              <House />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select items={targets} value={set.target} onValueChange={(target) => target && change({ target })}>
              <SelectTrigger aria-label="目标" className="min-w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={LIST}>
                {targets.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ToggleGroup value={[set.isComing ? 'coming' : 'still']} onValueChange={([v]) => v && change({ isComing: v === 'coming' })} spacing={0} variant="outline" aria-label="目标行动" disabled={set.target === 'board'}>
              <ToggleGroupItem value="still">静止</ToggleGroupItem>
              <ToggleGroupItem value="coming">来袭</ToggleGroupItem>
            </ToggleGroup>
            <ToggleGroup value={[`${set.many}`]} onValueChange={([v]) => v && change({ many: +v })} spacing={0} variant="outline" aria-label="目标数量" disabled={set.target === 'board'}>
              {MANY.map((n) => (
                <ToggleGroupItem key={n} value={`${n}`} aria-label={`${n} 个`} className="min-w-9 font-mono">
                  {n}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <Button type="button" variant="outline" className="self-start" title={isGun ? '将目标置于射程处' : '将目标置于攻击距离处'} onClick={() => setFar(isGun ? Math.floor(range) : Math.floor(range * 10) / 10)}>
            {isGun ? '射程' : '攻击距离'} <span className="font-mono">{fixed(range, isGun ? 0 : 2)}</span> 米
          </Button>
          <div className="grid grid-cols-[auto_1fr_4rem] items-center gap-3">
            <span className="text-sm font-medium">距离</span>
            <Slider aria-label="距离" min={FAR_LEAST[is]} max={farMost} step={isGun ? 1 : 0.1} value={[far]} onValueChange={(v) => setFar(+(Array.isArray(v) ? v[0] : v).toFixed(1))} />
            <span className="text-right text-sm">
              <span className="font-mono">{far}</span> 米
            </span>
          </div>
        </CardContent>
      </Card>
      <Part
        name="对比"
        className="shrink-0 @max-2xl:order-1"
        action={
          <Select items={againsts} value={against} onValueChange={(to) => to && setAgainst(to as typeof against)}>
            <SelectTrigger aria-label="对比对象" className="min-w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={LIST}>
              <SelectGroups groups={againstGroups} />
            </SelectContent>
          </Select>
        }
      >
        <ToggleGroup value={[isOther ? 'other' : 'this']} onValueChange={([v]) => v && setIsOther(v === 'other')} spacing={0} variant="outline" aria-label="预览中使用">
          <ToggleGroupItem value="this">测试当前</ToggleGroupItem>
          <ToggleGroupItem value="other">测试对比</ToggleGroupItem>
        </ToggleGroup>
        <WeatArmCompare
          numbers={functions}
          these={own}
          those={other}
          name={againstName}
          target={set.target === 'board' ? 'humanoid' : set.target}
          far={far}
        />
      </Part>
    </>
  )
}

const Told = ({ name, value }: { name: ReactNode; value: ReactNode }) => (
  <div className="flex gap-1">
    <dt className="text-muted-foreground">{name}</dt>
    <dd className="font-mono">{value}</dd>
  </div>
)

const SEEN_H = 1.9
/** The board as who fires sees it, with where each shot went, a figure as tall and as wide as one is to a shot, and how far shots may stray. */
function Target({ holes, spreadM, className }: { holes: Tally['holes']; spreadM: number; className: string }) {
  // (No more of the board than there is something on.)
  const h = Math.min(BOARD.h, Math.max(SEEN_H, AIM_H + spreadM / 2 + 0.1))
  const w = Math.min(BOARD.w, h * 1.3)
  return (
    <figure className={cn('pointer-events-none absolute top-2 w-32 rounded-lg bg-background/75 p-1.5 text-xs landscape-phone:w-24', className)}>
      <svg viewBox={`${-w / 2} ${-h} ${w} ${h}`} className="block w-full overflow-hidden rounded-sm bg-foreground/10" role="img" aria-label={`弹着点 ${holes.length} 处`}>
        <g className="fill-foreground/25">
          <rect x={-0.2} y={-0.85} width={0.4} height={0.85} />
          <rect x={-STRUCK_R} y={-1.45} width={STRUCK_R * 2} height={0.62} />
          <rect x={-0.13} y={-1.74} width={0.26} height={0.26} />
        </g>
        <circle cx={0} cy={-AIM_H} r={spreadM / 2} fill="none" className="stroke-muted-foreground" strokeWidth={0.03} strokeDasharray="0.12 0.1" />
        {holes.map(([across, high], i) => (
          <circle key={i} cx={across} cy={-high} r={0.045} className="fill-chosen" />
        ))}
      </svg>
      <figcaption className="mt-1 flex flex-wrap justify-between gap-x-2">
        <span className="text-muted-foreground">散布直径</span>
        <span>
          <span className="font-mono">{fixed(spreadM, 2)}</span> 米
        </span>
      </figcaption>
    </figure>
  )
}
