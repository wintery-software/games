import { type ReactNode, type Ref, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpDoubleIcon, Backpack01Icon, BombIcon, FavouriteIcon, PickaxeIcon, UserMultipleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import GameBase from '@/components/GameBase'
import {
  GlassButton,
  GlassCard,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassMenuCheckboxItem,
  GlassMenuItem,
  GlassSelect,
  GlassTextarea,
} from '@/components/kit'
import { useLandscapePhone } from '@/components/layout'
import { useForcedLook } from '@/components/look'
import { go } from '@/components/nav'
import { type PadZone, usePad } from '@/components/Pad'
import { notify, useReconnecting } from '@/components/status'
import { settingsNow, useSettings } from '@/components/useSettings'
import type { DevConfig } from '@/shared/tunable'
import { LEAST_HOLD_MS, type PadHold, type PadLayout, STICK_DEFAULTS, type Way } from '@/shared/pad'
import { FIRST_AREA } from '@/weat/grid'
import { bagText, costOf, isMaterial, type Kind, lackOf, MATERIAL_KEYS, nameOf, PART_KEYS, type Shape, SHAPE_KEYS, SHAPES } from '@/weat/kinds'
import { causeText, type Fallen, type Opened, Play, type Shown, type Tool } from '@/weat/play'
import { CODE_MAX, type Example, EXAMPLES, GUIDE } from '@/weat/script'
import { loadSounds, playSound, setRain } from '@/weat/sound'
import { PLACE, SOURCE, WEATHER_KEYS, WEATHERS } from '@/weat/weather'

// Weat's screen: the world (weat/play.ts), full screen, and the controls over it. A finger or the mouse on the world
// itself digs and builds; the stick, or the keyboard, walks.

const PAD: PadLayout = { stick: { ...STICK_DEFAULTS, ways: 8 }, buttons: ['jump', 'bomb'], buttonLayout: 'arc', leastHoldMs: LEAST_HOLD_MS }
/** Where a thumb calls the stick up: shares of the screen, from its lower left. */
const ZONE_UPRIGHT = { w: 0.42, h: 0.28 }
const ZONE_SIDEWAYS = { w: 0.32, h: 0.62 }
/** The stick lies over the world: seen through. */
const SEEN_THROUGH = '[&_[data-slot=card]]:bg-slate-950/40'
/** How long the red of a blow takes to go, the heart to beat at it, and the picture to come out of the dark after a fall (ms). */
const HURT_MS = 700
const BEAT_MS = 380
const DAWN_MS = 600
const LOW_HEALTH = 30
const EDGES = 'bg-[radial-gradient(ellipse_at_center,transparent_52%,rgb(185_28_28/0.75)_100%)]'
const ROUND = 'w-12 !px-0'
const WAY: Record<Way, [number, number]> = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] }
/** How much nearer or farther a turn of the wheel is, to a pixel of it; a line of it (px), as some browsers count; and the most one turn counts for (px). */
const ZOOM_EACH_PX = 0.0016
const WHEEL_LINE_PX = 33
const WHEEL_PX_MAX = 120
/** Two fingers on a trackpad, told as a wheel with Ctrl, turn it so much less. */
const PINCH_TIMES = 6

/** The area played in: the birthplace; another only for a test (`?area=`). */
const areaOf = () => new URLSearchParams(location.search).get('area') ?? FIRST_AREA

export default function Weat() {
  // Always plain: the picture under the controls moves with every step.
  useForcedLook('plain')
  const sideways = useLandscapePhone()
  const [settings, change] = useSettings()
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const red = useRef<HTMLDivElement>(null)
  const dark = useRef<HTMLDivElement>(null)
  const heart = useRef<HTMLSpanElement>(null)
  const [play, setPlay] = useState<Play | null>(null)
  const [shown, setShown] = useState<Shown>({ own: { bag: {}, bombs: 0, health: 100, heldBy: null }, isUp: true, isReady: false, count: 1, held: false, weather: null })
  const [tool, setTool] = useState<Tool>('dig')
  const [block, setBlock] = useState<{ kind: Kind; shape: Shape }>({ kind: 'wood', shape: 'block' })
  const [isBagOpen, setIsBagOpen] = useState(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [isWeatherOpen, setIsWeatherOpen] = useState(false)
  const [rained, setRained] = useState(0)
  const [code, setCode] = useState<Opened | null>(null)
  const [fallen, setFallen] = useState<Fallen | null>(null)
  const isCovered = !!fallen || isBagOpen || isHelpOpen || isWeatherOpen || !!code

  useEffect(() => {
    const made = new Play(
      canvas.current!,
      words.current!,
      {
        shown: (s) => setShown((was) => ({ ...was, ...s })),
        opened: (o) => {
          if (o.isRun && !o.error) {
            setCode(null)
            notify('代码已运行')
          } else setCode(o)
        },
        said: (text) => notify(text),
        sound: (name, far) => {
          if (settingsNow().effects) playSound(name, far)
        },
        rained: setRained,
        hurt: (damage) => {
          const deep = Math.min(1, 0.45 + damage / 90)
          red.current?.animate([{ opacity: deep }, { opacity: deep * 0.8, offset: 0.2 }, { opacity: 0 }], { duration: HURT_MS, easing: 'ease-out' })
          heart.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: BEAT_MS, easing: 'ease-out' })
        },
        fell: (f) => {
          setFallen(f)
          if (f) setIsBagOpen(false), setIsHelpOpen(false), setIsWeatherOpen(false), setCode(null)
          // Back at the birthplace: out of the dark.
          if (!f) dark.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DAWN_MS, easing: 'ease-out' })
        },
      },
      areaOf(),
    )
    const el = box.current!
    const fit = () => made.resize(el.clientWidth, el.clientHeight)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    const unload = loadSounds()
    made.start()
    setPlay(made)
    return () => {
      ro.disconnect()
      unload()
      made.end()
    }
  }, [])

  useEffect(() => setRain(settings.effects ? rained : 0), [rained, settings.effects])
  useEffect(() => () => setRain(0), [])

  useReconnecting(!shown.isUp)
  useEffect(() => {
    if (shown.held) notify('已被抓起，按跳跃挣脱', 4000)
  }, [shown.held])
  useEffect(() => {
    if (play) Object.assign(play, { tool, block, isAutoJump: settings.autoJump })
  }, [play, tool, block, settings.autoJump])
  useEffect(() => {
    if (isCovered) play?.letGo()
  }, [play, isCovered])

  // The keyboard's own: which tool, and the bag. (Walking, jumping and bombs are the game's: play.ts.)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as HTMLElement | null)?.closest?.('input, textarea, [role=dialog], [role=menu]')) return
      if (e.code === 'KeyQ') setTool((t) => (t === 'dig' ? 'build' : 'dig'))
      else if (e.code === 'Digit1') setTool('dig')
      else if (e.code === 'Digit2') setTool('build')
      else if (e.code === 'KeyE') setIsBagOpen(true)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const dev = useMemo<DevConfig>(() => ({ tunables: [], actions: play ? WEATHER_KEYS.map((k) => ({ label: WEATHERS[k], title: '只在本页显示', run: () => play.tryWeather(k) })) : [] }), [play])

  // The pad.
  const ways = useRef(new Set<Way>())
  const onHold = useCallback<PadHold>(
    (action, isDown) => {
      if (action === 'jump') return isDown ? play?.jump() : undefined
      if (action === 'bomb') return isDown ? play?.bomb() : undefined
      if (!(action in WAY)) return
      const way = action as Way
      if (isDown) ways.current.add(way)
      else ways.current.delete(way)
      let [x, y] = [0, 0]
      for (const w of ways.current) (x += WAY[w][0]), (y += WAY[w][1])
      play?.setWay(x, y)
    },
    [play],
  )
  const [zone, setZone] = useState<PadZone | null>(null)
  const column = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const find = () => {
      const share = sideways ? ZONE_SIDEWAYS : ZONE_UPRIGHT
      const left = sideways ? (column.current?.getBoundingClientRect().left ?? 0) : 0
      setZone({ left, top: innerHeight * (1 - share.h), right: innerWidth * share.w, bottom: innerHeight })
    }
    find()
    addEventListener('resize', find)
    return () => removeEventListener('resize', find)
  }, [sideways])
  const pad = usePad(PAD, onHold, zone)

  // The world under a finger or the mouse.
  const at = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top] as const
  }
  const isTouch = (e: React.PointerEvent) => e.pointerType === 'touch'
  // (Listened to by hand: only so can it keep the browser from zooming the page.)
  useEffect(() => {
    const el = box.current!
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const px = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PX : 1) * (e.ctrlKey ? PINCH_TIMES : 1)
      play?.zoomBy(Math.exp(-Math.max(-WHEEL_PX_MAX, Math.min(WHEEL_PX_MAX, px)) * ZOOM_EACH_PX))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [play])

  // Each thing's picture, taken once by the stage.
  const pictures = useMemo(() => new Map<string, string>(), [play])
  const pictureOf = (kind: Kind, shape: Shape = 'block') => {
    const key = `${kind}/${shape}`
    if (!pictures.has(key) && play) pictures.set(key, play.stage.picture(kind, shape))
    return pictures.get(key)
  }
  const Picture = ({ kind, shape, className = 'size-9' }: { kind: Kind; shape?: Shape; className?: string }) => <img src={pictureOf(kind, shape)} alt="" draggable={false} className={cn('pointer-events-none [image-rendering:pixelated]', className)} />

  const tools = (
    <>
      <GlassButton size="lg" aria-label="挖" aria-pressed={tool === 'dig'} className={cn(ROUND, tool === 'dig' && ACCENT)} onClick={() => setTool('dig')}>
        <HugeiconsIcon icon={PickaxeIcon} />
      </GlassButton>
      <GlassButton size="lg" aria-label={`放置${nameOf(block.kind)}`} aria-pressed={tool === 'build'} className={cn(ROUND, tool === 'build' && ACCENT)} onClick={() => setTool('build')}>
        {shown.isReady && <Picture kind={block.kind} shape={block.shape} />}
      </GlassButton>
      <GlassButton size="lg" aria-label="背包" className={ROUND} onClick={() => setIsBagOpen(true)}>
        <HugeiconsIcon icon={Backpack01Icon} />
      </GlassButton>
      {!pad.isShown && (
        <>
          {sideways && (
            <GlassButton size="lg" aria-label="跳" className={ROUND} onClick={() => play?.jump()}>
              <HugeiconsIcon icon={ArrowUpDoubleIcon} />
            </GlassButton>
          )}
          <GlassButton size="lg" aria-label="炸弹" className={ROUND} disabled={!shown.own.bombs} onClick={() => play?.bomb()}>
            <HugeiconsIcon icon={BombIcon} />
          </GlassButton>
        </>
      )}
    </>
  )
  const state = (isUpright: boolean) =>
    shown.isReady && (
      <GlassCard className={cn('w-fit items-center border-0 ring-0 bg-slate-950/60 text-[13px] font-medium text-white tabular-nums', isUpright ? 'flex-row gap-3 rounded-full px-3 py-1.5' : 'flex-col gap-2 rounded-2xl px-2 py-2')}>
        <State icon={FavouriteIcon} label="生命" isUpright={isUpright} iconRef={heart} className={shown.own.health < LOW_HEALTH ? 'text-red-400' : undefined}>{Math.max(0, Math.round(shown.own.health))}</State>
        <State icon={BombIcon} label="炸弹" isUpright={isUpright}>{shown.own.bombs}</State>
        <State icon={UserMultipleIcon} label="在线人数" isUpright={isUpright}>{shown.count}</State>
      </GlassCard>
    )

  return (
    <GameBase
      dev={dev}
      inGame={{ quit: () => go('/'), away: false }}
      report={{ kinds: ['connection', 'progress'], about: () => play?.about() ?? {} }}
      top={{ upright: state(true), sideways: state(false) }}
      bottomLeft={pad.bottomLeft && { ...pad.bottomLeft, upright: <div className={SEEN_THROUGH}>{pad.bottomLeft.upright}</div> }}
      bottom={{ upright: <div className={cn('flex items-center gap-2', pad.isShown && 'flex-col-reverse')}>{tools}</div>, sideways: <div className="flex flex-col items-center gap-2">{tools}</div> }}
      bottomRight={pad.bottomRight}
      footAlign="end"
      menu={
        <>
          {pad.menu}
          <GlassMenuCheckboxItem value="autoJump" checked={settings.autoJump} onCheckedChange={(v) => change({ autoJump: v })}>
            自动跳跃
          </GlassMenuCheckboxItem>
          <GlassMenuItem value="weather" onSelect={() => setIsWeatherOpen(true)}>
            天气
          </GlassMenuItem>
          <GlassMenuItem value="help" onSelect={() => setIsHelpOpen(true)}>
            操作方式
          </GlassMenuItem>
        </>
      }
    >
      <div
        ref={box}
        className="fixed inset-0 touch-none overflow-hidden bg-[#0f1720] select-none"
        onPointerDown={(e) => {
          if (e.button === 1) return
          e.currentTarget.setPointerCapture(e.pointerId)
          ;(document.activeElement as HTMLElement | null)?.blur?.()
          play?.pointerDown(e.pointerId, ...at(e), e.button === 2, isTouch(e))
        }}
        onPointerMove={(e) => play?.pointerMove(e.pointerId, ...at(e), isTouch(e))}
        onPointerUp={(e) => play?.pointerUp(e.pointerId)}
        onPointerCancel={(e) => play?.pointerUp(e.pointerId, true)}
        onPointerLeave={() => play?.pointerOut()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <canvas ref={canvas} className="absolute top-0 left-0 max-w-none [image-rendering:pixelated]" />
        {/* Struck: red comes in from the edges; near the end of one's health it stays. */}
        <div className={cn('pointer-events-none absolute inset-0 transition-opacity duration-500', EDGES, shown.isReady && shown.own.health < LOW_HEALTH ? 'opacity-45' : 'opacity-0')} />
        <div ref={red} className={cn('pointer-events-none absolute inset-0 opacity-0', EDGES)} />
        <div ref={words} className="pointer-events-none absolute inset-0 overflow-hidden" />
        <div ref={dark} className="pointer-events-none absolute inset-0 bg-slate-950 opacity-0" />
      </div>
      {pad.sidewaysStick && sideways && (
        <div ref={column} className={cn('fixed bottom-0 left-[var(--side)] pb-[max(12px,env(safe-area-inset-bottom))] pl-3', SEEN_THROUGH)}>
          {pad.sidewaysStick}
        </div>
      )}

      <GlassDialog open={isBagOpen} onOpenChange={setIsBagOpen}>
        <GlassDialogContent className="max-h-[78dvh] w-[min(94vw,560px)] sm:max-w-none landscape-phone:max-h-[calc(100dvh-1rem)]">
          <div className="flex items-center justify-between">
            <GlassDialogTitle>背包</GlassDialogTitle>
            <GlassDialogClose>关闭</GlassDialogClose>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="形状">
            {SHAPE_KEYS.map((shape) => (
              <GlassButton key={shape} size="lg" aria-pressed={block.shape === shape} className={cn('gap-1.5 !pr-3.5 !pl-1.5', block.shape === shape && ACCENT)} onClick={() => setBlock((b) => ({ ...b, shape }))}>
                <Picture kind={isMaterial(block.kind) ? block.kind : 'wood'} shape={shape} />
                {SHAPES[shape].name}
              </GlassButton>
            ))}
          </div>
          <Things title="材料">
            {MATERIAL_KEYS.map((k) => (
              <Thing key={k} name={nameOf(k)} note={`${shown.own.bag[k] ?? 0}`} isOn={block.kind === k} isLacked={!shown.own.bag[k]} onPick={() => pick(k)} picture={<Picture kind={k} shape={block.shape} />} />
            ))}
          </Things>
          <Things title="零件">
            {PART_KEYS.map((k) => (
              <Thing key={k} name={nameOf(k)} note={bagText(costOf(k))} isOn={block.kind === k} isLacked={!!lackOf(shown.own.bag, costOf(k))} onPick={() => pick(k)} picture={<Picture kind={k} />} />
            ))}
          </Things>
        </GlassDialogContent>
      </GlassDialog>

      <GlassDialog open={isHelpOpen} onOpenChange={setIsHelpOpen}>
        <GlassDialogContent className="w-[min(92vw,400px)]">
          <GlassDialogTitle>操作方式</GlassDialogTitle>
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2.5 text-[15px]">
            {(pad.isShown ? TOUCHES : KEYS).map(([what, how]) => (
              <div key={what} className="contents">
                <dt className="text-muted-foreground">{what}</dt>
                <dd>{how}</dd>
              </div>
            ))}
          </dl>
          <GlassDialogFooter>
            <GlassDialogClose>关闭</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      <GlassDialog open={isWeatherOpen} onOpenChange={setIsWeatherOpen}>
        <GlassDialogContent className="w-[min(92vw,400px)]">
          <GlassDialogTitle>{PLACE.name}</GlassDialogTitle>
          {shown.weather && (
            <p className="text-[28px] leading-9 font-semibold tabular-nums">
              {WEATHERS[shown.weather.kind]} {shown.weather.temperature}°C
            </p>
          )}
          <a href={SOURCE.url} target="_blank" rel="noreferrer" className="text-muted-foreground w-fit text-[13px] underline underline-offset-2">
            {SOURCE.text}
          </a>
          <GlassDialogFooter>
            <GlassDialogClose>关闭</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* (Only the button ends it: nothing pressed in the fight closes it by chance.) */}
      <GlassDialog open={!!fallen} onOpenChange={() => {}}>
        {fallen && play && <Fell fallen={fallen} onRise={() => play.askRise()} />}
      </GlassDialog>

      <GlassDialog open={!!code} onOpenChange={(on) => !on && setCode(null)}>
        {code && play && <CodeStone key={code.id} code={code} play={play} onClose={() => setCode(null)} />}
      </GlassDialog>
    </GameBase>
  )

  function pick(kind: Kind) {
    setBlock((b) => ({ ...b, kind }))
    setTool('build')
    setIsBagOpen(false)
  }
}

const KEYS = [
  ['行走', 'W A S D 或方向键'],
  ['跳跃', '空格'],
  ['挖或放置', '鼠标左键，右键使用另一种'],
  ['切换挖和放置', 'Q，或 1 和 2'],
  ['背包', 'E'],
  ['炸弹', 'B'],
  ['缩放', '鼠标滚轮'],
  ['代码碑', '点按'],
] as const
const TOUCHES = [
  ['行走', '左下角摇杆'],
  ['挖或放置', '点按或按住画面'],
  ['缩放', '双指张开或捏合'],
  ['代码碑', '点按'],
] as const

function State({ icon, label, isUpright, iconRef, className, children }: { icon: typeof BombIcon; label: string; isUpright: boolean; iconRef?: Ref<HTMLSpanElement>; className?: string; children: ReactNode }) {
  return (
    <span className={cn('flex items-center', isUpright ? 'gap-1' : 'flex-col gap-0.5', className)} aria-label={label}>
      <span ref={iconRef}>
        <HugeiconsIcon icon={icon} className="size-4" />
      </span>
      {children}
    </span>
  )
}

function Things({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="grid grid-cols-2 gap-2 sm:grid-cols-3 landscape-phone:grid-cols-3">
      {children}
    </div>
  )
}

function Thing({ name, note, isOn, isLacked, picture, onPick }: { name: string; note: string; isOn: boolean; isLacked: boolean; picture: ReactNode; onPick: () => void }) {
  return (
    <GlassButton size="lg" aria-pressed={isOn} disabled={isLacked} className={cn('min-w-0 justify-start gap-1.5 !pr-3 !pl-1.5', isOn && ACCENT)} onClick={onPick}>
      {picture}
      <span className="flex min-w-0 flex-col items-start leading-tight">
        <span>{name}</span>
        <span className="max-w-full truncate text-[12px] font-normal tabular-nums opacity-70">{note}</span>
      </span>
    </GlassButton>
  )
}

const spanText = (s: number) => {
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60]
  return h ? `${h} 小时 ${m} 分` : m ? `${m} 分 ${s % 60} 秒` : `${s} 秒`
}
/** So long after it comes up its button is dead (ms): a key or a tap of the fight's is not taken for it. */
const FELL_DEAD_MS = 500

/** A life ended: how, and what it came to. */
function Fell({ fallen: { id, cause, life }, onRise }: { fallen: Fallen; onRise: () => void }) {
  const [isReady, setIsReady] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setIsReady(true), FELL_DEAD_MS)
    return () => clearTimeout(t)
  }, [])
  const rows = [
    ['存活', spanText(life.s)],
    ['挖掘', life.dug],
    ['放置', life.put],
    ['击倒', life.felled],
  ] as const
  return (
    <GlassDialogContent className="w-[min(92vw,400px)]">
      <div>
        <GlassDialogTitle className="text-[28px] leading-9 font-semibold">您已倒下</GlassDialogTitle>
        <GlassDialogDescription>{causeText(cause, id)}</GlassDialogDescription>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 landscape-phone:grid-cols-4">
        {rows.map(([what, n]) => (
          <div key={what}>
            <dt className="text-muted-foreground text-[13px]">{what}</dt>
            <dd className="text-[20px] leading-7 font-semibold whitespace-nowrap tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      <GlassDialogFooter>
        <GlassButton size="lg" material="tinted" className={cn('w-full', ACCENT)} disabled={!isReady} onClick={onRise}>
          重生
        </GlassButton>
      </GlassDialogFooter>
    </GlassDialogContent>
  )
}

/** Code written and not yet run, by its stone: kept while the page is, over the code it was written from. */
const drafts = new Map<string, { from: string; text: string }>()
const BUSY_MS = 3000
const EXAMPLE_OPTIONS = (Object.keys(EXAMPLES) as Example[]).map((k) => ({ value: k, label: EXAMPLES[k].name }))

function CodeStone({ code, play, onClose }: { code: Opened; play: Play; onClose: () => void }) {
  const draft = drafts.get(code.id)
  const [text, setText] = useState(draft && draft.from === code.code ? draft.text : code.code)
  const [isBusy, setIsBusy] = useState(false)
  // (Until the answer to what was asked comes, the error or stopped; or, too far away by then, none.)
  useEffect(() => setIsBusy(false), [code])
  useEffect(() => {
    if (!isBusy) return
    const t = setTimeout(() => setIsBusy(false), BUSY_MS)
    return () => clearTimeout(t)
  }, [isBusy])
  const write = (next: string) => {
    setText(next.slice(0, CODE_MAX))
    drafts.set(code.id, { from: code.code, text: next.slice(0, CODE_MAX) })
  }
  const example = EXAMPLE_OPTIONS.find((o) => EXAMPLES[o.value].code === text)?.value ?? null
  return (
    <GlassDialogContent className="flex w-[min(94vw,720px)] flex-col sm:max-w-none">
      <div>
        <GlassDialogTitle>代码碑</GlassDialogTitle>
        <GlassDialogDescription>
          {code.owner}，{code.isOn ? '运行中' : '已停止'}
        </GlassDialogDescription>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <GlassSelect label="" className="min-w-28 flex-1 [&_[data-slot=select-trigger]]:h-12" placeholder="示例" options={EXAMPLE_OPTIONS} value={example as string} onValueChange={(v) => void (v && write(EXAMPLES[v as Example].code))} />
        <GlassButton
          size="lg"
          onClick={() =>
            void navigator.clipboard.writeText(GUIDE).then(
              () => notify('已复制'),
              () => notify('无法写入剪贴板'),
            )
          }
        >
          复制给 AI
        </GlassButton>
        <GlassButton
          size="lg"
          onClick={() =>
            void navigator.clipboard.readText().then(
              (t) => write(t.replace(/^\s*```\w*\n([\s\S]*?)```\s*$/, '$1')),
              () => notify('无法读取剪贴板'),
            )
          }
        >
          粘贴
        </GlassButton>
      </div>
      <GlassTextarea
        aria-label="代码"
        value={text}
        onValueChange={write}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        wrap="off"
        className="h-[38dvh] min-h-24 overflow-auto font-mono leading-6 whitespace-pre landscape-phone:h-[34dvh]"
      />
      {(code.error || code.log.length > 0) && (
        <div className="max-h-24 shrink-0 overflow-y-auto font-mono text-[13px] leading-5 whitespace-pre-wrap">
          {code.error && <p className="text-destructive">{code.error}</p>}
          {code.log.map((line, i) => (
            <p key={i} className="text-muted-foreground">
              {line}
            </p>
          ))}
        </div>
      )}
      <GlassDialogFooter className="flex-row flex-wrap justify-end gap-2">
        <GlassButton
          className="text-destructive mr-auto"
          onClick={() => {
            play.raze(code.id)
            onClose()
          }}
        >
          拆除
        </GlassButton>
        <GlassDialogClose>关闭</GlassDialogClose>
        <GlassButton disabled={!code.isOn || isBusy} onClick={() => (setIsBusy(true), play.stop(code.id))}>
          停止
        </GlassButton>
        <GlassButton material="tinted" className={ACCENT} disabled={isBusy || !text.trim()} onClick={() => (setIsBusy(true), play.run(code.id, text))}>
          运行
        </GlassButton>
      </GlassDialogFooter>
    </GlassDialogContent>
  )
}
