import { type ReactNode, useCallback, useEffect, useMemo, useRef } from 'react'
import { cn } from 'cn'
import { ExternalLink, X } from 'lucide-react'

import { putInAddress, useInAddress } from '@/components/address'
import { colourOf } from '@/components/colours'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Part, Tells } from '@/components/WeatAdminParts'
import { bytesText, countText } from '@/components/WeatAdminPerformanceChart'
import { Events, partName } from '@/components/WeatAdminPerformanceEvents'
import { type Frame, LandCredits, LandView, namer, paintGround, paintRoads, type View, wholeLand } from '@/components/WeatAdminLandView'
import { cityOf } from '@/weat/cities'
import { toLatLon } from '@/weat/geo'
import { LAND_PARTS, PART_SIZE, partAt } from '@/weat/grid'
import { LAND_URLS } from '@/weat/land'
import FACTS from '@/weat/landFacts.json'
import type { Counts, PartNow, Performance } from '@/weat/performance'
import { levelsOf, type Rises, zoneAt, type ZoneId, zoneOf } from '@/weat/zones'

// The parts of Weat's land on its admin page (WeatAdminPerformance.tsx), each where it lies on the earth, over a photograph from the
// air: which of them the server has loaded, and how many play there. One pressed tells all that is known of it.

/** The part looked at, in the address by its corner: numbers may change, where it lies does not. */
const PART = 'part'
export function usePart(): [number | null, (part: number | null) => void] {
  const asked = useInAddress(PART)
  const part = LAND_PARTS.findIndex((p) => p.join() === asked)
  return [part < 0 ? null : part, useCallback((to) => putInAddress(PART, to === null ? null : LAND_PARTS[to].join()), [])]
}

/** One chosen fills so much of the picture. */
const FILLS = 0.6
const HALF = PART_SIZE / 2
const BADGE_R_PX = 11
/** So clear is what a part is filled with: loaded, or not; and once it fills all there is to see, as the photograph is looked at. */
const [HERE_K, ELSE_K, NEAR_K] = [0.42, 0.38, 0.1]
const GAP_PX = 1

function paintParts({ g, view, w, h, at, plain, ground }: Frame, parts: readonly PartNow[], part: number | null) {
  const near = Math.min(1, Math.max(0, ((PART_SIZE * view.scale) / Math.min(w, h) - 0.5) / 0.4))
  const square = ({ x, z }: PartNow, by: number) => {
    const d = by / view.scale
    g.beginPath()
    for (const [u, v] of [[d, d], [PART_SIZE - d, d], [PART_SIZE - d, PART_SIZE - d], [d, PART_SIZE - d]]) g.lineTo(...at(x + u, z + v))
    g.closePath()
  }
  g.lineJoin = 'round'
  // (Those loaded last: their edges lie over the others'.)
  for (const p of parts.toSorted((a, b) => +a.isHere - +b.isHere)) {
    square(p, p.isHere ? GAP_PX : 0)
    const k = p.isHere ? HERE_K : ELSE_K
    g.globalAlpha = k + (Math.min(k, p.isHere ? NEAR_K : 0) - k) * near
    g.fillStyle = p.isHere ? colourOf('chosen') : ground
    g.fill()
    g.globalAlpha = p.isHere ? 1 : 0.5
    g.lineWidth = p.isHere ? 2 : 1
    g.strokeStyle = p.isHere ? colourOf('chosen') : plain
    g.stroke()
    g.globalAlpha = 1
  }
  if (part === null) return
  square(parts[part], 0)
  g.lineWidth = 6
  g.strokeStyle = ground
  g.stroke()
  g.lineWidth = 3
  g.strokeStyle = plain
  g.stroke()
}
/** How many play on each. */
function paintPlayers({ g, font }: Frame, at: readonly { x: number; y: number; n: number }[]) {
  g.font = `700 12px ${font}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (const { x, y, n } of at) {
    g.beginPath()
    g.arc(x, y, BADGE_R_PX, 0, 2 * Math.PI)
    g.fillStyle = colourOf('chosen')
    g.fill()
    g.lineWidth = 2
    g.strokeStyle = colourOf('chosen-foreground')
    g.stroke()
    g.fillStyle = colourOf('chosen-foreground')
    g.fillText(`${n}`, x, y + 0.5)
  }
}

export function LandNow({ now, part, onPart }: { now: Performance; part: number | null; onPart: (part: number | null) => void }) {
  const { parts, counts } = now
  const card = useRef<HTMLDivElement>(null)
  const names = useMemo(namer, [])
  const paint = useCallback(
    (f: Frame) => {
      paintGround(f, '2024')
      paintRoads(f)
      paintParts(f, parts, part)
      const played = parts.filter((p) => p.players).map((p) => {
        const [x, y] = f.at(p.x + HALF, p.z + HALF)
        return { x, y, n: p.players }
      })
      names(f, played.map(({ x, y }) => ({ x, y, r: BADGE_R_PX })))
      paintPlayers(f, played)
    },
    [parts, part, names],
  )
  const goal = useCallback((w: number, h: number): View => (part === null ? wholeLand(w, h) : { x: LAND_PARTS[part][0] + HALF, z: LAND_PARTS[part][1] + HALF, scale: (Math.min(w, h) * FILLS) / PART_SIZE / Math.SQRT2 }), [part])
  // (Its facts are under the map on a phone, and the map may be far up from what led to it.)
  useEffect(() => {
    if (part !== null) card.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [part])
  return (
    <div ref={card} className="scroll-mt-4">
      <Part
        name="地图块"
        action={
          <span className="text-sm text-muted-foreground tabular-nums">
            已载入 {parts.filter((p) => p.isHere).length} / {parts.length}
          </span>
        }
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-6 landscape-phone:grid-cols-[minmax(0,1fr)_17rem]">
          <LandView
            {...{ paint, goal }}
            label="地图块"
            className="h-[50dvh] rounded-xl ring-1 ring-border lg:h-[36rem] xl:h-[38rem] landscape-phone:h-[calc(100dvh-8rem)]"
            pressAt={(x, z) => {
              const at = partAt(x, z)
              const to = at < 0 || at === part ? null : at
              return to === part ? null : () => onPart(to)
            }}
          >
            <LandCredits layer="2024" />
          </LandView>
          {part === null ? (
            <div className="flex flex-col gap-2">
              <CountsTold counts={counts} />
              <Tells name="世界存储">{bytesText(now.size)}</Tells>
            </div>
          ) : (
            <PartFacts key={part} {...{ now, part }} onClose={() => onPart(null)} />
          )}
        </div>
      </Part>
    </div>
  )
}

const CountsTold = ({ counts }: { counts: Counts }) => (
  <>
    <Tells name="展开的方格">{countText(counts.squares)}</Tells>
    <Tells name="智械">{countText(counts.robots)}</Tells>
    <Tells name="车辆">{countText(counts.cars)}</Tells>
    <Tells name="地面物品">{countText(counts.lying)}</Tells>
  </>
)

type Facts = { file: string; bytes: number; madeAt: string; buildings: number; corrected: number; roadsKm: number; roads: string[]; osmOn: string; photoOn: string[]; lidarIn: number }
/** What is told of a part's file (scripts/weat-map.py, `facts`); null: it has been made anew since, and that is not told yet. */
function factsOf(part: number): Facts | null {
  const facts = (FACTS as Record<string, Facts>)[LAND_PARTS[part].join()]
  return facts && LAND_URLS[part] === `/weat/${facts.file}` ? facts : null
}
/** A part is looked at so often for whose zone it is (m), and one with less of it than so many of those looks is not told. */
const LOOK_EVERY = 64
const LOOKS_LEAST = 3
function zonesIn([x0, z0]: readonly [number, number]): ZoneId[] {
  const looks = new Map<ZoneId, number>()
  for (let x = LOOK_EVERY / 2; x < PART_SIZE; x += LOOK_EVERY)
    for (let z = LOOK_EVERY / 2; z < PART_SIZE; z += LOOK_EVERY) {
      const id = zoneAt(x0 + x, z0 + z)
      if (id) looks.set(id, (looks.get(id) ?? 0) + 1)
    }
  return [...looks].filter(([, n]) => n >= LOOKS_LEAST).sort(([, a], [, b]) => b - a).map(([id]) => id)
}
const levelsText = (id: ZoneId, rises: Rises) => {
  const { from, to } = levelsOf(id, rises)
  return `${from}–${to} 级`
}

const madeText = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const range = (of: readonly number[]) => `${Math.min(...of).toFixed(4)} – ${Math.max(...of).toFixed(4)}`

const Group = ({ name, children }: { name: string; children: ReactNode }) => (
  <section className="flex flex-col gap-2 border-t pt-3">
    <h3 className="text-sm font-medium">{name}</h3>
    {children}
  </section>
)

function PartFacts({ now, part, onClose }: { now: Performance; part: number; onClose: () => void }) {
  const is = now.parts[part]
  const facts = factsOf(part)
  const corner = LAND_PARTS[part]
  const [x, z] = corner
  const zones = useMemo(() => zonesIn(corner), [corner])
  const city = useMemo(() => cityOf(x + HALF, z + HALF), [x, z])
  const ends = [0, PART_SIZE].flatMap((a) => [0, PART_SIZE].map((b) => toLatLon(x + a, z + b)))
  const middle = toLatLon(x + HALF, z + HALF)
  const events = now.events.filter((e) => e.parts?.includes(part))
  return (
    <div className="flex flex-col gap-3 lg:max-h-[36rem] xl:max-h-[38rem] lg:overflow-y-auto lg:pr-1">
      <div className="flex items-center gap-2">
        <h2 className="font-semibold tabular-nums">{partName(part)}</h2>
        <Badge variant="outline">
          <span aria-hidden className={cn('size-1.5 rounded-full', is.isHere ? 'bg-chosen' : 'bg-muted-foreground')} />
          {is.isHere ? '已载入' : '未载入'}
        </Badge>
        <Button variant="ghost" size="icon-sm" aria-label="关闭" className="ml-auto" onClick={onClose}>
          <X />
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        <Tells name="玩家">{countText(is.players)}</Tells>
        <CountsTold counts={is} />
      </div>
      <Group name="位置">
        {city && <Tells name="城市">{city}</Tells>}
        {facts && facts.roads.length > 0 && (
          <Tells name="主要道路">
            <span className="flex flex-col items-end">
              {facts.roads.map((r) => (
                <span key={r}>{r}</span>
              ))}
            </span>
          </Tells>
        )}
        <Tells name="纬度">
          <span className="tabular-nums">{range(ends.map((e) => e.lat))}</span>
        </Tells>
        <Tells name="经度">
          <span className="tabular-nums">{range(ends.map((e) => e.lon))}</span>
        </Tells>
        <Tells name="游戏坐标">
          <code className="font-mono text-xs">
            x {x}…{x + PART_SIZE}, z {z}…{z + PART_SIZE}
          </code>
        </Tells>
        <Button variant="outline" size="sm" nativeButton={false} render={<a href={`https://www.google.com/maps/@${middle.lat.toFixed(6)},${middle.lon.toFixed(6)},1600m/data=!3m1!1e3`} target="_blank" rel="noreferrer" />}>
          在 Google 地图中查看
          <ExternalLink data-icon="inline-end" />
        </Button>
      </Group>
      <Group name="区域智械等级">
        {zones.map((id) => (
          <Tells key={id} name={zoneOf(id).name}>
            <span className="tabular-nums">{levelsText(id, now.rises)}</span>
          </Tells>
        ))}
      </Group>
      <Group name="地图数据">
        <Tells name="文件">
          <code className="font-mono text-xs">{LAND_URLS[part].replace('/weat/', '')}</code>
        </Tells>
        {facts && (
          <>
            <Tells name="大小">{bytesText(facts.bytes)}</Tells>
            <Tells name="生成时间">
              <span className="tabular-nums">{madeText.format(new Date(facts.madeAt))}</span>
            </Tells>
            <Tells name="建筑">{countText(facts.buildings)}</Tells>
            <Tells name="已更正的建筑">{countText(facts.corrected)}</Tells>
            <Tells name="道路里程">{facts.roadsKm} km</Tells>
          </>
        )}
      </Group>
      {facts && (
        <Group name="数据来源">
          <Tells name="OpenStreetMap">
            <span className="tabular-nums">{facts.osmOn}</span>
          </Tells>
          <Tells name="USDA NAIP 航拍">
            <span className="flex flex-col items-end tabular-nums">
              {facts.photoOn.map((day) => (
                <span key={day}>{day}</span>
              ))}
            </span>
          </Tells>
          <Tells name="USGS 激光测高">
            <span className="tabular-nums">{facts.lidarIn}</span>
          </Tells>
        </Group>
      )}
      <Group name="停顿与错误">
        <Events list="part-events" by={`${part}`} events={events} />
      </Group>
    </div>
  )
}
