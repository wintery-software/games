import type { ReactNode } from 'react'

import { signOut, useAccount } from '@/components/account'
import { GlassButton, Switch } from '@/components/kit'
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

export function SoundSettings({ hasMusic }: { hasMusic: boolean }) {
  const [settings, change] = useSettings()
  return (
    <div>
      {hasMusic && <SettingsSwitch name="音乐" isOn={settings.music} onChange={(music) => change({ music })} />}
      <SettingsSwitch name="音效" isOn={settings.effects} onChange={(effects) => change({ effects })} />
    </div>
  )
}

/** The account signed in: its name, and the way out of it. */
export function AccountSettings() {
  const { user } = useAccount()
  if (!user) return null
  return (
    <SettingsRow name={user.name}>
      <GlassButton className="shrink-0 text-red-600 dark:text-red-400" onClick={() => void signOut()}>
        退出登录
      </GlassButton>
    </SettingsRow>
  )
}
