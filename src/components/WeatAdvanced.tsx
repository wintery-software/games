import { useEffect, useState } from 'react'
import { cn } from 'cn'

import { GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle, Switch } from '@/components/kit'
import { fpsNow } from '@/components/reportFacts'
import { useSettings } from '@/components/useSettings'
import { MapSources } from '@/components/WeatSources'
import type { Play } from '@/weat/play'

// Weat's advanced settings, a dialog opened from the settings menu, and what its 显示 group puts on the screen: the
// frame rate and the latency, small, in the corner. The map's credits are in it too.

/** How often the figures are new (ms). */
const READ_EVERY_MS = 1000

const DISPLAY = [
  { key: 'isFpsShown', name: '帧率' },
  { key: 'isLatencyShown', name: '延迟' },
] as const

export function AdvancedSettings() {
  const [settings, change] = useSettings()
  return (
    <GlassDialogContent className="w-[min(92vw,400px)]">
      <GlassDialogTitle>高级设置</GlassDialogTitle>
      <div role="group" aria-labelledby="weat-advanced-display">
        <h3 id="weat-advanced-display" className="text-muted-foreground text-[13px] font-medium">
          显示
        </h3>
        {DISPLAY.map(({ key, name }) => (
          <label key={key} className="flex h-12 items-center justify-between text-[15px]">
            {name}
            <Switch label={name} checked={settings[key]} onChange={(v) => change({ [key]: v })} />
          </label>
        ))}
      </div>
      <div role="group" aria-labelledby="weat-advanced-map" className="flex flex-col gap-2">
        <h3 id="weat-advanced-map" className="text-muted-foreground text-[13px] font-medium">
          地图数据
        </h3>
        <MapSources />
      </div>
      <GlassDialogFooter>
        <GlassDialogClose>关闭</GlassDialogClose>
      </GlassDialogFooter>
    </GlassDialogContent>
  )
}

/** The figures the player has asked to see; none asked for, nothing. */
export function Readings({ play, className }: { play: Play; className?: string }) {
  const [{ isFpsShown, isLatencyShown }] = useSettings()
  const [now, setNow] = useState<{ fps: number | null; latencyMs: number | null }>({ fps: null, latencyMs: null })
  const isShown = isFpsShown || isLatencyShown
  useEffect(() => {
    if (!isShown) return
    const read = () => {
      setNow({ fps: fpsNow(), latencyMs: play.latencyMs })
      if (isLatencyShown) play.ping()
    }
    read()
    const timer = setInterval(read, READ_EVERY_MS)
    return () => clearInterval(timer)
  }, [play, isShown, isLatencyShown])
  if (!isShown) return null
  return (
    <div className={cn('pointer-events-none', className)}>
      <div className="flex flex-col rounded-lg bg-slate-950/60 px-1.5 py-1 text-right text-[11px] leading-4 font-medium whitespace-nowrap text-white tabular-nums">
        {isFpsShown && <span aria-label="帧率">{figure(now.fps)} FPS</span>}
        {isLatencyShown && <span aria-label="延迟">{figure(now.latencyMs)} ms</span>}
      </div>
    </div>
  )
}

const figure = (v: number | null) => (v === null ? '–' : Math.round(v))
