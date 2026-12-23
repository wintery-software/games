import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, RotateCcw, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PACE_MAX } from '@/weat/day'
import { altitudeOf } from '@/weat/geo'
import { SIZE } from '@/weat/grid'
import { namesAt } from '@/weat/places'
import type { Play } from '@/weat/play'
import { WEATHER_KEYS, WEATHERS, type WeatherKind } from '@/weat/weather'

// Weat's own part of the dev panel (DevPanel.tsx), in shadcn/ui as the rest of it: where the player is and what the
// picture takes, the hour and the weather looked at (on this page alone), the map to go anywhere by, and what the
// player can do (which only a dev machine's server hears).

/** How often what it shows is read (ms). */
const READ_EVERY_MS = 250

type State = NonNullable<ReturnType<Play['state']>>

const DAY_MINUTES = 24 * 60
const clockText = (minutes: number) => [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':')

export default function WeatDev({ play }: { play: Play }) {
  const [state, setState] = useState<State | null>(() => play.state())
  const read = () => setState(play.state())
  useEffect(() => {
    const timer = setInterval(read, READ_EVERY_MS)
    return () => clearInterval(timer)
  }, [play])
  if (!state) return null

  /** Does it, and shows at once what came of it. */
  const act = (what: () => void) => {
    what()
    read()
  }
  const { at, isSafe, speed } = state
  return (
    <>
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">状态</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <Fact name="坐标">{[at.x, at.y, at.z].map((v) => v.toFixed(1)).join(' ')}</Fact>
          <Fact name="经纬度">
            {at.lat.toFixed(6)} {at.lon.toFixed(6)}
          </Fact>
          <Fact name="三角形">{state.triangles.toLocaleString('zh-CN')}</Fact>
          <Fact name="绘制调用">{state.calls}</Fact>
          <Fact name="已绘制区块">{state.squares}</Fact>
        </dl>
      </section>
      <Separator />
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">
          时间与天气 <span className="font-normal text-muted-foreground">仅本页</span>
        </h2>
        <Row name="时间" id="weat-dev-clock" isOwn={state.isClockKept} value={clockText(state.clock)}>
          <Slider id="weat-dev-clock" min={0} max={DAY_MINUTES - 1} step={1} value={[state.clock]} onValueChange={(v) => act(() => (play.clock = first(v)))} />
        </Row>
        <Row name="天气" isOwn={state.isWeatherTried}>
          <ToggleGroup aria-label="天气" variant="outline" size="sm" className="flex-wrap" value={state.weather ? [state.weather] : []} onValueChange={([k]) => act(() => play.tryWeather((k as WeatherKind | undefined) ?? null))}>
            {WEATHER_KEYS.map((k) => (
              <ToggleGroupItem key={k} value={k}>
                {WEATHERS[k]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Row>
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          disabled={!state.isClockKept && !state.isWeatherTried}
          onClick={() =>
            act(() => {
              play.clock = null
              play.tryWeather(null)
            })
          }
        >
          恢复当前时间与天气
        </Button>
      </section>
      <Separator />
      <MapSection {...{ play, state, act }} />
      <Separator />
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">角色</h2>
        <Choice name="无限血量" id="weat-dev-safe" isOn={isSafe} onChange={(on) => act(() => play.ask({ do: 'be', isSafe: on, speed }))} />
        <Choice name="无限体力" id="weat-dev-tireless" isOn={state.isTireless} onChange={(on) => act(() => play.setTireless(on))} />
        <Row name="移动速度" id="weat-dev-speed" isOwn={speed !== 1} onBack={() => act(() => play.ask({ do: 'be', isSafe, speed: 1 }))} value={`${speed} 倍`}>
          <Slider id="weat-dev-speed" min={1} max={PACE_MAX} step={1} value={[speed]} onValueChange={(v) => act(() => play.ask({ do: 'be', isSafe, speed: first(v) }))} />
        </Row>
        <Button variant="secondary" size="sm" className="self-start" onClick={() => play.ask({ do: 'fill' })}>
          补满材料与炸弹
        </Button>
      </section>
    </>
  )
}

const first = (v: number | readonly number[]) => (typeof v === 'number' ? v : v[0])

/** A number, or (`isWords`) a name. */
function Fact({ name, isWords, children }: { name: string; isWords?: boolean; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{name}</dt>
      <dd className={`text-right select-text ${isWords ? '' : 'font-mono'}`}>{children}</dd>
    </>
  )
}

function Choice({ name, id, isOn, onChange }: { name: string; id: string; isOn: boolean; onChange: (isOn: boolean) => void }) {
  return (
    <div className="flex items-center justify-between">
      <Label htmlFor={id} className={isOn ? 'text-primary' : 'font-normal'}>
        {name}
      </Label>
      <Switch id={id} checked={isOn} onCheckedChange={onChange} />
    </div>
  )
}

/** A thing to set, as the panel's settings are: its name, what it is now, and the way back, if it has its own, once it is not as it would be. */
function Row({ name, id, isOwn, onBack, value, children }: { name: string; id?: string; isOwn: boolean; onBack?: () => void; value?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-6 items-center justify-between">
        <Label htmlFor={id} className={isOwn ? 'text-primary' : 'font-normal'}>
          {name}
        </Label>
        <span className="flex items-center gap-1 tabular-nums">
          {isOwn && onBack && (
            <Button variant="ghost" size="icon-xs" aria-label={`恢复${name}`} onClick={onBack}>
              <RotateCcw />
            </Button>
          )}
          {value}
        </span>
      </div>
      {children}
    </div>
  )
}

/** Two taps so near each other, in time (ms) and place (px), are one double tap. */
const DOUBLE_TAP_MS = 350
const DOUBLE_TAP_PX = 24

/** The land from above: a tap tells of the place, two go there. */
function MapSection({ play, state, act }: { play: Play; state: State; act: (what: () => void) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [place, setPlace] = useState<{ x: number; z: number } | null>(null)
  const tapped = useRef({ at: -Infinity, x: 0, y: 0 })
  const land = play.whole
  useEffect(() => {
    canvas.current!.getContext('2d')!.drawImage(play.mapCanvas, 0, 0)
  }, [play, play.map.version])
  const go = (to: { x: number; z: number }) => act(() => play.ask({ do: 'go', ...to }))
  const dot = (key: string, at: { x: number; z: number }, className: string) => (
    <span key={key} className={`pointer-events-none absolute size-2.5 -translate-1/2 rounded-full border-2 border-white ${className}`} style={{ left: `${(at.x / SIZE) * 100}%`, top: `${(at.z / SIZE) * 100}%` }} />
  )
  return (
    <section className="flex flex-col gap-3">
      <div className="flex h-7 items-center justify-between">
        <h2 className="font-medium">地图</h2>
        {state.look ? (
          <Button variant="secondary" size="sm" onClick={() => act(() => (play.look = null))}>
            回到角色
          </Button>
        ) : (
          <Button variant="secondary" size="sm" disabled={!land} onClick={() => land && go({ x: land.birthplace.x + 0.5, z: land.birthplace.z + 0.5 })}>
            前往出生点
          </Button>
        )}
      </div>
      <div
        className="relative aspect-square w-full cursor-crosshair overflow-hidden rounded-lg bg-muted"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const [x, z] = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height].map((k) => Math.min(SIZE - 1, Math.max(0, k * SIZE)))
          const was = tapped.current
          const isDouble = e.timeStamp - was.at < DOUBLE_TAP_MS && Math.hypot(e.clientX - was.x, e.clientY - was.y) < DOUBLE_TAP_PX
          tapped.current = { at: isDouble ? -Infinity : e.timeStamp, x: e.clientX, y: e.clientY }
          setPlace({ x, z })
          if (isDouble) go({ x, z })
        }}
      >
        <canvas ref={canvas} width={SIZE} height={SIZE} className="size-full" />
        {state.others.map((p) => dot(p.id, p, 'bg-slate-500'))}
        {state.look && dot('look', state.look, 'bg-amber-500')}
        {dot('me', state.at, 'bg-sky-500')}
        {place && dot('place', place, 'bg-red-500')}
      </div>
      {place && (
        <>
          <PlaceFacts play={play} {...place} />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => go(place)}>
              传送
            </Button>
            <Button variant="secondary" size="sm" onClick={() => act(() => (play.look = place))}>
              查看
            </Button>
          </div>
        </>
      )}
    </section>
  )
}

/** What is known of a place on the map. */
function PlaceFacts({ play, x, z }: { play: Play; x: number; z: number }) {
  const { lat, lon, y, top, chunk, isDrawn, isLoaded, isChanged, isKnown, ...cell } = play.placeAt(x, z)
  const { area, street } = useMemo(() => namesAt(cell.x + 0.5, cell.z + 0.5), [cell.x, cell.z])
  return (
    <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1">
      {area && <Fact name="地点" isWords>{area}</Fact>}
      {street && <Fact name="道路" isWords>{street}</Fact>}
      <CopyFact name="经纬度" text={`${lat.toFixed(6)}, ${lon.toFixed(6)}`} />
      <CopyFact name="格子" text={`${cell.x}, ${isKnown ? y : '?'}, ${cell.z}`} />
      {isKnown && <Fact name="海拔">{altitudeOf(y).toFixed(1)} m</Fact>}
      {isKnown && top && <Fact name="最上方" isWords>{top}</Fact>}
      <Fact name="区块">
        {chunk}{' '}
        <span className="font-sans">
          {isDrawn ? '已绘制' : isLoaded ? '已加载' : '未加载'}
          {isChanged && '，有改动'}
        </span>
      </Fact>
    </dl>
  )
}

/** The same, to copy: by a tap on it. */
function CopyFact({ name, text }: { name: string; text: string }) {
  const [copied, setCopied] = useState<{ text: string; isDone: boolean } | null>(null)
  const Icon = copied?.text !== text ? Copy : copied.isDone ? Check : X
  return (
    <>
      <dt className="text-muted-foreground">{name}</dt>
      <dd className="flex justify-end">
        <Button
          variant="ghost"
          size="xs"
          className="-mr-2 font-mono"
          aria-label={`复制${name}`}
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => setCopied({ text, isDone: true }),
              () => setCopied({ text, isDone: false }),
            )
          }
        >
          {text}
          <Icon />
        </Button>
      </dd>
    </>
  )
}
