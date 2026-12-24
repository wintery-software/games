import { type ReactNode, useEffect, useState } from 'react'
import { ComputerIcon, CopyrightIcon, GameController03Icon, MapsIcon, PlayCircleIcon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import { cn } from 'cn'

import { fpsNow } from '@/components/reportFacts'
import type { SettingsSection } from '@/components/SettingsPanel'
import { SettingsChoice, SettingsGroup, SettingsSelect, SettingsSlider, SettingsSwitch } from '@/components/SettingsRows'
import { useSettings } from '@/components/useSettings'
import { MapSources, SoundSources } from '@/components/WeatSources'
import { t } from '@/i18n'
import { CAMERAS, type Shadows, SHADOWS, type Sharpness, SHARPNESSES, SOUND_KINDS, USE_BY, type UseBy } from '@/shared/settings'
import type { Play } from '@/weat/play'
import type { PictureQuality } from '@/weat/autoPicture'
import { CORNER, LABEL } from '@/weat/style'

// Weat's own settings (GameBase shows them in its panel), and what 显示 puts in the corner
// of the screen, the frame rate and the latency; and how finely the picture is drawn.

/** How often the figures are new (ms). */
const READ_EVERY_MS = 1000

const DISPLAY = { isFpsShown: 'fps', isLatencyShown: 'latency' } as const
/** What there is to pick from, each by its name. */
const named = <K extends Named>(keys: readonly K[]) => keys.map((key) => ({ key, name: t(`weat.settings.${key as Named}`) }))
type Named = Sharpness | Shadows | UseBy

/** Weat's own settings, by kind. `picture`: how finely the world is drawn now; `pad`: how the pad's ways are held, where there is a pad; `lessons`: how it is played. */
export const weatSettings = ({ picture, pad, lessons }: { picture: PictureQuality; pad?: ReactNode; lessons: ReactNode }): SettingsSection[] => [
  { key: 'sound', name: t('shared.settings.sound'), icon: VolumeHighIcon, content: <SoundVolumes /> },
  { key: 'display', name: t('weat.settings.display'), icon: ComputerIcon, content: <Display picture={picture} /> },
  {
    key: 'control',
    name: t('weat.settings.control'),
    icon: GameController03Icon,
    content: (
      <div>
        {pad}
        <Playing />
      </div>
    ),
  },
  { key: 'lessons', name: t('weat.settings.lessons'), icon: PlayCircleIcon, content: lessons },
  { key: 'map', name: t('weat.settings.map'), icon: MapsIcon, content: <MapSources /> },
  { key: 'sounds', name: t('weat.settings.sounds'), icon: CopyrightIcon, content: <SoundSources /> },
]

function Display({ picture }: { picture: PictureQuality }) {
  const [settings, change] = useSettings()
  const isAuto = settings.isPictureAuto
  return (
    <div>
      <SettingsGroup name={t('weat.settings.picture')}>
        {/* (Taken over, it is as the game had it: nothing changes until something is picked.) */}
        <SettingsSwitch name={t('weat.settings.auto')} isOn={isAuto} onChange={(on) => change(on ? { isPictureAuto: true } : { isPictureAuto: false, ...picture })} />
        <SettingsChoice name={t('weat.settings.sharpness')} options={named(SHARPNESSES)} disabled={isAuto} value={picture.sharpness} onChange={(sharpness) => change({ sharpness })} />
        <SettingsChoice name={t('weat.settings.shadows')} options={named(SHADOWS)} disabled={isAuto} value={picture.shadows} onChange={(shadows) => change({ shadows })} />
      </SettingsGroup>
      <SettingsGroup name={t('weat.settings.performance')}>
        {(['isFpsShown', 'isLatencyShown'] as const).map((key) => (
          <SettingsSwitch key={key} name={t(`weat.settings.${DISPLAY[key]}`)} isOn={settings[key]} onChange={(v) => change({ [key]: v })} />
        ))}
      </SettingsGroup>
    </div>
  )
}
/** How loud each kind is beside the others. */
function SoundVolumes() {
  const [{ soundVolumes }, change] = useSettings()
  return (
    <SettingsGroup name={t('weat.settings.soundVolumes')}>
      {SOUND_KINDS.map((kind) => (
        <SettingsSlider key={kind} name={t(`weat.soundKind.${kind}`)} value={soundVolumes[kind]} onChange={(v) => change({ soundVolumes: { ...soundVolumes, [kind]: v } })} />
      ))}
    </SettingsGroup>
  )
}
function Playing() {
  const [settings, change] = useSettings()
  return (
    <>
      {(['walkingCamera', 'drivingCamera'] as const).map((key) => (
        <SettingsSelect key={key} name={t(`weat.settings.${key}`)} options={CAMERAS.map((camera) => ({ key: camera, name: t(`weat.camera.${camera}`) }))} value={settings[key]} onChange={(camera) => change({ [key]: camera })} />
      ))}
      <SettingsSwitch name={t('weat.settings.autoClimb')} isOn={settings.autoJump} onChange={(autoJump) => change({ autoJump })} />
      <SettingsChoice name={t('weat.settings.use')} options={named(USE_BY)} value={settings.useBy} onChange={(useBy) => change({ useBy })} />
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
      {isFpsShown && <span aria-label={t('weat.settings.fps')}>{figure(now.fps)} FPS</span>}
      {isLatencyShown && <span aria-label={t('weat.settings.latency')}>{figure(now.latencyMs)} ms</span>}
    </div>
  )
}

const figure = (v: number | null) => (v === null ? '–' : Math.round(v))
