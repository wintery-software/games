import { type ReactNode, useEffect, useState } from 'react'
import { ComputerIcon, GameController03Icon, MapsIcon, PlayCircleIcon } from '@hugeicons/core-free-icons'
import { cn } from 'cn'

import { fpsNow } from '@/components/reportFacts'
import type { SettingsSection } from '@/components/SettingsPanel'
import { SettingsChoice, SettingsGroup, SettingsSwitch } from '@/components/SettingsRows'
import { useSettings } from '@/components/useSettings'
import { MapSources } from '@/components/WeatSources'
import type { Play } from '@/weat/play'
import type { PictureQuality } from '@/weat/autoPicture'
import { CORNER, LABEL } from '@/weat/style'

// Weat's own settings (GameBase shows them in its panel), and what 显示 puts in the corner
// of the screen, the frame rate and the latency; and how finely the picture is drawn.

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
const USE = [
  { key: 'press', name: '单击' },
  { key: 'hold', name: '长按' },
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
        <Playing />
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
function Playing() {
  const [settings, change] = useSettings()
  return (
    <>
      <SettingsSwitch name="自动攀爬" isOn={settings.autoJump} onChange={(autoJump) => change({ autoJump })} />
      <SettingsChoice name="使用道具" options={USE} value={settings.useBy} onChange={(useBy) => change({ useBy })} />
    </>
  )
}

/** The figures the player has asked to see. */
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
    <div className={cn(LABEL, CORNER, 'pointer-events-none flex gap-x-2 text-right', className)}>
      {isFpsShown && <span aria-label="帧率">{figure(now.fps)} FPS</span>}
      {isLatencyShown && <span aria-label="延迟">{figure(now.latencyMs)} ms</span>}
    </div>
  )
}

const figure = (v: number | null) => (v === null ? '–' : Math.round(v))
