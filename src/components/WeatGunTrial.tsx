import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { cn } from 'cn'
import { Crosshair, House, Repeat, RotateCw, Volume2, VolumeX } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Toggle } from '@/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Part } from '@/components/WeatAdminParts'
import { WeatGunCompare } from '@/components/WeatGunCompare'
import { WeatGunView } from '@/components/WeatGunView'
import { type View, WeatPreview } from '@/components/WeatPreview'
import { t } from '@/i18n'
import { GUN_KINDS, type GunEdits, setGunEdits } from '@/weat/gunEdits'
import type { GunKind } from '@/weat/guns'
import type { Play } from '@/weat/play'
import { LANE } from '@/weat/preview/ground'
import { numbersOf, type Of, type Scope, takesScope } from '@/weat/preview/held'
import { AIM_H, APART, BOARD, GunTrial, NO_TALLY, type Tally, type Trial } from '@/weat/preview/gunTrial'
import { QUALITIES } from '@/weat/quality'
import { affixName, gearName, zombieName } from '@/weat/say'
import { STRUCK_R } from '@/weat/shot'
import { FIRST_WAY } from '@/weat/turning'
import { ZOMBIE_KINDS } from '@/weat/zombies'

/** The lane lies level across the picture, from left to right. */
const TURN = -FIRST_WAY
/** The least a metre may take of the page (px) before only one end of the lane is shown; and what it takes then. */
const METRE_LEAST_PX = 17
const METRE_PX = 32
/** Beyond the one who fires, and the last of those fired at (m). */
const ROOM = 3
const FAR_LEAST = 2
const MANY = [1, 3, 5] as const
const TARGETS = [{ value: 'board', label: '靶板' }, ...ZOMBIE_KINDS.map((k) => ({ value: k, label: zombieName(k) }))] as const
/** A list as wide as what is in it, and no narrower than its button. */
const LIST = 'shadcn w-auto min-w-(--anchor-width)'
/** What a gun is aimed with: its own sights, or a scope of each quality. */
const SCOPES: readonly { value: Scope; label: string }[] = [{ value: null, label: '机械瞄具' }, ...QUALITIES.map((q) => ({ value: q, label: `${affixName('scope')}（${t(`weat.quality.${q}`)}）` }))]
/** Held on, it is begun again so often: the page may have been left, or the gun changed (ms). */
const AGAIN_MS = 400

const fixed = (v: number, n = 0) => v.toLocaleString('zh-CN', { maximumFractionDigits: n, minimumFractionDigits: 0 })

/**
 * The gun tried in the game itself, with the numbers as they are typed (`edits`), beside what is kept (`kept`): on the
 * lane, against a board or zombies; and what those numbers come to, against its own before or another gun's.
 */
export default function WeatGunTrial({ kind, edits, kept, className }: { kind: GunKind; edits: GunEdits; kept: GunEdits; /** Of the picture. */ className: string }) {
  const [play, setPlay] = useState<Play | null>(null)
  const [tally, setTally] = useState<Tally>(NO_TALLY)
  const trial = useMemo(() => new GunTrial(setTally), [])
  const [set, setSet] = useState<Omit<Trial, 'gun' | 'scope'>>({ target: 'walker', far: 10, many: 1, isComing: false })
  const change = (some: Partial<typeof set>) => setSet((was) => ({ ...was, ...some }))
  const [isModel, setIsModel] = useState(false)
  const [isLoud, setIsLoud] = useState(false)
  const [isGoing, setIsGoing] = useState(false)
  const [isAtTarget, setIsAtTarget] = useState(false)
  const [scopeAsked, setScope] = useState<Scope>(null)
  const [againstAsked, setAgainst] = useState<'default' | 'kept' | 'bare' | GunKind>('default')
  const [isOther, setIsOther] = useState(false)

  // (A gun that takes no scope has its own sights, whatever is chosen for those that do.)
  const scoped = (of: Omit<Of, 'scope'>): Of => ({ ...of, scope: takesScope(of) ? scopeAsked : null })
  const own = useMemo(() => scoped({ gun: kind, edits }), [kind, edits, scopeAsked])
  const against = againstAsked === 'bare' && own.scope === null ? 'default' : againstAsked
  const other = useMemo(
    () => (against === 'bare' ? { ...own, scope: null } : scoped(against === 'default' ? { gun: kind, edits: {} } : against === 'kept' ? { gun: kind, edits: kept } : { gun: against, edits })),
    [against, own, kind, edits, kept, scopeAsked],
  )
  const held = isOther ? other : own
  const { range, spreadDeg } = numbersOf(held)
  const farMost = Math.min(LANE.long - 20, Math.max(20, Math.ceil(range * 1.2)))
  const far = Math.min(set.far, farMost)

  useEffect(() => trial.setGuns(held.edits), [trial, held.edits])
  useEffect(() => trial.set({ ...set, far, gun: held.gun, scope: held.scope }), [trial, set, far, held.gun, held.scope])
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
  const last = far + (set.target === 'board' ? 0 : (set.many - 1) * APART)
  const isWhole = !w || (last + ROOM * 2) * METRE_LEAST_PX <= w
  const view = useMemo((): View => {
    const near = Math.max(8, w / METRE_PX)
    const wide = isWhole ? Math.max(near, last + ROOM * 2) : near
    const middle = isWhole ? last / 2 : isAtTarget ? (far + last) / 2 : near / 2 - ROOM
    return { wide, turn: TURN, look: { x: LANE.x + middle, z: LANE.z } }
  }, [w, isWhole, isAtTarget, far, last])

  const againsts = [{ value: 'default', label: '默认数值' }, { value: 'kept', label: '已保存的数值' }, ...(own.scope === null ? [] : [{ value: 'bare', label: '机械瞄具' }]), ...GUN_KINDS.filter((k) => k !== kind).map((k) => ({ value: k, label: gearName(k) }))]
  return (
    <>
      <div ref={box} className={className}>
        {isModel ? (
          <WeatGunView kind={held.gun} className="size-full" />
        ) : (
          <WeatPreview hostOf={trial.local.host} label={`${gearName(held.gun)}试射`} view={view} isLoud={isLoud} onPlay={setPlay} className="size-full">
            <dl className="pointer-events-none absolute top-2 left-2 flex flex-wrap gap-x-3 gap-y-0.5 rounded-lg bg-background/75 px-2.5 py-1 text-xs">
              <Told name="发射" value={fixed(tally.fired)} />
              <Told name="命中" value={fixed(tally.hit)} />
              {set.target !== 'board' && (
                <>
                  <Told name="伤害" value={fixed(tally.damage)} />
                  <Told name="击杀" value={fixed(tally.killed)} />
                  {tally.last && <Told name="最近一次击杀" value={`${tally.last.rounds} 发 ${fixed(tally.last.s, 1)} 秒`} />}
                </>
              )}
            </dl>
            {set.target === 'board' && <Target className={isWhole || !isAtTarget ? 'left-1/2 -translate-x-1/2' : 'right-2'} holes={tally.holes} spreadM={2 * far * Math.tan((spreadDeg * Math.PI) / 180)} />}
          </WeatPreview>
        )}
        <div className="absolute right-2 bottom-2 flex gap-2">
          {!isModel && (
            <Toggle size="sm" variant="outline" className="bg-background/75" pressed={isLoud} onPressedChange={setIsLoud} aria-label="声音" title="声音">
              {isLoud ? <Volume2 /> : <VolumeX />}
            </Toggle>
          )}
          <ToggleGroup value={[isModel ? 'model' : 'trial']} onValueChange={([v]) => v && setIsModel(v === 'model')} spacing={0} variant="outline" size="sm" aria-label="预览内容" className="bg-background/75">
            <ToggleGroupItem value="trial">试射</ToggleGroupItem>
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
              <Crosshair data-icon="inline-start" />
              开火
            </Button>
            <Toggle variant="outline" pressed={isGoing} onPressedChange={setIsGoing} disabled={!play}>
              <Repeat data-icon="inline-start" />
              连续射击
            </Toggle>
            <Button type="button" variant="outline" disabled={!play} onClick={() => play?.reload()}>
              <RotateCw data-icon="inline-start" />
              装填
            </Button>
            <Button type="button" variant="ghost" size="icon" className="ml-auto" disabled={!play} aria-label="归位" title="归位" onClick={() => trial.again()}>
              <House />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select items={TARGETS} value={set.target} onValueChange={(target) => target && change({ target })}>
              <SelectTrigger aria-label="目标" className="min-w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={LIST}>
                {TARGETS.map(({ value, label }) => (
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
          <div className="flex flex-wrap items-center gap-2">
            <Select items={SCOPES} value={own.scope} onValueChange={setScope} disabled={!takesScope(own)}>
              <SelectTrigger aria-label="瞄具" className="min-w-44 data-placeholder:text-foreground">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={LIST}>
                {SCOPES.map(({ value, label }) => (
                  <SelectItem key={label} value={value}>
                    {label}
                    <span className="ml-auto pl-3 text-muted-foreground">
                      <span className="font-mono">{fixed(numbersOf({ ...own, scope: value }).range)}</span> 米
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="button" variant="outline" title="将目标置于射程处" onClick={() => change({ far: Math.min(farMost, Math.floor(range)) })}>
              射程 <span className="font-mono">{fixed(range)}</span> 米
            </Button>
          </div>
          <div className="grid grid-cols-[auto_1fr_4rem] items-center gap-3">
            <span className="text-sm font-medium">距离</span>
            <Slider aria-label="距离" min={FAR_LEAST} max={farMost} value={[far]} onValueChange={(v) => change({ far: Array.isArray(v) ? v[0] : v })} />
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
              {againsts.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      >
        <ToggleGroup value={[isOther ? 'other' : 'this']} onValueChange={([v]) => v && setIsOther(v === 'other')} spacing={0} variant="outline" aria-label="预览中使用">
          <ToggleGroupItem value="this">试射当前</ToggleGroupItem>
          <ToggleGroupItem value="other">试射对比</ToggleGroupItem>
        </ToggleGroup>
        <WeatGunCompare
          these={own}
          those={other}
          name={againsts.find((a) => a.value === against)!.label}
          target={set.target === 'board' ? 'walker' : set.target}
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
