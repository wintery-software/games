import { type ReactNode, useEffect, useState } from 'react'
import { BookOpen01Icon, ComputerIcon, GameController03Icon, MapsIcon } from '@hugeicons/core-free-icons'
import { cn } from 'cn'

import { fpsNow } from '@/components/reportFacts'
import type { SettingsSection } from '@/components/SettingsPanel'
import { SettingsSwitch } from '@/components/SettingsRows'
import { useSettings } from '@/components/useSettings'
import { MapSources } from '@/components/WeatSources'
import type { Play } from '@/weat/play'

// Weat's own settings (GameBase shows them in its panel), and what 显示 puts on the screen: the frame rate and the latency,
// small, in the corner.

/** How often the figures are new (ms). */
const READ_EVERY_MS = 1000

const DISPLAY = [
  { key: 'isFpsShown', name: '帧率' },
  { key: 'isLatencyShown', name: '延迟' },
] as const

/** Weat's own settings, by kind. `pad`: how the pad's ways are held, where there is a pad; `lessons`: how it is played. */
export const weatSettings = ({ pad, lessons }: { pad?: ReactNode; lessons: ReactNode }): SettingsSection[] => [
  { key: 'display', name: '显示', icon: ComputerIcon, content: <Display /> },
  {
    key: 'control',
    name: '控制',
    icon: GameController03Icon,
    content: (
      <div>
        {pad}
        <Climbing />
      </div>
    ),
  },
  { key: 'lessons', name: '操作方式', icon: BookOpen01Icon, content: lessons },
  { key: 'map', name: '地图', icon: MapsIcon, content: <MapSources /> },
]

function Display() {
  const [settings, change] = useSettings()
  return (
    <div>
      {DISPLAY.map(({ key, name }) => (
        <SettingsSwitch key={key} name={name} isOn={settings[key]} onChange={(v) => change({ [key]: v })} />
      ))}
    </div>
  )
}
function Climbing() {
  const [settings, change] = useSettings()
  return <SettingsSwitch name="自动攀爬" isOn={settings.autoJump} onChange={(autoJump) => change({ autoJump })} />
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
