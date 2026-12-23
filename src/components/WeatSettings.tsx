import { type ReactNode, useEffect, useState } from 'react'
import { ComputerIcon, GameController03Icon, MapsIcon, PlayCircleIcon, UserMultipleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { fpsNow } from '@/components/reportFacts'
import type { SettingsSection } from '@/components/SettingsPanel'
import { SettingsChoice, SettingsGroup, SettingsSwitch } from '@/components/SettingsRows'
import { useSettings } from '@/components/useSettings'
import { MapSources } from '@/components/WeatSources'
import type { Play } from '@/weat/play'
import type { PictureQuality } from '@/weat/autoPicture'
import { LABEL } from '@/weat/style'

// Weat's own settings (GameBase shows them in its panel), and the corner of the screen: how many are in the world, and what
// 显示 puts there, the frame rate and the latency; and how finely the picture is drawn.

/** How often the figures are new (ms). */
const READ_EVERY_MS = 1000

const DISPLAY = [
  { key: 'isFpsShown', name: '帧率' },
  { key: 'isLatencyShown', name: '延迟' },
] as const
const SHARPNESS = [
  { key: 'low', name: '低' },
  { key: 'medium', name: '中' },
  { key: 'high', name: '高' },
] as const
const SHADOW = [
  { key: 'off', name: '关' },
  { key: 'low', name: '低' },
  { key: 'high', name: '高' },
] as const

/** Weat's own settings, by kind. `picture`: how finely the world is drawn now; `pad`: how the pad's ways are held, where there is a pad; `lessons`: how it is played. */
export const weatSettings = ({ picture, pad, lessons }: { picture: PictureQuality; pad?: ReactNode; lessons: ReactNode }): SettingsSection[] => [
  { key: 'display', name: '显示', icon: ComputerIcon, content: <Display picture={picture} /> },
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

function Display({ picture }: { picture: PictureQuality }) {
  const [settings, change] = useSettings()
  const isAuto = settings.isPictureAuto
  return (
    <div>
      <SettingsGroup name="画质">
        {/* (Taken over, it is as the game had it: nothing changes until something is picked.) */}
        <SettingsSwitch name="自动" isOn={isAuto} onChange={(on) => change(on ? { isPictureAuto: true } : { isPictureAuto: false, ...picture })} />
        <SettingsChoice name="清晰度" options={SHARPNESS} disabled={isAuto} value={picture.sharpness} onChange={(sharpness) => change({ sharpness })} />
        <SettingsChoice name="阴影" options={SHADOW} disabled={isAuto} value={picture.shadows} onChange={(shadows) => change({ shadows })} />
      </SettingsGroup>
      <SettingsGroup name="性能">
        {DISPLAY.map(({ key, name }) => (
          <SettingsSwitch key={key} name={name} isOn={settings[key]} onChange={(v) => change({ [key]: v })} />
        ))}
      </SettingsGroup>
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
