import { type ReactNode, useEffect, useState } from 'react'
import { ComputerIcon, GameController03Icon, MapsIcon, PlayCircleIcon, UserMultipleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { fpsNow } from '@/components/reportFacts'
import type { SettingsSection } from '@/components/SettingsPanel'
import { SettingsSwitch } from '@/components/SettingsRows'
import { useSettings } from '@/components/useSettings'
import { MapSources } from '@/components/WeatSources'
import type { Play } from '@/weat/play'
import { LABEL } from '@/weat/style'

// Weat's own settings (GameBase shows them in its panel), and the corner of the screen: how many are in the world, and what
// 显示 puts there, the frame rate and the latency.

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
  { key: 'lessons', name: '操作方式', icon: PlayCircleIcon, content: lessons },
  { key: 'map', name: '地图数据', icon: MapsIcon, content: <MapSources /> },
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

/** What the corner tells of the world, not of the player: how many are in it (`count`; null: not to be told now), and the figures the player has asked to see. */
export function Readings({ play, count, className }: { play: Play; count: number | null; className?: string }) {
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
  if (!isShown && count === null) return null
  return (
    <div className={cn('pointer-events-none', className)}>
      <div className={cn(LABEL, 'flex flex-col text-right')}>
        {count !== null && (
          <span aria-label="在线人数" className="flex items-center justify-end gap-1">
            <HugeiconsIcon icon={UserMultipleIcon} className="size-3.5" />
            {count}
          </span>
        )}
        {isFpsShown && <span aria-label="帧率">{figure(now.fps)} FPS</span>}
        {isLatencyShown && <span aria-label="延迟">{figure(now.latencyMs)} ms</span>}
      </div>
    </div>
  )
}

const figure = (v: number | null) => (v === null ? '–' : Math.round(v))
