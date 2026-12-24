import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, RotateCcw, X } from 'lucide-react'

import { colourOf } from '@/components/colours'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { type Place, useMapSheet } from '@/components/useWeatMap'
import { MapButtons } from '@/components/WeatMap'
import { t } from '@/i18n'
import { levelMost } from '@/weat/attributes'
import { BIKE_KINDS } from '@/weat/bikes'
import { PACE_MAX, RULES } from '@/weat/day'
import { EFFECT_KINDS, effectOf, type EffectKind } from '@/weat/effectKinds'
import { altitudeOf } from '@/weat/geo'
import { nameIfListed } from '@/weat/brands'
import { namesAt } from '@/weat/places'
import type { Play } from '@/weat/play'
import { QUALITIES } from '@/weat/quality'
import { soundState } from '@/weat/sound'
import { effectName, weatherName, bikeName, robotName, taxiName } from '@/weat/say'
import { ROBOT_KINDS } from '@/weat/robots'
import { WEATHER_KEYS, type WeatherKind } from '@/weat/weather'

// Weat's own part of the dev panel (DevPanel.tsx), in shadcn/ui as the rest of it: where the player is and what the
// picture takes, the hour and the weather looked at (on this page alone), the map to go anywhere by, and what the
// player can do (which only a dev machine's server hears).

/** How often what it shows is read (ms). */
const READ_EVERY_MS = 250

type State = NonNullable<ReturnType<Play['state']>>

const DAY_MINUTES = 24 * 60
const clockText = (minutes: number) => [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':')

/** `onRefused`: shows what a new player is told who does not say where they are. */
export default function WeatDev({ play, onRefused }: { play: Play; onRefused: () => void }) {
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
          <SoundFacts />
        </dl>
      </section>
      {/* (In a tab of its own: the game goes on.) */}
      <Button variant="secondary" size="sm" className="self-start" onClick={() => window.open('/weat/admin/', '_blank')}>
        打开管理员后台
        <ExternalLink />
      </Button>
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
                {weatherName(k)}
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
      <Button variant="secondary" size="sm" className="self-start" onClick={onRefused}>
        预览拒绝定位的提示
      </Button>
      <Separator />
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">角色</h2>
        <Choice name="无限血量" id="weat-dev-safe" isOn={isSafe} onChange={(on) => act(() => play.ask({ do: 'be', isSafe: on, speed }))} />
        <Choice name="无限体力" id="weat-dev-tireless" isOn={state.isTireless} onChange={(on) => act(() => play.setTireless(on))} />
        <Choice name="无限子弹" id="weat-dev-rounds" isOn={state.hasEndlessRounds} onChange={(on) => act(() => play.ask({ do: 'be', isSafe, hasEndlessRounds: on, speed }))} />
        <Choice name="无限负重" id="weat-dev-load" isOn={state.hasEndlessLoad} onChange={(on) => act(() => play.ask({ do: 'be', isSafe, hasEndlessLoad: on, speed }))} />
        <Row name="移动速度" id="weat-dev-speed" isOwn={speed !== 1} onBack={() => act(() => play.ask({ do: 'be', isSafe, speed: 1 }))} value={`${speed} 倍`}>
          <Slider id="weat-dev-speed" min={1} max={PACE_MAX} step={1} value={[speed]} onValueChange={(v) => act(() => play.ask({ do: 'be', isSafe, speed: first(v) }))} />
        </Row>
        <Row name="等级" id="weat-dev-level" isOwn={state.level !== 1} onBack={() => act(() => play.ask({ do: 'level', level: 1 }))} value={`${state.level}`}>
          <Slider id="weat-dev-level" min={1} max={levelMost()} step={1} value={[state.level]} onValueChange={(v) => act(() => play.ask({ do: 'level', level: first(v) }))} />
        </Row>
        <Button variant="secondary" size="sm" className="self-start" onClick={() => play.ask({ do: 'fill' })}>
          {RULES.isBuildable ? '补满材料与炸弹' : '补满状态、装备与金币'}
        </Button>
      </section>
      <Separator />
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">增益与减益</h2>
        <ToggleGroup multiple aria-label="增益与减益" variant="outline" size="sm" className="flex-wrap" value={state.effects} onValueChange={(on) => act(() => play.setEffects(on as EffectKind[], EFFECT_TRY_S))}>
          {EFFECT_KINDS.filter((k) => !effectOf(k).isThere).map((k) => (
            <ToggleGroupItem key={k} value={k}>
              {effectName(k)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </section>
      <Separator />
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">前方爆炸</h2>
        <div className="flex flex-wrap gap-2">
          {BLASTS.map(([name, r]) => (
            <Button key={name} variant="secondary" size="sm" onClick={() => play.ask({ do: 'blast', r })}>
              {name}
            </Button>
          ))}
        </div>
      </section>
      {RULES.hasRobots && (
        <>
          <Separator />
          <section className="flex flex-col gap-3">
            <h2 className="font-medium">手中物品的品质</h2>
            <div className="flex flex-wrap gap-2">
              {QUALITIES.map((q) => (
                <Button key={q} variant="secondary" size="sm" onClick={() => play.ask({ do: 'quality', q })}>
                  {t(`weat.quality.${q}`)}
                </Button>
              ))}
            </div>
          </section>
          <Separator />
          <section className="flex flex-col gap-3">
            <h2 className="font-medium">生成智械</h2>
            <div className="flex flex-wrap gap-2">
              {ROBOT_KINDS.map((kind) => (
                <Button key={kind} variant="secondary" size="sm" onClick={() => play.ask({ do: 'robot', kind })}>
                  {robotName(kind)}
                </Button>
              ))}
              <Button variant="secondary" size="sm" onClick={() => play.ask({ do: 'taxi' })}>
                {taxiName('driverless')}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => play.ask({ do: 'taxi', isGolden: true })}>
                {taxiName('twoSeater')}
              </Button>
            </div>
          </section>
          <Separator />
          <section className="flex flex-col gap-3">
            <h2 className="font-medium">放置两轮车辆</h2>
            <div className="flex flex-wrap gap-2">
              {BIKE_KINDS.map((kind) => (
                <Button key={kind} variant="secondary" size="sm" onClick={() => play.ask({ do: 'bike', kind })}>
                  {bikeName(kind)}
                </Button>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  )
}

/** An effect given from here lasts so long (s). */
const EFFECT_TRY_S = 60
/** The explosions to set off, by how far each reaches (m). */
const BLASTS = [['小', 1.6], ['中', 2.7], ['大', 4.5]] as const

const first = (v: number | readonly number[]) => (typeof v === 'number' ? v : v[0])

/** A number, or (`isWords`) a name. */
/** What is heard now, and of what was told last, how many were not, and why. */
function SoundFacts() {
  const { voices, most, loops, cars, kept, told } = soundState()
  const missed = (why: (typeof told)[number]['missed']) => told.filter((one) => one.missed === why).length
  return (
    <>
      <Fact name="单次音效">{`${voices} / ${most}`}</Fact>
      <Fact name="循环音效">{loops}</Fact>
      <Fact name="发声车辆">{cars}</Fact>
      <Fact name="已解码音效">{`${Math.round(kept.bytes / 2 ** 20)} / ${Math.round(kept.most / 2 ** 20)} MB`}</Fact>
      <Fact name="未播放" isWords>{`超出距离 ${missed('far')}，重复 ${missed('same')}，数量已满 ${missed('many')}，缺少文件 ${missed('none')}，过迟 ${missed('late')}`}</Fact>
    </>
  )
}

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
/** How large the map is at first (CSS pixels to a metre): the streets round the player. */
const OPEN_SCALE = 0.6

/** The land from above: dragged and zoomed as the player's is; a tap tells of the place, two go there. */
function MapSection({ play, state, act }: { play: Play; state: State; act: (what: () => void) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [place, setPlace] = useState<Place | null>(null)
  const tapped = useRef({ at: -Infinity, x: 0, y: 0 })
  const land = play.whole
  const go = (to: Place) => act(() => play.ask({ do: 'go', ...to }))
  const { goTo, hears, buttons } = useMapSheet(play, canvas, {
    openScale: OPEN_SCALE,
    marks: [...state.others.map(({ x, z }) => ({ x, z, color: colourOf('map-other') })), ...(state.look ? [{ ...state.look, color: colourOf('map-look') }] : []), ...(place ? [{ ...place, color: colourOf('map-place') }] : [])],
    onTap: (to, x, y, timeMs) => {
      const was = tapped.current
      const isDouble = timeMs - was.at < DOUBLE_TAP_MS && Math.hypot(x - was.x, y - was.y) < DOUBLE_TAP_PX
      tapped.current = { at: isDouble ? -Infinity : timeMs, x, y }
      setPlace(to)
      if (isDouble) go(to)
    },
  })
  const toBirthplace = ({ x, z }: Place) => {
    const to = { x: x + 0.5, z: z + 0.5 }
    go(to)
    goTo(to)
  }
  return (
    <section className="flex flex-col gap-3">
      <div className="flex h-7 items-center justify-between">
        <h2 className="font-medium">地图</h2>
        {state.look ? (
          <Button variant="secondary" size="sm" onClick={() => act(() => (play.look = null))}>
            回到角色
          </Button>
        ) : (
          <Button variant="secondary" size="sm" disabled={!land} onClick={() => land && toBirthplace(land.birthplace)}>
            前往出生点
          </Button>
        )}
      </div>
      {/* (Lower on a phone held sideways, to leave the panel something to be scrolled by.) */}
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-muted landscape-phone:aspect-video">
        <canvas ref={canvas} aria-label="地图" className="block size-full touch-none" {...hears} />
        <MapButtons {...buttons} size="sm" className="right-2 bottom-2" />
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
      {area && <Fact name="地点" isWords>{nameIfListed(area) ?? area}</Fact>}
      {street && <Fact name="道路" isWords>{street}</Fact>}
      <CopyFact name="经纬度" text={`${lat.toFixed(6)}, ${lon.toFixed(6)}`} />
      <CopyFact name="格子" text={`${cell.x}, ${isKnown ? y : '?'}, ${cell.z}`} />
      {isKnown && <Fact name="海拔">{altitudeOf(cell.x, y, cell.z).toFixed(1)} m</Fact>}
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
