import { type ReactNode, useEffect, useState } from 'react'
import { cn } from 'cn'

import { useAccount } from '@/components/account'
import { DialogHead } from '@/components/DialogHead'
import { GlassDialogContent } from '@/components/kit'
import { fpsNow } from '@/components/reportFacts'
import { AccountSettings, SettingsGroup, SettingsSwitch, SoundSettings } from '@/components/SettingsRows'
import { useSettings } from '@/components/useSettings'
import { MapSources } from '@/components/WeatSources'
import type { Play } from '@/weat/play'

// Weat's advanced settings, a dialog opened from the settings menu, with all there is to set, so that the menu is short;
// and what its 显示 group puts on the screen: the frame rate and the latency, small, in the corner. The account and the
// map's credits are in it too.

/** How often the figures are new (ms). */
const READ_EVERY_MS = 1000

const DISPLAY = [
  { key: 'isFpsShown', name: '帧率' },
  { key: 'isLatencyShown', name: '延迟' },
] as const

/** `pad`: how the pad's ways are held, where there is a pad. */
export function AdvancedSettings({ pad }: { pad?: ReactNode }) {
  const [settings, change] = useSettings()
  const { user } = useAccount()
  return (
    <GlassDialogContent className="w-[min(92vw,400px)]">
      <DialogHead title="高级设置" />
      <SettingsGroup name="声音">
        <SoundSettings hasMusic={false} />
      </SettingsGroup>
      <SettingsGroup name="控制">
        {pad}
        <SettingsSwitch name="自动攀爬" isOn={settings.autoJump} onChange={(autoJump) => change({ autoJump })} />
      </SettingsGroup>
      <SettingsGroup name="显示">
        {DISPLAY.map(({ key, name }) => (
          <SettingsSwitch key={key} name={name} isOn={settings[key]} onChange={(v) => change({ [key]: v })} />
        ))}
      </SettingsGroup>
      {user && (
        <SettingsGroup name="账号">
          <AccountSettings />
        </SettingsGroup>
      )}
      <SettingsGroup name="地图数据">
        <MapSources />
      </SettingsGroup>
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
