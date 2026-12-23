import { type ReactNode, useState } from 'react'

import { signOut, useAccount } from '@/components/account'
import { GlassButton, RangeSlider, Switch } from '@/components/kit'
import Rename from '@/components/Rename'
import { useSettings } from '@/components/useSettings'

// The rows a game's settings are made of (SettingsPanel.tsx), each its name and its control; and the settings every game
// shares, the sound and the account.

/** One row: its name at the leading edge, its control at the trailing one. */
export function SettingsRow({ name, children }: { name: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 text-[15px]">
      <span className="min-w-0 truncate">{name}</span>
      {children}
    </div>
  )
}

/** A row that is on or off, pressed anywhere along it. */
export function SettingsSwitch({ name, isOn, onChange }: { name: string; isOn: boolean; onChange: (isOn: boolean) => void }) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-4 text-[15px]">
      {name}
      <Switch label={name} checked={isOn} onChange={onChange} />
    </label>
  )
}

/** A row with how much of something, 0 to 100, dragged along it. */
export function SettingsSlider({ name, value, onChange }: { name: string; value: number; onChange: (value: number) => void }) {
  return (
    <SettingsRow name={name}>
      {/* (The arrows are the slider's own, not the panel's.) */}
      <span role="group" aria-label={name} onKeyDown={(e) => e.key.startsWith('Arrow') && e.stopPropagation()} className="flex max-w-80 flex-1 items-center gap-3 [&>:first-child]:!w-full">
        <RangeSlider label="" showValue={false} value={value} onChange={onChange} />
        <span className="w-8 shrink-0 text-right tabular-nums">{value}</span>
      </span>
    </SettingsRow>
  )
}

/** How loud; at 0, off, as the other games' switches have it: switched on again there, it is as loud as it goes. */
export function SoundSettings() {
  const [settings, change] = useSettings()
  return (
    <div>
      <SettingsSlider name="音效" value={settings.effects ? settings.effectsVolume : 0} onChange={(v) => change({ effects: v > 0, effectsVolume: v || 100 })} />
      <SettingsSlider name="音乐" value={settings.music ? settings.musicVolume : 0} onChange={(v) => change({ music: v > 0, musicVolume: v || 100 })} />
    </div>
  )
}

/** The account signed in: its username, which stays; its nickname, which may be changed; and the way out of it. */
export function AccountSettings() {
  const { user } = useAccount()
  const [isRenaming, setIsRenaming] = useState(false)
  if (!user) return null
  return (
    <div>
      <SettingsRow name="用户名">
        <span className="text-muted-foreground min-w-0 truncate">@{user.username}</span>
      </SettingsRow>
      <SettingsRow name="昵称">
        <span className="flex min-w-0 items-center gap-3">
          <span className="text-muted-foreground min-w-0 truncate">{user.name}</span>
          <GlassButton className="shrink-0" onClick={() => setIsRenaming(true)}>
            修改昵称
          </GlassButton>
        </span>
      </SettingsRow>
      <GlassButton className="mt-3 text-red-600 dark:text-red-400" onClick={() => void signOut()}>
        退出登录
      </GlassButton>
      {/* (In the dialog it is opened from, or a press on it would be one outside of that one, and close it.) */}
      <Rename open={isRenaming} name={user.name} onOpen={() => {}} onClose={() => setIsRenaming(false)} />
    </div>
  )
}
